'use strict';
const {test,before,after}=require('node:test');
const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {createServer}=require('../server.cjs');
let server,base,dir;
before(async()=>{
  dir=fs.mkdtempSync(path.join(os.tmpdir(),'projet25-api-'));
  server=createServer({journalDir:dir});
  await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve)});
  base='http://127.0.0.1:'+server.address().port;
});
after(async()=>{
  if(server?.listening)await new Promise(resolve=>server.close(resolve));
  // Les fichiers temporaires de test sont laissés au système.
});
const single={kind:'single',lot:0,mode:'distance',urgentAfter:null,validated:true};
const fleet={kind:'fleet',lot:0,capacity:4,available:4,width:60,validated:true};
async function post(body,options={}){
  return fetch(base+'/api/validation',{method:'POST',headers:{'Content-Type':'application/json',...options.headers},body:options.raw??JSON.stringify(body)});
}
test('healthcheck, application et restriction des chemins',async()=>{
  const health=await fetch(base+'/health');assert.equal(health.status,200);assert.equal((await health.json()).lots,50);
  const page=await fetch(base+'/');assert.equal(page.status,200);const html=await page.text();assert.match(html,/Validation humaine/);const [,lots,model]=html.match(/const rows=(.*?), model=(.*?);/);assert.deepEqual(JSON.parse(lots),JSON.parse(fs.readFileSync(path.join(__dirname,'..','data','demo_lots.json'),'utf8')));assert.deepEqual(JSON.parse(model),JSON.parse(fs.readFileSync(path.join(__dirname,'..','models','modele_portable.json'),'utf8')));assert.equal(page.headers.get('x-content-type-options'),'nosniff');
  for(const p of ['/server.cjs','/data/demo_lots.json','/runtime/journal.jsonl','/unknown'])assert.equal((await fetch(base+p)).status,404);
});
test('validation de la tournée et replanification urgente',async()=>{
  let r=await post(single);assert.equal(r.status,200);let x=await r.json();assert.equal(x.plan.orders,10);assert.ok(x.id);assert.equal(x.plan.route.length,11);
  r=await post({...single,mode:'priority',urgentAfter:3});assert.equal(r.status,200);x=await r.json();assert.equal(x.plan.route[4],11);assert.equal(x.plan.orders,11);
});
test('validation de flotte et refus de capacité impossible',async()=>{
  let r=await post(fleet);assert.equal(r.status,200);const plan=(await r.json()).plan;assert.equal(plan.vehicles,3);assert.equal(plan.orders,10);assert.ok(plan.routes.every(r=>r.length<=4));
  r=await post({...fleet,available:2});assert.equal(r.status,422);assert.equal((await r.json()).error,'infeasible');
});
test('confirmation, types, valeurs limites et champs inconnus',async()=>{
  for(const [body,status] of [[{...single,validated:false},403],[{...single,lot:50},400],[{...single,urgentAfter:10},400],[{...single,mode:'fake'},400],[{...single,arbitrary:'not allowed'},400],[{...fleet,capacity:0},400],[{...fleet,width:1},400],[{...single,kind:'unknown'},400],[null,403]]){
    const r=await post(body);assert.equal(r.status,status);
  }
});
test('requêtes mal formées, origine et limite de taille',async()=>{
  assert.equal((await post({}, {raw:'{' })).status,400);
  assert.equal((await post(single,{headers:{'Content-Type':'text/plain'}})).status,415);
  assert.equal((await post(single,{headers:{Origin:'https://example.invalid'}})).status,403);
  assert.equal((await post({}, {raw:'"'+ 'x'.repeat(9000)+'"'})).status,413);
});
test('journal persistant : validations et refus, sans données personnelles brutes',async()=>{
  const response=await fetch(base+'/api/journal');assert.equal(response.status,200);const {events}=await response.json();
  assert.ok(events.filter(e=>e.status==='validé').length>=3);assert.ok(events.some(e=>e.status==='refusé'&&e.code==='infeasible'));
  const lines=fs.readFileSync(path.join(dir,'journal.jsonl'),'utf8').trim().split('\n').map(JSON.parse);
  assert.equal(lines.length,events.length);assert.ok(lines.every(e=>e.id&&e.at&&!('gps' in e)&&!('courier_id' in e)));
});

