"""API pédagogique Médina Market, sur une base corrigée et indexée."""
import os
from contextlib import asynccontextmanager
from datetime import UTC, datetime
from decimal import Decimal, ROUND_HALF_UP
from typing import Annotated, Literal
from uuid import UUID

from bson import ObjectId
from fastapi import Depends, FastAPI, HTTPException, Path, Query, Request, Response
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from pydantic import BaseModel, ConfigDict, Field
from pymongo import MongoClient
from pymongo.errors import DuplicateKeyError, PyMongoError
from pymongo.read_concern import ReadConcern
from pymongo.write_concern import WriteConcern


@asynccontextmanager
async def lifespan(app):
    client = MongoClient(os.environ["MONGODB_URI"], tz_aware=True, serverSelectionTimeoutMS=5000)
    try:
        client.admin.command("ping")
        app.state.db = client.medina
        yield
    finally:
        client.close()


app = FastAPI(title="Médina Market", version="1.0", lifespan=lifespan)


@app.exception_handler(RequestValidationError)
async def saisie_invalide(request, exc):
    erreurs = [{"champ": ".".join(map(str, e["loc"])), "message": e["msg"]} for e in exc.errors()]
    return JSONResponse(status_code=400, content={"detail": erreurs})


@app.exception_handler(PyMongoError)
async def erreur_mongo(request, exc):
    return JSONResponse(status_code=500, content={"detail": "Échec de l’opération MongoDB."})


def database(request: Request):
    return request.app.state.db


DB = Annotated[object, Depends(database)]
Page = Annotated[int, Query(ge=1, le=100000)]
Limite = Annotated[int, Query(ge=1, le=100)]
ClientID = Annotated[str, Path(pattern=r"^C[0-9]{5}$")]
OID = Annotated[str, Path(pattern=r"^[a-fA-F0-9]{24}$")]
Prix = Annotated[float | None, Query(ge=0, allow_inf_nan=False)]


def sortie(obj):
    if isinstance(obj, ObjectId):
        return str(obj)
    if isinstance(obj, list):
        return [sortie(item) for item in obj]
    if isinstance(obj, dict):
        return {k: sortie(v) for k, v in obj.items()}
    return obj


def paginer(collection, filtre, tri, page, limite, projection=None):
    curseur = collection.find(filtre, projection).sort(tri).skip((page-1)*limite).limit(limite)
    return {"page": page, "limite": limite, "total": collection.count_documents(filtre),
            "items": sortie(list(curseur))}


@app.get("/produits")
def catalogue(db: DB, page: Page = 1, limite: Limite = 20, categorie: str | None = None,
              prix_min: Prix = None, prix_max: Prix = None, tag: str | None = None,
              en_stock: bool | None = None, tri: Literal["prix_asc", "prix_desc", "nom"] = "prix_asc"):
    filtre = {"actif": True}
    if prix_min is not None and prix_max is not None and prix_min > prix_max:
        raise HTTPException(400, "prix_min doit être inférieur ou égal à prix_max.")
    if categorie:
        filtre["categorie"] = categorie
    if tag:
        filtre["tags"] = tag
    if prix_min is not None:
        filtre["prix"] = {"$gte": prix_min}
    if prix_max is not None:
        filtre.setdefault("prix", {})["$lte"] = prix_max
    if en_stock is not None:
        filtre["stock"] = {"$gt": 0} if en_stock else 0
    champ, sens = {"prix_asc": ("prix", 1), "prix_desc": ("prix", -1), "nom": ("nom", 1)}[tri]
    return paginer(db.produits, filtre, [(champ, sens), ("_id", sens)], page, limite)


@app.get("/produits/recherche")
def recherche(db: DB, q: Annotated[str, Query(min_length=1, max_length=150)], page: Page = 1, limite: Limite = 20):
    if not q.strip():
        raise HTTPException(400, "Saisir un terme de recherche.")
    score = {"$meta": "textScore"}
    return paginer(db.produits, {"actif": True, "$text": {"$search": q}}, [("score", score), ("_id", 1)],
                   page, limite, {"score": score, "sku": 1, "nom": 1, "prix": 1})


@app.get("/produits/{produit_id}")
def fiche(db: DB, produit_id: OID, page: Page = 1, limite: Limite = 10):
    oid = ObjectId(produit_id)
    produit = db.produits.find_one({"_id": oid, "actif": True})
    if not produit:
        raise HTTPException(404, "Produit introuvable.")
    return {"produit": sortie(produit), "avis": paginer(db.avis, {"produit_id": oid},
            [("date", -1), ("_id", 1)], page, limite)}


class Ligne(BaseModel):
    model_config = ConfigDict(extra="forbid")
    produit_id: str = Field(pattern=r"^[a-fA-F0-9]{24}$")
    quantite: int = Field(strict=True, ge=1, le=1000)
    taille: str | None = Field(default=None, min_length=1, max_length=20)


class Commande(BaseModel):
    model_config = ConfigDict(extra="forbid")
    reference: UUID
    client_id: str = Field(pattern=r"^C[0-9]{5}$")
    lignes: list[Ligne] = Field(min_length=1, max_length=50)
    mode: Literal["paiement_a_la_livraison", "carte_bancaire", "e-dinar", "virement"]
    adresse_index: int = Field(default=0, strict=True, ge=0)


def reserver(db, ligne, session, maintenant):
    identifiant = ObjectId(ligne.produit_id)
    produit = db.produits.find_one({"_id": identifiant, "actif": True}, session=session)
    if not produit:
        raise HTTPException(404, "Produit indisponible dans le catalogue.")
    filtre = {"_id": identifiant, "actif": True, "stock": {"$gte": ligne.quantite}}
    increments = {"stock": -ligne.quantite}
    if produit.get("variantes"):
        if ligne.taille not in [v["taille"] for v in produit["variantes"]]:
            raise HTTPException(400, "Choisir une taille proposée pour cet article.")
        filtre["variantes"] = {"$elemMatch": {"taille": ligne.taille, "stock": {"$gte": ligne.quantite}}}
        increments["variantes.$.stock"] = -ligne.quantite
    elif ligne.taille is not None:
        raise HTTPException(400, "Cet article ne possède pas de taille.")
    if not db.produits.update_one(filtre, {"$inc": increments}, session=session).modified_count:
        raise HTTPException(409, "Stock insuffisant pour " + produit["sku"])
    prix = Decimal(str(produit["prix"]))
    promo = produit.get("promotion")
    if promo and promo["date_fin"] >= maintenant:
        prix *= 1 - Decimal(str(promo["pourcentage"])) / 100
    prix = prix.quantize(Decimal("0.001"), rounding=ROUND_HALF_UP)
    resultat = {k: produit[k] for k in ("sku", "nom", "categorie", "vendeur_id")}
    resultat.update(produit_id=identifiant, quantite=ligne.quantite, prix_unitaire=float(prix))
    if ligne.taille:
        resultat["taille"] = ligne.taille
    return resultat


@app.post("/commandes", status_code=201)
def commander(demande: Commande, db: DB, response: Response):
    numero = "WEB-" + str(demande.reference)
    contenu = demande.model_dump(mode="json")

    def traiter(session):
        precedente = db.commandes.find_one({"numero": numero}, session=session)
        if precedente:
            if precedente.get("demande") != contenu:
                raise HTTPException(409, "Référence déjà utilisée pour une autre demande.")
            return precedente, False
        client = db.clients.find_one({"_id": demande.client_id}, session=session)
        if not client:
            raise HTTPException(404, "Client introuvable.")
        if demande.adresse_index >= len(client["adresses"]):
            raise HTTPException(400, "Adresse de livraison inconnue.")
        maintenant = datetime.now(UTC)
        lignes = [reserver(db, ligne, session, maintenant) for ligne in demande.lignes]
        montant = sum(Decimal(str(l["prix_unitaire"])) * l["quantite"] for l in lignes)
        doc = {"numero": numero, "date_commande": maintenant, "client_id": demande.client_id,
               "lignes": lignes, "statut": "en_attente", "sous_total": float(montant),
               "frais_livraison": 0.0, "montant_total": float(montant), "demande": contenu,
               "paiement": {"mode": demande.mode}, "livraison": {"adresse": client["adresses"][demande.adresse_index]},
               "historique_statuts": [{"statut": "en_attente", "date": maintenant}]}
        db.commandes.insert_one(doc, session=session)
        return doc, True

    with db.client.start_session() as session:
        try:
            doc, cree = session.with_transaction(traiter, read_concern=ReadConcern("snapshot"),
                                                write_concern=WriteConcern("majority"))
        except DuplicateKeyError:
            doc = db.commandes.find_one({"numero": numero})
            if not doc or doc.get("demande") != contenu:
                raise HTTPException(409, "Référence de commande déjà utilisée.")
            cree = False
    if not cree:
        response.status_code = 200
    return sortie({k: doc[k] for k in ("_id", "numero", "statut", "montant_total", "lignes")})


@app.get("/clients/{client_id}/commandes")
def historique(db: DB, client_id: ClientID, page: Page = 1, limite: Limite = 20):
    if not db.clients.find_one({"_id": client_id}, {"_id": 1}):
        raise HTTPException(404, "Client introuvable.")
    return paginer(db.commandes, {"client_id": client_id}, [("date_commande", -1), ("_id", 1)],
                   page, limite, {"numero": 1, "date_commande": 1, "montant_total": 1, "statut": 1})


@app.get("/clients/{client_id}/commandes/{numero}")
def suivi(db: DB, client_id: ClientID, numero: str):
    doc = db.commandes.find_one({"client_id": client_id, "numero": numero}, {"demande": 0})
    if not doc:
        raise HTTPException(404, "Commande introuvable pour ce client.")
    return sortie(doc)


def ca_mensuel(db):
    return list(db.commandes.aggregate([{"$match": {"statut": "livree"}},
        {"$group": {"_id": {"$dateToString": {"format": "%Y-%m", "date": "$date_commande"}},
                    "ca": {"$sum": "$montant_total"}}}, {"$sort": {"_id": 1}},
        {"$project": {"_id": 0, "mois": "$_id", "ca": {"$round": ["$ca", 3]}}}]))


@app.get("/statistiques")
def statistiques(db: DB):
    top = db.commandes.aggregate([{"$match": {"statut": "livree"}}, {"$unwind": "$lignes"},
        {"$group": {"_id": "$lignes.sku", "nom": {"$first": "$lignes.nom"},
                    "quantite": {"$sum": "$lignes.quantite"}}}, {"$sort": {"quantite": -1, "_id": 1}}, {"$limit": 10}])
    notes = next(db.avis.aggregate([{"$group": {"_id": None, "moyenne": {"$avg": "$note"},
                                               "nombre": {"$sum": 1}}}]), {"moyenne": None, "nombre": 0})
    return {"ca_mensuel": ca_mensuel(db), "meilleures_ventes": list(top),
            "note_moyenne": notes["moyenne"], "nombre_avis": notes["nombre"]}


@app.get("/statistiques/ca.svg", response_class=Response)
def graphique(db: DB):
    serie = ca_mensuel(db)
    hauteur = 70 + 24 * len(serie)
    maximum = max([v["ca"] for v in serie] + [1])
    svg = [f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 720 {hauteur}" font-family="sans-serif">',
           '<title>Chiffre d’affaires mensuel des commandes livrées</title>',
           '<rect width="100%" height="100%" fill="white"/>',
           '<text x="12" y="26" font-weight="bold">Chiffre d’affaires mensuel (DT)</text>']
    for i, valeur in enumerate(serie):
        y = 48 + i * 24
        largeur = valeur["ca"] / maximum * 480
        svg.extend([f'<text x="12" y="{y+12}">{valeur["mois"]}</text>',
                    f'<rect x="95" y="{y}" width="{largeur:.1f}" height="15" fill="#187368"/>',
                    f'<text x="{102+largeur:.1f}" y="{y+12}">{valeur["ca"]:.3f}</text>'])
    return Response("".join(svg) + "</svg>", media_type="image/svg+xml")
