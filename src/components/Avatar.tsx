"use client"
// Petite photo ronde à gauche des fiches résumé (Romain, 13/12/2026). Sans photo : l'initiale sur la couleur habituelle.
import type { CSSProperties } from 'react'

export default function Avatar({ url, name, size = 44, bg = '#0B8374', className, style }: {
  url?: string | null; name?: string | null; size?: number; bg?: string; className?: string; style?: CSSProperties
}) {
  const initial = ((name || '').trim().charAt(0) || '?').toUpperCase()
  const base: CSSProperties = {
    width: size, height: size, borderRadius: '50%', flex: '0 0 auto', overflow: 'hidden', display: 'inline-flex',
    alignItems: 'center', justifyContent: 'center', color: '#fff', fontWeight: 700, fontSize: Math.round(size * 0.42), background: bg,
    ...style,
  }
  return (
    <span className={className} style={base} aria-hidden="true">
      {url ? <img src={url} alt="" width={size} height={size} style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} /> : initial}
    </span>
  )
}
