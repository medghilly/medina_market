// Panier, client connecté ou vendeur connecté (espace vendeur, jamais les deux),
// partagés par tous les écrans et gardés dans le localStorage. Le vendeur garde
// le jeton signé que l'API exige pour le tableau de bord.
import { createContext, useContext, useEffect, useMemo, useState } from 'react'

const SessionContext = createContext(null)

function lire(cle, defaut) {
  try {
    return JSON.parse(localStorage.getItem(cle)) ?? defaut
  } catch {
    return defaut
  }
}

// Une ligne de panier est identifiée par le produit et la taille éventuelle.
const cleLigne = (produitId, taille) => `${produitId}|${taille ?? ''}`

export function SessionProvider({ children }) {
  const [panier, setPanier] = useState(() => lire('mm.panier', []))
  const [client, setClient] = useState(() => lire('mm.client', null))
  // { vendeur: { _id, nom_boutique, ville }, jeton } ou null. Si un ancien
  // navigateur a gardé les deux sessions, le client l'emporte et le jeton vendeur est oublié.
  const [espaceVendeur, setEspaceVendeur] = useState(() => (lire('mm.client', null) ? null : lire('mm.vendeur', null)))

  // Connexion ou déconnexion faite dans un autre onglet : cet onglet suit.
  useEffect(() => {
    function synchroniser(e) {
      if (e.key === null || e.key === 'mm.client') setClient(lire('mm.client', null))
      if (e.key === null || e.key === 'mm.vendeur') setEspaceVendeur(lire('mm.vendeur', null))
    }
    window.addEventListener('storage', synchroniser)
    return () => window.removeEventListener('storage', synchroniser)
  }, [])

  useEffect(() => { localStorage.setItem('mm.panier', JSON.stringify(panier)) }, [panier])
  useEffect(() => {
    if (client) localStorage.setItem('mm.client', JSON.stringify(client))
    else localStorage.removeItem('mm.client')
  }, [client])
  useEffect(() => {
    if (espaceVendeur) localStorage.setItem('mm.vendeur', JSON.stringify(espaceVendeur))
    else localStorage.removeItem('mm.vendeur')
  }, [espaceVendeur])

  const valeur = useMemo(() => ({
    panier,
    client,
    espaceVendeur,
    nbArticles: panier.reduce((n, l) => n + l.quantite, 0),

    // produit : fiche reçue de l'API ; le prix n'est gardé que pour l'affichage.
    ajouter(produit, quantite = 1, taille) {
      const cle = cleLigne(produit._id, taille)
      setPanier((lignes) => {
        const existante = lignes.find((l) => l.cle === cle)
        if (existante) return lignes.map((l) => (l.cle === cle ? { ...l, quantite: l.quantite + quantite } : l))
        return [...lignes, {
          cle, produit_id: produit._id, taille, quantite,
          nom: produit.nom, sku: produit.sku, categorie: produit.categorie,
          prix: produit.prix, promotion: produit.promotion,
        }]
      })
    },
    modifierQuantite(cle, quantite) {
      setPanier((lignes) => lignes.map((l) => (l.cle === cle ? { ...l, quantite } : l)))
    },
    retirer(cle) {
      setPanier((lignes) => lignes.filter((l) => l.cle !== cle))
    },
    vider() {
      setPanier([])
    },
    // Une seule identité à la fois dans le navigateur : se connecter comme
    // client ferme l'espace vendeur (et son jeton), et inversement.
    connecter(c) {
      setEspaceVendeur(null)
      setClient(c)
    },
    deconnecter() {
      setClient(null)
    },
    connecterVendeur(reponse) {
      setClient(null)
      setEspaceVendeur(reponse)
    },
    deconnecterVendeur() {
      setEspaceVendeur(null)
    },
  }), [panier, client, espaceVendeur])

  return <SessionContext.Provider value={valeur}>{children}</SessionContext.Provider>
}

export const useSession = () => useContext(SessionContext)
