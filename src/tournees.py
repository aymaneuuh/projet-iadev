"""Projet 25. Lancer avec python tournees.py (Python 3.8+)."""
from itertools import combinations, permutations
from math import dist

# (x, y) en km depuis le dépôt, demande, début et fin du créneau
# en minutes après 08 h. Vitesse simulée 30 km/h, service 5 min.
CLIENTS = {
    "A": (2, 1, 2, 0, 100), "B": (-3, 2, 2, 0, 100),
    "C": (4, 1, 2, 0, 110), "D": (-4, 4, 2, 0, 110),
    "E": (6, 3, 2, 0, 120), "F": (-6, 3, 2, 0, 120),
    "G": (5, 4, 2, 10, 140), "H": (-5, 1, 2, 10, 140),
    "I": (2, 3, 2, 20, 150), "J": (-2, 4, 2, 20, 150),
}
CAPACITE = 10


def evaluer(trajet):
    position = (0, 0)
    km = minute = 0
    arrivees = []
    for client in trajet:
        x, y, _, debut, fin = CLIENTS[client]
        segment = dist(position, (x, y))
        km += segment
        minute = max(debut, minute + 2 * segment)
        if minute > fin:
            return None
        arrivees.append(minute)
        minute += 5
        position = (x, y)
    return km + dist(position, (0, 0)), trajet, arrivees


def optimiser():
    # Dix demandes de deux unités imposent cinq arrêts par véhicule.
    # Fixer A dans le premier véhicule élimine les solutions symétriques.
    meilleur = None
    for groupe in combinations(list(CLIENTS)[1:], 4):
        premier = ("A",) + groupe
        second = tuple(c for c in CLIENTS if c not in premier)
        plans = []
        for clients in (premier, second):
            if sum(CLIENTS[c][2] for c in clients) > CAPACITE:
                break
            essais = (evaluer(p) for p in permutations(clients))
            plan = min((p for p in essais if p is not None), default=None)
            if plan is None:
                break
            plans.append(plan)
        if len(plans) == 2:
            total = sum(p[0] for p in plans)
            if meilleur is None or total < meilleur[0]:
                meilleur = total, plans
    return meilleur


if __name__ == "__main__":
    resultat = optimiser()
    if resultat is None:
        raise SystemExit("Aucun planning réalisable.")
    total, plans = resultat
    clients = list(CLIENTS)
    initial = [evaluer(clients[:5]), evaluer(clients[5:])]
    for numero, (km, trajet, arrivees) in enumerate(plans, 1):
        arrets = []
        for client, minute in zip(trajet, arrivees):
            heure, minutes = divmod(round(480 + minute), 60)
            arrets.append(f"{client} {heure:02}:{minutes:02}")
        print(f"V{numero} : dépôt -> " + " -> ".join(arrets) + f" -> dépôt ({km:.2f} km)")
    print(f"Total optimisé : {total:.2f} km")
    if all(initial):
        reference = sum(p[0] for p in initial)
        print(f"Planning initial : {reference:.2f} km. Gain : {100*(1-total/reference):.1f} %")
