// Vignette de remplacement : les URL d'images du jeu de données pointent vers
// un CDN fictif, chaque produit affiche donc un visuel propre à sa catégorie.
// Trois familles de teintes très pâles (vert, bleu, neutre) pour rester dans
// la palette ; l'étoile à huit branches rappelle le logo.

const CATEGORIES = {
  Alimentation: { fond: '#EEF5F0', trait: '#2E6B4F', icone: 'ali' },
  Beauté: { fond: '#F1F5EF', trait: '#4C6A3F', icone: 'bea' },
  Maison: { fond: '#EEF3F9', trait: '#1F5FA8', icone: 'mai' },
  Mode: { fond: '#F0F2F8', trait: '#384A7A', icone: 'mod' },
  Artisanat: { fond: '#F5F3EF', trait: '#6A5A47', icone: 'art' },
  Électronique: { fond: '#F1F3F5', trait: '#3A4656', icone: 'ele' },
}

const ICONES = {
  ali: ['M9 2.5h6', 'M10 2.5v3l-2.5 2.5v11.5a2 2 0 0 0 2 2h5a2 2 0 0 0 2-2V8L14 5.5v-3', 'M7.5 12h9', 'M12 14.5c1.4 0 2 1 2 2s-.9 2-2 2-2-1-2-2 .6-2 2-2z'],
  art: ['M12 1.5v2.5', 'M9 4h6l1 3H8z', 'M8 7c-1.6 2.2-1.6 7.8 0 10h8c1.6-2.2 1.6-7.8 0-10', 'M12 7v10', 'M9.2 10.5h5.6', 'M9.2 13.5h5.6', 'M9 17l-1 3.5h8l-1-3.5'],
  mai: ['M3 11l9-7 9 7', 'M5 9.5V20h14V9.5', 'M10 20v-5a2 2 0 0 1 4 0v5', 'M8 12.5h0.01', 'M16 12.5h0.01'],
  mod: ['M10 5.5a2 2 0 1 1 2 2v1.5', 'M12 9L3.3 15.2A1.5 1.5 0 0 0 4.2 18h15.6a1.5 1.5 0 0 0 .9-2.8z'],
  ele: ['M4 15v-3a8 8 0 0 1 16 0v3', 'M3 14h4v6.5H3z', 'M17 14h4v6.5h-4z'],
  bea: ['M10 2h4v3h-4z', 'M9 5h6v2l1.5 2v11a2 2 0 0 1-2 2h-5a2 2 0 0 1-2-2V9L9 7z', 'M7.5 12.5h9', 'M12 14.5c1 1.2 1.5 2 1.5 2.7a1.5 1.5 0 0 1-3 0c0-.7.5-1.5 1.5-2.7z'],
}

const TAILLES_ICONE = { s: '50%', m: '34%', l: '30%' }

export default function Vignette({ categorie, sku, taille = 'm', ratio = '4 / 3', arrondi = '0px' }) {
  const c = CATEGORIES[categorie] ?? CATEGORIES.Artisanat
  const tailleIcone = TAILLES_ICONE[taille]
  return (
    <div
      role="img"
      aria-label={`Vignette ${categorie}, ${sku}`}
      className={`vignette vignette--${taille}`}
      style={{ aspectRatio: ratio, background: c.fond, borderRadius: arrondi }}
    >
      {taille !== 's' && (
        <svg className="vignette__motif" width="78%" height="78%" viewBox="0 0 24 24" fill="none" stroke={c.trait} strokeWidth="0.25" strokeLinejoin="round" aria-hidden="true">
          <rect x="6" y="6" width="12" height="12" />
          <rect x="6" y="6" width="12" height="12" transform="rotate(45 12 12)" />
          <rect x="8.5" y="8.5" width="7" height="7" />
          <rect x="8.5" y="8.5" width="7" height="7" transform="rotate(45 12 12)" />
        </svg>
      )}
      <svg className="vignette__icone" width={tailleIcone} height={tailleIcone} viewBox="0 0 24 24" fill="none" stroke={c.trait} strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        {ICONES[c.icone].map((d) => <path key={d} d={d} />)}
      </svg>
    </div>
  )
}
