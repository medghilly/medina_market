// F3 – Fiche produit : caractéristiques (différentes selon la catégorie),
// tailles pour la mode, ajout au panier et avis paginés.
import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { getProduit } from '../api/api.js'
import { useRequete } from '../hooks/useRequete.js'
import { useSession } from '../etat/session.jsx'
import { formatDateLongue, formatPrix, prixRemise, SEUIL_LIVRAISON_GRATUITE } from '../utils/format.js'
import Vignette from '../components/Vignette.jsx'
import Prix from '../components/Prix.jsx'
import Etoiles, { formatNote } from '../components/Etoiles.jsx'
import CharacteristicsTable from '../components/CharacteristicsTable.jsx'
import AvisProduit, { Coche } from '../components/AvisProduit.jsx'
import { BandeauErreur, Introuvable, estErreurServeur } from '../components/Etats.jsx'

const ORDRE_TAILLES = ['XS', 'S', 'M', 'L', 'XL', 'XXL']
const SEUIL_STOCK_BAS = 10

function messageStock(stock, taille, dejaDansPanier) {
  const suffixe = taille ? ` en taille ${taille}` : ''
  const panier = dejaDansPanier > 0 ? ` · ${dejaDansPanier} déjà dans votre panier` : ''
  if (stock <= 0) return { texte: taille ? `Taille ${taille} épuisée` : 'Rupture de stock', classe: 'stock--epuise' }
  if (stock <= SEUIL_STOCK_BAS) return { texte: `Plus que ${stock} pièce${stock > 1 ? 's' : ''}${suffixe}${panier}`, classe: 'stock--bas' }
  return { texte: `${stock} pièces en stock${suffixe}${panier}`, classe: 'stock--ok' }
}

function Fiche({ produit: p }) {
  const { panier, ajouter } = useSession()
  const variantes = [...(p.variantes ?? [])].sort((a, b) => ORDRE_TAILLES.indexOf(a.taille) - ORDRE_TAILLES.indexOf(b.taille))
  const premiereDispo = variantes.find((v) => v.stock > 0) ?? variantes[0]
  const [taille, setTaille] = useState(premiereDispo?.taille)
  const [quantite, setQuantite] = useState(1)
  const [ajout, setAjout] = useState(null)

  const variante = variantes.find((v) => v.taille === taille)
  const stock = variante ? variante.stock : p.stock
  const deja = panier.find((l) => l.produit_id === p._id && (l.taille ?? undefined) === taille)?.quantite ?? 0
  const disponible = Math.max(0, stock - deja)
  const qte = Math.max(1, Math.min(quantite, disponible || 1))
  const peutAjouter = p.actif && disponible > 0
  const stockInfo = messageStock(stock, variante?.taille, deja)

  const remise = prixRemise(p)
  const { moyenne, nb_avis: nbAvis } = p.evaluation ?? { moyenne: null, nb_avis: 0 }

  function choisirTaille(t) {
    setTaille(t)
    setQuantite(1)
    setAjout(null)
  }

  function ajouterAuPanier() {
    ajouter(p, qte, variante?.taille)
    setAjout({ taille: variante?.taille, quantite: qte })
    setQuantite(1)
  }

  return (
    <>
      <nav aria-label="Fil d’Ariane" className="fil-ariane fil-ariane--fiche">
        <Link to="/">Catalogue</Link> › <Link to={`/?categorie=${encodeURIComponent(p.categorie)}`}>{p.categorie}</Link> › <span aria-current="page">{p.sous_categorie}</span>
      </nav>

      <div className="fiche">
        <div className="fiche__media">
          <Vignette categorie={p.categorie} sku={p.sku} ratio="1 / 1" taille="l" />
          {remise !== null && <span className="fiche__badge">−{p.promotion.pourcentage} %</span>}
        </div>

        <div className="fiche__infos">
          <div>
            <p className="fiche__surtitre">{p.categorie} · {p.sous_categorie}</p>
            <h1 className="titre-page">{p.nom}</h1>
            {nbAvis > 0 && moyenne !== null ? (
              <a href="#avis" className="fiche__note">
                <Etoiles note={moyenne} taille={17} />
                <strong>{formatNote(moyenne)}</strong><span>{nbAvis} avis</span>
              </a>
            ) : (
              <p className="fiche__note fiche__note--vide">Pas encore d’avis</p>
            )}
          </div>

          <div className="boite-prix">
            <div className="boite-prix__ligne">
              <Prix montant={remise ?? p.prix} className="prix--grand" />
              {remise !== null && (
                <>
                  <s className="prix-barre prix-barre--grand">{formatPrix(p.prix)}</s>
                  <span className="badge badge--promo">−{p.promotion.pourcentage} %</span>
                </>
              )}
            </div>
            <p>
              {remise !== null && <>Promotion valable jusqu’au <strong>{formatDateLongue(p.promotion.date_fin)}</strong> · </>}
              TVA incluse
            </p>
          </div>

          {p.description && <p className="fiche__description">{p.description}</p>}

          {variantes.length > 0 ? (
            <fieldset className="tailles">
              <legend>Taille : <span>{variante?.taille}</span></legend>
              <div className="tailles__liste">
                {variantes.map((v) => {
                  const epuise = v.stock === 0
                  return (
                    <button
                      key={v.taille}
                      type="button"
                      className="taille"
                      onClick={() => choisirTaille(v.taille)}
                      disabled={epuise}
                      aria-pressed={v.taille === taille}
                      aria-label={`Taille ${v.taille}${epuise ? ', épuisée' : `, ${v.stock} en stock`}`}
                    >
                      <span className="taille__nom">{v.taille}</span>
                      <span className="taille__stock">{epuise ? 'épuisé' : `${v.stock} en stock`}</span>
                    </button>
                  )
                })}
              </div>
              <p aria-live="polite" className={`stock ${stockInfo.classe}`}><span aria-hidden="true" className="stock__point" />{stockInfo.texte}</p>
            </fieldset>
          ) : (
            <p aria-live="polite" className={`stock ${stockInfo.classe}`}><span aria-hidden="true" className="stock__point" />{stockInfo.texte}</p>
          )}

          {!p.actif && <p className="stock stock--epuise">Ce produit n’est plus proposé à la vente.</p>}

          <div className="achat">
            <div className="achat__quantite">
              <label htmlFor="quantite">Quantité</label>
              <div className="stepper">
                <button type="button" onClick={() => setQuantite(qte - 1)} disabled={!peutAjouter || qte <= 1} aria-label="Diminuer la quantité">−</button>
                <input
                  id="quantite" type="number" min="1" max={disponible} value={qte} disabled={!peutAjouter}
                  onChange={(e) => setQuantite(Number.parseInt(e.target.value, 10) || 1)}
                />
                <button type="button" onClick={() => setQuantite(qte + 1)} disabled={!peutAjouter || qte >= disponible} aria-label="Augmenter la quantité">+</button>
              </div>
            </div>
            <button type="button" className="bouton-ajout" onClick={ajouterAuPanier} disabled={!peutAjouter}>
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M3 4h2l2.4 11.2a1.5 1.5 0 0 0 1.5 1.2h8.6a1.5 1.5 0 0 0 1.5-1.1L21 8H6.2" /><circle cx="9.5" cy="20" r="1.3" /><circle cx="17.5" cy="20" r="1.3" />
              </svg>
              Ajouter au panier
            </button>
          </div>

          <div role="status">
            {ajout && (
              <p className="message-succes">
                Ajouté au panier : {p.nom}{ajout.taille ? `, taille ${ajout.taille}` : ''} × {ajout.quantite}. <Link to="/panier">Voir le panier</Link>
              </p>
            )}
          </div>

          <ul className="fiche__avantages">
            <li>
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3 7h11v9H3z" /><path d="M14 10h4l3 3v3h-7" /><circle cx="7" cy="17.5" r="1.6" /><circle cx="17" cy="17.5" r="1.6" /></svg>
              Livraison offerte dès {SEUIL_LIVRAISON_GRATUITE} DT d’achats
            </li>
            <li>
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="3" y="6" width="18" height="13" rx="2" /><path d="M3 10h18" /><path d="M7 15h3" /></svg>
              Carte, virement, e-Dinar ou paiement à la livraison
            </li>
            <li>
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 21s-7-4.4-7-10.5V5l7-2.5L19 5v5.5C19 16.6 12 21 12 21z" /><path d="M9 11.5l2 2 4-4" /></svg>
              Suivi de la commande dans votre espace client
            </li>
          </ul>

          <div className="carte-vendeur">
            <span aria-hidden="true" className="carte-vendeur__initiale">{p.vendeur.nom_boutique.charAt(0)}</span>
            <div>
              <p className="carte-vendeur__surtitre">Vendu par</p>
              <p className="carte-vendeur__nom">
                {p.vendeur.nom_boutique}
                {p.vendeur.certifie && <span className="pastille pastille--primaire"><Coche taille={13} epaisseur={2.6} />Certifié</span>}
              </p>
              {p.vendeur.ville && <p className="carte-vendeur__ville">{p.vendeur.ville}</p>}
            </div>
          </div>

          {p.tags.length > 0 && (
            <div>
              <p className="fiche__titre-tags">Tags</p>
              <ul className="puces">
                {p.tags.map((t) => <li key={t}><Link to={`/?tag=${encodeURIComponent(t)}`}>{t}</Link></li>)}
              </ul>
            </div>
          )}
        </div>
      </div>

      <CharacteristicsTable caracteristiques={p.caracteristiques} />

      <AvisProduit produitId={p._id} moyenne={nbAvis > 0 ? moyenne : null} nomBoutique={p.vendeur.nom_boutique} />
    </>
  )
}

function SqueletteFiche() {
  return (
    <div className="fiche" aria-busy="true" aria-label="Chargement du produit">
      <div className="fiche__media squelette-bloc" style={{ aspectRatio: '1 / 1' }} />
      <div className="fiche__infos">
        <span className="squelette-bloc" style={{ height: 14, width: '30%' }} />
        <span className="squelette-bloc" style={{ height: 44, width: '80%' }} />
        <span className="squelette-bloc" style={{ height: 96 }} />
        <span className="squelette-bloc" style={{ height: 60 }} />
        <span className="squelette-bloc" style={{ height: 52 }} />
      </div>
    </div>
  )
}

export default function Produit() {
  const { id } = useParams()
  const produit = useRequete(() => getProduit(id), [id])
  const introuvable = [400, 404].includes(produit.erreur?.status)
  useEffect(() => {
    if (produit.donnees) document.title = `${produit.donnees.nom} – Médina Market`
    return () => { document.title = 'Médina Market' }
  }, [produit.donnees])

  return (
    <>
      <BandeauErreur erreur={estErreurServeur(produit.erreur) ? produit.erreur : null} onReessayer={produit.recharger} />
      <div className="page page--fiche">
        {produit.chargement && <SqueletteFiche />}
        {!produit.chargement && introuvable && (
          <Introuvable titre="Produit introuvable">
            <p>Ce produit a peut-être été retiré par le vendeur ou le lien est incorrect.</p>
          </Introuvable>
        )}
        {!produit.chargement && produit.donnees && <Fiche key={produit.donnees._id} produit={produit.donnees} />}
      </div>
    </>
  )
}
