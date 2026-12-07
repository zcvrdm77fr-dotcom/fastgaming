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
  G.apply(s,0,{type:"end"});roll(s,1,1);G.apply(s,1,{type:"end"});roll(s,1,1);assert.equal(s.players[0].pos,7);assert.equal(s.players[0].jailed,false);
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
