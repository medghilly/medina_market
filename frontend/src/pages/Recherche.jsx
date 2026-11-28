// F2 – Recherche plein texte : résultats classés par pertinence (index texte).
import { Link, useSearchParams } from 'react-router-dom'
import { rechercher } from '../api/api.js'
import { construireUrl } from '../api/client.js'
import { useRequete } from '../hooks/useRequete.js'
import ProductCard from '../components/ProductCard.jsx'
import Pagination from '../components/Pagination.jsx'
import { BandeauErreur, EtatVide, GrilleSquelette, estErreurServeur } from '../components/Etats.jsx'
import { messageRecherche } from '../utils/erreurs.js'

const CATEGORIES = ['Alimentation', 'Artisanat', 'Maison', 'Mode', 'Électronique', 'Beauté']
const LIMITE = 20

export default function Recherche() {
  const [url, setUrl] = useSearchParams()
  const q = url.get('q') ?? ''
  const page = Number(url.get('page') ?? 1)
  const resultats = useRequete(() => rechercher(q, page, LIMITE), [q, page])
  const liste = resultats.donnees
  const erreur400 = resultats.erreur?.status === 400 ? messageRecherche(q) : null

  const suggestions = (
    <ul aria-label="Suggestions de catégories" className="suggestions">
      {CATEGORIES.map((c) => (
        <li key={c}><Link to={`/?categorie=${encodeURIComponent(c)}`}>{c}</Link></li>
      ))}
    </ul>
  )

  return (
    <>
      <BandeauErreur erreur={estErreurServeur(resultats.erreur) ? resultats.erreur : null} onReessayer={resultats.recharger} />
      <div className="page">
        <nav aria-label="Fil d’Ariane" className="fil-ariane"><Link to="/">Catalogue</Link> › Recherche</nav>
        <h1 className="titre-page titre-page--moyen">Résultats pour « {q} »</h1>

        {liste && liste.total > 0 && (
          <div className="resultats__barre" style={{ margin: '10px 0 24px' }}>
            <p aria-live="polite" style={{ margin: 0, color: 'var(--texte-secondaire)', fontSize: 16 }}>
              <strong style={{ color: 'var(--texte)' }}>{liste.total} produit{liste.total > 1 ? 's' : ''}</strong>, classés par pertinence
            </p>
            <code className="requete-api">GET {construireUrl('/recherche', { q, page, limite: LIMITE })}</code>
          </div>
        )}

        {resultats.chargement && <div style={{ marginTop: 24 }}><GrilleSquelette nombre={4} large /></div>}

        {!resultats.chargement && liste && liste.total > 0 && (
          <>
            <div className="grille-produits grille-produits--large">
              {liste.resultats.map((p) => <ProductCard key={p._id} produit={p} />)}
            </div>
            <Pagination page={liste.page} pages={liste.pages} onChange={(n) => setUrl({ q, page: n })} />
          </>
        )}

        {!resultats.chargement && ((liste && liste.total === 0) || erreur400) && (
          <div style={{ marginTop: 24 }}>
            <EtatVide icone="recherche" plein titre={erreur400 ? erreur400.titre : 'Aucun produit ne correspond à votre recherche'}>
              <p>
                {erreur400
                  ? erreur400.texte
                  : 'Vérifiez l’orthographe, essayez un mot plus général (« tapis » plutôt que « tapis berbère bleu ») ou parcourez une catégorie :'}
              </p>
              {suggestions}
            </EtatVide>
          </div>
        )}
      </div>
    </>
  )
}
