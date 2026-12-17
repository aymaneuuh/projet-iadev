/* Moteur partagé par le navigateur et le serveur. */
function createEngine(model){
const rad=x=>x*Math.PI/180;
function km(a,b){const [x,y]=a.map(rad),[u,v]=b.map(rad),h=Math.sin((u-x)/2)**2+Math.cos(x)*Math.cos(u)*Math.sin((v-y)/2)**2;return 12742*Math.asin(Math.sqrt(Math.min(1,h)))}
function distance(p,r){return r.slice(1).reduce((s,i,j)=>s+km(p[r[j]],p[i]),0)}
function date(s){const [md,time]=s.split(' ');return new Date('2000-'+md+'T'+time+'Z')}
function hour(d){return d.toISOString().slice(11,16)}
function eta(d){return d.toISOString().slice(8,10)+'/'+d.toISOString().slice(5,7)+' '+hour(d)}
function predict(point,accepted){
 const [lat,lng]=point, d=date(accepted), a=Math.floor((lat-30)/model.cell), b=Math.floor((lng-120)/model.cell), t=Math.floor((d.getUTCHours()*60+d.getUTCMinutes())/model.interval), g=model.groups;
 return g.zone_time[a+':'+b+':'+t]??g.zone[a+':'+b]??g.time[t]??model.global;
}
function forecasts(row){return row.orders.map((o,j)=>{
 const minutes=predict(row.p[j+1],o.accepted), when=new Date(date(o.accepted).getTime()+minutes*60000);
 const slack=(when-date(row.start))/60000;
 return {minutes,when,slack,weight:1/(1+Math.max(0,slack)/60)};
})}
// Programmation dynamique exacte. En mode IA : distance + pénalité de rang
// pondérée par l'urgence estimée (0,18 km équivalent par rang et poids).
function solve(points,start,remaining,weights={}){
 const n=remaining.length;if(!n)return [];
 const matrix=points.map(a=>points.map(b=>km(a,b))), memo=new Map();
 function rec(at,mask,rank){
   if(mask===0)return {cost:0,route:[]};
   const key=at+':'+mask;if(memo.has(key))return memo.get(key);
   let best={cost:Infinity,route:[]};
   for(let j=0;j<n;j++)if(mask&(1<<j)){
     const next=remaining[j], rest=rec(next,mask^(1<<j),rank+1);
     const cost=matrix[at][next]+0.18*rank*(weights[next]??0)+rest.cost;
     if(cost<best.cost-1e-10)best={cost,route:[next,...rest.route]};
   }
   memo.set(key,best);return best;
 }
 return rec(start,(1<<n)-1,0).route;
}
function plan(row,mode,n=null){
 const f=forecasts(row), ids=row.orders.map((_,i)=>i+1);
 const weights=mode==='priority'?Object.fromEntries(f.map((o,i)=>[i+1,o.weight])):{};
 const original=mode==='observed'?ids:solve(row.p,0,ids,weights);
 const base=[0,...original], points=row.p.map(p=>[...p]);
 if(n===null)return {points,route:base,base,f,n,mode};
 const done=original.slice(0,n), current=done.at(-1)??0;
 points.push([points[current][0]+0.002,points[current][1]+0.002]);
 const rest=solve(points,11,original.slice(n),weights);
 return {points,route:[0,...done,11,...rest],base,f,n,mode};
}
return {rad,km,distance,date,hour,eta,predict,forecasts,solve,plan};
}
if(typeof module!=='undefined')module.exports={createEngine};

