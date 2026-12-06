// F5 – Espace client : connexion par e-mail seul (pas d'authentification
// réelle, hors sujet) ou lien vers l'inscription, historique paginé des commandes (index
// { client_id: 1, date_commande: -1 }) et détail avec suivi du statut.
import { useRef, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { connexion, getCommande, getCommandesClient } from '../api/api.js'
import { useSession } from '../etat/session.jsx'
import { useRequete } from '../hooks/useRequete.js'
import { formatDateLongue, formatPrix } from '../utils/format.js'
import Pagination from '../components/Pagination.jsx'
import StatutBadge from '../components/StatutBadge.jsx'
import DetailCommande from '../components/DetailCommande.jsx'
import { BandeauErreur, EtatVide, estErreurServeur } from '../components/Etats.jsx'
import { MESSAGE_COMPTE_INCONNU, MESSAGE_EMAIL_INVALIDE, MESSAGE_HISTORIQUE } from '../utils/erreurs.js'
import { retourInterne } from '../utils/retour.js'

const EMAIL_VALIDE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
// Cliente du jeu de données avec 10 commandes aux statuts variés (C00213).
const AIDE = 'Exemple pour la démo : ines.khemiri920@planet.tn'
const PAR_PAGE = 5
const NIVEAUX = { bronze: 'Niveau bronze', argent: 'Niveau argent', or: 'Niveau or' }

function Connexion() {
  const { connecter } = useSession()
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const retour = retourInterne(params)
  // ?email= : adresse déjà saisie sur le formulaire d'inscription.
  const [email, setEmail] = useState(() => params.get('email') ?? '')
  const [message, setMessage] = useState(null)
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
      connecter(await connexion(saisie))
      // Retour à l'écran d'origine (par exemple le panier).
      if (retour) navigate(retour)
    } catch (err) {
      if (err.status === 404) setMessage(MESSAGE_COMPTE_INCONNU)
      else if (err.status === 400) setMessage(MESSAGE_EMAIL_INVALIDE)
      else setErreurServeur(err)
    } finally {
      setEnvoi(false)
    }
  }

  // L'inscription garde l'écran de retour et l'adresse déjà saisie.
  const suite = new URLSearchParams()
  if (retour) suite.set('retour', retour)
  if (EMAIL_VALIDE.test(email.trim())) suite.set('email', email.trim())
  const lienInscription = `/inscription${suite.toString() ? `?${suite}` : ''}`

  return (
    <>
      <BandeauErreur erreur={estErreurServeur(erreurServeur) ? erreurServeur : null} onReessayer={() => setErreurServeur(null)} />
      <div className="page">
        <div className="carte-connexion">
          <h1>Se connecter</h1>
          <p className="texte-secondaire">Saisissez l’adresse e-mail de votre compte. Aucun mot de passe n’est demandé dans ce prototype.</p>
          <form onSubmit={valider} noValidate>
            <label htmlFor="email">Adresse e-mail</label>
            <input
              id="email" type="email" autoComplete="email" className="champ champ--grand" placeholder="prenom.nom@exemple.tn"
              value={email} onChange={(e) => { setEmail(e.target.value); setMessage(null) }}
              aria-invalid={Boolean(message)} aria-describedby="email-aide"
            />
            <p id="email-aide" className={message ? 'aide aide--erreur' : 'aide'}>{message ?? AIDE}</p>
            <button type="submit" className="bouton bouton--primaire bouton--grand" disabled={envoi}>
              {envoi ? 'Connexion…' : 'Se connecter'}
            </button>
          </form>
          <p className="carte-connexion__bas">
            Pas encore de compte ? <Link to={lienInscription}>Créer un compte</Link>
          </p>
        </div>
      </div>
    </>
  )
}

function EnteteClient({ client, onDeconnexion }) {
  const initiales = `${client.prenom.charAt(0)}${client.nom.charAt(0)}`
  const { niveau, points } = client.fidelite
  return (
    <div className="entete-client">
      <span aria-hidden="true" className="entete-client__initiales">{initiales}</span>
      <div className="entete-client__nom">
        <h1>{client.prenom} {client.nom}</h1>
        <p className="texte-secondaire">{client.email}</p>
      </div>
      <div className="entete-client__fidelite">
        <span className={`niveau niveau--${niveau}`}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" aria-hidden="true">
            <circle cx="12" cy="9" r="6" /><path d="M8.5 14l-1.5 7 5-2.5 5 2.5-1.5-7" />
          </svg>
          {NIVEAUX[niveau] ?? niveau}
        </span>
        <span className="entete-client__points">{points} point{points > 1 ? 's' : ''}</span>
      </div>
      <button type="button" className="bouton bouton--neutre" onClick={onDeconnexion}>Se déconnecter</button>
    </div>
  )
}

function Historique({ client }) {
  const [url, setUrl] = useSearchParams()
  const page = Number(url.get('page') ?? 1)
  const commandes = useRequete(() => getCommandesClient(client._id, page, PAR_PAGE), [client._id, page])
  const liste = commandes.donnees
  // Commande affichée en détail : celle choisie, sinon la première de la page.
  const choisie = url.get('commande') ?? liste?.resultats[0]?.numero ?? null
  const detail = useRequete(() => (choisie ? getCommande(client._id, choisie) : null), [client._id, choisie])
  const refDetail = useRef(null)

  function voir(numero) {
    const suivant = new URLSearchParams(url)
    suivant.set('commande', numero)
    setUrl(suivant, { replace: true })
    refDetail.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  function changerPage(n) {
    setUrl({ page: String(n) }, { replace: true })
  }

  const erreurServeur = [commandes.erreur, detail.erreur].find(estErreurServeur) ?? null
  // 400 ou 404 : client disparu (liste) ou numéro de commande inexistant dans l'URL (détail).
  const historiqueIndisponible = [400, 404].includes(commandes.erreur?.status)
  const commandeIntrouvable = [400, 404].includes(detail.erreur?.status)

  return (
    <>
      <BandeauErreur erreur={erreurServeur} onReessayer={() => { commandes.recharger(); detail.recharger() }} />
      <h2 className="titre-section">Mes commandes</h2>

      {commandes.chargement && !liste && <div className="squelette-bloc" style={{ height: 300 }} aria-busy="true" aria-label="Chargement des commandes" />}
      {historiqueIndisponible && <div role="alert" className="alerte"><p>{MESSAGE_HISTORIQUE}</p></div>}

      {liste && liste.total === 0 && (
        <EtatVide icone="boite" titre="Vous n’avez pas encore passé de commande" action={<Link to="/" className="bouton bouton--primaire">Découvrir le catalogue</Link>}>
          <p>Vos commandes et leur suivi apparaîtront ici.</p>
        </EtatVide>
      )}

      {liste && liste.total > 0 && (
        <>
          <div className="tableau-commandes" style={{ opacity: commandes.chargement ? 0.55 : 1 }}>
            <table>
              <caption className="visuellement-cache">Historique des commandes, page {liste.page} sur {liste.pages}</caption>
              <thead>
                <tr>
                  <th scope="col">Numéro</th>
                  <th scope="col">Date</th>
                  <th scope="col" className="a-droite">Articles</th>
                  <th scope="col" className="a-droite">Montant</th>
                  <th scope="col">Statut</th>
                  <th scope="col"><span className="visuellement-cache">Action</span></th>
                </tr>
              </thead>
              <tbody>
                {liste.resultats.map((c) => {
                  const active = c.numero === choisie
                  return (
                    <tr key={c.numero} className={active ? 'ligne-active' : undefined}>
                      <th scope="row" className="tableau-commandes__numero">{c.numero}</th>
                      <td className="tableau-commandes__date">{formatDateLongue(c.date_commande)}</td>
                      <td className="a-droite tableau-commandes__articles" data-unite={`article${c.nb_articles > 1 ? 's' : ''}`}>{c.nb_articles}</td>
                      <td className="a-droite montant">{formatPrix(c.montant_total)}</td>
                      <td className="tableau-commandes__statut"><StatutBadge statut={c.statut} /></td>
                      <td className="a-droite tableau-commandes__action">
                        <button type="button" className="bouton-detail" aria-pressed={active} aria-label={`Voir le détail de la commande ${c.numero}`} onClick={() => voir(c.numero)}>
                          Voir le détail
                        </button>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
          <div className="tableau-commandes__pied">
            <span className="texte-secondaire">{liste.total} commande{liste.total > 1 ? 's' : ''}</span>
            <Pagination page={liste.page} pages={liste.pages} onChange={changerPage} />
          </div>
        </>
      )}

      {detail.donnees && <DetailCommande ref={refDetail} commande={detail.donnees} />}
      {commandeIntrouvable && (
        <p className="message-erreur">La commande {choisie} est introuvable. Choisissez une commande dans la liste ci-dessus.</p>
      )}
    </>
  )
}

export default function EspaceClient() {
  const { client, deconnecter } = useSession()
  const [, setUrl] = useSearchParams()
  if (!client) return <Connexion />
  // La déconnexion efface aussi la commande choisie dans l'URL.
  const seDeconnecter = () => { deconnecter(); setUrl({}, { replace: true }) }
  return (
    <div className="page">
      <EnteteClient client={client} onDeconnexion={seDeconnecter} />
      <Historique client={client} />
    </div>
  )
}
