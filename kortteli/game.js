/* Kortteli · shared rules for browsers and the room server. MIT licensed. */
(function (root, factory) {
  const game = factory();
  if (typeof module === "object" && module.exports) module.exports = game;
  else root.Kortteli = game;
})(globalThis, function () {
  "use strict";
  const groups = [
    ["Kotikadut", "#e7a951"], ["Kohtaamispaikat", "#ba97ff"], ["Kauppapaikat", "#61cd86"],
    ["Asuinkorttelit", "#62b9ff"], ["Rantaraitti", "#45d4d0"], ["Historialliset pihat", "#f89085"],
    ["Huvikorttelit", "#f083bc"], ["Saaristo", "#ffcb59"], ["Satamat", "#a9b8cb"]
  ];
  const plot = (name, group, price, art) => ({name, group, price, art, type: group === 8 ? "station" : "plot"});
  const special = (name, type, art=type) => ({name, type, art});
  const board = [
    special("Lähtö","start"), plot("Karvetti",0,80,"houses"), special("Sattuma","chance"), plot("Taimo",0,100,"grove"),
    plot("Hollit",1,120,"hangout"), plot("Naantalin lukio",1,140,"school"), plot("Naantalin satama",8,180,"ferry"), special("Putka","jail"),
    plot("Prisma",2,160,"prisma"), special("Sattuma","chance"), plot("Ukko-Pekka",2,180,"market"), plot("Ruona",3,200,"apartments"),
    special("Laiturimaksu","tax","anchor"), plot("Maijamäki",3,220,"houses"), special("Uimaranta","park","beach"),
    plot("Nunnalahti",4,240,"beach"), special("Sattuma","chance"), plot("Kuparivuori",4,260,"hill"), plot("Vanhakaupunki",5,280,"oldtown"),
    plot("Kultaranta",5,300,"manor"), plot("Vierasvenesatama",8,180,"sail"), special("Mene putkaan","gojail"),
    plot("Kailo",6,320,"grove"), special("Sattuma","chance"), plot("Muumimaailma",6,340,"tower"),
    plot("Luonnonmaa",7,360,"bridge"), special("Kiinteistövero","tax"), plot("Viluluoto",7,480,"crown")
  ];
  const maxLevel = 4;
  const levelName = level => level === maxLevel ? "Hotelli" : level ? level + (level === 1 ? " talo" : " taloa") : "Rakentamaton";
  const rounds = 30;
  function cleanName(value) { return String(value || "").trim().replace(/[\u0000-\u001f\u007f]/g,"").slice(0,20); }
  function newGame(seats, roundLimit=rounds) {
    if (!Array.isArray(seats) || seats.length < 2 || seats.length > 4) throw Error("Pelaajia tarvitaan 2–4.");
    if(![12,20,30].includes(roundLimit))throw Error("Tuntematon kierrosmäärä.");
    return { version:1, roundLimit, auction:null, edition:"naantali", doubles:0, extraTurn:false, lastRoll:null, players:seats.map((s,i)=>({name:cleanName(s.name)||"Pelaaja "+(i+1),bot:!!s.bot,cash:1500,pos:0,jailed:false,out:false})),
      deeds:board.map(()=>({owner:-1,houses:0})),turn:0,round:1,phase:"roll",dice:null,offer:null,
      built:false,notice:"",winners:[],log:["Peli alkoi. Jokainen sai 1 500 €."] };
  }
  function upgradeGame(s) {
    if(s?.phase==="trade")s.phase=s.offer.resume;
    if(s?.auction && !s.auction.deadline)s.auction.deadline=Date.now()+5000;
    if(s && s.edition!=="naantali"){
      s.edition="naantali";s.doubles=0;s.extraTurn=false;s.lastRoll=null;
      s.notice="Peli jatkuu Naantalissa. Omistukset ja kassat säilyivät.";
      s.log=[s.notice];
    }
    return s;
  }
  function log(s, msg) { s.notice = msg; s.log.unshift(msg); if(s.log.length>60)s.log.pop(); }
  function holdings(s, who) { return board.map((_,i)=>i).filter(i=>s.deeds[i].owner===who); }
  function full(s, who, g) { return board.every((t,i)=>t.group!==g || s.deeds[i].owner===who); }
  function buildCost(i) { return Math.ceil(board[i].price/100)*40; }
  function rent(s,i) {
    const t=board[i], d=s.deeds[i]; if(!t.price)return 0;
    if(t.type==="station")return d.owner>=0 && full(s,d.owner,8)?60:30;
    const base=Math.round(t.price/10);
    return base * (d.houses===maxLevel ? 12 : d.houses ? 2+d.houses*2 : d.owner>=0 && full(s,d.owner,t.group) ? 2 : 1);
  }
  function worth(s,who) { return holdings(s,who).reduce((sum,i)=>sum+board[i].price+buildCost(i)*s.deeds[i].houses,s.players[who].cash); }
  function finish(s,ids) { s.phase="over";s.offer=null;s.auction=null;s.extraTurn=false;s.winners=ids;log(s,(ids.length>1?"Tasapeli: ":"Voittaja: ")+ids.map(i=>s.players[i].name).join(", ")+"."); }
  function payment(s,who,amount,to=-1) {
    const p=s.players[who];const paid=Math.min(amount,p.cash); p.cash-=paid;
    if(to>=0)s.players[to].cash+=paid;
    if(paid===amount)return;
    if(s.offer && [s.offer.buyer,s.offer.seller].includes(who))s.offer=null;
    p.out=true; holdings(s,who).forEach(i=>{s.deeds[i]={owner:to,houses:to<0?0:s.deeds[i].houses};});
    log(s,p.name+" ajautui konkurssiin.");
    const alive=s.players.map((_,i)=>i).filter(i=>!s.players[i].out);
    if(alive.length===1)finish(s,alive);
  }
  function arrive(s, rand) {
    const p=s.players[s.turn],i=p.pos,t=board[i],d=s.deeds[i];s.phase="end";
    if(t.price){
      if(d.owner<0){s.phase="buy";log(s,p.name+" saapui ruutuun "+t.name+".");}
      else if(d.owner!==s.turn){const amount=rent(s,i);log(s,p.name+" maksaa vuokraa "+amount+" € pelaajalle "+s.players[d.owner].name+".");payment(s,s.turn,amount,d.owner);}
      else log(s,p.name+" saapui omaan ruutuunsa "+t.name+".");
    } else if(t.type==="tax"){const amount=i===12?100:150;log(s,p.name+" maksaa veroa "+amount+" €.");payment(s,s.turn,amount);}
    else if(t.type==="gojail"){p.pos=7;p.jailed=true;s.extraTurn=false;log(s,p.name+" joutui putkaan ja lepää seuraavan vuoron.");}
    else if(t.type==="chance"){
      const card=Math.floor(rand()*5);
      if(card===4){p.pos=0;p.cash+=200;log(s,"Sattuma: veden ääreltä lähtöön. "+p.name+" saa 200 €.");}
      else {const [desc,delta]=[["Myyntipäivä Naantalin torilla",75],["Vierasvenesataman yömaksu",-40],["Viluluodon kesäjuhlat",120],["Laiturin kunnostus",-80]][card];
        log(s,"Sattuma: "+desc+". "+p.name+(delta>0?" saa ":" maksaa ")+Math.abs(delta)+" €.");
        if(delta>0)p.cash+=delta;else payment(s,s.turn,-delta);}
    } else log(s,p.name+" saapui ruutuun "+t.name+".");
  }
  function next(s) {
    if(s.extraTurn && !s.players[s.turn].out && !s.players[s.turn].jailed){
      s.phase="roll";s.extraTurn=false;s.dice=null;s.notice="Tuplaheitto! Heitä uudelleen.";return;
    }
    s.extraTurn=false;s.doubles=0;
    let n=s.turn;
    do { n=(n+1)%s.players.length; if(n===0)s.round++; } while(s.players[n].out);
    if(s.round>(s.roundLimit||rounds)){
      s.round=s.roundLimit||rounds;
      const alive=s.players.map((_,i)=>i).filter(i=>!s.players[i].out);
      const best=Math.max(...alive.map(i=>worth(s,i)));finish(s,alive.filter(i=>worth(s,i)===best));return;
    }
    s.turn=n;s.phase="roll";s.built=false;s.notice="";s.dice=null;
  }
  function eligibleBuild(s,i) {
    const t=board[i],d=s.deeds[i];return !!t && t.type==="plot" && d.owner===s.turn && d.houses<maxLevel && !s.built &&
      full(s,s.turn,t.group) && s.players[s.turn].cash>=buildCost(i);
  }
  function tradeable(s,i,who) {return Number.isInteger(i) && board[i]?.price && s.deeds[i].owner===who && !board.some((t,k)=>t.group===board[i].group && s.deeds[k].houses>0);}
  function minimumBid(s){
    const a=s.auction;
    return a.leader===null?Math.ceil(board[a.tile].price/20)*10:a.price+10;
  }
  function advanceAuction(s,after){
    const a=s.auction;
    const order=s.players.map((_,i)=>(after+i+1)%s.players.length);
    const challengers=order.filter(i=>i!==a.leader && a.bidders.includes(i));
    if(!challengers.length)return closeAuction(s);
    // Suggested local seat / next bot only. Human bids are simultaneous.
    a.active=challengers.find(i=>s.players[i].bot)??challengers[0];
  }
  function expireAuction(s,now=Date.now()){
    if(!s?.auction || now<s.auction.deadline)return false;
    closeAuction(s);
    return true;
  }
  function closeAuction(s){
    const a=s.auction;
    if(a.leader===null)log(s,"Ei tarjouksia. "+board[a.tile].name+" jäi pankille.");
    else{
      s.players[a.leader].cash-=a.price;s.deeds[a.tile].owner=a.leader;
      log(s,"Huutokaupan voitti "+s.players[a.leader].name+" ("+board[a.tile].name+", "+a.price+" €).");
    }
    s.phase="end";s.auction=null;
    if(s.players[s.turn].out)next(s);
  }
  function openAuction(s,now){
    const ids=s.players.map((_,i)=>i).filter(i=>!s.players[i].out);
    s.auction={tile:s.players[s.turn].pos,price:0,leader:null,bidders:ids,active:s.turn,deadline:now+5000};
    s.phase="auction";log(s,"Huutokauppa alkoi: "+board[s.auction.tile].name+".");
    advanceAuction(s,s.turn);
  }
  function spendable(s,who){
    return s.players[who].cash-(s.auction?.leader===who?s.auction.price:0);
  }
  function validOffer(s,o){
    return tradeable(s,o.tile,o.seller) && (o.giveTile===null || tradeable(s,o.giveTile,o.buyer)) &&
      spendable(s,o.buyer)>=o.price && !s.players[o.buyer].out && !s.players[o.seller].out;
  }
  function apply(s, who, action, rand=Math.random, now=Date.now()) {
    const invalid=()=>{throw Error("Siirto ei ole mahdollinen.");};
    if(!action || !Number.isInteger(who) || !s.players[who] || s.players[who].out || s.phase==="over")invalid();
    if(s.auction && now>=s.auction.deadline)invalid();
    if(action.type==="bankrupt"){resign(s,who,now);return s;}
    if(action.type==="offer"){
      const {tile,price,giveTile=null}=action,seller=s.deeds[tile]?.owner;
      const offer={seller,buyer:who,tile,giveTile,price};
      if(s.offer || !(seller>=0) || seller===who || !Number.isSafeInteger(price) || price<0 ||
         (giveTile===null && price===0) || !validOffer(s,offer))invalid();
      s.offer=offer;
      log(s,s.players[who].name+" tarjoaa "+price+" € kohteesta "+board[tile].name+".");
      return s;
    }
    if(["accept","reject","cancel"].includes(action.type)){
      const o=s.offer;
      if(!o || who!==(action.type==="cancel"?o.buyer:o.seller))invalid();
      if(action.type==="accept"){
        if(!validOffer(s,o))invalid();
        s.players[o.buyer].cash-=o.price;s.players[o.seller].cash+=o.price;s.deeds[o.tile].owner=o.buyer;
        if(o.giveTile!=null)s.deeds[o.giveTile].owner=o.seller;
        log(s,board[o.tile].name+" vaihtoi omistajaa ("+(o.giveTile!=null?board[o.giveTile].name+" + ":"")+o.price+" €).");
      }else log(s,s.players[who].name+(action.type==="cancel"?" perui tarjouksen.":" hylkäsi tarjouksen."));
      s.offer=null;return s;
    }
    if(s.phase==="auction"){
      const a=s.auction;
      if(!a.bidders.includes(who) || a.leader===who)invalid();
      if(action.type==="bid"){
        if(!Number.isSafeInteger(action.price)||action.price<minimumBid(s)||action.price>s.players[who].cash)invalid();
        a.price=action.price;a.leader=who;a.deadline=now+5000;
        log(s,s.players[who].name+" tarjoaa "+a.price+" € kohteesta "+board[a.tile].name+".");
      }else if(action.type==="fold"){a.bidders=a.bidders.filter(id=>id!==who);}
      else invalid();
      advanceAuction(s,who);return s;
    }
    if(who!==s.turn)invalid();
    const p=s.players[who], i=p.pos;
    switch(action.type){
      case "roll":
        if(s.phase!=="roll")invalid();
        if(p.jailed){p.jailed=false;s.phase="end";log(s,p.name+" vapautui putkasta. Vuoro päättyy.");break;}
        s.dice=[1+Math.floor(rand()*6),1+Math.floor(rand()*6)];
        {
          const steps=s.dice[0]+s.dice[1];
          const double=s.dice[0]===s.dice[1];
          s.doubles=double?(s.doubles||0)+1:0;
          s.extraTurn=double;
          const move={id:(s.lastRoll?.id||0)+1,who,from:i,steps,to:i};
          s.lastRoll=move;
          if(s.doubles===3){
            p.pos=7;p.jailed=true;s.phase="end";s.extraTurn=false;move.steps=0;
            log(s,p.name+" heitti kolmannet tuplat ja joutui putkaan.");
          }else{
            const dest=i+steps;
            if(dest>=board.length){p.cash+=200;log(s,p.name+" ohitti lähdön ja sai 200 €.");}
            p.pos=dest%board.length;
            log(s,p.name+" heitti "+s.dice.join(" + ")+(double?" (tuplat).":"."));
            arrive(s,rand);
          }
          move.to=p.pos;
        }break;
      case "buy":
        if(s.phase!=="buy" || s.deeds[i].owner!==-1 || p.cash<board[i].price)invalid();
        p.cash-=board[i].price;s.deeds[i].owner=who;s.phase="end";log(s,p.name+" osti kohteen "+board[i].name+" ("+board[i].price+" €).");break;
      case "auction":
        if(s.phase!=="buy" || s.deeds[i].owner!==-1)invalid();
        openAuction(s,now);break;
      case "pass":
        if(s.phase!=="buy")invalid();s.phase="end";log(s,p.name+" jätti kohteen "+board[i].name+" pankille.");break;
      case "end":if(s.phase!=="end")invalid();next(s);break;
      case "build":
        if(!["roll","end"].includes(s.phase)||!Number.isInteger(action.tile)||!eligibleBuild(s,action.tile))invalid();
        p.cash-=buildCost(action.tile);s.deeds[action.tile].houses++;s.built=true;log(s,p.name+(s.deeds[action.tile].houses===maxLevel?" avasi hotellin: ":" rakensi talon: ")+board[action.tile].name+".");break;
      default:invalid();
    }
    if(p.out && s.phase!=="over")next(s);
    return s;
  }
  function resign(s,who,now=Date.now()) {
    const p=s.players[who];
    if(!p || p.out || s.phase==="over")return;
    if(s.offer && (s.offer.seller===who || s.offer.buyer===who))s.offer=null;
    p.out=true;p.cash=0;
    for(const i of holdings(s,who))s.deeds[i]={owner:-1,houses:0};
    log(s,p.name+" luovutti. Tontit palautettiin pankille.");
    const alive=s.players.map((_,i)=>i).filter(i=>!s.players[i].out);
    if(alive.length===1)finish(s,alive);
    else if(s.auction){
      const a=s.auction;
      a.bidders=a.bidders.filter(id=>id!==who);
      if(a.leader===who){a.leader=null;a.price=0;a.deadline=now+5000;}
      advanceAuction(s,who);
    }else if(s.turn===who)next(s);
  }
  function actor(s){return s.auction?.active??s.turn;}
  function botActor(s){return s.offer && s.players[s.offer.seller].bot?s.offer.seller:actor(s);}
  function botAction(s){
    const who=botActor(s),p=s.players[who];
    if(s.offer?.seller===who){
      const o=s.offer;
      const value=o.price+(o.giveTile!=null?board[o.giveTile].price:0);
      const target=board[o.tile].price*(full(s,who,board[o.tile].group)?1.8:1.2);
      return {type:validOffer(s,o) && value>=Math.ceil(target)?"accept":"reject"};
    }
    if(s.phase==="auction"){
      const min=minimumBid(s),tile=board[s.auction.tile];
      const ceiling=Math.round(tile.price*(holdings(s,who).some(i=>board[i].group===tile.group)?1.35:1.04));
      return min<=Math.min(ceiling,p.cash-80)?{type:"bid",price:min}:{type:"fold"};
    }
    if(s.phase==="roll" || s.phase==="end"){
      const tile=holdings(s,who).find(i=>eligibleBuild(s,i)&&p.cash>buildCost(i)+170);
      if(tile!==undefined)return {type:"build",tile};
    }
    if(s.phase==="buy")return {type:p.cash>=board[p.pos].price+90?"buy":"auction"};
    return {type:s.phase==="roll"?"roll":"end"};
  }
  return {board,groups,rounds,maxLevel,levelName,upgradeGame,cleanName,newGame,holdings,full,buildCost,rent,worth,eligibleBuild,tradeable,minimumBid,expireAuction,apply,resign,actor,botActor,botAction};
});
