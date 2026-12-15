"use client"
import { useEffect, useState } from 'react'
import { useParams } from 'next/navigation'
import { setViewAs, clearViewAs } from '@/lib/viewAs'
import { readMode, writeMode, type Mode } from '@/lib/mode'

// Ouverture de « Voir comme » : l'admin choisit l'écran à regarder. Lecture seule, journalisée côté serveur.
const CLIENT: [string, string][] = [
  ['/agenda', 'Agenda'], ['/missions', 'Mes missions'], ['/messages', 'Messages'], ['/client/demandes', 'Mes annonces'],
  ['/client/paiements', 'Paiements et factures'], ['/litiges', 'Litiges'], ['/client/avis', 'Avis'], ['/client/documents', 'Documents'], ['/client/profil', 'Profil'],
]
const PRO: [string, string][] = [
  ['/agenda', 'Agenda'], ['/missions', 'Mes missions'], ['/messages', 'Messages'], ['/pro/annonce', 'Mon annonce'], ['/pro/tarifs', 'Tarifs'],
  ['/pro/disponibilites', 'Disponibilités'], ['/pro/revenus', 'Revenus'], ['/pro/paiements', 'Paiements'], ['/pro/documents', 'Pièces'], ['/litiges', 'Litiges'],
]

export default function VoirComme() {
  const { id } = useParams<{ id: string }>()
  const [etat, setEtat] = useState<'charge' | 'ok' | 'erreur'>('charge')
  const [msg, setMsg] = useState('')
  const [info, setInfo] = useState<{ firstName: string; isPro: boolean } | null>(null)
  const [mode, setMode] = useState<Mode>('particulier')

  useEffect(() => {
    clearViewAs()
    fetch('/api/admin/voir-comme/ouvrir', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ targetId: id }) })
      .then(async r => {
        const j = await r.json().catch(() => ({}))
        if (!r.ok) { setMsg(j.error || 'Ouverture refusée.'); setEtat('erreur'); return }
        setInfo({ firstName: j.firstName, isPro: j.isPro }); setMode(j.isPro ? readMode() : 'particulier'); setEtat('ok')
      })
      .catch(() => { setMsg('Réseau indisponible.'); setEtat('erreur') })
  }, [id])

  function aller(href: string, m: Mode) {
    if (!info) return
    try { if (!sessionStorage.getItem('ping_voir_comme_mode_avant')) sessionStorage.setItem('ping_voir_comme_mode_avant', readMode()) } catch { /* rien */ }
    setViewAs({ id, firstName: info.firstName, isPro: info.isPro })
    writeMode(m)
    window.location.href = href
  }

  const liste = mode === 'pro' ? PRO : CLIENT
  const bouton = (actif: boolean): React.CSSProperties => ({ minHeight: 44, padding: '0 16px', borderRadius: 999, border: '1px solid #123644', background: actif ? '#123644' : '#fff', color: actif ? '#fff' : '#123644', fontWeight: 700, fontSize: 15, cursor: 'pointer' })
  return (
    <div style={{ minHeight: '100vh', background: '#F3F6F5', fontFamily: 'Inter, sans-serif', color: '#123644' }}>
      <div style={{ padding: '24px 16px', maxWidth: 560, margin: '0 auto' }}>
        <a href={`/admin/compte/${id}`} style={{ display: 'inline-flex', alignItems: 'center', minHeight: 44, fontSize: 15, fontWeight: 700, color: '#4E6470', textDecoration: 'none' }}>← Retour à la fiche</a>
        <h1 style={{ fontFamily: 'Quicksand, sans-serif', fontSize: 22, margin: '4px 0 6px' }}>Voir comme {info ? info.firstName : 'la personne'}</h1>
        <p style={{ fontSize: 15, lineHeight: 1.5, color: '#4E6470', margin: 0 }}>Vue en lecture seule, comme la personne voit ses écrans. Aucune action n’est possible, aucun accès n’est créé pour elle. Cette ouverture est enregistrée (qui, quel compte, quand).</p>
        {etat === 'charge' && <p style={{ fontSize: 15 }}>Ouverture…</p>}
        {etat === 'erreur' && <p role="alert" style={{ fontSize: 15, color: '#B42318', fontWeight: 600 }}>{msg}</p>}
        {etat === 'ok' && info && (
          <>
            {info.isPro && (
              <div style={{ display: 'flex', gap: 8, marginTop: 16 }}>
                <button type="button" style={bouton(mode === 'particulier')} onClick={() => setMode('particulier')}>Comme client</button>
                <button type="button" style={bouton(mode === 'pro')} onClick={() => setMode('pro')}>Comme prestataire</button>
              </div>
            )}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginTop: 16 }}>
              {liste.map(([href, label]) => (
                <button key={href + label} type="button" onClick={() => aller(href, mode)} style={{ minHeight: 48, textAlign: 'left', padding: '0 16px', borderRadius: 14, border: '1px solid #E3EAE8', background: '#fff', fontSize: 15, fontWeight: 600, color: '#123644', cursor: 'pointer' }}>{label}</button>
              ))}
            </div>
          </>
        )}
      </div>
    </div>
  )
}
