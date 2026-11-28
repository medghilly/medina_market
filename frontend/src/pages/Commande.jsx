// F5 – Suivi d'une commande (lien « Suivre ma commande » après un achat).
import { Link, useParams } from 'react-router-dom'
import { getCommande } from '../api/api.js'
import { useRequete } from '../hooks/useRequete.js'
import DetailCommande from '../components/DetailCommande.jsx'
import { BandeauErreur, Introuvable, estErreurServeur } from '../components/Etats.jsx'

export default function Commande() {
  const { numero } = useParams()
  const commande = useRequete(() => getCommande(numero), [numero])
  const introuvable = [400, 404].includes(commande.erreur?.status)

  return (
    <>
      <BandeauErreur erreur={estErreurServeur(commande.erreur) ? commande.erreur : null} onReessayer={commande.recharger} />
      <div className="page">
        <nav aria-label="Fil d’Ariane" className="fil-ariane fil-ariane--fiche">
          <Link to="/compte">Mes commandes</Link> › <span aria-current="page">{numero}</span>
        </nav>
        {commande.chargement && <div className="squelette-bloc" style={{ height: 420 }} aria-busy="true" aria-label="Chargement de la commande" />}
        {!commande.chargement && introuvable && (
          <Introuvable titre="Commande introuvable" lien="/compte" libelleLien="Voir mes commandes">
            <p>Aucune commande ne porte le numéro <code>{numero}</code>.</p>
          </Introuvable>
        )}
        {!commande.chargement && commande.donnees && <DetailCommande commande={commande.donnees} titre="h1" />}
      </div>
    </>
  )
}
