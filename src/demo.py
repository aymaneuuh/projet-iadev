"""Produit la démonstration hors ligne et le bilan des 50 premiers livreurs admissibles."""
import json
from pathlib import Path
import pandas as pd
from comparer_tournee import ROOT, km, lots, optimiser

def main():
    bilan = []
    vus = set()
    for lot, points in lots(ROOT / "data/delivery_sh.csv"):
        livreur = int(lot.courier_id.iloc[0])
        if livreur in vus:
            continue
        vus.add(livreur)
        obs, opt, route = optimiser(points)
        if not bilan:
            # Colis disponible à bord, nouvel arrêt synthétique à servir immédiatement.
            prefixe = list(route[:3])
            urgence = (points[prefixe[-1]][0]+0.002,points[prefixe[-1]][1]+0.002)
            restants = list(route[3:])
            _, _, suite = optimiser([urgence]+[points[i] for i in restants])
            apres = prefixe+[11]+[restants[i-1] for i in suite]
            coords = points+[urgence]
            def longueur(ordre):
                return sum(km(coords[a],coords[b]) for a,b in zip([0]+list(ordre),ordre))
            assert apres[:3]==prefixe and sorted(apres)==list(range(1,12))
            demo = dict(coords=coords, routes=[list(range(1,11)),list(route),apres],
                        km=[obs,opt,longueur(apres)], livreur=livreur, jour=lot.jour.iloc[0])
        bilan.append(dict(livreur=livreur,jour=lot.jour.iloc[0],observe_km=obs,optimise_km=opt))
        if len(bilan)==50:
            break
    df=pd.DataFrame(bilan)
    df["gain_km"]=df.observe_km-df.optimise_km
    df["gain_pct"]=100*df.gain_km/df.observe_km.where(df.observe_km>0)
    df.to_csv(ROOT/"results/bilan_tournees.csv",index=False)
    demo.update(n=len(df),gain=100*df.gain_km.sum()/df.observe_km.sum(),moyenne=df.gain_pct.mean())
    page=Path(__file__).with_name("demo_template.html").read_text(encoding="utf-8-sig")
    (ROOT/"Demo_Shanghai.html").write_text(page.replace("DONNEES_JSON",json.dumps(demo)),encoding="utf-8")
    print(len(df),df.observe_km.sum(),df.optimise_km.sum(),demo["gain"],demo["moyenne"],demo["km"])
if __name__=="__main__":
    main()
