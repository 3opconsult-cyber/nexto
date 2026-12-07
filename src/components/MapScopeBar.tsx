"use client"
import { useState } from 'react'
import { RADII_M, radiusLabel } from '@/lib/proximity'

/**
 * Barre de recherche des deux cartes (client et prestataire), 3/12/2026.
 * Deux points de recherche : « Ici » (un seul relevé de position, jamais suivie) ou « Mon adresse » (adresse de
 * référence du profil), puis le rayon au curseur. Rien d'autre.
 */
export default function MapScopeBar({ point, onHere, onHome, radiusM, onRadius, top, desk, title }: {
  point: 'here' | 'home' | null
  onHere: () => Promise<boolean>
  onHome: () => Promise<boolean>
  radiusM: number
  onRadius: (m: number) => void
  top: number
  desk?: boolean
  /** Titre visible au-dessus de la ligne (carte du prestataire : « Ce que je vois »). Rien sur la carte du client. */
  title?: string
}) {
  const [busy, setBusy] = useState<'here' | 'home' | null>(null)
  const [err, setErr] = useState('')
  async function pick(k: 'here' | 'home') {
    if (busy) return
    setBusy(k); setErr('')
    const ok = await (k === 'here' ? onHere() : onHome()).catch(() => false)
    setBusy(null)
    if (!ok) setErr(k === 'here' ? 'Position indisponible : autorisez la localisation.' : 'Ajoutez votre adresse dans votre profil.')
  }
  const idx = Math.max(0, RADII_M.indexOf(radiusM))
  const seg = (k: 'here' | 'home', label: string) => {
    const on = point === k
    return (
      <button type="button" aria-pressed={on} disabled={!!busy} onClick={() => pick(k)} data-scope-point={k}
        style={{ minHeight: 44, minWidth: 44, padding: '0 12px', border: 'none', borderRadius: 11, cursor: 'pointer', whiteSpace: 'nowrap',
          background: on ? '#0B8374' : 'transparent', color: on ? '#fff' : '#123644', fontFamily: 'Quicksand, sans-serif', fontWeight: 700, fontSize: 15, opacity: busy && busy !== k ? .6 : 1 }}>
        {busy === k ? '…' : label}
      </button>
    )
  }
  return (
    <div data-map-scope onClick={e => e.stopPropagation()}
      style={{ position: 'absolute', zIndex: 29, top, left: desk ? 14 : 12, right: desk ? undefined : 12, width: desk ? 420 : undefined, boxSizing: 'border-box',
        background: '#fff', borderRadius: 14, padding: '2px 12px 2px 2px', boxShadow: '0 6px 16px rgba(20,50,60,.2)' }}>
      {title && <div data-scope-title style={{ padding: '4px 0 0 12px', fontFamily: 'Quicksand, sans-serif', fontWeight: 700, fontSize: 15, lineHeight: '20px', color: '#123644' }}>{title}</div>}
      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
        <div role="group" aria-label="Point de recherche" style={{ display: 'flex', flex: '0 0 auto', background: '#F1F5F4', borderRadius: 12, padding: 2 }}>
          {seg('here', 'Ici')}{seg('home', 'Mon adresse')}
        </div>
        <input type="range" aria-label="Rayon de recherche" min={0} max={RADII_M.length - 1} step={1} value={idx}
          onChange={e => onRadius(RADII_M[Number(e.target.value)])} aria-valuetext={radiusLabel(radiusM)}
          style={{ flex: 1, minWidth: 0, minHeight: 44, accentColor: '#0B8374' }} />
        <b data-radius-value style={{ flex: '0 0 auto', minWidth: 46, textAlign: 'right', fontFamily: 'Quicksand, sans-serif', fontSize: 15, color: '#123644' }}>{radiusLabel(radiusM)}</b>
      </div>
      {err && <p role="alert" style={{ margin: '2px 0 6px 10px', fontSize: 15, lineHeight: 1.4, color: '#B3402F' }}>{err}</p>}
    </div>
  )
}
