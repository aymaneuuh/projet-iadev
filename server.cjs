'use strict';
const http=require('node:http');
const fs=require('node:fs');
const path=require('node:path');
const crypto=require('node:crypto');
const {createEngine}=require('./src/moteur_individuel.js');
const {planFleet,simulatedWindows}=require('./src/planification_flotte.js');

const ROOT=__dirname;
const MAX_BODY=8192;
class Problem extends Error {
  constructor(status,code,message){super(message);this.status=status;this.code=code;}
}
function reject(code,message,status=400){throw new Problem(status,code,message)}
function intIn(value,min,max){return Number.isInteger(value)&&value>=min&&value<=max}
function requireKeys(body,keys){
  if(!body||typeof body!=='object'||Array.isArray(body)||Object.keys(body).some(k=>!keys.includes(k))||keys.some(k=>!Object.hasOwn(body,k)))reject('schema','Paramètres manquants ou inconnus.');
}
function checkRoute(route,n){
  if(route.length!==n+1||route[0]!==0||new Set(route).size!==n+1||route.some(x=>!intIn(x,0,n)))reject('invariant','Ordre de livraison invalide.',422);
}
function validatedPlan(body,rows,engine){
  if(!body||typeof body!=='object'||body.validated!==true)reject('confirmation','Confirmation humaine requise.',403);
  if(!intIn(body.lot,0,rows.length-1))reject('lot','Lot inconnu.');
  const row=rows[body.lot];
  if(body.kind==='single'){
    requireKeys(body,['kind','lot','mode','urgentAfter','validated']);
    if(!['distance','priority','observed'].includes(body.mode)||!(body.urgentAfter===null||intIn(body.urgentAfter,0,9)))reject('parameters','Stratégie ou étape invalide.');
    const result=engine.plan(row,body.mode,body.urgentAfter),urgent=body.urgentAfter!==null;
    checkRoute(result.route,urgent?11:10);
    if(urgent&&(result.route[body.urgentAfter+1]!==11||!result.base.slice(0,body.urgentAfter+1).every((x,i)=>x===result.route[i])))reject('prefix','Arrêts effectués modifiés.',422);
    const km=engine.distance(result.points,result.route);
    if(!Number.isFinite(km))reject('distance','Distance invalide.',422);
    return {kind:'single',lot:body.lot,mode:body.mode,urgentAfter:body.urgentAfter,orders:result.route.length-1,route:result.route,distanceKm:km};
  }
  if(body.kind==='fleet'){
    requireKeys(body,['kind','lot','capacity','available','width','validated']);
    if(!intIn(body.capacity,2,10)||!intIn(body.available,1,10)||![20,60,120].includes(body.width))reject('parameters','Contraintes hors limites.');
    const matrix=row.p.map(a=>row.p.map(b=>engine.km(a,b))),windows=simulatedWindows(matrix,engine.forecasts(row).map(v=>v.slack),body.width);
    const result=planFleet(matrix,windows,body.capacity,body.available);
    if(!result.feasible)reject('infeasible',result.minVehicles?'Flotte insuffisante : minimum '+result.minVehicles+' véhicules.':'Créneaux incompatibles.',422);
    const seen=new Set();
    if(result.routes.length>body.available)reject('fleet','Nombre de véhicules invalide.',422);
    for(const route of result.routes){
      if(route.stops.length>body.capacity)reject('capacity','Capacité dépassée.',422);
      for(const stop of route.stops){
        if(!intIn(stop.id,1,10)||seen.has(stop.id))reject('duplicate','Commande manquante ou dupliquée.',422);
        seen.add(stop.id);
        const [open,close]=windows[stop.id-1];
        if(!Number.isFinite(stop.start)||!Number.isFinite(stop.end)||stop.start<open-1e-7||stop.end>close+1e-7)reject('window','Créneau non respecté.',422);
      }
    }
    if(seen.size!==10||!Number.isFinite(result.distance))reject('invariant','Plan incomplet.',422);
    return {kind:'fleet',lot:body.lot,capacity:body.capacity,available:body.available,width:body.width,vehicles:result.vehicles,orders:10,distanceKm:result.distance,routes:result.routes.map(r=>r.stops.map(s=>s.id))};
  }
  reject('kind','Type de plan inconnu.');
}
function readBody(req){
  return new Promise((resolve,rejectPromise)=>{
    let bytes=0,chunks=[];
    req.on('data',chunk=>{
      bytes+=chunk.length;
      if(bytes>MAX_BODY){chunks=[];rejectPromise(new Problem(413,'body_size','Requête trop volumineuse.'))}
      else chunks.push(chunk);
    });
    req.on('end',()=>{if(bytes<=MAX_BODY){try{resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')))}catch{rejectPromise(new Problem(400,'json','JSON invalide.'))}}});
    req.on('error',rejectPromise);
  });
}
function createServer({journalDir=process.env.JOURNAL_DIR||path.join(ROOT,'runtime')}={}){
  const rows=JSON.parse(fs.readFileSync(path.join(ROOT,'data','demo_lots.json'),'utf8'));
  const model=JSON.parse(fs.readFileSync(path.join(ROOT,'models','modele_portable.json'),'utf8'));
  const engine=createEngine(model),html=fs.readFileSync(path.join(ROOT,'Interface_Complete.html'));
  fs.mkdirSync(journalDir,{recursive:true});
  const journal=path.join(journalDir,'journal.jsonl');
  const append=event=>fs.promises.appendFile(journal,JSON.stringify({at:new Date().toISOString(),...event})+'\n',{encoding:'utf8',mode:0o600});
  function send(res,status,data,type='application/json; charset=utf-8'){
    const content=type.startsWith('application/json')?JSON.stringify(data):data;
    res.writeHead(status,{'Content-Type':type,'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','X-Frame-Options':'DENY','Content-Security-Policy':"default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'"});
    res.end(content);
  }
  return http.createServer(async(req,res)=>{
    const url=req.url;
    try{
      if(req.method==='GET'&&url==='/health')return send(res,200,{status:'ok',lots:rows.length});
      if(req.method==='GET'&&(url==='/'||url==='/Interface_Complete.html'))return send(res,200,html,'text/html; charset=utf-8');
      if(req.method==='GET'&&url==='/api/journal'){
        let content='';try{content=await fs.promises.readFile(journal,'utf8')}catch(e){if(e.code!=='ENOENT')throw e}
        const events=content.trim().split('\n').filter(Boolean).slice(-50).map(line=>JSON.parse(line));
        return send(res,200,{events});
      }
      if(req.method==='POST'&&url==='/api/validation'){
        const id=crypto.randomUUID();
        try{
          if(req.headers.origin&&req.headers.origin!=='http://'+req.headers.host&&req.headers.origin!=='https://'+req.headers.host)reject('origin','Origine non autorisée.',403);
          if(!/^application\/json(?:\s*;|$)/i.test(req.headers['content-type']||''))reject('content_type','Content-Type application/json requis.',415);
          const body=await readBody(req),plan=validatedPlan(body,rows,engine);
          await append({id,status:'validé',...plan});
          return send(res,200,{id,plan});
        }catch(e){
          if(!(e instanceof Problem))throw e;
          await append({id,status:'refusé',code:e.code});
          return send(res,e.status,{error:e.code,message:e.message});
        }
      }
      return send(res,404,{error:'not_found',message:'Route inconnue.'});
    }catch(e){
      console.error('Erreur serveur:',e.message);
      if(!res.headersSent)send(res,500,{error:'internal',message:'Serveur ou journal indisponible. Aucune validation confirmée.'});
      else res.end();
    }
  });
}
if(require.main===module){
  const port=Number(process.env.PORT||8080),host=process.env.HOST||'127.0.0.1';
  createServer().listen(port,host,()=>console.log('Projet 25 : http://'+host+':'+port));
}
module.exports={createServer,validatedPlan,Problem};
