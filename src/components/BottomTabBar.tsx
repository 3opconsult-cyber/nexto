"use client"
import { useRouter, usePathname } from 'next/navigation'
import { useEffect, useState } from 'react'
import { readMode, type Mode } from '@/lib/mode'
import { useUnreadTotal } from '@/lib/unread'
import UnreadBadge from '@/components/UnreadBadge'
import { useTodayMission } from '@/lib/todayMission'
import { useRatePrompt } from '@/lib/ratePrompt'
import { usePendingBookings, deadlineLeft } from '@/lib/booking'

// Barre d'onglets mobile. Suit le mode courant (particulier / prestataire, cf. lib/mode.ts) :
// en mode pro, « Carte » mène aux demandes autour de soi (/pro/carte), jamais à la carte client.
// La carte client (/map) affiche toujours la barre du client, même si le dernier espace utilisé était Prestataire (8/12).
const PRO_ROUTE = /^\/(pro\/(carte|dashboard|documents|onboarding|attente|annonce|tarifs|revenus|paiements|disponibilites)|missions)(\/|$)/

const ICONS: Record<string, JSX.Element> = {
  map: <><path d="M9 4L3 6v14l6-2 6 2 6-2V4l-6 2-6-2z" /><path d="M9 4v14M15 6v14" /></>,
  msg: <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />,
  ag: <><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M3 9h18M8 3v4M16 3v4" /></>,
  prof: <><circle cx="12" cy="8" r="4" /><path d="M4 21a8 8 0 0 1 16 0" /></>,
  ent: <><path d="M3 21V9l9-6 9 6v12" /><path d="M9 21v-6h6v6" /></>,
  mis: <><rect x="5" y="3" width="14" height="18" rx="2" /><path d="M9 8h6M9 12h6M9 16h3" /></>,
}

export default function BottomTabBar() {
  const router = useRouter()
  const pathname = usePathname() || ''
  const [mode, setMode] = useState<Mode>('particulier')

  useEffect(() => {
    const sync = () => setMode(PRO_ROUTE.test(pathname) ? 'pro' : (pathname === '/map' || pathname.startsWith('/map/') || pathname.startsWith('/client/profil')) ? 'particulier' : readMode())
    sync()
    window.addEventListener('ping-mode', sync)
    window.addEventListener('storage', sync)
    return () => { window.removeEventListener('ping-mode', sync); window.removeEventListener('storage', sync) }
  }, [pathname])

  const unread = useUnreadTotal(mode, pathname)
  // Accès rapide « Mission du jour » (audit 18/11) : bouton rond central, seulement quand une mission confirmée
  // est en cours ou prévue aujourd'hui (à partir de 2 h avant). Pastille rouge : le client doit confirmer.
  const today = useTodayMission(mode, pathname)
  const isPro = mode === 'pro'
  // Couleurs de la maquette : onglet actif teal foncé (client) ou or foncé (prestataire), contraste AA ;
  // bouton rond « Mission » en dégradé teal foncé (client) ou or (prestataire).
  const accent = isPro ? '#8A6520' : '#0B8374'
  const missionBg = isPro ? '#F2A93B' : 'linear-gradient(160deg,#0B8374,#08695D)'
  const tabs = isPro ? [
    // Barre du pro (30/11, Romain) : Carte · [Scanner] · Agenda. Plus d'Accueil (le menu latéral y mène) ni de
    // Messages (non-lus affichés sur Agenda) ; Missions, litiges et le reste sont dans Mon entreprise.
    { label: 'Carte', path: '/pro/carte', icon: 'map' },
    { label: 'Agenda', path: '/agenda', icon: 'ag' },
  ] : [
    { label: 'Carte', path: '/map', icon: 'map' },
    { label: 'Messages', path: '/messages', icon: 'msg' },
    { label: 'Agenda', path: '/agenda', icon: 'ag' },
    { label: 'Profil', path: '/client/profil', icon: 'prof' },
  ]
  // Bouton vert central du pro : toujours présent. Mission du jour -> son écran (scanner le QR, saisir le code,
  // valider) ; en route ou sur place, le scanner s'ouvre d'emblée. Sans mission du jour -> Missions, avec le mot
  // « Aucune mission aujourd'hui ».
  const proCentre = isPro ? (
    today
      ? { href: `/mission/${today.id}/jour${today.en_route_at || today.arrived_at ? '?scan' : ''}`, label: 'Scanner', aria: today.urgent ? 'Mission du jour : scanner le QR code, saisir le code, valider. Action attendue' : 'Mission du jour : scanner le QR code, saisir le code, valider' }
      : { href: '/missions?aucune', label: 'Scanner', aria: 'Aucune mission aujourd’hui : voir mes missions' }
  ) : null

  // Action attendue (audit ergonomie 19/11, correction 14) : en plus de la pastille rouge sur « Mission », un
  // bandeau d'un appui au-dessus de la barre, sur tous les écrans sauf la mission elle-même (carte comprise) :
  // le client voit que la photo d'arrivée l'attend ou que son code de fin est demandé, sans ouvrir Messages.
  const onMission = !!today && pathname.startsWith(`/mission/${today.id}`)
  // Côté prestataire (correction 8 du 19/11 bis) : le code du client est arrivé, sur la carte des demandes
  // comme ailleurs ; l'écran Mission du jour pose alors le champ du code juste au-dessus de « Clôturer ».
  const callText = today?.urgent && !onMission
    ? isPro
      ? today.action === 'fin' ? 'Code de fin reçu : clôturez la mission' : 'Code d’arrivée reçu : validez votre arrivée'
      : today.action === 'fin' ? 'Votre prestataire demande votre code de fin' : 'Votre prestataire est arrivé : confirmez'
    : null
  // Réservation directe à accepter (migration 052) : « Nouvelle réservation : accepter » en un appui, jusqu'à la
  // réponse du prestataire, sauf sur la conversation de cette réservation (la carte Accepter / Refuser y est).
  const bookings = usePendingBookings(isPro, pathname)
  // Jamais par-dessus la zone de saisie d'une conversation (audit 21/11 : le bandeau cachait le bouton Envoyer).
  const inChat = /^\/mission\/[^/]+\/chat/.test(pathname)
  // Sur Mon entreprise, l'encart « Commandes en cours » dit déjà « À accepter » : le bandeau doublonnerait et recouvrirait le bas de l'écran.
  const onDashboard = pathname.startsWith('/pro/dashboard')
  const nextBooking = !callText && !inChat && !onDashboard ? bookings.find(b => !pathname.startsWith(`/mission/${b.id}`)) ?? null : null
  // Après la fin d'une mission (correction 14) : « Notez … » ouvre l'avis en un appui, une fois par mission.
  const [rate, rateDone] = useRatePrompt(mode, pathname)
  const rateShown = !callText && !nextBooking && !inChat && !!rate && !pathname.startsWith(`/mission/${rate.id}`)

  // Un bandeau posé au-dessus de la barre (48 px + 8 px de marge) ne doit jamais recouvrir les boutons collants
  // des écrans (« Contacter », « Envoyer », « Réserver ») : --banner-h s'ajoute à --tabbar-h (globals.css).
  // Prestataire, intervention en cours : bandeau vert discret « durée, Terminer » sur les autres écrans (jamais dans la
  // conversation, où la barre « Intervention en cours » existe déjà, ni sur la mission elle-même), après les autres bandeaux.
  const [tick, setTick] = useState(() => Date.now())
  const runningShown = isPro && !!today?.arrived_at && !onMission && !inChat && !callText && !nextBooking && !rateShown
  useEffect(() => {
    if (!runningShown) return
    const id = setInterval(() => setTick(Date.now()), 30000)
    return () => clearInterval(id)
  }, [runningShown])
  const runningMin = today?.arrived_at ? Math.max(0, Math.floor((tick - new Date(today.arrived_at).getTime()) / 60000)) : 0
  const bannerShown = !!(callText || nextBooking || rateShown || runningShown)
  useEffect(() => {
    const root = document.documentElement
    root.style.setProperty('--banner-h', bannerShown ? '56px' : '0px')
    return () => { root.style.setProperty('--banner-h', '0px') }
  }, [bannerShown])

  return (
    <div className="app-bottom-bar" style={{ position: 'fixed', left: 0, right: 0, bottom: 0, zIndex: 1500, display: 'flex', flexDirection: 'column', alignItems: 'center', pointerEvents: 'none' }}>
      {callText && today && (
        <button type="button" onClick={() => router.push(`/mission/${today.id}/jour`)}
          style={{ pointerEvents: 'auto', width: 'calc(100% - 24px)', maxWidth: 456, minHeight: 48, marginBottom: 8, display: 'flex', alignItems: 'center', gap: 10, padding: '0 14px', border: 'none', borderRadius: 14, background: '#B3402F', color: '#fff', fontFamily: 'Quicksand, sans-serif', fontWeight: 700, fontSize: 15, textAlign: 'left', cursor: 'pointer', boxShadow: '0 8px 20px rgba(179,64,47,.3)' }}>
          <span aria-hidden style={{ width: 9, height: 9, borderRadius: '50%', background: '#fff', flexShrink: 0 }} />
          <span role="status" style={{ flex: 1, minWidth: 0 }}>{callText}</span>
          <svg aria-hidden width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.4}><path d="M9 6l6 6-6 6" /></svg>
        </button>
      )}
      {nextBooking && (
        <button type="button" onClick={() => router.push(`/mission/${nextBooking.id}/chat`)}
          style={{ pointerEvents: 'auto', width: 'calc(100% - 24px)', maxWidth: 456, minHeight: 48, marginBottom: 8, display: 'flex', alignItems: 'center', gap: 10, padding: '0 14px', border: 'none', borderRadius: 14, background: '#8A6520', color: '#fff', fontFamily: 'Quicksand, sans-serif', fontWeight: 700, fontSize: 15, textAlign: 'left', cursor: 'pointer', boxShadow: '0 8px 20px rgba(138,101,32,.3)' }}>
          <span aria-hidden style={{ width: 9, height: 9, borderRadius: '50%', background: '#fff', flexShrink: 0 }} />
          <span role="status" style={{ flex: 1, minWidth: 0 }}>
            {bookings.length > 1 ? `${bookings.length} nouvelles réservations : accepter` : 'Nouvelle réservation : accepter'}
            <span style={{ fontWeight: 600, opacity: .9 }}> · encore {deadlineLeft(nextBooking.accept_deadline)}</span>
          </span>
          <svg aria-hidden width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.4}><path d="M9 6l6 6-6 6" /></svg>
        </button>
      )}
      {rateShown && rate && (
        <div style={{ pointerEvents: 'auto', width: 'calc(100% - 24px)', maxWidth: 456, minHeight: 48, marginBottom: 8, display: 'flex', alignItems: 'stretch', borderRadius: 14, background: '#0B8374', color: '#fff', boxShadow: '0 8px 20px rgba(11,131,116,.3)', overflow: 'hidden' }}>
          <button type="button" onClick={() => { rateDone('open'); router.push(`/mission/${rate.id}/chat?avis`) }}
            style={{ flex: 1, minWidth: 0, minHeight: 48, display: 'flex', alignItems: 'center', gap: 10, padding: '0 6px 0 14px', border: 'none', background: 'none', color: '#fff', fontFamily: 'Quicksand, sans-serif', fontWeight: 700, fontSize: 15, textAlign: 'left', cursor: 'pointer' }}>
            <svg aria-hidden width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.2} style={{ flexShrink: 0 }}><path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z" /></svg>
            <span role="status" style={{ flex: 1, minWidth: 0 }}>Notez {rate.name} · mission terminée</span>
            <svg aria-hidden width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.4}><path d="M9 6l6 6-6 6" /></svg>
          </button>
          <button type="button" aria-label="Plus tard" onClick={() => rateDone('close')}
            style={{ flex: '0 0 auto', width: 44, minHeight: 48, border: 'none', borderLeft: '1px solid rgba(255,255,255,.25)', background: 'none', color: '#fff', cursor: 'pointer', display: 'grid', placeItems: 'center' }}>
            <svg aria-hidden width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.4}><path d="M6 6l12 12M18 6L6 18" /></svg>
          </button>
        </div>
      )}
      {runningShown && today && (
        <button type="button" onClick={() => router.push(`/mission/${today.id}/jour?scan`)}
          style={{ pointerEvents: 'auto', width: 'calc(100% - 24px)', maxWidth: 456, minHeight: 48, marginBottom: 8, display: 'flex', alignItems: 'center', gap: 10, padding: '0 14px', border: 'none', borderRadius: 14, background: '#0B8374', color: '#fff', fontFamily: 'Quicksand, sans-serif', fontWeight: 700, fontSize: 15, textAlign: 'left', cursor: 'pointer', boxShadow: '0 8px 20px rgba(11,131,116,.3)' }}>
          <span aria-hidden style={{ width: 9, height: 9, borderRadius: '50%', background: '#2FD06E', flexShrink: 0 }} />
          <span role="status" style={{ flex: 1, minWidth: 0 }}>Intervention en cours · {runningMin >= 60 ? `${Math.floor(runningMin / 60)} h ${String(runningMin % 60).padStart(2, '0')}` : `${runningMin} min`}</span>
          <span style={{ whiteSpace: 'nowrap' }}>Terminer ›</span>
        </button>
      )}
      <div style={{ pointerEvents: 'auto', width: '100%', maxWidth: 480, display: 'flex', background: '#fff', borderTop: '1px solid #DCE5E3', boxShadow: '0 -4px 16px rgba(18,54,68,.06)', paddingBottom: 'env(safe-area-inset-bottom, 0px)' }}>
        {tabs.map((t, i) => {
          // Client : bouton rond « Mission » seulement quand il y a une mission du jour (inchangé).
          const missionBtn = !isPro && i === 2 && today ? (
            <button key="mission" onClick={() => router.push(`/mission/${today.id}/jour`)} aria-label={today.urgent ? 'Mission du jour, action attendue' : 'Mission du jour'}
              style={{ flex: 1, minWidth: 0, border: 'none', background: 'none', padding: '0 0 8px', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 3, color: '#123644', cursor: 'pointer' }}>
              <span style={{ position: 'relative', width: 46, height: 46, marginTop: -16, borderRadius: '50%', background: missionBg, color: '#fff', display: 'grid', placeItems: 'center', boxShadow: '0 6px 14px rgba(18,179,156,.4)', border: '2.5px solid #fff' }}>
                <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="3" y="3" width="7" height="7" rx="1" /><rect x="14" y="3" width="7" height="7" rx="1" /><rect x="3" y="14" width="7" height="7" rx="1" /><path d="M14 14h3v3h-3zM20 14v.01M14 20h.01M17 20h4v-3" /></svg>
                {today.urgent && <span aria-label="Action attendue" style={{ position: 'absolute', top: -2, right: -2, width: 13, height: 13, borderRadius: '50%', background: '#B3402F', border: '2px solid #fff' }} />}
              </span>
              <span style={{ fontSize: 'clamp(11px, 3.5vw, 15px)', whiteSpace: 'nowrap', maxWidth: '100%', overflow: 'hidden', textOverflow: 'clip', fontWeight: 700 }}>Mission</span>
            </button>
          ) : null
          // Pro : bouton vert central toujours présent, vert PING (pas l'or du mode), 52 px.
          const proBtn = isPro && i === 1 && proCentre ? (
            <button key="centre" type="button" onClick={() => router.push(proCentre.href)} aria-label={proCentre.aria}
              style={{ flex: 1, minWidth: 0, minHeight: 44, border: 'none', background: 'none', padding: '0 0 8px', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 3, color: '#123644', cursor: 'pointer' }}>
              <span style={{ position: 'relative', width: 52, height: 52, marginTop: -18, borderRadius: '50%', background: 'linear-gradient(160deg,#0B8374,#08695D)', color: '#fff', display: 'grid', placeItems: 'center', boxShadow: '0 6px 14px rgba(11,131,116,.4)', border: '3px solid #fff' }}>
                <svg aria-hidden width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M4 8V6a2 2 0 0 1 2-2h2M16 4h2a2 2 0 0 1 2 2v2M20 16v2a2 2 0 0 1-2 2h-2M8 20H6a2 2 0 0 1-2-2v-2" /><rect x="8" y="8" width="3.2" height="3.2" rx=".6" /><rect x="12.8" y="8" width="3.2" height="3.2" rx=".6" /><rect x="8" y="12.8" width="3.2" height="3.2" rx=".6" /><path d="M13 13h3v3" /></svg>
                {today?.urgent && <span aria-label="Action attendue" style={{ position: 'absolute', top: -2, right: -2, width: 14, height: 14, borderRadius: '50%', background: '#B3402F', border: '2px solid #fff' }} />}
              </span>
              <span style={{ fontSize: 'clamp(11px, 3.5vw, 15px)', whiteSpace: 'nowrap', maxWidth: '100%', overflow: 'hidden', textOverflow: 'clip', fontWeight: 700, color: '#0B8374' }}>{proCentre.label}</span>
            </button>
          ) : null
          const on = pathname === t.path || pathname.startsWith(t.path + '/')
          return [missionBtn, proBtn, (
            <button key={t.path} onClick={() => router.push(t.path)} aria-current={on ? 'page' : undefined}
              style={{ flex: 1, minWidth: 0, minHeight: 44, border: 'none', background: 'none', padding: '10px 0 8px', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 3, color: on ? accent : '#4E6470', cursor: 'pointer' }}>
              <span style={{ position: 'relative', display: 'inline-flex' }}>
                <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">{ICONS[t.icon]}</svg>
                {(t.icon === 'msg' || (isPro && t.icon === 'ag')) && <UnreadBadge n={unread} absolute />}
              </span>
              <span style={{ fontSize: 'clamp(11px, 3.5vw, 15px)', whiteSpace: 'nowrap', maxWidth: '100%', overflow: 'hidden', textOverflow: 'clip', fontWeight: 700 }}>{t.label}</span>
            </button>
          )]
        })}
      </div>
    </div>
  )
}
