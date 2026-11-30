"use client"
import NavDrawer from '@/components/NavDrawer'
import '../aere.css'
import '../aere-pro.css'
import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { readScreenCache } from '@/lib/screenCache'
import { AGENDA_CACHE, loadAgendaSnap, type AgendaCache } from '@/lib/agendaLoader'
import { UPCOMING, DONE, txDate } from '@/lib/agenda'
import { isTodayMission } from '@/lib/todayMission'
import { dayLabel, hhmm } from '@/lib/slots'
import { bookingPending, bookingEnded, bookingLapsed, expireBookings } from '@/lib/booking'
import BookingCard from '@/components/BookingCard'

/**
 * « Missions » du prestataire (29/11) : un onglet, trois vues, En cours · À venir · Terminées. Mêmes données et
 * mêmes règles de tri que l'Agenda (agenda/page.tsx, agendaLoader) : rien n'est recalculé autrement, seule la
 * présentation change. Toucher une mission ouvre sa fiche (/commande, ou /terminee si elle est finie) ; le Chat est
 * un bouton à part, toujours visible. Le client ne passe pas ici : sa barre du bas ne change pas.
 */
type Vue = 'cours' | 'avenir' | 'terminees'
const VUES: [Vue, string][] = [['cours', 'En cours'], ['avenir', 'À venir'], ['terminees', 'Terminées']]
const SLUG: Record<string, Vue> = { cours: 'cours', avenir: 'avenir', terminees: 'terminees' }
const TRAD: Record<string, string> = { menage: 'Ménage', repassage: 'Repassage', nettoyage: 'Nettoyage', vitres: 'Vitres' }
const eur = (c?: number | null) => c != null ? `${(c / 100).toFixed(2).replace('.', ',')} €` : ''

const ChatIcon = () => <svg aria-hidden width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" /></svg>
const ScanIcon = () => <svg aria-hidden width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"><path d="M4 8V6a2 2 0 0 1 2-2h2M16 4h2a2 2 0 0 1 2 2v2M20 16v2a2 2 0 0 1-2 2h-2M8 20H6a2 2 0 0 1-2-2v-2" /><path d="M8 12h8" /></svg>
const Chevron = () => <svg aria-hidden width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#4E6470" strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round"><path d="M9 6l6 6-6 6" /></svg>

export default function MissionsPage() {
  const router = useRouter()
  const [snap, setSnap] = useState<AgendaCache | null>(null)
  const [uid, setUid] = useState('')
  const [loading, setLoading] = useState(true)
  const [vue, setVue] = useState<Vue>('cours')
  const [aucune, setAucune] = useState(false)
  const [showStale, setShowStale] = useState(false)
  const [shown, setShown] = useState(10)

  // Vue demandée par l'URL (?vue=terminees), sinon « En cours ». ?aucune : arrivée par le bouton vert sans mission du jour.
  useEffect(() => {
    try {
      const q = new URLSearchParams(window.location.search)
      const v = SLUG[q.get('vue') || '']
      if (v) setVue(v)
      if (q.has('aucune')) setAucune(true)
    } catch { /* URL illisible : vue par défaut */ }
  }, [])

  useEffect(() => {
    const supabase = createClient()
    let alive = true
    ;(async () => {
      const { data: { session } } = await supabase.auth.getSession()
      const user = session?.user
      if (!user) { router.push('/auth/login'); return }
      setUid(user.id)
      const c = readScreenCache<AgendaCache>(AGENDA_CACHE, user.id)
      if (c) { setSnap(c); setLoading(false) }
      try {
        await expireBookings(supabase, user.id)
        const next = await loadAgendaSnap(supabase, user.id)
        if (alive) setSnap(next)
      } catch { /* réseau : on garde le dernier état connu */ }
      if (alive) setLoading(false)
    })()
    return () => { alive = false }
  }, [router])

  // Mêmes filtres que l'Agenda en mode pro : les missions où l'on est prestataire.
  const mine = (snap?.txs ?? []).filter(t => t.seller_id === uid && t.buyer_id !== t.seller_id)
  const names = snap?.names ?? {}
  const rated = new Set(snap?.rated ?? [])
  const upcoming = mine.filter(t => UPCOMING.includes(t.status) && t.price_confirmed && !bookingLapsed(t))
    .sort((a, b) => (a.scheduled_at ? 0 : 1) - (b.scheduled_at ? 0 : 1) || txDate(a).getTime() - txDate(b).getTime())
  const nowMs = Date.now()
  const isStale = (t: any) => !isTodayMission(t) && (!!t.arrived_at || (!!t.scheduled_at && new Date(t.scheduled_at).getTime() < nowMs))
  const today = upcoming.filter(t => isTodayMission(t))
  const later = upcoming.filter(t => !isTodayMission(t) && !isStale(t))
  const stale = upcoming.filter(t => isStale(t)).sort((a, b) => txDate(b).getTime() - txDate(a).getTime())
  const doneTime = (t: any) => new Date(t.completed_at || t.scheduled_at || t.created_at).getTime()
  const done = [
    ...mine.filter(t => DONE.includes(t.status)).sort((a, b) => doneTime(b) - doneTime(a)),
    ...mine.filter(t => (t.status === 'cancelled' || bookingLapsed(t)) && t.price_confirmed).sort((a, b) => new Date(b.scheduled_at || b.created_at).getTime() - new Date(a.scheduled_at || a.created_at).getTime()),
  ]
  const counts: Record<Vue, number> = { cours: today.length, avenir: later.length, terminees: done.length }

  const badge = (t: any): { label: string; bg: string; fg: string } => {
    if (bookingLapsed(t) || t.booking_status === 'expiree') return { label: 'Expirée', bg: '#EEF2F1', fg: '#4E6470' }
    if (t.status === 'cancelled') return { label: t.booking_status === 'refusee' ? 'Refusée' : 'Annulée', bg: '#EEF2F1', fg: '#4E6470' }
    if (bookingPending(t)) return { label: 'À accepter', bg: '#FFF7ED', fg: '#8A6520' }
    if (DONE.includes(t.status)) return { label: 'Terminée', bg: 'rgba(18,179,156,.12)', fg: '#0B8374' }
    if (t.status === 'arrived') return { label: 'Sur place', bg: 'rgba(18,179,156,.12)', fg: '#0B8374' }
    if (t.en_route_at) return { label: 'En route', bg: 'rgba(47,208,110,.15)', fg: '#1a7a43' }
    return { label: 'Confirmée', bg: 'rgba(18,179,156,.12)', fg: '#0B8374' }
  }

  // Une mission = une carte : toucher la carte ouvre la fiche ; « Chat » (et « Scanner » le jour même) sont des boutons à part.
  const card = (t: any, opts: { scan?: boolean; muted?: boolean } = {}) => {
    const isDone = DONE.includes(t.status)
    const ended = t.status === 'cancelled' || bookingLapsed(t)
    const fiche = isDone ? `/mission/${t.id}/terminee` : `/mission/${t.id}/commande`
    const b = badge(t)
    const name = names[t.id] || 'Client'
    const service = t.requests?.category ? (TRAD[t.requests.category] || t.requests.category) : 'Mission'
    const iso = isDone ? (t.completed_at || t.scheduled_at || t.created_at) : (t.scheduled_at || t.created_at)
    const date = isDone || ended || !t.scheduled_at
      ? new Date(iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' })
      : `${dayLabel(t.scheduled_at)} · ${hhmm(t.scheduled_at)}`
    const pend = bookingPending(t) && !bookingLapsed(t)
    return (
      <div key={t.id} data-mission-card={t.id} style={{ background: '#fff', border: '1px solid #E7EDEB', borderRadius: 16, marginBottom: 12, opacity: opts.muted ? .8 : 1, overflow: 'hidden' }}>
        <div role="link" tabIndex={0} aria-label={`${name}, ${service}, ${b.label} : ouvrir la fiche`} onClick={() => router.push(fiche)}
          onKeyDown={e => { if (e.key === 'Enter') router.push(fiche) }}
          style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '16px 16px 12px', minHeight: 64, cursor: 'pointer' }}>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontFamily: 'Quicksand, sans-serif', fontWeight: 700, fontSize: 17, lineHeight: 1.35, color: '#123644' }}>{name} · {service}</div>
            <div style={{ fontSize: 15, lineHeight: 1.5, color: '#4E6470', marginTop: 2 }}>{date}{t.subtotal_cents ? ` · ${eur(t.subtotal_cents)}` : ''}</div>
          </div>
          <span style={{ fontSize: 14, fontWeight: 700, padding: '3px 10px', borderRadius: 999, background: b.bg, color: b.fg, flexShrink: 0 }}>{b.label}</span>
          <Chevron />
        </div>
        {pend && (
          <div style={{ padding: '0 16px 12px' }}>
            <BookingCard tx={t} userId={uid} counterpart={names[t.id]} compact
              onChange={patch => setSnap(s => s ? { ...s, txs: s.txs.map(x => x.id === t.id ? { ...x, ...patch } : x) } : s)} />
          </div>
        )}
        {!ended && (
          <div style={{ display: 'flex', gap: 8, padding: '0 16px 16px' }}>
            <button type="button" onClick={() => router.push(`/mission/${t.id}/chat`)}
              style={{ flex: 1, minHeight: 48, borderRadius: 14, border: 'none', background: '#0B8374', color: '#fff', fontFamily: 'Quicksand, sans-serif', fontWeight: 700, fontSize: 16, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
              <ChatIcon />Chat
            </button>
            {opts.scan && (
              <button type="button" onClick={() => router.push(`/mission/${t.id}/jour`)}
                style={{ flex: 1, minHeight: 48, borderRadius: 14, border: '1.5px solid #0B8374', background: '#fff', color: '#0B8374', fontFamily: 'Quicksand, sans-serif', fontWeight: 700, fontSize: 16, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
                <ScanIcon />QR et code
              </button>
            )}
            {isDone && !rated.has(t.id) && (
              <button type="button" onClick={() => router.push(`/mission/${t.id}/chat?avis`)}
                style={{ flex: 1, minHeight: 48, borderRadius: 14, border: '1.5px solid #0B8374', background: '#fff', color: '#0B8374', fontFamily: 'Quicksand, sans-serif', fontWeight: 700, fontSize: 16, cursor: 'pointer' }}>
                Noter le client
              </button>
            )}
          </div>
        )}
      </div>
    )
  }

  const empty = (icon: React.ReactNode, title: string, text: string, cta?: [string, string]) => (
    <div style={{ textAlign: 'center', padding: '36px 16px' }}>
      <span aria-hidden style={{ width: 64, height: 64, borderRadius: '50%', background: 'rgba(18,179,156,.12)', color: '#0B8374', display: 'inline-grid', placeItems: 'center' }}>
        <svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">{icon}</svg>
      </span>
      <div style={{ fontFamily: 'Quicksand, sans-serif', fontWeight: 700, fontSize: 18, color: '#123644', marginTop: 14 }}>{title}</div>
      <p style={{ fontSize: 16, lineHeight: 1.55, color: '#4E6470', margin: '6px 0 0' }}>{text}</p>
      {cta && <button type="button" onClick={() => router.push(cta[1])} style={{ marginTop: 16, minHeight: 48, padding: '0 22px', borderRadius: 14, border: 'none', background: '#0B8374', color: '#fff', fontFamily: 'Quicksand, sans-serif', fontWeight: 700, fontSize: 16, cursor: 'pointer' }}>{cta[0]}</button>}
    </div>
  )

  return (
    <div className="aere aere-pro" style={{ minHeight: '100vh', background: '#F3F6F5', fontFamily: 'Inter, sans-serif', paddingBottom: 100 }}>
      <div style={{ padding: '0 16px', minHeight: 56, background: '#123644', display: 'flex', alignItems: 'center', gap: 12 }}>
        {/* Menu (30/11) : la barre du bas n'a plus « Accueil » ; on rejoint Mon entreprise par le menu. */}
        <NavDrawer />
        <h1 style={{ margin: 0, fontFamily: 'Quicksand, sans-serif', fontWeight: 700, fontSize: 20, color: '#fff' }}>Missions</h1>
      </div>
      <div style={{ padding: '16px 16px 0', maxWidth: 560, margin: '0 auto' }}>
        {aucune && !today.length && (
          <div role="status" style={{ display: 'flex', alignItems: 'center', gap: 12, background: '#FFF7ED', borderRadius: 14, padding: '12px 14px', marginBottom: 14, fontSize: 16, fontWeight: 700, color: '#7A5717' }}>
            <svg aria-hidden width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round"><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></svg>
            Aucune mission aujourd’hui
          </div>
        )}
        <div role="tablist" aria-label="Missions" style={{ display: 'flex', background: '#E7EDEB', borderRadius: 14, padding: 3, gap: 2, marginBottom: 16 }}>
          {VUES.map(([k, label]) => (
            <button key={k} type="button" role="tab" aria-selected={vue === k} onClick={() => { setVue(k); setShown(10) }}
              style={{ flex: 1, minHeight: 48, border: 'none', borderRadius: 12, background: vue === k ? '#fff' : 'transparent', boxShadow: vue === k ? '0 1px 4px rgba(18,54,68,.12)' : 'none', color: vue === k ? '#123644' : '#4E6470', fontFamily: 'Quicksand, sans-serif', fontWeight: 700, fontSize: 15, cursor: 'pointer', whiteSpace: 'nowrap' }}>
              {label}{counts[k] > 0 ? ` (${counts[k]})` : ''}
            </button>
          ))}
        </div>

        {loading && !snap && <div style={{ textAlign: 'center', padding: 30, color: '#4E6470', fontWeight: 600, fontSize: 15 }}>Chargement…</div>}

        {snap && vue === 'cours' && (
          <>
            {today.map(t => card(t, { scan: true }))}
            {stale.length > 0 && (
              <>
                <button type="button" onClick={() => setShowStale(v => !v)} aria-expanded={showStale}
                  style={{ display: 'flex', alignItems: 'center', gap: 8, width: '100%', minHeight: 48, textAlign: 'left', border: '1px dashed #DCE5E3', background: 'transparent', borderRadius: 14, padding: '10px 14px', marginBottom: 12, fontSize: 15, fontWeight: 600, color: '#4E6470', cursor: 'pointer', fontFamily: 'inherit' }}>
                  <span style={{ flex: 1 }}>{stale.length} mission{stale.length > 1 ? 's' : ''} passée{stale.length > 1 ? 's' : ''} sans clôture</span>
                  <svg aria-hidden width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.2} style={{ transform: showStale ? 'rotate(90deg)' : 'none' }}><path d="M9 6l6 6-6 6" /></svg>
                </button>
                {showStale && stale.map(t => card(t, { muted: true }))}
              </>
            )}
            {!today.length && !stale.length && empty(<><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>, 'Aucune mission en cours', 'Les missions du jour apparaissent ici, avec le QR code et le code à saisir chez le client.', ['Voir les missions à venir', '/missions?vue=avenir'])}
          </>
        )}

        {snap && vue === 'avenir' && (
          later.length ? later.map(t => card(t)) : empty(<><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M3 9h18M8 3v4M16 3v4" /></>, 'Rien de prévu pour l’instant', 'Publiez vos disponibilités pour être réservé en un clic.', ['Gérer mes disponibilités', '/pro/disponibilites'])
        )}

        {snap && vue === 'terminees' && (
          done.length ? (
            <>
              {done.slice(0, shown).map(t => card(t, { muted: !DONE.includes(t.status) }))}
              {done.length > shown && (
                <button type="button" onClick={() => setShown(n => n + 10)}
                  style={{ width: '100%', minHeight: 52, borderRadius: 14, border: '1.5px solid #12B39C', background: '#fff', color: '#0B8374', fontWeight: 700, fontSize: 16, cursor: 'pointer' }}>
                  Voir plus ({done.length - shown} autre{done.length - shown > 1 ? 's' : ''})
                </button>
              )}
            </>
          ) : empty(<path d="M20 6L9 17l-5-5" />, 'Aucune mission terminée', 'Vos missions terminées, leur facture et les avis apparaîtront ici.')
        )}
      </div>
    </div>
  )
}
