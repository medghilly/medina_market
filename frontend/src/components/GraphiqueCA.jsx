// Chiffre d'affaires mensuel en barres (Recharts) : une seule série, donc pas
// de légende ; barres fines aux extrémités arrondies, grille horizontale
// discrète, mois le plus fort plus foncé et seul étiqueté (les valeurs exactes
// sont dans l'info-bulle et dans le tableau pour lecteurs d'écran). Les
// couleurs sont celles de tokens.css (Recharts les reçoit en attributs SVG).
import { Bar, BarChart, CartesianGrid, Cell, LabelList, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { formatNombre, formatPrix, MOIS_COURTS, MOIS_LONGS } from '../utils/format.js'

const BLEU = '#1F5FA8'
const BLEU_FONCE = '#133B69'
const GRILLE = '#E6E8EC'
const AXE = '#D5D9E0'
const TEXTE_SECONDAIRE = '#5B6472'
const TEXTE = '#141A22'

function InfoBulle({ active, payload, annee }) {
  if (!active || !payload?.length) return null
  const m = payload[0].payload
  return (
    <div className="info-bulle">
      <p className="info-bulle__titre">{MOIS_LONGS[m.mois - 1]} {annee}</p>
      <p>{formatPrix(m.chiffre_affaires)}</p>
      <p className="texte-secondaire">{m.nb_commandes} commande{m.nb_commandes > 1 ? 's' : ''} livrée{m.nb_commandes > 1 ? 's' : ''}</p>
    </div>
  )
}

export default function GraphiqueCA({ mois, annee, decimales = 0 }) {
  const max = Math.max(...mois.map((m) => m.chiffre_affaires))
  const iMax = max > 0 ? mois.findIndex((m) => m.chiffre_affaires === max) : -1
  const donnees = mois.map((m, i) => ({
    ...m,
    libelle: MOIS_COURTS[m.mois - 1],
    milliers: m.chiffre_affaires / 1000,
    etiquette: i === iMax ? formatNombre(m.chiffre_affaires / 1000, decimales) : '',
  }))
  const resumeAccessible = iMax >= 0
    ? `Chiffre d’affaires mensuel ${annee}, maximum en ${MOIS_LONGS[iMax]} avec ${formatPrix(max)}`
    : `Aucun chiffre d’affaires en ${annee}`

  return (
    <>
      <div role="img" aria-label={resumeAccessible} className="graphique">
        <ResponsiveContainer width="100%" height={300}>
          <BarChart data={donnees} margin={{ top: 24, right: 4, bottom: 0, left: 0 }}>
            <CartesianGrid vertical={false} stroke={GRILLE} />
            <XAxis dataKey="libelle" tickLine={false} axisLine={{ stroke: AXE }} tick={{ fontSize: 12, fill: TEXTE_SECONDAIRE }} interval="preserveStartEnd" minTickGap={6} />
            <YAxis tickFormatter={(v) => formatNombre(v)} tickLine={false} axisLine={false} width={48} tick={{ fontSize: 12, fill: TEXTE_SECONDAIRE }} />
            <Tooltip cursor={{ fill: 'rgba(31, 95, 168, 0.06)' }} content={<InfoBulle annee={annee} />} />
            <Bar dataKey="milliers" radius={[4, 4, 0, 0]} maxBarSize={40} isAnimationActive={false}>
              {donnees.map((m, i) => <Cell key={m.mois} fill={i === iMax ? BLEU_FONCE : BLEU} />)}
              <LabelList dataKey="etiquette" position="top" style={{ fontSize: 12, fontWeight: 600, fill: TEXTE }} />
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
      {/* Mêmes valeurs en tableau pour les lecteurs d'écran */}
      <table className="visuellement-cache">
        <caption>Chiffre d’affaires mensuel {annee}</caption>
        <thead><tr><th scope="col">Mois</th><th scope="col">Chiffre d’affaires</th><th scope="col">Commandes livrées</th></tr></thead>
        <tbody>
          {mois.map((m) => (
            <tr key={m.mois}><th scope="row">{MOIS_LONGS[m.mois - 1]}</th><td>{formatPrix(m.chiffre_affaires)}</td><td>{m.nb_commandes}</td></tr>
          ))}
        </tbody>
      </table>
    </>
  )
}
