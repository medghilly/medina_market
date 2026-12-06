// Détail d'une commande (GET /clients/:id/commandes/:numero) : lignes recopiées au moment
// de l'achat, montants, livraison, paiement et frise construite à partir de
// historique_statuts.
import { forwardRef } from 'react'
import { formatDateLongue, formatJourHeure, formatPrix, LIBELLES_PAIEMENT, LIBELLES_STATUT } from '../utils/format.js'
import Vignette from './Vignette.jsx'
import StatutBadge from './StatutBadge.jsx'

const STATUTS_ROUGES = ['annulee', 'retournee']

function Frise({ historique }) {
  return (
    <ol className="frise">
      {historique.map((etape, i) => {
        const dernier = i === historique.length - 1
        const rouge = STATUTS_ROUGES.includes(etape.statut)
        const classes = ['frise__etape', dernier && 'frise__etape--derniere', rouge && 'frise__etape--rouge'].filter(Boolean).join(' ')
        return (
          <li key={`${etape.statut}-${etape.date}`} className={classes}>
            <div className="frise__repere" aria-hidden="true">
              <span className="frise__point" />
              <span className="frise__trait" />
            </div>
            <div className="frise__texte">
              <p className="frise__libelle">{LIBELLES_STATUT[etape.statut] ?? etape.statut}</p>
              <p className="frise__date"><time dateTime={etape.date}>{formatJourHeure(etape.date)}</time></p>
            </div>
          </li>
        )
      })}
    </ol>
  )
}

const DetailCommande = forwardRef(function DetailCommande({ commande: c, titre = 'h2' }, ref) {
  const Titre = titre
  const { adresse, transporteur } = c.livraison
  return (
    <section ref={ref} aria-labelledby="titre-detail" className="detail-commande">
      <div className="detail-commande__entete">
        <Titre id="titre-detail">Commande <span>{c.numero}</span></Titre>
        <StatutBadge statut={c.statut} grand />
        <span className="texte-secondaire">Passée le {formatDateLongue(c.date_commande)}</span>
      </div>

      <div className="detail-commande__corps">
        <div className="detail-commande__principal">
          <ul className="detail-commande__lignes">
            {c.lignes.map((l) => (
              <li key={`${l.produit_id}-${l.taille ?? ''}`}>
                <div className="detail-commande__vignette"><Vignette categorie={l.categorie} sku={l.sku} ratio="1 / 1" taille="s" /></div>
                <div className="detail-commande__produit">
                  <p className="detail-commande__nom">{l.nom}</p>
                  <p className="texte-secondaire">{l.sku}{l.taille ? ` · Taille ${l.taille}` : ''} · {l.quantite} × {formatPrix(l.prix_unitaire)}</p>
                </div>
                <p className="detail-commande__montant">{formatPrix(l.quantite * l.prix_unitaire)}</p>
              </li>
            ))}
          </ul>

          <dl className="detail-commande__totaux">
            <dt>Sous-total</dt><dd>{formatPrix(c.sous_total)}</dd>
            <dt>Frais de livraison</dt><dd>{c.frais_livraison ? formatPrix(c.frais_livraison) : 'Gratuits'}</dd>
            {c.remise > 0 && <><dt>Remise ({c.code_promo})</dt><dd className="detail-commande__remise">− {formatPrix(c.remise)}</dd></>}
            <dt className="detail-commande__total">Total</dt><dd className="detail-commande__total">{formatPrix(c.montant_total)}</dd>
          </dl>

          <div className="detail-commande__encadres">
            <div className="encadre">
              <p className="encadre__titre">Livraison</p>
              <p className="encadre__valeur">{adresse.ville}, gouvernorat de {adresse.gouvernorat}</p>
              <p className="texte-secondaire">Transporteur : {transporteur ?? 'pas encore attribué'}</p>
            </div>
            <div className="encadre">
              <p className="encadre__titre">Paiement</p>
              <p className="encadre__valeur">{LIBELLES_PAIEMENT[c.paiement.mode] ?? c.paiement.mode}</p>
              <p className="texte-secondaire">{c.paiement.date ? `Réglé le ${formatJourHeure(c.paiement.date)}` : 'Non réglé'}</p>
            </div>
          </div>
        </div>

        <div className="detail-commande__suivi">
          <h3>Suivi de la commande</h3>
          <Frise historique={c.historique_statuts} />
        </div>
      </div>
    </section>
  )
})

export default DetailCommande
