// F1 – Catalogue : filtres (catégorie, prix min/max, tag, en stock), tri et
// pagination. L'état des filtres vit dans l'URL ; seuls les filtres remplis
// sont envoyés à l'API, qui construit le filtre MongoDB à partir d'eux.
// La catégorie se choisit dans la ligne des rubriques de l'en-tête ; les autres
// filtres sont dans une barre au-dessus de la grille (menus déroulants sur
// ordinateur, panneau plein écran sur mobile).
import { useEffect, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { getFiltres, getProduits } from '../api/api.js'
import { useRequete } from '../hooks/useRequete.js'
import ProductCard from '../components/ProductCard.jsx'
import Pagination from '../components/Pagination.jsx'
import { BandeauErreur, EtatVide, GrilleSquelette, estErreurServeur } from '../components/Etats.jsx'
import { messageFiltres } from '../utils/erreurs.js'
import { formatNombre } from '../utils/format.js'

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

const libellePrix = (min, max) => (min && max ? `${min} – ${max} DT` : min ? `Dès ${min} DT` : max ? `Jusqu’à ${max} DT` : '')

const IconeFermer = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
    <path d="M6 6l12 12" /><path d="M18 6L6 18" />
  </svg>
)

// Menu déroulant de la barre des filtres. Sur mobile, le bouton est masqué
// et le contenu est toujours visible dans le panneau.
function Deroulant({ id, libelle, actif, ouvert, onBascule, children }) {
  return (
    <div className={`deroulant${ouvert ? ' deroulant--ouvert' : ''}`}>
      <button
        type="button" className={`deroulant__bouton${actif ? ' deroulant__bouton--actif' : ''}`}
        aria-expanded={ouvert} aria-controls={`deroulant-${id}`} onClick={onBascule}
      >
        {libelle}
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M6 9l6 6 6-6" />
        </svg>
      </button>
      <div id={`deroulant-${id}`} className="deroulant__contenu">{children}</div>
    </div>
  )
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

  // Menu déroulant ouvert (ordinateur) : 'prix', 'tag' ou null.
  const [menu, setMenu] = useState(null)
  const refBarre = useRef(null)
  useEffect(() => {
    if (!menu) return undefined
    const dehors = (e) => { if (!refBarre.current?.contains(e.target)) setMenu(null) }
    const echap = (e) => { if (e.key === 'Escape') setMenu(null) }
    document.addEventListener('mousedown', dehors)
    document.addEventListener('keydown', echap)
    return () => { document.removeEventListener('mousedown', dehors); document.removeEventListener('keydown', echap) }
  }, [menu])
  const basculer = (nom) => () => setMenu(menu === nom ? null : nom)

  // Panneau des filtres en plein écran (mobile).
  const [panneauOuvert, setPanneauOuvert] = useState(false)
  const refPanneau = useRef(null)
  useEffect(() => {
    if (!panneauOuvert) return undefined
    refPanneau.current?.focus()
    const echap = (e) => { if (e.key === 'Escape') setPanneauOuvert(false) }
    document.addEventListener('keydown', echap)
    document.body.classList.add('defilement-bloque')
    return () => { document.removeEventListener('keydown', echap); document.body.classList.remove('defilement-bloque') }
  }, [panneauOuvert])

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

  // Le tri est gardé quand on efface les filtres.
  const effacerFiltres = () => setUrl(filtres.tri !== 'recent' ? { tri: filtres.tri } : {})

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

  const tags = options.donnees?.tags ?? []
  const liste = produits.donnees
  // 400 : sous le champ prix concerné, ou dans la zone des résultats pour un autre paramètre.
  const erreur400 = produits.erreur?.status === 400 ? produits.erreur : null
  const erreurPrixApi = ['prix_min', 'prix_max'].includes(erreur400?.details?.champ) ? erreur400 : null
  const erreurAutre = erreur400 && !erreurPrixApi ? erreur400 : null
  const erreurServeur = estErreurServeur(produits.erreur) ? produits.erreur : estErreurServeur(options.erreur) ? options.erreur : null
  // Un prix refusé par l'API ouvre le menu « Prix » pour montrer le message.
  const prixRefuse = Boolean(erreurPrixApi)
  useEffect(() => { if (prixRefuse) setMenu('prix') }, [prixRefuse])

  // Filtres actifs, affichés en pastilles retirables au-dessus des résultats.
  const prixActif = libellePrix(filtres.prix_min, filtres.prix_max)
  const actifs = [
    filtres.categorie && { cle: 'categorie', libelle: filtres.categorie, retirer: { categorie: '' } },
    prixActif && { cle: 'prix', libelle: prixActif, retirer: { prix_min: '', prix_max: '' } },
    filtres.tag && { cle: 'tag', libelle: filtres.tag, retirer: { tag: '' } },
    filtres.en_stock && { cle: 'stock', libelle: 'En stock', retirer: { en_stock: '' } },
  ].filter(Boolean)
  // Le bouton « Filtres » (mobile) compte les filtres du panneau, sans la catégorie.
  const nbFiltresPanneau = actifs.filter((a) => a.cle !== 'categorie').length

  const compte = liste ? `${formatNombre(liste.total)} produit${liste.total > 1 ? 's' : ''}` : ''

  return (
    <>
      <BandeauErreur erreur={erreurServeur} onReessayer={() => { produits.recharger(); options.recharger() }} />
      <div className="page page--catalogue">
        <div className="entete-catalogue">
          <nav aria-label="Fil d’Ariane" className="fil-ariane">
            {filtres.categorie ? <><Link to="/">Catalogue</Link> <span aria-hidden="true">›</span> {filtres.categorie}</> : 'Catalogue'}
          </nav>
          <h1 className="titre-page">{filtres.categorie || 'Tout le catalogue'}</h1>
          <p className="sous-titre-page">Artisans, épiceries fines et boutiques de tout le pays.</p>
        </div>

        <div className="barre-catalogue" ref={refBarre}>
          <button
            type="button" className="bouton bouton--neutre barre-catalogue__filtres" onClick={() => setPanneauOuvert(true)}
            aria-expanded={panneauOuvert} aria-controls="panneau-filtres"
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
              <path d="M4 7h10" /><path d="M18 7h2" /><circle cx="16" cy="7" r="2" /><path d="M4 17h4" /><path d="M12 17h8" /><circle cx="10" cy="17" r="2" />
            </svg>
            Filtres{nbFiltresPanneau > 0 && <span className="barre-catalogue__nb">{nbFiltresPanneau}</span>}
          </button>

          <div
            id="panneau-filtres" role="group" aria-label="Filtres" ref={refPanneau} tabIndex={-1}
            className={`filtres${panneauOuvert ? ' filtres--ouvert' : ''}`}
          >
            <div className="filtres__entete">
              <h2>Filtres</h2>
              {nbFiltresPanneau > 0 && (
                <button type="button" className="lien-bouton" onClick={() => modifier({ prix_min: '', prix_max: '', tag: '', en_stock: '' })}>Tout effacer</button>
              )}
              <button type="button" className="filtres__fermer" onClick={() => setPanneauOuvert(false)} aria-label="Fermer les filtres">
                <IconeFermer />
              </button>
            </div>

            <div className="filtres__defilement">
              <Deroulant id="prix" libelle={prixActif || 'Prix'} actif={Boolean(prixActif)} ouvert={menu === 'prix'} onBascule={basculer('prix')}>
                <fieldset className="filtres__section">
                  <legend className="filtres__titre">Prix</legend>
                  <div className="filtres__prix">
                    <div className="champ-unite">
                      <label htmlFor="prix-min" className="visuellement-cache">Prix min (DT)</label>
                      <input
                        id="prix-min" className="champ" type="number" min="0" step="1" placeholder="Min" inputMode="decimal"
                        value={prixMin} onChange={(e) => setPrixMin(e.target.value)}
                        aria-invalid={erreurSaisie?.champ === 'min'} aria-describedby="prix-erreur"
                      />
                      <span aria-hidden="true">DT</span>
                    </div>
                    <span className="filtres__tiret" aria-hidden="true">–</span>
                    <div className="champ-unite">
                      <label htmlFor="prix-max" className="visuellement-cache">Prix max (DT)</label>
                      <input
                        id="prix-max" className="champ" type="number" min="0" step="1" placeholder="Max" inputMode="decimal"
                        value={prixMax} onChange={(e) => setPrixMax(e.target.value)}
                        aria-invalid={erreurSaisie?.champ === 'max'} aria-describedby="prix-erreur"
                      />
                      <span aria-hidden="true">DT</span>
                    </div>
                  </div>
                  {(erreurSaisie || erreurPrixApi) && (
                    <p id="prix-erreur" className="message-erreur">{erreurSaisie?.message ?? messageFiltres(erreurPrixApi)}</p>
                  )}
                </fieldset>
              </Deroulant>

              <Deroulant id="tag" libelle={filtres.tag || 'Tag'} actif={Boolean(filtres.tag)} ouvert={menu === 'tag'} onBascule={basculer('tag')}>
                <fieldset className="filtres__section">
                  <legend className="filtres__titre">Tag</legend>
                  <div className="filtres__tags">
                    {tags.map((t) => (
                      <button
                        key={t} type="button" className="puce-filtre" aria-pressed={filtres.tag === t}
                        onClick={() => { modifier({ tag: filtres.tag === t ? '' : t }); setMenu(null) }}
                      >
                        {t}
                      </button>
                    ))}
                  </div>
                </fieldset>
              </Deroulant>

              <div className="filtres__section filtres__section--stock">
                <label className="interrupteur">
                  <span>
                    <span className="interrupteur__libelle">En stock</span>
                    <span className="interrupteur__aide">Masquer les produits épuisés</span>
                  </span>
                  <input type="checkbox" role="switch" checked={filtres.en_stock} onChange={(e) => modifier({ en_stock: e.target.checked ? 'true' : '' })} />
                </label>
              </div>
            </div>

            <div className="filtres__pied">
              <button type="button" className="bouton bouton--primaire bouton--grand" onClick={() => setPanneauOuvert(false)}>
                {liste ? `Voir les ${compte}` : 'Voir les produits'}
              </button>
            </div>
          </div>

          <p aria-live="polite" className="barre-catalogue__compte">{compte || ' '}</p>
          <div className="barre-catalogue__tri">
            <label htmlFor="tri">Trier par</label>
            <select id="tri" className="champ" value={filtres.tri} onChange={(e) => modifier({ tri: e.target.value })}>
              {TRIS.map((t) => <option key={t.valeur} value={t.valeur}>{t.libelle}</option>)}
            </select>
          </div>
        </div>

        {actifs.length > 0 && (
          <ul aria-label="Filtres actifs" className="filtres-actifs">
            {actifs.map((a) => (
              <li key={a.cle}>
                <button type="button" onClick={() => modifier(a.retirer)} aria-label={`Retirer le filtre ${a.libelle}`}>
                  {a.libelle} <IconeFermer />
                </button>
              </li>
            ))}
            {actifs.length > 1 && (
              <li><button type="button" className="lien-bouton" onClick={effacerFiltres}>Tout effacer</button></li>
            )}
          </ul>
        )}

        <section aria-label="Produits" className="resultats">
          {produits.chargement && <GrilleSquelette nombre={10} />}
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
    </>
  )
}
