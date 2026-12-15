"use client"
import { useEffect, useState } from 'react'
import { clearViewAs, getViewAs, guardFetch, type ViewAs } from '@/lib/viewAs'
import { writeMode } from '@/lib/mode'

// Bandeau permanent de la vue assistance : « Vue assistance : <prénom> (lecture seule) » + « Quitter ».
// Invisible pour tout le monde sauf quand un admin a ouvert « Voir comme » dans CET onglet.
export default function VoirCommeBanner() {
  const [v, setV] = useState<ViewAs | null>(null)
  useEffect(() => { const x = getViewAs(); if (x) { guardFetch(); setV(x) } }, [])
  useEffect(() => {
    if (!v) return
    document.documentElement.style.setProperty('--voir-comme-h', '48px')
    document.body.style.paddingTop = '48px'
    return () => { document.body.style.paddingTop = ''; document.documentElement.style.removeProperty('--voir-comme-h') }
  }, [v])
  if (!v) return null
  function quitter() {
    const id = v!.id
    let avant: string | null = null
    try { avant = sessionStorage.getItem('ping_voir_comme_mode_avant') } catch { /* rien */ }
    try { sessionStorage.removeItem('ping_voir_comme_mode_avant') } catch { /* rien */ }
    clearViewAs()
    if (avant === 'pro' || avant === 'particulier') writeMode(avant)
    window.location.href = '/admin/compte/' + id
  }
  return (
    <div role="status" style={{ position: 'fixed', top: 0, left: 0, right: 0, height: 48, zIndex: 100000, background: '#123644', color: '#fff', display: 'flex', alignItems: 'center', gap: 10, padding: '0 12px', fontFamily: 'Inter, sans-serif', fontSize: 15, boxShadow: '0 2px 8px rgba(0,0,0,.25)' }}>
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ flex: 'none' }}><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z" /><circle cx="12" cy="12" r="3" /></svg>
      <span style={{ flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', fontWeight: 600 }}>Vue assistance : {v.firstName} (lecture seule)</span>
      <button type="button" onClick={quitter} style={{ flex: 'none', minHeight: 44, minWidth: 44, padding: '0 14px', borderRadius: 999, border: '1px solid rgba(255,255,255,.6)', background: 'transparent', color: '#fff', fontWeight: 700, fontSize: 15, cursor: 'pointer' }}>Quitter</button>
    </div>
  )
}
