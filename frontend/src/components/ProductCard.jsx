import { Link } from 'react-router-dom'
import Vignette from './Vignette.jsx'
import Prix from './Prix.jsx'
import { formatNote } from './Etoiles.jsx'
import { formatPrix, prixRemise } from '../utils/format.js'

const ETOILE = 'M12 2.8l2.8 5.8 6.3.9-4.6 4.4 1.1 6.3L12 17.2l-5.6 3 1.1-6.3L2.9 9.5l6.3-.9z'

export default function ProductCard({ produit: p }) {
  const remise = prixRemise(p)
  const prixAffiche = remise ?? p.prix
  const rupture = p.stock === 0
  const { moyenne, nb_avis: nbAvis } = p.evaluation ?? { moyenne: null, nb_avis: 0 }

  return (
    <Link
      to={`/produits/${p._id}`}
      className={`carte-produit${rupture ? ' carte-produit--rupture' : ''}`}
      aria-label={`${p.nom}, ${formatPrix(prixAffiche)}${rupture ? ', rupture de stock' : ''}`}
    >
      <div className="carte-produit__media">
        <Vignette categorie={p.categorie} sku={p.sku} />
        <div className="carte-produit__badges">
          {remise !== null && <span className="badge badge--promo">−{p.promotion.pourcentage} %</span>}
          {rupture && <span className="badge badge--rupture">Épuisé</span>}
        </div>
      </div>
      <div className="carte-produit__corps">
        <span className="carte-produit__sous-categorie">{p.categorie} · {p.sous_categorie}</span>
        <span className="carte-produit__nom">{p.nom}</span>
        {nbAvis > 0 && moyenne !== null ? (
          <span className="carte-produit__note">
            <svg width="15" height="15" viewBox="0 0 24 24" aria-hidden="true"><path d={ETOILE} style={{ fill: 'var(--etoile)' }} /></svg>
            <strong>{formatNote(moyenne)}</strong>
            <span>({nbAvis} avis)</span>
          </span>
        ) : (
          <span className="carte-produit__note">Pas encore d’avis</span>
        )}
        <div className="carte-produit__prix">
          <Prix montant={prixAffiche} />
          {remise !== null && <s className="prix-barre">{formatPrix(p.prix)}</s>}
        </div>
      </div>
    </Link>
  )
}
