// Données fictives pour développer sans le backend (npm run dev:mock).
// Les fichiers JSON sont tirés du jeu de données fourni (medina_market/data) :
// documents anormaux écartés, promotions expirées au 30/06/2026 retirées,
// commandes limitées aux clients C00001 à C00300. Les fonctions imitent les
// réponses et les erreurs décrites dans docs/API.md.
import produits from './produits.json'
import vendeurs from './vendeurs.json'
import avis from './avis.json'
import clients from './clients.json'
import commandesJeu from './commandes.json'
import tableau from './dashboard.json'
import { ApiError } from '../client.js'

// État modifiable de la base fictive (stocks décrémentés, commandes passées),
// gardé dans le localStorage (clé « mm.mock ») pour survivre à un
// rechargement. Supprimer cette clé remet les données fictives à zéro.
const CLE_ETAT = 'mm.mock'
const etat = (() => {
  try { return JSON.parse(localStorage.getItem(CLE_ETAT)) ?? { stocks: {}, commandes: [] } } catch { return { stocks: {}, commandes: [] } }
})()
for (const [id, s] of Object.entries(etat.stocks)) {
  const p = produits.find((x) => x._id === id)
  if (p) { p.stock = s.stock; if (s.variantes) p.variantes = s.variantes }
}
const sauver = () => localStorage.setItem(CLE_ETAT, JSON.stringify(etat))

const attendre = (ms = 250) => new Promise((r) => setTimeout(r, ms))
const invalide = (message, champ) =>
  new ApiError(400, 'PARAMETRE_INVALIDE', message, champ ? { champ } : undefined)

const actifs = produits.filter((p) => p.actif)

function entier(valeur, nom, min, max) {
  const n = Number(valeur)
  if (!Number.isInteger(n) || n < min || n > max) {
    throw invalide(`${nom} doit être un entier entre ${min} et ${max}.`, nom)
  }
  return n
}

function paginer(liste, page = 1, limite = 20) {
  const p = entier(page, 'page', 1, Number.MAX_SAFE_INTEGER)
  const l = entier(limite, 'limite', 1, 50)
  return {
    page: p,
    limite: l,
    total: liste.length,
    pages: Math.ceil(liste.length / l),
    resultats: liste.slice((p - 1) * l, p * l),
  }
}

// Fiche résumée renvoyée dans les listes (GET /produits, GET /recherche).
function resume(p) {
  const r = {
    _id: p._id, sku: p.sku, nom: p.nom, categorie: p.categorie, sous_categorie: p.sous_categorie,
    prix: p.prix, stock: p.stock, tags: p.tags, evaluation: p.evaluation,
  }
  if (p.promotion) r.promotion = p.promotion
  if (p.images) r.image = p.images[0]
  return r
}

const TRIS = {
  prix_asc: (a, b) => a.prix - b.prix,
  prix_desc: (a, b) => b.prix - a.prix,
  note: (a, b) => (b.evaluation.moyenne ?? -1) - (a.evaluation.moyenne ?? -1),
  recent: (a, b) => new Date(b.date_ajout) - new Date(a.date_ajout),
}

function prix(valeur, nom) {
  if (valeur === undefined || valeur === '') return undefined
  const n = Number(valeur)
  if (!Number.isFinite(n) || n < 0) throw invalide(`${nom} doit être un nombre positif.`, nom)
  return n
}

// F1 – GET /produits
export async function getProduits(params = {}) {
  await attendre()
  const min = prix(params.prix_min, 'prix_min')
  const max = prix(params.prix_max, 'prix_max')
  const tri = params.tri ?? 'prix_asc'
  if (!TRIS[tri]) throw invalide('tri inconnu.', 'tri')
  const liste = actifs.filter((p) =>
    (!params.categorie || p.categorie === params.categorie)
    && (min === undefined || p.prix >= min)
    && (max === undefined || p.prix <= max)
    && (!params.tag || p.tags.includes(params.tag))
    && (params.en_stock !== 'true' || p.stock > 0))
  liste.sort(TRIS[tri])
  return paginer(liste.map(resume), params.page, params.limite)
}

// F1 – GET /filtres
export async function getFiltres() {
  await attendre(100)
  const categories = new Map()
  const tags = new Set()
  for (const p of actifs) {
    const c = categories.get(p.categorie) ?? { nom: p.categorie, sous_categories: new Set(), nb_produits: 0 }
    c.sous_categories.add(p.sous_categorie)
    c.nb_produits += 1
    categories.set(p.categorie, c)
    p.tags.forEach((t) => tags.add(t))
  }
  const ordre = (a, b) => a.localeCompare(b, 'fr')
  const prixListe = actifs.map((p) => p.prix)
  return {
    categories: [...categories.values()]
      .map((c) => ({ ...c, sous_categories: [...c.sous_categories].sort(ordre) }))
      .sort((a, b) => ordre(a.nom, b.nom)),
    tags: [...tags].sort(ordre),
    prix: { min: Math.min(...prixListe), max: Math.max(...prixListe) },
  }
}

// F2 – GET /recherche : score proche de l'index texte (nom 10, tags 5, description 1).
const normaliser = (texte) => texte.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')

export async function rechercher(q, page = 1, limite = 20) {
  await attendre()
  if (typeof q !== 'string' || q.trim().length < 2 || q.trim().length > 100) {
    throw invalide('La recherche doit contenir entre 2 et 100 caractères.', 'q')
  }
  const termes = normaliser(q).split(/\s+/).filter((t) => t.length > 1)
  const trouves = []
  for (const p of actifs) {
    const nom = normaliser(p.nom)
    const tags = normaliser(p.tags.join(' '))
    const description = normaliser(p.description ?? '')
    const score = termes.reduce((s, t) =>
      s + (nom.includes(t) ? 10 : 0) + (tags.includes(t) ? 5 : 0) + (description.includes(t) ? 1 : 0), 0)
    if (score > 0) trouves.push({ ...resume(p), score })
  }
  trouves.sort((a, b) => b.score - a.score)
  return paginer(trouves, page, limite)
}

// F3 – GET /produits/:id
const ID_VALIDE = /^[0-9a-f]{24}$/

function trouverProduit(id) {
  if (typeof id !== 'string' || !ID_VALIDE.test(id)) {
    throw new ApiError(400, 'ID_INVALIDE', 'Identifiant de produit invalide.', { champ: 'id' })
  }
  const p = produits.find((x) => x._id === id)
  if (!p) throw new ApiError(404, 'PRODUIT_INTROUVABLE', 'Produit introuvable.')
  return p
}

export async function getProduit(id) {
  await attendre()
  const { vendeur_id: vendeurId, ...p } = trouverProduit(id)
  const v = vendeurs.find((x) => x._id === vendeurId)
  return { ...p, vendeur: v ?? { _id: vendeurId, nom_boutique: vendeurId, ville: null, certifie: false } }
}

// F3 – GET /produits/:id/avis
const TRIS_AVIS = {
  recent: (a, b) => new Date(b.date) - new Date(a.date),
  utiles: (a, b) => b.votes_utiles - a.votes_utiles || new Date(b.date) - new Date(a.date),
}

export async function getAvis(id, page = 1, tri = 'recent', limite = 5) {
  await attendre()
  trouverProduit(id)
  if (!TRIS_AVIS[tri]) throw invalide('tri inconnu.', 'tri')
  const liste = avis.filter((a) => a.produit_id === id).sort(TRIS_AVIS[tri])
  const repartition = { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 }
  liste.forEach((a) => { repartition[a.note] += 1 })
  const reponse = paginer(liste, page, limite)
  return {
    ...reponse,
    repartition,
    resultats: reponse.resultats.map(({ produit_id: __, ...a }) => a),
  }
}

// F5 – POST /clients/connexion : l'e-mail doit être une chaîne. Un objet comme
// { "$ne": null } est refusé (400) au lieu de devenir un opérateur MongoDB.
const EMAIL_VALIDE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export async function connexion(email) {
  await attendre()
  if (typeof email !== 'string') throw invalide('email doit être une chaîne de caractères.', 'email')
  const e = email.trim().toLowerCase()
  if (!EMAIL_VALIDE.test(e)) throw invalide('Adresse e-mail invalide.', 'email')
  const c = clients.find((x) => x.email === e)
  if (!c) throw new ApiError(404, 'CLIENT_INTROUVABLE', 'Aucun compte n’est associé à cette adresse.')
  return c
}

// F5 – GET /clients/:id
export async function getClient(id) {
  await attendre()
  if (typeof id !== 'string' || !/^C\d{5}$/.test(id)) throw invalide('Identifiant de client invalide.', 'id')
  const c = clients.find((x) => x._id === id)
  if (!c) throw new ApiError(404, 'CLIENT_INTROUVABLE', 'Client introuvable.')
  return c
}

// F4 – POST /commandes
const MODES_PAIEMENT = ['carte_bancaire', 'paiement_a_la_livraison', 'virement', 'e-dinar']
const arrondi = (n) => Math.round(n * 1000) / 1000
const hex24 = () => Array.from({ length: 24 }, () => Math.floor(Math.random() * 16).toString(16)).join('')

function remettreEnStock(faits) {
  for (const { p, v, q } of faits) { p.stock += q; if (v) v.stock += q }
}

export async function passerCommande(corps) {
  await attendre(600)
  if (!corps || typeof corps !== 'object') throw invalide('Corps de requête invalide.')
  const { client_id: clientId, lignes, adresse_index: adresseIndex, paiement_mode: paiementMode } = corps
  if (typeof clientId !== 'string') throw invalide('client_id doit être une chaîne de caractères.', 'client_id')
  const client = clients.find((c) => c._id === clientId)
  if (!client) throw new ApiError(404, 'CLIENT_INTROUVABLE', 'Client introuvable.')
  if (!Array.isArray(lignes) || lignes.length === 0 || lignes.length > 50) throw invalide('La commande doit contenir entre 1 et 50 lignes.', 'lignes')
  if (!MODES_PAIEMENT.includes(paiementMode)) throw invalide('Mode de paiement inconnu.', 'paiement_mode')
  const iAdresse = adresseIndex ?? client.adresses.findIndex((a) => a.par_defaut)
  if (!Number.isInteger(iAdresse) || !client.adresses[iAdresse]) throw invalide('adresse_index invalide.', 'adresse_index')

  const preparees = lignes.map((l, i) => {
    if (!l || typeof l.produit_id !== 'string' || !ID_VALIDE.test(l.produit_id)) throw invalide(`Ligne ${i + 1} : produit_id invalide.`, 'lignes')
    if (!Number.isInteger(l.quantite) || l.quantite < 1 || l.quantite > 100) throw invalide(`Ligne ${i + 1} : la quantité doit être un entier entre 1 et 100.`, 'lignes')
    const p = produits.find((x) => x._id === l.produit_id)
    if (!p) throw new ApiError(404, 'PRODUIT_INTROUVABLE', `Produit ${l.produit_id} introuvable.`)
    if (p.variantes && typeof l.taille !== 'string') throw invalide(`Ligne ${i + 1} : taille obligatoire pour ${p.sku}.`, 'lignes')
    return { p, q: l.quantite, taille: p.variantes ? l.taille : undefined }
  })

  // Équivalent de updateOne({ _id, actif: true, stock: { $gte: q } (, variantes: { $elemMatch }) }, { $inc })
  // ligne par ligne : si une ligne échoue, les précédentes sont remises en stock.
  const faits = []
  for (const { p, q, taille } of preparees) {
    const v = taille ? p.variantes.find((x) => x.taille === taille) : null
    if (!p.actif) {
      remettreEnStock(faits)
      throw new ApiError(409, 'PRODUIT_INACTIF', `${p.nom} n’est plus proposé à la vente.`, { produit_id: p._id, taille })
    }
    const disponible = taille ? (v ? Math.min(v.stock, p.stock) : 0) : p.stock
    if (disponible < q) {
      remettreEnStock(faits)
      throw new ApiError(409, 'STOCK_INSUFFISANT', `Stock insuffisant pour ${p.sku}${taille ? ` (taille ${taille})` : ''}`, { produit_id: p._id, taille, disponible })
    }
    p.stock -= q
    if (v) v.stock -= q
    faits.push({ p, v, q })
  }

  const maintenant = new Date().toISOString()
  const lignesCommande = preparees.map(({ p, q, taille }) => {
    const ligne = {
      produit_id: p._id, sku: p.sku, nom: p.nom, categorie: p.categorie, vendeur_id: p.vendeur_id, quantite: q,
      prix_unitaire: arrondi(p.promotion ? p.prix * (1 - p.promotion.pourcentage / 100) : p.prix),
    }
    if (taille) ligne.taille = taille
    return ligne
  })
  const sousTotal = arrondi(lignesCommande.reduce((s, l) => s + l.quantite * l.prix_unitaire, 0))
  const frais = sousTotal >= 150 ? 0 : 8
  const a = client.adresses[iAdresse]
  const commande = {
    _id: hex24(),
    numero: `CMD-2026-${String(10001 + etat.commandes.length).padStart(6, '0')}`,
    client_id: clientId,
    date_commande: maintenant,
    statut: 'en_attente',
    lignes: lignesCommande,
    sous_total: sousTotal,
    frais_livraison: frais,
    montant_total: arrondi(sousTotal + frais),
    historique_statuts: [{ statut: 'en_attente', date: maintenant }],
    paiement: { mode: paiementMode },
    livraison: { adresse: { rue: a.rue, ville: a.ville, gouvernorat: a.gouvernorat, code_postal: a.code_postal } },
  }
  etat.commandes.push(commande)
  for (const { p } of faits) etat.stocks[p._id] = { stock: p.stock, variantes: p.variantes }
  sauver()
  return commande
}

// Commandes du jeu de données + commandes passées dans l'interface.
const toutesCommandes = () => [...etat.commandes, ...commandesJeu]

// F5 – GET /clients/:id/commandes (index { client_id: 1, date_commande: -1 })
export async function getCommandesClient(id, page = 1, limite = 10) {
  await getClient(id)
  const liste = toutesCommandes()
    .filter((c) => c.client_id === id)
    .sort((a, b) => new Date(b.date_commande) - new Date(a.date_commande))
    .map((c) => ({
      _id: c._id, numero: c.numero, date_commande: c.date_commande, statut: c.statut,
      montant_total: c.montant_total, nb_articles: c.lignes.reduce((n, l) => n + l.quantite, 0),
    }))
  return paginer(liste, page, limite)
}

// F5 – GET /commandes/:numero
export async function getCommande(numero) {
  await attendre()
  if (typeof numero !== 'string' || !/^CMD-\d{4}-\d{6}$/.test(numero)) throw invalide('Numéro de commande invalide.', 'numero')
  const c = toutesCommandes().find((x) => x.numero === numero)
  if (!c) throw new ApiError(404, 'COMMANDE_INTROUVABLE', 'Commande introuvable.')
  return c
}

// F6 – Tableau de bord. Les agrégats sont précalculés sur le jeu complet
// (dashboard.json) avec les définitions de la partie 2 : ils redonnent
// exactement A2 (CA mensuel 2025) et A6 (notes par catégorie).
export async function getVendeurs() {
  await attendre(100)
  return [...vendeurs].sort((a, b) => a.nom_boutique.localeCompare(b.nom_boutique, 'fr'))
}

function perimetre(params = {}) {
  const annee = String(params.annee ?? 2025)
  if (!tableau.annees.includes(Number(annee))) throw invalide(`annee doit valoir ${tableau.annees.join(', ')}.`, 'annee')
  const vendeur = params.vendeur_id ?? ''
  if (vendeur && (typeof vendeur !== 'string' || !vendeurs.some((v) => v._id === vendeur))) {
    throw new ApiError(404, 'VENDEUR_INTROUVABLE', 'Vendeur introuvable.')
  }
  return { annee, vendeur }
}

export async function getResume(params) {
  await attendre()
  const { annee, vendeur } = perimetre(params)
  const r = tableau.resume[vendeur]?.[annee] ?? { chiffre_affaires: 0, nb_commandes: 0 }
  const a = tableau.avis[vendeur] ?? { note_moyenne: null, nb_avis: 0 }
  return {
    ...r,
    panier_moyen: r.nb_commandes ? arrondi(r.chiffre_affaires / r.nb_commandes) : null,
    ...a,
  }
}

export async function getCaMensuel(params) {
  await attendre()
  const { annee, vendeur } = perimetre(params)
  return tableau.mensuel[vendeur]?.[annee] ?? Array.from({ length: 12 }, (_, i) => ({ mois: i + 1, chiffre_affaires: 0, nb_commandes: 0 }))
}

export async function getTopProduits(params = {}) {
  await attendre()
  const { annee, vendeur } = perimetre(params)
  const limite = entier(params.limite ?? 10, 'limite', 1, 10)
  return (tableau.top[vendeur]?.[annee] ?? []).slice(0, limite)
}

export async function getNotes(params) {
  await attendre()
  const { vendeur } = perimetre(params)
  return tableau.notes[vendeur] ?? []
}
