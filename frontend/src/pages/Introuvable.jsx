import { Introuvable as Carte404 } from '../components/Etats.jsx'

export default function Introuvable() {
  return (
    <div className="page">
      <Carte404 titre="Page introuvable">
        <p>Cette adresse ne correspond à aucune page de Médina Market.</p>
      </Carte404>
    </div>
  )
}
