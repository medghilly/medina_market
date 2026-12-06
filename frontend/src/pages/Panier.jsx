// F4 – Panier et commande. Le corps envoyé à POST /commandes ne contient
// aucun prix : l'API relit les prix en base et décrémente le stock par une
// mise à jour conditionnelle (409 si le stock ne suffit plus).
import { useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { passerCommande } from '../api/api.js'
import { useSession } from '../etat/session.jsx'
import { formatPrix, prixRemise, LIBELLES_PAIEMENT, SEUIL_LIVRAISON_GRATUITE } from '../utils/format.js'
import Vignette from '../components/Vignette.jsx'
import { Coche } from '../components/AvisProduit.jsx'
import { BandeauErreur, estErreurServeur } from '../components/Etats.jsx'
import { messageCommande, messageLigne } from '../utils/erreurs.js'

const FRAIS_LIVRAISON = 8

const prixLigne = (l) => prixRemise(l) ?? l.prix

function Succes({ commande }) {
  return (
    <div role="status" className="commande-ok">
      <span aria-hidden="true" className="commande-ok__icone"><Coche taille={32} epaisseur={2.4} /></span>
      <h1>Merci, votre commande est confirmée</h1>
      <p className="commande-ok__libelle">Numéro de commande</p>
      <p className="commande-ok__numero">{commande.numero}</p>
      <p>Montant à régler : <strong>{formatPrix(commande.montant_total)}</strong> · Livraison à {commande.livraison.adresse.ville}</p>
      <div className="commande-ok__actions">
        <Link to={`/commandes/${commande.numero}`} className="bouton bouton--primaire bouton--grand">Suivre ma commande</Link>
        <Link to="/" className="bouton bouton--neutre bouton--grand">Continuer mes achats</Link>
      </div>
    </div>
  )
}

function LignePanier({ ligne: l, erreur, onQuantite, onRetirer }) {
  const prix = prixLigne(l)
  return (
    <li className={`ligne-panier${erreur ? ' ligne-panier--erreur' : ''}`}>
      <div className="ligne-panier__contenu">
        <div className="ligne-panier__vignette">
          <Vignette categorie={l.categorie} sku={l.sku} ratio="1 / 1" taille="s" />
        </div>
        <div className="ligne-panier__infos">
          <Link to={`/produits/${l.produit_id}`} className="ligne-panier__nom">{l.nom}</Link>
          <p>{l.taille ? `Taille ${l.taille} · ` : ''}{l.sku}</p>
          <p>{formatPrix(prix)} l’unité</p>
        </div>
        <div className="stepper stepper--petit">
          <button type="button" onClick={() => onQuantite(l.quantite - 1)} disabled={l.quantite <= 1} aria-label={`Diminuer la quantité de ${l.nom}`}>−</button>
          <label htmlFor={`qte-${l.cle}`} className="visuellement-cache">Quantité pour {l.nom}</label>
          <input
            id={`qte-${l.cle}`} type="number" min="1" max="100" value={l.quantite} aria-invalid={Boolean(erreur)}
            onChange={(e) => onQuantite(Math.min(100, Math.max(1, Number.parseInt(e.target.value, 10) || 1)))}
          />
          <button type="button" onClick={() => onQuantite(l.quantite + 1)} disabled={l.quantite >= 100} aria-label={`Augmenter la quantité de ${l.nom}`}>+</button>
        </div>
        <p className="ligne-panier__total">{formatPrix(prix * l.quantite)}</p>
        <button type="button" className="ligne-panier__retirer" onClick={onRetirer} aria-label={`Retirer ${l.nom} du panier`}>
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M4 7h16" /><path d="M9 7V4.5h6V7" /><path d="M6.5 7l1 13h9l1-13" /><path d="M10 11v5.5" /><path d="M14 11v5.5" />
          </svg>
        </button>
      </div>
      {erreur && (
        <p role="alert" className="ligne-panier__alerte">
          {messageLigne(erreur, l)}
          {/* Un produit retiré de la vente n'a plus de fiche utile. */}
          {erreur.code !== 'PRODUIT_INACTIF' && (
            <Link to={`/produits/${l.produit_id}`}>{l.taille ? 'Choisir une autre taille' : 'Voir le produit'}</Link>
          )}
        </p>
      )}
    </li>
  )
}

export default function Panier() {
  const { panier, client, nbArticles, modifierQuantite, retirer, vider } = useSession()
  const adresseParDefaut = Math.max(0, client?.adresses.findIndex((a) => a.par_defaut) ?? 0)
  const [adresse, setAdresse] = useState(adresseParDefaut)
  const [paiement, setPaiement] = useState('carte_bancaire')
  const [envoi, setEnvoi] = useState(false)
  const [erreur, setErreur] = useState(null)
  const [commande, setCommande] = useState(null)
  // Référence de la commande : la même tant que la demande ne change pas, pour
  // qu'un nouvel essai (« Réessayer » après une coupure) ne crée pas de doublon.
  const envoiPrecedent = useRef({ cle: null, reference: null })

  const sousTotal = panier.reduce((s, l) => s + prixLigne(l) * l.quantite, 0)
  const livraison = sousTotal >= SEUIL_LIVRAISON_GRATUITE ? 0 : FRAIS_LIVRAISON
  // Ligne visée par une erreur 409 (même produit, même taille).
  const erreurDeLigne = (l) => (erreur?.status === 409 && erreur.details?.produit_id === l.produit_id
    && (erreur.details.taille ?? null) === (l.taille ?? null) ? erreur : null)
  const erreurGenerale = erreur && erreur.status !== 409 && !estErreurServeur(erreur) ? erreur : null

  async function confirmer() {
    setEnvoi(true)
    setErreur(null)
    const demande = {
      client_id: client._id,
      lignes: panier.map((l) => (l.taille ? { produit_id: l.produit_id, quantite: l.quantite, taille: l.taille } : { produit_id: l.produit_id, quantite: l.quantite })),
      adresse_index: adresse,
      paiement_mode: paiement,
    }
    const cle = JSON.stringify(demande)
    if (envoiPrecedent.current.cle !== cle) envoiPrecedent.current = { cle, reference: crypto.randomUUID() }
    try {
      const creee = await passerCommande({ reference: envoiPrecedent.current.reference, ...demande })
      vider()
      setCommande(creee)
      window.scrollTo(0, 0)
    } catch (e) {
      setErreur(e)
    } finally {
      setEnvoi(false)
    }
  }

  // Modifier la ligne signalée efface l'erreur, comme dans la maquette.
  const quantite = (l) => (n) => { modifierQuantite(l.cle, n); setErreur(null) }
  const supprimer = (l) => () => { retirer(l.cle); setErreur(null) }

  if (commande) {
    return <div className="page"><Succes commande={commande} /></div>
  }

  return (
    <>
      <BandeauErreur erreur={estErreurServeur(erreur) ? erreur : null} onReessayer={confirmer} />
      <div className="page">
        <h1 className="titre-page titre-page--panier">
          Mon panier <span>({nbArticles} article{nbArticles > 1 ? 's' : ''})</span>
        </h1>

        {erreur?.status === 409 && (
          <div role="alert" className="alerte">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <circle cx="12" cy="12" r="9" /><path d="M12 7.5v5.5" /><path d="M12 16.5h0.01" />
            </svg>
            <p><strong>La commande n’a pas pu être passée.</strong> {messageCommande(erreur)}</p>
          </div>
        )}
        {erreurGenerale && (
          <div role="alert" className="alerte">
            <p><strong>La commande n’a pas pu être passée.</strong> {messageCommande(erreurGenerale)}</p>
          </div>
        )}

        {panier.length === 0 ? (
          <div className="panier-vide">
            <span aria-hidden="true" className="panier-vide__icone">
              <svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
                <path d="M3 4h2l2.4 11.2a1.5 1.5 0 0 0 1.5 1.2h8.6a1.5 1.5 0 0 0 1.5-1.1L21 8H6.2" /><circle cx="9.5" cy="20" r="1.3" /><circle cx="17.5" cy="20" r="1.3" />
              </svg>
            </span>
            <h2>Votre panier est vide</h2>
            <p>Découvrez les créations de nos artisans et boutiques.</p>
            <Link to="/" className="bouton bouton--primaire bouton--grand">Parcourir le catalogue</Link>
          </div>
        ) : (
          <div className="panier">
            <section aria-label="Articles du panier" className="panier__lignes">
              <ul>
                {panier.map((l) => (
                  <LignePanier key={l.cle} ligne={l} erreur={erreurDeLigne(l)} onQuantite={quantite(l)} onRetirer={supprimer(l)} />
                ))}
              </ul>
              <Link to="/" className="panier__continuer">‹ Continuer mes achats</Link>
            </section>

            <aside aria-label="Récapitulatif" className="panier__cote">
              <div className="bloc">
                <h2>Récapitulatif</h2>
                <dl className="recap">
                  <dt>Sous-total</dt><dd>{formatPrix(sousTotal)}</dd>
                  <dt>Livraison</dt><dd className={livraison ? '' : 'recap--gratuit'}>{livraison ? formatPrix(livraison) : 'Gratuite'}</dd>
                </dl>
                <div className="recap__livraison">
                  <p className="recap__aide">
                    {livraison
                      ? `Plus que ${formatPrix(SEUIL_LIVRAISON_GRATUITE - sousTotal)} pour profiter de la livraison gratuite.`
                      : `Livraison offerte dès ${formatPrix(SEUIL_LIVRAISON_GRATUITE)} d’achats.`}
                  </p>
                  <span aria-hidden="true" className="progression">
                    <span style={{ width: `${Math.min(100, (sousTotal / SEUIL_LIVRAISON_GRATUITE) * 100)}%` }} />
                  </span>
                </div>
                <div className="recap__total">
                  <span>Total</span>
                  <span>{formatPrix(sousTotal + livraison)}</span>
                </div>
              </div>

              {!client ? (
                <div className="bloc bloc--colonne">
                  <h2>Connectez-vous pour commander</h2>
                  <p className="texte-secondaire">Votre panier est conservé. Connectez-vous avec votre e-mail, ou créez un compte, pour choisir l’adresse de livraison et le mode de paiement.</p>
                  <Link to="/compte?retour=/panier" className="bouton bouton--primaire bouton--grand">Se connecter</Link>
                  <Link to="/inscription?retour=/panier" className="bouton bouton--contour bouton--grand">Créer un compte</Link>
                </div>
              ) : (
                <div className="bloc bloc--colonne bloc--commande">
                  <fieldset className="choix">
                    <legend>Adresse de livraison</legend>
                    {client.adresses.map((a, i) => (
                      <label key={`${a.libelle}-${a.rue}`} className="choix__option choix__option--adresse">
                        <input type="radio" name="adresse" checked={adresse === i} onChange={() => setAdresse(i)} />
                        <span><strong>{a.libelle}</strong><br /><span className="texte-secondaire">{a.rue}, {a.code_postal} {a.ville}</span></span>
                      </label>
                    ))}
                  </fieldset>
                  <fieldset className="choix choix--grille">
                    <legend>Mode de paiement</legend>
                    {Object.entries(LIBELLES_PAIEMENT).map(([valeur, libelle]) => (
                      <label key={valeur} className="choix__option">
                        <input type="radio" name="paiement" checked={paiement === valeur} onChange={() => setPaiement(valeur)} />
                        {libelle}
                      </label>
                    ))}
                  </fieldset>
                  <button type="button" className="bouton-commander" onClick={confirmer} disabled={envoi} aria-busy={envoi}>
                    {envoi && <span aria-hidden="true" className="roue roue--claire" />}
                    {envoi ? 'Envoi en cours…' : 'Confirmer la commande'}
                  </button>
                  <p className="bloc__note">Prototype : aucun paiement réel n’est effectué.</p>
                </div>
              )}
            </aside>
          </div>
        )}
      </div>
    </>
  )
}
