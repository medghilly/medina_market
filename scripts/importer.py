"""Importer les cinq tableaux Extended JSON dans des collections vides."""
import os
from pathlib import Path
from bson import json_util
from pymongo import MongoClient

def main():
    db = MongoClient(os.environ["MONGODB_URI"]).medina
    sources = Path(__file__).resolve().parents[1] / "medina_market" / "data"
    noms = ["vendeurs", "clients", "produits", "commandes", "avis"]
    if any(db[n].find_one({}, {"_id": 1}) for n in noms):
        raise SystemExit("Import réservé à une base medina vide pour protéger les données existantes.")
    for nom in noms:
        docs = json_util.loads((sources / f"{nom}.json").read_text(encoding="utf-8"))
        db[nom].insert_many(docs)
        print(nom, db[nom].count_documents({}))

if __name__ == "__main__":
    main()
