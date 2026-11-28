import { formatPrix } from '../utils/format.js'

// Prix en dinars avec les millimes en retrait : « 60,200 DT » s'affiche
// « 60 » en grand puis « ,200 DT » plus petit. Le texte lu reste le prix complet.
export default function Prix({ montant, className = '' }) {
  const texte = formatPrix(montant)
  const virgule = texte.indexOf(',')
  return (
    <span className={`prix ${className}`.trim()}>
      <span className="prix__entier">{texte.slice(0, virgule)}</span>
      <span className="prix__millimes">{texte.slice(virgule)}</span>
    </span>
  )
}
