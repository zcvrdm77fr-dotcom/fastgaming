"use strict";
const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const Game = require("./game.js");
const TYPES = {".html":"text/html",".css":"text/css",".js":"text/javascript",".svg":"image/svg+xml",".webp":"image/webp",".woff":"font/woff"};
const files = new Set(["index.html","shared/auction.css","shared/auction.js","shared/harbor.svg","shared/table.css","shared/icons.js","style.css","game.js","app.js","naantali.webp","art.js","fonts/barlow-condensed.woff","fonts/OFL.txt","icon.svg","LICENSE"]);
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
function makeServer({dataDir=process.env.DATA_DIR||process.env.RAILWAY_VOLUME_MOUNT_PATH||path.join(__dirname,"data")}={}){
  fs.mkdirSync(dataDir,{recursive:true,mode:0o700});
  const file=code=>path.join(dataDir,code+".json");
  const fresh=r=>r.updated+roomTTL>timestamp();
  function write(r){r.updated=timestamp();r.rev++;const dest=file(r.code);fs.writeFileSync(dest+".tmp",JSON.stringify(r),{mode:0o600});fs.renameSync(dest+".tmp",dest);}
  function read(code){
    if(!fs.existsSync(file(code)))fail(404,"Huonetta ei löytynyt.");
    const r=JSON.parse(fs.readFileSync(file(code),"utf8"));
    if(!fresh(r))fail(410,"Huone on vanhentunut.");
    const legacy=r.game?.auction && !r.game.auction.deadline;
    Game.upgradeGame(r.game);
    if(Game.expireAuction(r.game) || legacy)write(r);
    return r;
  }
  function sweep(){for(const f of fs.readdirSync(dataDir)){if(/^[A-Z2-9]{6}\.json$/.test(f) && fs.statSync(path.join(dataDir,f)).mtimeMs+roomTTL<timestamp())fs.unlinkSync(path.join(dataDir,f));}}
  function seatKey(token){return crypto.createHash("sha256").update(token).digest("hex");}
  function ticket(value){
    if(value===undefined)return crypto.randomBytes(24).toString("base64url");
    if(typeof value!=="string"||!/^[A-Za-z0-9_-]{32}$/.test(value))fail(400,"Virheellinen pelaajatunniste.");
    return value;
  }
  function add(r,name,token){
    r.seats.push({name:Game.cleanName(name)||"Pelaaja "+(r.seats.length+1),key:seatKey(token)});
    return token;
  }
  function view(r,who){return {serverNow:r.game?.auction?timestamp():undefined,code:r.code,rev:r.rev,you:who,roundLimit:r.roundLimit||Game.rounds,seats:r.seats.map(s=>s.name),game:r.game};}
  const allowedOrigins=new Set((process.env.CORS_ORIGINS||"https://zcvrdm77fr-dotcom.github.io,https://nlimonopoly.space").split(",").map(s=>s.trim()));
  return http.createServer(async(req,res)=>{
    res.setHeader("X-Content-Type-Options","nosniff");
    res.setHeader("Referrer-Policy","same-origin");
    try{
      const url=new URL(req.url,"http://localhost");
      if(!url.pathname.startsWith("/api/")){
        // The gateway serves shared artwork for both games from this allowlist.
        const pathname=url.pathname.replace(/^\/kortteli\/shared\//,"/shared/");
        const name=pathname==="/"?"index.html":pathname.slice(1);
        if(!["GET","HEAD"].includes(req.method)||!files.has(name))fail(404,"Sivua ei löytynyt.");
        const data=fs.readFileSync(path.join(__dirname,name));
        res.writeHead(200,{"Content-Type":(TYPES[path.extname(name)]||"text/plain")+"; charset=utf-8"});
        res.end(req.method==="HEAD"?undefined:data);return;
      }
      const origin=req.headers.origin;
      if(origin){
        let same=false;try{same=new URL(origin).host===req.headers.host;}catch{}
        if(!same&&!allowedOrigins.has(origin))fail(403,"Sivuston alkuperää ei sallita.");
        res.setHeader("Access-Control-Allow-Origin",origin);res.setHeader("Vary","Origin");
      }
      if(req.method==="OPTIONS"){
        res.writeHead(204,{"Access-Control-Allow-Methods":"GET, POST, OPTIONS","Access-Control-Allow-Headers":"Authorization, Content-Type","Access-Control-Max-Age":"600"});res.end();return;
      }
      if(req.method==="GET" && url.pathname==="/api/status")return json(res,200,{game:"kortteli",version:1});
      const b=req.method==="POST"?await body(req):null;
      if(req.method==="POST" && url.pathname==="/api/rooms"){
        sweep();
        const token=ticket(b.ticket),roundLimit=b.roundLimit??Game.rounds;
        if(![12,20,30].includes(roundLimit))fail(400,"Tuntematon pelipituus.");
        let code=b.code;
        if(code!==undefined){
          if(typeof code!=="string"||!/^[A-HJ-NP-Z2-9]{6}$/.test(code))fail(400,"Virheellinen huonekoodi.");
          if(fs.existsSync(file(code))){
            const existing=read(code);
            if(existing.seats[0].key===seatKey(token))return json(res,200,{...view(existing,0),token});
            fail(409,"Huonekoodi on jo käytössä.");
          }
        }else do{code=Array.from({length:6},()=>alphabet[crypto.randomInt(alphabet.length)]).join("");}while(fs.existsSync(file(code)));
        if(fs.readdirSync(dataDir).length>=256)fail(503,"Huoneita on nyt enimmäismäärä.");
        const r={code,roundLimit,rev:0,seats:[],game:null};add(r,b.name,token);write(r);
        return json(res,201,{...view(r,0),token});
      }
      const match=/^\/api\/rooms\/([A-Z2-9]{6})(?:\/(join|start|act|leave))?$/.exec(url.pathname);
      if(!match)fail(404,"Osoite on virheellinen.");
      const r=read(match[1]);
      if(req.method==="POST" && match[2]==="join"){
        const token=ticket(b.ticket),existing=r.seats.findIndex(s=>s.key===seatKey(token));
        if(existing>=0)return json(res,200,{...view(r,existing),token});
        if(r.game || r.seats.length>=4)fail(409,"Huone on täynnä tai peli on jo alkanut.");
        add(r,b.name,token);write(r);return json(res,200,{...view(r,r.seats.length-1),token});
      }
      const auth=(req.headers.authorization||"").match(/^Bearer ([A-Za-z0-9_-]{32})$/);
      const key=auth && crypto.createHash("sha256").update(auth[1]).digest("hex");
      const who=key?r.seats.findIndex(s=>s.key===key):-1;if(who===-1)fail(403,"Liity ensin huoneeseen.");
      if(req.method==="GET" && !match[2]){
        if(url.searchParams.get("since")===String(r.rev)){res.writeHead(204,{"Cache-Control":"no-store"});res.end();return;}
        return json(res,200,view(r,who));
      }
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
        r.game=Game.newGame(r.seats,r.roundLimit||Game.rounds);
      }else if(match[2]==="act"){
        if(!r.game)fail(409,"Peli ei ole vielä alkanut.");
        try{Game.apply(r.game,who,b.action,()=>crypto.randomInt(0x1000000)/0x1000000);}
        catch{fail(409,"Siirto ei ole mahdollinen.");}
      }else fail(404,"Osoite on virheellinen.");
      write(r);json(res,200,view(r,who));
    }catch(error){if(!error.status)console.error("Kortteli:",error.message);json(res,error.status||500,{error:error.status?error.message:"Palvelimen tallennus epäonnistui."});}
  });
}
if (require.main === module && process.env.FASTGAMING_GATEWAY === "1") {
  import("../railway.mjs").catch(error => {
    console.error("Fastgaming startup failed:", error);
    process.exitCode = 1;
  });
} else if(require.main===module){
  const host=process.env.HOST||"0.0.0.0",port=Number(process.env.PORT||3000);
  makeServer().listen(port,host,()=>console.log("Kortteli käynnissä: http://localhost:"+port));
}
module.exports={makeServer};
