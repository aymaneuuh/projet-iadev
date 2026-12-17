const {planFleet,simulatedWindows}=require('./planification_flotte.js');
const assert=require('node:assert/strict'), fs=require('node:fs'), path=require('node:path');
const km=(a,b)=>{const rad=x=>x*Math.PI/180,[x,y]=a.map(rad),[u,v]=b.map(rad),h=Math.sin((u-x)/2)**2+Math.cos(x)*Math.cos(u)*Math.sin((v-y)/2)**2;return 12742*Math.asin(Math.sqrt(Math.min(1,h)))};
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-6,`${a} != ${b}`);
function verify(result,matrix,windows,cap,max,speed=20,service=3){
  assert.ok(result.feasible);
  assert.ok(result.vehicles<=max);
  assert.equal(result.routes.length,result.vehicles);
  assert.ok(result.vehicles>=Math.ceil(windows.length/cap));
  const visited=[];let total=0;
  for(const route of result.routes){
    assert.ok(route.stops.length<=cap&&route.stops.length>0);
    let at=0,end=0,distance=0;
    for(const s of route.stops){
      assert.ok(s.start>=windows[s.id-1][0]-1e-7&&s.end<=windows[s.id-1][1]+1e-7);
      close(s.arrival,end+matrix[at][s.id]*60/speed);
      close(s.start,Math.max(windows[s.id-1][0],s.arrival));close(s.end,s.start+service);
      distance+=matrix[at][s.id];end=s.end;at=s.id;visited.push(s.id);
    }
    distance+=matrix[at][0];close(route.distance,distance);close(route.returnAt,end+matrix[at][0]*60/speed);total+=distance;
  }
  close(result.distance,total);
  assert.deepEqual(visited.sort((a,b)=>a-b),Array.from({length:windows.length},(_,i)=>i+1));
}
// Référence indépendante exhaustive : toutes les permutations et toutes les coupures.
function brute(matrix,windows,cap){
  const n=windows.length;let best=null;
  function perm(prefix,left){
    if(left.length){for(const id of left)perm([...prefix,id],left.filter(x=>x!==id));return}
    for(let cuts=0;cuts<(1<<(n-1));cuts++){
      let d=0,v=1,t=0,at=0,load=0,ok=true;
      for(let i=0;i<n;i++){
        const id=prefix[i];if(++load>cap){ok=false;break}
        t=Math.max(t+matrix[at][id]*3,windows[id-1][0])+3;d+=matrix[at][id];at=id;
        if(t>windows[id-1][1]+1e-8){ok=false;break}
        if(i===n-1||(cuts&(1<<i))){d+=matrix[at][0];at=0;t=0;load=0;if(i!==n-1)v++;}
      }
      if(ok&&(!best||v<best.vehicles||v===best.vehicles&&d<best.distance))best={vehicles:v,distance:d};
    }
  }
  perm([],Array.from({length:n},(_,i)=>i+1));return best;
}
let exactChecks=0;
for(let seed=0;seed<24;seed++){
  const xy=[[0,0],...Array.from({length:5},(_,i)=>[Math.sin(seed+i*3)*3,Math.cos(seed+i*7)*3])];
  const matrix=xy.map(a=>xy.map(b=>Math.hypot(a[0]-b[0],a[1]-b[1])));
  const windows=Array.from({length:5},(_,i)=>{const a=(seed*17+i*7)%30;return [a,a+15+seed%17]});
  const cap=2+seed%4,ref=brute(matrix,windows,cap),actual=planFleet(matrix,windows,cap,5);
  assert.equal(actual.feasible,Boolean(ref));
  if(ref){verify(actual,matrix,windows,cap,5);assert.equal(actual.vehicles,ref.vehicles);close(actual.distance,ref.distance)}
  exactChecks++;
}
const html=fs.readFileSync(path.join(__dirname,'..','Interface_Complete.html'),'utf8');
const [,json,modelJson]=html.match(/const rows=(.*?), model=(.*?);/);
const rows=JSON.parse(json), model=JSON.parse(modelJson);
function remaining(row){
  return row.orders.map((o,i)=>{
    const [lat,lng]=row.p[i+1],d=new Date('2000-'+o.accepted.replace(' ','T')+'Z'),start=new Date('2000-'+row.start.replace(' ','T')+'Z');
    const a=Math.floor((lat-30)/model.cell),b=Math.floor((lng-120)/model.cell),t=Math.floor((d.getUTCHours()*60+d.getUTCMinutes())/model.interval),g=model.groups;
    const prediction=g.zone_time[a+':'+b+':'+t]??g.zone[a+':'+b]??g.time[t]??model.global;
    return prediction+(d-start)/60000;
  });
}
let scenarios=0,infeasible=0,normalVehicles=0,normalKm=0;
for(const row of rows){
 const matrix=row.p.map(a=>row.p.map(b=>km(a,b)));
 for(const [cap,width] of [[4,60],[2,20],[10,120]]){
    const windows=simulatedWindows(matrix,remaining(row),width);
    const result=planFleet(matrix,windows,cap,10);verify(result,matrix,windows,cap,10);scenarios++;
    if(cap===4){normalVehicles+=result.vehicles;normalKm+=result.distance}
    if(result.vehicles>1){const fail=planFleet(matrix,windows,cap,result.vehicles-1);
      assert.equal(fail.feasible,false);assert.equal(fail.minVehicles,result.vehicles);assert.equal(fail.reason,'fleet');infeasible++}
 }
}
const bad=planFleet([[0,10],[10,0]],[[0,1]],1,1);assert.equal(bad.feasible,false);assert.equal(bad.reason,'windows');
const report={lots:rows.length,scenarios_feasibles:scenarios,flottes_insuffisantes_detectees:infeasible,comparaisons_exhaustives:exactChecks,scenario_standard:{capacity:4,window_minutes:60,total_vehicles:normalVehicles,mean_vehicles:normalVehicles/rows.length,total_distance_closed_km:normalKm}};
fs.writeFileSync(path.join(__dirname,'..','results','validation_flotte.json'),JSON.stringify(report,null,2));console.log(JSON.stringify(report,null,2));
