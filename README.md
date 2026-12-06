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
| `scripts/requetes.js` | Partie 2 : requêtes R1–R10, mises à jour U1–U6, agrégations A1–A13 | 2 |
| `scripts/explain.js`, `resultats/` | Plans d'exécution (explain) et résultats exportés | 2 |
| `scripts/index.js` | Index utilisés par l'application (dont l'index texte) | 3 |
| `frontend/` | Interface web (React) | 3 |
| `backend/` | API REST (FastAPI + PyMongo) et test d'intégration | 3 |

## Reconstruire la base `medina`

Prérequis : MongoDB Community Server, `mongosh`, MongoDB Database Tools.

```powershell
mongod --dbpath C:\data\db --replSet rs0         # dans un premier terminal (voir « replica set » plus bas)
medina_market\import.bat                         # import des 5 collections (--drop)
mongosh "mongodb://localhost:27017" --file scripts/partie1.js
mongosh "mongodb://localhost:27017" --file scripts/requetes.js
```

`scripts/partie1.js` est en lecture seule par défaut. Pour appliquer les
corrections, passer `APPLIQUER_CORRECTIONS = true` en tête du fichier avant
de l'exécuter. `scripts/requetes.js` s'exécute une seule fois, après les
corrections : U1 et U6 ne sont pas idempotents.

## Application web (partie 3)

### MongoDB en replica set

La commande (F4) est passée dans une transaction MongoDB, qui exige un replica
set. Un seul nœud suffit ; les données de `medina` ne changent pas.

```powershell
mongod --dbpath C:\data\db --replSet rs0          # toujours lancer mongod ainsi
mongosh --eval "rs.initiate({ _id: 'rs0', members: [{ _id: 0, host: 'localhost:27017' }] })"   # une seule fois
mongosh "mongodb://localhost:27017" --file scripts/index.js                                      # une seule fois
```

### Backend (FastAPI)

Prérequis : Python 3.11 ou plus.

```powershell
cd backend
python -m venv .venv
.venv\Scripts\python -m pip install -r requirements.txt
.venv\Scripts\python -m uvicorn api:app --port 8000     # http://localhost:8000/docs
.venv\Scripts\python tests\integration.py               # test d'intégration
```

Valeurs par défaut (`backend/.env.example`) : `MONGODB_URI=mongodb://localhost:27017`,
`MONGODB_DB=medina`, `DATE_REFERENCE=2026-06-30T00:00:00+00:00` (date « du
jour » du jeu de données : une promotion finie avant elle n'est ni affichée ni
appliquée), `JETON_SECRET` (clé de signature des jetons vendeur ; si elle est
absente, une clé est tirée au démarrage et les vendeurs se reconnectent après
un redémarrage). Pour en changer, définir la variable avant de lancer uvicorn,
par exemple `$env:MONGODB_DB = "medina_test"`. Le test d'intégration crée un
produit, des commandes et des comptes clients de test (`…@test.medina.tn`),
puis les supprime.

### Frontend (React)

React + Vite, React Router, Recharts. Prérequis : Node.js 20 ou plus.

```powershell
cd frontend
npm install          # installation des dépendances
npm run dev          # http://localhost:5173, branché sur l'API FastAPI
npm run dev:mock     # http://localhost:5173, données fictives (sans backend)
```

Avec `npm run dev`, Vite relaie les appels `/api/...` vers l'API FastAPI
(`http://localhost:8000/...`) : l'API doit être lancée en même temps. Avec
`npm run dev:mock`, l'interface utilise des données fictives tirées du jeu de
données (`frontend/src/api/mock/`).

Un visiteur qui n'est pas encore client crée son compte sur `/inscription`
(liens « Créer un compte » du panier et de la page de connexion) : il est
connecté aussitôt et revient au panier pour commander.

### Routes de l'API

Erreurs : `{ "erreur": { "code", "message", "details" } }` (400, 404, 409, 500).
Listes paginées : `{ "page", "limite", "total", "pages", "resultats" }`.

| Écran | Route | Rôle |
|---|---|---|
| F1 | `GET /produits` | Catalogue : `categorie`, `prix_min`, `prix_max`, `tag`, `en_stock`, `tri` (`prix_asc`, `prix_desc`, `note`, `recent`, `nom`), `page`, `limite` |
| F1 | `GET /filtres` | Catégories, tags et bornes de prix des produits actifs |
| F2 | `GET /produits/recherche?q=` | Recherche plein texte (index texte), triée par pertinence |
| F3 | `GET /produits/:id` | Fiche produit avec son vendeur |
| F3 | `GET /produits/:id/avis` | Avis paginés (`tri` : `recent`, `utiles`) et répartition des notes |
| F4 | `POST /commandes` | Commande : `reference` (UUID), `client_id`, `lignes`, `paiement_mode`, `adresse_index` ; 201, 200 si la même demande est renvoyée, 409 si le stock manque |
| F5 | `POST /clients/connexion` | Connexion par e-mail (chaîne stricte : injection NoSQL refusée) |
| F5 | `POST /clients` | Inscription : prénom, nom, e-mail et une adresse obligatoires ; 201 avec le profil, 409 si l'e-mail est déjà inscrit |
| F5 | `GET /clients/:id` | Profil du client |
| F5 | `GET /clients/:id/commandes` | Historique paginé, du plus récent au plus ancien |
| F5 | `GET /clients/:id/commandes/:numero` | Détail et suivi d'une commande du client |
| F6 | `POST /vendeurs/connexion` | Connexion d'un vendeur avec l'e-mail de sa boutique (`vendeurs.contact.email`) ; renvoie la boutique et un jeton signé |
| F6 | `GET /dashboard/resume`, `/dashboard/ca-mensuel`, `/dashboard/top-produits`, `/dashboard/notes` | Indicateurs des commandes livrées de la boutique du jeton (`annee` : 2024–2026) ; en-tête `Authorization: Bearer <jeton>` obligatoire, sinon 401 |

Le tableau de bord est réservé aux vendeurs : la base n'a pas
d'administrateur, et un vendeur ne voit que sa boutique, déduite du jeton
(jamais d'un paramètre). Un client ou un visiteur n'y a pas accès ; le lien
« Espace vendeur » est dans le pied de page.
