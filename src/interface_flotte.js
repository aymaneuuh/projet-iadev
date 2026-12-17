const singleSummary=el('summary').textContent;
function showTab(fleet){
  el('summary').textContent=fleet?'Shanghai · 50 lots historiques · 500 commandes · flotte et contraintes simulées':singleSummary;
  el('single-panel').hidden=fleet;el('fleet-panel').hidden=!fleet;
  el('tab-single').classList.toggle('chosen',!fleet);el('tab-fleet').classList.toggle('chosen',fleet);
  el('tab-single').setAttribute('aria-pressed',String(!fleet));el('tab-fleet').setAttribute('aria-pressed',String(fleet));
  if(fleet)drawFleet();else drawMap();
}
function fleetDate(row,minutes){
  const d=new Date(date(row.start).getTime()+Math.round(minutes*60)*1000);
  return eta(d);
}
function drawFleet(){
  const row=rows[Number(el('fleet-lot').value)],cap=Number(el('fleet-cap').value),available=Number(el('fleet-max').value),width=Number(el('fleet-window').value);
  const f=forecasts(row),matrix=row.p.map(a=>row.p.map(b=>km(a,b))),windows=simulatedWindows(matrix,f.map(v=>v.slack),width);
  const result=planFleet(matrix,windows,cap,available), time=t=>fleetDate(row,t);
  el('fleet-title').textContent='Lot historique du livreur '+row.id+' · départ '+eta(date(row.start));
  el('fleet-used').textContent=result.feasible?result.vehicles+' / '+available:'—';
  el('fleet-distance').textContent=result.feasible?fmt(result.distance)+' km':'—';
  el('fleet-orders-count').textContent=result.feasible?'10 / 10':'Non planifié';
  el('fleet-status').classList.toggle('warning',!result.feasible);
  el('fleet-status').textContent=result.feasible?'Plan réalisable : 10 colis affectés, toutes les capacités et tous les créneaux simulés respectés.':result.reason==='fleet'?'Aucun plan réalisable avec '+available+' véhicule(s). Il en faut au minimum '+result.minVehicles+' avec ces contraintes. Augmentez la flotte ou la capacité.':'Aucun plan réalisable : au moins un créneau est incompatible avec le trajet et le temps de service.';
  el('fleet-routes').innerHTML=result.routes.map((r,i)=>'<article class="route-card"><div class="route-head"><strong>Véhicule '+(i+1)+'</strong><span>'+r.stops.length+' / '+cap+' colis · '+fmt(r.distance)+' km</span></div><div class="loadbar"><i style="width:'+(100*r.stops.length/cap)+'%"></i></div><p class="route-seq">'+['Départ',...r.stops.map(s=>label(s.id)),'Retour'].join(' → ')+'</p><small>Retour prévu : '+time(r.returnAt)+'</small></article>').join('');
  setProposal('fleet',{kind:'fleet',lot:Number(el('fleet-lot').value),capacity:cap,available,width},result.feasible);
  const scheduled=new Map();
  result.routes.forEach((r,i)=>r.stops.forEach(s=>scheduled.set(s.id,{...s,vehicle:i+1})));
  el('fleet-orders').innerHTML=windows.map(([a,b],i)=>{
    const stop=scheduled.get(i+1);
    // On arrondit l'heure affichée, pas les contraintes utilisées par le solveur.
    return '<tr><td>'+label(i+1)+'</td><td>'+time(a)+' – '+time(b)+'</td><td>'+eta(f[i].when)+'</td><td>'+(stop?'Véhicule '+stop.vehicle:'—')+'</td><td>'+(stop?time(stop.start)+' – '+time(stop.end):'—')+'</td><td><span class="pill '+(stop?'':'urgent')+'">'+(stop?'Respecté':'Non affecté')+'</span></td></tr>';
  }).join('');
}
rows.forEach((r,i)=>el('fleet-lot').add(new Option('Lot du livreur '+r.id+' · '+r.day.split('-').reverse().join('/'),i)));
el('fleet-lot').value='0';
el('tab-single').onclick=()=>showTab(false);el('tab-fleet').onclick=()=>showTab(true);
el('fleet-recalc').onclick=drawFleet;
for(const id of ['fleet-lot','fleet-cap','fleet-max','fleet-window'])el(id).onchange=drawFleet;

