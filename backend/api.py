"""API Médina Market (partie 3), sur la base medina corrigée et indexée.

Routes, paramètres et réponses : contrat partagé avec le frontend (docs/API.md).
Lancement depuis backend/ : uvicorn api:app --port 8000
La transaction de POST /commandes exige un replica set (mongod --replSet rs0).
"""
import base64
import hashlib
import hmac
import json
import os
import re
import secrets
import time
import unicodedata
from contextlib import asynccontextmanager
from datetime import UTC, date, datetime
from decimal import Decimal, ROUND_HALF_UP
from math import ceil
from typing import Annotated, Literal
from uuid import UUID

from bson import ObjectId
from fastapi import Depends, FastAPI, Header, Path, Query, Request, Response
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from pydantic import BaseModel, ConfigDict, Field, StrictBool, StrictStr
from pymongo import MongoClient
from pymongo.errors import DuplicateKeyError, PyMongoError
from pymongo.read_concern import ReadConcern
from pymongo.write_concern import WriteConcern
from starlette.exceptions import HTTPException

MONGODB_URI = os.environ.get("MONGODB_URI", "mongodb://localhost:27017")
MONGODB_DB = os.environ.get("MONGODB_DB", "medina")
# « Aujourd'hui » pour le jeu de données, qui s'arrête fin juin 2026 (même date
# que U3) : une promotion est en cours si sa date_fin n'est pas encore passée.
DATE_REFERENCE = datetime.fromisoformat(os.environ.get("DATE_REFERENCE", "2026-06-30T00:00:00+00:00"))
if DATE_REFERENCE.tzinfo is None:
    DATE_REFERENCE = DATE_REFERENCE.replace(tzinfo=UTC)
# Clé de signature des jetons vendeur. Sans JETON_SECRET, une clé est tirée au
# démarrage : les vendeurs devront se reconnecter après un redémarrage.
JETON_SECRET = (os.environ.get("JETON_SECRET") or secrets.token_hex(32)).encode()
JETON_DUREE = 8 * 3600  # secondes


@asynccontextmanager
async def lifespan(app):
    client = MongoClient(MONGODB_URI, tz_aware=True, serverSelectionTimeoutMS=5000)
    try:
        client.admin.command("ping")
        app.state.db = client[MONGODB_DB]
        yield
    finally:
        client.close()


app = FastAPI(title="Médina Market", version="1.1", lifespan=lifespan)


# --- Erreurs : toujours { "erreur": { "code", "message", "details" } } ---------

class Erreur(Exception):
    """Erreur prévue par le contrat (400, 401, 404, 409), avec son code métier."""

    def __init__(self, statut, code, message, details=None, entetes=None):
        super().__init__(message)
        self.statut, self.code, self.message, self.details = statut, code, message, details or {}
        self.entetes = entetes


def reponse_erreur(statut, code, message, details=None, entetes=None):
    return JSONResponse(status_code=statut, headers=entetes,
                        content={"erreur": {"code": code, "message": message, "details": details or {}}})


@app.exception_handler(Erreur)
async def erreur_metier(request, exc):
    return reponse_erreur(exc.statut, exc.code, exc.message, exc.details, exc.entetes)


@app.exception_handler(RequestValidationError)
async def saisie_invalide(request, exc):
    # details.champ nomme le premier champ refusé (« prix_min », « email »,
    # « lignes »…) : l'interface affiche son message au bon endroit.
    e = exc.errors()[0]
    lieu = [str(x) for x in e["loc"]]
    champ = lieu[1] if len(lieu) > 1 else lieu[0]
    # Dans l'adresse d'une inscription, c'est le sous-champ (« rue », « code_postal »…).
    if lieu[:2] == ["body", "adresse"] and len(lieu) > 2:
        champ = lieu[2]
    code = "ID_INVALIDE" if lieu[0] == "path" else "PARAMETRE_INVALIDE"
    return reponse_erreur(400, code, f"{'.'.join(lieu[1:]) or champ} : {e['msg']}", {"champ": champ})


@app.exception_handler(HTTPException)
async def erreur_http(request, exc):
    code = {404: "ROUTE_INTROUVABLE", 405: "METHODE_NON_AUTORISEE"}.get(exc.status_code, "ERREUR_HTTP")
    return reponse_erreur(exc.status_code, code, str(exc.detail))


@app.exception_handler(PyMongoError)
async def erreur_mongo(request, exc):
    return reponse_erreur(500, "ERREUR_INTERNE", "Échec de l’opération MongoDB.")


# --- Outils communs ------------------------------------------------------------

def database(request: Request):
    return request.app.state.db


DB = Annotated[object, Depends(database)]
Page = Annotated[int, Query(ge=1, le=100000)]
Limite = Annotated[int, Query(ge=1, le=50)]
ClientID = Annotated[str, Path(pattern=r"^C[0-9]{5}$")]
OID = Annotated[str, Path(pattern=r"^[a-fA-F0-9]{24}$")]
Prix = Annotated[float | None, Query(ge=0, allow_inf_nan=False)]
Annee = Annotated[int, Query(ge=2024, le=2026)]


def sortie(obj):
    if isinstance(obj, ObjectId):
        return str(obj)
    if isinstance(obj, list):
        return [sortie(item) for item in obj]
    if isinstance(obj, dict):
        return {k: sortie(v) for k, v in obj.items()}
    return obj


def enveloppe(page, limite, total, resultats):
    return {"page": page, "limite": limite, "total": total, "pages": ceil(total / limite),
            "resultats": sortie(resultats)}


def paginer(collection, filtre, tri, page, limite, projection=None, transformer=None):
    curseur = collection.find(filtre, projection).sort(tri).skip((page-1)*limite).limit(limite)
    documents = [transformer(d) for d in curseur] if transformer else list(curseur)
    return enveloppe(page, limite, collection.count_documents(filtre), documents)


def ordre_fr(texte):
    """Clé de tri alphabétique : « Électronique » se range avec les E."""
    return unicodedata.normalize("NFD", texte).encode("ascii", "ignore").decode().casefold()


def promotion_en_cours(produit):
    promo = produit.get("promotion")
    return promo if promo and promo["date_fin"] >= DATE_REFERENCE else None


def sans_promotion_expiree(produit):
    """Une promotion terminée n'est pas renvoyée : l'écran affiche le prix facturé."""
    if produit.get("promotion") and not promotion_en_cours(produit):
        del produit["promotion"]
    return produit


# Fiche résumée des listes (catalogue, recherche).
RESUME = {k: 1 for k in ("sku", "nom", "categorie", "sous_categorie", "prix", "stock", "tags",
                         "promotion", "evaluation", "images")}


def resume(produit):
    images = produit.pop("images", None)
    if images:
        produit["image"] = images[0]
    return sans_promotion_expiree(produit)


# --- F1 · Catalogue ------------------------------------------------------------

TRIS = {"prix_asc": [("prix", 1), ("_id", 1)], "prix_desc": [("prix", -1), ("_id", -1)],
        "note": [("evaluation.moyenne", -1), ("_id", 1)], "recent": [("date_ajout", -1), ("_id", 1)],
        "nom": [("nom", 1), ("_id", 1)]}


@app.get("/produits")
def catalogue(db: DB, page: Page = 1, limite: Limite = 20, categorie: str | None = None,
              prix_min: Prix = None, prix_max: Prix = None, tag: str | None = None,
              en_stock: bool | None = None,
              tri: Literal["prix_asc", "prix_desc", "note", "recent", "nom"] = "prix_asc"):
    if prix_min is not None and prix_max is not None and prix_min > prix_max:
        raise Erreur(400, "PARAMETRE_INVALIDE", "prix_min doit être inférieur ou égal à prix_max.",
                     {"champ": "prix_max"})
    filtre = {"actif": True}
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
    return paginer(db.produits, filtre, TRIS[tri], page, limite, RESUME, resume)


@app.get("/filtres")
def filtres(db: DB):
    actifs = {"$match": {"actif": True}}
    categories = db.produits.aggregate([actifs, {"$group": {
        "_id": "$categorie", "sous_categories": {"$addToSet": "$sous_categorie"}, "nb_produits": {"$sum": 1}}}])
    bornes = next(db.produits.aggregate([actifs, {"$group": {
        "_id": None, "min": {"$min": "$prix"}, "max": {"$max": "$prix"}}}]), {"min": None, "max": None})
    return {
        "categories": sorted(({"nom": c["_id"], "sous_categories": sorted(c["sous_categories"], key=ordre_fr),
                               "nb_produits": c["nb_produits"]} for c in categories), key=lambda c: ordre_fr(c["nom"])),
        "tags": sorted(db.produits.distinct("tags", {"actif": True}), key=ordre_fr),
        "prix": {"min": bornes["min"], "max": bornes["max"]},
    }


# --- F2 · Recherche plein texte (index texte recherche_fr) ----------------------

@app.get("/produits/recherche")
def recherche(db: DB, q: Annotated[str, Query(min_length=2, max_length=100)], page: Page = 1,
              limite: Limite = 20):
    if len(q.strip()) < 2:
        raise Erreur(400, "PARAMETRE_INVALIDE", "Saisir au moins 2 caractères.", {"champ": "q"})
    score = {"$meta": "textScore"}
    return paginer(db.produits, {"actif": True, "$text": {"$search": q}}, [("score", score), ("_id", 1)],
                   page, limite, {**RESUME, "score": score}, resume)


# --- F3 · Fiche produit et avis -------------------------------------------------

@app.get("/produits/{produit_id}")
def fiche(db: DB, produit_id: OID):
    produit = db.produits.find_one({"_id": ObjectId(produit_id), "actif": True})
    if not produit:
        raise Erreur(404, "PRODUIT_INTROUVABLE", "Produit introuvable.")
    vendeur_id = produit.pop("vendeur_id")
    vendeur = db.vendeurs.find_one({"_id": vendeur_id}, {"nom_boutique": 1, "adresse.ville": 1, "certifie": 1}) or {}
    produit["vendeur"] = {"_id": vendeur_id, "nom_boutique": vendeur.get("nom_boutique", vendeur_id),
                          "ville": vendeur.get("adresse", {}).get("ville"), "certifie": vendeur.get("certifie", False)}
    return sortie(sans_promotion_expiree(produit))


@app.get("/produits/{produit_id}/avis")
def avis(db: DB, produit_id: OID, page: Page = 1, limite: Limite = 5,
         tri: Literal["recent", "utiles"] = "recent"):
    oid = ObjectId(produit_id)
    if not db.produits.find_one({"_id": oid, "actif": True}, {"_id": 1}):
        raise Erreur(404, "PRODUIT_INTROUVABLE", "Produit introuvable.")
    filtre = {"produit_id": oid}
    ordre = {"recent": {"date": -1, "_id": 1}, "utiles": {"votes_utiles": -1, "date": -1, "_id": 1}}[tri]
    liste = db.avis.aggregate([
        {"$match": filtre}, {"$sort": ordre}, {"$skip": (page-1)*limite}, {"$limit": limite},
        # Seul le prénom de l'auteur sort de la collection clients.
        {"$lookup": {"from": "clients", "localField": "client_id", "foreignField": "_id", "as": "client",
                     "pipeline": [{"$project": {"prenom": 1}}]}},
        {"$set": {"client": {"$ifNull": [{"$first": "$client"}, {"_id": "$client_id", "prenom": "Client"}]}}},
        {"$project": {"produit_id": 0, "client_id": 0, "commande_id": 0}}])
    repartition = {str(n): 0 for n in range(5, 0, -1)}
    for groupe in db.avis.aggregate([{"$match": filtre}, {"$group": {"_id": "$note", "nombre": {"$sum": 1}}}]):
        repartition[str(groupe["_id"])] = groupe["nombre"]
    return {**enveloppe(page, limite, sum(repartition.values()), list(liste)), "repartition": repartition}


# --- F4 · Commande : transaction, décrément sans survente, référence anti-doublon

SEUIL_LIVRAISON_GRATUITE = Decimal(150)
FRAIS_LIVRAISON = Decimal(8)
MILLIME = Decimal("0.001")


class Ligne(BaseModel):
    model_config = ConfigDict(extra="forbid")
    produit_id: str = Field(pattern=r"^[a-fA-F0-9]{24}$")
    quantite: int = Field(strict=True, ge=1, le=100)
    taille: str | None = Field(default=None, min_length=1, max_length=20)


class Commande(BaseModel):
    model_config = ConfigDict(extra="forbid")
    reference: UUID  # générée par le navigateur : renvoyer la même demande ne crée pas deux commandes
    client_id: str = Field(pattern=r"^C[0-9]{5}$")
    lignes: list[Ligne] = Field(min_length=1, max_length=50)
    paiement_mode: Literal["carte_bancaire", "paiement_a_la_livraison", "virement", "e-dinar"]
    adresse_index: int | None = Field(default=None, strict=True, ge=0)  # défaut : l'adresse par_defaut


def reserver(db, ligne, session):
    """Décrémente le stock d'une ligne (mise à jour conditionnelle) et renvoie la ligne de commande."""
    identifiant = ObjectId(ligne.produit_id)
    produit = db.produits.find_one({"_id": identifiant}, session=session)
    if not produit:
        raise Erreur(404, "PRODUIT_INTROUVABLE", f"Produit {ligne.produit_id} introuvable.",
                     {"produit_id": ligne.produit_id})
    details = {"produit_id": ligne.produit_id}
    filtre = {"_id": identifiant, "actif": True, "stock": {"$gte": ligne.quantite}}
    increments = {"stock": -ligne.quantite}
    disponible = produit["stock"]
    if produit.get("variantes"):
        variante = next((v for v in produit["variantes"] if v["taille"] == ligne.taille), None)
        if variante is None:
            raise Erreur(400, "PARAMETRE_INVALIDE", f"Choisir une taille proposée pour {produit['sku']}.",
                         {"champ": "lignes"})
        details["taille"] = ligne.taille
        filtre["variantes"] = {"$elemMatch": {"taille": ligne.taille, "stock": {"$gte": ligne.quantite}}}
        increments["variantes.$.stock"] = -ligne.quantite
        disponible = min(disponible, variante["stock"])
    elif ligne.taille is not None:
        raise Erreur(400, "PARAMETRE_INVALIDE", f"{produit['sku']} ne possède pas de taille.", {"champ": "lignes"})
    if not produit["actif"]:
        raise Erreur(409, "PRODUIT_INACTIF", f"{produit['nom']} n’est plus proposé à la vente.", details)
    if not db.produits.update_one(filtre, {"$inc": increments}, session=session).modified_count:
        taille = f" (taille {ligne.taille})" if "taille" in details else ""
        raise Erreur(409, "STOCK_INSUFFISANT", f"Stock insuffisant pour {produit['sku']}{taille}",
                     {**details, "disponible": max(0, disponible)})
    prix = Decimal(str(produit["prix"]))
    promo = promotion_en_cours(produit)
    if promo:
        prix *= 1 - Decimal(str(promo["pourcentage"])) / 100
    resultat = {k: produit[k] for k in ("sku", "nom", "categorie", "vendeur_id")}
    resultat.update(produit_id=identifiant, quantite=ligne.quantite,
                    prix_unitaire=float(prix.quantize(MILLIME, rounding=ROUND_HALF_UP)))
    if "taille" in details:
        resultat["taille"] = ligne.taille
    return resultat


@app.post("/commandes", status_code=201)
def commander(demande: Commande, db: DB, response: Response):
    numero = f"WEB-{demande.reference}"
    contenu = demande.model_dump(mode="json")

    def traiter(session):
        precedente = db.commandes.find_one({"numero": numero}, session=session)
        if precedente:
            if precedente.get("demande") != contenu:
                raise Erreur(409, "REFERENCE_DEJA_UTILISEE", "Référence déjà utilisée pour une autre demande.")
            return precedente, False
        client = db.clients.find_one({"_id": demande.client_id}, {"adresses": 1}, session=session)
        if not client:
            raise Erreur(404, "CLIENT_INTROUVABLE", "Client introuvable.")
        adresses = client["adresses"]
        index = demande.adresse_index
        if index is None:
            index = next((i for i, a in enumerate(adresses) if a.get("par_defaut")), 0)
        if index >= len(adresses):
            raise Erreur(400, "PARAMETRE_INVALIDE", "Adresse de livraison inconnue.", {"champ": "adresse_index"})
        maintenant = datetime.now(UTC)
        lignes = [reserver(db, ligne, session) for ligne in demande.lignes]
        sous_total = sum(Decimal(str(l["prix_unitaire"])) * l["quantite"] for l in lignes)
        frais = Decimal(0) if sous_total >= SEUIL_LIVRAISON_GRATUITE else FRAIS_LIVRAISON
        doc = {"numero": numero, "client_id": demande.client_id, "date_commande": maintenant,
               "statut": "en_attente", "lignes": lignes, "sous_total": float(sous_total),
               "frais_livraison": float(frais), "montant_total": float(sous_total + frais),
               "historique_statuts": [{"statut": "en_attente", "date": maintenant}],
               "paiement": {"mode": demande.paiement_mode},
               "livraison": {"adresse": {k: adresses[index].get(k) for k in ("rue", "ville", "gouvernorat", "code_postal")}},
               "demande": contenu}
        db.commandes.insert_one(doc, session=session)
        return doc, True

    with db.client.start_session() as session:
        try:
            doc, cree = session.with_transaction(traiter, read_concern=ReadConcern("snapshot"),
                                                write_concern=WriteConcern("majority"))
        except DuplicateKeyError:
            doc = db.commandes.find_one({"numero": numero})
            if not doc or doc.get("demande") != contenu:
                raise Erreur(409, "REFERENCE_DEJA_UTILISEE", "Référence de commande déjà utilisée.")
            cree = False
    if not cree:
        response.status_code = 200
    return sortie({k: v for k, v in doc.items() if k != "demande"})


# --- F5 · Espace client ------------------------------------------------------------

PROFIL = {"prenom": 1, "nom": 1, "email": 1, "adresses": 1, "fidelite": 1}
EMAIL = re.compile(r"[^\s@]+@[^\s@]+\.[^\s@]+")


class Connexion(BaseModel):
    model_config = ConfigDict(extra="forbid")
    # Chaîne stricte : un objet comme { "$ne": null } est refusé (400) avant
    # d'atteindre MongoDB, où il deviendrait un opérateur (injection NoSQL).
    email: StrictStr = Field(max_length=254)


@app.post("/clients/connexion")
def connexion(demande: Connexion, db: DB):
    email = demande.email.strip().lower()
    if not EMAIL.fullmatch(email):
        raise Erreur(400, "PARAMETRE_INVALIDE", "Adresse e-mail invalide.", {"champ": "email"})
    client = db.clients.find_one({"email": email}, PROFIL)
    if not client:
        raise Erreur(404, "CLIENT_INTROUVABLE", "Aucun compte n’est associé à cette adresse.")
    return sortie(client)


GOUVERNORATS = Literal["Ariana", "Béja", "Ben Arous", "Bizerte", "Gabès", "Gafsa", "Jendouba", "Kairouan",
                       "Kasserine", "Kébili", "La Manouba", "Le Kef", "Mahdia", "Médenine", "Monastir", "Nabeul",
                       "Sfax", "Sidi Bouzid", "Siliana", "Sousse", "Tataouine", "Tozeur", "Tunis", "Zaghouan"]
CATEGORIES = Literal["Alimentation", "Artisanat", "Beauté", "Électronique", "Maison", "Mode"]
TELEPHONE = re.compile(r"(?:\+216)?([0-9]{2})([0-9]{3})([0-9]{3})")
# C02001 est le client supprimé comme anomalie en partie 1 : ce numéro n'est pas réattribué.
DERNIER_NUMERO_RESERVE = 2001


class AdresseSaisie(BaseModel):
    model_config = ConfigDict(extra="forbid")
    libelle: Literal["Domicile", "Travail", "Parents"] = "Domicile"
    rue: StrictStr = Field(min_length=3, max_length=120)
    ville: StrictStr = Field(min_length=2, max_length=60)
    gouvernorat: GOUVERNORATS
    code_postal: StrictStr = Field(pattern=r"^[0-9]{4}$")


class Inscription(BaseModel):
    """Champs de la collection clients ; obligatoires : prénom, nom, e-mail et une adresse."""
    model_config = ConfigDict(extra="forbid")
    prenom: StrictStr = Field(min_length=1, max_length=50)
    nom: StrictStr = Field(min_length=1, max_length=50)
    email: StrictStr = Field(max_length=254)
    adresse: AdresseSaisie
    date_naissance: date | None = None
    telephone: StrictStr | None = Field(default=None, max_length=20)
    newsletter: StrictBool = False
    categories: list[CATEGORIES] = Field(default_factory=list, max_length=6)


def texte(valeur, champ, minimum):
    """Espaces superflus retirés, puis longueur minimale vérifiée."""
    propre = " ".join(valeur.split())
    if len(propre) < minimum:
        raise Erreur(400, "PARAMETRE_INVALIDE", f"{champ} : au moins {minimum} caractère(s).", {"champ": champ})
    return propre


def il_y_a_18_ans(jour):
    try:
        return jour.replace(year=jour.year - 18)
    except ValueError:  # 29 février
        return jour.replace(year=jour.year - 18, day=28)


def nouvel_identifiant(db):
    dernier = db.clients.find_one({"_id": {"$regex": r"^C[0-9]{5}$"}}, {"_id": 1}, sort=[("_id", -1)])
    numero = max(int(dernier["_id"][1:]) if dernier else 0, DERNIER_NUMERO_RESERVE) + 1
    return f"C{numero:05d}"


def email_pris():
    return Erreur(409, "EMAIL_DEJA_UTILISE", "Un compte existe déjà avec cette adresse.", {"champ": "email"})


@app.post("/clients", status_code=201)
def inscription(demande: Inscription, db: DB):
    """Crée le compte dans la forme des clients existants (sans localisation GPS)
    et renvoie le même profil que la connexion."""
    email = demande.email.strip().lower()
    if not EMAIL.fullmatch(email):
        raise Erreur(400, "PARAMETRE_INVALIDE", "Adresse e-mail invalide.", {"champ": "email"})
    a = demande.adresse
    doc = {"prenom": texte(demande.prenom, "prenom", 1), "nom": texte(demande.nom, "nom", 1), "email": email}
    if demande.date_naissance:
        if not date(1900, 1, 1) <= demande.date_naissance <= il_y_a_18_ans(datetime.now(UTC).date()):
            raise Erreur(400, "PARAMETRE_INVALIDE", "Il faut avoir au moins 18 ans.", {"champ": "date_naissance"})
        # Même stockage que les données : minuit UTC.
        doc["date_naissance"] = datetime.combine(demande.date_naissance, datetime.min.time(), UTC)
    doc["adresses"] = [{"rue": texte(a.rue, "rue", 3), "ville": texte(a.ville, "ville", 2),
                        "gouvernorat": a.gouvernorat, "code_postal": a.code_postal,
                        "libelle": a.libelle, "par_defaut": True}]
    doc["date_inscription"] = datetime.now(UTC).replace(microsecond=0)
    doc["fidelite"] = {"niveau": "bronze", "points": 0}
    doc["preferences"] = {"categories": sorted(set(demande.categories), key=ordre_fr),
                          "newsletter": demande.newsletter}
    if demande.telephone and demande.telephone.strip():
        tel = TELEPHONE.fullmatch(re.sub(r"[\s.-]", "", demande.telephone))
        if not tel:
            raise Erreur(400, "PARAMETRE_INVALIDE", "Téléphone : 8 chiffres, par exemple 20 123 456.",
                         {"champ": "telephone"})
        doc["telephone"] = "+216 " + " ".join(tel.groups())  # format des données : +216 20 105 863
    # Numéro suivant le plus grand identifiant. L'index unique email_1 tranche si deux
    # inscriptions du même e-mail arrivent ensemble ; un identifiant pris entre-temps
    # est recalculé.
    if db.clients.find_one({"email": email}, {"_id": 1}):
        raise email_pris()
    for _ in range(5):
        doc["_id"] = nouvel_identifiant(db)
        try:
            db.clients.insert_one(doc)
            return sortie({k: doc[k] for k in ("_id", "prenom", "nom", "email", "adresses", "fidelite")})
        except DuplicateKeyError as exc:
            if "email" in (exc.details or {}).get("keyPattern", {}):
                raise email_pris()
    raise Erreur(500, "ERREUR_INTERNE", "Identifiant client indisponible, réessayez.")


@app.get("/clients/{client_id}")
def profil(db: DB, client_id: ClientID):
    client = db.clients.find_one({"_id": client_id}, PROFIL)
    if not client:
        raise Erreur(404, "CLIENT_INTROUVABLE", "Client introuvable.")
    return sortie(client)


@app.get("/clients/{client_id}/commandes")
def historique(db: DB, client_id: ClientID, page: Page = 1, limite: Limite = 10):
    if not db.clients.find_one({"_id": client_id}, {"_id": 1}):
        raise Erreur(404, "CLIENT_INTROUVABLE", "Client introuvable.")
    return paginer(db.commandes, {"client_id": client_id}, [("date_commande", -1), ("_id", 1)], page, limite,
                   {"numero": 1, "date_commande": 1, "montant_total": 1, "statut": 1,
                    "nb_articles": {"$sum": "$lignes.quantite"}})


@app.get("/clients/{client_id}/commandes/{numero}")
def suivi(db: DB, client_id: ClientID, numero: Annotated[str, Path(max_length=60)]):
    doc = db.commandes.find_one({"client_id": client_id, "numero": numero}, {"demande": 0})
    if not doc:
        raise Erreur(404, "COMMANDE_INTROUVABLE", "Commande introuvable pour ce client.")
    return sortie(doc)


# --- F6 · Tableau de bord du vendeur connecté -----------------------------------------
# Pas d'administrateur dans medina : seul un vendeur voit un tableau de bord, et
# uniquement celui de sa boutique. Il se connecte avec l'e-mail de sa boutique
# (vendeurs.contact.email) et reçoit un jeton signé (HMAC-SHA256), envoyé ensuite
# dans l'en-tête « Authorization: Bearer <jeton> ». La boutique affichée vient du
# jeton, jamais d'un paramètre : un client ou un visiteur reçoit 401.

def signer(charge):
    return hmac.new(JETON_SECRET, charge.encode(), hashlib.sha256).hexdigest()


def creer_jeton(vendeur_id):
    contenu = json.dumps({"vendeur_id": vendeur_id, "exp": int(time.time()) + JETON_DUREE})
    charge = base64.urlsafe_b64encode(contenu.encode()).decode()
    return f"{charge}.{signer(charge)}"


def lire_jeton(jeton):
    """Identifiant du vendeur si le jeton est intact et non expiré, sinon None."""
    try:
        charge, signature = jeton.split(".")
        if not hmac.compare_digest(signature, signer(charge)):
            return None
        contenu = json.loads(base64.urlsafe_b64decode(charge))
        return contenu["vendeur_id"] if contenu["exp"] > time.time() else None
    except (ValueError, KeyError, TypeError):
        return None


def vendeur_connecte(db: DB, authorization: Annotated[str | None, Header()] = None):
    jeton = authorization.removeprefix("Bearer ").strip() if authorization else ""
    vendeur_id = lire_jeton(jeton) if jeton else None
    if not vendeur_id or not db.vendeurs.find_one({"_id": vendeur_id}, {"_id": 1}):
        raise Erreur(401, "NON_AUTHENTIFIE", "Connexion vendeur requise.", entetes={"WWW-Authenticate": "Bearer"})
    return vendeur_id


VendeurConnecte = Annotated[str, Depends(vendeur_connecte)]


@app.post("/vendeurs/connexion")
def connexion_vendeur(demande: Connexion, db: DB):
    email = demande.email.strip().lower()
    if not EMAIL.fullmatch(email):
        raise Erreur(400, "PARAMETRE_INVALIDE", "Adresse e-mail invalide.", {"champ": "email"})
    vendeur = db.vendeurs.find_one({"contact.email": email}, {"nom_boutique": 1, "adresse.ville": 1})
    if not vendeur:
        raise Erreur(404, "VENDEUR_INTROUVABLE", "Aucune boutique n’est associée à cette adresse.")
    return {"vendeur": {"_id": vendeur["_id"], "nom_boutique": vendeur["nom_boutique"],
                        "ville": vendeur["adresse"]["ville"]},
            "jeton": creer_jeton(vendeur["_id"])}


MONTANT_LIGNE = {"$multiply": ["$lignes.quantite", "$lignes.prix_unitaire"]}


def ventes(annee, vendeur_id):
    """Lignes du vendeur dans les commandes livrées de l'année (index { statut: 1, date_commande: 1 })."""
    return [{"$match": {"statut": "livree", "lignes.vendeur_id": vendeur_id,
                        "date_commande": {"$gte": datetime(annee, 1, 1, tzinfo=UTC),
                                          "$lt": datetime(annee + 1, 1, 1, tzinfo=UTC)}}},
            {"$unwind": "$lignes"}, {"$match": {"lignes.vendeur_id": vendeur_id}}]


def chiffres(db, annee, vendeur_id, par_mois):
    """CA = Σ quantite × prix_unitaire des lignes du vendeur (comme A4) ; commandes = livrées
    avec au moins une de ses lignes. Clé None (année entière) ou numéro du mois."""
    cle = {"$month": "$date_commande"} if par_mois else None
    etapes = [*ventes(annee, vendeur_id),
              {"$group": {"_id": "$_id", "date_commande": {"$first": "$date_commande"}, "ca": {"$sum": MONTANT_LIGNE}}},
              {"$group": {"_id": cle, "ca": {"$sum": "$ca"}, "nb": {"$sum": 1}}}]
    return {g["_id"]: g for g in db.commandes.aggregate(etapes)}


def avis_du_vendeur(db, vendeur_id):
    return {"$match": {"produit_id": {"$in": db.produits.distinct("_id", {"vendeur_id": vendeur_id})}}}


@app.get("/dashboard/resume")
def tableau_resume(db: DB, vendeur_id: VendeurConnecte, annee: Annee = 2025):
    total = chiffres(db, annee, vendeur_id, False).get(None, {"ca": 0, "nb": 0})
    notes = next(db.avis.aggregate([avis_du_vendeur(db, vendeur_id),
                                    {"$group": {"_id": None, "moyenne": {"$avg": "$note"}, "nombre": {"$sum": 1}}}]), None)
    ca = round(total["ca"], 3)
    return {"chiffre_affaires": ca, "nb_commandes": total["nb"],
            "panier_moyen": round(ca / total["nb"], 3) if total["nb"] else None,
            "note_moyenne": round(notes["moyenne"], 2) if notes else None,
            "nb_avis": notes["nombre"] if notes else 0}


@app.get("/dashboard/ca-mensuel")
def tableau_ca_mensuel(db: DB, vendeur_id: VendeurConnecte, annee: Annee = 2025):
    mois = chiffres(db, annee, vendeur_id, True)
    vide = {"ca": 0, "nb": 0}
    return [{"mois": m, "chiffre_affaires": round(mois.get(m, vide)["ca"], 3), "nb_commandes": mois.get(m, vide)["nb"]}
            for m in range(1, 13)]


@app.get("/dashboard/top-produits")
def tableau_top(db: DB, vendeur_id: VendeurConnecte, annee: Annee = 2025, limite: Limite = 10):
    etapes = [*ventes(annee, vendeur_id),
              {"$group": {"_id": "$lignes.produit_id", "nom": {"$first": "$lignes.nom"},
                          "categorie": {"$first": "$lignes.categorie"}, "quantite": {"$sum": "$lignes.quantite"},
                          "chiffre_affaires": {"$sum": MONTANT_LIGNE}}},
              {"$sort": {"quantite": -1, "chiffre_affaires": -1, "_id": 1}}, {"$limit": limite},
              {"$project": {"_id": 0, "produit_id": "$_id", "nom": 1, "categorie": 1, "quantite": 1,
                            "chiffre_affaires": {"$round": ["$chiffre_affaires", 3]}}}]
    return sortie(list(db.commandes.aggregate(etapes)))


@app.get("/dashboard/notes")
def tableau_notes(db: DB, vendeur_id: VendeurConnecte):
    return list(db.avis.aggregate([
        avis_du_vendeur(db, vendeur_id),
        {"$lookup": {"from": "produits", "localField": "produit_id", "foreignField": "_id", "as": "produit"}},
        {"$unwind": "$produit"},
        {"$group": {"_id": "$produit.categorie", "moyenne": {"$avg": "$note"}, "nb_avis": {"$sum": 1}}},
        {"$project": {"_id": 0, "categorie": "$_id", "note_moyenne": {"$round": ["$moyenne", 2]}, "nb_avis": 1}},
        {"$sort": {"note_moyenne": -1, "categorie": 1}}]))
