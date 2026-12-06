// Une fonction par route de docs/API.md. Les composants n'appellent que ces
// fonctions : brancher les données fictives ou l'API réelle ne change rien
// dans les écrans.
//
//   npm run dev        → API FastAPI réelle (http://localhost:8000, via le proxy /api de Vite)
//   npm run dev:mock   → données fictives tirées du jeu de données (src/api/mock)
import { ApiError, requete } from './client.js'

const SIMULATION = import.meta.env.MODE === 'mock'

async function simuler(nom, ...args) {
  const mock = await import('./mock/mock.js')
  if (!mock[nom]) throw new ApiError(501, 'NON_SIMULE', `Données fictives non prévues pour ${nom}.`)
  return mock[nom](...args)
}

const route = (nom, reelle) => (...args) => (SIMULATION ? simuler(nom, ...args) : reelle(...args))

// F1 – Catalogue
export const getProduits = route('getProduits', (params) => requete('/produits', { params }))
export const getFiltres = route('getFiltres', () => requete('/filtres'))

// F2 – Recherche plein texte
export const rechercher = route('rechercher', (q, page = 1, limite = 20) =>
  requete('/produits/recherche', { params: { q, page, limite } }))

// F3 – Fiche produit et avis
export const getProduit = route('getProduit', (id) => requete(`/produits/${encodeURIComponent(id)}`))
export const getAvis = route('getAvis', (id, page = 1, tri = 'recent', limite = 5) =>
  requete(`/produits/${encodeURIComponent(id)}/avis`, { params: { page, tri, limite } }))

// F4 – Commande. Le corps ne contient jamais de prix ; sa `reference` (UUID)
// rend l'envoi rejouable : la même demande renvoyée ne crée pas deux commandes.
export const passerCommande = route('passerCommande', (corps) =>
  requete('/commandes', { methode: 'POST', corps }))

// F5 – Espace client
export const connexion = route('connexion', (email) =>
  requete('/clients/connexion', { methode: 'POST', corps: { email } }))
// Inscription : { prenom, nom, email, adresse: { libelle, rue, ville, gouvernorat,
// code_postal }, date_naissance?, telephone?, newsletter, categories } → même profil que la connexion.
export const inscription = route('inscription', (corps) =>
  requete('/clients', { methode: 'POST', corps }))
export const getClient = route('getClient', (id) => requete(`/clients/${encodeURIComponent(id)}`))
export const getCommandesClient = route('getCommandesClient', (id, page = 1, limite = 10) =>
  requete(`/clients/${encodeURIComponent(id)}/commandes`, { params: { page, limite } }))
// Une commande n'est lue que dans l'espace de son client.
export const getCommande = route('getCommande', (clientId, numero) =>
  requete(`/clients/${encodeURIComponent(clientId)}/commandes/${encodeURIComponent(numero)}`))

// F6 – Tableau de bord, réservé au vendeur connecté (pas d'administrateur).
// La connexion renvoie { vendeur, jeton } ; l'API déduit la boutique du jeton.
// params : { annee, limite }
export const connexionVendeur = route('connexionVendeur', (email) =>
  requete('/vendeurs/connexion', { methode: 'POST', corps: { email } }))
export const getResume = route('getResume', (params, jeton) => requete('/dashboard/resume', { params, jeton }))
export const getCaMensuel = route('getCaMensuel', (params, jeton) => requete('/dashboard/ca-mensuel', { params, jeton }))
export const getTopProduits = route('getTopProduits', (params, jeton) => requete('/dashboard/top-produits', { params, jeton }))
export const getNotes = route('getNotes', (jeton) => requete('/dashboard/notes', { jeton }))
