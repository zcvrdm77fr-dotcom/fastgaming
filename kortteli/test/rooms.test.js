"use strict";
const test=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),os=require("node:os"),path=require("node:path");
const {makeServer}=require("../server.js");
test("private seats, joined clients, turn checks, stale writes and restart",async t=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),"kortteli-"));let srv,base;
  async function boot(){srv=makeServer({dataDir:dir});await new Promise(r=>srv.listen(0,"127.0.0.1",r));base="http://127.0.0.1:"+srv.address().port;}
  const stop=()=>new Promise(r=>srv.close(r));await boot();t.after(async()=>{await stop();fs.rmSync(dir,{recursive:true,force:true});});
  const get=async(route,token)=>fetch(base+route,{headers:token?{Authorization:"Bearer "+token}:{}});
  const post=async(route,data,token)=>fetch(base+route,{method:"POST",headers:{"Content-Type":"application/json",...(token?{Authorization:"Bearer "+token}:{})},body:JSON.stringify(data)});
  const origin="https://zcvrdm77fr-dotcom.github.io";
  const preflight=await fetch(base+"/api/rooms",{method:"OPTIONS",headers:{Origin:origin}});
  assert.equal(preflight.status,204);assert.equal(preflight.headers.get("access-control-allow-origin"),origin);
  const create={name:"Eka",code:"ABC234",ticket:"a".repeat(32),roundLimit:12};
  const a=await (await post("/api/rooms",create)).json();
  assert.deepEqual(await (await post("/api/rooms",create)).json(),a);const route="/api/rooms/"+a.code;
  assert.equal((await get(route)).status,403);assert.equal((await post(route+"/start",{rev:a.rev},a.token)).status,409);
  const b=await (await post(route+"/join",{name:"Toka"})).json();assert.notEqual(a.token,b.token);
  const s=await (await post(route+"/start",{rev:b.rev},a.token)).json();assert.equal(s.game.players.length,2);assert.equal(s.game.roundLimit,12);
  assert.equal((await get(route+"?since="+s.rev,b.token)).status,204);
  const retried=await (await post(route+"/join",{name:"Toka",ticket:b.token})).json();
  assert.equal(retried.you,1);assert.equal(retried.rev,s.rev);
  assert.equal((await post(route+"/join",{name:"Myöhässä"})).status,409);
  assert.equal((await post(route+"/act",{rev:s.rev,action:{type:"roll"}},b.token)).status,409);
  const cmd={rev:s.rev,action:{type:"roll"}};
  const results=await Promise.all([post(route+"/act",cmd,a.token),post(route+"/act",cmd,a.token)]);
  assert.deepEqual(results.map(r=>r.status).sort(),[200,409]);
  const view=await (await get(route,b.token)).json();
  assert.equal(view.rev,s.rev+1);assert.equal(view.you,1);assert.equal(view.game.dice.length,2);
  assert.ok(!JSON.stringify(view).includes(a.token));assert.ok(!JSON.stringify(view).includes("key"));
  await stop();await boot();assert.deepEqual(await (await get(route,b.token)).json(),view);
  assert.equal((await post(route+"/leave",{rev:view.rev},a.token)).status,200);
  assert.equal((await get(route,a.token)).status,403);assert.equal((await get(route)).status,403);
  const end=await (await get(route,b.token)).json();assert.deepEqual(end.game.winners,[1]);
  assert.equal((await post(route+"/leave",{rev:end.rev},b.token)).status,200);
  assert.equal((await get(route,b.token)).status,404);
});

test("a shared deadline survives polling and expired rooms settle before accepting another bid",async t=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),"kortteli-auction-"));
  const srv=makeServer({dataDir:dir});
  await new Promise(resolve=>srv.listen(0,"127.0.0.1",resolve));
  t.after(async()=>{await new Promise(resolve=>srv.close(resolve));fs.rmSync(dir,{recursive:true,force:true});});
  const base="http://127.0.0.1:"+srv.address().port+"/api/rooms";
  async function request(path,data,token){
    return fetch(base+path,{method:data?"POST":"GET",headers:{"Content-Type":"application/json",
      ...(token?{Authorization:"Bearer "+token}:{})},body:data?JSON.stringify(data):undefined});
  }
  const a=await (await request("",{name:"A"})).json(),route="/"+a.code;
  const b=await (await request(route+"/join",{name:"B"})).json();
  const c=await (await request(route+"/join",{name:"C"})).json();
  const start=await (await request(route+"/start",{rev:c.rev},a.token)).json();
  const file=path.join(dir,a.code+".json");
  const fixture=JSON.parse(fs.readFileSync(file,"utf8"));
  fixture.game.players[0].pos=3;fixture.game.phase="buy";
  fs.writeFileSync(file,JSON.stringify(fixture));
  const act=(rev,action,who)=>request(route+"/act",{rev,action},who.token);
  const auction=await (await act(start.rev,{type:"auction"},a)).json();
  const bid=await (await act(auction.rev,{type:"bid",price:60},c)).json();
  const seen=await (await request(route,null,b.token)).json();
  assert.equal(bid.game.auction.leader,2);
  assert.equal(seen.game.auction.deadline,bid.game.auction.deadline);
  assert.ok(seen.game.auction.deadline-seen.serverNow<=5000);
  const expired=JSON.parse(fs.readFileSync(file,"utf8"));
  expired.game.auction.deadline=Date.now()-1;
  fs.writeFileSync(file,JSON.stringify(expired));
  assert.equal((await act(bid.rev,{type:"bid",price:80},b)).status,409);
  const done=await (await request(route+"?since="+bid.rev,null,c.token)).json();
  assert.equal(done.game.deeds[3].owner,2);
  assert.equal(done.game.players[2].cash,1440);
  assert.equal(done.game.phase,"end");
  const out=await (await act(done.rev,{type:"bankrupt",who:0},b)).json();
  assert.equal(out.game.players[1].out,true);
  assert.equal(out.game.players[0].out,false);
  assert.equal(out.game.turn,0);
});
