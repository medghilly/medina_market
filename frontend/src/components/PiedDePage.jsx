import { Link } from 'react-router-dom'
import { Logo } from './Header.jsx'
import { CATEGORIES, SEUIL_LIVRAISON_GRATUITE } from '../utils/format.js'

export default function PiedDePage() {
  return (
    <footer className="pied">
      <div className="pied__contenu">
        <div className="pied__marque">
          <Link to="/" className="logo">
            <Logo />
            <span>Médina <span>Market</span></span>
          </Link>
          <p>La place de marché des artisans, épiceries fines et boutiques tunisiennes.</p>
        </div>
        <nav aria-label="Catégories" className="pied__colonne">
          <h2>Catégories</h2>
          <ul>
            {CATEGORIES.map((c) => <li key={c}><Link to={`/?categorie=${encodeURIComponent(c)}`}>{c}</Link></li>)}
          </ul>
        </nav>
        <nav aria-label="Mon espace" className="pied__colonne">
          <h2>Mon espace</h2>
          <ul>
            <li><Link to="/compte">Mes commandes</Link></li>
            <li><Link to="/panier">Mon panier</Link></li>
            <li><Link to="/tableau-de-bord">Tableau de bord</Link></li>
          </ul>
        </nav>
        <div className="pied__colonne">
          <h2>Livraison</h2>
          <ul>
            <li>Offerte dès {SEUIL_LIVRAISON_GRATUITE} DT d’achats</li>
            <li>Partout en Tunisie</li>
            <li>Suivi de chaque commande</li>
          </ul>
        </div>
      </div>
      <p className="pied__bas">© {new Date().getFullYear()} Médina Market</p>
    </footer>
  )
}
