// Dinar tunisien : 3 décimales (millimes), écrit « 60,821 DT ».
const dinars = new Intl.NumberFormat('fr-FR', {
  minimumFractionDigits: 3,
  maximumFractionDigits: 3,
})
export const formatPrix = (montant) => `${dinars.format(montant)} DT`

// Les 6 catégories du jeu de données, dans l'ordre alphabétique.
export const CATEGORIES = ['Alimentation', 'Artisanat', 'Beauté', 'Électronique', 'Maison', 'Mode']

// Seuil de la livraison gratuite (même règle que le récapitulatif du panier).
export const SEUIL_LIVRAISON_GRATUITE = 150

// Nombre avec séparateur de milliers et `decimales` chiffres après la virgule.
export const formatNombre = (n, decimales = 0) =>
  n.toLocaleString('fr-FR', { minimumFractionDigits: decimales, maximumFractionDigits: decimales })

export const MOIS_COURTS = ['Janv.', 'Févr.', 'Mars', 'Avr.', 'Mai', 'Juin', 'Juil.', 'Août', 'Sept.', 'Oct.', 'Nov.', 'Déc.']
export const MOIS_LONGS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre']

// Prix après promotion. La validité de la promotion (date_fin) est décidée
// par l'API : le frontend affiche la promotion telle qu'elle est reçue.
export function prixRemise(produit) {
  const promo = produit.promotion
  if (!promo) return null
  return produit.prix * (1 - promo.pourcentage / 100)
}

const dateCourte = new Intl.DateTimeFormat('fr-FR', { dateStyle: 'medium' })
const dateHeure = new Intl.DateTimeFormat('fr-FR', { dateStyle: 'medium', timeStyle: 'short' })
export const formatDate = (iso) => dateCourte.format(new Date(iso))
export const formatDateHeure = (iso) => dateHeure.format(new Date(iso))

export const LIBELLES_STATUT = {
  en_attente: 'En attente',
  payee: 'Payée',
  expediee: 'Expédiée',
  livree: 'Livrée',
  annulee: 'Annulée',
  retournee: 'Retournée',
}

export const LIBELLES_PAIEMENT = {
  carte_bancaire: 'Carte bancaire',
  paiement_a_la_livraison: 'Paiement à la livraison',
  virement: 'Virement',
  'e-dinar': 'e-Dinar',
}

export const formatDateLongue = (iso) =>
  new Date(iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Africa/Tunis' })

// « 14 déc. 2025 à 10:22 », heure de Tunis.
export function formatJourHeure(iso) {
  const d = new Date(iso)
  const jour = d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Africa/Tunis' })
  const heure = d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit', timeZone: 'Africa/Tunis' })
  return `${jour} à ${heure}`
}

// ---------------------------------------------------------------------------
// Caractéristiques : une ligne { libelle, texte | liste } par clé, sans
// connaître les clés à l'avance (schéma variable selon la catégorie).
// poids_g → « Poids (g) », garantie_mois → « Garantie (mois) »,
// dimensions_cm { longueur: 222, largeur: 20 } → « 222 × 20 cm ».
const UNITES = { g: 'g', kg: 'kg', ml: 'ml', l: 'L', cm: 'cm', mm: 'mm', mois: 'mois', jours: 'jours', w: 'W', mah: 'mAh', go: 'Go' }
const ACCENTS = { matiere: 'matière', piece: 'pièce', duree: 'durée', electrique: 'électrique', energie: 'énergie', capacite: 'capacité', modele: 'modèle' }
const LIBELLES = { type_peau: 'Type de peau', ram_go: 'RAM (Go)', classe_energie: 'Classe énergétique' }

const majuscule = (s) => s.charAt(0).toUpperCase() + s.slice(1)
const nombre = (n) => (typeof n === 'number' ? n.toLocaleString('fr-FR') : String(n))

function decouper(cle) {
  const mots = cle.split('_')
  const unite = mots.length > 1 && UNITES[mots.at(-1)] ? UNITES[mots.pop()] : null
  return { base: majuscule(mots.map((m) => ACCENTS[m] ?? m).join(' ')), unite }
}

export function ligneCaracteristique(cle, valeur) {
  const { base, unite } = decouper(cle)
  const objet = valeur !== null && typeof valeur === 'object' && !Array.isArray(valeur)
  const libelle = LIBELLES[cle] ?? (unite && !objet ? `${base} (${unite})` : base)
  if (typeof valeur === 'boolean') return { libelle, texte: valeur ? 'Oui' : 'Non' }
  if (Array.isArray(valeur)) return { libelle, liste: valeur.map((x) => majuscule(String(x))) }
  if (objet) return { libelle, texte: Object.values(valeur).map(nombre).join(' × ') + (unite ? ` ${unite}` : '') }
  if (typeof valeur === 'number') return { libelle, texte: nombre(valeur) }
  return { libelle, texte: majuscule(String(valeur)) }
}
