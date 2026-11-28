const ETOILE = 'M12 2.8l2.8 5.8 6.3.9-4.6 4.4 1.1 6.3L12 17.2l-5.6 3 1.1-6.3L2.9 9.5l6.3-.9z'

export const formatNote = (note) => note.toFixed(1).replace('.', ',')

// Note sur 5 arrondie à l'étoile la plus proche, lisible par un lecteur d'écran.
export default function Etoiles({ note, taille = 15 }) {
  const pleines = Math.round(note)
  return (
    <span role="img" aria-label={`Note ${formatNote(note)} sur 5`} className="etoiles">
      {[0, 1, 2, 3, 4].map((i) => (
        <svg key={i} width={taille} height={taille} viewBox="0 0 24 24" aria-hidden="true">
          <path d={ETOILE} style={{ fill: i < pleines ? 'var(--etoile)' : 'var(--etoile-vide)' }} />
        </svg>
      ))}
    </span>
  )
}
