"use client"
import { useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import { fetchEvents, fetchProfilesFor, type Ev } from '@/lib/adminEvents'
import { fmtParis } from '@/lib/parisTime'

type Profile = { id: string; full_name: string | null; first_name: string | null; last_name: string | null; phone_enc: string | null; address: string | null; city: string | null; is_pro: boolean }

const fmt = fmtParis // heure de Paris, année comprise
function duree(startIso: string, endIso: string) {
  const ms = new Date(endIso).getTime() - new Date(startIso).getTime()
  const min = Math.round(ms / 60000)
  if (min < 1) return '< 1 min'
  if (min < 60) return `${min} min`
  return `${Math.floor(min / 60)} h ${min % 60} min`
}

/**
 * "Onglet de lecture des visites" demandé par Romain : contrairement à
 * /admin/parcours (le détail technique, événement par événement), ici une
 * ligne = une visite, lisible côté commercial : qui (nom/coordonnées si
 * connu), combien de temps passé, combien de pages vues, et les
 * commentaires laissés via la bulle de feedback.
 */
export default function AdminVisites() {
  const [authed, setAuthed] = useState<boolean | null>(null)
  const [profiles, setProfiles] = useState<Record<string, Profile>>({})
  const [events, setEvents] = useState<Ev[]>([])
  const [loading, setLoading] = useState(true)
  const [du, setDu] = useState('')
  const [au, setAu] = useState('')
  const [user, setUser] = useState('')
  const [next, setNext] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')

  const charger = async (avant: string | null, reset: boolean) => {
    setBusy(true); setErr('')
    const supabase = createClient()
    const r = await fetchEvents({ user: user.trim() || undefined, du, au, avant })
    if (r.error) { setErr(r.error); setBusy(false); return }
    const all = reset ? r.rows : [...events, ...r.rows]
    setEvents(all); setNext(r.next)
    setProfiles(await fetchProfilesFor<Profile>(supabase, r.rows.map(e => e.user_id).filter(Boolean) as string[], 'id, full_name, first_name, last_name, phone_enc, address, city, is_pro', reset ? {} : profiles))
    setBusy(false)
  }

  useEffect(() => {
    const supabase = createClient()
    const u = new URLSearchParams(window.location.search).get('user') || ''
    setUser(u)
    supabase.auth.getUser().then(async ({ data: { user: usr } }) => {
      setAuthed(!!usr)
      if (!usr) { setLoading(false); return }
      const r = await fetchEvents({ user: u || undefined })
      if (r.error) setErr(r.error)
      setEvents(r.rows); setNext(r.next)
      setProfiles(await fetchProfilesFor<Profile>(supabase, r.rows.map(e => e.user_id).filter(Boolean) as string[], 'id, full_name, first_name, last_name, phone_enc, address, city, is_pro', {}))
      setLoading(false)
    })
  }, [])

  if (loading) return <div style={{ padding: 40, fontFamily: 'Inter, sans-serif', color: '#4E6470' }}>Chargement…</div>

  if (!authed) {
    return (
      <div style={{ padding: 40, fontFamily: 'Inter, sans-serif', maxWidth: 480 }}>
        <h1 style={{ fontFamily: 'Quicksand, sans-serif', fontSize: 20, color: '#123644' }}>Connexion admin requise</h1>
        <p style={{ fontSize: 14, color: '#4E6470', marginTop: 10, lineHeight: 1.6 }}>
          Connectez-vous avec le compte admin (<code>3op.consult@gmail.com</code>) sur <a href="/auth/login">/auth/login</a>,
          puis revenez sur cette page.
        </p>
      </div>
    )
  }

  const sessions: Record<string, Ev[]> = {}
  events.forEach(e => { (sessions[e.session_id] ??= []).push(e) })

  const visits = Object.entries(sessions).map(([sid, evs]) => {
    const sorted = evs.slice().sort((a, b) => a.created_at.localeCompare(b.created_at))
    const uid = sorted.find(e => e.user_id)?.user_id ?? null
    const profile = uid ? profiles[uid] : null
    const pageViews = sorted.filter(e => e.event_type === 'page_view')
    const comments = sorted.filter(e => e.event_type === 'feedback_note')
    const name = profile ? (profile.full_name?.trim() || [profile.first_name, profile.last_name].filter(Boolean).join(' ').trim() || null) : null
    const coords = profile ? [profile.phone_enc, [profile.address, profile.city].filter(Boolean).join(', ')].filter(Boolean) : []
    return {
      sid, sorted, name, coords,
      role: profile ? (profile.is_pro ? 'Pro' : 'Particulier') : null,
      pageCount: pageViews.length,
      comments,
      debut: sorted[0].created_at,
      fin: sorted[sorted.length - 1].created_at,
    }
  }).sort((a, b) => b.fin.localeCompare(a.fin))

  return (
    <div style={{ minHeight: '100vh', background: '#F3F6F5', fontFamily: 'Inter, sans-serif' }}>
      <div style={{ padding: '28px 24px', maxWidth: 960, margin: '0 auto' }}>
        <a href="/admin" style={{ fontSize: 13, fontWeight: 700, color: '#4E6470', textDecoration: 'none' }}>← Retour à l'admin</a>
        <h1 style={{ fontFamily: 'Quicksand, sans-serif', fontWeight: 700, fontSize: 24, color: '#123644', marginTop: 10 }}>
          Visites
        </h1>
        <p style={{ fontSize: 13.5, color: '#4E6470', marginTop: 4 }}>
          Une ligne = une visite : qui (si connu), temps passé, pages vues, commentaires laissés.
        </p>

        <div style={{ marginTop: 14, display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center', fontSize: 15 }}>
          <label>Du <input type="date" value={du} onChange={e => setDu(e.target.value)} style={{ minHeight: 44, fontSize: 15 }} /></label>
          <label>au <input type="date" value={au} onChange={e => setAu(e.target.value)} style={{ minHeight: 44, fontSize: 15 }} /></label>
          <input placeholder="Identifiant du compte (facultatif)" value={user} onChange={e => setUser(e.target.value)} style={{ minHeight: 44, fontSize: 15, flex: '1 1 220px' }} />
          <button type="button" disabled={busy} onClick={() => charger(null, true)} style={{ minHeight: 44, padding: '0 16px', fontSize: 15, fontWeight: 700 }}>Filtrer</button>
        </div>
        <p style={{ fontSize: 15, color: '#4E6470', marginTop: 8 }}>Heures de Paris. {events.length} événements chargés{next ? ' (plus anciens disponibles)' : ''}.</p>
        {err && <p role="alert" style={{ fontSize: 15, color: '#B42318' }}>{err}</p>}
        <div style={{ marginTop: 20, display: 'flex', flexDirection: 'column', gap: 10 }}>
          {visits.length === 0 && <p style={{ fontSize: 13.5, color: '#4E6470' }}>Aucune visite pour l'instant.</p>}
          {visits.map(v => (
            <div key={v.sid} style={{ background: '#fff', borderRadius: 14, padding: '16px 18px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                <span style={{ fontFamily: 'Quicksand, sans-serif', fontWeight: 700, fontSize: 15, color: '#123644' }}>
                  {v.name || `Visiteur anonyme (${v.sid.slice(0, 8)})`}
                </span>
                {v.role && (
                  <span style={{ fontSize: 11, fontWeight: 700, padding: '2px 9px', borderRadius: 999, background: v.role === 'Pro' ? 'rgba(242,169,59,.15)' : 'rgba(18,179,156,.1)', color: v.role === 'Pro' ? '#8a6520' : '#0B8374' }}>
                    {v.role}
                  </span>
                )}
                <span style={{ fontSize: 12, color: '#4E6470', marginLeft: 'auto' }}>{fmt(v.debut)}</span>
              </div>

              {v.coords.length > 0 && (
                <div style={{ fontSize: 12.5, color: '#4E6470', marginTop: 6 }}>{v.coords.join(' · ')}</div>
              )}

              <div style={{ display: 'flex', gap: 16, marginTop: 10, fontSize: 12.5, color: '#4E6470', fontWeight: 600 }}>
                <span>Durée : {duree(v.debut, v.fin)}</span>
                <span>{v.pageCount} page{v.pageCount > 1 ? 's' : ''} vue{v.pageCount > 1 ? 's' : ''}</span>
                <span>{v.comments.length} commentaire{v.comments.length > 1 ? 's' : ''}</span>
              </div>

              {v.comments.map(c => (
                <div key={c.id} style={{ marginTop: 10, padding: '10px 12px', borderRadius: 10, background: 'rgba(242,169,59,.1)', borderLeft: '3px solid #F2A93B' }}>
                  <div style={{ fontSize: 13, color: '#123644', fontStyle: 'italic' }}>« {c.metadata?.text || '(vide)'} »</div>
                  <div style={{ fontSize: 11, color: '#4E6470', marginTop: 3 }}>sur {c.path || '/'} · {fmt(c.created_at)}</div>
                </div>
              ))}
            </div>
          ))}
        </div>
        {next && <button type="button" disabled={busy} onClick={() => charger(next, false)} style={{ marginTop: 14, minHeight: 44, padding: '0 16px', fontSize: 15, fontWeight: 700 }}>{busy ? 'Chargement…' : 'Charger les événements plus anciens'}</button>}
      </div>
    </div>
  )
}
