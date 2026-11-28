// F6 – Tableau de bord administrateur ou vendeur : chiffre d'affaires
// mensuel, meilleures ventes et notes, servis par des pipelines d'agrégation.
// Périmètre (vendeur) et année sont gardés dans l'URL.
import { Link, useSearchParams } from 'react-router-dom'
import { getCaMensuel, getNotes, getResume, getTopProduits, getVendeurs } from '../api/api.js'
import { useRequete } from '../hooks/useRequete.js'
import { formatNombre, formatPrix, MOIS_LONGS } from '../utils/format.js'
import GraphiqueCA from '../components/GraphiqueCA.jsx'
import { BandeauErreur, estErreurServeur } from '../components/Etats.jsx'
import { messageTableau } from '../utils/erreurs.js'

const ANNEES = ['2026', '2025', '2024']
const ANNEE_DEFAUT = '2025'

function CarteIndicateur({ libelle, valeur, detail }) {
  return (
    <div className="indicateur">
      <p className="indicateur__libelle">{libelle}</p>
      <p className="indicateur__valeur">{valeur}</p>
      <p className="indicateur__detail">{detail}</p>
    </div>
  )
}

function Indicateurs({ resume, annee }) {
  if (!resume) {
    return <div className="indicateurs">{[0, 1, 2, 3].map((i) => <div key={i} className="indicateur squelette-bloc" style={{ height: 112 }} />)}</div>
  }
  const r = resume
  return (
    <div className="indicateurs">
      <CarteIndicateur libelle="Chiffre d’affaires" valeur={formatPrix(r.chiffre_affaires)} detail="Commandes livrées" />
      <CarteIndicateur libelle="Commandes livrées" valeur={formatNombre(r.nb_commandes)} detail={`Sur l’année ${annee}`} />
      <CarteIndicateur libelle="Panier moyen" valeur={r.panier_moyen === null ? '—' : formatPrix(r.panier_moyen)} detail="Par commande livrée" />
      <CarteIndicateur
        libelle="Note moyenne"
        valeur={r.note_moyenne === null ? '—' : `${formatNombre(r.note_moyenne, 2)} / 5`}
        detail={`${formatNombre(r.nb_avis)} avis, toutes années`}
      />
    </div>
  )
}

export default function TableauDeBord() {
  const [url, setUrl] = useSearchParams()
  const annee = ANNEES.includes(url.get('annee')) ? url.get('annee') : ANNEE_DEFAUT
  const vendeur = url.get('vendeur') ?? ''
  const params = { annee, vendeur_id: vendeur }

  const vendeurs = useRequete(() => getVendeurs(), [])
  const resume = useRequete(() => getResume(params), [annee, vendeur])
  const mensuel = useRequete(() => getCaMensuel(params), [annee, vendeur])
  const top = useRequete(() => getTopProduits({ ...params, limite: 10 }), [annee, vendeur])
  const notes = useRequete(() => getNotes({ vendeur_id: vendeur }), [vendeur])

  const requetes = [vendeurs, resume, mensuel, top, notes]
  const erreurServeur = requetes.map((r) => r.erreur).find(estErreurServeur) ?? null
  const erreurAutre = requetes.map((r) => r.erreur).find((e) => e && !estErreurServeur(e)) ?? null
  const v = vendeurs.donnees?.find((x) => x._id === vendeur)

  function changer(cle, valeur) {
    const suivant = new URLSearchParams(url)
    if (valeur) suivant.set(cle, valeur)
    else suivant.delete(cle)
    setUrl(suivant, { replace: true })
  }

  // Dernier mois avec des ventes : signale une année incomplète (le jeu s'arrête en juin 2026).
  const mois = mensuel.donnees
  const dernierMois = mois ? mois.reduce((d, m) => (m.nb_commandes > 0 ? m.mois : d), 0) : 0

  return (
    <>
      <BandeauErreur erreur={erreurServeur} onReessayer={() => requetes.forEach((r) => r.recharger())} />
      <div className="page">
        <div className="entete-page entete-page--tableau">
          <div>
            <h1 className="titre-page">Tableau de bord</h1>
            <p className="sous-titre-page">{v ? `${v.nom_boutique} · ${v.ville}` : 'Toute la plateforme'} · année {annee} · commandes livrées</p>
          </div>
          <div className="selecteurs">
            <div>
              <label htmlFor="perimetre">Périmètre</label>
              <select id="perimetre" className="champ champ--selecteur" value={vendeur} onChange={(e) => changer('vendeur', e.target.value)}>
                <option value="">Toute la plateforme</option>
                {(vendeurs.donnees ?? []).map((x) => <option key={x._id} value={x._id}>{x.nom_boutique} ({x.ville})</option>)}
              </select>
            </div>
            <div>
              <label htmlFor="annee">Année</label>
              <select id="annee" className="champ champ--selecteur champ--annee" value={annee} onChange={(e) => changer('annee', e.target.value)}>
                {ANNEES.map((a) => <option key={a} value={a}>{a}</option>)}
              </select>
            </div>
          </div>
        </div>

        {erreurAutre && <div role="alert" className="alerte"><p>{messageTableau(erreurAutre)}</p></div>}

        <Indicateurs resume={resume.donnees} annee={annee} />

        <section aria-labelledby="titre-ca" className="bloc bloc--tableau">
          <div className="bloc__entete">
            <h2 id="titre-ca">Chiffre d’affaires mensuel</h2>
            <p className="texte-secondaire">En milliers de DT · {annee}</p>
          </div>
          {mois ? <GraphiqueCA mois={mois} annee={annee} decimales={vendeur ? 1 : 0} /> : <div className="squelette-bloc" style={{ height: 300 }} />}
          {mois && dernierMois > 0 && dernierMois < 12 && annee === ANNEES[0] && (
            <p className="bloc__note-graphique">Le jeu de données s’arrête en {MOIS_LONGS[dernierMois - 1]} {annee}.</p>
          )}
        </section>

        <div className="tableau-bas">
          <section aria-labelledby="titre-top" className="bloc bloc--top">
            <h2 id="titre-top">Top 10 des produits les plus vendus</h2>
            {top.donnees?.length === 0 && <p className="texte-secondaire bloc__vide">Aucune vente livrée sur cette période.</p>}
            {top.donnees?.length > 0 && (
              <div className="defilement">
                <table className="tableau-top">
                  <thead>
                    <tr>
                      <th scope="col">#</th>
                      <th scope="col">Produit</th>
                      <th scope="col" className="tableau-top__categorie">Catégorie</th>
                      <th scope="col" className="a-droite">Quantité</th>
                      <th scope="col" className="a-droite">Chiffre d’affaires</th>
                    </tr>
                  </thead>
                  <tbody>
                    {top.donnees.map((p, i) => (
                      <tr key={p.produit_id}>
                        <td className="tableau-top__rang">{i + 1}</td>
                        <th scope="row"><Link to={`/produits/${p.produit_id}`}>{p.nom}</Link></th>
                        <td className="texte-secondaire tableau-top__categorie">{p.categorie}</td>
                        <td className="a-droite nombre">{formatNombre(p.quantite)}</td>
                        <td className="a-droite nombre tableau-top__ca">{formatPrix(p.chiffre_affaires)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            {!top.donnees && <div className="squelette-bloc" style={{ height: 380, margin: '0 24px 16px' }} />}
          </section>

          <section aria-labelledby="titre-notes" className="bloc bloc--notes">
            <h2 id="titre-notes">Note moyenne par catégorie</h2>
            <p className="texte-secondaire bloc__sous-titre">Sur 5 · nombre d’avis entre parenthèses</p>
            {notes.donnees?.length === 0 && <p className="texte-secondaire">Aucun avis pour ce périmètre.</p>}
            <ul className="notes-categories">
              {(notes.donnees ?? []).map((n) => (
                <li key={n.categorie}>
                  <div className="notes-categories__ligne">
                    <span className="notes-categories__nom">{n.categorie}</span>
                    <span><strong>{formatNombre(n.note_moyenne, 2)}</strong> <span className="texte-secondaire">({formatNombre(n.nb_avis)} avis)</span></span>
                  </div>
                  <span className="notes-categories__barre"><span style={{ width: `${(n.note_moyenne / 5) * 100}%` }} /></span>
                </li>
              ))}
            </ul>
          </section>
        </div>
      </div>
    </>
  )
}
