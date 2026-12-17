# Architecture de l'agent logistique

Le prototype fonctionne avec deux modes : tournée individuelle et flotte sous contraintes.
Le navigateur calcule une proposition ; aucune action réelle n'est exécutée.
L'utilisateur peut valider la proposition en mode serveur ; le serveur recalcule le plan,
contrôle ses invariants et écrit une trace persistante avant de confirmer l'action simulée.

## Diagramme d'architecture

```mermaid
flowchart LR
    CSV["LaDe-Shanghai CSV (local)"] --> ETL["Préparation Python"]
    ETL --> TRAIN["Régression médiane locale"]
    ETL --> LOTS["50 lots de démonstration"]
    TRAIN --> MODEL["Modèle JSON"]
    MODEL --> BUILD["Génération HTML"]
    LOTS --> BUILD
    BUILD --> UI["Navigateur : simulation"]
    UI --> ENGINE["Moteurs de planification JS"]
    ENGINE --> UI
    UI -->|"Validation humaine POST"| API["Serveur Node.js"]
    LOTS --> API
    MODEL --> API
    API --> CHECK["Recalcul et garde-fous"]
    CHECK --> LOG["Journal JSONL persistant"]
    CHECK -->|"Plan confirmé / refus"| UI
    LOG -->|"GET journal"| UI
```

## Parcours d'une requête

1. L'utilisateur sélectionne un lot, une stratégie et éventuellement une urgence, ou
   des capacités et créneaux horaires.
2. Les caractéristiques réelles (coordonnées, heure d'acceptation) alimentent le
   modèle exporté. Le solveur propose un plan avec les contraintes disponibles.
3. Le navigateur présente et explique le résultat sans modifier de livraison réelle.
4. Une validation humaine explicite transmet uniquement les paramètres du plan.
5. Le serveur accepte des types et valeurs strictement bornés, recharge les données
   du lot connu, recalcule la solution, contrôle la permutation des commandes,
   la conservation du préfixe, les capacités, créneaux et affectations.
6. Un plan réalisable est journalisé avec identifiant et date, puis confirmé. Les
   paramètres invalides et plans irréalisables reçoivent un refus journalisé.
7. La vue du journal montre les dernières validations et erreurs techniques.

## Composants et persistance

| Fichier | Rôle |
|---|---|
| src/entrainer_portable.py | Entraînement et évaluation chronologique |
| src/construire_interface.py | Sérialisation des lots et du modèle ; génération HTML |
| src/moteur_individuel.js | Prédiction, DP et urgence ; partagé client/serveur |
| src/planification_flotte.js | Solveur CVRPTW exact sur petits lots |
| src/interface_flotte.js | Affichage de la planification multi-véhicules |
| src/interface_validation.js | Validation explicite, gestion des erreurs et journal |
| server.cjs | API HTTP, recalcul, garde-fous, persistance |
| Dockerfile / compose.yaml | Déploiement local conteneurisé |
| .github/workflows/ci.yml | Tests, couverture, construction/smoke test Docker |

Le journal est enregistré dans un volume Docker nommé ou dans le répertoire local
runtime/, qui est exclu du dépôt. Le dataset source de 228 Mo n'est pas versionné.
Le modèle JSON et les petits lots de démonstration suffisent au lancement.

## Limites et garde-fous

- Le serveur est destiné à la démonstration sur localhost ; pas d'authentification,
  pas d'autorisation multi-utilisateur, pas de déploiement public.
- Le serveur n'exécute aucune action externe. Les propositions non confirmées
  restent des simulations locales. Le mode hors ligne ne journalise pas.
- Les paramètres hors bornes, JSON mal formés, corps trop volumineux, origines
  externes et flotte insuffisante sont refusés. Aucune API ne sert les fichiers
  bruts de données, sources ou journaux. Le journal n'enregistre pas les GPS
  ni les identifiants de livreur bruts ; il conserve les paramètres et décisions.
- Les créneaux, capacités, vitesses et urgences sont simulés ; aucun temps de
  trajet réel ni garantie de livraison. La replanification est individuelle.
- Le solveur exact est limité à des lots de 10 arrêts. Une flotte en production
  nécessiterait un solveur plus scalable et des données opérationnelles.
- Le code contient des coordonnées historiques et un modèle dérivé du dataset :
  vérifier les conditions de redistribution avant toute publication publique.
