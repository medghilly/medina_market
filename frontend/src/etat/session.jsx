// Panier et client connecté, partagés par tous les écrans et gardés dans le
// localStorage (pas d'authentification réelle : sujet hors périmètre).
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

  useEffect(() => { localStorage.setItem('mm.panier', JSON.stringify(panier)) }, [panier])
  useEffect(() => {
    if (client) localStorage.setItem('mm.client', JSON.stringify(client))
    else localStorage.removeItem('mm.client')
  }, [client])

  const valeur = useMemo(() => ({
    panier,
    client,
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
    connecter(c) {
      setClient(c)
    },
    deconnecter() {
      setClient(null)
    },
  }), [panier, client])

  return <SessionContext.Provider value={valeur}>{children}</SessionContext.Provider>
}

export const useSession = () => useContext(SessionContext)
