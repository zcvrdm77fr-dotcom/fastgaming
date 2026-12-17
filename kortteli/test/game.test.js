"use strict";
const test=require("node:test");
const assert=require("node:assert/strict");
const G=require("../game.js");
const fresh=()=>G.newGame([{name:"A"},{name:"B"}]);
const roll=(s,a,b,c=0)=>{const vals=[(a-.5)/6,(b-.5)/6,c];G.apply(s,s.turn,{type:"roll"},()=>vals.shift());};
test("land, buy, rent and advance exactly once",()=>{
  const s=fresh();roll(s,1,2);assert.equal(s.players[0].pos,3);G.apply(s,0,{type:"buy"});
  assert.equal(s.players[0].cash,1400);assert.throws(()=>G.apply(s,0,{type:"buy"}));G.apply(s,0,{type:"end"});
  roll(s,1,2);assert.equal(s.players[1].cash,1490);assert.equal(s.players[0].cash,1410);
  G.apply(s,1,{type:"end"});assert.equal(s.round,2);
});
test("color set, build limit, rent and protected developed sets",()=>{
  const s=fresh();s.deeds[1].owner=0;s.deeds[3].owner=0;
  assert.equal(G.rent(s,1),16);G.apply(s,0,{type:"build",tile:1});assert.equal(G.rent(s,1),32);
  assert.throws(()=>G.apply(s,0,{type:"build",tile:3}));assert.equal(G.tradeable(s,3,0),false);
  assert.equal(G.worth(s,0),1680);
});
test("valid offers require seller consent and cannot be replayed",()=>{
  const s=fresh();s.deeds[1].owner=1;
  G.apply(s,0,{type:"offer",tile:1,price:105});assert.throws(()=>G.apply(s,0,{type:"accept"}));
  G.apply(s,1,{type:"accept"});assert.deepEqual(s.players.map(p=>p.cash),[1395,1605]);assert.equal(s.deeds[1].owner,0);
  assert.throws(()=>G.apply(s,1,{type:"accept"}));assert.equal(s.phase,"roll");
});
test("passing start, time in jail, tax and insolvent players",()=>{
  let s=fresh();s.players[0].pos=26;roll(s,2,2,0);assert.equal(s.players[0].cash,1775);
  s=fresh();s.players[0].pos=19;roll(s,1,1);assert.equal(s.players[0].pos,7);assert.equal(s.players[0].jailed,true);
  G.apply(s,0,{type:"end"});roll(s,4,5);G.apply(s,1,{type:"end"});roll(s,1,1);assert.equal(s.players[0].pos,7);assert.equal(s.players[0].jailed,false);
  s=fresh();s.players[0].pos=10;s.players[0].cash=5;s.deeds[1].owner=0;roll(s,1,1);assert.equal(s.phase,"over");assert.deepEqual(s.winners,[1]);assert.equal(s.deeds[1].owner,-1);
});
test("unpaid rent transfers remaining cash and property to the creditor",()=>{
  const s=fresh();s.deeds[3].owner=1;s.deeds[8]={owner:0,houses:1};s.players[0].cash=4;roll(s,1,2);
  assert.equal(s.players[1].cash,1504);assert.deepEqual(s.deeds[8],{owner:1,houses:1});assert.equal(s.players[0].out,true);
});
test("round limit ranks total net worth and shares a tie",()=>{
  const s=fresh();s.round=G.rounds;s.turn=1;s.phase="end";G.apply(s,1,{type:"end"});assert.deepEqual(s.winners,[0,1]);
});
test("100 reproducible four-player games reach a valid finish",()=>{
  let seed=5;const rng=()=>((seed=(1664525*seed+1013904223)>>>0)/4294967296);
  for(let n=0;n<100;n++){const s=G.newGame(Array.from({length:4},(_,i)=>({name:"B"+i,bot:true})));let turns=0;
    while(s.phase!=="over"&&turns++<1000)G.apply(s,G.actor(s),G.botAction(s),rng);
    assert.ok(s.winners.length>0);assert.ok(s.round<=30);assert.ok(s.players.every(p=>p.cash>=0));}
});

test("Naantali landmarks and Viluluoto's hotel",()=>{
  const names=G.board.map(t=>t.name);
  for(const name of ["Hollit","Ukko-Pekka","Naantalin lukio","Muumimaailma","Prisma","Ruona","Viluluoto"])assert.ok(names.includes(name));
  const s=fresh(),i=names.indexOf("Viluluoto");assert.equal(G.board[i].price,Math.max(...G.board.map(t=>t.price||0)));
  s.deeds[i]={owner:0,houses:3};s.deeds[25].owner=0;
  G.apply(s,0,{type:"build",tile:i});assert.equal(G.rent(s,i),576);assert.equal(s.deeds[i].houses,4);
  s.built=false;assert.equal(G.eligibleBuild(s,i),false);
});
test("third consecutive double sends the roller to jail without a lap payment",()=>{
  const s=fresh();
  roll(s,1,1);G.apply(s,0,{type:"end"});assert.equal(s.turn,0);assert.equal(s.doubles,1);
  roll(s,1,1);G.apply(s,0,{type:"pass"});G.apply(s,0,{type:"end"});assert.equal(s.doubles,2);
  s.players[0].pos=27;const balance=s.players[0].cash;
  roll(s,1,1);assert.equal(s.players[0].pos,7);assert.equal(s.players[0].cash,balance);
  assert.equal(s.players[0].jailed,true);assert.equal(s.lastRoll.steps,0);
  G.apply(s,0,{type:"end"});assert.equal(s.turn,1);assert.equal(s.doubles,0);
});
test("existing saves keep deeds, cash, turn and pending offers on the new board",()=>{
  const s=fresh();delete s.edition;s.deeds[8].owner=1;G.apply(s,0,{type:"offer",tile:8,price:175});
  G.upgradeGame(s);assert.equal(s.edition,"naantali");assert.equal(s.deeds[8].owner,1);assert.equal(s.turn,0);
  G.apply(s,1,{type:"accept"});assert.equal(s.players[0].cash,1325);assert.equal(s.deeds[8].owner,0);
});

test("auction awards one deed and debits only the last bidder",()=>{
  const s=G.newGame([{name:"A"},{name:"B"},{name:"C"}]);
  s.players[0].pos=3;s.phase="buy";
  G.apply(s,0,{type:"auction"});
  assert.equal(G.actor(s),1);assert.equal(G.minimumBid(s),50);
  assert.throws(()=>G.apply(s,0,{type:"bid",price:49}));
  assert.throws(()=>G.apply(s,1,{type:"bid",price:1600}));
  G.apply(s,1,{type:"bid",price:50});G.apply(s,2,{type:"bid",price:60});
  G.apply(s,0,{type:"fold"});G.apply(s,1,{type:"fold"});
  assert.equal(s.deeds[3].owner,2);assert.equal(s.phase,"end");
  assert.deepEqual(s.players.map(p=>p.cash),[1500,1500,1440]);
  assert.throws(()=>G.apply(s,1,{type:"fold"}));
});
test("unsold auction returns the deed to the bank",()=>{
  const s=fresh();s.players[0].pos=3;s.phase="buy";G.apply(s,0,{type:"auction"});
  G.apply(s,1,{type:"fold"});G.apply(s,0,{type:"fold"});
  assert.equal(s.phase,"end");assert.equal(s.deeds[3].owner,-1);
});
test("accepting a land swap settles both deeds and the cash difference",()=>{
  const s=fresh();s.deeds[3].owner=0;s.deeds[1].owner=1;
  assert.throws(()=>G.apply(s,0,{type:"offer",tile:1,giveTile:1,price:0}));
  G.apply(s,0,{type:"offer",tile:1,giveTile:3,price:30});
  assert.equal(s.deeds[1].owner,1);G.apply(s,1,{type:"accept"});
  assert.equal(s.deeds[1].owner,0);assert.equal(s.deeds[3].owner,1);
  assert.deepEqual(s.players.map(p=>p.cash),[1470,1530]);
});
test("short match ends after the twelfth complete round",()=>{
  const s=G.newGame([{name:"A"},{name:"B"}],12);s.round=12;s.turn=1;s.phase="end";
  G.apply(s,1,{type:"end"});assert.equal(s.phase,"over");assert.deepEqual(s.winners,[0,1]);
});

test("shared five-second auction closes once, even after a last-millisecond bid",()=>{
  const s=G.newGame([{name:"A"},{name:"B"},{name:"C"}]);
  s.players[0].pos=3;s.phase="buy";
  const act=(who,type,now,price)=>G.apply(s,who,{type,price},Math.random,now);
  act(0,"auction",1000);
  assert.equal(s.auction.deadline,6000);
  act(2,"bid",5999,50);
  assert.throws(()=>act(2,"bid",6001,80));
  act(1,"fold",6500);
  assert.equal(s.auction.deadline,10999);
  assert.throws(()=>act(1,"bid",7000,100));
  act(0,"bid",10998,90);
  assert.equal(G.expireAuction(s,15997),false);
  assert.throws(()=>act(2,"bid",15998,100));
  assert.equal(G.expireAuction(s,15998),true);
  assert.equal(G.expireAuction(s,15998),false);
  assert.equal(s.deeds[3].owner,0);
  assert.equal(s.players[0].cash,1410);
  assert.equal(s.phase,"end");
});

test("off-turn trades leave normal actions available and reserve the leading bid",()=>{
  const s=G.newGame([{name:"A"},{name:"B"},{name:"C"}]);
  s.deeds[1].owner=2;
  G.apply(s,1,{type:"offer",tile:1,price:200});
  assert.equal(s.phase,"roll");
  G.apply(s,2,{type:"accept"});
  assert.equal(s.turn,0);assert.equal(s.deeds[1].owner,1);
  assert.throws(()=>G.apply(s,1,{type:"roll"}));
  s.players[0].pos=3;s.phase="buy";G.apply(s,0,{type:"auction"});
  G.apply(s,2,{type:"offer",tile:1,price:300});
  G.apply(s,2,{type:"bid",price:1500});
  assert.throws(()=>G.apply(s,1,{type:"accept"}));
  G.apply(s,1,{type:"bankrupt"});
  assert.equal(s.turn,0);assert.equal(s.offer,null);assert.equal(s.deeds[1].owner,-1);
  assert.equal(s.auction.leader,2);
  G.apply(s,0,{type:"bankrupt"});
  assert.deepEqual(s.winners,[2]);
});

test("a bankrupt leader cannot win and the original roller can drop out",()=>{
  const s=G.newGame(["A","B","C","D"].map(name=>({name})));
  s.players[0].pos=3;s.phase="buy";
  G.apply(s,0,{type:"auction"});G.apply(s,2,{type:"bid",price:90});
  G.apply(s,2,{type:"bankrupt"});
  assert.equal(s.auction.leader,null);assert.equal(G.minimumBid(s),50);
  G.apply(s,1,{type:"bid",price:60});G.apply(s,0,{type:"bankrupt"});
  G.expireAuction(s,s.auction.deadline);
  assert.equal(s.turn,1);assert.equal(s.phase,"roll");assert.equal(s.deeds[3].owner,1);
});

test("no bids at timeout and no stale offer when an unrelated player leaves",()=>{
  const s=G.newGame(["A","B","C","D"].map(name=>({name})));
  s.deeds[1].owner=1;
  G.apply(s,2,{type:"offer",tile:1,price:90});
  G.apply(s,3,{type:"bankrupt"});
  assert.equal(s.offer.seller,1);
  G.apply(s,2,{type:"cancel"});
  s.players[0].pos=3;s.phase="buy";G.apply(s,0,{type:"auction"});
  G.expireAuction(s,s.auction.deadline);
  assert.equal(s.deeds[3].owner,-1);assert.equal(s.phase,"end");
});
