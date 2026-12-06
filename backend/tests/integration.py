from concurrent.futures import ThreadPoolExecutor
from copy import deepcopy
from datetime import datetime
from uuid import uuid4
from pathlib import Path
import os,sys
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from api import app, MONGODB_URI, MONGODB_DB
from pymongo import MongoClient
from fastapi.testclient import TestClient
from bson import ObjectId
db=MongoClient(MONGODB_URI)[MONGODB_DB]
with TestClient(app) as api:
 def check(path):
    r=api.get(path); assert r.status_code==200,(path,r.text); return r
 def code(r): return r.json()['erreur']['code']
 prod=check('/produits?en_stock=true&prix_min=50&prix_max=150&limite=3').json()
 assert len(prod['resultats'])==3 and all(50<=p['prix']<=150 and p['stock']>0 for p in prod['resultats'])
 assert prod['pages']==-(-prod['total']//3)
 assert check('/produits/recherche?q=kilim').json()['total']>0
 assert check('/filtres').json()['prix']['min']>=0
 fiche=check('/produits/'+prod['resultats'][0]['_id']).json()
 assert fiche['vendeur']['nom_boutique'] and 'vendeur_id' not in fiche
 avis=check('/produits/'+fiche['_id']+'/avis?tri=utiles').json()
 assert avis['total']==sum(avis['repartition'].values())
 for route in ('/dashboard/resume','/dashboard/ca-mensuel','/dashboard/top-produits','/dashboard/notes'):
    assert code(api.get(route))=='NON_AUTHENTIFIE'
 assert api.post('/vendeurs/connexion',json={'email':'ines.khemiri920@planet.tn'}).status_code==404
 assert api.post('/vendeurs/connexion',json={'email':{'$ne':None}}).status_code==400
 vendeur=api.post('/vendeurs/connexion',json={'email':'Contact@Souk-Tunis-48.tn'}).json()
 assert vendeur['vendeur']['_id']=='V048'
 jeton=vendeur['jeton']; charge,signature=jeton.split('.')
 falsifie=charge.replace(charge[5],'A' if charge[5]!='A' else 'B')+'.'+signature
 assert api.get('/dashboard/resume',headers={'Authorization':'Bearer '+falsifie}).status_code==401
 pro={'Authorization':'Bearer '+jeton}
 resume=api.get('/dashboard/resume?annee=2025&vendeur_id=V001',headers=pro).json()
 assert resume=={'chiffre_affaires':33182.8,'nb_commandes':139,'panier_moyen':238.725,'note_moyenne':4.02,'nb_avis':115},resume
 mois=api.get('/dashboard/ca-mensuel?annee=2025',headers=pro).json()
 assert len(mois)==12 and round(sum(m['chiffre_affaires'] for m in mois),3)==33182.8
 assert sum(n['nb_avis'] for n in api.get('/dashboard/notes',headers=pro).json())==115
 assert len(api.get('/dashboard/top-produits?annee=2025',headers=pro).json())==10
 client='C01512'; chemin=f'/clients/{client}/commandes'
 numero=check(chemin).json()['resultats'][0]['numero']; check(chemin+'/'+numero)
 r=api.post('/clients/connexion',json={'email':{'$ne':None}})
 assert r.status_code==400 and r.json()['erreur']['details']['champ']=='email'
 assert api.post('/clients/connexion',json={'email':'personne@exemple.tn'}).status_code==404
 assert api.get('/produits?prix_min=100&prix_max=1').status_code==400
 assert code(api.get('/produits/'+str(ObjectId())))=='PRODUIT_INTROUVABLE'
 assert code(api.get('/produits/pas-un-id'))=='ID_INVALIDE'
 assert api.get('/produits?categorie=%7B%22%24ne%22%3Anull%7D').json()['total']==0
 p=deepcopy(db.produits.find_one({'categorie':'Mode','actif':True}))
 p.update(_id=ObjectId(),stock=1,variantes=[{'taille':'M','stock':1,'couleur':'noir'}])
 db.produits.insert_one(p)
 refs=[str(uuid4()) for _ in range(3)]
 def panier(ref):return dict(reference=ref,client_id=client,paiement_mode='e-dinar',lignes=[dict(produit_id=str(p['_id']),taille='M',quantite=1)])
 try:
    invalide=panier(refs[2]);invalide['client_id']={'$ne':None}
    assert api.post('/commandes',json=invalide).status_code==400
    rollback=panier(refs[2]); rollback['lignes']*=2
    r=api.post('/commandes',json=rollback)
    assert r.status_code==409 and r.json()['erreur']['details']=={'produit_id':str(p['_id']),'taille':'M','disponible':0},r.text
    assert db.produits.find_one({'_id':p['_id']})['stock']==1
    with ThreadPoolExecutor(2) as pool:
        reponses=list(pool.map(lambda ref:api.post('/commandes',json=panier(ref)),refs[:2]))
    assert sorted(r.status_code for r in reponses)==[201,409],[r.text for r in reponses]
    idx=next(i for i,r in enumerate(reponses) if r.status_code==201)
    creee=reponses[idx].json()
    attendu=round(creee['sous_total']+(0 if creee['sous_total']>=150 else 8),3)
    assert creee['montant_total']==attendu and 'demande' not in creee
    assert api.post('/commandes',json=panier(refs[idx])).status_code==200
    nouveau=check(chemin+'/WEB-'+refs[idx]).json()
    assert nouveau['historique_statuts'][0]['statut']=='en_attente'
    fin=db.produits.find_one({'_id':p['_id']})
    assert fin['stock']==fin['variantes'][0]['stock']==0
    assert db.commandes.count_documents({'numero':{'$in':['WEB-'+ref for ref in refs]}})==1
 finally:
    db.produits.delete_one({'_id':p['_id']})
    db.commandes.delete_many({'numero':{'$in':['WEB-'+ref for ref in refs]}})
 suffixe=uuid4().hex[:8]
 def compte(n,**champs):return {'prenom':'Test','nom':'Inscription','email':f'api{n}.{suffixe}@test.medina.tn','adresse':{'rue':'12 rue de Marseille','ville':'Tunis','gouvernorat':'Tunis','code_postal':'1000'},**champs}
 try:
    r=api.post('/clients',json=compte(1,email=f' API1.{suffixe}@Test.Medina.tn ',telephone='20.123.456',date_naissance='1995-04-12',newsletter=True,categories=['Mode','Artisanat','Mode']))
    assert r.status_code==201,r.text
    cree=r.json(); doc=db.clients.find_one({'_id':cree['_id']})
    assert cree['_id']>'C02001' and set(cree)=={'_id','prenom','nom','email','adresses','fidelite'}
    assert doc['email']==f'api1.{suffixe}@test.medina.tn' and doc['telephone']=='+216 20 123 456'
    assert doc['date_naissance']==datetime(1995,4,12) and doc['preferences']=={'categories':['Artisanat','Mode'],'newsletter':True}
    assert doc['adresses'][0]['par_defaut'] and doc['fidelite']=={'niveau':'bronze','points':0}
    assert api.post('/clients/connexion',json={'email':doc['email'].upper()}).json()['_id']==cree['_id']
    assert code(api.post('/clients',json=compte(1)))=='EMAIL_DEJA_UTILISE'
    for mauvais,champ in ((compte(2,email={'$ne':None}),'email'),(compte(2,role='admin'),'role'),(compte(2,date_naissance='2015-01-01'),'date_naissance'),
                          (compte(2,adresse={'rue':'12 rue de Marseille','ville':'Tunis','gouvernorat':'Paris','code_postal':'1000'}),'gouvernorat')):
        r=api.post('/clients',json=mauvais); assert r.status_code==400 and r.json()['erreur']['details']['champ']==champ,r.text
    with ThreadPoolExecutor(2) as pool:
        meme=list(pool.map(lambda _:api.post('/clients',json=compte(3)),range(2)))
        deux=list(pool.map(lambda n:api.post('/clients',json=compte(n)),(4,5)))
    assert sorted(r.status_code for r in meme)==[201,409],[r.text for r in meme]
    assert [r.status_code for r in deux]==[201,201] and deux[0].json()['_id']!=deux[1].json()['_id']
    assert db.clients.count_documents({'email':{'$regex':rf'\.{suffixe}@test\.medina\.tn$'}})==4
 finally:
    ids=[c['_id'] for c in db.clients.find({'email':{'$regex':rf'\.{suffixe}@test\.medina\.tn$'}},{'_id':1})]
    db.commandes.delete_many({'client_id':{'$in':ids}}); db.clients.delete_many({'_id':{'$in':ids}})
print("OK · Catalogue, filtres, texte, fiche/avis, espace client, validations 400/404.")
print("OK · Tableau de bord : 401 sans jeton ou avec un jeton falsifié ; un vendeur ne voit que sa boutique (V048).")
print("OK · Deux achats concurrents de la dernière taille M : un HTTP 201 et un HTTP 409. Stocks final et variante : 0.")
print("OK · Échec sur la seconde ligne : transaction annulée. Rejeu de la demande gagnante : HTTP 200, une seule commande.")
print("OK · Inscription : compte au format de la collection clients, e-mail déjà pris 409 (même en simultané), comptes de test supprimés.")
