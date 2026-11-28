// =============================================================================
// MEDINA MARKET - PARTIE 1 : IMPORT, EXPLORATION ET QUALITE DES DONNEES
// Module : Bases de Données Évoluées (BDE)
// -----------------------------------------------------------------------------
// Exécution :  mongosh "mongodb://localhost:27017" --file scripts/partie1.js
//      ou, dans mongosh :  load("scripts/partie1.js")
//
// Le fichier suit l'ordre du rapport : 1.1 import, 1.2 structure,
// 1.3 anomalies (détection, correction, vérification), 1.4 analyse du modèle.
//
// Résultats indiqués en commentaire : base d'origine, juste après l'import
// (MongoDB 9.0.4, mongosh 2.14.2), avant toute correction.
// =============================================================================


// -----------------------------------------------------------------------------
// PARAMÈTRES
// -----------------------------------------------------------------------------

// Base sur laquelle le script travaille. Pour tester les corrections sans
// toucher à la base d'origine, indiquer ici le nom d'une copie de la base.
var NOM_BASE = "medina";

// Interrupteur des corrections (section 1.3) :
//   false : lecture seule, la base n'est PAS modifiée ;
//   true  : les 38 documents concernés sont d'abord copiés dans la collection
//           sauvegarde_anomalies, puis les 7 corrections sont appliquées.
// Les corrections ne visent que les documents encore erronés : relancer le
// script après correction ne modifie plus rien.
var APPLIQUER_CORRECTIONS = false;

db = db.getSiblingDB(NOM_BASE);

function titre(t) { print("\n=== " + t + " ==="); }
function afficher(libelle, valeur) {
  print(libelle + " : " + (typeof valeur === "object" ? JSON.stringify(valeur) : valeur));
}


// =============================================================================
// 1.1 IMPORTATION DES DONNÉES ET VÉRIFICATION
// =============================================================================
// Import réalisé dans PowerShell avec le script fourni (MongoDB Database Tools
// 100.20.1). Attention : import.bat utilise l'option --drop, qui remplace les
// collections existantes.
//   $env:Path += ";C:\Program Files (x86)\MongoDB\DatabaseTools\mongodb-database-tools-windows-x86_64-100.20.1\bin"
//   .\import.bat

titre("1.1 Nombre de documents par collection");
var attendus = { clients: 2001, vendeurs: 60, produits: 800, commandes: 10000, avis: 5000 };
var total = 0;
Object.keys(attendus).forEach(function (c) {
  var n = db.getCollection(c).countDocuments();
  total += n;
  afficher(c, n + " (attendu : " + attendus[c] + ")");
});
afficher("total", total + " (attendu : 17861)");
// Après la correction A5 (suppression du doublon), clients = 2000 et total = 17860.


// =============================================================================
// 1.2 STRUCTURE DES DOCUMENTS DE CHAQUE COLLECTION
// =============================================================================

// Pour chaque champ : types BSON rencontrés et nombre d'occurrences.
// chemin : "$$ROOT" pour le document entier, ou "$sous_document" ;
// tableau : nom d'un tableau à dérouler ($unwind) avant l'analyse.
function structure(coll, chemin, tableau) {
  var pipeline = [];
  if (tableau) pipeline.push({ $unwind: "$" + tableau });
  pipeline.push(
    { $project: { champs: { $objectToArray: chemin } } },
    { $unwind: "$champs" },
    { $group: { _id: "$champs.k",
                types: { $addToSet: { $type: "$champs.v" } },
                occurrences: { $sum: 1 } } },
    { $sort: { _id: 1 } }
  );
  print("\n-- " + coll + " / " + (tableau ? tableau + "[]" : chemin));
  db.getCollection(coll).aggregate(pipeline).forEach(function (d) {
    print("  " + d._id.padEnd(22) + JSON.stringify(d.types).padEnd(22) + d.occurrences);
  });
}

titre("1.2.1 Collection clients");
structure("clients", "$$ROOT");
structure("clients", "$adresses", "adresses");
structure("clients", "$fidelite");
structure("clients", "$preferences");
afficher("telephone absent", db.clients.countDocuments({ telephone: { $exists: false } }));        // 516
afficher("fidelite.points de type int", db.clients.countDocuments({ "fidelite.points": { $type: "int" } })); // 2001
afficher("distinct fidelite.niveau", db.clients.distinct("fidelite.niveau"));     // argent, bronze, or
afficher("distinct adresses.libelle", db.clients.distinct("adresses.libelle"));   // Domicile, Parents, Travail

titre("1.2.2 Collection vendeurs");
structure("vendeurs", "$$ROOT");
structure("vendeurs", "$adresse");
structure("vendeurs", "$contact");
structure("vendeurs", "$reseaux_sociaux");
afficher("reseaux_sociaux présent", db.vendeurs.countDocuments({ reseaux_sociaux: { $exists: true } }));     // 17
afficher("taux_commission de type double", db.vendeurs.countDocuments({ taux_commission: { $type: "double" } })); // 60
afficher("distinct categories", db.vendeurs.distinct("categories"));              // 6 catégories

titre("1.2.3 Collection produits");
structure("produits", "$$ROOT");
structure("produits", "$caracteristiques");
structure("produits", "$evaluation");
structure("produits", "$promotion");
structure("produits", "$variantes", "variantes");
afficher("images absent", db.produits.countDocuments({ images: { $exists: false } }));       // 387
afficher("variantes présent", db.produits.countDocuments({ variantes: { $exists: true } })); // 195
afficher("prix de type double", db.produits.countDocuments({ prix: { $type: "double" } })); // 794
afficher("prix de type string", db.produits.countDocuments({ prix: { $type: "string" } })); // 6 (anomalie A1)
afficher("distinct variantes.taille", db.produits.distinct("variantes.taille"));            // L, M, S, XL, XS, XXL

titre("1.2.4 Collection commandes");
structure("commandes", "$$ROOT");
structure("commandes", "$lignes", "lignes");
structure("commandes", "$historique_statuts", "historique_statuts");
structure("commandes", "$paiement");
structure("commandes", "$livraison");
afficher("code_promo absent", db.commandes.countDocuments({ code_promo: { $exists: false } }));       // 8828
afficher("paiement.date présent", db.commandes.countDocuments({ "paiement.date": { $exists: true } })); // 5553
afficher("montant_total de type double", db.commandes.countDocuments({ montant_total: { $type: "double" } })); // 10000
afficher("distinct statut", db.commandes.distinct("statut"));               // 6 statuts
afficher("distinct paiement.mode", db.commandes.distinct("paiement.mode")); // 4 modes

titre("1.2.5 Collection avis");
structure("avis", "$$ROOT");
structure("avis", "$reponse_vendeur");
afficher("reponse_vendeur absent", db.avis.countDocuments({ reponse_vendeur: { $exists: false } })); // 4742
afficher("note de type int", db.avis.countDocuments({ note: { $type: "int" } }));                     // 5000
afficher("distinct note", db.avis.distinct("note"));                   // 1 à 5
afficher("distinct achat_verifie", db.avis.distinct("achat_verifie")); // true

titre("1.2.6 Références sans document cible (7 relations)");
// MongoDB ne contrôle pas les références : on cherche les identifiants orphelins.
function orphelins(coll, champ, cible, tableau) {
  var pipeline = [];
  if (tableau) pipeline.push({ $unwind: "$" + tableau });
  pipeline.push(
    { $lookup: { from: cible, localField: champ, foreignField: "_id", as: "cible" } },
    { $match: { cible: { $size: 0 } } },
    { $count: "n" }
  );
  var r = db.getCollection(coll).aggregate(pipeline).toArray();
  afficher(coll + "." + champ + " -> " + cible, r.length ? r[0].n : 0);
}
orphelins("commandes", "client_id", "clients");                  // 0
orphelins("commandes", "lignes.produit_id", "produits", "lignes"); // 0
orphelins("commandes", "lignes.vendeur_id", "vendeurs", "lignes"); // 0
orphelins("produits", "vendeur_id", "vendeurs");                 // 0
orphelins("avis", "produit_id", "produits");                     // 0
orphelins("avis", "client_id", "clients");                       // 0
orphelins("avis", "commande_id", "commandes");                   // 0


// =============================================================================
// 1.3 DÉTECTION ET CORRECTION DES ANOMALIES
// =============================================================================
// Chaque anomalie est définie par son filtre de détection. Avec
// APPLIQUER_CORRECTIONS = true, les documents sont sauvegardés, corrigés, puis
// la détection est relancée : elle doit renvoyer 0.

// Expressions et listes utilisées par les filtres
var villesRef = Array.from(new Set(db.vendeurs.distinct("adresse.ville")
  .concat(db.commandes.distinct("livraison.adresse.ville"))));

var anomalies = [
  { id: "A1", coll: "produits",  libelle: "prix stocké en chaîne",
    filtre: { prix: { $type: "string" } } },                                    // 6
  { id: "A2", coll: "produits",  libelle: "stock négatif",
    filtre: { stock: { $lt: 0 } } },                                            // 3
  { id: "A3", coll: "clients",   libelle: "ville mal saisie",
    filtre: { adresses: { $elemMatch: { ville: { $nin: villesRef } } } } },     // 12
  { id: "A4", coll: "clients",   libelle: "e-mail en majuscules",
    filtre: { email: /[A-Z]/ } },                                               // 8
  { id: "A5", coll: "clients",   libelle: "doublon C02001 de C00358",
    filtre: { _id: "C02001" } },                                                // 1
  { id: "A6", coll: "commandes", libelle: "commande livrée sans date de livraison",
    filtre: { statut: "livree", "livraison.date_livraison": { $exists: false } } } // 5
];
function filtreDe(id) { return anomalies.filter(function (a) { return a.id === id; })[0].filtre; }

// A7 - contrôle complémentaire : montant total dix fois trop élevé. Le montant
// attendu vaut sous_total + frais_livraison - remise (remise absente = 0) ; la
// tolérance de 0,01 écarte les simples écarts d'arrondi des nombres décimaux.
var montantAttendu = { $subtract: [
  { $add: ["$sous_total", "$frais_livraison"] }, { $ifNull: ["$remise", 0] }] };
var a7 = { id: "A7", coll: "commandes", libelle: "montant total dix fois trop élevé",
  filtre: { $expr: { $gt: [
    { $abs: { $subtract: ["$montant_total", montantAttendu] } }, 0.01] } } };      // 3
var toutes = anomalies.concat([a7]);   // A1 à A7 : sauvegarde, correction, vérification

titre("1.3 Détection");
anomalies.forEach(function (a) {
  afficher(a.id + " " + a.libelle, db.getCollection(a.coll).countDocuments(a.filtre));
});

// Détails affichés dans le rapport
print("\nA1 - prix stockés en chaîne :");
db.produits.find(filtreDe("A1"), { _id: 0, sku: 1, prix: 1 })
  .forEach(function (d) { print("  " + JSON.stringify(d)); });

print("\nA2 - stocks négatifs :");
db.produits.find(filtreDe("A2"), { _id: 0, sku: 1, nom: 1, stock: 1 })
  .forEach(function (d) { print("  " + JSON.stringify(d)); });

print("\nA3 - villes hors référence :");
db.clients.aggregate([
  { $unwind: "$adresses" },
  { $match: { "adresses.ville": { $nin: villesRef } } },
  { $project: { ville: "$adresses.ville", gouvernorat: "$adresses.gouvernorat" } }
]).forEach(function (d) { print("  " + JSON.stringify(d)); });

print("\nA4 - e-mails en double après passage en minuscules (seul le doublon A5 attendu) :");
db.clients.aggregate([
  { $group: { _id: { $toLower: "$email" }, ids: { $push: "$_id" }, n: { $sum: 1 } } },
  { $match: { n: { $gt: 1 } } }
]).forEach(function (d) { print("  " + JSON.stringify(d)); });

print("\nA5 - références au client C02001 (0 attendu pour pouvoir le supprimer) :");
afficher("  commandes", db.commandes.countDocuments({ client_id: "C02001" })); // 0
afficher("  avis", db.avis.countDocuments({ client_id: "C02001" }));           // 0

print("\nA7 - montants totaux dix fois trop élevés (contrôle complémentaire) :");
afficher("  commandes concernées", db.commandes.countDocuments(a7.filtre));    // 3
db.commandes.find(a7.filtre,
  { _id: 0, numero: 1, sous_total: 1, frais_livraison: 1, montant_total: 1 })
  .forEach(function (d) { print("  " + JSON.stringify(d)); });

// -----------------------------------------------------------------------------
// Sauvegarde et corrections (exécutées seulement si APPLIQUER_CORRECTIONS = true)
// -----------------------------------------------------------------------------
if (!APPLIQUER_CORRECTIONS) {
  titre("1.3 Corrections");
  print("Non appliquées : APPLIQUER_CORRECTIONS = false (la base n'a pas été modifiée).");
} else {
  titre("1.3 Sauvegarde des documents concernés");
  // Copie, côté serveur et sans modification, de chaque document dans
  // sauvegarde_anomalies ; keepExisting conserve la première copie.
  toutes.forEach(function (a) {
    db.getCollection(a.coll).aggregate([
      { $match: a.filtre },
      { $project: { _id: { collection: a.coll, id: "$_id", anomalie: a.id },
                    document: "$$ROOT", date_sauvegarde: "$$NOW" } },
      { $merge: { into: "sauvegarde_anomalies",
                  whenMatched: "keepExisting", whenNotMatched: "insert" } }
    ]).toArray();
  });
  db.sauvegarde_anomalies.aggregate([
    { $group: { _id: "$_id.anomalie", n: { $sum: 1 } } }, { $sort: { _id: 1 } }
  ]).forEach(function (d) { afficher("  sauvegarde " + d._id, d.n); }); // 38 au total

  titre("1.3 Corrections");

  // A1 - conversion du prix en nombre décimal (virgule remplacée par un point)
  db.produits.updateMany(filtreDe("A1"),
    [{ $set: { prix: { $convert: {
        input: { $replaceAll: { input: "$prix", find: ",", replacement: "." } },
        to: "double" } } } }]);

  // A2 - stock réel inconnu : ramené à 0 (produit en rupture)
  db.produits.updateMany(filtreDe("A2"), { $set: { stock: 0 } });

  // A3 - espaces supprimés et ville remplacée par sa forme de référence ;
  //      seules les adresses hors référence sont modifiées
  db.clients.updateMany(filtreDe("A3"),
    [{ $set: { adresses: { $map: { input: "$adresses", as: "a", in: { $cond: [
        { $in: ["$$a.ville", villesRef] },
        "$$a",
        { $mergeObjects: ["$$a", { ville: { $ifNull: [
            { $first: { $filter: { input: villesRef, as: "r", cond: { $eq: [
                { $toLower: "$$r" },
                { $toLower: { $trim: { input: "$$a.ville" } } }] } } } },
            "$$a.ville"] } }] }] } } } } }]);

  // A4 - e-mails mis en minuscules (aucune collision, vérifié ci-dessus)
  db.clients.updateMany(filtreDe("A4"),
    [{ $set: { email: { $toLower: { $trim: { input: "$email" } } } } }]);

  // A5 - suppression du doublon, seulement s'il n'est référencé nulle part,
  //      puis index unique sur l'e-mail pour empêcher tout nouveau doublon
  if (db.commandes.countDocuments({ client_id: "C02001" }) === 0 &&
      db.avis.countDocuments({ client_id: "C02001" }) === 0) {
    db.clients.deleteOne(filtreDe("A5"));
  }
  db.clients.createIndex({ email: 1 }, { unique: true });

  // A6 - date de livraison reprise de l'événement « livree » de l'historique
  db.commandes.updateMany(filtreDe("A6"),
    [{ $set: { "livraison.date_livraison": { $arrayElemAt: [
        { $map: { input: { $filter: { input: "$historique_statuts",
                                      cond: { $eq: ["$$this.statut", "livree"] } } },
                  in: "$$this.date" } }, -1] } } }]);

  // A7 - montant total recalculé à partir de ses composantes
  db.commandes.updateMany(a7.filtre,
    [{ $set: { montant_total: { $round: [montantAttendu, 3] } } }]);

  titre("1.3 Vérification après correction (0 attendu partout)");
  toutes.forEach(function (a) {
    afficher(a.id + " " + a.libelle, db.getCollection(a.coll).countDocuments(a.filtre));
  });
  afficher("clients", db.clients.countDocuments());   // 2000
}


// =============================================================================
// 1.4 ANALYSE DU MODÈLE DE DONNÉES
// =============================================================================

titre("1.4.1 Prix recopiés dans les lignes : exemple MOD-00502");
// Le produit a été vendu à deux prix (avant et pendant sa promotion de 15 %).
db.commandes.aggregate([
  { $unwind: "$lignes" },
  { $match: { "lignes.sku": "MOD-00502" } },
  { $group: { _id: "$lignes.sku", prix: { $addToSet: "$lignes.prix_unitaire" } } }
]).forEach(function (d) { print(JSON.stringify(d)); });   // prix : 412 et 350.2

titre("1.4.2 Nombre d'avis par produit");
db.avis.aggregate([
  { $group: { _id: "$produit_id", n: { $sum: 1 } } },
  { $group: { _id: null, min: { $min: "$n" }, max: { $max: "$n" }, moyenne: { $avg: "$n" } } }
]).forEach(function (d) { print(JSON.stringify(d)); });   // min 1, max 20, moyenne 6,68

titre("1.4.3 Cohérence du champ dénormalisé evaluation");
db.produits.aggregate([
  { $lookup: { from: "avis", localField: "_id", foreignField: "produit_id", as: "a" } },
  { $group: { _id: null,
      nb_avis_faux: { $sum: { $cond: [{ $ne: ["$evaluation.nb_avis", { $size: "$a" }] }, 1, 0] } },
      ecart_max_moyenne: { $max: { $abs: { $subtract: [
          { $ifNull: ["$evaluation.moyenne", 0] }, { $ifNull: [{ $avg: "$a.note" }, 0] }] } } } } }
]).forEach(function (d) { print(JSON.stringify(d)); });   // nb_avis_faux 0, écart max 0,005 (arrondi)

// 1.4.3 - maintien de evaluation à l'ajout d'un avis (proposé, non exécuté ;
// pid = identifiant du produit, note = note du nouvel avis) :
// db.produits.updateOne({ _id: pid }, [{ $set: {
//   "evaluation.nb_avis": { $add: ["$evaluation.nb_avis", 1] },
//   "evaluation.moyenne": { $round: [{ $divide: [
//       { $add: [{ $multiply: [{ $ifNull: ["$evaluation.moyenne", 0] },
//                              "$evaluation.nb_avis"] }, note] },
//       { $add: ["$evaluation.nb_avis", 1] }] }, 2] } } }])

titre("1.4.4 Amélioration : règle de validation des produits ($jsonSchema)");
// Le prix doit être un nombre positif et le stock un entier positif ou nul.
var schemaProduits = {
  bsonType: "object",
  required: ["sku", "nom", "prix", "stock", "vendeur_id"],
  properties: {
    prix:  { bsonType: ["double", "int"], minimum: 0 },
    stock: { bsonType: "int", minimum: 0 }
  }
};
// Contrôle en lecture seule : produits actuels que la règle refuserait.
// Avant correction : les 6 prix en chaîne (A1) et les 3 stocks négatifs (A2) ;
// après correction : 0.
afficher("produits refusés par la règle",
  db.produits.countDocuments({ $nor: [{ $jsonSchema: schemaProduits }] }));

// Mise en place de la règle, après les corrections A1 et A2 (modifie la
// configuration de la collection : exécutée seulement si APPLIQUER_CORRECTIONS).
if (APPLIQUER_CORRECTIONS) {
  db.runCommand({ collMod: "produits", validator: { $jsonSchema: schemaProduits } });
  print("Règle de validation appliquée à la collection produits.");
}

print("\nFin du script partie1.js");
