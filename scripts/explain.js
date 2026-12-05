{
const b = db.getSiblingDB("medina");
const captures = {
  catalogue:b.produits.find({actif:true,categorie:"Artisanat"}).sort({prix:1,_id:1}).limit(10).explain("executionStats"),
  client:b.commandes.find({client_id:"C01512"}).sort({date_commande:-1,_id:1}).limit(10).explain("executionStats"),
  texte:b.produits.find({$text:{$search:"kilim"}},{score:{$meta:"textScore"}}).sort({score:{$meta:"textScore"}}).explain("executionStats")
};
require("fs").writeFileSync("resultats/explain.json",EJSON.stringify(captures,null,2));
}
