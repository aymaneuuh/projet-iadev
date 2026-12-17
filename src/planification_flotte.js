/* CVRPTW exact pour un petit lot. Toutes les durées sont en minutes. */
function planFleet(matrix, windows, capacity, available, speed=20, service=3) {
  const n=windows.length, full=(1<<n)-1, eps=1e-8;
  if(n<1||n>10||!Number.isInteger(capacity)||capacity<1||!Number.isInteger(available)||available<1||!(speed>0)||!(service>=0))throw new Error('Paramètres invalides');
  const travel=(a,b)=>60*matrix[a][b]/speed;
  const sizes=Array(full+1).fill(0);
  for(let mask=1;mask<=full;mask++)sizes[mask]=sizes[mask>>1]+(mask&1);
  // Pour chaque sous-ensemble et dernière destination, conserver les états
  // non dominés (distance parcourue, heure de fin). Attente autorisée.
  const fronts=Array.from({length:full+1},()=>Array.from({length:n+1},()=>[]));
  const best=Array(full+1).fill(null);
  const visit=(from,id,finish)=>{
    const arrival=finish+travel(from,id), start=Math.max(arrival,windows[id-1][0]), end=start+service;
    return end<=windows[id-1][1]+eps?{id,arrival,start,end}:null;
  };
  const insert=(list,candidate)=>{
    if(list.some(s=>s.dist<=candidate.dist+eps&&s.finish<=candidate.finish+eps))return;
    for(let i=list.length-1;i>=0;i--)if(candidate.dist<=list[i].dist+eps&&candidate.finish<=list[i].finish+eps)list.splice(i,1);
    list.push(candidate);
  };
  for(let id=1;id<=n;id++){
    const s=visit(0,id,0);
    if(s)fronts[1<<(id-1)][id].push({dist:matrix[0][id],finish:s.end,stops:[s]});
  }
  for(let mask=1;mask<=full;mask++){
    if(sizes[mask]>capacity)continue;
    for(let last=1;last<=n;last++)for(const s of fronts[mask][last]){
      const closed={distance:s.dist+matrix[last][0],returnAt:s.finish+travel(last,0),stops:s.stops};
      if(!best[mask]||closed.distance<best[mask].distance-eps||(Math.abs(closed.distance-best[mask].distance)<=eps&&closed.returnAt<best[mask].returnAt))best[mask]=closed;
      if(sizes[mask]===capacity)continue;
      for(let id=1;id<=n;id++){
        const bit=1<<(id-1);if(mask&bit)continue;
        const v=visit(last,id,s.finish);
        if(v)insert(fronts[mask|bit][id],{dist:s.dist+matrix[last][id],finish:v.end,stops:[...s.stops,v]});
      }
    }
  }
  // Partition exacte du lot : priorité au minimum de véhicules, puis kilomètres.
  const memo=new Map([[0,{vehicles:0,distance:0,routes:[]}]]);
  function partition(mask){
    if(memo.has(mask))return memo.get(mask);
    const first=mask&-mask;let optimum=null;
    for(let sub=mask;sub;sub=(sub-1)&mask){
      if(!(sub&first)||!best[sub])continue;
      const rest=partition(mask^sub);if(!rest)continue;
      const candidate={vehicles:rest.vehicles+1,distance:rest.distance+best[sub].distance,routes:[best[sub],...rest.routes]};
      if(!optimum||candidate.vehicles<optimum.vehicles||(candidate.vehicles===optimum.vehicles&&candidate.distance<optimum.distance-eps))optimum=candidate;
    }
    memo.set(mask,optimum);return optimum;
  }
  const result=partition(full);
  if(!result)return {feasible:false,minVehicles:null,routes:[],reason:'windows'};
  if(result.vehicles>available)return {feasible:false,minVehicles:result.vehicles,routes:[],reason:'fleet'};
  return {...result,minVehicles:result.vehicles,feasible:true};
}
// Les créneaux ne sont PAS des promesses présentes dans LaDe. Ils sont
// construits à partir des délais estimés et d'un scénario synthétique.
function simulatedWindows(matrix,remaining,width,speed=20){
  return remaining.map((slack,i)=>{
    const direct=60*matrix[0][i+1]/speed;
    const open=Math.max(0,Math.min(120,Math.round(slack))-15,Math.ceil(direct)-5);
    return [open,open+width];
  });
}
if(typeof module!=='undefined')module.exports={planFleet,simulatedWindows};
