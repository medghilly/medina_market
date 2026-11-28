import { useEffect } from 'react'
import { useLocation } from 'react-router-dom'

// Revient en haut de la page à chaque changement d'écran (le lien #avis,
// qui ne change pas d'écran, n'est pas concerné).
export default function RemonterEnHaut() {
  const { pathname } = useLocation()
  useEffect(() => { window.scrollTo(0, 0) }, [pathname])
  return null
}
