import { useCallback, useEffect, useState } from 'react'

// Lance une requête quand une dépendance change et expose son état :
// { chargement, donnees, erreur, recharger }. Si `charger` renvoie null
// (paramètres invalides côté interface), aucune requête n'est envoyée.
export function useRequete(charger, dependances) {
  const [etat, setEtat] = useState({ chargement: true, donnees: null, erreur: null })
  const [essai, setEssai] = useState(0)

  useEffect(() => {
    let actif = true
    const promesse = charger()
    if (!promesse) {
      setEtat((e) => ({ ...e, chargement: false }))
      return undefined
    }
    setEtat((e) => ({ ...e, chargement: true, erreur: null }))
    promesse
      .then((donnees) => { if (actif) setEtat({ chargement: false, donnees, erreur: null }) })
      .catch((erreur) => { if (actif) setEtat({ chargement: false, donnees: null, erreur }) })
    return () => { actif = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...dependances, essai])

  const recharger = useCallback(() => setEssai((n) => n + 1), [])
  return { ...etat, recharger }
}
