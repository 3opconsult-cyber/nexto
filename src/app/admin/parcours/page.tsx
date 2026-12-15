"use client"
import { useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import { fetchEvents, fetchProfilesFor, type Ev } from '@/lib/adminEvents'
import { fmtParis } from '@/lib/parisTime'

type Profile = { id: string; full_name: string | null; first_name: string | null; last_name: string | null; is_pro: boolean; created_at: string }
type Attribution = { user_id: string; utm_source: string | null; utm_medium: string | null; utm_campaign: string | null; utm_content: string | null; landing_path: string | null; created_at: string }

const fmt = fmtParis // heure de Paris, année comprise

/**
 * "Mapping" simple et visuel demandé par Romain pour recouper les
 * inscriptions et les parcours des testeurs. Deux sources déjà en place,
 * jusque-là sans aucun écran pour les lire :
 * - signup_attributions (date/heure + source de chaque inscription)
 * - events (page_view sur la vraie appli, ajouté à cette occasion — avant,
 *   seule la démo statique l'envoyait)
 */
export default function AdminParcours() {
  const [authed, setAuthed] = useState<boolean | null>(null)
  const [profiles, setProfiles] = useState<Record<string, Profile>>({})
  const [attributions, setAttributions] = useState<Attribution[]>([])
  const [events, setEvents] = useState<Ev[]>([])
  const [loading, setLoading] = useState(true)
  const [du, setDu] = useState('')
  const [au, setAu] = useState('')
  const [user, setUser] = useState('')
  const [next, setNext] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [attrMore, setAttrMore] = useState(true)
  const plusInscriptions = async () => {
    const supabase = createClient()
    const { data } = await supabase.from('signup_attributions').select('*').order('created_at', { ascending: false }).range(attributions.length, attributions.length + 99)
    const a = (data as Attribution[]) ?? []
    setAttributions(x => [...x, ...a]); if (a.length < 100) setAttrMore(false)
    setProfiles(await fetchProfilesFor<Profile>(supabase, a.map(x => x.user_id), COLS, profiles))
  }
  const COLS = 'id, full_name, first_name, last_name, is_pro, created_at'

  const charger = async (avant: string | null, reset: boolean) => {
    setBusy(true); setErr('')
    const r = await fetchEvents({ user: user.trim() || undefined, du, au, avant })
    if (r.error) { setErr(r.error); setBusy(false); return }
    setEvents(reset ? r.rows : [...events, ...r.rows]); setNext(r.next)
    setProfiles(await fetchProfilesFor<Profile>(createClient(), r.rows.map(e => e.user_id).filter(Boolean) as string[], COLS, reset ? {} : profiles))
    setBusy(false)
  }

  useEffect(() => {
    const supabase = createClient()
    const u = new URLSearchParams(window.location.search).get('user') || ''
    setUser(u)
    supabase.auth.getUser().then(async ({ data: { user: usr } }) => {
      setAuthed(!!usr)
      if (!usr) { setLoading(false); return }
      // Inscriptions : la plus récente d'abord, 100 par page (bouton « plus anciennes » sous la liste).
      const [{ data: attrs }, r] = await Promise.all([
        supabase.from('signup_attributions').select('*').order('created_at', { ascending: false }).limit(100),
        fetchEvents({ user: u || undefined }),
      ])
      if (r.error) setErr(r.error)
      const a = (attrs as Attribution[]) ?? []
      setAttributions(a); setEvents(r.rows); setNext(r.next)
      setProfiles(await fetchProfilesFor<Profile>(supabase, [...r.rows.map(e => e.user_id), ...a.map(x => x.user_id)].filter(Boolean) as string[], COLS, {}))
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

  // Sessions groupees, la plus recente activite en tete.
  const sessions: Record<string, Ev[]> = {}
  events.forEach(e => { (sessions[e.session_id] ??= []).push(e) })
  const sessionList = Object.entries(sessions)
    .map(([sid, evs]) => ({ sid, evs: evs.slice().sort((a, b) => a.created_at.localeCompare(b.created_at)) }))
    .sort((a, b) => b.evs[b.evs.length - 1].created_at.localeCompare(a.evs[a.evs.length - 1].created_at))

  function nameFor(userId: string | null) {
    if (!userId) return null
    const p = profiles[userId]
    if (!p) return null
    return p.full_name?.trim() || [p.first_name, p.last_name].filter(Boolean).join(' ').trim() || null
  }

  return (
    <div style={{ minHeight: '100vh', background: '#F3F6F5', fontFamily: 'Inter, sans-serif' }}>
      <div style={{ padding: '28px 24px', maxWidth: 960, margin: '0 auto' }}>
        <a href="/admin" style={{ fontSize: 13, fontWeight: 700, color: '#4E6470', textDecoration: 'none' }}>← Retour à l'admin</a>
        <h1 style={{ fontFamily: 'Quicksand, sans-serif', fontWeight: 700, fontSize: 24, color: '#123644', marginTop: 10 }}>
          Mapping — inscriptions &amp; parcours testeurs
        </h1>
        <p style={{ fontSize: 13.5, color: '#4E6470', marginTop: 4 }}>
          Pour recouper : qui s'est inscrit, d'où, et ce qu'il a visité ensuite.
        </p>

        <div style={{ marginTop: 14, display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center', fontSize: 15 }}>
          <label>Du <input type="date" value={du} onChange={e => setDu(e.target.value)} style={{ minHeight: 44, fontSize: 15 }} /></label>
          <label>au <input type="date" value={au} onChange={e => setAu(e.target.value)} style={{ minHeight: 44, fontSize: 15 }} /></label>
          <input placeholder="Identifiant du compte (facultatif)" value={user} onChange={e => setUser(e.target.value)} style={{ minHeight: 44, fontSize: 15, flex: '1 1 220px' }} />
          <button type="button" disabled={busy} onClick={() => charger(null, true)} style={{ minHeight: 44, padding: '0 16px', fontSize: 15, fontWeight: 700 }}>Filtrer les parcours</button>
        </div>
        <p style={{ fontSize: 15, color: '#4E6470', marginTop: 8 }}>Heures de Paris. {events.length} événements chargés{next ? ' (plus anciens disponibles)' : ''}.</p>
        {err && <p role="alert" style={{ fontSize: 15, color: '#B42318' }}>{err}</p>}

        {/* --- Inscriptions --- */}
        <h2 style={{ fontFamily: 'Quicksand, sans-serif', fontWeight: 700, fontSize: 17, color: '#123644', marginTop: 30 }}>
          Inscriptions récentes <span style={{ color: '#4E6470', fontWeight: 600, fontSize: 13 }}>({attributions.length})</span>
        </h2>
        <div style={{ marginTop: 12, display: 'flex', flexDirection: 'column', gap: 8 }}>
          {attributions.length === 0 && <p style={{ fontSize: 13.5, color: '#4E6470' }}>Aucune inscription tracée pour l'instant.</p>}
          {attributions.map(a => {
            const p = profiles[a.user_id]
            const name = nameFor(a.user_id)
            return (
              <div key={a.user_id + a.created_at} style={{ background: '#fff', borderRadius: 12, padding: '12px 16px', display: 'flex', alignItems: 'center', gap: 14, flexWrap: 'wrap' }}>
                <span style={{ fontSize: 12, color: '#4E6470', minWidth: 100 }}>{fmt(a.created_at)}</span>
                <span style={{ fontSize: 13.5, fontWeight: 700, color: '#123644' }}>{name || 'Sans nom'}</span>
                <span style={{ fontSize: 11.5, fontWeight: 700, padding: '2px 9px', borderRadius: 999, background: p?.is_pro ? 'rgba(242,169,59,.15)' : 'rgba(18,179,156,.1)', color: p?.is_pro ? '#8a6520' : '#0B8374' }}>
                  {p?.is_pro ? 'Pro' : 'Particulier'}
                </span>
                <span style={{ fontSize: 12, color: '#4E6470', marginLeft: 'auto' }}>
                  {[a.utm_source, a.utm_medium, a.utm_content].filter(Boolean).join(' · ') || 'source directe'}
                </span>
              </div>
            )
          })}
        </div>

        {attrMore && attributions.length >= 100 && <button type="button" onClick={plusInscriptions} style={{ marginTop: 10, minHeight: 44, padding: '0 16px', fontSize: 15, fontWeight: 700 }}>Charger les inscriptions plus anciennes</button>}

        {/* --- Parcours --- */}
        <h2 style={{ fontFamily: 'Quicksand, sans-serif', fontWeight: 700, fontSize: 17, color: '#123644', marginTop: 34 }}>
          Parcours par session <span style={{ color: '#4E6470', fontWeight: 600, fontSize: 13 }}>({sessionList.length})</span>
        </h2>
        <p style={{ fontSize: 12.5, color: '#4E6470', marginTop: 2 }}>Une session = un navigateur. Un même testeur peut apparaître deux fois (mobile + desktop).</p>
        <div style={{ marginTop: 12, display: 'flex', flexDirection: 'column', gap: 10 }}>
          {sessionList.length === 0 && <p style={{ fontSize: 13.5, color: '#4E6470' }}>Aucun événement pour l'instant.</p>}
          {sessionList.map(({ sid, evs }) => {
            const uid = evs.find(e => e.user_id)?.user_id ?? null
            const name = nameFor(uid)
            return (
              <div key={sid} style={{ background: '#fff', borderRadius: 12, padding: '12px 16px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 8, flexWrap: 'wrap' }}>
                  <span style={{ fontSize: 13, fontWeight: 700, color: '#123644' }}>{name || `Session ${sid.slice(0, 8)}`}</span>
                  <span style={{ fontSize: 11.5, color: '#4E6470' }}>{evs.length} action{evs.length > 1 ? 's' : ''} · {fmt(evs[0].created_at)} → {fmt(evs[evs.length - 1].created_at)}</span>
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                  {evs.filter(e => e.event_type !== 'feedback_note').map(e => (
                    <span key={e.id} title={fmt(e.created_at)}
                      style={{ fontSize: 11.5, fontWeight: 600, padding: '4px 10px', borderRadius: 999, background: e.event_type === 'page_view' ? '#F3F6F5' : 'rgba(18,179,156,.1)', color: e.event_type === 'page_view' ? '#4E6470' : '#0B8374' }}>
                      {e.event_type === 'page_view' ? (e.path || '/') : e.event_type}
                    </span>
                  ))}
                </div>
                {evs.filter(e => e.event_type === 'feedback_note').map(e => (
                  <div key={e.id} style={{ marginTop: 8, padding: '10px 12px', borderRadius: 10, background: 'rgba(242,169,59,.1)', borderLeft: '3px solid #F2A93B' }}>
                    <div style={{ fontSize: 13, color: '#123644', fontStyle: 'italic' }}>« {e.metadata?.text || '(vide)'} »</div>
                    <div style={{ fontSize: 11, color: '#4E6470', marginTop: 3 }}>sur {e.path || '/'} · {fmt(e.created_at)}</div>
                  </div>
                ))}
              </div>
            )
          })}
        </div>
        {next && <button type="button" disabled={busy} onClick={() => charger(next, false)} style={{ marginTop: 14, minHeight: 44, padding: '0 16px', fontSize: 15, fontWeight: 700 }}>{busy ? 'Chargement…' : 'Charger les événements plus anciens'}</button>}
      </div>
    </div>
  )
}
