// F6 – Tableau de bord du vendeur : chiffre d'affaires mensuel, meilleures
// ventes et notes de SA boutique, servis par des pipelines d'agrégation.
// La base n'a pas d'administrateur : seul un vendeur connecté (e-mail de sa
// boutique) y accède, et l'API refuse ces routes sans son jeton (401).
// L'année est gardée dans l'URL.
import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { connexionVendeur, getCaMensuel, getNotes, getResume, getTopProduits } from '../api/api.js'
import { useSession } from '../etat/session.jsx'
import { useRequete } from '../hooks/useRequete.js'
import { formatNombre, formatPrix, MOIS_LONGS } from '../utils/format.js'
import GraphiqueCA from '../components/GraphiqueCA.jsx'
import { BandeauErreur, estErreurServeur } from '../components/Etats.jsx'
import { MESSAGE_BOUTIQUE_INCONNUE, MESSAGE_EMAIL_INVALIDE, MESSAGE_SESSION_VENDEUR, messageTableau } from '../utils/erreurs.js'

const ANNEES = ['2026', '2025', '2024']
const ANNEE_DEFAUT = '2025'
const EMAIL_VALIDE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
// Boutique au plus gros chiffre d'affaires du jeu de données (V055, comme A4).
const AIDE = 'Exemple pour la démo : contact@atelier-chaabane-55.tn'

function ConnexionVendeur({ messageInitial }) {
  const { connecterVendeur } = useSession()
  const [email, setEmail] = useState('')
  const [message, setMessage] = useState(messageInitial)
  const [erreurServeur, setErreurServeur] = useState(null)
  const [envoi, setEnvoi] = useState(false)

  async function valider(e) {
    e.preventDefault()
    const saisie = email.trim()
    if (!EMAIL_VALIDE.test(saisie)) {
      setMessage(MESSAGE_EMAIL_INVALIDE)
      return
    }
    setEnvoi(true)
    setErreurServeur(null)
    try {
      connecterVendeur(await connexionVendeur(saisie))
    } catch (err) {
      if (err.status === 404) setMessage(MESSAGE_BOUTIQUE_INCONNUE)
      else if (err.status === 400) setMessage(MESSAGE_EMAIL_INVALIDE)
      else setErreurServeur(err)
    } finally {
      setEnvoi(false)
    }
  }

  return (
    <>
      <BandeauErreur erreur={estErreurServeur(erreurServeur) ? erreurServeur : null} onReessayer={() => setErreurServeur(null)} />
      <div className="page">
        <div className="carte-connexion">
          <h1>Espace vendeur</h1>
          <p className="texte-secondaire">Saisissez l’e-mail de contact de votre boutique pour voir son tableau de bord. Aucun mot de passe n’est demandé dans ce prototype.</p>
          <form onSubmit={valider} noValidate>
            <label htmlFor="email-vendeur">E-mail de la boutique</label>
            <input
              id="email-vendeur" type="email" autoComplete="email" className="champ champ--grand" placeholder="contact@boutique.tn"
              value={email} onChange={(e) => { setEmail(e.target.value); setMessage(null) }}
              aria-invalid={Boolean(message) && message !== MESSAGE_SESSION_VENDEUR} aria-describedby="email-vendeur-aide"
            />
            <p id="email-vendeur-aide" className={message ? 'aide aide--erreur' : 'aide'}>{message ?? AIDE}</p>
            <button type="submit" className="bouton bouton--primaire bouton--grand" disabled={envoi}>
              {envoi ? 'Connexion…' : 'Accéder au tableau de bord'}
            </button>
          </form>
        </div>
      </div>
    </>
  )
}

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

function Tableau({ espace, onDeconnexion, onSessionExpiree }) {
  const { vendeur, jeton } = espace
  const [url, setUrl] = useSearchParams()
  const annee = ANNEES.includes(url.get('annee')) ? url.get('annee') : ANNEE_DEFAUT

  const resume = useRequete(() => getResume({ annee }, jeton), [annee, jeton])
  const mensuel = useRequete(() => getCaMensuel({ annee }, jeton), [annee, jeton])
  const top = useRequete(() => getTopProduits({ annee, limite: 10 }, jeton), [annee, jeton])
  const notes = useRequete(() => getNotes(jeton), [jeton])

  const requetes = [resume, mensuel, top, notes]
  const erreurs = requetes.map((r) => r.erreur)
  // 401 : jeton expiré ou refusé (par exemple après un redémarrage de l'API).
  const sessionExpiree = erreurs.some((e) => e?.status === 401)
  useEffect(() => { if (sessionExpiree) onSessionExpiree() }, [sessionExpiree, onSessionExpiree])
  const erreurServeur = erreurs.find(estErreurServeur) ?? null
  const erreurAutre = erreurs.find((e) => e && !estErreurServeur(e) && e.status !== 401) ?? null

  function changerAnnee(valeur) {
    const suivant = new URLSearchParams(url)
    suivant.set('annee', valeur)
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
            <p className="sous-titre-page">{vendeur.nom_boutique} · {vendeur.ville} · année {annee} · commandes livrées</p>
          </div>
          <div className="selecteurs">
            <div>
              <label htmlFor="annee">Année</label>
              <select id="annee" className="champ champ--selecteur champ--annee" value={annee} onChange={(e) => changerAnnee(e.target.value)}>
                {ANNEES.map((a) => <option key={a} value={a}>{a}</option>)}
              </select>
            </div>
            <button type="button" className="bouton bouton--neutre" onClick={onDeconnexion}>Se déconnecter</button>
          </div>
        </div>

        {erreurAutre && <div role="alert" className="alerte"><p>{messageTableau(erreurAutre)}</p></div>}

        <Indicateurs resume={resume.donnees} annee={annee} />

        <section aria-labelledby="titre-ca" className="bloc bloc--tableau">
          <div className="bloc__entete">
            <h2 id="titre-ca">Chiffre d’affaires mensuel</h2>
            <p className="texte-secondaire">En milliers de DT · {annee}</p>
          </div>
          {mois ? <GraphiqueCA mois={mois} annee={annee} decimales={1} /> : <div className="squelette-bloc" style={{ height: 300 }} />}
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
            {notes.donnees?.length === 0 && <p className="texte-secondaire">Aucun avis sur les produits de la boutique.</p>}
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

export default function TableauDeBord() {
  const { espaceVendeur, deconnecterVendeur } = useSession()
  const [sessionExpiree, setSessionExpiree] = useState(false)

  if (!espaceVendeur) {
    return <ConnexionVendeur key={String(sessionExpiree)} messageInitial={sessionExpiree ? MESSAGE_SESSION_VENDEUR : null} />
  }
  return (
    <Tableau
      espace={espaceVendeur}
      onDeconnexion={() => { setSessionExpiree(false); deconnecterVendeur() }}
      onSessionExpiree={() => { setSessionExpiree(true); deconnecterVendeur() }}
    />
  )
}
