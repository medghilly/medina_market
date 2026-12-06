import { useEffect, useRef, useState } from 'react'
import { Link, NavLink, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { useSession } from '../etat/session.jsx'
import { CATEGORIES, SEUIL_LIVRAISON_GRATUITE } from '../utils/format.js'

export function Logo() {
  return (
    <svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" aria-hidden="true">
      <rect x="6" y="6" width="12" height="12" />
      <rect x="6" y="6" width="12" height="12" transform="rotate(45 12 12)" />
      <circle cx="12" cy="12" r="2.2" stroke="none" style={{ fill: 'var(--accent)' }} />
    </svg>
  )
}

const Icone = ({ children, taille = 22 }) => (
  <svg width={taille} height={taille} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {children}
  </svg>
)

export default function Header() {
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const [params] = useSearchParams()
  const { client, espaceVendeur, nbArticles } = useSession()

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
  // Rubrique active : la catégorie filtrée dans le catalogue, « Tout » sinon.
  const categorieCourante = pathname === '/' ? params.get('categorie') ?? '' : null

  // Sur mobile, la ligne des rubriques défile : on y amène la rubrique active.
  const refRubriques = useRef(null)
  useEffect(() => {
    function centrer() {
      const ul = refRubriques.current
      const active = ul?.querySelector('[aria-current="page"]')
      if (ul && active && ul.scrollWidth > ul.clientWidth) {
        const a = active.getBoundingClientRect()
        ul.scrollLeft += a.left - ul.getBoundingClientRect().left - (ul.clientWidth - a.width) / 2
      }
    }
    centrer()
    // Les largeurs changent une fois les polices chargées.
    document.fonts?.ready.then(centrer)
  }, [categorieCourante])

  return (
    <header className="entete">
      <div className="entete__contenu">
        <Link to="/" className="logo" aria-label="Médina Market, accueil">
          <Logo />
          <span>Médina <span>Market</span></span>
        </Link>

        <form role="search" className="entete__recherche" onSubmit={rechercher}>
          <label htmlFor="recherche-globale" className="visuellement-cache">Rechercher un produit</label>
          <span className="entete__loupe" aria-hidden="true">
            <Icone taille={20}><circle cx="11" cy="11" r="7" /><path d="M20 20l-3.5-3.5" /></Icone>
          </span>
          <input
            id="recherche-globale"
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Rechercher un produit, une boutique…"
          />
          <button type="submit" className="entete__rechercher">Rechercher</button>
        </form>

        <nav aria-label="Navigation principale" className="entete__nav">
          {/* Réservé au vendeur connecté (espace vendeur, lien dans le pied de page). */}
          {espaceVendeur && (
            <NavLink to="/tableau-de-bord" className="entete__lien">
              <Icone><path d="M4 20V10" /><path d="M10 20V4" /><path d="M16 20v-7" /><path d="M21 20H3" /></Icone>
              <span>Tableau de bord</span>
            </NavLink>
          )}
          {client ? (
            <NavLink to="/compte" className="entete__client" title="Mes commandes">
              <span aria-hidden="true" className="entete__initiale">{client.prenom.charAt(0)}</span>
              <span>{client.prenom}</span>
            </NavLink>
          ) : (
            <NavLink to="/compte" className="entete__lien">
              <Icone><circle cx="12" cy="8" r="4" /><path d="M4 21a8 8 0 0 1 16 0" /></Icone>
              <span>Se connecter</span>
            </NavLink>
          )}
          <Link to="/panier" aria-label={libellePanier} className="entete__panier">
            <Icone taille={24}>
              <path d="M3 4h2l2.4 11.2a1.5 1.5 0 0 0 1.5 1.2h8.6a1.5 1.5 0 0 0 1.5-1.1L21 8H6.2" />
              <circle cx="9.5" cy="20" r="1.3" />
              <circle cx="17.5" cy="20" r="1.3" />
            </Icone>
            {nbArticles > 0 && <span aria-hidden="true" className="entete__pastille">{nbArticles}</span>}
          </Link>
        </nav>
      </div>

      <div className="entete__rubriques">
        <nav aria-label="Catégories" className="entete__rubriques-contenu">
          <ul ref={refRubriques}>
            <li><Link to="/" aria-current={categorieCourante === '' ? 'page' : undefined}>Tout le catalogue</Link></li>
            {CATEGORIES.map((c) => (
              <li key={c}>
                <Link to={`/?categorie=${encodeURIComponent(c)}`} aria-current={categorieCourante === c ? 'page' : undefined}>{c}</Link>
              </li>
            ))}
          </ul>
          <p className="entete__livraison">
            <Icone taille={18}><path d="M3 7h11v9H3z" /><path d="M14 10h4l3 3v3h-7" /><circle cx="7" cy="17.5" r="1.6" /><circle cx="17" cy="17.5" r="1.6" /></Icone>
            Livraison offerte dès {SEUIL_LIVRAISON_GRATUITE} DT
          </p>
        </nav>
      </div>
    </header>
  )
}
