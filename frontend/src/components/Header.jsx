import { useEffect, useState } from 'react'
import { Link, NavLink, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { useSession } from '../etat/session.jsx'

export function Logo() {
  return (
    <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" aria-hidden="true">
      <rect x="6" y="6" width="12" height="12" />
      <rect x="6" y="6" width="12" height="12" transform="rotate(45 12 12)" />
      <circle cx="12" cy="12" r="2.2" stroke="none" style={{ fill: 'var(--accent)' }} />
    </svg>
  )
}

export default function Header() {
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const [params] = useSearchParams()
  const { client, nbArticles } = useSession()

  // Sur la page de recherche, le champ reprend la recherche en cours.
  const qCourant = pathname === '/recherche' ? params.get('q') ?? '' : ''
  const [q, setQ] = useState(qCourant)
  useEffect(() => { setQ(qCourant) }, [qCourant])

  function rechercher(e) {
    e.preventDefault()
    const texte = q.trim()
    if (texte) navigate(`/recherche?q=${encodeURIComponent(texte)}`)
  }

  const libellePanier = `Panier, ${nbArticles} article${nbArticles > 1 ? 's' : ''}`

  return (
    <header className="entete">
      <div className="entete__contenu">
        <Link to="/" className="logo">
          <Logo />
          <span>Médina <span>Market</span></span>
        </Link>

        <form role="search" className="entete__recherche" onSubmit={rechercher}>
          <label htmlFor="recherche-globale" className="visuellement-cache">Rechercher un produit</label>
          <input
            id="recherche-globale"
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Rechercher un produit, une boutique…"
          />
          <button type="submit" className="bouton bouton--primaire">Rechercher</button>
        </form>

        <nav aria-label="Navigation principale" className="entete__nav">
          <NavLink to="/" end>Catalogue</NavLink>
          <NavLink to="/compte">Mes commandes</NavLink>
          <NavLink to="/tableau-de-bord">Tableau de bord</NavLink>
        </nav>

        <div className="entete__actions">
          <Link to="/panier" aria-label={libellePanier} className="entete__panier">
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M3 4h2l2.4 11.2a1.5 1.5 0 0 0 1.5 1.2h8.6a1.5 1.5 0 0 0 1.5-1.1L21 8H6.2" />
              <circle cx="9.5" cy="20" r="1.3" />
              <circle cx="17.5" cy="20" r="1.3" />
            </svg>
            {nbArticles > 0 && <span aria-hidden="true" className="entete__pastille">{nbArticles}</span>}
          </Link>
          {client ? (
            <Link to="/compte" className="entete__client">
              <span aria-hidden="true" className="entete__initiale">{client.prenom.charAt(0)}</span>
              <span>{client.prenom}</span>
            </Link>
          ) : (
            <Link to="/compte" className="bouton bouton--contour">Se connecter</Link>
          )}
        </div>
      </div>
    </header>
  )
}
