// Une fonction par route de docs/API.md. Les composants n'appellent que ces
// fonctions : brancher les données fictives ou l'API réelle ne change rien
// dans les écrans.
//
//   npm run dev        → API Django réelle (http://localhost:8000/api)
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
  requete('/recherche', { params: { q, page, limite } }))

// F3 – Fiche produit et avis
export const getProduit = route('getProduit', (id) => requete(`/produits/${encodeURIComponent(id)}`))
export const getAvis = route('getAvis', (id, page = 1, tri = 'recent', limite = 5) =>
  requete(`/produits/${encodeURIComponent(id)}/avis`, { params: { page, tri, limite } }))

// F4 – Commande (le corps ne contient jamais de prix)
export const passerCommande = route('passerCommande', (corps) =>
  requete('/commandes', { methode: 'POST', corps }))

// F5 – Espace client
export const connexion = route('connexion', (email) =>
  requete('/clients/connexion', { methode: 'POST', corps: { email } }))
export const getClient = route('getClient', (id) => requete(`/clients/${encodeURIComponent(id)}`))
export const getCommandesClient = route('getCommandesClient', (id, page = 1, limite = 10) =>
  requete(`/clients/${encodeURIComponent(id)}/commandes`, { params: { page, limite } }))
export const getCommande = route('getCommande', (numero) => requete(`/commandes/${encodeURIComponent(numero)}`))

// F6 – Tableau de bord (params : { annee, vendeur_id, limite })
export const getVendeurs = route('getVendeurs', () => requete('/vendeurs'))
export const getResume = route('getResume', (params) => requete('/dashboard/resume', { params }))
export const getCaMensuel = route('getCaMensuel', (params) => requete('/dashboard/ca-mensuel', { params }))
export const getTopProduits = route('getTopProduits', (params) => requete('/dashboard/top-produits', { params }))
export const getNotes = route('getNotes', (params) => requete('/dashboard/notes', { params }))
