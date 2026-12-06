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

// État modifiable de la base fictive (stocks décrémentés, commandes passées,
// comptes créés), gardé dans le localStorage (clé « mm.mock ») pour survivre à un
// rechargement. Supprimer cette clé remet les données fictives à zéro.
const CLE_ETAT = 'mm.mock'
const etat = (() => {
  let lu = null
  try { lu = JSON.parse(localStorage.getItem(CLE_ETAT)) } catch { /* état illisible : on repart de zéro */ }
  return { stocks: {}, commandes: [], clients: [], ...lu }
})()
for (const [id, s] of Object.entries(etat.stocks)) {
  const p = produits.find((x) => x._id === id)
  if (p) { p.stock = s.stock; if (s.variantes) p.variantes = s.variantes }
}
clients.push(...etat.clients)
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
  const vendeur = v ? { _id: v._id, nom_boutique: v.nom_boutique, ville: v.ville, certifie: v.certifie } : null
  return { ...p, vendeur: vendeur ?? { _id: vendeurId, nom_boutique: vendeurId, ville: null, certifie: false } }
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

// F5 – POST /clients : inscription, mêmes règles et mêmes erreurs que l'API.
const GOUVERNORATS = ['Ariana', 'Béja', 'Ben Arous', 'Bizerte', 'Gabès', 'Gafsa', 'Jendouba', 'Kairouan', 'Kasserine',
  'Kébili', 'La Manouba', 'Le Kef', 'Mahdia', 'Médenine', 'Monastir', 'Nabeul', 'Sfax', 'Sidi Bouzid', 'Siliana',
  'Sousse', 'Tataouine', 'Tozeur', 'Tunis', 'Zaghouan']
const CATEGORIES = ['Alimentation', 'Artisanat', 'Beauté', 'Électronique', 'Maison', 'Mode']
const LIBELLES = ['Domicile', 'Travail', 'Parents']
const CHAMPS_INSCRIPTION = ['prenom', 'nom', 'email', 'adresse', 'date_naissance', 'telephone', 'newsletter', 'categories']
const CHAMPS_ADRESSE = ['libelle', 'rue', 'ville', 'gouvernorat', 'code_postal']

function texteSaisi(valeur, champ, min, max) {
  if (typeof valeur !== 'string') throw invalide(`${champ} doit être une chaîne de caractères.`, champ)
  const propre = valeur.split(/\s+/).filter(Boolean).join(' ')
  if (propre.length < min || valeur.length > max) throw invalide(`${champ} : entre ${min} et ${max} caractères.`, champ)
  return propre
}

export async function inscription(corps) {
  await attendre(400)
  if (!corps || typeof corps !== 'object') throw invalide('Corps de requête invalide.')
  const inconnu = Object.keys(corps).find((k) => !CHAMPS_INSCRIPTION.includes(k))
  if (inconnu) throw invalide(`${inconnu} : champ non autorisé.`, inconnu)
  const prenom = texteSaisi(corps.prenom, 'prenom', 1, 50)
  const nom = texteSaisi(corps.nom, 'nom', 1, 50)
  if (typeof corps.email !== 'string') throw invalide('email doit être une chaîne de caractères.', 'email')
  const email = corps.email.trim().toLowerCase()
  if (!EMAIL_VALIDE.test(email)) throw invalide('Adresse e-mail invalide.', 'email')
  const a = corps.adresse
  if (!a || typeof a !== 'object') throw invalide('adresse obligatoire.', 'adresse')
  const inconnuAdresse = Object.keys(a).find((k) => !CHAMPS_ADRESSE.includes(k))
  if (inconnuAdresse) throw invalide(`${inconnuAdresse} : champ non autorisé.`, inconnuAdresse)
  const libelle = a.libelle ?? 'Domicile'
  if (!LIBELLES.includes(libelle)) throw invalide('Libellé : Domicile, Travail ou Parents.', 'libelle')
  const rue = texteSaisi(a.rue, 'rue', 3, 120)
  const ville = texteSaisi(a.ville, 'ville', 2, 60)
  if (!GOUVERNORATS.includes(a.gouvernorat)) throw invalide('Gouvernorat inconnu.', 'gouvernorat')
  if (typeof a.code_postal !== 'string' || !/^\d{4}$/.test(a.code_postal)) throw invalide('Code postal : 4 chiffres.', 'code_postal')
  if (corps.date_naissance != null) {
    const d = new Date(`${corps.date_naissance}T00:00:00Z`)
    const majorite = new Date()
    majorite.setUTCFullYear(majorite.getUTCFullYear() - 18)
    if (Number.isNaN(d.getTime()) || d < new Date('1900-01-01T00:00:00Z') || d > majorite) {
      throw invalide('Il faut avoir au moins 18 ans.', 'date_naissance')
    }
  }
  if (corps.telephone != null && (typeof corps.telephone !== 'string' ||
      (corps.telephone.trim() && !/^(\+216)?\d{8}$/.test(corps.telephone.replace(/[\s.-]/g, ''))))) {
    throw invalide('Téléphone : 8 chiffres, par exemple 20 123 456.', 'telephone')
  }
  if (corps.newsletter != null && typeof corps.newsletter !== 'boolean') throw invalide('newsletter doit être un booléen.', 'newsletter')
  if (corps.categories != null && (!Array.isArray(corps.categories) || corps.categories.some((c) => !CATEGORIES.includes(c)))) {
    throw invalide('Catégorie inconnue.', 'categories')
  }
  if (clients.some((c) => c.email === email)) {
    throw new ApiError(409, 'EMAIL_DEJA_UTILISE', 'Un compte existe déjà avec cette adresse.', { champ: 'email' })
  }
  // C02001 (client supprimé comme anomalie en partie 1) n'est pas réattribué.
  const dernier = Math.max(2001, ...clients.map((c) => Number(c._id.slice(1))))
  const client = {
    _id: `C${String(dernier + 1).padStart(5, '0')}`, prenom, nom, email,
    adresses: [{ libelle, rue, ville, gouvernorat: a.gouvernorat, code_postal: a.code_postal, par_defaut: true }],
    fidelite: { niveau: 'bronze', points: 0 },
  }
  clients.push(client)
  etat.clients.push(client)
  sauver()
  return client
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

const UUID_VALIDE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export async function passerCommande(corps) {
  await attendre(600)
  if (!corps || typeof corps !== 'object') throw invalide('Corps de requête invalide.')
  const { reference, client_id: clientId, lignes, adresse_index: adresseIndex, paiement_mode: paiementMode } = corps
  if (typeof reference !== 'string' || !UUID_VALIDE.test(reference)) throw invalide('reference doit être un UUID.', 'reference')
  // Même référence : la même demande renvoie la commande déjà créée, une autre est refusée.
  const numero = `WEB-${reference.toLowerCase()}`
  const demande = JSON.stringify(corps)
  const precedente = etat.commandes.find((c) => c.numero === numero)
  if (precedente) {
    if (precedente.demande !== demande) throw new ApiError(409, 'REFERENCE_DEJA_UTILISEE', 'Référence déjà utilisée pour une autre demande.')
    const { demande: __, ...commande } = precedente
    return commande
  }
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
    numero,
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
  etat.commandes.push({ ...commande, demande })
  for (const { p } of faits) etat.stocks[p._id] = { stock: p.stock, variantes: p.variantes }
  sauver()
  return commande
}

// Commandes du jeu de données + commandes passées dans l'interface (sans la demande d'origine).
const toutesCommandes = () => [...etat.commandes.map(({ demande: __, ...c }) => c), ...commandesJeu]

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

// F5 – GET /clients/:id/commandes/:numero : une commande n'est lue que par son client.
export async function getCommande(clientId, numero) {
  await attendre()
  if (typeof clientId !== 'string' || !/^C\d{5}$/.test(clientId)) throw new ApiError(400, 'ID_INVALIDE', 'Identifiant de client invalide.', { champ: 'client_id' })
  if (typeof numero !== 'string' || numero.length > 60) throw new ApiError(400, 'ID_INVALIDE', 'Numéro de commande invalide.', { champ: 'numero' })
  const c = toutesCommandes().find((x) => x.numero === numero && x.client_id === clientId)
  if (!c) throw new ApiError(404, 'COMMANDE_INTROUVABLE', 'Commande introuvable pour ce client.')
  return c
}

// F6 – Tableau de bord du vendeur connecté. Les agrégats par vendeur sont
// précalculés sur le jeu complet (dashboard.json) avec les définitions de la
// partie 2 (A4 pour le CA, A6 pour les notes).
export async function connexionVendeur(email) {
  await attendre()
  if (typeof email !== 'string') throw invalide('email doit être une chaîne de caractères.', 'email')
  const e = email.trim().toLowerCase()
  if (!EMAIL_VALIDE.test(e)) throw invalide('Adresse e-mail invalide.', 'email')
  const v = vendeurs.find((x) => x.email === e)
  if (!v) throw new ApiError(404, 'VENDEUR_INTROUVABLE', 'Aucune boutique n’est associée à cette adresse.')
  // Jeton factice : l'API réelle renvoie un jeton signé (HMAC).
  return { vendeur: { _id: v._id, nom_boutique: v.nom_boutique, ville: v.ville }, jeton: `mock.${v._id}` }
}

// Boutique du jeton ; sans jeton valide → 401, comme l'API.
function perimetre(params = {}, jeton) {
  const vendeur = typeof jeton === 'string' && jeton.startsWith('mock.') ? jeton.slice(5) : ''
  if (!vendeurs.some((v) => v._id === vendeur)) throw new ApiError(401, 'NON_AUTHENTIFIE', 'Connexion vendeur requise.')
  const annee = String(params.annee ?? 2025)
  if (!tableau.annees.includes(Number(annee))) throw invalide(`annee doit valoir ${tableau.annees.join(', ')}.`, 'annee')
  return { annee, vendeur }
}

export async function getResume(params, jeton) {
  await attendre()
  const { annee, vendeur } = perimetre(params, jeton)
  const r = tableau.resume[vendeur]?.[annee] ?? { chiffre_affaires: 0, nb_commandes: 0 }
  const a = tableau.avis[vendeur] ?? { note_moyenne: null, nb_avis: 0 }
  return {
    ...r,
    panier_moyen: r.nb_commandes ? arrondi(r.chiffre_affaires / r.nb_commandes) : null,
    ...a,
  }
}

export async function getCaMensuel(params, jeton) {
  await attendre()
  const { annee, vendeur } = perimetre(params, jeton)
  return tableau.mensuel[vendeur]?.[annee] ?? Array.from({ length: 12 }, (_, i) => ({ mois: i + 1, chiffre_affaires: 0, nb_commandes: 0 }))
}

export async function getTopProduits(params = {}, jeton) {
  await attendre()
  const { annee, vendeur } = perimetre(params, jeton)
  const limite = entier(params.limite ?? 10, 'limite', 1, 10)
  return (tableau.top[vendeur]?.[annee] ?? []).slice(0, limite)
}

export async function getNotes(jeton) {
  await attendre()
  const { vendeur } = perimetre({}, jeton)
  return tableau.notes[vendeur] ?? []
}
