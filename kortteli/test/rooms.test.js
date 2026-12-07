"use strict";
const test=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),os=require("node:os"),path=require("node:path");
const {makeServer}=require("../server.js");
test("private seats, joined clients, turn checks, stale writes and restart",async t=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),"kortteli-"));let srv,base;
  async function boot(){srv=makeServer({dataDir:dir});await new Promise(r=>srv.listen(0,"127.0.0.1",r));base="http://127.0.0.1:"+srv.address().port;}
  const stop=()=>new Promise(r=>srv.close(r));await boot();t.after(async()=>{await stop();fs.rmSync(dir,{recursive:true,force:true});});
  const get=async(route,token)=>fetch(base+route,{headers:token?{Authorization:"Bearer "+token}:{}});
  const post=async(route,data,token)=>fetch(base+route,{method:"POST",headers:{"Content-Type":"application/json",...(token?{Authorization:"Bearer "+token}:{})},body:JSON.stringify(data)});
  const a=await (await post("/api/rooms",{name:"Eka"})).json();const route="/api/rooms/"+a.code;
  assert.equal((await get(route)).status,403);assert.equal((await post(route+"/start",{rev:a.rev},a.token)).status,409);
  const b=await (await post(route+"/join",{name:"Toka"})).json();assert.notEqual(a.token,b.token);
  const s=await (await post(route+"/start",{rev:b.rev},a.token)).json();assert.equal(s.game.players.length,2);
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
