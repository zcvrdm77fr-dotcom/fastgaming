"use strict";
const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const Game = require("./game.js");
const TYPES = {".html":"text/html",".css":"text/css",".js":"text/javascript",".svg":"image/svg+xml",".webp":"image/webp",".woff":"font/woff"};
const files = new Set(["index.html","style.css","game.js","app.js","naantali.webp","art.js","fonts/barlow-condensed.woff","fonts/OFL.txt","icon.svg","LICENSE"]);
const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const roomTTL = 7*24*60*60*1000;
const timestamp = () => Date.now();
function fail(status, message){throw Object.assign(new Error(message), {status});}
async function body(req){
  if(!(req.headers["content-type"]||"").startsWith("application/json"))fail(415,"Lähetä tiedot JSON-muodossa.");
  const parts=[];let size=0;
  for await (const part of req){size+=part.length;if(size>4096)fail(413,"Liian suuri pyyntö.");parts.push(part);}
  try{const b=JSON.parse(Buffer.concat(parts).toString());if(!b || typeof b!=="object")throw Error();return b;}
  catch{fail(400,"Virheellinen pyyntö.");}
}
function json(res,status,data){res.writeHead(status,{"Content-Type":"application/json; charset=utf-8","Cache-Control":"no-store"});res.end(JSON.stringify(data));}
function makeServer({dataDir=process.env.DATA_DIR||path.join(__dirname,"data")}={}){
  fs.mkdirSync(dataDir,{recursive:true,mode:0o700});
  const file=code=>path.join(dataDir,code+".json");
  const fresh=r=>r.updated+roomTTL>timestamp();
  function write(r){r.updated=timestamp();r.rev++;const dest=file(r.code);fs.writeFileSync(dest+".tmp",JSON.stringify(r),{mode:0o600});fs.renameSync(dest+".tmp",dest);}
  function read(code){
    if(!fs.existsSync(file(code)))fail(404,"Huonetta ei löytynyt.");
    const r=JSON.parse(fs.readFileSync(file(code),"utf8"));
    if(!fresh(r))fail(410,"Huone on vanhentunut.");Game.upgradeGame(r.game);return r;
  }
  function sweep(){for(const f of fs.readdirSync(dataDir)){if(/^[A-Z2-9]{6}\.json$/.test(f) && fs.statSync(path.join(dataDir,f)).mtimeMs+roomTTL<timestamp())fs.unlinkSync(path.join(dataDir,f));}}
  function add(r,name){
    const token=crypto.randomBytes(24).toString("base64url");
    r.seats.push({name:Game.cleanName(name)||"Pelaaja "+(r.seats.length+1),key:crypto.createHash("sha256").update(token).digest("hex")});
    return token;
  }
  function view(r,who){return {code:r.code,rev:r.rev,you:who,seats:r.seats.map(s=>s.name),game:r.game};}
  return http.createServer(async(req,res)=>{
    res.setHeader("X-Content-Type-Options","nosniff");
    res.setHeader("Referrer-Policy","same-origin");
    try{
      const url=new URL(req.url,"http://localhost");
      if(!url.pathname.startsWith("/api/")){
        const name=url.pathname==="/"?"index.html":url.pathname.slice(1);
        if(!["GET","HEAD"].includes(req.method)||!files.has(name))fail(404,"Sivua ei löytynyt.");
        const data=fs.readFileSync(path.join(__dirname,name));
        res.writeHead(200,{"Content-Type":(TYPES[path.extname(name)]||"text/plain")+"; charset=utf-8"});
        res.end(req.method==="HEAD"?undefined:data);return;
      }
      if(req.method==="GET" && url.pathname==="/api/status")return json(res,200,{game:"kortteli",version:1});
      const b=req.method==="POST"?await body(req):null;
      if(req.method==="POST" && url.pathname==="/api/rooms"){
        sweep();if(fs.readdirSync(dataDir).length>=256)fail(503,"Huoneita on nyt enimmäismäärä.");
        let code;do{code=Array.from({length:6},()=>alphabet[crypto.randomInt(alphabet.length)]).join("");}while(fs.existsSync(file(code)));
        const r={code,rev:0,seats:[],game:null};const token=add(r,b.name);write(r);
        return json(res,201,{...view(r,0),token});
      }
      const match=/^\/api\/rooms\/([A-Z2-9]{6})(?:\/(join|start|act|leave))?$/.exec(url.pathname);
      if(!match)fail(404,"Osoite on virheellinen.");
      const r=read(match[1]);
      if(req.method==="POST" && match[2]==="join"){
        if(r.game || r.seats.length>=4)fail(409,"Huone on täynnä tai peli on jo alkanut.");
        const token=add(r,b.name);write(r);return json(res,200,{...view(r,r.seats.length-1),token});
      }
      const auth=(req.headers.authorization||"").match(/^Bearer ([A-Za-z0-9_-]{32})$/);
      const key=auth && crypto.createHash("sha256").update(auth[1]).digest("hex");
      const who=key?r.seats.findIndex(s=>s.key===key):-1;if(who===-1)fail(403,"Liity ensin huoneeseen.");
      if(req.method==="GET" && !match[2])return json(res,200,view(r,who));
      if(req.method!=="POST")fail(405,"Pyyntöä ei tueta.");
      if(b.rev!==r.rev)fail(409,"Huone muuttui. Päivitä pelitilanne.");
      if(match[2]==="leave"){
        if(r.game){Game.resign(r.game,who);r.seats[who].key=null;}
        else r.seats.splice(who,1);
        if(r.seats.every(seat=>!seat.key))fs.unlinkSync(file(r.code));else write(r);
        return json(res,200,{left:true});
      }
      if(match[2]==="start"){
        if(who!==0 || r.game || r.seats.length<2)fail(409,"Isäntä voi aloittaa pelin, kun mukana on vähintään kaksi pelaajaa.");
        r.game=Game.newGame(r.seats);
      }else if(match[2]==="act"){
        if(!r.game)fail(409,"Peli ei ole vielä alkanut.");
        try{Game.apply(r.game,who,b.action,()=>crypto.randomInt(0x1000000)/0x1000000);}
        catch{fail(409,"Siirto ei ole mahdollinen.");}
      }else fail(404,"Osoite on virheellinen.");
      write(r);json(res,200,view(r,who));
    }catch(error){if(!error.status)console.error("Kortteli:",error.message);json(res,error.status||500,{error:error.status?error.message:"Palvelimen tallennus epäonnistui."});}
  });
}
if(require.main===module){
  const host=process.env.HOST||"0.0.0.0",port=Number(process.env.PORT||3000);
  makeServer().listen(port,host,()=>console.log("Kortteli käynnissä: http://localhost:"+port));
}
module.exports={makeServer};
