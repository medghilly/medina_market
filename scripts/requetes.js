// =============================================================================
// MEDINA MARKET - PARTIE 2 : REQUÊTES
// Module : Bases de Données Évoluées (BDE)
// -----------------------------------------------------------------------------
// Exécution :  mongosh "mongodb://localhost:27017" --file scripts/requetes.js
//
// Une requête par besoin du sujet, dans l'ordre : niveau 1 (R1 à R10,
// recherche), niveau 2 (U1 à U6, mises à jour), niveau 3 (A1 à A13,
// agrégations). Pour chaque requête : identifiant du besoin, explication et
// résultat obtenu. La dernière section crée les index et compare les plans
// d'exécution (explain) de R1 à R10 et de A2, sans index puis avec index.
//
// Les résultats indiqués ont été obtenus sur la base corrigée de la partie 1
// (MongoDB 9.0.4, mongosh 2.14.2). Les agrégations sont exécutées après les
// mises à jour U1 à U6 et tiennent donc compte de leurs effets.
//
// Attention : U1 à U6 modifient la base. Exécuter le fichier une seule fois :
// relancé, U1 augmenterait encore les prix et U6 retirerait une autre pièce.
// =============================================================================

var NOM_BASE = "medina";
db = db.getSiblingDB(NOM_BASE);

function titre(id) { print("\n=== " + id + " ==="); }


// =============================================================================
// NIVEAU 1 - RECHERCHE
// =============================================================================

// R1 - Les 10 produits d'artisanat actifs les plus chers (nom, sous-catégorie, prix)
// Explication : filtre sur la catégorie et sur actif, tri décroissant sur le
// prix, limite à 10 ; la projection ne garde que les trois champs demandés.
// Résultat obtenu : 10 produits, tous de la sous-catégorie « Tapis et kilims »
// (deux produits différents portent le nom « Mergoum berbère turquoise ») :
//   Mergoum berbère turquoise 120x180 cm   2154 DT
//   Mergoum berbère blanc 120x180 cm       2125 DT
//   Mergoum berbère bordeaux 120x180 cm    1986 DT
//   Mergoum berbère beige 120x180 cm       1748 DT
//   Mergoum berbère rouge 200x300 cm       1676 DT
//   Mergoum berbère bleu 200x300 cm        1279 DT
//   Kilim tissé main turquoise 80x150 cm   1197 DT
//   Kilim tissé main vert 80x150 cm        1161 DT
//   Mergoum berbère turquoise 120x180 cm   1142 DT
//   Kilim tissé main ocre 160x230 cm       1080 DT
titre("R1");
printjson(db.produits.find(
  { categorie: "Artisanat", actif: true },
  { _id: 0, nom: 1, sous_categorie: 1, prix: 1 }
).sort({ prix: -1 }).limit(10).toArray());

// R2 - Le nombre de clients ayant au moins une adresse à Sfax
// Explication : adresses est un tableau ; le filtre "adresses.ville" est vrai
// dès qu'une des adresses du client a cette ville.
// Résultat obtenu : 313 clients.
titre("R2");
print(db.clients.countDocuments({ "adresses.ville": "Sfax" }));

// R3 - Les produits en stock, entre 50 et 150 DT, portant le tag « fait main »,
//      du moins cher au plus cher
// Explication : stock > 0, prix dans l'intervalle [50, 150], tag présent dans
// le tableau tags ; tri croissant sur le prix.
// Résultat obtenu : 51 produits, de 50 DT (Pyjama enfant noir en laine, Khomsa
// en argent) à 148 DT (Jebba brodée turquoise).
titre("R3");
printjson(db.produits.find(
  { stock: { $gt: 0 }, prix: { $gte: 50, $lte: 150 }, tags: "fait main" },
  { _id: 0, nom: 1, prix: 1, stock: 1 }
).sort({ prix: 1 }).toArray());

// R4 - Le nombre de commandes livrées passées en décembre 2025
// Explication : statut livree et date de commande comprise entre le 01/12/2025
// inclus et le 01/01/2026 exclu.
// Résultat obtenu : 776 commandes.
titre("R4");
print(db.commandes.countDocuments({
  statut: "livree",
  date_commande: { $gte: ISODate("2025-12-01"), $lt: ISODate("2026-01-01") }
}));

// R5 - Les articles de mode disponibles en taille XL avec au moins 5 pièces,
//      en n'affichant que la variante concernée
// Explication : $elemMatch impose que la même variante soit en XL et ait au
// moins 5 pièces ; la projection "variantes.$" n'affiche que cette variante.
// Résultat obtenu : 93 articles, chacun avec sa seule variante XL, par exemple
// MOD-00005 Foulard naturel en cuir : { taille: 'XL', couleur: 'beige', stock: 22 }.
titre("R5");
printjson(db.produits.find(
  { categorie: "Mode", variantes: { $elemMatch: { taille: "XL", stock: { $gte: 5 } } } },
  { _id: 0, sku: 1, nom: 1, "variantes.$": 1 }
).toArray());

// R6 - Le nombre de produits portant à la fois les tags « fait main » et « cadeau »
// Explication : $all exige la présence des deux valeurs dans le tableau tags.
// Résultat obtenu : 55 produits.
titre("R6");
print(db.produits.countDocuments({ tags: { $all: ["fait main", "cadeau"] } }));

// R7 - Le nombre de clients sans numéro de téléphone
// Explication : le champ telephone est facultatif : il est absent du document.
// Résultat obtenu : 516 clients.
titre("R7");
print(db.clients.countDocuments({ telephone: { $exists: false } }));

// R8 - Les produits dont le nom contient « kilim », sans tenir compte de la casse
// Explication : expression régulière avec l'option i (insensible à la casse).
// Résultat obtenu : 13 produits, tous nommés « Kilim tissé main ... » avec une
// majuscule, retrouvés grâce à l'option i : ART-00054, ART-00167, ART-00230,
// ART-00252, ART-00423, ART-00524, ART-00526, ART-00579, ART-00593, ART-00700,
// ART-00720, ART-00754, ART-00770.
titre("R8");
printjson(db.produits.find({ nom: /kilim/i }, { _id: 0, sku: 1, nom: 1 }).toArray());

// R9 - Le nombre de commandes comportant au moins 4 lignes
// Explication : "lignes.3" désigne le 4e élément du tableau (les indices
// commencent à 0) ; il existe si la commande a au moins 4 lignes.
// Résultat obtenu : 1174 commandes.
titre("R9");
print(db.commandes.countDocuments({ "lignes.3": { $exists: true } }));

// R10 - Les 5 clients de niveau « or » abonnés à la newsletter qui ont le plus de points
// Explication : filtre sur les deux sous-documents, tri décroissant sur les
// points, limite à 5.
// Résultat obtenu :
//   C00428 Aziz Gharbi      4136 points
//   C00182 Amira Ben Ali    3045 points
//   C01278 Rania Masmoudi   3029 points
//   C01177 Nadia Trabelsi   2417 points
//   C01495 Amine Dridi      2308 points
titre("R10");
printjson(db.clients.find(
  { "fidelite.niveau": "or", "preferences.newsletter": true },
  { prenom: 1, nom: 1, "fidelite.points": 1 }
).sort({ "fidelite.points": -1 }).limit(5).toArray());


// =============================================================================
// NIVEAU 2 - MISES À JOUR
// =============================================================================

// U1 - Augmenter de 5 % le prix de tous les produits de la marque Samsung
// Explication : la marque est rangée dans caracteristiques ; $mul multiplie le
// prix par 1,05.
// Résultat obtenu : 13 produits modifiés (matchedCount 13, modifiedCount 13) ;
// par exemple ELE-00009 passe de 1436 à 1507,8 DT.
titre("U1");
printjson(db.produits.updateMany(
  { "caracteristiques.marque": "Samsung" },
  { $mul: { prix: 1.05 } }
));

// U2 - Ajouter le tag « promo-ete » aux produits remisés d'au moins 30 %,
//      sans créer de doublon de tag
// Explication : $addToSet n'ajoute le tag que s'il n'est pas déjà dans le tableau.
// Résultat obtenu : 72 produits modifiés (matchedCount 72, modifiedCount 72).
titre("U2");
printjson(db.produits.updateMany(
  { "promotion.pourcentage": { $gte: 30 } },
  { $addToSet: { tags: "promo-ete" } }
));

// U3 - Annuler les commandes encore en attente depuis plus de 30 jours
//      (date de référence : 30/06/2026) en ajoutant l'événement à leur historique
// Explication : en attente depuis plus de 30 jours = commande passée avant le
// 31/05/2026 (30/06/2026 moins 30 jours) ; $set change le statut et $push ajoute
// l'événement « annulee », daté du 30/06/2026, à la fin de historique_statuts.
// Résultat obtenu : 335 commandes annulées (matchedCount 335, modifiedCount 335).
titre("U3");
printjson(db.commandes.updateMany(
  { statut: "en_attente", date_commande: { $lt: ISODate("2026-05-31") } },
  { $set: { statut: "annulee" },
    $push: { historique_statuts: { statut: "annulee", date: ISODate("2026-06-30") } } }
));

// U4 - Créer le vendeur V061 s'il n'existe pas, le mettre à jour sinon, en une seule requête
// Explication : updateOne avec upsert: true crée le document s'il n'existe pas ;
// $set fixe les informations du vendeur, $setOnInsert la date d'inscription,
// écrite seulement à la création.
// Résultat obtenu : V061 n'existait pas, il a été créé (upsertedCount 1,
// insertedId 'V061'). Exécutée une seconde fois, la requête retrouve V061
// (matchedCount 1) sans créer de doublon.
titre("U4");
printjson(db.vendeurs.updateOne(
  { _id: "V061" },
  { $set: {
      nom_boutique: "Atelier de la Médina",
      categories: ["Artisanat"],
      adresse: { rue: "12 rue Sidi Ben Arous", ville: "Tunis", gouvernorat: "Tunis",
                 code_postal: "1008",
                 localisation: { type: "Point", coordinates: [10.1706, 36.7988] } },
      contact: { email: "contact@atelier-de-la-medina-61.tn", telephone: "+216 71 560 061" },
      certifie: false,
      taux_commission: 0.1 },
    $setOnInsert: { date_inscription: ISODate("2026-06-30") } },
  { upsert: true }
));

// U5 - Retirer les promotions expirées au 30/06/2026
// Explication : $unset supprime le sous-document promotion des produits dont la
// date de fin est antérieure au 30/06/2026.
// Résultat obtenu : 80 promotions retirées (matchedCount 80, modifiedCount 80).
titre("U5");
printjson(db.produits.updateMany(
  { "promotion.date_fin": { $lt: ISODate("2026-06-30") } },
  { $unset: { promotion: "" } }
));

// U6 - Retirer une pièce du stock de la variante M d'un article de mode, et du
//      stock total, en une seule requête (article MOD-00014)
// Explication : $elemMatch trouve la variante M encore en stock, l'opérateur
// positionnel $ la désigne, et $inc décrémente les deux stocks en même temps.
// Résultat obtenu : 1 produit modifié ; variante M : 14 -> 13 pièces,
// stock total : 29 -> 28.
titre("U6");
printjson(db.produits.updateOne(
  { sku: "MOD-00014", variantes: { $elemMatch: { taille: "M", stock: { $gt: 0 } } } },
  { $inc: { "variantes.$.stock": -1, stock: -1 } }
));
printjson(db.produits.findOne({ sku: "MOD-00014" }, { _id: 0, sku: 1, stock: 1, variantes: 1 }));


// =============================================================================
// NIVEAU 3 - AGRÉGATIONS
// =============================================================================

// A1 - Le nombre de produits et le prix moyen par catégorie
// Explication : $group par catégorie, $sum compte les produits et $avg calcule
// le prix moyen, arrondi à 2 décimales.
// Résultat obtenu (nombre de produits, prix moyen) :
//   Alimentation 117  36,5 DT      Artisanat 130  326,32 DT
//   Beauté       105  88,43 DT     Maison    114  157,89 DT
//   Mode         195  163,97 DT    Électronique 139  1332,1 DT
titre("A1");
printjson(db.produits.aggregate([
  { $group: { _id: "$categorie", nb_produits: { $sum: 1 }, prix_moyen: { $avg: "$prix" } } },
  { $project: { nb_produits: 1, prix_moyen: { $round: ["$prix_moyen", 2] } } },
  { $sort: { _id: 1 } }
]).toArray());

// A2 - Le chiffre d'affaires mensuel de 2025 (commandes livrées)
// Explication : commandes livrées de 2025, regroupées par mois de la date de
// commande ; le chiffre d'affaires est la somme des montant_total.
// Résultat obtenu (mois : chiffre d'affaires en DT) :
//    1 : 66750,689     2 : 56185,205     3 : 166188,309    4 : 156878,729
//    5 : 86690,905     6 : 90163,432     7 : 108592,908    8 : 131131,669
//    9 : 100688,122   10 : 150967,594   11 : 141763,799   12 : 441009,284
titre("A2");
printjson(db.commandes.aggregate([
  { $match: { statut: "livree",
              date_commande: { $gte: ISODate("2025-01-01"), $lt: ISODate("2026-01-01") } } },
  { $group: { _id: { $month: "$date_commande" }, chiffre_affaires: { $sum: "$montant_total" } } },
  { $project: { chiffre_affaires: { $round: ["$chiffre_affaires", 3] } } },
  { $sort: { _id: 1 } }
]).toArray());

// A3 - Le top 10 des produits les plus vendus, en quantité
// Explication : les commandes annulées ne sont pas des ventes ; $unwind crée un
// document par ligne de commande et $group additionne les quantités par produit.
// Résultat obtenu (SKU, nom, quantité) :
//   ALI-00470  Dattes Deglet Nour 250 g                     75
//   BEA-00465  Savon noir à l'eucalyptus 2 kg               68
//   MOD-00010  Ensemble enfant turquoise                    66
//   ALI-00137  Coffret de dattes fourrées 1 kg              64
//   ALI-00146  Huile d'olive extra vierge du Sahel 100 ml   64
//   MOD-00517  Babouches en cuir naturel                    64
//   ALI-00021  Coffret de dattes fourrées 500 g             63
//   ART-00782  Panier tressé en palmier                     63
//   ALI-00037  Huile d'olive extra vierge bio du Nord 5 L   62
//   MOD-00655  Chéchia traditionnelle bleu                  62
// MOD-00728, lui aussi à 62, est écarté par la limite : les ex æquo sont
// départagés par le SKU.
titre("A3");
printjson(db.commandes.aggregate([
  { $match: { statut: { $ne: "annulee" } } },
  { $unwind: "$lignes" },
  { $group: { _id: "$lignes.sku", nom: { $first: "$lignes.nom" },
              quantite: { $sum: "$lignes.quantite" } } },
  { $sort: { quantite: -1, _id: 1 } },
  { $limit: 10 }
]).toArray());

// A4 - Le chiffre d'affaires et la commission de la plateforme pour les
//      5 meilleurs vendeurs, avec le nom de la boutique
// Explication : le chiffre d'affaires d'un vendeur est la somme quantité × prix
// unitaire de ses lignes dans les commandes livrées ; $lookup ajoute le nom de
// la boutique et le taux de commission, et la commission vaut CA × taux.
// Résultat obtenu (chiffre d'affaires, taux, commission) :
//   V055 Atelier Chaabane        246055,9 DT    10 %   24605,59 DT
//   V056 Souk Sousse             240484,45 DT    8 %   19238,756 DT
//   V003 Comptoir Gharbi         202888,379 DT  15 %   30433,257 DT
//   V023 Les Trésors de Nabeul   202259,8 DT    10 %   20225,98 DT
//   V010 Les Trésors de Sfax     181046,45 DT    8 %   14483,716 DT
titre("A4");
printjson(db.commandes.aggregate([
  { $match: { statut: "livree" } },
  { $unwind: "$lignes" },
  { $group: { _id: "$lignes.vendeur_id",
              chiffre_affaires: { $sum: { $multiply: ["$lignes.quantite", "$lignes.prix_unitaire"] } } } },
  { $sort: { chiffre_affaires: -1 } },
  { $limit: 5 },
  { $lookup: { from: "vendeurs", localField: "_id", foreignField: "_id", as: "vendeur" } },
  { $unwind: "$vendeur" },
  { $project: {
      boutique: "$vendeur.nom_boutique",
      chiffre_affaires: { $round: ["$chiffre_affaires", 3] },
      taux_commission: "$vendeur.taux_commission",
      commission: { $round: [{ $multiply: ["$chiffre_affaires", "$vendeur.taux_commission"] }, 3] } } }
]).toArray());

// A5 - Le panier moyen par niveau de fidélité des clients
// Explication : $lookup rattache chaque commande non annulée à son client pour
// connaître son niveau ; le panier moyen est la moyenne des montant_total.
// Résultat obtenu : or 972,072 DT ; argent 449,25 DT ; bronze 321,978 DT.
titre("A5");
printjson(db.commandes.aggregate([
  { $match: { statut: { $ne: "annulee" } } },
  { $lookup: { from: "clients", localField: "client_id", foreignField: "_id", as: "client" } },
  { $unwind: "$client" },
  { $group: { _id: "$client.fidelite.niveau", panier_moyen: { $avg: "$montant_total" } } },
  { $project: { panier_moyen: { $round: ["$panier_moyen", 3] } } },
  { $sort: { panier_moyen: -1 } }
]).toArray());

// A6 - La note moyenne et le nombre d'avis par catégorie de produit
// Explication : $lookup ajoute à chaque avis la catégorie de son produit, puis
// $group calcule la moyenne des notes et le nombre d'avis par catégorie.
// Résultat obtenu (note moyenne, nombre d'avis) :
//   Beauté 3,93 (733)        Artisanat 3,9 (760)    Maison 3,87 (702)
//   Alimentation 3,86 (898)  Mode 3,85 (1315)       Électronique 3,8 (592)
titre("A6");
printjson(db.avis.aggregate([
  { $lookup: { from: "produits", localField: "produit_id", foreignField: "_id", as: "produit" } },
  { $unwind: "$produit" },
  { $group: { _id: "$produit.categorie", note_moyenne: { $avg: "$note" }, nb_avis: { $sum: 1 } } },
  { $project: { note_moyenne: { $round: ["$note_moyenne", 2] }, nb_avis: 1 } },
  { $sort: { note_moyenne: -1 } }
]).toArray());

// A7 - Le délai moyen de livraison, en jours, par transporteur
// Explication : pour les commandes livrées, $dateDiff compte les jours entre la
// commande et la livraison ; $avg en fait la moyenne par transporteur.
// Résultat obtenu : Aramex 4,72 jours ; First Delivery 5,54 ; Intigo 6,07 ;
// Rapid-Poste 7,85.
titre("A7");
printjson(db.commandes.aggregate([
  { $match: { statut: "livree" } },
  { $group: { _id: "$livraison.transporteur",
              delai_moyen_jours: { $avg: { $dateDiff: {
                startDate: "$date_commande", endDate: "$livraison.date_livraison", unit: "day" } } } } },
  { $project: { delai_moyen_jours: { $round: ["$delai_moyen_jours", 2] } } },
  { $sort: { delai_moyen_jours: 1 } }
]).toArray());

// A8 - La répartition des produits par tranche de prix
//      (0-50, 50-100, 100-250, 250-500, 500-1000, 1000 et plus)
// Explication : $bucket range chaque prix dans une tranche [borne inférieure,
// borne supérieure[ ; default regroupe les prix de 1000 DT et plus.
// Résultat obtenu : 0-50 : 223 produits ; 50-100 : 176 ; 100-250 : 177 ;
// 250-500 : 107 ; 500-1000 : 45 ; 1000 et plus : 72 (total 800).
titre("A8");
printjson(db.produits.aggregate([
  { $bucket: {
      groupBy: "$prix",
      boundaries: [0, 50, 100, 250, 500, 1000],
      default: "1000 et plus",
      output: { nb_produits: { $sum: 1 } } } }
]).toArray());

// A9 - Pour les produits « cadeau » actifs, en une seule requête : le total,
//      la répartition par catégorie et par tranche de prix
// Explication : $facet applique trois sous-pipelines aux mêmes produits filtrés.
// Résultat obtenu : 247 produits.
//   Par catégorie : Alimentation 47, Artisanat 59, Beauté 32, Maison 44,
//   Mode 65 (aucun en Électronique).
//   Par tranche : 0-50 : 74 ; 50-100 : 62 ; 100-250 : 60 ; 250-500 : 36 ;
//   500-1000 : 9 ; 1000 et plus : 6.
titre("A9");
printjson(db.produits.aggregate([
  { $match: { tags: "cadeau", actif: true } },
  { $facet: {
      total: [{ $count: "nb_produits" }],
      par_categorie: [
        { $group: { _id: "$categorie", nb_produits: { $sum: 1 } } },
        { $sort: { _id: 1 } } ],
      par_tranche_prix: [
        { $bucket: { groupBy: "$prix", boundaries: [0, 50, 100, 250, 500, 1000],
                     default: "1000 et plus", output: { nb_produits: { $sum: 1 } } } } ] } }
]).toArray());

// A10 - Le nombre de clients qui n'ont jamais commandé
// Explication : $lookup cherche les commandes de chaque client ; on garde les
// clients dont le tableau de commandes est vide, puis on les compte.
// Résultat obtenu : 48 clients.
titre("A10");
printjson(db.clients.aggregate([
  { $lookup: { from: "commandes", localField: "_id", foreignField: "client_id", as: "commandes" } },
  { $match: { commandes: { $size: 0 } } },
  { $count: "nb_clients_sans_commande" }
]).toArray());

// A11 - Le taux d'annulation par mode de paiement : qu'en concluez-vous ?
// Explication : par mode de paiement, on compte les commandes et, avec $cond,
// celles qui sont annulées ; le taux est leur rapport, en pourcentage.
// Résultat obtenu (commandes, annulées, taux) :
//   paiement_a_la_livraison   3969   755   19 %
//   virement                  2007   157   7,8 %
//   e-dinar                   2019   155   7,7 %
//   carte_bancaire            2005   153   7,6 %
// Conclusion : le paiement à la livraison est annulé environ 2,5 fois plus
// souvent que les paiements en ligne, dont les taux sont presque identiques :
// le client n'a rien payé avant la livraison et renonce plus facilement. La
// plateforme pourrait confirmer ces commandes (appel, acompte) avant l'envoi.
// Les 335 annulations de U3 sont comprises ; sans elles, l'écart est le même
// (14,7 % contre 4,8 à 5,4 %).
titre("A11");
printjson(db.commandes.aggregate([
  { $group: { _id: "$paiement.mode",
              nb_commandes: { $sum: 1 },
              nb_annulees: { $sum: { $cond: [{ $eq: ["$statut", "annulee"] }, 1, 0] } } } },
  { $project: { nb_commandes: 1, nb_annulees: 1,
                taux_annulation: { $round: [{ $multiply: [{ $divide: ["$nb_annulees", "$nb_commandes"] }, 100] }, 1] } } },
  { $sort: { taux_annulation: -1 } }
]).toArray());

// A12 - La vérification que la note moyenne stockée dans chaque produit
//       correspond bien à ses avis
// Explication : $lookup récupère les avis du produit ; on compare le nombre
// d'avis stocké à celui recalculé, et la moyenne stockée à la moyenne
// recalculée. La moyenne stockée étant arrondie à 2 décimales, un écart
// inférieur à 0,01 est accepté ; un produit sans avis a une moyenne nulle.
// Résultat obtenu : les 800 produits sont cohérents (nb_avis_ok et moyenne_ok
// vrais pour tous) : aucune valeur stockée ne contredit les avis.
titre("A12");
printjson(db.produits.aggregate([
  { $lookup: { from: "avis", localField: "_id", foreignField: "produit_id", as: "avis" } },
  { $project: {
      nb_avis_ok: { $eq: ["$evaluation.nb_avis", { $size: "$avis" }] },
      moyenne_ok: { $lt: [{ $abs: { $subtract: [
        { $ifNull: ["$evaluation.moyenne", 0] }, { $ifNull: [{ $avg: "$avis.note" }, 0] }] } }, 0.01] } } },
  { $group: { _id: { nb_avis_ok: "$nb_avis_ok", moyenne_ok: "$moyenne_ok" }, nb_produits: { $sum: 1 } } }
]).toArray());

// A13 - Les 3 mois de l'année les plus actifs, toutes années confondues
// Explication : $month extrait le mois de la date de commande ; on compte les
// commandes par mois, toutes années confondues, et on garde les 3 premiers.
// Résultat obtenu : avril (1518 commandes), décembre (1461), mars (1396).
// Les commandes vont de janvier 2024 à juin 2026 : janvier à juin comptent
// trois années, juillet à décembre deux. Rapporté à une année, décembre est le
// mois le plus actif (730 commandes par an, contre 506 pour avril).
titre("A13");
printjson(db.commandes.aggregate([
  { $group: { _id: { $month: "$date_commande" }, nb_commandes: { $sum: 1 } } },
  { $sort: { nb_commandes: -1 } },
  { $limit: 3 }
]).toArray());


// =============================================================================
// INDEX ET PLANS D'EXÉCUTION (explain) : R1 À R10 ET A2
// =============================================================================
// Pour chaque requête, explain("executionStats") est lancé deux fois :
//   - sans index : hint({ $natural: 1 }) oblige MongoDB à lire toute la
//     collection, comme avant la création des index ;
//   - avec index : après createIndex, MongoDB choisit lui-même son plan.
// Seuls les éléments utiles sont affichés : étapes du plan retenu, index
// utilisé, documents renvoyés (nReturned), documents lus (totalDocsExamined)
// et entrées d'index lues (totalKeysExamined). La durée n'est pas affichée :
// sur des collections aussi petites, elle reste de quelques millisecondes et
// varie d'une exécution à l'autre ; le nombre de documents lus mesure le gain.
// Pour les comptages (countDocuments), on explique le find qui a le même
// filtre : MongoDB y choisit le même index.
//
// Synthèse des résultats obtenus : documents lus sans index -> avec index
// (documents renvoyés) :
//   R1      800 -> 10     (10)
//   R2     2000 -> 313    (313)
//   R3      800 -> 58     (51)
//   R4    10000 -> 776    (776)
//   R5      800 -> 93     (93)
//   R6      800 -> 167    (55)
//   R7     2000 -> 516    (516)
//   R8      800, aucun index utile   (13)
//   R9    10000, aucun index utile   (1174)
//   R10    2000 -> 5      (5)
//   A2    10000 -> 3063   (12 mois)

// Affiche l'essentiel d'un explain("executionStats"). Les étapes se lisent de
// droite à gauche : "LIMIT <- FETCH <- IXSCAN" = parcours de l'index, lecture
// des documents trouvés, puis limite.
function plan(e) {
  if (e.stages) e = e.stages[0].$cursor;              // agrégation : étape $match
  var p = e.queryPlanner.winningPlan.queryPlan || e.queryPlanner.winningPlan;
  var etapes = [], index = null;
  while (p) {
    etapes.push(p.stage);
    if (p.indexName) index = p.indexName;
    p = p.inputStage;
  }
  printjson({ plan: etapes.join(" <- "), index: index,
              nReturned: e.executionStats.nReturned,
              totalDocsExamined: e.executionStats.totalDocsExamined,
              totalKeysExamined: e.executionStats.totalKeysExamined });
}

// Explain R1 - Résultat obtenu : sans index, COLLSCAN puis tri en mémoire
// (SORT), 800 documents lus pour 10 renvoyés. Avec l'index
// categorie_1_actif_1_prix_-1 : IXSCAN, 10 documents lus et plus de tri,
// car l'index donne déjà les prix dans l'ordre.
titre("Explain R1");
print("-- sans index");
plan(db.produits.find({ categorie: "Artisanat", actif: true },
  { _id: 0, nom: 1, sous_categorie: 1, prix: 1 }).sort({ prix: -1 }).limit(10)
  .hint({ $natural: 1 }).explain("executionStats"));
print("-- avec l'index " + db.produits.createIndex({ categorie: 1, actif: 1, prix: -1 }));
plan(db.produits.find({ categorie: "Artisanat", actif: true },
  { _id: 0, nom: 1, sous_categorie: 1, prix: 1 }).sort({ prix: -1 }).limit(10)
  .explain("executionStats"));

// Explain R2 - Résultat obtenu : sans index, COLLSCAN, 2000 clients lus pour
// 313 renvoyés. Avec l'index adresses.ville_1, posé sur la ville de chaque
// adresse du tableau : IXSCAN, 313 clients lus.
titre("Explain R2");
print("-- sans index");
plan(db.clients.find({ "adresses.ville": "Sfax" }).hint({ $natural: 1 }).explain("executionStats"));
print("-- avec l'index " + db.clients.createIndex({ "adresses.ville": 1 }));
plan(db.clients.find({ "adresses.ville": "Sfax" }).explain("executionStats"));

// Explain R3 - Résultat obtenu : sans index, COLLSCAN puis tri, 800 documents
// lus pour 51 renvoyés. Avec l'index tags_1_prix_1 : IXSCAN, 58 documents lus
// et plus de tri ; parmi eux, 7 produits sans stock sont écartés à la lecture.
titre("Explain R3");
print("-- sans index");
plan(db.produits.find({ stock: { $gt: 0 }, prix: { $gte: 50, $lte: 150 }, tags: "fait main" },
  { _id: 0, nom: 1, prix: 1, stock: 1 }).sort({ prix: 1 })
  .hint({ $natural: 1 }).explain("executionStats"));
print("-- avec l'index " + db.produits.createIndex({ tags: 1, prix: 1 }));
plan(db.produits.find({ stock: { $gt: 0 }, prix: { $gte: 50, $lte: 150 }, tags: "fait main" },
  { _id: 0, nom: 1, prix: 1, stock: 1 }).sort({ prix: 1 }).explain("executionStats"));

// Explain R4 - Résultat obtenu : sans index, COLLSCAN, 10000 commandes lues
// pour 776 renvoyées. Avec l'index statut_1_date_commande_1 : IXSCAN,
// 776 commandes lues, exactement celles qui sont renvoyées.
titre("Explain R4");
print("-- sans index");
plan(db.commandes.find({ statut: "livree",
  date_commande: { $gte: ISODate("2025-12-01"), $lt: ISODate("2026-01-01") } })
  .hint({ $natural: 1 }).explain("executionStats"));
print("-- avec l'index " + db.commandes.createIndex({ statut: 1, date_commande: 1 }));
plan(db.commandes.find({ statut: "livree",
  date_commande: { $gte: ISODate("2025-12-01"), $lt: ISODate("2026-01-01") } })
  .explain("executionStats"));

// Explain R5 - Résultat obtenu : sans index, COLLSCAN, 800 produits lus pour
// 93 renvoyés. Avec l'index variantes.taille_1_variantes.stock_1 : IXSCAN,
// 93 produits lus ; avec $elemMatch, l'index combine la taille et le stock
// d'une même variante.
titre("Explain R5");
print("-- sans index");
plan(db.produits.find({ categorie: "Mode", variantes: { $elemMatch: { taille: "XL", stock: { $gte: 5 } } } },
  { _id: 0, sku: 1, nom: 1, "variantes.$": 1 }).hint({ $natural: 1 }).explain("executionStats"));
print("-- avec l'index " + db.produits.createIndex({ "variantes.taille": 1, "variantes.stock": 1 }));
plan(db.produits.find({ categorie: "Mode", variantes: { $elemMatch: { taille: "XL", stock: { $gte: 5 } } } },
  { _id: 0, sku: 1, nom: 1, "variantes.$": 1 }).explain("executionStats"));

// Explain R6 - Résultat obtenu : sans index, COLLSCAN, 800 produits lus pour
// 55 renvoyés. Avec l'index tags_1_prix_1 de R3 : IXSCAN, 167 produits lus ;
// l'index trouve les produits d'un des deux tags, l'autre tag est vérifié à
// la lecture du document.
titre("Explain R6");
print("-- sans index");
plan(db.produits.find({ tags: { $all: ["fait main", "cadeau"] } })
  .hint({ $natural: 1 }).explain("executionStats"));
print("-- avec l'index tags_1_prix_1 (le même que pour R3)");
plan(db.produits.find({ tags: { $all: ["fait main", "cadeau"] } }).explain("executionStats"));

// Explain R7 - Résultat obtenu : sans index, COLLSCAN, 2000 clients lus pour
// 516 renvoyés. Avec l'index telephone_1 : IXSCAN, 516 clients lus ; l'index
// range les clients sans téléphone sous la valeur null.
titre("Explain R7");
print("-- sans index");
plan(db.clients.find({ telephone: { $exists: false } }).hint({ $natural: 1 }).explain("executionStats"));
print("-- avec l'index " + db.clients.createIndex({ telephone: 1 }));
plan(db.clients.find({ telephone: { $exists: false } }).explain("executionStats"));

// Explain R8 - Résultat obtenu : COLLSCAN, 800 produits lus pour 13 renvoyés,
// même avec les index. Une expression régulière qui cherche le mot n'importe
// où dans le nom, sans tenir compte de la casse, ne peut pas exploiter l'ordre
// d'un index classique ; il faudrait un index texte.
titre("Explain R8");
print("-- aucun index utile");
plan(db.produits.find({ nom: /kilim/i }, { _id: 0, sku: 1, nom: 1 }).explain("executionStats"));

// Explain R9 - Résultat obtenu : COLLSCAN, 10000 commandes lues pour 1174
// renvoyées, même avec les index : aucun index ne donne le nombre de lignes
// d'une commande. Il faudrait le stocker dans un champ et indexer ce champ.
titre("Explain R9");
print("-- aucun index utile");
plan(db.commandes.find({ "lignes.3": { $exists: true } }).explain("executionStats"));

// Explain R10 - Résultat obtenu : sans index, COLLSCAN puis tri, 2000 clients
// lus pour 5 renvoyés. Avec l'index
// fidelite.niveau_1_preferences.newsletter_1_fidelite.points_-1 : IXSCAN,
// 5 clients lus et plus de tri : l'index donne directement les 5 clients qui
// ont le plus de points.
titre("Explain R10");
print("-- sans index");
plan(db.clients.find({ "fidelite.niveau": "or", "preferences.newsletter": true },
  { prenom: 1, nom: 1, "fidelite.points": 1 }).sort({ "fidelite.points": -1 }).limit(5)
  .hint({ $natural: 1 }).explain("executionStats"));
print("-- avec l'index " + db.clients.createIndex({ "fidelite.niveau": 1, "preferences.newsletter": 1, "fidelite.points": -1 }));
plan(db.clients.find({ "fidelite.niveau": "or", "preferences.newsletter": true },
  { prenom: 1, nom: 1, "fidelite.points": 1 }).sort({ "fidelite.points": -1 }).limit(5)
  .explain("executionStats"));

// Explain A2 - Résultat obtenu : sans index, COLLSCAN, 10000 commandes lues.
// Avec l'index statut_1_date_commande_1 de R4 : IXSCAN, 3063 commandes lues,
// soit exactement les commandes livrées de 2025 ; le $match placé en tête du
// pipeline utilise l'index, puis $group calcule les 12 mois.
titre("Explain A2");
print("-- sans index");
plan(db.commandes.explain("executionStats").aggregate([
  { $match: { statut: "livree",
              date_commande: { $gte: ISODate("2025-01-01"), $lt: ISODate("2026-01-01") } } },
  { $group: { _id: { $month: "$date_commande" }, chiffre_affaires: { $sum: "$montant_total" } } },
  { $project: { chiffre_affaires: { $round: ["$chiffre_affaires", 3] } } },
  { $sort: { _id: 1 } }
], { hint: { $natural: 1 } }));
print("-- avec l'index statut_1_date_commande_1 (le même que pour R4)");
plan(db.commandes.explain("executionStats").aggregate([
  { $match: { statut: "livree",
              date_commande: { $gte: ISODate("2025-01-01"), $lt: ISODate("2026-01-01") } } },
  { $group: { _id: { $month: "$date_commande" }, chiffre_affaires: { $sum: "$montant_total" } } },
  { $project: { chiffre_affaires: { $round: ["$chiffre_affaires", 3] } } },
  { $sort: { _id: 1 } }
]));

print("\nFin du script requetes.js");
