/* Une simulation n'est jamais appliquée automatiquement. */
const online=typeof location!=='undefined'&&['http:','https:'].includes(location.protocol);
const proposals={};
function setProposal(kind,input,feasible){
  proposals[kind]={input,feasible,confirmed:false};
  el(kind+'-confirm').disabled=!online||!feasible;
  el(kind+'-approval').textContent=!online?'Mode hors ligne : lancez le serveur pour valider et journaliser.':!feasible?'Plan irréalisable : validation interdite.':'Proposition calculée, en attente de validation humaine.';
}
async function confirmPlan(kind){
  const p=proposals[kind];if(!online||!p?.feasible||p.confirmed)return;
  const button=el(kind+'-confirm'),status=el(kind+'-approval');
  button.disabled=true;status.textContent='Vérification par le serveur…';
  try{
    const response=await fetch('/api/validation',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...p.input,validated:true})});
    const result=await response.json();
    if(proposals[kind]!==p)return;
    if(!response.ok)throw new Error(result.message||'Validation refusée');
    p.confirmed=true;status.textContent='Plan validé et journalisé. Référence : '+result.id;
  }catch(e){
    if(proposals[kind]===p){button.disabled=false;status.textContent='Validation impossible : '+e.message;}
  }
}
async function refreshJournal(){
  if(!online){el('journal-text').textContent='Lancez le serveur pour accéder au journal persistant.';return;}
  try{
    const r=await fetch('/api/journal');if(!r.ok)throw Error('Journal indisponible');
    const {events}=await r.json();
    el('journal-text').textContent=events.length?events.map(e=>e.at+' · '+e.status+' · '+(e.kind||'requête')+' · '+(e.id||e.code)).join('\n'):'Aucune décision journalisée.';
  }catch(e){el('journal-text').textContent=e.message;}
}
for(const kind of ['single','fleet'])el(kind+'-confirm').onclick=()=>confirmPlan(kind);
el('journal-refresh').onclick=refreshJournal;
