# Médina Market – Projet MongoDB

Module Bases de Données Évoluées (BDE). Une base MongoDB `medina` de 17 861
documents (5 collections), fiabilisée et interrogée, puis exploitée par une
application web.

## Contenu du dépôt

| Chemin | Contenu | Jalon |
|---|---|---|
| `medina_market/` | Jeu de données fourni (`data/*.json`) et scripts d'import `import.bat`, `import.sh` | – |
| `rapport/partie1.pdf` | Rapport de la partie 1 | 1 |
| `scripts/partie1.js` | Partie 1 : import, structure, détection et correction des anomalies, analyse du modèle | 1 |
| `scripts/requetes.js` | Partie 2 : requêtes R1–R10, mises à jour U1–U6, agrégations A1–A13, explain | 2 |
| `frontend/` | Interface web (React) | 3 |
| `backend/` | API REST (Django + PyMongo) | 3 |

## Reconstruire la base `medina`

Prérequis : MongoDB Community Server, `mongosh`, MongoDB Database Tools.

```powershell
mongod --dbpath C:\data\db                       # dans un premier terminal
medina_market\import.bat                         # import des 5 collections (--drop)
mongosh "mongodb://localhost:27017" --file scripts/partie1.js
mongosh "mongodb://localhost:27017" --file scripts/requetes.js
```

`scripts/partie1.js` est en lecture seule par défaut. Pour appliquer les
corrections, passer `APPLIQUER_CORRECTIONS = true` en tête du fichier avant
de l'exécuter. `scripts/requetes.js` s'exécute une seule fois, après les
corrections : U1 et U6 ne sont pas idempotents.

## Application web (partie 3)

### Backend (Django)

Configuration : copier `backend/.env.example` en `backend/.env` (jamais
versionné) et renseigner `MONGODB_URI`, `MONGODB_DB`, `DJANGO_SECRET_KEY`,
`DJANGO_DEBUG`.

- Installation : à compléter.
- Création des index : `python manage.py creer_index`.
- Lancement : à compléter (API sur `http://localhost:8000/api`).

### Frontend (React)

React + Vite, React Router, Recharts. Prérequis : Node.js 20 ou plus.

```powershell
cd frontend
npm install          # installation des dépendances
npm run dev          # http://localhost:5173, branché sur l'API Django
npm run dev:mock     # http://localhost:5173, données fictives (sans backend)
```

Avec `npm run dev`, Vite relaie les appels `/api` vers l'API Django
(`http://localhost:8000`) : l'API doit être lancée en même temps. Avec
`npm run dev:mock`, l'interface utilise des données fictives tirées du jeu de
données (`frontend/src/api/mock/`).

### Routes de l'API

À compléter.
