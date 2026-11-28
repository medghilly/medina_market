import { Link } from 'react-router-dom'
import Vignette from './Vignette.jsx'
import Etoiles, { formatNote } from './Etoiles.jsx'
import { formatPrix, prixRemise } from '../utils/format.js'

export default function ProductCard({ produit: p }) {
  const remise = prixRemise(p)
  const prixAffiche = remise ?? p.prix
  const rupture = p.stock === 0
  const { moyenne, nb_avis: nbAvis } = p.evaluation ?? { moyenne: null, nb_avis: 0 }

  return (
    <Link
      to={`/produits/${p._id}`}
      className="carte-produit"
      aria-label={`${p.nom}, ${formatPrix(prixAffiche)}${rupture ? ', rupture de stock' : ''}`}
    >
      <div className="carte-produit__media">
        <Vignette categorie={p.categorie} sku={p.sku} />
        {remise !== null && <span className="badge badge--promo">−{p.promotion.pourcentage} %</span>}
        {rupture && <span className="badge badge--rupture">Rupture de stock</span>}
      </div>
      <div className="carte-produit__corps">
        <span className="carte-produit__sous-categorie">{p.sous_categorie}</span>
        <span className="carte-produit__nom">{p.nom}</span>
        {nbAvis > 0 && moyenne !== null ? (
          <span className="carte-produit__note">
            <Etoiles note={moyenne} />
            <span><strong>{formatNote(moyenne)}</strong> · {nbAvis} avis</span>
          </span>
        ) : (
          <span className="carte-produit__note">Pas encore d’avis</span>
        )}
        <div className="carte-produit__prix">
          {remise !== null ? (
            <>
              <span className="prix prix--promo">{formatPrix(remise)}</span>
              <s className="prix-barre">{formatPrix(p.prix)}</s>
            </>
          ) : (
            <span className="prix">{formatPrix(p.prix)}</span>
          )}
        </div>
      </div>
    </Link>
  )
}
