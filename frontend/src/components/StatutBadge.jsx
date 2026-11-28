import { LIBELLES_STATUT } from '../utils/format.js'

// Pastille colorée du statut d'une commande (couleurs : styles .statut--*).
export default function StatutBadge({ statut, grand = false }) {
  return (
    <span className={`statut statut--${statut}${grand ? ' statut--grand' : ''}`}>
      {LIBELLES_STATUT[statut] ?? statut}
    </span>
  )
}
