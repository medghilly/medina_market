// Avis d'un produit : résumé (note moyenne, répartition par note) et liste
// paginée par 5, triée par date ou par utilité (GET /produits/:id/avis).
import { useState } from 'react'
import { getAvis } from '../api/api.js'
import { useRequete } from '../hooks/useRequete.js'
import { formatDateLongue } from '../utils/format.js'
import Etoiles, { formatNote } from './Etoiles.jsx'
import Pagination from './Pagination.jsx'
import { BandeauErreur, EtatVide, estErreurServeur } from './Etats.jsx'

const LIMITE = 5

function Coche({ taille = 12, epaisseur = 3 }) {
  return (
    <svg width={taille} height={taille} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={epaisseur} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M5 12.5l4.5 4.5L19 7.5" />
    </svg>
  )
}
export { Coche }

function CarteAvis({ avis: a, nomBoutique }) {
  return (
    <li className="avis-carte">
      <div className="avis-carte__entete">
        <Etoiles note={a.note} taille={16} />
        <h3>{a.titre}</h3>
        {a.achat_verifie && <span className="pastille pastille--succes"><Coche />Achat vérifié</span>}
      </div>
      <p className="avis-carte__texte">{a.commentaire}</p>
      <div className="avis-carte__pied">
        <p><strong>{a.client.prenom}</strong> · {formatDateLongue(a.date)}</p>
        <span className="avis-carte__utile">
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M7 10v11H4V10z" /><path d="M7 10l4-7a2 2 0 0 1 2.8 1.8L13 9h6a2 2 0 0 1 2 2.3l-1.3 7.5A2.5 2.5 0 0 1 17.2 21H7" />
          </svg>
          Utile ({a.votes_utiles})
        </span>
      </div>
      {a.reponse_vendeur && (
        <div className="reponse-vendeur">
          <p className="reponse-vendeur__titre">Réponse de {nomBoutique} · {formatDateLongue(a.reponse_vendeur.date)}</p>
          <p>{a.reponse_vendeur.texte}</p>
        </div>
      )}
    </li>
  )
}

export default function AvisProduit({ produitId, moyenne, nomBoutique }) {
  const [page, setPage] = useState(1)
  const [tri, setTri] = useState('recent')
  const avis = useRequete(() => getAvis(produitId, page, tri, LIMITE), [produitId, page, tri])
  const d = avis.donnees

  // Deux colonnes : titre et résumé à gauche, liste des avis à droite.
  return (
    <section id="avis" aria-labelledby="titre-avis" className="avis section-fiche">
      <div className="avis__cote">
        <h2 id="titre-avis" className="section-fiche__titre">Avis clients</h2>
        {d && d.total > 0 && (
          <div className="avis__resume">
            {moyenne !== null && (
              <div className="avis__moyenne-ligne">
                <p className="avis__moyenne">{formatNote(moyenne)}<span> / 5</span></p>
                <div>
                  <Etoiles note={moyenne} taille={18} />
                  <p className="avis__nombre">{d.total} avis</p>
                </div>
              </div>
            )}
            {moyenne === null && <p className="avis__nombre">{d.total} avis</p>}
            <ul aria-label="Répartition des notes" className="repartition">
              {[5, 4, 3, 2, 1].map((n) => (
                <li key={n}>
                  <span className="repartition__libelle">{n} étoile{n > 1 ? 's' : ''}</span>
                  <span className="repartition__barre"><span style={{ width: `${Math.round((d.repartition[n] / d.total) * 100)}%` }} /></span>
                  <span className="repartition__nombre">{d.repartition[n]}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>

      <div className="avis__principal">
        <BandeauErreur erreur={estErreurServeur(avis.erreur) ? avis.erreur : null} onReessayer={avis.recharger} />
        {avis.erreur && !estErreurServeur(avis.erreur) && (
          <p className="message-erreur">Les avis de ce produit ne peuvent pas être affichés pour le moment.</p>
        )}
        {!d && avis.chargement && <p className="texte-attente" aria-busy="true">Chargement des avis…</p>}

        {d && d.total === 0 && (
          <EtatVide icone="boite" titre="Aucun avis pour ce produit">
            <p>Les avis des clients ayant acheté ce produit apparaîtront ici.</p>
          </EtatVide>
        )}

        {d && d.total > 0 && (
          <div className="avis__liste" aria-busy={avis.chargement}>
            <div className="avis__barre">
              <p>Avis {(d.page - 1) * d.limite + 1}–{Math.min(d.page * d.limite, d.total)} sur {d.total}</p>
              <div className="avis__tri">
                <label htmlFor="tri-avis">Trier par</label>
                <select id="tri-avis" className="champ" value={tri} onChange={(e) => { setTri(e.target.value); setPage(1) }}>
                  <option value="recent">Récents</option>
                  <option value="utiles">Plus utiles</option>
                </select>
              </div>
            </div>
            <ol style={{ opacity: avis.chargement ? 0.55 : 1 }}>
              {d.resultats.map((a) => <CarteAvis key={a._id} avis={a} nomBoutique={nomBoutique} />)}
            </ol>
            <Pagination page={d.page} pages={d.pages} onChange={setPage} />
          </div>
        )}
      </div>
    </section>
  )
}
