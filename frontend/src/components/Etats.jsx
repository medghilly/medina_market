// États communs à tous les écrans (planche « États communs » de la maquette) :
// chargement, liste vide, introuvable (404) et serveur injoignable (500).
import { useState } from 'react'
import { Link } from 'react-router-dom'

export function GrilleSquelette({ nombre = 8, large = false }) {
  return (
    <div aria-busy="true" aria-label="Chargement des produits" className={`grille-produits${large ? ' grille-produits--large' : ''}`}>
      {Array.from({ length: nombre }, (_, i) => (
        <div key={i} aria-hidden="true" className="squelette-carte">
          <div className="squelette-carte__media" />
          <div className="squelette-carte__corps">
            <span style={{ height: 10, width: '45%' }} />
            <span style={{ height: 14, width: '85%' }} />
            <span style={{ height: 10, width: '35%' }} />
            <span style={{ height: 18, width: '50%', marginTop: 8 }} />
          </div>
        </div>
      ))}
    </div>
  )
}

export const ICONES_VIDE = {
  recherche: ['M20 20l-3.5-3.5', 'M9 9l4 4', 'M13 9l-4 4'],
  filtres: ['M20 20l-3.5-3.5', 'M8 11h6'],
  boite: ['M4 7l2-3h12l2 3', 'M4 7v12a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1V7z', 'M9 11a3 3 0 0 0 6 0'],
}

export function EtatVide({ icone = 'filtres', titre, children, action, plein = false }) {
  const loupe = icone !== 'boite'
  return (
    <div className={`etat-vide${plein ? ' etat-vide--plein' : ''}`}>
      <svg width="48" height="48" viewBox="0 0 24 24" fill="none" style={{ stroke: plein ? 'var(--primaire)' : 'var(--texte-secondaire)' }} strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        {loupe && <circle cx="11" cy="11" r="7" />}
        {ICONES_VIDE[icone].map((d) => <path key={d} d={d} />)}
      </svg>
      <h2>{titre}</h2>
      {children}
      {action}
    </div>
  )
}

export function Introuvable({ titre, children, lien = '/', libelleLien = 'Retour au catalogue' }) {
  return (
    <div className="etat-vide etat-vide--plein">
      <p className="etat-vide__code">404</p>
      <h2>{titre}</h2>
      {children}
      <Link to={lien} className="bouton bouton--contour">{libelleLien}</Link>
    </div>
  )
}

// Bandeau pleine largeur pour les erreurs 500 et le serveur injoignable.
export function BandeauErreur({ erreur, onReessayer }) {
  const [essai, setEssai] = useState(false)
  if (!erreur) return null
  const code = erreur.status ? ` (erreur ${erreur.status})` : ''

  function reessayer() {
    setEssai(true)
    onReessayer()
    setTimeout(() => setEssai(false), 800)
  }

  return (
    <div role="alert" className="bandeau-erreur">
      <div className="bandeau-erreur__contenu">
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M12 3l9.5 17h-19z" /><path d="M12 10v4.5" /><path d="M12 17.5h0.01" />
        </svg>
        <p><strong>Le serveur ne répond pas.</strong> Vérifiez votre connexion ou réessayez dans un instant{code}.</p>
        <button type="button" onClick={reessayer} disabled={essai}>
          {essai && <span aria-hidden="true" className="roue" />}
          {essai ? 'Nouvelle tentative…' : 'Réessayer'}
        </button>
      </div>
    </div>
  )
}

// 400 et 404 sont traités par l'écran ; le reste (500, réseau) passe par le bandeau.
export const estErreurServeur = (erreur) => Boolean(erreur) && (erreur.status === 0 || erreur.status >= 500)
