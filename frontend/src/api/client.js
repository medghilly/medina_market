// Appel HTTP vers l'API FastAPI. Les erreurs ont toujours la forme
// { erreur: { code, message, details } } (voir docs/API.md) et sont levées
// sous forme d'ApiError, pour que chaque écran affiche le bon message
// (400 champ invalide, 404 introuvable, 409 stock insuffisant, 500 serveur).

const BASE = '/api'

export class ApiError extends Error {
  constructor(status, code, message, details) {
    super(message)
    this.status = status
    this.code = code
    this.details = details
  }
}

// Chemin + paramètres non vides, par exemple « /api/produits?categorie=Mode&page=2 ».
export function construireUrl(chemin, params) {
  const recherche = new URLSearchParams()
  for (const [cle, valeur] of Object.entries(params ?? {})) {
    if (valeur !== undefined && valeur !== null && valeur !== '') recherche.set(cle, valeur)
  }
  const chaine = recherche.toString()
  return BASE + chemin + (chaine ? `?${chaine}` : '')
}

// `jeton` : jeton du vendeur connecté, envoyé dans l'en-tête Authorization
// (routes du tableau de bord).
export async function requete(chemin, { methode = 'GET', params, corps, jeton } = {}) {
  const entetes = {}
  if (corps) entetes['Content-Type'] = 'application/json'
  if (jeton) entetes.Authorization = `Bearer ${jeton}`
  let reponse
  try {
    reponse = await fetch(construireUrl(chemin, params), {
      method: methode,
      headers: entetes,
      body: corps ? JSON.stringify(corps) : undefined,
    })
  } catch {
    throw new ApiError(0, 'SERVEUR_INJOIGNABLE', 'Le serveur ne répond pas.')
  }

  const donnees = await reponse.json().catch(() => null)
  if (!reponse.ok) {
    const e = donnees?.erreur ?? {}
    throw new ApiError(
      reponse.status,
      e.code ?? 'ERREUR_INTERNE',
      e.message ?? `Erreur ${reponse.status}`,
      e.details,
    )
  }
  return donnees
}
