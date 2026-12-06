// F5 – Suivi d'une commande (lien « Suivre ma commande » après un achat).
// L'API ne renvoie une commande qu'à son client : il faut être connecté.
import { Link, useParams } from 'react-router-dom'
import { getCommande } from '../api/api.js'
import { useSession } from '../etat/session.jsx'
import { useRequete } from '../hooks/useRequete.js'
import DetailCommande from '../components/DetailCommande.jsx'
import { BandeauErreur, EtatVide, Introuvable, estErreurServeur } from '../components/Etats.jsx'

export default function Commande() {
  const { numero } = useParams()
  const { client } = useSession()
  const commande = useRequete(() => (client ? getCommande(client._id, numero) : null), [client?._id, numero])
  const introuvable = [400, 404].includes(commande.erreur?.status)

  return (
    <>
      <BandeauErreur erreur={estErreurServeur(commande.erreur) ? commande.erreur : null} onReessayer={commande.recharger} />
      <div className="page">
        <nav aria-label="Fil d’Ariane" className="fil-ariane fil-ariane--fiche">
          <Link to="/compte">Mes commandes</Link> › <span aria-current="page">{numero}</span>
        </nav>
        {!client && (
          <EtatVide
            icone="boite" plein titre="Connectez-vous pour suivre cette commande"
            action={<Link to={`/compte?retour=${encodeURIComponent(`/commandes/${numero}`)}`} className="bouton bouton--primaire">Se connecter</Link>}
          >
            <p>Le suivi d’une commande est réservé au compte qui l’a passée.</p>
          </EtatVide>
        )}
        {client && commande.chargement && <div className="squelette-bloc" style={{ height: 420 }} aria-busy="true" aria-label="Chargement de la commande" />}
        {!commande.chargement && introuvable && (
          <Introuvable titre="Commande introuvable" lien="/compte" libelleLien="Voir mes commandes">
            <p>Aucune commande de votre compte ne porte le numéro <code>{numero}</code>.</p>
          </Introuvable>
        )}
        {!commande.chargement && commande.donnees && <DetailCommande commande={commande.donnees} titre="h1" />}
      </div>
    </>
  )
}
