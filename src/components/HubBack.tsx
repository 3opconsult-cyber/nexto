"use client"
import { useEffect, useState } from 'react'
import { usePathname } from 'next/navigation'

// Bouton « Hub » : retour au hub depuis n'importe quelle interface (demande de Romain, 30/11/2026).
// Visible seulement sur un appareil où le lien privé du hub a été ouvert (clé `ping_hub_cle`) : les visiteurs ne le voient jamais.
export default function HubBack() {
  const path = usePathname() || ''
  const [on, setOn] = useState(false)
  useEffect(() => { try { setOn(!!localStorage.getItem('ping_hub_cle')) } catch { setOn(false) } }, [path])
  if (!on || path === '/hub' || path.startsWith('/hub/')) return null
  return (
    <a
      href="/hub"
      aria-label="Retour au hub"
      style={{
        // 13/12 (Romain) : en bas à gauche, il cachait « Liste des prestataires » ; il passe à mi-hauteur, bord gauche.
        position: 'fixed', left: 8, top: '50%', transform: 'translateY(-50%)', zIndex: 1400,
        width: 44, height: 44, borderRadius: 999, background: '#123644', color: '#fff', textDecoration: 'none',
        display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, fontFamily: 'Inter, sans-serif', fontWeight: 700, fontSize: 16,
        boxShadow: '0 6px 16px rgba(18,54,68,.3)', opacity: .92,
      }}
    >
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3 11l9-7 9 7" /><path d="M5 10v10h14V10" /></svg>
    </a>
  )
}
