{
const base = db.getSiblingDB("medina");
base.produits.createIndex({actif:1,categorie:1,prix:1,_id:1});
base.produits.createIndex({actif:1,prix:1,_id:1});
base.produits.createIndex({nom:"text",description:"text",tags:"text"},{default_language:"french",name:"recherche_fr"});
base.commandes.createIndex({client_id:1,date_commande:-1,_id:1});
base.commandes.createIndex({statut:1,date_commande:1});
base.commandes.createIndex({numero:1},{unique:true});
base.avis.createIndex({produit_id:1,date:-1,_id:1});
}
