// Messages affichés quand l'API renvoie une erreur (400, 404, 409, 500…).
// Règle : l'écran n'affiche jamais le code HTTP ni le message technique du
// serveur, seulement une phrase que tout le monde comprend et qui dit quoi
// faire ensuite. Les codes restent visibles dans l'onglet Réseau des outils
// de développement du navigateur (utile pendant la démonstration).

const champ = (e) => e?.details?.champ

// Bandeau pleine largeur : serveur injoignable (status 0) ou erreur interne (500).
export function messageServeur(e) {
  return e?.status === 0
    ? { titre: 'Le site ne répond pas pour le moment.', texte: 'Vérifiez votre connexion Internet, puis réessayez.' }
    : { titre: 'Un problème technique est survenu de notre côté.', texte: 'Réessayez dans quelques instants.' }
}

// F1 – Catalogue : filtre refusé par l'API (400).
export function messageFiltres(e) {
  if (champ(e) === 'prix_min') return 'Le prix minimum doit être un nombre positif.'
  if (champ(e) === 'prix_max') return 'Le prix maximum doit être un nombre positif, au moins égal au prix minimum.'
  return 'Un des filtres choisis n’est pas reconnu. Réinitialisez les filtres pour revoir tout le catalogue.'
}

// F2 – Recherche refusée par l'API (400) : la règle est de 2 à 100 caractères.
export function messageRecherche(q) {
  const n = q.trim().length
  if (n < 2) return { titre: 'Recherche trop courte', texte: 'Saisissez au moins 2 caractères, par exemple « tapis ».' }
  if (n > 100) return { titre: 'Recherche trop longue', texte: 'Saisissez 100 caractères au maximum.' }
  return { titre: 'Recherche impossible', texte: 'Modifiez votre recherche, puis réessayez.' }
}

// F4 – Message sous la ligne du panier visée par un 409.
export function messageLigne(e, ligne) {
  const nom = ligne.taille ? `${ligne.nom} (taille ${ligne.taille})` : ligne.nom
  if (e.code === 'PRODUIT_INACTIF') return `${nom} n’est plus en vente. Retirez-le du panier pour continuer.`
  const reste = e.details?.disponible
  if (reste === 0) return `${nom} est épuisé. Retirez-le du panier pour continuer.`
  if (reste > 0) return `Il ne reste que ${reste} pièce${reste > 1 ? 's' : ''} de ${nom}. Diminuez la quantité pour continuer.`
  return `${nom} n’est plus disponible dans la quantité demandée.`
}

// F4 – Message en haut du panier quand la commande est refusée (400, 404, 409).
export function messageCommande(e) {
  if (e.code === 'PRODUIT_INACTIF') return 'Un article de votre panier n’est plus en vente. Retirez la ligne signalée, puis confirmez à nouveau.'
  if (e.status === 409) return 'Un article n’est plus disponible dans la quantité demandée. Modifiez la ligne signalée, puis confirmez à nouveau.'
  if (e.code === 'CLIENT_INTROUVABLE') return 'Votre compte est introuvable. Déconnectez-vous, reconnectez-vous, puis confirmez à nouveau.'
  if (e.status === 404) return 'Un article de votre panier n’existe plus. Retirez-le, puis confirmez à nouveau.'
  switch (champ(e)) {
    case 'adresse_index': return 'Choisissez une adresse de livraison, puis confirmez à nouveau.'
    case 'paiement_mode': return 'Choisissez un mode de paiement, puis confirmez à nouveau.'
    case 'client_id': return 'Votre session n’est plus valable. Déconnectez-vous, puis reconnectez-vous.'
    case 'lignes': return 'Un article du panier est incorrect (quantité ou taille). Vérifiez votre panier, puis confirmez à nouveau.'
    default: return 'Une information de votre panier est incorrecte. Vérifiez-le, puis confirmez à nouveau.'
  }
}

// F5 – Connexion refusée par l'API (400) : même phrase que la vérification de l'écran.
export const MESSAGE_EMAIL_INVALIDE = 'Saisissez une adresse e-mail valide, par exemple prenom.nom@exemple.tn.'
export const MESSAGE_COMPTE_INCONNU = 'Aucun compte n’est associé à cette adresse. Vérifiez l’orthographe, ou créez un compte ci-dessous.'

// F5 – Inscription : un message par champ, le même pour la vérification de
// l'écran et pour un refus de l'API (400, details.champ). 409 : e-mail déjà pris.
export const MESSAGES_INSCRIPTION = {
  prenom: 'Saisissez votre prénom.',
  nom: 'Saisissez votre nom.',
  email: MESSAGE_EMAIL_INVALIDE,
  telephone: 'Saisissez 8 chiffres, par exemple 20 123 456.',
  date_naissance: 'Vous devez avoir au moins 18 ans pour créer un compte.',
  libelle: 'Choisissez Domicile, Travail ou Parents.',
  rue: 'Saisissez le numéro et la rue, par exemple 12 rue de Marseille.',
  ville: 'Saisissez votre ville.',
  gouvernorat: 'Choisissez votre gouvernorat dans la liste.',
  code_postal: 'Le code postal compte 4 chiffres, par exemple 1000.',
}
export const MESSAGE_EMAIL_PRIS = 'Un compte existe déjà avec cette adresse.'
export const MESSAGE_INSCRIPTION = 'Une information du formulaire est incorrecte. Vérifiez-le, puis réessayez.'

// F5 – Historique d'un client qui n'existe plus (400 ou 404).
export const MESSAGE_HISTORIQUE = 'Vos commandes ne peuvent pas être affichées : votre compte est introuvable. Déconnectez-vous, puis reconnectez-vous.'

// F6 – Connexion à l'espace vendeur refusée (400, 404) et session vendeur expirée (401).
export const MESSAGE_BOUTIQUE_INCONNUE = 'Aucune boutique n’est associée à cette adresse. Utilisez l’e-mail de contact de votre boutique.'
export const MESSAGE_SESSION_VENDEUR = 'Votre session a expiré. Reconnectez-vous pour voir le tableau de bord.'

// F6 – Tableau de bord : année refusée (400).
export function messageTableau(e) {
  if (champ(e) === 'annee') return 'Cette année n’est pas disponible. Choisissez 2024, 2025 ou 2026.'
  return 'Ces chiffres ne peuvent pas être affichés. Choisissez une autre année.'
}
