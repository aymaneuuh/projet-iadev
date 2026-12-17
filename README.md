# Projet 25 — Agent d'optimisation des tournées de livraison

## Lancement (démonstration recommandée)

Depuis le dossier Projet25_Livraisons, avec Docker Desktop démarré :

```bash
docker compose up --build
```

Ouvrir http://localhost:8095. En cas de conflit de port, choisir un autre port hôte avec APP_PORT (ex. PowerShell : $env:APP_PORT="8096"). Le conteneur dispose d'un healthcheck et le port est
uniquement exposé sur la machine locale. Le journal persiste dans le volume Docker.
Pour arrêter, utiliser Ctrl+C ou docker compose down (sans supprimer le volume).

Alternative sans Docker, avec Node.js 22.17.0, sans dépendance npm :

```bash
npm start
```

Puis ouvrir http://localhost:8080. La validation humaine et le journal sont disponibles
dans ce mode serveur. Le fichier HTML ouvert directement reste utilisable hors ligne
pour les simulations, mais ne permet pas de les valider dans le journal persistant.

```bash
npm test
npm run coverage
```

La couverture mesurée des modules serveur et solveurs par les 6 tests API est de 96,14 % des lignes et 87,22 % des branches (94,07 % des lignes du serveur). Les tests vérifient aussi 1 500 urgences, 150 plans de flotte, et 100 refus de flotte insuffisante. Le parcours navigateur a été testé en local. Le seuil CI est de 90 % des lignes et 80 % des branches.

La CI GitHub Actions exécute ces tests puis construit et vérifie le conteneur.
Le moteur Docker de l'environnement de développement n'était pas disponible au
moment de la préparation, donc seul le contrôle de configuration Compose et les
tests du serveur Node.js ont pu être effectués localement. Le statut de la CI
distante sera connu après publication sur GitHub.

Architecture et parcours : [documentation](docs/architecture.md).
## Démonstration

Ouvrir **Interface_Complete.html** dans un navigateur. Ce fichier fonctionne hors ligne,
sans serveur, sans clé API et sans installation. L'ancienne interface simple
(Interface_Rendu.html) est conservée.

1. Sélectionner un livreur (50 tournées historiques disponibles).
2. Comparer le trajet historique, le parcours de distance minimale et le parcours
   qui priorise les délais estimés par l'IA.
3. Simuler un colis urgent après 0 à 9 livraisons : l'agent conserve la partie
   effectuée, livre le colis urgent, puis optimise les destinations restantes.
4. Consulter l'ordre des arrêts et les délais prédits depuis l'acceptation.
5. Ouvrir l'onglet **Capacités et créneaux** pour répartir le lot entre véhicules,
   choisir la capacité, la flotte disponible et la largeur des créneaux simulés.

Les points A–J sont les commandes historiques du lot et non des adresses saisies.
S est la position de départ, U une destination fictive à proximité de la position
au moment de l'urgence.

## Pipeline

| Étape | État |
|---|---|
| Problématique et dataset LaDe-Shanghai | Fait |
| Préparation et exploration des commandes | Fait |
| Régression supervisée des délais | Fait, deux modèles évalués |
| Optimisation exacte de la distance d'une tournée | Fait |
| Intégration de la prédiction et de la priorité dans l'interface | Fait |
| Replanification dynamique d'une urgence | Fait et testée |
| Capacités, affectation multi-véhicules et créneaux horaires simulés (CVRPTW) | Fait et testé |
| Serveur, validation humaine et journalisation des plans | Fait |
| Conteneur Docker et CI GitHub Actions | Configuration prête ; build/CI distant à vérifier |
| Routage sur réseau routier et trafic réel | À faire si nécessaire |
| Rapport et présentation | À finaliser |

## Résultats

Les délais sont exprimés en minutes entre acceptation et livraison.
On entraîne exclusivement sur les commandes terminées avant le 8 octobre et
on teste sur les commandes acceptées à partir du 8 octobre. Les commandes
chevauchant la coupure ne sont pas utilisées dans l'évaluation.
1 179 005 commandes d'entraînement, 304 765 de test.

| Modèle | MAE test |
|---|---:|
| Référence : médiane du train | 69,92 min |
| HistGradientBoostingRegressor (entraînement précédent) | 61,63 min |
| Régression médiane locale (modèle portable intégré) | 62,79 min |

Le modèle portable estime la médiane des délais du train par cellule GPS
de 0,01 degré et tranche d'une heure, avec repli sur zone, heure, puis médiane
globale lorsque moins de 20 observations sont disponibles. Les paramètres sont
choisis sur une validation chronologique antérieure au test. L'export JSON
rend la prédiction reproductible en JavaScript au moment du choix d'une tournée.
Le modèle à gradient boosting reste une référence séparée et n'est pas intégré à l'HTML.

Sur 50 lots historiques de 10 commandes : distance observée 240,76 km,
distance optimisée 187,64 km, économie 22,06 % (distance à vol d'oiseau).
Ce n'est pas une mesure de temps réel ni de kilomètres effectivement parcourus.

L'agent utilise une programmation dynamique exacte pour visiter les arrêts
restants. En mode priorité, l'objectif est la distance plus une pénalité de rang
pondérée par le délai restant estimé :
poids = 1 / (1 + max(0, délai restant estimé en minutes) / 60).
La pénalité est 0,18 km équivalent × rang × poids (rang à partir de 0).
C'est un choix de démonstration configurable dans le code, pas une échéance
contractuelle ni une optimisation garantie du temps de livraison réel.
L'agent évalue les permutations via programmation dynamique, pas via
un grand modèle de langage.

## Contraintes logistiques : CVRPTW

L'onglet « Capacités et créneaux » reprend les dix destinations historiques
du lot sélectionné. Les demandes et les contraintes non disponibles dans le
dataset sont simulées : chaque commande représente un colis, la capacité est
exprimée en nombre de colis, le dépôt est la position de départ historique,
tous les véhicules partent simultanément et y reviennent sans rechargement.
La durée de déplacement est calculée à vol d'oiseau avec une vitesse constante
de 20 km/h ; le service dure 3 minutes par colis.

Les créneaux horaires de largeur réglable (20, 60 ou 120 minutes) sont simulés
à partir du délai restant prédit, borné et ajusté pour permettre un déplacement
direct depuis le départ. Ils ne représentent pas des délais contractuels du dataset.
L'attente avant l'ouverture du créneau est autorisée ; le service doit
commencer et se terminer avant sa fermeture.

Le solveur exact conserve, pour chaque sous-ensemble et dernière destination,
les états non dominés par la distance et l'heure de fin, puis calcule le meilleur
trajet faisable avec retour au dépôt pour chaque sous-ensemble. Une recherche
exacte des partitions minimise d'abord le nombre de véhicules, puis la distance
totale. Si la flotte disponible est insuffisante, aucun plan partiel n'est
présenté comme une solution et le minimum requis est indiqué. Cette méthode
est limitée aux petits lots de dix commandes de l'interface, et n'est pas un
solveur industriel à grande échelle.

Validation : 150 plans sur les 50 lots (3 configurations), 100 cas de flotte
insuffisante détectés, 24 comparaisons avec une recherche exhaustive indépendante,
et un cas de créneau impossible. En scénario standard (capacité 4, largeur 60
minutes), les 50 lots nécessitent chacun 3 véhicules, soit 150 tournées
simulées. Les nouvelles distances sont des allers-retours au dépôt et ne
doivent pas être comparées directement aux distances ouvertes du mode individuel.

L'urgence dynamique est démontrée dans le mode individuel ; le mode flotte
démontre la planification initiale sous contraintes. Il ne simule pas le
transfert de colis ou les urgences entre véhicules en temps réel.

## Reproduction

Depuis ce dossier, avec Python et le fichier data/delivery_sh.csv (~228 Mo) :

    python -m pip install -r requirements-portable.txt
    python src/entrainer_portable.py
    python src/construire_interface.py
    node src/test_interface.cjs
    node src/test_flotte.cjs

L'interface est générée avec les 50 lots et le modèle JSON portable.
Les sources sont dans src/, les modèles dans models/, et les métriques dans results/.

Pour reproduire aussi le modèle précédent (facultatif) :

    python -m pip install -r requirements.txt
    python src/entrainer.py

Le modèle HistGradientBoosting déjà entraîné est disponible dans l'archive de
[régression](https://chatgpt.com/library?file_id=libfile_cb03b0e30bfc8191ba50140e41748186&account_id=personal) ;
extraire modele.joblib dans models/ si besoin.

Le notebook TP5 se trouve dans notebooks/. Les validations de distance
existantes peuvent être reproduites via python src/comparer_tournee.py et
python src/demo.py.




## Dépôt GitHub

Le dépôt Git local est initialisé sur la branche main. Créer un dépôt **privé**
vide sur GitHub (pas de README initial). Depuis ce dossier :

    git remote add origin https://github.com/VOTRE_COMPTE/VOTRE_DEPOT.git
    git push -u origin main

Vérifier les droits de redistribution de LaDe avant de rendre le dépôt public.
Le CSV intégral, les journaux, archives et captures locales sont ignorés.
Le petit jeu de démonstration et le modèle exporté permettent un clone exécutable
sans téléchargement du CSV. Les étudiants doivent commiter réellement leurs
propres contributions, ouvrir des pull requests et tenir les fiches de suivi
en cohérence avec le travail effectué. Aucun historique de contributions n'est
inventé. Pour réentraîner le modèle, placer delivery_sh.csv dans data/.


