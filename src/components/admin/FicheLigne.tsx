"use client"
import { fmtParis } from '@/lib/parisTime'

// Affichage lisible d'une ligne de base pour l'assistance : titre, dates à l'heure de Paris (année
// comprise), montants en euros, et « Tous les champs » pour ne rien cacher.
export const euros = (c: unknown) => (typeof c === 'number' ? (c / 100).toLocaleString('fr-FR', { style: 'currency', currency: 'EUR' }) : '—')

const ISO = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/
export function valeur(k: string, v: unknown): string {
  if (v === null || v === undefined || v === '') return '—'
  if (typeof v === 'boolean') return v ? 'Oui' : 'Non'
  if (typeof v === 'number' && /_cents$/.test(k)) return euros(v)
  if (typeof v === 'string' && ISO.test(v)) return fmtParis(v)
  if (typeof v === 'object') return JSON.stringify(v)
  return String(v)
}

export type Row = Record<string, unknown>

export default function FicheLigne({ row, titre, cles, lien, extra }: { row: Row; titre: string; cles: string[]; lien?: { href: string; texte: string }; extra?: React.ReactNode }) {
  const tous = Object.keys(row).filter(k => row[k] !== null && row[k] !== undefined && row[k] !== '')
  return (
    <div style={{ background: '#fff', borderRadius: 14, padding: 16, border: '1px solid #E3EAE8' }}>
      <div style={{ fontWeight: 700, fontSize: 15, color: '#123644' }}>{titre}</div>
      <div style={{ marginTop: 6, display: 'grid', gridTemplateColumns: 'minmax(0,auto) minmax(0,1fr)', columnGap: 12, rowGap: 4, fontSize: 15, color: '#123644' }}>
        {cles.filter(k => k in row).map(k => (
          <div key={k} style={{ display: 'contents' }}>
            <span style={{ color: '#4E6470' }}>{k.replace(/_/g, ' ')}</span>
            <span style={{ overflowWrap: 'anywhere' }}>{valeur(k, row[k])}</span>
          </div>
        ))}
      </div>
      {extra}
      {lien && <a href={lien.href} style={{ display: 'inline-flex', alignItems: 'center', minHeight: 44, marginTop: 8, fontWeight: 700, fontSize: 15, color: '#0B8374' }}>{lien.texte}</a>}
      <details style={{ marginTop: 6 }}>
        <summary style={{ minHeight: 44, display: 'flex', alignItems: 'center', cursor: 'pointer', fontSize: 15, color: '#4E6470' }}>Tous les champs</summary>
        <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0,auto) minmax(0,1fr)', columnGap: 12, rowGap: 4, fontSize: 15 }}>
          {tous.map(k => (
            <div key={k} style={{ display: 'contents' }}>
              <span style={{ color: '#4E6470' }}>{k}</span>
              <span style={{ overflowWrap: 'anywhere' }}>{valeur(k, row[k])}</span>
            </div>
          ))}
        </div>
      </details>
    </div>
  )
}
