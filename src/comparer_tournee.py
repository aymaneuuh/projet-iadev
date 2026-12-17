"""Compare les dix premières livraisons d'une journée, trajet ouvert."""
from pathlib import Path
from functools import lru_cache
from math import radians, sin, cos, asin, sqrt
import pandas as pd

ROOT = Path(__file__).resolve().parents[1]

def km(a, b):
    x, y = map(radians, a)
    u, v = map(radians, b)
    h = sin((u-x)/2)**2 + cos(x)*cos(u)*sin((v-y)/2)**2
    return 12742 * asin(sqrt(min(1, h)))

def lots(csv):
    cols = ['order_id','courier_id','accept_time','delivery_time','lat','lng',
            'accept_gps_time','accept_gps_lat','accept_gps_lng']
    df = pd.read_csv(csv, usecols=cols)
    df['jour'] = df.delivery_time.str[:5]
    df = df.loc[df.jour.ge('10-08')].sort_values(['jour','courier_id','delivery_time','order_id'])
    for _, groupe in df.groupby(['jour','courier_id'], sort=False):
        lot = groupe.iloc[:10].copy()
        if len(lot)<10 or lot.isna().any().any() or lot.delivery_time.nunique()!=10:
            continue
        if len(groupe)>10 and groupe.delivery_time.iloc[10]==lot.delivery_time.iloc[-1]:
            continue
        if lot.accept_time.max() >= lot.delivery_time.min() or lot.order_id.nunique()!=10:
            continue
        points = lot[['lat','lng']].to_numpy()
        if not (lot.lat.between(30,32) & lot.lng.between(120,123)).all():
            continue
        # Dernier relevé disponible à la prise en charge de la dernière commande.
        gps = lot.loc[lot.accept_gps_time.eq(lot.accept_time.max())]
        gps = gps[['accept_gps_lat','accept_gps_lng']].drop_duplicates()
        if len(gps)==1 and 30 <= gps.iloc[0,0] <= 32 and 120 <= gps.iloc[0,1] <= 123:
            yield lot, [tuple(gps.iloc[0]), *map(tuple,points)]


def optimiser(points):
    distances = [[km(a,b) for b in points] for a in points]
    @lru_cache(None)
    def meilleur(position, restants):
        if not restants:
            return 0., ()
        candidats = []
        for suivant in restants:
            suite = tuple(i for i in restants if i != suivant)
            distance, ordre = meilleur(suivant,suite)
            candidats.append((distances[position][suivant]+distance,(suivant,)+ordre))
        return min(candidats)
    ordre = tuple(range(1,len(points)))
    observe = sum(distances[i-1][i] for i in ordre)
    optimum, route = meilleur(0,ordre)
    assert sorted(route)==list(ordre) and optimum<=observe+1e-9
    return observe, optimum, route

def main():
    lot, points = next(lots(ROOT/'data/delivery_sh.csv'))
    observe, optimum, route = optimiser(points)
    ordre = tuple(range(1,len(points)))
    lot['rang_observe'] = ordre
    lot['rang_optimise'] = [route.index(i)+1 for i in ordre]
    lot.to_csv(ROOT/'results/tournee_shanghai.csv',index=False)
    print(lot[['jour','courier_id','delivery_time','rang_optimise']].to_string(index=False))
    print('Depart:',points[0], 'a',lot.accept_time.max())
    print('Observe, optimum, gain km, gain %:',observe,optimum,observe-optimum,100*(1-optimum/observe))

if __name__=='__main__':
    main()

