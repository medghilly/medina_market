// Tableau construit à partir de n'importe quel objet « caracteristiques » :
// les clés diffèrent selon la catégorie (schéma variable), aucune n'est
// connue à l'avance.
import { ligneCaracteristique } from '../utils/format.js'

export default function CharacteristicsTable({ caracteristiques, titre = 'Caractéristiques' }) {
  const lignes = Object.entries(caracteristiques ?? {}).map(([cle, valeur]) => ({ cle, ...ligneCaracteristique(cle, valeur) }))
  if (lignes.length === 0) return null
  return (
    <section className="carac section-fiche" aria-labelledby="titre-carac">
      <h2 id="titre-carac" className="section-fiche__titre">{titre}</h2>
      <table>
        <tbody>
          {lignes.map((l) => (
            <tr key={l.cle}>
              <th scope="row">{l.libelle}</th>
              <td>{l.liste ? <ul>{l.liste.map((x) => <li key={x}>{x}</li>)}</ul> : l.texte}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  )
}
