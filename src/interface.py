"""Construit le tableau de bord autonome à partir des tournées de Shanghai."""
import json
from pathlib import Path
from comparer_tournee import ROOT, lots, optimiser, km

def scenarios(points, route):
    resultats = {}
    for n in (3, 5, 7):
        position = points[route[n-1]]
        urgence = [v+0.002 for v in position]
        reste = route[n:]
        _, _, suite = optimiser([urgence]+[points[i] for i in reste])
        ordre = [*route[:n],11,*[reste[i-1] for i in suite]]
        coords = points+[urgence]
        distance = sum(km(coords[a],coords[b]) for a,b in zip([0]+ordre,ordre))
        assert ordre[:n]==list(route[:n]) and sorted(ordre)==list(range(1,12))
        resultats[n] = dict(u=urgence,r=ordre,d=distance)
    return resultats

def main():
    livreurs = {}
    for lot, pts in lots(ROOT/'data/delivery_sh.csv'):
        ident = int(lot.courier_id.iloc[0])
        if ident in livreurs:
            continue
        obs,opt,route = optimiser(pts)
        livreurs[ident] = dict(id=ident,jour=lot.jour.iloc[0],p=pts,r=route,
                               obs=obs,opt=opt,urg=scenarios(pts,route))
        if len(livreurs)==50:
            break
    template = Path(__file__).with_name('interface.html').read_text(encoding='utf-8-sig')
    tests = template.replace('DATA_JSON', json.dumps(list(livreurs.values())))
    planner = Path(__file__).with_name('planifier.html').read_text(encoding='utf-8-sig')
    page = planner.replace('TEST_DOCUMENT', json.dumps(tests).replace('<', r'\u003c'))
    (ROOT/'Interface_Shanghai.html').write_text(page, encoding='utf-8')
if __name__=='__main__':
    main()

