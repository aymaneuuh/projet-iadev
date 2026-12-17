/* Vérifie le planificateur embarqué et les interactions sans dépendance externe. */
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict');
const html=fs.readFileSync(path.join(__dirname,'..','Interface_Complete.html'),'utf8');
const source=html.match(/<script>([\s\S]*?)<\/script>/)[1];
const elems=new Map();
const context2d=new Proxy({},{get:(_,k)=>()=>{}});
const elements={
 getElementById:id=>{
   if(!elems.has(id))elems.set(id,{value:id==='mode'?'distance':id==='step'?'3':'0',add(){},classList:{toggle(){}},clientWidth:780,clientHeight:340,getContext(){return context2d}});
   return elems.get(id);
 }
};
const context=vm.createContext({console,document:elements,Option:function(){},window:{devicePixelRatio:1,addEventListener(){}}});
vm.runInContext(source,context);
const checks=vm.runInContext(`
let scenarios=0, priorityChanges=0, predictions=0;
function check(condition,message){if(!condition)throw new Error(message)}
for (const row of rows){
 const f=forecasts(row);
 check(f.length===10,'10 predictions expected');
 f.forEach(v=>{check(Number.isFinite(v.minutes)&&v.minutes>=0,'invalid prediction');predictions++});
 const shortest=plan(row,'distance');
 check(Math.abs(distance(shortest.points,shortest.route)-row.opt)<1e-8,'shortest path differs from Python reference');
 const observed=plan(row,'observed');
 check(Math.abs(distance(observed.points,observed.route)-row.obs)<1e-8,'observed route differs');
 const p=plan(row,'priority');
 if(p.route.join(',')!==shortest.route.join(','))priorityChanges++;
 for(const mode of ['distance','priority','observed']){
   const base=plan(row,mode);
   check(base.route.length===11 && new Set(base.route).size===11,'original route invalid');
   for(let n=0;n<=9;n++){
     const result=plan(row,mode,n);
     check(result.route.length===12 && new Set(result.route).size===12,'urgent route loses or duplicates stops');
     check(result.route.slice(0,n+1).join(',')===base.route.slice(0,n+1).join(','),'completed prefix changed');
     check(result.route[n+1]===11,'urgent parcel not next');
     check(Number.isFinite(distance(result.points,result.route)),'invalid distance');
     if(mode==='distance'){
       const naive=[...base.route.slice(0,n+1),11,...base.route.slice(n+1)];
       check(distance(result.points,result.route)<=distance(result.points,naive)+1e-8,'replanned suffix not optimal');
     }
     scenarios++;
   }
 }
}
({rows:rows.length,scenarios,priorityChanges,predictions});
`,context);
assert.equal(checks.rows,50);assert.equal(checks.scenarios,1500);assert.equal(checks.predictions,500);
assert.ok(checks.priorityChanges>0,'priority mode should change at least one route');
assert.ok(elems.get('sequence').textContent.startsWith('Départ'));
elems.get('trigger').onclick();assert.ok(elems.get('sequence').textContent.includes('U'));
elems.get('step').value='8';elems.get('step').onchange();
assert.equal(elems.get('sequence').textContent.split(' → ')[9],'U');
elems.get('trigger').onclick();assert.ok(!elems.get('sequence').textContent.includes('U'));
elems.get('courier').value='49';elems.get('courier').onchange();assert.ok(elems.get('orders').innerHTML.includes('min'));
console.log(JSON.stringify(checks,null,2));

