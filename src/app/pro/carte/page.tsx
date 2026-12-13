"use client"
import LiveZoneCard from '@/components/LiveZoneCard'
import { useState, useEffect, useCallback, useRef } from 'react'
import { useRouter } from 'next/navigation'
import dynamic from 'next/dynamic'
import { geocodeAddress } from '@/lib/geocode'
import LocationAsk, { MyPositionRow } from '@/components/LocationAsk'
import SessionBadge from '@/components/SessionBadge'
import VisibilitySwitch, { useVisibility } from '@/components/VisibilitySwitch'
import { usePingFeedback } from '@/lib/pingFeedback'
import { useInitialPosition, fetchProfileCenter } from '@/lib/location'
import ModeSwitchPill from '@/components/ModeSwitchPill'
import NavDrawer from '@/components/NavDrawer'
import { requestDetailRows, FREQ_LABEL } from '@/components/RequestDetails'
import { Ic, svcIconKey } from '@/components/PingIcons'
import { useUnreadTotal } from '@/lib/unread'
import { addressUsable, maskAddress } from '@/lib/address'
import { fetchRequestsNearby, respondToRequest, fetchRequestClientStats, type RequestNearby } from '@/lib/services'
import { TRADES } from '@/lib/trades'
import { fetchProTrades, proRadiusKm, proRequestMatches } from '@/lib/proNearby'
import MapScopeBar from '@/components/MapScopeBar'
import { DEFAULT_RADIUS_M, radiusLabel, readRadiusM, saveRadiusM } from '@/lib/proximity'
import { createClient } from '@/lib/supabase/client'
import Avatar from '@/components/Avatar'
import { readScreenCache, writeScreenCache, sessionUserId } from '@/lib/screenCache'
import { FALLBACK_POS, isFallbackPos, PRO_CARTE_CACHE, fetchCarteMissions, fetchCarteSent, fetchCarteDone, type CarteCache } from '@/lib/carteLoaders'
import MapSheet, { SHEET_H, SHEET_LIFT, SheetFeedbackRow, sheetPx, useSheetSnap } from '@/components/MapSheet'
import { useFeedbackBubbleSlot, useIsDesktop, useElementHeight, useBannerH } from '@/lib/mapChrome'

const LiveMap = dynamic(() => import('@/components/LiveMap'), { ssr: false })

function distanceTxt(m: number) {
  return m < 1000 ? `${Math.round(m)} m` : `${(m / 1000).toFixed(1).replace(".", ",")} km`
}
function agoTxt(iso: string) {
  const min = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000))
  if (min < 1) return "à l'instant"
  if (min < 60) return `il y a ${min} min`
  const h = Math.round(min / 60)
  if (h < 24) return `il y a ${h} h`
  return `il y a ${Math.round(h / 24)} j`
}
function UrgentTag() {
  return <span className="mq-tag urg" style={{ marginRight: 6, verticalAlign: 1 }}>Urgent</span>
}
function budgetTxt(cents: number | null) {
  return cents ? `${Math.round(cents / 100)} €` : 'Prix à fixer'
}
function budgetRangeTxt(r: RequestNearby) {
  if (r.budget_min_cents || r.budget_max_cents) {
    const min = r.budget_min_cents ? `${Math.round(r.budget_min_cents / 100)} €` : null
    const max = r.budget_max_cents ? `${Math.round(r.budget_max_cents / 100)} €` : null
    // Fourchette compacte comme la maquette : « 80 – 120 € ».
    if (min && max) return min === max ? max : `${Math.round(r.budget_min_cents! / 100)} – ${max}`
    return min || max || 'Prix à fixer'
  }
  return budgetTxt(r.budget_cents)
}
const SLOT_LABELS: Record<string, string> = { matin: 'Matin', 'apres-midi': 'Après-midi', soir: 'Soir' }
// Repli de position (Grasse) ; tant que la carte n'a que ce repli, le centre de la dernière lecture sert.
// Dernière liste connue (audit ergonomie 19/11 bis, correction 1) : affichée dès l'ouverture, puis
// remplacée par la lecture fraîche. Cache de l'onglet lié au compte, rempli aussi dès la connexion
// (19/11 ter, correction 2 : src/lib/carteLoaders.ts).

export default function ProCartePage() {
  const router = useRouter()
  const unread = useUnreadTotal('pro', 'pro-carte')
  // Position : expliquée avant la fenêtre du navigateur (LocationAsk), repli Grasse.
  // Position déclarée du prestataire (onboarding) avant toute fenêtre ; encart non bloquant sinon.
  const { pos: userPos, ask: askLoc, dismiss: dismissLoc, choose: chooseLoc, locate, source: posSource, accuracyM: posAccuracy, gps: gpsPos } = useInitialPosition(FALLBACK_POS, 'pro')
  const [allReqs, setAllReqs] = useState<RequestNearby[]>([])
  // boot : compte lu dans la session locale et cache appliqué (quelques ms) ; loaded : une liste
  // (cache ou lecture) est affichée, « 0 demande » ne s'écrit plus pendant la première lecture.
  const [boot, setBoot] = useState(false)
  const [loaded, setLoaded] = useState(false)
  const [cacheCenter, setCacheCenter] = useState<{ lat: number; lng: number } | null>(null)
  const [recenterTick, setRecenterTick] = useState(0)
  const [available, setAvailable] = useState(true)
  const [proId, setProId] = useState<string | null>(null)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  // Fiche de la demande (9/12, Romain) : présentée comme une fiche de prestataire ; détail replié par défaut.
  const [reqMore, setReqMore] = useState(false)
  const [clientStats, setClientStats] = useState<{ rating: number | null; reviews: number; done: number; contacts?: number; max?: number } | null>(null)
  const [clientPhoto, setClientPhoto] = useState<string | null>(null) // photo du client (13/12, Romain), jamais son nom complet
  useEffect(() => {
    setReqMore(false); setClientStats(null); setClientPhoto(null)
    if (!selectedId) return
    let off = false
    fetchRequestClientStats(selectedId).then(s => { if (!off) setClientStats(s) })
    createClient().rpc('request_client_avatar', { p_request: selectedId }).then(({ data }) => { if (!off && typeof data === 'string') setClientPhoto(data) })
    return () => { off = true }
  }, [selectedId])
  const [sending, setSending] = useState(false)
  // Deux vues de la carte : les demandes ouvertes autour de soi, ou ses propres interventions
  // confirmées (adresse connue, le tarif est validé).
  const [view, setView] = useState<'demandes' | 'interventions'>('demandes')
  const [missions, setMissions] = useState<any[]>([])
  const [sendError, setSendError] = useState('')
  // Zone couverte : rayon autour de soi, ou autour d'une ville choisie.
  const [radiusKm, setRadiusKm] = useState(DEFAULT_RADIUS_M / 1000)
  useEffect(() => { setRadiusKm(readRadiusM() / 1000) }, [])
  const [zoneCenter, setZoneCenter] = useState<{ lat: number; lng: number } | null>(null)
  const [zoneCity, setZoneCity] = useState('')
  const [zoneOpen, setZoneOpen] = useState(false)
  // Volet du bas (mobile) : réduit (poignée + une ligne, par défaut : la carte d'abord), mi-hauteur ou plein ;
  // l'état est mémorisé pour cet écran.
  const [sheet, setSheet] = useSheetSnap('pro-carte', 'peek')
  const bannerH = useBannerH()
  const isDesk = useIsDesktop()
  const [wrapEl, setWrapEl] = useState<HTMLDivElement | null>(null)
  const wrapH = useElementHeight(wrapEl)
  // Métiers du pro (métier principal + prestations de /pro/tarifs) : la carte ne montre par
  // défaut que les demandes de ses métiers ; « Autres métiers » élargit à la demande.
  const [myTrades, setMyTrades] = useState<string[]>([])
  const [tradeSel, setTradeSel] = useState<string[] | null>(null) // null = tous mes métiers
  const [showOthers, setShowOthers] = useState(false)
  const [zoneErr, setZoneErr] = useState('')
  // Repli = la SOURCE du point, pas ses coordonnées : l'adresse d'un pro au centre de Grasse vaut exactement le point
  // de repli ; la comparaison des coordonnées remplaçait alors son point vert par un ancien centre en cache (6/12).
  const posIsFallback = posSource === 'fallback'
  // Ancien centre en cache égal au repli (Grasse) : ignoré, jamais de ville par défaut (règle 9, Romain 6/12 et 7/12).
  const cacheOk = !!cacheCenter && !isFallbackPos(cacheCenter)
  const center = zoneCenter || (posIsFallback && cacheOk ? cacheCenter! : userPos)
  // Rien de connu (ni adresse du profil, ni position, ni ville) : la carte ne s'affiche pas sur le repli, comme /map ;
  // l'encart « Où êtes-vous ? » demande le point de recherche.
  const noPoint = !zoneCenter && posIsFallback && !cacheOk
  // Rayon de proximité : gardé sur l'appareil, le même que sur la carte du particulier ; l'annonce garde sa zone d'intervention.
  function chooseRadius(m: number) { setRadiusKm(m / 1000); saveRadiusM(m) }
  async function chooseCity() {
    setZoneErr('')
    const g = await geocodeAddress(zoneCity)
    if (!g) { setZoneErr('Ville introuvable.'); return }
    setZoneCenter(g); setRecenterTick(t => t + 1); setZoneOpen(false)
  }


  // Le bandeau visible/masque doit refleter (et modifier) le vrai flag qui
  // conditionne l'apparition sur providers_nearby (provider_profiles.is_active),
  // pas juste un etat visuel local — sinon un pro se croit masque alors qu'il
  // reste visible des clients (ou l'inverse).
  // Ouverture (audit 19/11 bis, correction 1) : compte lu dans la session locale, dernière liste
  // affichée tout de suite, puis la lecture des demandes part en premier (effet `load` dès `boot`),
  // en parallèle du profil (disponibilité, rayon, métiers) et des interventions (effets sur proId).
  useEffect(() => {
    const supabase = createClient()
    let off = false
    sessionUserId(supabase).then(uid => {
      if (off) return
      if (!uid) { setBoot(true); return }
      const c = readScreenCache<CarteCache>(PRO_CARTE_CACHE, uid)
      if (c) {
        setAllReqs(c.reqs || []); setRadiusKm(proRadiusKm()); setMyTrades(c.trades || []); setAvailable(c.available !== false)
        setMissions(c.missions || []); setSent(c.sent || []); setDone(c.done || [])
        if (c.center) setCacheCenter(c.center)
        setLoaded(true)
      }
      setProId(uid); setBoot(true)
      supabase.from('provider_profiles').select('is_active, service_radius_km, trade').eq('id', uid).single()
        .then(async ({ data }) => {
          if (off || !data) return
          // Même rayon et mêmes métiers que le compteur du tableau de bord (src/lib/proNearby.ts).
          setAvailable(!!data.is_active); setRadiusKm(proRadiusKm(data.service_radius_km))
          const t = await fetchProTrades(supabase, uid, data.trade)
          if (!off) setMyTrades(t)
        })
    })
    return () => { off = true }
  }, [])

  // Visible / Masqué : vraie écriture de provider_profiles.is_active, avec les garde-fous de /pro/annonce
  // (compte suspendu, tarif ou position manquants : message clair). src/components/VisibilitySwitch.tsx.
  const vis = useVisibility({ proId, active: available, setActive: setAvailable })
  const toggleAvailable = vis.toggle

  useEffect(() => {
    if (!proId) return
    fetchCarteMissions(createClient(), proId).then(setMissions)
  }, [proId])
  // Propositions envoyées (lot 16) : réponses du pro à une demande ouverte, pas encore au tarif
  // validé. Sans ça, une réponse abandonnée disparaissait et la demande restait listée comme
  // si de rien n'était. La demande répondue reste « open » (elle est toujours publique) ; une
  // conversation ouverte par le client (« Contacter ») a une demande « matched » et vit dans Messages.
  const [sent, setSent] = useState<any[]>([])
  useEffect(() => {
    if (!proId) return
    fetchCarteSent(createClient(), proId).then(setSent)
  }, [proId])
  const sentByRequest: Record<string, string> = {}
  sent.forEach(t => { if (t.request_id && !sentByRequest[t.request_id]) sentByRequest[t.request_id] = t.id })
  // Missions terminees : gardees dans « Mes interventions », sous les a-venir.
  const [done, setDone] = useState<any[]>([])
  useEffect(() => {
    if (!proId) return
    fetchCarteDone(createClient(), proId).then(setDone)
  }, [proId])
  const missionWhen = (m: any) => m.scheduled_at
    ? new Date(m.scheduled_at).toLocaleString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
    : 'Date à fixer'

  // Nouvelle demande à proximité : bandeau « Nouvelle demande à … », comme les notifications de
  // l'animation /animation. Relecture toutes les 60 s ; la première lecture ne déclenche rien.
  const seen = useRef<Set<string> | null>(null)
  const [fresh, setFresh] = useState<RequestNearby | null>(null)
  // Filtre par métier : ses propres annonces toujours visibles ; sans métier connu, tout est montré.
  const activeTrades = tradeSel ?? myTrades
  const matches = (r: RequestNearby) => proRequestMatches(r, myTrades, activeTrades, showOthers)
  const matchRef = useRef(matches)
  matchRef.current = matches
  const reqs = allReqs.filter(matches)
  const othersCount = allReqs.filter(r => !r.mine && myTrades.length > 0 && !myTrades.includes(r.category)).length
  function toggleTrade(k: string) {
    const cur = tradeSel ?? myTrades
    const next = cur.includes(k) ? cur.filter(x => x !== k) : [...cur, k]
    if (!next.length) return // au moins un métier reste affiché
    setTradeSel(next.length === myTrades.length && myTrades.every(x => next.includes(x)) ? null : next)
    setSelectedId(null)
  }
  // zoneGen : numéro de la dernière lecture faite pour une nouvelle zone (ouverture, rayon, ville,
  // position) ; la carte se recadre sur ces lectures-là, pas sur la relecture périodique.
  const [zoneGen, setZoneGen] = useState(0)
  // Une lecture lancée avant un changement de zone (rayon, ville, position) est ignorée à son
  // retour : seule la dernière zone s'affiche, même si une réponse plus ancienne arrive après.
  const zoneSeq = useRef(0)
  const load = useCallback((newZone = false) => {
    if (newZone) zoneSeq.current += 1
    const seq = zoneSeq.current
    // Point encore inconnu : on ne lit pas les demandes autour du repli (Grasse) ; la lecture part dès que l'adresse arrive.
    if (noPoint) return Promise.resolve()
    return fetchRequestsNearby(center.lat, center.lng, radiusKm * 1000).then(list => {
      if (seq !== zoneSeq.current) return
      setAllReqs(list); setLoaded(true)
      if (newZone) setZoneGen(g => g + 1)
      if (seen.current && !newZone) {
        const nouveau = list.find(r => !seen.current!.has(r.id) && matchRef.current(r))
        if (nouveau) setFresh(nouveau)
      }
      seen.current = new Set(list.map(r => r.id))
    })
  }, [center.lat, center.lng, radiusKm, noPoint])
  useEffect(() => { if (boot) load(true) }, [load, boot])
  // Bouton PING (comme sur la carte du client) : relit les demandes autour de moi, en un appui.
  // Onde, puis ligne « N demandes autour de vous » pendant 3 s (src/lib/pingFeedback.ts) ; la relecture est requests_nearby.
  const ping = usePingFeedback()
  // PING (6/12) : recentre sur le point de référence et relit la zone comme une nouvelle recherche (la carte se recadre
  // sur les demandes trouvées). Avant : simple relecture silencieuse, la carte ne bougeait pas.
  const pingNow = () => { ping.run(() => { setRecenterTick(t => t + 1); return Promise.resolve(load(true)) }) }
  // Mémorise la dernière liste (et les compteurs) pour la prochaine ouverture ; pas une zone
  // choisie par ville (elle n'est pas gardée à la réouverture).
  useEffect(() => {
    if (!proId || !loaded || zoneCenter) return
    writeScreenCache(PRO_CARTE_CACHE, proId, { reqs: allReqs, radiusKm, center: posIsFallback ? cacheCenter : userPos, trades: myTrades, available, missions, sent, done } satisfies CarteCache)
  }, [proId, loaded, zoneCenter, allReqs, radiusKm, posIsFallback, cacheCenter, userPos, myTrades, available, missions, sent, done])
  useEffect(() => {
    if (!available) return
    const t = setInterval(() => load(false), 60000)
    return () => clearInterval(t)
  }, [load, available])
  useEffect(() => {
    if (!fresh) return
    const t = setTimeout(() => setFresh(null), 9000)
    return () => clearTimeout(t)
  }, [fresh])

  const selected = selectedId ? reqs.find(r => r.id === selectedId) || null : null
  const nearest = reqs.length ? Math.round(reqs[0].distance_m) : null
  const nearestTxt = nearest == null ? '—' : distanceTxt(nearest)

  // « Contacter le client » ouvre la conversation ; « Proposer mon tarif » l'ouvre sur le formulaire de
  // tarif du chat (même mécanisme de devis, ?tarif).
  async function respond(r: RequestNearby, withOffer = false) {
    setSending(true)
    const { missionId, error } = await respondToRequest(r.id)
    setSending(false)
    if (missionId) router.push(`/mission/${missionId}/chat${withOffer ? '?tarif' : ''}`)
    else if (error === 'not_authenticated') router.push('/auth/login?next=/pro/carte')
    else if (/request_full/.test(error || '')) setSendError('Ce client a déjà le nombre de contacts qu’il souhaite. Son annonce reviendra s’il clôture une discussion.')
    else setSendError('Impossible de contacter ce client pour le moment (demande peut-être déjà prise). Réessayez.')
  }

  // Détail d'une demande sélectionnée (pin carte ou carte de la liste) : les
  // coordonnées exactes du client ne sont jamais montrées ici (masquées côté
  // API tant que la mission n'est pas confirmée) — seule la distance l'est.
  const requestDetail = selected && (
    <>
      <button type="button" onClick={() => setSelectedId(null)} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, border: 0, background: 'none', padding: '0 8px 4px 0', marginBottom: 4, minHeight: 44, color: 'var(--ink)', fontWeight: 700, fontSize: 13, cursor: 'pointer', fontFamily: 'var(--fb)' }}>
        <Ic name="back" size={18} />Toutes les demandes
      </button>
      {/* Fiche de la demande, comme une fiche de prestataire (9/12, Romain) : type en haut à droite, intitulé,
          budget, note et missions du client ; détail en un appui. Jamais l'adresse exacte. */}
      <div className="mq-card">
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <span style={{ width: 44, height: 44, borderRadius: '50%', background: selected.urgent ? 'rgba(232,116,59,.14)' : 'rgba(18,179,156,.12)', color: selected.urgent ? '#B85A2B' : '#097A6C', display: 'grid', placeItems: 'center', flex: 'none' }}><Ic name={svcIconKey(selected.category)} size={22} /></span>
          <span style={{ flex: 1, minWidth: 0, fontSize: 13, color: 'var(--slate)' }}>{TRADES[selected.category] || selected.category} · à {distanceTxt(selected.distance_m)}{zoneCenter && zoneCity ? ` de ${zoneCity}` : ''}<br />{agoTxt(selected.created_at)}</span>
          <span style={{ flex: 'none', fontSize: 13, fontWeight: 700, borderRadius: 999, padding: '4px 10px', background: selected.urgent ? '#E8743B' : selected.frequency && selected.frequency !== 'ponctuel' ? 'rgba(18,54,68,.08)' : 'rgba(18,179,156,.12)', color: selected.urgent ? '#fff' : selected.frequency && selected.frequency !== 'ponctuel' ? 'var(--ink)' : '#097A6C' }}>
            {selected.urgent ? 'Urgent' : selected.frequency && selected.frequency !== 'ponctuel' ? (FREQ_LABEL[selected.frequency] || 'Régulier') : 'Une fois'}
          </span>
        </div>
        <b style={{ fontFamily: 'var(--fh)', fontSize: 18, lineHeight: 1.25, color: 'var(--ink)', display: 'block', margin: '10px 0 6px' }}>{selected.title || TRADES[selected.category] || selected.category}</b>
        <div style={{ display: 'flex', alignItems: 'flex-end', gap: 10 }}>
          {clientPhoto && <Avatar url={clientPhoto} size={44} style={{ alignSelf: 'center' }} />}
          <span style={{ flex: 1, minWidth: 0, fontSize: 14, color: 'var(--ink)' }}>
            {clientStats && clientStats.reviews > 0
              ? <><span style={{ color: '#F2A93B' }}>{'★'.repeat(Math.round(clientStats.rating || 0))}{'☆'.repeat(5 - Math.round(clientStats.rating || 0))}</span> <b>{String(clientStats.rating).replace('.', ',')}</b> ({clientStats.reviews} avis)</>
              : <b>Nouveau client</b>}
            <span style={{ display: 'block', fontSize: 13, color: 'var(--slate)' }}>{clientStats ? `${clientStats.done} transaction${clientStats.done > 1 ? 's' : ''} réalisée${clientStats.done > 1 ? 's' : ''} sur PING` : 'Transactions passées : bientôt affichées'}</span>
          </span>
          <span style={{ flex: 'none', textAlign: 'right' }}><span style={{ display: 'block', fontSize: 12, color: 'var(--slate)' }}>Budget</span><b style={{ fontFamily: 'var(--fh)', fontSize: 20, color: '#097A6C' }}>{budgetRangeTxt(selected)}</b></span>
        </div>
        {clientStats?.max != null && <p style={{ margin: '8px 0 0', fontSize: 13, color: 'var(--slate)' }}><b style={{ color: 'var(--ink)' }}>{clientStats.contacts ?? 0} sur {clientStats.max}</b> prestataire{clientStats.max > 1 ? 's' : ''} en contact : le client a choisi d’en recevoir {clientStats.max} au plus.</p>}
        <button type="button" onClick={() => setReqMore(v => !v)} aria-expanded={reqMore} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', width: '100%', minHeight: 44, marginTop: 8, border: 0, borderTop: '1px solid var(--line)', background: 'none', padding: '8px 0 0', fontWeight: 700, fontSize: 15, color: 'var(--ink)' }}>
          {reqMore ? 'Masquer le détail' : 'Voir le détail de la demande'}<Ic name="down" size={18} style={{ transform: reqMore ? 'rotate(180deg)' : undefined }} />
        </button>
        {reqMore && <>
          {selected.desired_date && (
            <div className="mq-dl"><span>Pour quand</span><b>{new Date(selected.desired_date).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })}{selected.desired_slot ? ` · ${SLOT_LABELS[selected.desired_slot] || selected.desired_slot}` : ''}</b></div>
          )}
          {requestDetailRows(selected).map(([k, v]) => <div key={k} className="mq-dl"><span>{k}</span><b>{v}</b></div>)}
          {selected.description?.trim() && <div className="mq-dl" style={{ alignItems: 'flex-start' }}><span>Précisions</span><b style={{ fontWeight: 600, maxWidth: '68%' }}>{selected.description}</b></div>}
        </>}
        <p style={{ color: 'var(--slate)', fontSize: 13, marginTop: 8, lineHeight: 1.45 }}>Adresse exacte donnée quand le tarif est validé et le rendez-vous fixé. Position floutée à 500 m.</p>
      </div>
    </>
  )
  // Boutons de la demande : sur mobile, posés en pied du volet (toujours visibles dès la
  // mi-hauteur, sans « Agrandir ») ; sur ordinateur, sous la carte de la demande.
  const requestActions = selected && (
    <>
      {sendError && <p style={{ color: '#B3402F', fontSize: 12, marginBottom: 10 }}>{sendError}</p>}
      {!selected.mine && sentByRequest[selected.id] ? (
        <>
          <p style={{ fontSize: 12.5, color: 'var(--ink)', background: 'rgba(18,179,156,.08)', borderRadius: 12, padding: 12, lineHeight: 1.5, marginBottom: 10 }}>
            Vous avez déjà contacté ce client pour cette demande.
          </p>
          <div className="btn" role="button" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8 }} onClick={() => router.push(`/mission/${sentByRequest[selected.id]}/chat`)}>
            <Ic name="msg" />Voir la conversation
          </div>
        </>
      ) : selected.mine ? (
        <div className="mq-card"><b style={{ color: 'var(--ink)' }}>C&apos;est votre propre demande</b><p style={{ color: 'var(--slate)', fontSize: 13 }}>Un compte ne répond pas à sa propre annonce.</p></div>
      ) : (
        <>
          {/* Côte à côte : la paire tient en pied de volet sans réduire la liste. */}
          <div style={{ display: 'flex', gap: 8 }}>
            <div className="btn" role="button" style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, minHeight: 48, opacity: sending ? .6 : 1, pointerEvents: sending ? 'none' : 'auto' }} onClick={() => respond(selected, true)}>
              <Ic name="tag" />Proposer mon tarif
            </div>
            <div className="btn ghost" role="button" style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, minHeight: 48, opacity: sending ? .6 : 1, pointerEvents: sending ? 'none' : 'auto' }} onClick={() => respond(selected)}>
              <Ic name="msg" />{sending ? 'Envoi…' : 'Contacter'}
            </div>
          </div>
        </>
      )}
    </>
  )

  // Contenu partagé entre la fiche mobile (bottom sheet ".preview") et le
  // panneau desktop (".detail-panel", toujours visible a cote de la carte) :
  // meme etat, meme actions, seule la mise en page differe selon l'ecran.
  const urgentCount = reqs.filter(r => r.urgent).length
  // Feuille réduite : une ligne ; mi-hauteur : quelques demandes lisibles ; réglages et raccourcis seulement à l'état plein (ordinateur : panneau complet).
  const showAll = isDesk || sheet === 'full'
  const reqsShown = showAll ? reqs : reqs.slice(0, 3)
  // Interrupteur (panneau ordinateur) : zone de toucher 60 x 44 autour du curseur de 52 x 30.
  const toggle = (
    <div onClick={toggleAvailable} role="switch" aria-checked={available} aria-label="Disponible maintenant" tabIndex={0}
      onKeyDown={e => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); toggleAvailable() } }}
      style={{ width: 60, height: 44, display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', flex: '0 0 auto' }}>
      <span style={{ width: 52, height: 30, borderRadius: 999, background: available ? 'var(--gold)' : '#cdd6d3', position: 'relative', transition: 'background .2s' }}>
        <span style={{ position: 'absolute', top: 3, left: available ? 25 : 3, width: 24, height: 24, borderRadius: 999, background: '#fff', boxShadow: '0 1px 3px rgba(0,0,0,.25)', transition: 'left .2s' }} />
      </span>
    </div>
  )
  // Action principale du prestataire sur la carte (mobile) : être visible ou non des clients, en un appui,
  // posée à gauche au-dessus de la feuille (la ligne « Disponible maintenant » de la feuille n'existe plus sur mobile).
  const availPill = (
    <div style={{ position: 'absolute', left: 14, bottom: `calc(${SHEET_H[sheet]} + ${SHEET_LIFT} + 14px)`, zIndex: 32, maxWidth: 'calc(100% - 150px)' }}>
      {vis.msg && <p role="alert" data-visibility-msg style={{ margin: '0 0 8px', fontSize: 15, lineHeight: 1.45, color: '#8E2F1D', background: '#fff', border: '1px solid #F1C9C0', borderRadius: 12, padding: '10px 12px', boxShadow: '0 6px 16px rgba(20,50,60,.18)' }}>{vis.msg}</p>}
      <VisibilitySwitch active={available} busy={vis.busy} onToggle={toggleAvailable} />
    </div>
  )
  // Puces de métiers (Tous mes métiers, chacun, autres métiers) : sous la barre de zone sur ordinateur, dans la feuille sur mobile.
  const tradeChips = (inSheet: boolean) => view === 'demandes' && myTrades.length > 0 && (
    <div className="chips noscroll" style={inSheet ? { position: 'static', margin: '0 -16px 6px', padding: '2px 16px 4px', zIndex: 'auto' } : { top: isDesk ? 174 : 120 }} role="group" aria-label="Métiers affichés">
      <div className={`chip ${tradeSel == null ? 'on' : ''}`} role="button" aria-pressed={tradeSel == null} onClick={() => { setTradeSel(null); setSelectedId(null) }}>Tous mes métiers</div>
      {myTrades.map(k => (
        <div key={k} className={`chip ${activeTrades.includes(k) ? 'on' : ''}`} role="button" aria-pressed={activeTrades.includes(k)} onClick={() => toggleTrade(k)}>{TRADES[k] || k}</div>
      ))}
      {othersCount > 0 && (
        <div className={`chip ${showOthers ? 'on' : ''}`} role="button" aria-pressed={showOthers} onClick={() => { setShowOthers(o => !o); setSelectedId(null) }}>Autres métiers ({othersCount})</div>
      )}
    </div>
  )
  // Ligne secondaire (propositions envoyées, interventions) : même forme qu'une ligne de liste.
  const linkRow = (label: string, sub: string, onClick: () => void, icon: string) => (
    <button type="button" className="mq-row" onClick={onClick} style={{ padding: '10px 0' }}>
      <span className="mq-rico"><Ic name={icon} size={16} /></span>
      <span className="grow"><b>{label}</b><small>{sub}</small></span>
      <span className="chev"><Ic name="chev" size={18} /></span>
    </button>
  )
  const activityPanel = (
    <>
      {/* Disponibilité (maquette) : titre, sous-titre, interrupteur doré. Sur mobile : bouton posé sur la carte (availPill). */}
      {isDesk ? (
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '4px 0 8px' }}>
          <div style={{ flex: 1, minWidth: 0 }}>
            <b style={{ display: 'block', fontFamily: 'var(--fh)', fontWeight: 700, fontSize: 16, color: 'var(--ink)' }}>{available ? 'Disponible maintenant' : 'Hors ligne'}</b>
            <small style={{ display: 'block', fontSize: 11.5, color: 'var(--slate)', marginTop: 2 }}>{available ? 'Les clients vous voient sur la carte' : 'Les clients ne vous voient plus sur la carte'}</small>
          </div>
          {toggle}
        </div>
      ) : showAll ? (
        <p style={{ fontSize: 15, lineHeight: 1.5, color: 'var(--slate)', margin: '0 0 16px' }}>{available ? 'Les clients vous voient sur la carte.' : 'Les clients ne vous voient plus sur la carte.'}</p>
      ) : null}
      {isDesk && vis.msg && <p role="alert" style={{ margin: '0 0 16px', fontSize: 15, lineHeight: 1.45, color: '#8E2F1D' }}>{vis.msg}</p>}
      {showAll && <LiveZoneCard compact />}
      <p style={{ fontSize: 15, lineHeight: 1.5, color: 'var(--ink)', margin: '0 0 16px' }}>
        {!loaded ? 'Recherche des demandes autour de vous…' : showAll ? <>{reqs.length} demande{reqs.length > 1 ? 's' : ''} ouverte{reqs.length > 1 ? 's' : ''} · {urgentCount} urgente{urgentCount > 1 ? 's' : ''}</> : null}
      </p>
      {loaded && reqs.length > 0 && view === 'demandes' && (() => {
        // Un appui pour voir la demande la plus proche (réflexe de dernière minute) ; la liste reste dessous.
        const near = reqs.reduce((m, r) => ((r.distance_m ?? Infinity) < (m.distance_m ?? Infinity) ? r : m), reqs[0])
        return (
          <button type="button" data-voir-plus-proche onClick={() => selectRequest(near.id)}
            style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, width: '100%', minHeight: 56, margin: '0 0 20px', border: 0, borderRadius: 999, background: '#0B8374', color: '#fff', fontFamily: 'Quicksand, sans-serif', fontWeight: 700, fontSize: 17, cursor: 'pointer' }}>
            Voir la plus proche · à {distanceTxt(near.distance_m)}
          </button>
        )
      })()}
      {loaded && reqs.length === 0 && (
        <p style={{ fontSize: 15, lineHeight: 1.5, color: 'var(--slate)', margin: '2px 0 16px' }}>
          {allReqs.length > 0 ? 'Aucune demande pour ces services dans votre zone.' : 'Aucune demande ouverte dans votre zone pour le moment. Élargissez la zone pour en voir davantage.'}
        </p>
      )}

      {/* Demandes : liste aérée (titre, budget, une ligne d'info), séparateur léger, sans cadre. */}
      <div>
        {reqsShown.map(r => (
          <button type="button" key={r.id} className="air-row" onClick={() => selectRequest(r.id)}>
            <span className="t">{r.urgent && <UrgentTag />}{r.title || TRADES[r.category] || r.category}</span>
            <span className="bud">{budgetRangeTxt(r)}</span>
            <span className="s">{TRADES[r.category] || r.category} · à {distanceTxt(r.distance_m)} · {agoTxt(r.created_at)}
              {sentByRequest[r.id] && <span className="mq-tag" style={{ marginLeft: 6 }}>Déjà contactée</span>}</span>
          </button>
        ))}
      </div>
      {!showAll && loaded && (
        <button type="button" onClick={() => setSheet('full')}
          style={{ width: '100%', minHeight: 52, margin: '12px 0 0', borderRadius: 14, border: 'none', background: '#E8F6F3', color: '#0B8374', fontWeight: 700, fontSize: 16, cursor: 'pointer', fontFamily: 'inherit' }}>
          {reqs.length > 3 ? `Voir les ${reqs.length - 3} autres` : 'Voir plus : zone, métiers, interventions'}
        </button>
      )}

      {/* Position : après les demandes (audit du 4/12 : la liste d'abord). La phrase sur le relevé unique reste à côté du bouton. */}
      {(isDesk || sheet !== 'peek') && (
        <div style={{ marginTop: 24 }}>
          <MyPositionRow initialAccuracyM={posSource === 'gps' ? posAccuracy : null} onLocate={async () => { const r = await locate(); if (r.ok === true) setRecenterTick(t => t + 1); return r }} />
        </div>
      )}

      {showAll && <div style={{ marginTop: 16 }}>
        {sent.length > 0 && linkRow(`Propositions envoyées (${sent.length})`, 'Demandes auxquelles vous avez répondu, tarif pas encore validé', () => { setView('interventions'); setSelectedId(null) }, 'tag')}
        {linkRow(`Mes interventions (${missions.length + done.length})`, missions.length ? `${missions.length} à venir, avec leur adresse` : 'Missions au tarif validé', () => { setView('interventions'); setSelectedId(null) }, 'ag')}
      </div>}
    </>
  )

  const sentBlock = sent.length > 0 && (
    <div style={{ marginBottom: 18 }}>
      <div style={{ fontFamily: 'Quicksand,sans-serif', fontWeight: 700, fontSize: 14, color: 'var(--ink)', marginBottom: 4 }}>Propositions envoyées ({sent.length})</div>
      <div style={{ fontSize: 12, color: 'var(--slate)', marginBottom: 10 }}>Demandes auxquelles vous avez répondu, tarif pas encore validé.</div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        {sent.map(t => (
          <div key={t.id} onClick={() => router.push(`/mission/${t.id}/chat`)}
            style={{ background: '#fff', border: '1px solid var(--line)', borderRadius: 13, padding: 11, cursor: 'pointer' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
              <b style={{ fontFamily: 'Quicksand,sans-serif', fontSize: 13, color: 'var(--ink)' }}>{t.requests?.title || TRADES[t.requests?.category] || 'Demande'}</b>
              <span style={{ fontSize: 11.5, fontWeight: 700, color: '#8a6520', whiteSpace: 'nowrap' }}>En attente</span>
            </div>
            <div style={{ fontSize: 11.5, color: 'var(--slate)', marginTop: 3 }}>Contactée {agoTxt(t.created_at)} · ouvrir la conversation</div>
          </div>
        ))}
      </div>
    </div>
  )

  const missionsPanel = (
    <>
      <button type="button" onClick={() => setView('demandes')} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, border: 0, background: 'none', padding: '0 8px 4px 0', marginBottom: 4, minHeight: 44, color: 'var(--ink)', fontWeight: 700, fontSize: 13, cursor: 'pointer', fontFamily: 'var(--fb)' }}>
        <Ic name="back" size={18} />Demandes autour de moi
      </button>
      {sentBlock}
      <div style={{ fontFamily: 'Quicksand,sans-serif', fontWeight: 700, fontSize: 14, color: 'var(--ink)', marginBottom: 4 }}>Mes interventions à venir</div>
      <div style={{ fontSize: 12, color: 'var(--slate)', marginBottom: 12 }}>Missions au tarif validé, avec leur adresse.</div>
      {missions.length === 0 ? (
        <p style={{ fontSize: 12.5, color: 'var(--slate)' }}>Aucune intervention confirmée pour l&apos;instant.</p>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {missions.map(m => (
            <div key={m.id} onClick={() => router.push(`/mission/${m.id}/chat`)}
              style={{ background: '#fff', border: '1px solid var(--line)', borderRadius: 13, padding: 11, cursor: 'pointer' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
                <b style={{ fontFamily: 'Quicksand,sans-serif', fontSize: 13, color: 'var(--ink)' }}>{m.requests?.title || TRADES[m.requests?.category] || 'Intervention'}</b>
                <span style={{ fontSize: 11.5, fontWeight: 700, color: m.status === 'arrived' ? '#1a8f4c' : '#0B8374', whiteSpace: 'nowrap' }}>{m.status === 'arrived' ? 'En cours' : missionWhen(m)}</span>
              </div>
              <div style={{ fontSize: 11.5, color: 'var(--slate)', marginTop: 3 }}>{!m.requests?.address ? 'Adresse à fixer par le client'
                : addressUsable(m.address_status) ? m.requests.address
                : m.address_status === 'a_valider' ? `${maskAddress(m.requests.address)} · autre adresse à valider dans la conversation`
                : 'Adresse refusée : le client en propose une autre'}</div>
            </div>
          ))}
        </div>
      )}
      {done.length > 0 && (
        <>
          <div style={{ fontFamily: 'Quicksand,sans-serif', fontWeight: 700, fontSize: 14, color: 'var(--ink)', margin: '18px 0 8px' }}>Interventions terminées ({done.length})</div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {done.map(m => (
              <div key={m.id} onClick={() => router.push(`/mission/${m.id}/chat`)}
                style={{ background: '#fff', border: '1px solid var(--line)', borderRadius: 13, padding: 11, cursor: 'pointer' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                  <b style={{ fontFamily: 'Quicksand,sans-serif', fontSize: 13, color: 'var(--ink)' }}>{m.requests?.title || TRADES[m.requests?.category] || 'Intervention'}</b>
                  <span style={{ fontSize: 11.5, fontWeight: 700, color: 'var(--slate)', whiteSpace: 'nowrap' }}>Terminée</span>
                </div>
                <div style={{ fontSize: 11.5, color: 'var(--slate)', marginTop: 3 }}>{new Date(m.completed_at || m.scheduled_at || m.created_at).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' })}{m.subtotal_cents ? ` · ${(m.subtotal_cents / 100).toLocaleString('fr-FR')} €` : ''}</div>
              </div>
            ))}
          </div>
        </>
      )}
    </>
  )
  // Sur mobile, les puces de métiers ouvrent la liste de la feuille ; sur ordinateur elles sont sous la barre de zone.
  const sidePanel = view === 'interventions' ? missionsPanel : (selected ? requestDetail : activityPanel)
  const sideActions = view !== 'interventions' && selected ? requestActions : null
  const mapPins = view === 'interventions'
    ? missions.filter(m => m.requests?.lat != null && m.requests?.lng != null && addressUsable(m.address_status)).map(m => ({
        id: m.id, lat: m.requests.lat, lng: m.requests.lng, color: '#12B39C',
        label: m.scheduled_at ? new Date(m.scheduled_at).toLocaleString('fr-FR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : null,
      }))
    // Épingle de demande (maquette) : pictogramme du service dans la goutte, fourchette de budget au-dessus.
    : reqs.map(r => { const b = r.budget_max_cents ?? r.budget_cents ?? r.budget_min_cents; return { id: r.id, lat: r.lat, lng: r.lng, color: r.urgent ? '#E8743B' : undefined, icon: svcIconKey(r.category), label: b ? budgetRangeTxt(r) : (r.urgent ? 'Urgent' : null) } })

  // Les demandes dans le champ dès l'ouverture : la carte cadre la position ET les épingles
  // (zoom plafonné au quartier), en laissant la place de la barre du haut et des puces (~155 px, plus la hauteur d’une épingle et de son prix), du volet
  // à mi-hauteur sur mobile et du panneau de détail sur ordinateur. Recadrée quand le filtre,
  // la zone ou la vue changent, pas à la relecture des demandes toutes les 60 s.
  // Mobile : recadrée aussi quand la feuille passe de réduite à mi-hauteur (les épingles restent au-dessus d'elle).
  const fitKey = `${view}|${activeTrades.join(',')}|${showOthers}|${zoneGen}|${isDesk ? 'd' : sheet === 'full' ? 'half' : sheet}|${bannerH > 0 ? 'b' : ''}`
  // Mobile : une seule ligne en haut (menu + zone), les épingles se cadrent entre cette ligne et la rangée
  // de boutons posée au-dessus de la feuille (réduite ou à mi-hauteur, bandeau d'action compris).
  const fitPad = isDesk
    ? { top: 270, right: 420, bottom: 40, left: 40 }
    : { top: 190, right: 48, bottom: (wrapH ? sheetPx(sheet === 'full' ? 'half' : sheet, wrapH) : 300) + bannerH + 84, left: 48 }
  function selectRequest(id: string) {
    setSelectedId(id)
    if (sheet === 'peek') setSheet('half')
  }
  // Recentrer : posé au-dessus du volet (et du bandeau d'installation), caché quand il est plein.
  const locHidden = !isDesk && sheet === 'full'
  const deskLift = 'var(--ping-install-lift, 0px)'
  const locBottom = isDesk ? `calc(${deskLift} + 24px)` : `calc(${SHEET_H[sheet]} + ${SHEET_LIFT} + 16px)`
  const locRight = isDesk ? 418 : 14
  const pingRight = locRight + 44 + 12 // à gauche de « Recentrer », même ligne
  const wrapBottomGap = typeof window !== 'undefined' && wrapEl ? Math.max(0, window.innerHeight - wrapEl.getBoundingClientRect().bottom) : 64
  // Bulle verte : masquée sur mobile (carte libre, doublon de l'onglet Messages ; « Laisser un commentaire sur
  // cette page » en bas de la feuille ouvre le même volet) ; sur ordinateur, à gauche du panneau permanent.
  useFeedbackBubbleSlot(wrapH ? wrapBottomGap + 24 + 40 + 12 : null, !isDesk, isDesk ? 412 : null)
  const reqWord = `demande${reqs.length > 1 ? 's' : ''}`
  const pingLine = ping.shown ? (ping.failed ? 'Actualisation impossible : vérifiez le réseau' : `${reqs.length} demande${reqs.length > 1 ? 's' : ''} autour de vous`) : null
  const sheetTitle = view === 'interventions'
    ? `${missions.length} intervention${missions.length > 1 ? 's' : ''} à venir`
    : selected ? (selected.title || TRADES[selected.category] || 'Demande')
      : !loaded ? 'Demandes autour de vous'
      : `${reqs.length} ${reqWord} autour de vous`

  return (
    <div className="procarte-screen">
      {askLoc && <LocationAsk onChoose={chooseLoc} onClose={dismissLoc}
        text="Pour vous montrer les demandes près de vous, PING a besoin de votre position (jamais suivie, jamais partagée)." />}
      <div className="body full nopad procarte-body">
        <div className="mapwrap" ref={setWrapEl}>
          {/* Mobile : une seule ligne en haut (menu + zone) ; logo, bascule d'espace (dans le menu) et cloche
              (doublon de l'onglet Messages) ne restent que sur ordinateur (.map-desk-only, globals.css). */}
          <div className="topbar procarte-topbar map-topbar">
            <span className="mobile-only"><NavDrawer dark={false} /></span>
            <div className="pinglogo map-desk-only">
              <div className="mark">
                <svg viewBox="0 0 26 26"><circle cx="13" cy="13" r="11.2" fill="none" stroke="var(--gold)" strokeWidth={1.3} opacity=".38" /><circle cx="13" cy="13" r="7" fill="none" stroke="var(--gold)" strokeWidth={1.3} opacity=".6" /></svg>
                <span className="d" style={{ background: 'var(--gold)' }} />
              </div>
              <span className="wd">ping</span>
            </div>
            <div className="sp map-desk-only" />
            <span className="map-desk-only" style={{ display: 'contents' }}><ModeSwitchPill to="particulier" /></span>
            <button type="button" className="tbell map-desk-only" onClick={() => router.push('/messages')} aria-label={unread ? `Messages, ${unread} non lu${unread > 1 ? 's' : ''}` : 'Messages'} style={{ color: 'var(--ink)', padding: 0 }}>
              <Ic name="msg" size={18} />
              {unread > 0 && <span className="mq-nb">{unread > 9 ? '9+' : unread}</span>}
            </button>
          </div>

          {/* Pastille de session : en haut à droite, sous la ligne d'en-tête (menu + zone, qui occupe toute la largeur), seulement si le compte a les deux espaces. */}
          <div className="mobile-only" style={{ position: 'absolute', top: 172, right: 12, zIndex: 25 }}><SessionBadge space="pro" /></div>

          {/* Ligne d'état : nombre de demandes et rayon (visible ou masqué : dit une seule fois, par l'interrupteur). Le point de recherche et le rayon se règlent juste dessous. */}
          <div className="searchbar map-search" style={{ background: '#fff', top: 66, padding: '11px 14px', minHeight: 44, cursor: 'default' }}>
            <Ic name="sun" size={20} style={{ color: '#F2A93B' }} />
            <span role="status" data-ping-line={pingLine ? '1' : undefined} style={{ flex: 1, minWidth: 0, color: pingLine && !ping.failed ? '#0B8374' : 'var(--slate)', fontWeight: 600, fontSize: 15, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{pingLine || `${reqs.length} ${reqWord} à moins de ${radiusLabel(radiusKm * 1000)}`}</span>
          </div>
          {view === 'demandes' && (
            <MapScopeBar desk={isDesk} top={isDesk ? 118 : 64} radiusM={radiusKm * 1000} onRadius={chooseRadius}
              point={posSource === 'gps' ? 'here' : posSource === 'profile' ? 'home' : null}
              onHere={async () => { const r = await locate(); if (r.ok === true) { setZoneCenter(null); setRecenterTick(t => t + 1) } return r.ok === true }}
              onHome={async () => { const c = await fetchProfileCenter('pro'); if (!c) return false; chooseLoc(c.point, c.label, 'profile'); setZoneCenter(null); setRecenterTick(t => t + 1); return true }} />
          )}

          {/* Puces de métiers sur la carte (maquette) : tous mes métiers, chacun, puis les autres. */}
          {tradeChips(false)}
          {view === 'interventions' && isDesk && (
            <div className="chips noscroll" style={{ top: 174 }}>
              <div className="chip" role="button" onClick={() => { setView('demandes'); setSelectedId(null) }}><Ic name="back" size={15} />Demandes autour de moi</div>
              <div className="chip on" role="button" aria-pressed="true">Mes interventions ({missions.length + done.length})</div>
            </div>
          )}

          <div className="mapscene" id="mapscene" style={{ isolation: 'isolate' }}>
            {!noPoint && <LiveMap herePos={posSource === 'gps' ? null : gpsPos}
              userPos={center}
              pros={[]}
              onSelect={() => { }}
              requests={mapPins}
              onSelectRequest={(id: string) => view === 'interventions' ? router.push(`/mission/${id}/chat`) : selectRequest(id)}
              recenterTick={recenterTick}
              // Libellé selon l'origine du point (6/12) : l'adresse du profil n'est pas « ici ».
              youLabel={zoneCenter ? 'Ville choisie' : posSource === 'gps' ? 'Vous êtes ici' : posSource === 'profile' ? 'Mon adresse' : posSource === 'city' ? 'Ville choisie' : 'Position par défaut'}
              echo={available}
              selectedId={selectedId}
              fit
              fitKey={fitKey}
              fitPad={fitPad}
              inset={isDesk || !wrapH ? 0 : sheetPx(sheet === 'full' ? 'half' : sheet, wrapH) + bannerH}
            />}
          </div>

          {fresh && (
            <div role="status" onClick={() => { setView('demandes'); selectRequest(fresh.id); setFresh(null) }}
              style={{ position: 'absolute', left: 12, right: 12, top: isDesk ? 170 : 66, zIndex: 1200, display: 'flex', alignItems: 'center', gap: 12, background: '#fff', borderRadius: 18, padding: '12px 14px', boxShadow: '0 8px 24px rgba(18,54,68,.18)', cursor: 'pointer', animation: 'pinIn .35s ease-out', maxWidth: 460, margin: '0 auto' }}>
              <span style={{ width: 38, height: 38, borderRadius: 999, background: fresh.urgent ? '#E8743B' : '#12B39C', color: '#fff', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', flex: '0 0 auto' }}>
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}><path d="M18 8a6 6 0 1 0-12 0c0 7-3 9-3 9h18s-3-2-3-9M13.7 21a2 2 0 0 1-3.4 0" /></svg>
              </span>
              <span style={{ minWidth: 0 }}>
                <b style={{ display: 'block', fontSize: 14, color: 'var(--ink)' }}>Nouvelle demande à {distanceTxt(fresh.distance_m)}{fresh.urgent ? ' · urgent' : ''}</b>
                <span style={{ display: 'block', fontSize: 12.5, color: 'var(--slate)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{fresh.title || TRADES[fresh.category] || fresh.category}</span>
              </span>
            </div>
          )}

 {!locHidden && (
            <button type="button" className={`pingbtn${ping.busy ? ' busy' : ''}`} aria-label="PING : actualiser les demandes autour de moi" aria-busy={ping.busy} onClick={pingNow}
              style={{ bottom: `calc(${locBottom} - 6px)`, right: pingRight, padding: 0 }}><span className="halo" /><span className="lbl">PING</span></button>
          )}
          {!locHidden && (
            <div className="loc" role="button" aria-label="Recentrer sur ma position et les demandes" onClick={() => setRecenterTick(t => t + 1)} style={{ bottom: locBottom, right: locRight, color: 'var(--ink)' }}><Ic name="loc" size={20} /></div>
          )}
          {/* Mobile : l'action principale (Disponible / Hors ligne) est posée sur la carte ; sur ordinateur elle est dans le panneau. */}
          {!isDesk && !locHidden && !selected && view === 'demandes' && availPill}

          {/* Mobile : volet à 3 positions. Desktop : caché (.app-shell .map-sheet),
              remplacé par le panneau permanent ci-dessous. */}
          <MapSheet snap={sheet} onSnap={setSheet} title={sheetTitle} footer={sideActions}>
            {sidePanel}
            {!selected && view === 'demandes' && <SheetFeedbackRow />}
          </MapSheet>

          {/* Desktop (>=1000px) : panneau permanent a cote de la carte, cachee sur
              mobile (.detail-panel { display:none } par defaut). */}
          <div className="detail-panel">
            {!selected && (
              <div style={{ padding: '14px 16px 4px' }}>
                <b style={{ fontFamily: 'var(--fh)', fontSize: 16, color: 'var(--ink)' }}>{sheetTitle}</b>
              </div>
            )}
            <div style={{ padding: 16, overflowY: 'auto', flex: 1 }}>
              {sidePanel}
              {sideActions && <div style={{ marginTop: 12 }}>{sideActions}</div>}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
