// F1 – Catalogue : filtres (catégorie, prix min/max, tag, en stock), tri et
// pagination. L'état des filtres vit dans l'URL ; seuls les filtres remplis
// sont envoyés à l'API, qui construit le filtre MongoDB à partir d'eux.
import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { getFiltres, getProduits } from '../api/api.js'
import { construireUrl } from '../api/client.js'
import { useRequete } from '../hooks/useRequete.js'
import ProductCard from '../components/ProductCard.jsx'
import Pagination from '../components/Pagination.jsx'
import { BandeauErreur, EtatVide, GrilleSquelette, estErreurServeur } from '../components/Etats.jsx'
import { messageFiltres } from '../utils/erreurs.js'

const TRIS = [
  { valeur: 'recent', libelle: 'Nouveautés' },
  { valeur: 'prix_asc', libelle: 'Prix croissant' },
  { valeur: 'prix_desc', libelle: 'Prix décroissant' },
  { valeur: 'note', libelle: 'Mieux notés' },
]
const LIMITE = 20

// Message d'erreur d'un champ prix, ou null s'il est valide.
function erreurPrix(min, max) {
  const nMin = min === '' ? null : Number(min)
  const nMax = max === '' ? null : Number(max)
  if (nMin !== null && (!Number.isFinite(nMin) || nMin < 0)) return { champ: 'min', message: 'Le prix minimum doit être un nombre positif.' }
  if (nMax !== null && (!Number.isFinite(nMax) || nMax < 0)) return { champ: 'max', message: 'Le prix maximum doit être un nombre positif.' }
  if (nMin !== null && nMax !== null && nMax < nMin) return { champ: 'max', message: 'Le prix max doit être supérieur ou égal au prix min.' }
  return null
}

export default function Catalogue() {
  const [url, setUrl] = useSearchParams()
  const filtres = {
    categorie: url.get('categorie') ?? '',
    prix_min: url.get('prix_min') ?? '',
    prix_max: url.get('prix_max') ?? '',
    tag: url.get('tag') ?? '',
    en_stock: url.get('en_stock') === 'true',
    tri: url.get('tri') ?? 'recent',
    page: Number(url.get('page') ?? 1),
  }

  // Les prix sont saisis librement puis appliqués après une courte pause.
  const [prixMin, setPrixMin] = useState(filtres.prix_min)
  const [prixMax, setPrixMax] = useState(filtres.prix_max)
  useEffect(() => { setPrixMin(filtres.prix_min); setPrixMax(filtres.prix_max) }, [filtres.prix_min, filtres.prix_max])
  const erreurSaisie = erreurPrix(prixMin, prixMax)
  useEffect(() => {
    if (erreurSaisie || (prixMin === filtres.prix_min && prixMax === filtres.prix_max)) return undefined
    const minuterie = setTimeout(() => modifier({ prix_min: prixMin, prix_max: prixMax }), 400)
    return () => clearTimeout(minuterie)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [prixMin, prixMax])

  // Toute modification de filtre revient à la page 1.
  function modifier(changements, garderPage = false) {
    const suivant = new URLSearchParams(url)
    for (const [cle, valeur] of Object.entries(changements)) {
      if (valeur === '' || valeur === false || valeur === null) suivant.delete(cle)
      else suivant.set(cle, valeur)
    }
    if (!garderPage) suivant.delete('page')
    setUrl(suivant)
  }

  const params = {
    categorie: filtres.categorie,
    prix_min: filtres.prix_min,
    prix_max: filtres.prix_max,
    tag: filtres.tag,
    en_stock: filtres.en_stock ? 'true' : '',
    tri: filtres.tri,
    page: filtres.page,
    limite: LIMITE,
  }
  const cleParams = JSON.stringify(params)
  const produits = useRequete(() => getProduits(params), [cleParams])
  const options = useRequete(() => getFiltres(), [])

  const categories = options.donnees?.categories.map((c) => c.nom) ?? []
  const tags = options.donnees?.tags ?? []
  const liste = produits.donnees
  // 400 : sous le champ prix concerné, ou dans la zone des résultats pour un autre paramètre.
  const erreur400 = produits.erreur?.status === 400 ? produits.erreur : null
  const erreurPrixApi = ['prix_min', 'prix_max'].includes(erreur400?.details?.champ) ? erreur400 : null
  const erreurAutre = erreur400 && !erreurPrixApi ? erreur400 : null
  const erreurServeur = estErreurServeur(produits.erreur) ? produits.erreur : estErreurServeur(options.erreur) ? options.erreur : null

  return (
    <>
      <BandeauErreur erreur={erreurServeur} onReessayer={() => { produits.recharger(); options.recharger() }} />
      <div className="page">
        <div className="entete-page">
          <div>
            <h1 className="titre-page">Catalogue</h1>
            <p className="sous-titre-page">Artisans, épiceries fines et boutiques de tout le pays.</p>
          </div>
          <code className="requete-api">GET {construireUrl('/produits', params)}</code>
        </div>

        <div className="catalogue">
          <aside aria-label="Filtres" className="filtres">
            <div className="filtres__entete">
              <h2>Filtres</h2>
              <button type="button" className="bouton bouton--neutre bouton--petit" onClick={() => setUrl({})}>Réinitialiser</button>
            </div>

            <fieldset>
              <legend className="surtitre">Catégorie</legend>
              {['', ...categories].map((c) => (
                <label key={c || 'toutes'} className={`filtres__categorie${filtres.categorie === c ? ' filtres__categorie--active' : ''}`}>
                  <input type="radio" name="categorie" checked={filtres.categorie === c} onChange={() => modifier({ categorie: c })} />
                  <span>{c || 'Toutes'}</span>
                </label>
              ))}
            </fieldset>

            <fieldset>
              <legend className="surtitre">Prix</legend>
              <div className="filtres__prix">
                <div>
                  <label htmlFor="prix-min">Prix min (DT)</label>
                  <input
                    id="prix-min" className="champ" type="number" min="0" step="1" placeholder="0"
                    value={prixMin} onChange={(e) => setPrixMin(e.target.value)}
                    aria-invalid={erreurSaisie?.champ === 'min'} aria-describedby="prix-erreur"
                  />
                </div>
                <div>
                  <label htmlFor="prix-max">Prix max (DT)</label>
                  <input
                    id="prix-max" className="champ" type="number" min="0" step="1" placeholder="1000"
                    value={prixMax} onChange={(e) => setPrixMax(e.target.value)}
                    aria-invalid={erreurSaisie?.champ === 'max'} aria-describedby="prix-erreur"
                  />
                </div>
              </div>
              {(erreurSaisie || erreurPrixApi) && (
                <p id="prix-erreur" className="message-erreur">{erreurSaisie?.message ?? messageFiltres(erreurPrixApi)}</p>
              )}
            </fieldset>

            <div className="filtres__tag">
              <label htmlFor="tag" className="surtitre">Tag</label>
              <select id="tag" className="champ" value={filtres.tag} onChange={(e) => modifier({ tag: e.target.value })}>
                <option value="">Tous les tags</option>
                {tags.map((t) => <option key={t} value={t}>{t}</option>)}
              </select>
            </div>

            <label className="filtres__stock">
              <input type="checkbox" checked={filtres.en_stock} onChange={(e) => modifier({ en_stock: e.target.checked ? 'true' : '' })} />
              En stock uniquement
            </label>
          </aside>

          <section aria-label="Produits" className="resultats">
            <div className="resultats__barre">
              <p aria-live="polite" className="resultats__compte">
                {liste ? `${liste.total} produit${liste.total > 1 ? 's' : ''}` : ' '}
              </p>
              <div className="resultats__tri">
                <label htmlFor="tri">Trier par</label>
                <select id="tri" className="champ" value={filtres.tri} onChange={(e) => modifier({ tri: e.target.value })}>
                  {TRIS.map((t) => <option key={t.valeur} value={t.valeur}>{t.libelle}</option>)}
                </select>
              </div>
            </div>

            {produits.chargement && <GrilleSquelette />}
            {!produits.chargement && liste && liste.total > 0 && (
              <>
                <div className="grille-produits">
                  {liste.resultats.map((p) => <ProductCard key={p._id} produit={p} />)}
                </div>
                <Pagination page={liste.page} pages={liste.pages} onChange={(n) => modifier({ page: n }, true)} />
              </>
            )}
            {!produits.chargement && liste && liste.total === 0 && (
              <EtatVide
                titre="Aucun produit ne correspond à ces filtres"
                action={<button type="button" className="bouton bouton--primaire" onClick={() => setUrl({})}>Réinitialiser les filtres</button>}
              >
                <p>Élargissez la fourchette de prix ou retirez un filtre.</p>
              </EtatVide>
            )}
            {!produits.chargement && erreurAutre && (
              <EtatVide
                titre="Ces filtres ne sont pas valides"
                action={<button type="button" className="bouton bouton--primaire" onClick={() => setUrl({})}>Réinitialiser les filtres</button>}
              >
                <p>{messageFiltres(erreurAutre)}</p>
              </EtatVide>
            )}
          </section>
        </div>
      </div>
    </>
  )
}
