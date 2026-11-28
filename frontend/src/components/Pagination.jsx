// Numéros de page affichés : 1 … 4 5 6 … 16 (au plus 7 boutons).
function listePages(courante, total) {
  if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1)
  let debut = Math.max(2, courante - 1)
  let fin = Math.min(total - 1, courante + 1)
  if (courante <= 3) { debut = 2; fin = 4 }
  if (courante >= total - 2) { debut = total - 3; fin = total - 1 }
  const pages = [1]
  if (debut > 2) pages.push('…')
  for (let n = debut; n <= fin; n++) pages.push(n)
  if (fin < total - 1) pages.push('…')
  pages.push(total)
  return pages
}

export default function Pagination({ page, pages, onChange }) {
  if (pages <= 1) return null
  return (
    <nav aria-label="Pagination" className="pagination">
      <button type="button" onClick={() => onChange(page - 1)} disabled={page <= 1}>‹ Précédent</button>
      {listePages(page, pages).map((n, i) => (n === '…' ? (
        // eslint-disable-next-line react/no-array-index-key
        <span key={`ecart-${i}`} aria-hidden="true" className="pagination__ecart">…</span>
      ) : (
        <button
          key={n}
          type="button"
          onClick={() => onChange(n)}
          aria-current={n === page ? 'page' : undefined}
          aria-label={`Page ${n}`}
        >
          {n}
        </button>
      )))}
      <button type="button" onClick={() => onChange(page + 1)} disabled={page >= pages}>Suivant ›</button>
    </nav>
  )
}
