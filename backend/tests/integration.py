from concurrent.futures import ThreadPoolExecutor
from copy import deepcopy
from uuid import uuid4
from pathlib import Path
import os,sys,json
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from api import app
from pymongo import MongoClient
from fastapi.testclient import TestClient
from bson import ObjectId
db=MongoClient(os.environ['MONGODB_URI']).medina
with TestClient(app) as api:
 def check(path):
    r=api.get(path); assert r.status_code==200,(path,r.text); return r
 prod=check('/produits?en_stock=true&prix_min=50&prix_max=150&limite=3').json()
 assert len(prod['items'])==3 and all(50<=p['prix']<=150 and p['stock']>0 for p in prod['items'])
 assert check('/produits/recherche?q=kilim').json()['total']>0
 assert 'avis' in check('/produits/'+prod['items'][0]['_id']).json()
 assert check('/statistiques').json()['nombre_avis']==5000
 assert check('/statistiques/ca.svg').headers['content-type']=='image/svg+xml'
 client='C01512'; chemin=f'/clients/{client}/commandes'
 numero=check(chemin).json()['items'][0]['numero']; check(chemin+'/'+numero)
 assert api.get('/produits?prix_min=100&prix_max=1').status_code==400
 assert api.get('/produits/'+str(ObjectId())).status_code==404
 assert api.get('/produits?categorie=%7B%22%24ne%22%3Anull%7D').json()['total']==0
 p=deepcopy(db.produits.find_one({'categorie':'Mode','actif':True}))
 p.update(_id=ObjectId(),stock=1,variantes=[{'taille':'M','stock':1,'couleur':'noir'}])
 db.produits.insert_one(p)
 refs=[str(uuid4()) for _ in range(3)]
 def panier(ref):return dict(reference=ref,client_id=client,mode='e-dinar',lignes=[dict(produit_id=str(p['_id']),taille='M',quantite=1)])
 try:
    invalide=panier(refs[2]);invalide['client_id']={'$ne':None}
    assert api.post('/commandes',json=invalide).status_code==400
    rollback=panier(refs[2]); rollback['lignes']*=2
    assert api.post('/commandes',json=rollback).status_code==409
    assert db.produits.find_one({'_id':p['_id']})['stock']==1
    with ThreadPoolExecutor(2) as pool:
        reponses=list(pool.map(lambda ref:api.post('/commandes',json=panier(ref)),refs[:2]))
    assert sorted(r.status_code for r in reponses)==[201,409],[r.text for r in reponses]
    idx=next(i for i,r in enumerate(reponses) if r.status_code==201)
    assert api.post('/commandes',json=panier(refs[idx])).status_code==200
    nouveau=check(chemin+'/WEB-'+refs[idx]).json()
    assert nouveau['historique_statuts'][0]['statut']=='en_attente'
    fin=db.produits.find_one({'_id':p['_id']})
    assert fin['stock']==fin['variantes'][0]['stock']==0
    assert db.commandes.count_documents({'numero':{'$in':['WEB-'+ref for ref in refs]}})==1
 finally:
    db.produits.delete_one({'_id':p['_id']})
    db.commandes.delete_many({'numero':{'$in':['WEB-'+ref for ref in refs]}})
print("OK · Catalogue, texte, fiche/avis, espace client, statistiques JSON/SVG, validations 400/404.")
print("OK · Deux achats concurrents de la dernière taille M : un HTTP 201 et un HTTP 409. Stocks final et variante : 0.")
print("OK · Échec sur la seconde ligne : transaction annulée. Rejeu de la demande gagnante : HTTP 200, une seule commande.")
