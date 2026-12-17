"use strict";
const G=window.Kortteli;
const art=window.KortteliArt;
const $=s=>document.querySelector(s);
const cash=n=>new Intl.NumberFormat("fi-FI").format(n)+" €";
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const glyphs={
 cube:'<path d="m3 7 9-5 9 5v10l-9 5-9-5zM3 7l9 5 9-5m-9 5v10"/>',
 zoom:'<circle cx="10" cy="10" r="6"/><path d="m15 15 6 6M7 10h6m-3-3v6"/>',
 unzoom:'<circle cx="10" cy="10" r="6"/><path d="m15 15 6 6M7 10h6"/>',
 board:'<rect x="3" y="3" width="18" height="18" rx="3"/><path d="M3 9h6V3m6 0v6h6M3 15h6v6m6 0v-6h6"/>',
 book:'<path d="M3 4q6-2 9 2 4-4 9-2v15q-5-2-9 1-4-3-9-1zM12 6v14"/>',
 code:'<path d="m8 6-6 6 6 6m8-12 6 6-6 6m-3-15-2 18"/>',
 volume:'<path d="M3 9h4l5-5v16l-5-5H3zM16 8q5 4 0 8m3-11q8 7 0 14"/>',
 mute:'<path d="M3 9h4l5-5v16l-5-5H3zM16 9l5 6m0-6-5 6"/>',
 sliders:'<path d="M3 7h6m4 0h8M3 17h10m4 0h4"/><circle cx="11" cy="7" r="2"/><circle cx="15" cy="17" r="2"/>',
 x:'<path d="m6 6 12 12M18 6 6 18"/>',cursor:'<path d="m4 3 6 17 3-7 7-3z"/>',
 dice:'<rect x="3" y="3" width="18" height="18" rx="4"/><g fill="currentColor" stroke="none"><circle cx="7.5" cy="7.5" r="1.5"/><circle cx="12" cy="12" r="1.5"/><circle cx="16.5" cy="16.5" r="1.5"/></g>',
 users:'<circle cx="9" cy="8" r="3"/><path d="M2 20v-2q0-5 7-5t7 5v2m-1-15q5-1 5 3 0 3-3 3m1 3q4 0 4 5"/>',
 home:'<path d="m2 11 10-8 10 8M5 10v11h14V10m-9 11v-7h4v7"/>',
 trade:'<path d="M3 7h16l-4-4m6 14H5l4 4M19 7l-4 4M5 17l4-4"/>',
 history:'<path d="M3 5v5h5M3 10a9 9 0 1 1 2 8m7-12v6l4 2"/>',
 car:'<path d="m3 13 3-1 3-6h7l4 6 2 1v5H2v-5zM7 12h12m-7-6v6"/><circle cx="6" cy="18" r="2" fill="currentColor"/><circle cx="18" cy="18" r="2" fill="currentColor"/>',
 boat:'<path d="M12 3v13H3l9-13zm3 3 5 9h-5zM2 18h20l-4 4H6z"/>',
 hat:'<path d="M5 16 7 5q3-3 5 1 3-4 5-1l2 11M5 13q7 4 14 0M2 16q10 5 20 0v3q-10 5-20 0z"/>',
 cat:'<path d="M4 13 3 4l6 4q3-1 6 0l6-4-1 9q2 8-8 8t-8-8zM9 13h.1m6 0h.1m-4 3 1 1 1-1m-6 0-5-1m5 3-4 1m14-3 5-1m-5 3 4 1"/>',
 start:'<path d="M21 12H3m8-8-8 8 8 8" stroke-width="3"/>',
 jail:'<rect x="4" y="3" width="16" height="18" rx="1"/><path d="M8 3v18m4-18v18m4-18v18M4 7h16M4 17h16"/>',
 gojail:'<path d="M3 11 8 8l2-4 6 2 5 5-2 3-7-1-5 3zM7 16q6 5 12-2"/><path d="m12 7 2 2 2-1"/>',
 park:'<rect x="3" y="3" width="18" height="18" rx="4"/><path d="M9 17V7h4a3 3 0 0 1 0 6H9"/>',
 chance:'<path d="m12 1 9 11-9 11L3 12z"/><path d="M9.5 9.5c0-4 7-4 6 0-.4 2-3.5 2-3.5 5m0 2v.1"/>',
 tax:'<path d="M5 2l2 2 2-2 3 2 3-2 2 2 2-2v20l-3-2-2 2-2-2-3 2-2-2-2 2zM9 8h6m-6 4h6m-6 4h3"/>',
 station:'<rect x="5" y="3" width="14" height="15" rx="3"/><path d="M5 10h14m-7-7v7m-5 5h1m8 0h1m-8 3-4 4m10-4 4 4m-12-2h10"/>',
 room:'<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3q-8 9 0 18 8-9 0-18"/>',
 trophy:'<path d="M7 3h10v6q0 6-5 7-5-1-5-7zM7 5H3q0 7 5 7m9-7h4q0 7-5 7m-4 4v4m-4 1h8"/>',
 power:'<path d="M12 2v10m-6-7a9 9 0 1 0 12 0"/>'
};
function icon(k){return '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+(glyphs[k]||"")+'</svg>';}
document.querySelectorAll("[data-icon]").forEach(el=>el.replaceWith(document.createRange().createContextualFragment(icon(el.dataset.icon))));
const colors=["#ae91ff","#61d8ca","#f8b96c","#ee94c7"],pieces=["pilot","sailor","fisher","vendor"], names=["Sinä","Laituri-Lissu","Kippari Kalle","Torin Terttu"];
const base=()=>G.newGame(names.map((name,i)=>({name,bot:i!==0})));
const localKey="kortteli.local.v1",roomKey="kortteli.room.v1",lastSeatKey="kortteli.lastseat.v1";
function load(k,store=localStorage){try{return JSON.parse(store.getItem(k));}catch{return null;}}
function save(k,v,store=localStorage){try{if(v===null)store.removeItem(k);else store.setItem(k,JSON.stringify(v));}catch{/* Storage may be disabled in private browsing. */}}
let local=load(localKey);
if(local?.version!==1||!Array.isArray(local.players)||local.deeds?.length!==G.board.length)local=base();
else if(local.edition!=="naantali" || local.phase==="trade" || local.auction){G.upgradeGame(local);save(localKey,local);}
const configuredApi=document.querySelector('meta[name="kortteli-api"]').content;
const staticHost=location.protocol==="file:" || location.hostname.endsWith(".github.io") || location.hostname==="nlimonopoly.space";
const apiOrigin=staticHost?configuredApi:location.origin;
const networkAvailable=Boolean(apiOrigin) && location.protocol!=="file:";
const serverKey=apiOrigin||"offline";
function randomTicket(){return btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(24)))).replaceAll("+","-").replaceAll("/","_");}
function randomRoomCode(){const letters="ABCDEFGHJKLMNPQRSTUVWXYZ23456789";return Array.from(crypto.getRandomValues(new Uint8Array(6)),n=>letters[n%32]).join("");}
const roundSelect=(name,selected)=>'<label class="field">Pelin pituus<select name="'+name+'">'+[12,20,30].map(n=>'<option value="'+n+'" '+(n===selected?"selected":"")+'>'+n+' kierrosta · '+({12:"Pikapeli",20:"Tavallinen",30:"Pitkä peli"}[n])+'</option>').join("")+'</select></label>';
function inviteUrl(code){const url=new URL(location.href);url.search="";url.hash="";url.searchParams.set("huone",code);return url.href;}

const inviteCode=new URLSearchParams(location.search).get("huone")?.toUpperCase();
const previousSeat=load(roomKey,sessionStorage)||load(lastSeatKey);
let credentials=!networkAvailable||(inviteCode&&inviteCode!==previousSeat?.code)||(previousSeat?.server&&previousSeat.server!==serverKey)?null:previousSeat,room=null,busy=false,polling=false,botTimer=0,toastTimer=0,sound=!!load("kortteli.sound"),ctx=null,modal="",activeId=null,connected=true;
let formSeats=names.map((name,i)=>({name,bot:i!==0})),formCount=4,localRounds=30;
const state=()=>room?.game||local;
const isOnline=()=>!!room;
const mine=()=>room?room.you:G.actor(local);
const canAct=()=>!busy && !travel && (!credentials||(room&&connected)) && !(room && !room.game) && state().phase!=="over" && !state().players[G.actor(state())].bot && (!isOnline()||mine()===G.actor(state()));
const pulse=msg=>{const el=$("#toast");el.textContent=msg;el.classList.add("show");clearTimeout(toastTimer);toastTimer=setTimeout(()=>el.classList.remove("show"),3100);};
// Lyhyet puun ja kolikon äänet syntyvät selaimessa ilman äänitiedostoja.
function boardSound(kind){
  if(!sound)return;
  try{
    ctx??=new (window.AudioContext||window.webkitAudioContext)();
    ctx.resume().catch(()=>{});
    const notes=kind==="coins"?[985,1320]:[184,251,154];
    notes.forEach((hz,i)=>{
      const tone=ctx.createOscillator(),gain=ctx.createGain(),start=ctx.currentTime+i*.065;
      tone.type=kind==="coins"?"sine":"triangle";
      tone.frequency.setValueAtTime(hz,start);tone.frequency.exponentialRampToValueAtTime(hz*.75,start+.075);
      gain.gain.setValueAtTime(.052,start);gain.gain.exponentialRampToValueAtTime(.001,start+.1);
      tone.connect(gain);gain.connect(ctx.destination);tone.start(start);tone.stop(start+.11);
    });
  }catch{}
}
function button(act,label,cls="action",disabled=false){return '<button type="button" class="'+cls+'" data-action="'+act+'" '+(disabled?"disabled":"")+'>'+label+'</button>';}
const coord=i=>i<=7?[8,8-i,"bottom"]:i<=14?[15-i,1,"left"]:i<=21?[1,i-13,"top"]:[i-20,8,"right"];
// Keep the full place names in the DOM. Only the artwork varies by view.
const wrapName = name => name.replace(/^(Vierasvene|Muumi|Kiinteistö|Vanha)(?=satama|maailma|vero|kaupunki)/,"$1<wbr>");
const flatIcons = {
  park: "sun", grove: "tree", hangout: "cafe", prisma: "market", beach: "sun",
  oldtown: "houses", chance: "event",
};
const deck = $("#chance-deck");
const chanceSpace = G.board.findIndex(tile => tile.type === "chance");
deck.dataset.tile = chanceSpace;
deck.innerHTML = '<span data-icon="event">'+window.boardIcon("event")+'</span><strong>'+G.board[chanceSpace].name+'</strong>';
const tileArt=t=>art(t.art||t.type);
function pawn(id){
  return '<span class="token" data-pawn="'+id+'" style="--pc:'+colors[id]+'" aria-hidden="true">'+art(pieces[id])+'</span>';
}
function lobbyState(){
  return G.newGame(room.seats.length>=2?room.seats.map(name=>({name})):[{name:room.seats[0]},{name:"—"}]);
}
function renderBoard(){
  const waiting=room&&!room.game,s=waiting?lobbyState():state(),root=$("#board");
  const models=$(".board-shell").classList.contains("in-3d");
  G.board.forEach((t,i)=>{
    let cell=document.getElementById("tile-"+i);
    if(!cell){cell=document.createElement("button");cell.id="tile-"+i;cell.dataset.tile=i;root.appendChild(cell);}
    const [row,col,side]=coord(i),d=s.deeds[i],pawns=s.players.map((p,id)=>({p,id})).filter(({p,id})=>
      travel?.who===id ? travel.tile===i : !p.out && p.pos===i);
    if(waiting)pawns.length=0;
    const focus=pawns.find(({id})=>s.phase!=="over" && id===(s.auction?s.auction.leader:s.turn));
    cell.dataset.crew=pawns.length;
    cell.toggleAttribute("data-footstep",travel?.tile===i);
    cell.toggleAttribute("data-trail",!!travel && travel.route.slice(Math.max(0,travel.step-2),travel.step).includes(i));
    cell.className=["tile",side,t.type,t.price?"hasband":"",i%7===0?"corner":"",focus?"occupied":"",t.art==="crown"?"prime":""].join(" ");
    cell.style.gridArea=row+" / "+col;
    if(t.price)cell.style.setProperty("--color",G.groups[t.group][1]);
    cell.style.setProperty("--pc",focus?colors[focus.id]:"transparent");
    cell.classList.toggle("event",t.type==="chance");
    cell.classList.toggle("rest",t.type==="park");
    cell.classList.toggle("long-label",t.name.split(" ").some(word=>word.length>11));
    cell.setAttribute("aria-label",t.name+(t.price?", "+cash(t.price):"")+(d.owner>=0?", omistaja "+s.players[d.owner].name:"")+(pawns.length?", ruudussa "+pawns.map(({p})=>p.name).join(", "):""));
    // Hiiri näyttää pikakortin. Kosketus ja Enter avaavat koko omistuskortin.
    cell.title=t.price?[t.name,d.owner<0?"Pankin tontti":"Omistaja: "+s.players[d.owner].name,"Vuokra "+cash(G.rent(s,i)),G.levelName(d.houses)].join(" · "):t.name;
    const markers=d.houses?'<span class="homes" title="'+G.levelName(d.houses)+'">'+(d.houses===G.maxLevel?'★':'▪'.repeat(d.houses))+'</span>':"";
    const key=t.type==="park"?t.type:t.art;
    const picture=models?tileArt(t):window.boardIcon(flatIcons[key]||key);
    cell.innerHTML=(t.price?'<span class="band"></span>':'')+picture+'<span class="tile-name">'+wrapName(t.name)+'</span>'+
      (t.price?'<span class="price">'+cash(t.price)+'</span>':i===0?'<span class="price">+200 €</span>':"")+
      (d.owner>=0?'<span class="owned" style="--pc:'+colors[d.owner]+'" aria-hidden="true"></span>':"")+markers+
      '<span class="tokens">'+pawns.map(({id})=>pawn(id)).join("")+'</span>';

  });
}
const pipMap=[[],[4],[0,8],[0,4,8],[0,2,6,8],[0,2,4,6,8],[0,2,3,5,6,8]];
function die(n){return '<span class="die" aria-label="'+n+'">'+Array.from({length:9},(_,i)=>'<b class="'+(pipMap[n].includes(i)?"on":"")+'"></b>').join("")+'</span>';}
let auctionOffset=0;
function humanSeats(s){
  if(s.phase==="over" || (credentials && (!room?.game || !connected)))return [];
  return s.players.map((_,i)=>i).filter(i=>!s.players[i].out && !s.players[i].bot && (!room || i===room.you));
}
function auctionPanel(s){
  const a=s?.auction;
  if(!a)return window.showAuctionPanel(null);
  const tile=G.board[a.tile];
  window.showAuctionPanel({
    tile,color:G.groups[tile.group][1],price:a.price,min:G.minimumBid(s),
    players:new Map(s.players.map((p,i)=>[i,{...p,color:colors[i]}])),
    seats:humanSeats(s),leader:a.leader,bidders:a.bidders,
    remaining:()=>a.deadline-Date.now()-(room?auctionOffset:0),
    bid:(id,price)=>act("bid",{price},id),fold:id=>act("fold",{},id)
  });
}
function turn(){
  const s=state(),who=G.actor(s),p=s.players[who],me=canAct(),waiting=room&&!room.game;
  auctionPanel(waiting?null:s);
  let title="",desc="",controls="";
  const result=s.winners.map(i=>s.players[i].name).join(", ");
  if(waiting){title="Odotushuone";desc=room.seats.length+" / 4 pelaajaa paikalla.";controls=button("lobby","Avaa huone");}
  else if(travel){title=esc(travel.heading);desc=esc(travel.caption);}
  else if(s.phase==="over"){title=s.winners.length>1?"Tasapeli!":esc(result)+" voitti!";desc="Peli on päättynyt.";controls=button("results",icon("trophy")+" Lopputulokset");}
  else if(s.phase==="auction"){
    title="Huutokauppa · "+G.board[s.auction.tile].name;
    desc="Jokainen tarjous palauttaa kelloon 5 sekuntia.";
  }
  else {
    title=me?(p.name==="Sinä" || isOnline()?"Sinun vuorosi":esc(p.name)+" heittää"):esc(p.name)+" pelaa";
    if(s.phase==="buy"){title=esc(G.board[p.pos].name);desc="Vapaa kohde · Vuokra "+cash(G.rent(s,p.pos))+".";controls=button("buy","Lyö kaupat lukkoon · "+cash(G.board[p.pos].price), "action",!me||p.cash<G.board[p.pos].price)+button("auction","Huutokauppaan","secondary",!me);}
    else if(s.phase==="end"){desc=message(s.notice);controls=button("end",me?(s.extraTurn?"Ota lisäheitto":"Päätä vuoro"):"Odotetaan vuoroa","action",!me);}
    else{desc=p.jailed?"Putkavuoro. Vapaudut vuoron lopussa.":me?(s.doubles?"Heitit tuplat! Heitä uudelleen.":"Nopat pöytään. Mihin tänään päädytään?"):"Nopat ovat vielä heittäjällä.";controls=button("roll",icon("dice")+(p.jailed?" Vapaudu putkasta":" Heitä noppia"),"action",!me);}
  }
  const dice=travel?.dice||s.dice||[3,5],tray=$("#board-dice");
  // Keep the dice mounted during movement so each hop doesn't restart the toss.
  const faces=dice.join(",");
  if(tray.dataset.faces!==faces){
    tray.dataset.faces=faces;tray.innerHTML=die(dice[0])+die(dice[1]);
  }
  deck.classList.toggle("drawn",!waiting && !travel && s.notice?.startsWith("Sattuma:"));
  tray.hidden=!!waiting || !!s.auction;tray.disabled=!(me && s.phase==="roll" && !p.jailed);
  tray.setAttribute("aria-label",!tray.disabled?"Heitä nopat laudalla":s.dice?"Nopat: "+dice.join(" ja "):"Nopat");
  const round='<span class="round">Kierros <b>'+(waiting?1:s.round)+'</b> / '+(waiting?room.roundLimit:(s.roundLimit||G.rounds))+'</span>';
  const badge=waiting?"Odotushuone":s.phase==="over"?"Peli päättyi":"Pelivuoro";
  $("#turn").innerHTML='<div class="panel-heading"><div class="eyebrow"><span class="live-dot"></span>'+badge+'</div>'+round+'</div>'+
    '<div class="turn-middle"><div class="turn-copy"><h2>'+title+'</h2><p class="desc">'+desc+'</p></div></div>' +controls;
}
function roster(){
  if(room&&!room.game){
    $("#players").innerHTML='<div class="panel-heading"><h2 class="panel-title">'+icon("users")+' Pelaajat</h2><span class="counter">'+room.seats.length+' / 4</span></div><div class="roster">'+room.seats.map((name,i)=>'<div class="player"><span class="avatar" style="--pc:'+colors[i]+'">'+art(pieces[i])+'</span><span class="player-name">'+esc(name)+'</span><span class="mini">'+(i===0?"Isäntä":"Mukana")+'</span></div>').join("")+'</div>';return;
  }
  const s=state();
  const canPlay=humanSeats(s).length>0;
  $("#players").innerHTML='<div class="panel-heading"><h2 class="panel-title">'+icon("users")+' Pelaajat</h2><span class="counter">'+s.players.length+' / 4</span></div><div class="roster">'+s.players.map((p,i)=>{
    const current=s.phase!=="over" && (s.auction?s.auction.leader:s.turn)===i;
    const owned=G.holdings(s,i),count=owned.length;
    const bands=owned.map(id=>'<i style="--color:'+G.groups[G.board[id].group][1]+'" title="'+G.board[id].name+'"></i>').join("");
    return '<button class="player '+(current?"current ":"")+(p.out?"out":"")+'" data-player="'+i+'" style="--pc:'+colors[i]+'"><span class="avatar" style="--pc:'+colors[i]+'">'+art(pieces[i])+'</span><span><span class="player-name">'+esc(p.name)+'</span><span class="player-sub">'+(p.out?"Konkurssissa":current?(s.auction?"Johdossa":"Vuorossa"):p.bot?"Botti":room?.you===i?"Sinä":"Pelaaja")+' · '+count+(count===1?' kohde':' kohdetta')+'</span><span class="strips" aria-hidden="true">'+bands+'</span></span><span class="money">'+cash(p.cash)+'</span></button>';
  }).join("")+'</div><div class="management">'+button("assets",icon("home")+" Omistukset","linkbtn")+button("trade",icon("trade")+(s.offer?" Tarjous":" Kauppa"),"linkbtn",!canPlay)+button("bankruptcy","Konkurssi","linkbtn",!canPlay)+'</div>';
}
function message(text){return esc(text).replace(/ heitti ([1-6]) \+ ([1-6])(?=[ .])/," heitti $1 ja $2").replace(/^Sinä heitti /,"Heitit ").replace(/^Sinä osti /,"Ostit ").replace(/^Sinä tarjoaa /,"Tarjoat ").replace(/^Sinä saapui /,"Saavuit ").replace(/^Sinä maksaa /,"Maksat ").replace(/^Sinä jätti /,"Jätit ").replace(/^Sinä joutui /,"Jouduit ").replace(/^Sinä vapautui /,"Vapauduit ").replace(/^Sinä rakensi /,"Rakensit ").replace(/^Sinä avasi /,"Avasit ").replace(/^Sinä ohitti /,"Ohitit ").replace(/^Ohitit lähdön ja sai/,"Ohitit lähdön ja sait").replaceAll("Sinä saa ","Saat ").replaceAll("Sinä maksaa ","Maksat ").replaceAll("pelaajalle Sinä","sinulle");}
const history=items=>'<ul class="history">'+items.map(msg=>'<li>'+message(msg)+'</li>').join("")+'</ul>';
let previousMove=null,travel=null,queuedView=null;
// Nopeus on selainkohtainen. Huoneen palvelin ratkaisee siirrot kaikille samoilla säännöillä.
const paces=[
  {label:"Hidas",step:700}, {label:"Rauhallinen",step:490}, {label:"Reipas",step:270},
  {label:"Nopea",step:180}, {label:"Pikavauhti",step:110}
];
const paceKey="kortteli.walkPace";
const savedPace=load(paceKey);
let paceIndex=Number.isInteger(savedPace) && paces[savedPace] ? savedPace : 2;

// The server resolves a roll immediately. Show the walk before revealing its
// consequences and keep later room revisions in order while the pawn is moving.
function endWalk(){
  if(!travel)return;
  clearTimeout(travel.timer);travel=null;
  $("#walk-note").hidden=true;
  $("#board-dice").classList.remove("rolling");
}
function paintWalk(){
  const walk=travel,tile=walk.route[walk.step],landed=walk.step===walk.route.length-1;
  walk.tile=tile;
  const place=G.board[tile].name;
  const stepTime=paces[paceIndex].step;
  walk.heading=place;
  walk.caption=walk.name;
  if(!walk.steps)walk.caption="Kolmannet tuplat · suoraan putkaan";
  else if(walk.step>walk.steps)walk.caption=tile===7?"Siirto putkaan":"Siirto lähtöön";
  else if(landed)walk.caption+=" · Perillä";
  renderBoard();turn();
  const note=$("#walk-note");
  note.hidden=!landed;note.style.setProperty("--walker",colors[walk.who]);
  note.querySelector("strong").textContent=walk.heading;
  note.querySelector("small").textContent=walk.caption;
  if(walk.step===0)$("#latest").textContent=walk.name==="Sinä"?"Heitit nopat.":walk.name+" heitti nopat.";
  if(landed)$("#latest").textContent=walk.heading+" · "+walk.caption;
  const cell=document.getElementById("tile-"+tile);
  if(walk.step>0){
    const piece=cell.querySelector('[data-pawn="'+walk.who+'"]');
    piece?.animate([{transform:"translateY(0)"},{transform:"translateY(-21%) rotate(-5deg)",offset:.35},{transform:"translateY(0)"}],{duration:Math.min(245,stepTime*.72)});
    const viewport=$(".board-viewport");
    if(viewport.classList.contains("zoomed")){
      const r=cell.getBoundingClientRect(),v=viewport.getBoundingClientRect();
      if(r.left<v.left||r.right>v.right||r.top<v.top||r.bottom>v.bottom)
        viewport.scrollBy({left:r.left-v.left-(v.width-r.width)/2,top:r.top-v.top-(v.height-r.height)/2,behavior:"instant"});
    }
  }
  walk.timer=setTimeout(()=>{
    if(travel!==walk)return;
    $("#board-dice").classList.remove("rolling");
    if(!landed){walk.step++;paintWalk();return;}
    endWalk();render();
    const next=queuedView;queuedView=null;
    if(next && room?.code===next.code)acceptView(next);
  },landed?Math.max(450,stepTime*2.85):walk.step===0?Math.max(250,stepTime*1.7):stepTime);
}
function animateMove(){
  const s=state(),move=s.lastRoll,scope=room?.code||local;
  const id=move?.id||0;
  if(previousMove?.scope===scope && previousMove.id===id)return;
  const fresh=previousMove?.scope===scope && move && id>previousMove.id;
  endWalk();queuedView=null;previousMove={scope,id};
  if(!fresh || !s.dice || document.hidden || matchMedia("(prefers-reduced-motion: reduce)").matches)return;
  const route=Array.from({length:move.steps+1},(_,n)=>(move.from+n)%G.board.length);
  if(route.at(-1)!==move.to)route.push(move.to);
  travel={route,step:0,tile:move.from,steps:move.steps,who:move.who,name:s.players[move.who].name,dice:s.dice.slice()};
  boardSound("dice");paintWalk();$("#board-dice").classList.add("rolling");
  // On a phone the roll button sits below the board. Bring the walk into view.
  const board=$(".board-viewport"),bounds=board.getBoundingClientRect();
  if(innerWidth<=780 && (bounds.bottom<innerHeight*.45 || bounds.top>innerHeight*.7) && !$("#dialog").open)
    board.scrollIntoView({block:"center",behavior:"instant"});
}
// Täydennä palvelimen tapahtumat kuljetulla reitillä. Sama tilanne voi tulla
// kahdesti (oma siirto ja huonepäivitys), joten vertaa lokien yhteistä osuutta.
let journal={scope:null,raw:[],lines:[],roll:0,round:0};
const harborNotes=["Torikahvit ehtii vielä hakea.","Lokki päivystää jo torin jäätelökioskilla.","Ukko-Pekan pilli kuuluu yli lahden."];
function updateJournal(s,scope){
  if(journal.scope!==scope)journal={scope,raw:[],lines:[],roll:0,round:0};
  if(!s)return;
  const old=journal.raw,raw=s.log;
  let shared=Math.min(raw.length,old.length);
  while(shared && !raw.slice(-shared).every((line,i)=>line===old[i]))shared--;
  const fresh=raw.slice(0,raw.length-shared);
  if(!fresh.length && raw.length===old.length && s.round===journal.round)return;
  const lines=fresh.slice(),move=s.lastRoll;
  if(move && move.id!==journal.roll){
    const rollIndex=lines.findIndex(line=>line.includes(" heitti "));
    if(rollIndex>=0){
      const route=G.board[move.from].name+" → "+G.board[move.to].name;
      lines[rollIndex]+=" "+route+".";
    }
  }
  // Kortin sutkaus riippuu heitosta, joten myös kaveri kuulee saman jutun.
  const card=lines.findIndex(line=>line.startsWith("Sattuma:"));
  if(card>=0 && move && s.dice){
    const voices=["Torimyyjä huikkaa: ”Tasan ei käy torikauppa!”","Laiturilta kuuluu: ”Pistä sekin tilikirjaan.”","Kahvijonossa kuiskataan: ”Säästä kuitti!”"];
    lines[card]+=" "+voices[(move.id+s.dice[0])%voices.length];
  }
  if(journal.round>0 && s.round>journal.round)
    lines.unshift("Kierros "+s.round+" alkaa. "+harborNotes[(s.round+(move?.to||0))%harborNotes.length]);
  journal.lines=[...lines,...(shared?journal.lines:[])].slice(0,72);
  if(old.length && lines.length)pulsePlain(lines[0]);
  journal.raw=raw.slice();journal.round=s.round;journal.roll=move?.id||0;
}
function pulsePlain(line){
  const node=document.createElement("span");node.innerHTML=message(line);pulse(node.textContent);
}
let accountScope=null;
function updateAccounts(s,scope){
  const bar=$("#accounts");
  if(scope!==accountScope){bar.replaceChildren();accountScope=scope;}
  bar.hidden=!s;
  if(!s)return;
  s.players.forEach((p,id)=>{
    let seat=bar.children[id];
    if(!seat){
      seat=document.createElement("button");seat.dataset.player=id;
      seat.innerHTML='<span class="account-name"></span><strong></strong><small></small><em aria-hidden="true"></em>';
      seat.style.setProperty("--pc",colors[id]);bar.append(seat);
    }
    const balance=seat.querySelector("strong"),delta=seat.querySelector("em"),owned=G.holdings(s,id).length;
    seat.querySelector("span").textContent=p.name;
    const assets=seat.querySelector("small");
    if(seat.dataset.owned!==String(owned)){
      if(seat.dataset.owned!==undefined && !matchMedia("(prefers-reduced-motion: reduce)").matches)
        assets.animate([{color:"#ffd080",translate:"0 -3px"},{color:"#dcdfce",translate:"0 0"}],{duration:700});
      assets.textContent=owned+(owned===1?" kohde":" kohdetta");seat.dataset.owned=owned;
    }
    seat.classList.toggle("on-watch",!p.out && s.phase!=="over" && (s.auction?s.auction.leader:s.turn)===id);
    seat.setAttribute("aria-label",p.name+", "+cash(p.cash)+", kohteita "+owned+(seat.classList.contains("on-watch")?", vuorossa":""));
    if(seat.dataset.cash===String(p.cash))return;
    const before=Number(seat.dataset.cash);seat.dataset.cash=p.cash;
    cancelAnimationFrame(seat.cashFrame);
    balance.textContent=cash(p.cash);delta.textContent="";
    if(!Number.isFinite(before))return;
    const change=p.cash-before;
    if(change>0)boardSound("coins");
    if(matchMedia("(prefers-reduced-motion: reduce)").matches)return;
    const start=performance.now();
    function count(time){
      const progress=Math.min(1,(time-start)/680);
      balance.textContent=cash(Math.round(before+change*progress));
      if(progress<1)seat.cashFrame=requestAnimationFrame(count);
    }
    seat.cashFrame=requestAnimationFrame(count);
    delta.textContent=(change>0?"+":"−")+cash(Math.abs(change));
    delta.animate([{opacity:1,transform:"translateY(4px)"},{opacity:1,offset:.7},{opacity:0,transform:"translateY(-8px)"}],{duration:1450});
  });
}
function portfolioOwner(s){
  if(room)return room.you;
  // A local hot-seat game follows the current player. In solo play keep
  // the human's portfolio visible while the bots take their turns.
  const humans=s.players.filter(player=>!player.bot);
  return humans.length===1?s.players.indexOf(humans[0]):s.turn;
}
function deedItems(s,ids){
  return '<div class="itemlist">'+ids.map(id=>'<button data-tile="'+id+'" style="--color:'+G.groups[G.board[id].group][1]+'"><span>'+G.board[id].name+'</span><small>'+G.levelName(s.deeds[id].houses)+'</small></button>').join("")+'</div>';
}
function renderHoldings(s){
  const panel=$("#holdings");
  const who=s?portfolioOwner(s):null;
  const ids=s?G.holdings(s,who):[];
  panel.hidden=!ids.length;
  if(panel.hidden)return;
  panel.innerHTML='<div class="panel-heading"><h2 class="panel-title">'+icon("home")+' '+esc(s.players[who].name)+' · Omistukset</h2><span class="counter">'+ids.length+'</span></div>'+deedItems(s,ids);
}
function render(){
  animateMove();
  if(travel){turn();scheduleBot();return;}
  renderBoard();turn();roster();const s=state();
  const waiting=room&&!room.game,scope=room?room.code:local;
  renderHoldings(waiting?null:s);
  updateAccounts(waiting?null:s,scope);updateJournal(waiting?null:s,scope);
  const items=waiting?["Kaverit kokoontuvat vielä laituriin."]:journal.lines;
  const latest=message(items[0]||"Nopat odottavat heittäjää.");
  if($("#latest").innerHTML!==latest)$("#latest").innerHTML=latest;
  const log=$("#log");
  if(log.dataset.entries!==JSON.stringify(items)){
    log.dataset.entries=JSON.stringify(items);
    log.innerHTML='<div class="panel-heading"><h2 class="panel-title">'+icon("history")+' Sataman lokikirja</h2>'+(!waiting?button("log","Avaa lokikirja","linkbtn"):"")+'</div>'+history(items.slice(0,12));
    if(modal==="log")show("log","Sataman lokikirja",history(items));
  }
  $("#mode-label").textContent=room?"VERKKOPELI · "+room.code+(connected?"":" · YHTEYS KATKENNUT"):"PAIKALLINEN PELI";
  $("#audio").innerHTML=icon(sound?"volume":"mute");$("#audio").setAttribute("aria-label",sound?"Mykistä äänet":"Ota äänet käyttöön");$("#audio").setAttribute("aria-pressed",String(sound));
  if(modal==="lobby"&&room)lobby();
  $(".friend-play span").textContent=room?"Oma huone":"Kutsu kaveri";
  if(modal==="review" && (!s.offer || $("#dialog").dataset.offer!==JSON.stringify(s.offer)))close();
  if(s.offer && !s.players[s.offer.seller].bot && (!room || room.you===s.offer.seller)){
    $("#turn").insertAdjacentHTML("beforeend",button("review","Näytä ostotarjous","secondary"));
  }
  scheduleBot();
}
function scheduleBot(){
  clearTimeout(botTimer);
  if(credentials||room||busy||travel||$("#dialog").open||local.phase==="over"||!local.players[G.botActor(local)].bot)return;
  botTimer=setTimeout(()=>{
    if(room || credentials)return;
    const now=Date.now();
    if(!G.expireAuction(local,now))G.apply(local,G.botActor(local),G.botAction(local),Math.random,now);
    save(localKey,local);render();
  },local.auction?750:1450);
}
async function request(url,method="GET",payload,token){
  const res=await fetch(apiOrigin+url,{method,signal:AbortSignal.timeout(14000),headers:{...(payload?{"Content-Type":"application/json"}:{}),...(token?{Authorization:"Bearer "+token}:{})},body:payload?JSON.stringify(payload):undefined,cache:"no-store"});
  if(res.status===204)return null;
  let data;try{data=await res.json();}catch{throw Error("Verkkohuoneet vaativat Korttelin Node-palvelimen.");}
  if(!res.ok)throw Object.assign(Error(data.error||"Pyyntö epäonnistui."),{status:res.status});
  return data;
}
function acceptView(data){
  if(data.game?.auction && travel){endWalk();queuedView=null;}
  if(!data.game?.auction && travel && room?.code===data.code && data.rev>room.rev && !document.hidden){
    if(!queuedView || queuedView.rev<data.rev)queuedView=data;
    return;
  }
  if(room?.code===data.code && room.rev>data.rev)return;
  if(modal==="lobby"&&room&&!room.game&&data.game)close();
  if(Number.isFinite(data.serverNow))auctionOffset=data.serverNow-Date.now();
  room=data;connected=true;render();
}
async function sync(){
  if(!credentials||polling||busy)return;
  const expected=credentials;polling=true;
  try{const data=await request("/api/rooms/"+expected.code+(room?"?since="+room.rev:""),"GET",null,expected.token);
    if(credentials!==expected)return;
    if(data)acceptView(data);else if(!connected){connected=true;render();}
  }catch(e){if(credentials!==expected)return;
    if([403,404,410].includes(e.status)){clearRoom();pulse(e.message);render();}
    else if(connected){connected=false;render();pulse("Huoneyhteys katkesi. Yritetään uudelleen.");}
  }finally{polling=false;}
}
function clearRoom(){const clean=new URL(location.href);clean.searchParams.delete("huone");if(location.protocol!=="file:")window.history.replaceState(null,"",clean);
  if(load(lastSeatKey)?.token===credentials?.token)save(lastSeatKey,null);room=null;credentials=null;connected=true;save(roomKey,null,sessionStorage);}
async function act(type,extra={},seat){
  const outsideTurn=["offer","accept","reject","cancel","bankrupt","bid","fold"].includes(type);
  if(outsideTurn ? busy || !humanSeats(state()).includes(seat) : !canAct())return;
  const action={type,...extra},expected=credentials;
  try{
    if(room){busy=true;const data=await request("/api/rooms/"+room.code+"/act","POST",{rev:room.rev,action},credentials.token);if(credentials===expected)acceptView(data);}
    else{G.apply(local,outsideTurn?seat:G.actor(local),action);save(localKey,local);}

  }catch(e){pulse(e.message);}finally{busy=false;render();if(room)void sync();}
}
function show(id,title,html){modal=id;clearTimeout(botTimer);$("#modal-title").textContent=title;$("#modal-body").innerHTML=html;const d=$("#dialog");if(!d.open)d.showModal();}
function close(){modal="";if($("#dialog").open)$("#dialog").close();scheduleBot();}
$("#dialog").addEventListener("close",()=>{modal="";scheduleBot();});
$("#dialog").addEventListener("click",e=>{if(e.target===$("#dialog")){const r=e.target.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)close();}});
const extraText={start:"Saat 200 € aina, kun ohitat lähdön tai saavut siihen tavallisella heitolla.",chance:"Nosta sattumakortti. Saatat saada rahaa, maksaa laskun tai päästä suoraan lähtöön.",jail:"Olet vierailulla. Jos sinut määrättiin putkaan, seuraava heittovuorosi jää väliin.",gojail:"Siirry suoraan putkaan. Seuraava heittovuorosi jää väliin.",park:"Hengähdä uimarannalla. Täällä ei peritä maksuja.",tax:"Pankki perii maksun saapuessasi tähän ruutuun."};
const stat=(a,b)=>'<div class="statline"><span>'+a+'</span><strong>'+b+'</strong></div>';
function tileInfo(i){
  activeId=i;const s=room&&!room.game?lobbyState():state(),t=G.board[i],d=s.deeds[i];
  const buy=canAct()&&s.phase==="buy"&&s.players[s.turn].pos===i;
  const build=canAct()&&["roll","end"].includes(s.phase)&&G.eligibleBuild(s,i);
  const owned=d.owner<0?"Pankki":esc(s.players[d.owner].name);
  let body;
  if(t.price){
    const baseRent=Math.round(t.price/10);
    const nextRent=d.houses===3?baseRent*12:baseRent*(4+d.houses*2);
    const details=stat("Omistaja",owned)+stat("Kauppahinta",cash(t.price))+stat("Vuokra nyt",cash(G.rent(s,i)))+
      (t.type==="plot"?stat("Rakennukset",G.levelName(d.houses))+
        (d.houses<G.maxLevel?stat(d.houses===3?"Vuokra hotellilla":"Vuokra seuraavalla talolla",cash(nextRent))+stat(d.houses===3?"Hotellin hinta":"Talon hinta",cash(G.buildCost(i))):""):"");
    body='<div class="deed" style="--color:'+G.groups[t.group][1]+'"><div class="deed-intro">'+tileArt(t)+'<div><small>'+G.groups[t.group][0]+'</small><h3>'+t.name+'</h3></div></div>'+details+'</div>';
    if(t.art==="crown")body+='<p>Viluluoto on Naantalin kierroksen arvokkain tontti. Hotellilla sen vuokra nousee 576 euroon.</p>';
  }else body='<div class="special-art">'+tileArt(t)+'</div><p>'+extraText[t.type]+(t.type==="tax"?" Maksu on "+cash(i===12?100:150)+".":"")+'</p>';
  show("tile",t.price?"Omistuskortti":t.name,'<div class="modal-content">'+body+
    (buy?button("buy","Lyö kaupat lukkoon · "+cash(t.price),"action",s.players[s.turn].cash<t.price):"")+(build?button("build",(d.houses===3?"Avaa hotelli":"Rakenna talo")+" · "+cash(G.buildCost(i))):"")+'</div>');
}
function playerInfo(i){
  const s=state();activeId=i;const p=s.players[i],owned=G.holdings(s,i);
  show("assets",p.name+" · Omistukset",'<div class="modal-content">'+stat("Käteinen",cash(p.cash))+stat("Kokonaisvarallisuus",cash(G.worth(s,i)))+
    (owned.length?deedItems(s,owned):'<p>Ei vielä omistuksia.</p>')+'<p>Kun omistat koko väriryhmän, valitse tontti rakentaaksesi talon.</p></div>');
}
function pickSeat(purpose){
  const ids=humanSeats(state());
  if(!ids.length)return;
  if(ids.length===1)return seatAction(purpose,ids[0]);
  show("choose","Kuka pelaa?",'<div class="modal-content">'+ids.map(i=>
    button(purpose+"-"+i,esc(state().players[i].name),"secondary")).join("")+'</div>');
}
function seatAction(purpose,who){
  if(purpose==="trade")return tradeForm(who);
  show("bankruptcy","Hakeudutko konkurssiin?",'<div class="modal-content"><p>'+
    esc(state().players[who].name)+' putoaa pelistä pysyvästi. Tontit palautuvat pankille.</p>'+
    button("close","Jatka peliä")+button("confirm-out-"+who,"Hakeudu konkurssiin","secondary")+'</div>');
}
function tradeForm(who){
  const s=state();
  const balance=s.players[who].cash-(s.auction?.leader===who?s.auction.price:0);
  const options=G.board.map((t,i)=>({t,i,o:s.deeds[i].owner})).filter(({i,o})=>o>=0&&o!==who&&G.tradeable(s,i,o));
  if(!options.length){show("trade","Tonttikauppa","<p>Muilla pelaajilla ei vielä ole myytäviä tontteja. Voit tehdä tarjouksen, kun vastustaja omistaa rakentamattoman kohteen.</p>");return;}
  const own=G.holdings(s,who).filter(i=>G.tradeable(s,i,who));
  show("trade","Tee vaihtotarjous",'<form class="form" id="offer-form" data-seat="'+who+'"><label class="field">Haluan ostaa<select name="tile">'+options.map(({t,i,o})=>'<option value="'+i+'">'+t.name+' · '+esc(s.players[o].name)+'</option>').join("")+'</select></label>'+
    '<label class="field">Annan vaihdossa<select name="give"><option value="">Pelkkää rahaa</option>'+own.map(i=>'<option value="'+i+'">'+G.board[i].name+'</option>').join("")+'</select></label>'+
    '<label class="field">Maksan lisäksi (€)<input name="price" type="number" min="0" max="'+balance+'" required step="1" value="'+Math.min(balance,options[0].t.price)+'"></label><button class="action">Lähetä tarjous</button></form>');
}
function review(){
  const s=state(),o=s.offer;if(!o)return;
  const seats=humanSeats(s);
  $("#dialog").dataset.offer=JSON.stringify(o);
  show("review","Ostotarjous",'<div class="modal-content"><p>'+esc(s.players[o.buyer].name)+
    ' tarjoaa kohteesta <strong>'+G.board[o.tile].name+'</strong> '+(o.giveTile!=null?G.board[o.giveTile].name+' + ':'')+
    cash(o.price)+'. Myyjä on '+esc(s.players[o.seller].name)+'.</p>'+
    (seats.includes(o.seller)?button("accept","Hyväksy tarjous")+button("reject","Hylkää tarjous","secondary"):'<p>Odotetaan myyjän päätöstä.</p>')+
    (seats.includes(o.buyer)?button("cancel","Peru tarjous","secondary"):"")+'</div>');
}
function menu(){
  const option=(act,ic,title,detail)=>'<button data-action="'+act+'" class="menu-option">'+icon(ic)+'<span><strong>'+title+'</strong><small>'+detail+'</small></span></button>';
  show("menu","Pelivalikko",'<div class="modal-content">'+(!credentials?option("localform","dice","Uusi paikallispeli","2–4 ihmistä tai bottia samalla laitteella"):"")+option(room?"lobby":"online","room",room?"Oma verkkohuone":"Pelaa verkossa",room?"Huonekoodi "+esc(room.code):"Luo huone tai liity kaverin koodilla")+option("settings","sliders","Asetukset","Nappuloiden liikkumisnopeus")+(credentials?option("leave","power","Palaa paikallispeliin","Sulje verkkopeli tällä laitteella"):"")+'</div>');
}
function settings(){
  const label=paces[paceIndex].label;
  show("settings","Asetukset",'<div class="modal-content"><label for="walk-pace">Nappuloiden liikkumisnopeus</label>'+
    '<output id="pace-label" for="walk-pace">'+label+'</output>'+
    '<input id="walk-pace" type="range" min="0" max="'+(paces.length-1)+'" step="1" value="'+paceIndex+'" aria-valuetext="'+label+'">'+
    '<div class="pace-ends"><span>Hidas</span><span>Pikavauhti</span></div>'+button("close","Valmis")+'</div>');
}
document.addEventListener("input",e=>{
  if(e.target.id!=="walk-pace")return;
  paceIndex=e.target.valueAsNumber;
  const label=paces[paceIndex].label;
  $("#pace-label").value=label;e.target.setAttribute("aria-valuetext",label);
  save(paceKey,paceIndex);
});
function localForm(){
  show("localform","Uusi paikallispeli",'<form id="local-form" class="form"><label class="field">Pelaajien määrä<select name="count">'+[2,3,4].map(n=>'<option '+(n===formCount?"selected":"")+'>'+n+'</option>').join("")+'</select></label>'+
    roundSelect("roundLimit",localRounds)+Array.from({length:formCount},(_,i)=>'<div class="cols"><label class="field">Pelaaja '+(i+1)+'<input name="name'+i+'" maxlength="20" required value="'+esc(formSeats[i].name)+'"></label><label class="field">Ohjaus<select name="bot'+i+'"><option value="0">Ihminen</option><option value="1" '+(formSeats[i].bot?"selected":"")+'>Botti</option></select></label></div>').join("")+'<p>Uusi peli korvaa tämän laitteen paikallispelin.</p><button class="action">Aloita uusi peli</button></form>');
}
function capture(form){const d=new FormData(form);localRounds=Number(d.get("roundLimit"))||30;for(let i=0;i<formCount;i++){if(d.has("name"+i))formSeats[i]={name:String(d.get("name"+i)),bot:d.get("bot"+i)==="1"};}}
function online(tab="create"){
  if(room){lobby();return;}
  const code=new URLSearchParams(location.search).get("huone")||"";
  if(!networkAvailable){show("online","Pelaa verkossa",'<div class="modal-content"><p>Käynnistä verkkopeli pelin kansiosta komennolla <code>npm start</code> ja avaa selaimessa <code>http://localhost:3000</code>.</p><p>Kaverit liittyvät palvelimesi osoitteessa. Samassa Wi-Fi-verkossa käytetään isännän lähiverkko-osoitetta ja porttia 3000.</p></div>');return;}
  show("online","Pelaa verkossa",'<div class="form"><div class="tabs">'+button("create-tab","Luo huone",tab==="create"?"selected":"")+button("join-tab","Liity huoneeseen",tab==="join"?"selected":"")+'</div><form class="form" id="net-form" data-mode="'+tab+'"><label class="field">Pelaajanimi<input required name="name" maxlength="20" value="'+esc(load("kortteli.name")||"")+'" placeholder="Nimesi"></label>'+(tab==="join"?'<label class="field">Huonekoodi<input name="code" maxlength="6" minlength="6" required value="'+esc(code)+'" autocapitalize="characters" placeholder="ABC234"></label>':roundSelect("roundLimit",20)+'<p>Jaa kutsu 1–3 kaverille. Voit sulkea välilehden ja palata samaan peliin tällä selaimella.</p>')+'<button class="action">'+(tab==="create"?"Luo huone":"Liity peliin")+'</button><p class="error" role="status"></p></form></div>');
}
function lobby(){
  if(!room)return;
  const members=room.seats.map((name,i)=>'<div class="lobby-seat" style="--pc:'+colors[i]+'"><span class="avatar">'+art(pieces[i])+'</span><strong>'+esc(name)+'</strong><small>'+(i===room.you?"Sinä":i===0?"Isäntä":"Mukana")+'</small></div>').join("");
  show("lobby",room.game?"Oma huone":"Kaveriaula",'<div class="modal-content"><div class="lobby-card"><span>Huonekoodi</span><strong class="room-code">'+room.code+'</strong><small>'+room.roundLimit+' kierrosta · '+room.seats.length+' / 4 pelaajaa</small></div>'+
    (!room.game?button("copy",icon("users")+" Kopioi kutsulinkki","secondary"):"")+members+
    (room.game?button("close","Palaa peliin"):room.you===0?button("start-room","Aloita verkkopeli","action",room.seats.length<2||busy):'<p>Isäntä aloittaa pelin, kun kaikki ovat mukana.</p>')+
    button("leave","Poistu huoneesta","linkbtn")+'</div>');
}
function rules(){show("rules","Pelisäännöt",'<div class="modal-content"><h3>Kierrä Naantalia</h3><p>Jokaisella on alussa 1 500 €. Heitä kahta noppaa, liiku silmäluvun verran ja nosta 200 € ohittaessasi lähdön. Tuplilla saat uuden heiton. Kolmannet peräkkäiset tuplat vievät suoraan putkaan.</p><h3>Osta ja rakenna</h3><p>Voit ostaa vapaan kohteen laudassa näkyvällä hinnalla tai laittaa sen huutokauppaan. Huutokauppa alkaa puolesta hinnasta, ja jokainen korotus on vähintään 10 €. Jokainen tarjous käynnistää viiden sekunnin kellon uudelleen. Vetäytynyt pelaaja ei voi enää korottaa. Toisen omistamalla tontilla maksat vuokran. Koko väriryhmä tuplaa perusvuokran. Rakenna sen jälkeen omistuksista enintään yksi talo vuorossa ja kolme tontille. Kolmen talon jälkeen voit avata hotellin. Hotellin vuokra on kaksitoista kertaa perusvuokra.</p><h3>Tarjoa kauppaa</h3><p>Kauppa-painikkeella voit tarjota käteistä ja oman rakentamattoman tonttisi toisen tontista myös muiden vuoroilla. Myyjä päättää hyväksyykö tarjouksen. Rakennettuja väriryhmiä ei voi myydä.</p><h3>Voita peli</h3><p>Voit hakeutua konkurssiin milloin tahansa. Jos käteinen ei riitä pakolliseen maksuun, menet konkurssiin. Jäljellä oleva käteinen ja tontit siirtyvät velkojalle. Viimeinen pelaaja voittaa. Viimeisen kierroksen jälkeen voiton ratkaisee käteisen, tonttien ja talojen yhteisarvo. Tasatulos jaetaan.</p></div>');}
function results(){const s=state();show("results","Lopputulokset",'<div class="modal-content">'+s.players.map((p,i)=>({p,i,value:G.worth(s,i)})).sort((a,b)=>Number(a.p.out)-Number(b.p.out)||b.value-a.value).map(({p,value})=>stat(esc(p.name),p.out?"Konkurssi":cash(value))).join("")+button("new","Pelivalikko")+'</div>');}
async function roomStart(){if(!room||busy)return;busy=true;const cred=credentials;try{const data=await request("/api/rooms/"+room.code+"/start","POST",{rev:room.rev},cred.token);if(credentials===cred){close();acceptView(data);}}catch(e){pulse(e.message);}finally{busy=false;render();void sync();}}
document.addEventListener("change",e=>{if(e.target.form?.id==="local-form"&&e.target.name==="count"){capture(e.target.form);formCount=Number(e.target.value);localForm();}});
document.addEventListener("submit",async e=>{
  const form=e.target;e.preventDefault();
  if(form.id==="local-form"){capture(form);if(formSeats.slice(0,formCount).every(x=>x.bot)){pulse("Valitse vähintään yksi ihmispelaaja.");return;}clearRoom();local=G.newGame(formSeats.slice(0,formCount),localRounds);save(localKey,local);close();render();return;}
  const d=new FormData(form);
  if(form.id==="offer-form"){
    const price=Number(d.get("price")),giveTile=d.get("give")===""?null:Number(d.get("give"));
    if(price===0 && giveTile===null){pulse("Valitse vaihtotontti tai tarjoa rahaa.");return;}
    close();await act("offer",{tile:Number(d.get("tile")),giveTile,price},Number(form.dataset.seat));return;
  }
  if(form.id==="net-form"&&!busy){const name=G.cleanName(d.get("name"));if(!name)return;const join=form.dataset.mode==="join";
    busy=true;form.querySelector('button').disabled=true;
    const code=join?String(d.get("code")).trim().toUpperCase():"";
    const pendingKey="kortteli.pending."+serverKey+"."+(join?code:"create");
    let attempt=load(pendingKey,sessionStorage);
    if(!attempt || attempt.name!==name || Date.now()-attempt.at>600000){
      attempt={code:join?code:randomRoomCode(),ticket:randomTicket(),name,at:Date.now()};save(pendingKey,attempt,sessionStorage);
    }
    try{const data=await request("/api/rooms"+(join?"/"+encodeURIComponent(String(d.get("code")).trim().toUpperCase())+"/join":""),"POST",{name,ticket:attempt.ticket,code:attempt.code,roundLimit:Number(d.get("roundLimit"))||20});
      save(pendingKey,null,sessionStorage);
      credentials={code:data.code,token:data.token,server:serverKey};delete data.token;save(roomKey,credentials,sessionStorage);save(lastSeatKey,credentials);save("kortteli.name",name);window.history.replaceState(null,"",inviteUrl(data.code));acceptView(data);lobby();
    }catch(error){if(error.status===409&&!join)save(pendingKey,null,sessionStorage);form.querySelector(".error").textContent=error.message;}finally{busy=false;form.querySelector('button').disabled=false;render();}
  }
});
function setCamera(on){
  $(".board-shell").classList.toggle("in-3d",on);
  renderBoard();
  const control=$(".camera-toggle");
  control.setAttribute("aria-pressed",String(on));
  control.setAttribute("aria-label",on?"Poista 3D-näkymä":"Kytke 3D-näkymä");
}
setCamera(load("kortteli.camera3d")===true);
document.addEventListener("click",async e=>{
  const el=e.target.closest("button");if(!el||el.disabled)return;
  if(el.dataset.tile!==undefined){tileInfo(Number(el.dataset.tile));return;}
  if(el.dataset.player!==undefined){playerInfo(Number(el.dataset.player));return;}
  const a=el.dataset.action;
  if(/^(trade|bankruptcy)-[0-3]$/.test(a)){seatAction(a.split("-")[0],Number(a.at(-1)));return;}
  if(/^confirm-out-[0-3]$/.test(a)){close();await act("bankrupt",{},Number(a.at(-1)));return;}
  if(["accept","reject","cancel"].includes(a)){
    const o=state().offer;close();
    if(o)await act(a,{},a==="cancel"?o.buyer:o.seller);
    return;
  }
  if(["roll","buy","auction","end"].includes(a)){close();await act(a);return;}
  switch(a){
    case "invite":if(room)lobby();else online();break;
    case "camera":{
      const on=!$(".board-shell").classList.contains("in-3d");
      setCamera(on);save("kortteli.camera3d",on);break;
    }
    case "zoom":{
      const viewport=$(".board-viewport"),zoomed=viewport.classList.toggle("zoomed");
      el.setAttribute("aria-pressed",String(zoomed));el.setAttribute("aria-label",zoomed?"Näytä koko lauta":"Suurenna lautaa");
      el.innerHTML=icon(zoomed?"unzoom":"zoom");
      if(zoomed){
        const s=state(),tile=document.getElementById("tile-"+s.players[s.turn].pos);
        const box=viewport.getBoundingClientRect(),to=tile.getBoundingClientRect();
        viewport.scrollLeft+=to.left-box.left-(box.width-to.width)/2;
        viewport.scrollTop+=to.top-box.top-(box.height-to.height)/2;
      }else viewport.scrollTo(0,0);
      break;
    }
    case "board":close();$("#board").scrollIntoView({block:"nearest"});break;
    case "sound":sound=!sound;save("kortteli.sound",sound);if(sound)boardSound("coins");render();break;
    case "close":close();break;case "rules":rules();break;case "new":menu();break;case "localform":localForm();break;case "settings":settings();break;
    case "online":case "create-tab":online("create");break;case "join-tab":online("join");break;case "lobby":lobby();break;case "start-room":await roomStart();break;
    case "log":show("log","Sataman lokikirja",history(journal.lines));break;case "assets":playerInfo(portfolioOwner(state()));break;
    case "bankruptcy":pickSeat(a);break;
    case "trade":if(state().offer)review();else pickSeat(a);break;case "review":review();break;case "results":results();break;
    case "build":{const id=activeId;close();await act("build",{tile:id});break;}
    case "leave":show("leave","Palaa paikallispeliin",'<div class="modal-content"><p>Jos peli on käynnissä, luovutat ja omistuksesi palautuvat pankille. Muut pelaajat voivat jatkaa.</p>'+button("confirm-leave","Poistu huoneesta")+button("lobby","Peruuta","secondary")+'</div>');break;
    case "confirm-leave":{
      if(busy)return;
      if(room&&credentials){busy=true;
        try{await request("/api/rooms/"+room.code+"/leave","POST",{rev:room.rev},credentials.token);}
        catch(error){busy=false;pulse(error.message);await sync();return;}
        busy=false;
      }
      clearRoom();close();render();break;
    }
    case "copy":{const url=new URL(location.href);url.search="";url.hash="";url.searchParams.set("huone",room.code);try{await navigator.clipboard.writeText(url.href);pulse("Kutsulinkki kopioitu.");}catch{show("invite","Kutsulinkki",'<div class="form"><label class="field">Kopioi osoite<input readonly value="'+esc(url.href)+'"></label>'+button("lobby","Takaisin","secondary")+'</div>');$("#modal-body input").select();}break;}
  }
});
render();
if(credentials){void sync();}else if(new URLSearchParams(location.search).has("huone"))online("join");
setInterval(()=>{
  if(!room && !credentials && G.expireAuction(local)){save(localKey,local);render();}
  if(!document.hidden && room?.game?.auction)void sync();
},200);
setInterval(()=>{if(!document.hidden && !room?.game?.auction)void sync();},900);
document.addEventListener("visibilitychange",()=>{if(!document.hidden)void sync();});

