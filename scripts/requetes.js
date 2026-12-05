// Sur une copie fraîchement corrigée : U1 et U6 sont cumulatives.
// Les résultats complets sont exportés en Extended JSON dans resultats/.
{
const base = db.getSiblingDB("medina");
const {produits:p,commandes:c,clients:u,vendeurs:v,avis:a} = base;
const fs = require("fs");
fs.mkdirSync("resultats",{recursive:true});
const resultats = {};
const noter = (id, valeur) => { resultats[id] = valeur; print(id, Array.isArray(valeur) ? valeur.length+" lignes" : EJSON.stringify(valeur)); };
const dates = (de,a) => ({$gte:new Date(de),$lt:new Date(a)});
const article = {_id:0,sku:1,nom:1,prix:1};
const xl = {taille:"XL",stock:{$gte:5}};
const ventes = {$match:{statut:"livree"}};
const lignes = {$unwind:"$lignes"};
const tranches = {$bucket:{groupBy:"$prix",boundaries:[0,50,100,250,500,1000],default:"1000 et plus"}};

// R1 · Artisanat actif, les dix plus chers. Résultat : 10 lignes.
noter("R1",p.find({categorie:"Artisanat",actif:true},{_id:0,nom:1,sous_categorie:1,prix:1}).sort({prix:-1,_id:1}).limit(10).toArray());
// R2 · Un client est compté une seule fois même avec deux adresses à Sfax. Résultat : 313.
noter("R2",u.countDocuments({"adresses.ville":"Sfax"}));
// R3 · Bornes de prix inclusives, au moins une pièce. Résultat : 51 lignes.
noter("R3",p.find({stock:{$gt:0},prix:{$gte:50,$lte:150},tags:"fait main"},article).sort({prix:1,_id:1}).toArray());
// R4 · Dates UTC, borne de janvier exclue. Résultat : 776.
noter("R4",c.countDocuments({statut:"livree",date_commande:dates("2025-12-01","2026-01-01")}));
// R5 · Taille et stock doivent porter sur la même variante. Résultat : 93 lignes.
noter("R5",p.find({categorie:"Mode",variantes:{$elemMatch:xl}},{_id:0,sku:1,nom:1,variantes:{$elemMatch:xl}}).sort({sku:1}).toArray());
// R6 · Présence simultanée des deux tags. Résultat : 55.
noter("R6",p.countDocuments({tags:{$all:["fait main","cadeau"]}}));
// R7 · Téléphone absent, nul ou vide. Résultat : 516.
noter("R7",u.countDocuments({telephone:{$in:[null,""]}}));
// R8 · Recherche insensible à la casse. Résultat : 13 lignes.
noter("R8",p.find({nom:/kilim/i},article).sort({sku:1}).toArray());
// R9 · L'indice 3 signale une quatrième ligne. Résultat : 1174.
noter("R9",c.countDocuments({"lignes.3":{$exists:true}}));
// R10 · Les plus grands soldes de points ; identifiant pour départager les ex æquo. Résultat : 5 lignes.
noter("R10",u.find({"fidelite.niveau":"or","preferences.newsletter":true},{prenom:1,nom:1,"fidelite.points":1}).sort({"fidelite.points":-1,_id:1}).limit(5).toArray());

// U1 · Hausse Samsung arrondie au millime. Résultat : 13 document(s) modifié(s).
noter("U1",p.updateMany({"caracteristiques.marque":"Samsung"},[{$set:{prix:{$round:[{$multiply:["$prix",1.05]},3]}}}]));
// U2 · Ajout sans doublons. Résultat : 72 document(s) modifié(s).
noter("U2",p.updateMany({"promotion.pourcentage":{$gte:30}},{$addToSet:{tags:"promo-ete"}}));
// U3 · Âge strictement supérieur à 30 jours au 30 juin à 00:00 UTC. Résultat : 335 document(s) modifié(s).
const reference = new Date("2026-06-30T00:00:00Z");
noter("U3",c.updateMany({statut:"en_attente",date_commande:{$lt:new Date(+reference-30*86400000)}},
  {$set:{statut:"annulee"},$push:{historique_statuts:{statut:"annulee",date:reference}}}));
// U4 · Vendeur fictif pour l'exercice. Date d'inscription conservée aux relances. Résultat : V061 créé.
noter("U4",v.updateOne({_id:"V061"},{$set:{nom_boutique:"Atelier de la Médina",categories:["Artisanat"],
  adresse:{rue:"1 rue de la Médina",ville:"Tunis",gouvernorat:"Tunis",code_postal:"1000",localisation:{type:"Point",coordinates:[10.17,36.8]}},
  contact:{email:"atelier@example.org",telephone:"+216 00 000 000"},certifie:false,taux_commission:0.10},
  $setOnInsert:{date_inscription:reference}},{upsert:true}));
// U5 · Promotions arrivées à échéance jusqu'à la fin du 30 juin inclus. Résultat : 81 document(s) modifié(s).
noter("U5",p.updateMany({"promotion.date_fin":{$lt:new Date("2026-07-01")}},{$unset:{promotion:""}}));
// U6 · Un seul document et deux décréments conditionnels, sur un article déterministe. Résultat : 1 document(s) modifié(s).
const disponible = {categorie:"Mode",stock:{$gte:1},variantes:{$elemMatch:{taille:"M",stock:{$gte:1}}}};
const cible = p.find(disponible).sort({sku:1}).limit(1).toArray()[0];
noter("U6",cible ? {sku:cible.sku,...p.updateOne({...disponible,_id:cible._id},{$inc:{stock:-1,"variantes.$.stock":-1}})} : {modifiedCount:0});

// A1 · Nombre d'articles et prix moyen par catégorie. Résultat : 6 catégories.
noter("A1",p.aggregate([{$group:{_id:"$categorie",nombre:{$sum:1},prix_moyen:{$avg:"$prix"}}},{$sort:{_id:1}}]).toArray());
// A2 · Total facturé, frais et remises inclus, par mois de commande. Résultat : 12 mois.
noter("A2",c.aggregate([{$match:{statut:"livree",date_commande:dates("2025-01-01","2026-01-01")}},
  {$group:{_id:{$month:"$date_commande"},ca:{$sum:"$montant_total"}}},{$sort:{_id:1}}]).toArray());
// A3 · Quantités livrées par produit. Résultat : 10 produits, ALI-00470 en tête (58 pièces).
noter("A3",c.aggregate([ventes,lignes,{$group:{_id:"$lignes.sku",nom:{$first:"$lignes.nom"},quantite:{$sum:"$lignes.quantite"}}},
  {$sort:{quantite:-1,_id:1}},{$limit:10}]).toArray());
// A4 · CA marchand brut des lignes livrées, hors port et avant remise de commande. Résultat : 5 vendeurs, V055 en tête.
noter("A4",c.aggregate([ventes,lignes,{$group:{_id:"$lignes.vendeur_id",ca:{$sum:{$multiply:["$lignes.quantite","$lignes.prix_unitaire"]}}}},
  {$sort:{ca:-1,_id:1}},{$limit:5},{$lookup:{from:"vendeurs",localField:"_id",foreignField:"_id",as:"boutique"}},{$unwind:"$boutique"},
  {$project:{nom:"$boutique.nom_boutique",ca:1,commission:{$multiply:["$ca","$boutique.taux_commission"]}}}]).toArray());
// A5 · Panier facturé des commandes livrées, selon le niveau actuel du client. Résultat : 3 niveaux de fidélité.
noter("A5",c.aggregate([ventes,{$lookup:{from:"clients",localField:"client_id",foreignField:"_id",as:"client"}},{$unwind:"$client"},
  {$group:{_id:"$client.fidelite.niveau",panier_moyen:{$avg:"$montant_total"}}},{$sort:{_id:1}}]).toArray());
// A6 · Chaque avis pèse une fois dans la moyenne de sa catégorie. Résultat : 6 catégories.
noter("A6",a.aggregate([{$lookup:{from:"produits",localField:"produit_id",foreignField:"_id",as:"produit"}},{$unwind:"$produit"},
  {$group:{_id:"$produit.categorie",moyenne:{$avg:"$note"},avis:{$sum:1}}},{$sort:{_id:1}}]).toArray());
// A7 · Du passage de la commande à la livraison, en jours de 24 heures. Résultat : 4 transporteurs.
noter("A7",c.aggregate([ventes,{$group:{_id:"$livraison.transporteur",jours:{$avg:{$divide:[{$subtract:["$livraison.date_livraison","$date_commande"]},86400000]}}}},{$sort:{_id:1}}]).toArray());
// A8 · Bornes inférieures incluses ; le stock de prix négatifs a été vérifié. Résultat : 6 tranches.
noter("A8",p.aggregate([tranches]).toArray());
// A9 · Trois vues du même ensemble avec $facet. Résultat : 1 document contenant les trois distributions.
noter("A9",p.aggregate([{$match:{actif:true,tags:"cadeau"}},{$facet:{total:[{$count:"nombre"}],categories:[{$sortByCount:"$categorie"}],prix:[tranches]}}]).toArray());
// A10 · Anti-jointure. Une première commande suffit pour exclure le client. Résultat : 48 clients.
noter("A10",u.aggregate([{$lookup:{from:"commandes",localField:"_id",foreignField:"client_id",pipeline:[{$limit:1},{$project:{_id:1}}],as:"achat"}},
  {$match:{"achat.0":{$exists:false}}},{$count:"nombre"}]).toArray());
// A11 · Dénominateur : toutes les commandes de chaque mode. Résultat : paiement à la livraison : 19,02 %, autres modes : 7,63 à 7,82 % ; comparaison descriptive après U3.
noter("A11",c.aggregate([{$group:{_id:"$paiement.mode",total:{$sum:1},annulees:{$sum:{$cond:[{$eq:["$statut","annulee"]},1,0]}}}},
  {$set:{taux_pct:{$multiply:[100,{$divide:["$annulees","$total"]}]}}},{$sort:{taux_pct:-1}}]).toArray());
// A12 · Recalcul à la précision du jeu ; sans avis, moyenne nulle et compteur zéro. Résultat : 0 écart sur 800 produits.
noter("A12",p.aggregate([{$lookup:{from:"avis",localField:"_id",foreignField:"produit_id",as:"notes"}},
  {$project:{sku:1,evaluation:1,calculee:{$round:[{$avg:"$notes.note"},2]},nombre:{$size:"$notes"}}},
  {$match:{$expr:{$or:[{$ne:["$calculee","$evaluation.moyenne"]},{$ne:["$nombre","$evaluation.nb_avis"]}]}}}]).toArray());
// A13 · Activité = commandes passées, tous statuts et millésimes confondus. Résultat : avril (1518), décembre (1461), mars (1396).
noter("A13",c.aggregate([{$group:{_id:{$month:"$date_commande"},commandes:{$sum:1}}},{$sort:{commandes:-1,_id:1}},{$limit:3}]).toArray());
fs.writeFileSync("resultats/requetes.json",EJSON.stringify(resultats,null,2));
}
