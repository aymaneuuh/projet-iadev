"""Génère une application HTML autonome avec données réelles et régression exportée."""
from pathlib import Path
import json
from comparer_tournee import ROOT, lots, optimiser

def build():
    model = json.loads((ROOT/"models/modele_portable.json").read_text(encoding="utf-8"))
    rows = []
    seen = set()
    for lot,points in lots(ROOT/"data/delivery_sh.csv"):
        courier = int(lot.courier_id.iloc[0])
        if courier in seen:
            continue
        seen.add(courier)
        obs,opt,route=optimiser(points)
        start=lot.accept_time.max()
        orders=[]
        for item in lot.itertuples():
            orders.append(dict(accepted=item.accept_time, delivered=item.delivery_time))
        rows.append(dict(id=courier,day=lot.jour.iloc[0],start=start,p=points,
                         orders=orders,obs=obs,opt=opt,r=route))
        if len(rows)==50:
            break
    (ROOT/"data/demo_lots.json").write_text(json.dumps(rows,separators=(",",":")),encoding="utf-8")
    template=Path(__file__).with_name("interface_complete.html").read_text(encoding="utf-8-sig")
    page=template.replace("/*__DATA__*/null",json.dumps(rows,separators=(",",":"))) \
                 .replace("/*__MODEL__*/null",json.dumps(model,separators=(",",":")))
    for marker,name in [("/*__ENGINE__*/","moteur_individuel.js"),("/*__AUDIT_UI__*/","interface_validation.js"),("/*__FLEET_SOLVER__*/","planification_flotte.js"),("/*__FLEET_UI__*/","interface_flotte.js")]:
        page=page.replace(marker,Path(__file__).with_name(name).read_text(encoding="utf-8-sig"))
    output=ROOT/"Interface_Complete.html"
    output.write_text(page,encoding="utf-8")
    print(f"{len(rows)} tournees, {output.stat().st_size:,} octets")

if __name__=="__main__":
    build()

