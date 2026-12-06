// Écran où revenir après une connexion ou une inscription (?retour=/panier) :
// seulement une page du site, jamais une autre adresse (« //site », « /\site »).
export function retourInterne(params) {
  const retour = params.get('retour')
  return retour && /^\/(?![/\\])/.test(retour) ? retour : null
}
