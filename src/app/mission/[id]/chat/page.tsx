"use client"
import '../../../aere.css'
import { useState, useEffect, useRef, Fragment } from 'react'
import { createPortal } from 'react-dom'
import DayTimePicker from '@/components/DayTimePicker'
import RequestDetails from '@/components/RequestDetails'
import AddressChoice, { resolveAddress, type AddressValue } from '@/components/AddressChoice'
import { maskAddress, addressUsable } from '@/lib/address'
import { withLocation } from '@/lib/requestLocation'
import { useParams, useRouter } from 'next/navigation'
import dynamic from 'next/dynamic'
import { paymentsActive } from '@/lib/paymentsClient'
import { createClient } from '@/lib/supabase/client'
import { markRead } from '@/lib/unread'
import { notifyOther, alertAdminNow } from '@/lib/notify'
import { incidentOpen, incidentDeadlineLabel, INCIDENT_WINDOW_H } from '@/lib/incident'
import ChatOrderStrip from '@/components/ChatOrderStrip'
import { createDispute, EMPTY_DISPUTE, type DisputeExtra } from '@/lib/dispute'
import { CLIENT_TAGS } from '@/lib/clientTags'
import DepartureBar from '@/components/DepartureBar'
import MissionActions from '@/components/MissionActions'
// Fenêtres rarement ouvertes : chargées à l'ouverture seulement (A-034), montées sans flash car jamais visibles avant.
const DisputeFields = dynamic(() => import('@/components/DisputeFields'), { ssr: false })
const ReviewModal = dynamic(() => import('@/components/ReviewModal'), { ssr: false })
const ClientReviewModal = dynamic(() => import('@/components/ClientReviewModal'), { ssr: false })
const CancelSheet = dynamic(() => import('@/components/MissionSheets').then(m => m.CancelSheet), { ssr: false })
import MissionRecap from '@/components/MissionRecap'
import { filterMessage } from '@/lib/chatFilter'
import { getRates } from '@/lib/pricing'
import { EUR } from '@/lib/invoice-pdf'
import { TRADES } from '@/lib/trades'
import { geocodeAddress } from '@/lib/geocode'
import { systemSender, isSystemMessage } from '@/lib/systemMessage'
import { ERR_MS, OFFLINE_TEXT, isNetworkMessage } from '@/lib/netError'
import { isTodayMission } from '@/lib/todayMission'
import { MissionSuivi } from '@/components/presence/MissionTimeline'
import { INSURANCE_REQUEST_BODY, INSURANCE_SENT_PREFIX, INSURANCE_LINK_DAYS, isInsuranceRequest, isInsuranceSent, insuranceLink, signMyInsurance } from '@/lib/insurance'
import { mentionsPrice } from '@/lib/priceMention'
import { REPORT_CATEGORIES, reportsAvailable, createReport } from '@/lib/reports'
import { acceptOfferMessage } from '@/lib/offers'
import { markFirstAction } from '@/lib/firstAction'
import { getPresenceState, hasProcess, presenceAvailable, PRESENCE_PHOTO_BUCKET, type ClientPresence, type PresenceState } from '@/lib/presence'
import PresenceTag from '@/components/presence/PresenceTag'
import PresenceChoice from '@/components/presence/PresenceChoice'
import OrderCardLink from '@/components/presence/OrderCardLink'
import ClientAbsentAction from '@/components/presence/ClientAbsentAction'
import { sessionUserId } from '@/lib/screenCache'
import BookingCard from '@/components/BookingCard'
import ChatSpecialCard from '@/components/ChatSpecialCard'
import { specialChatKind } from '@/lib/chatPing'
import ClosingReport, { CLOSING_PHOTO_BUCKET, CLOSING_PHOTO_PREFIX } from '@/components/ClosingReport'
import { bookingAccepted, bookingPending, bookingEnded, expireBookings } from '@/lib/booking'
import Avatar from '@/components/Avatar'
import { chatStep } from '@/lib/chatSteps'
import AddToCalendar from '@/components/AddToCalendar'
import AccessCodeCard, { accessCodeDue } from '@/components/AccessCodeCard'
import { useAvatars } from '@/lib/avatars'

// Repères de date dans le fil (façon WhatsApp) : se repérer dans une longue
// conversation sans tout dérouler depuis le haut (demande de Romain, 26/10).
function sameDay(a: Date, b: Date) {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate()
}
function dayLabel(d: Date) {
  const now = new Date()
  const yesterday = new Date(now); yesterday.setDate(now.getDate() - 1)
  if (sameDay(d, now)) return "Aujourd'hui"
  if (sameDay(d, yesterday)) return 'Hier'
  const label = d.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })
  return label.charAt(0).toUpperCase() + label.slice(1)
}

interface Msg {
  id: string
  sender_id: string | null
  body: string
  created_at: string
  kind: 'text' | 'offer'
  offer_cents: number | null
  offer_status: 'pending' | 'accepted' | 'declined' | null
  photo_path: string | null
  offer_hourly_cents: number | null
  offer_included_hours: number | null
}

// Valeur d'un <input type="datetime-local"> (heure locale, sans fuseau).
function toLocalInput(iso: string) {
  const d = new Date(iso)
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`
}
const rdvLabel = (iso: string) => new Date(iso).toLocaleString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })
const SLOT_LABEL: Record<string, string> = { matin: 'le matin', 'apres-midi': "l'après-midi", soir: 'le soir', flexible: 'horaire flexible' }

// Photo de fin de mission (migration 064) : message système dont le texte commence par ce préfixe.
const isClosingPhoto = (m: { body?: string | null; photo_path?: string | null }) => !!m.photo_path && (m.body || '').startsWith(CLOSING_PHOTO_PREFIX)

// Identifiant de message fabriqué sur le téléphone (crypto.randomUUID demande HTTPS ; repli pour les vieux navigateurs).
const newMessageId = (): string => typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
  ? crypto.randomUUID()
  : '10000000-1000-4000-8000-100000000000'.replace(/[018]/g, c => (Number(c) ^ (crypto.getRandomValues(new Uint8Array(1))[0] & (15 >> (Number(c) / 4)))).toString(16))
export default function ChatPage() {
  const params = useParams()
  const router = useRouter()
  const transactionId = params.id as string
  const [msgs, setMsgs] = useState<Msg[]>([])
  const [input, setInput] = useState('')
  const [userId, setUserId] = useState('')
  const [warning, setWarning] = useState('')
  const [tx, setTx] = useState<any>(null)
  const [missing, setMissing] = useState(false)
  const [reqAddr, setReqAddr] = useState<string | null>(null)
  const [myReview, setMyReview] = useState<{ stars: number; comment: string | null } | null>(null)
  const [counterpart, setCounterpart] = useState<string>('Conversation')
  // Photo de l'autre personne en petit dans l'en-tête (13/12, Romain).
  const otherId: string | undefined = tx ? (userId === tx.buyer_id ? tx.seller_id : tx.buyer_id) : undefined
  const otherPhoto = useAvatars([otherId])[otherId || '']
  const [openSteps, setOpenSteps] = useState<Record<string, boolean>>({}) // étapes dont le détail est déplié
  const [editingPrice, setEditingPrice] = useState(false)
  const [newAmount, setNewAmount] = useState('')
  const [newHourly, setNewHourly] = useState('')
  const [newIncludedHours, setNewIncludedHours] = useState('')
  const [newAmountReason, setNewAmountReason] = useState('')
  const [newAmountPhoto, setNewAmountPhoto] = useState<File | null>(null)
  const [sendingOffer, setSendingOffer] = useState(false)
  const [offerErr, setOfferErr] = useState('')
  // Prix > 2x la référence : confirmation en ligne dans le volet (plus de confirm() natif, audit 19/11 bis n° 6).
  const [offerHighOk, setOfferHighOk] = useState(false)
  const [lastOfferCents, setLastOfferCents] = useState<number | null>(null)
  // Prix de départ du prestataire (sa fiche), dernière suggestion du formulaire de tarif.
  const [myBaseCents, setMyBaseCents] = useState<number | null>(null)
  // Taux de commission du réglage (app_settings), pour le récapitulatif « Vous percevez » avant l'envoi.
  const [rates, setRates] = useState<{ buyer: number; seller: number } | null>(null)
  useEffect(() => { getRates().then(setRates).catch(() => {}) }, [])
  const [photoUrls, setPhotoUrls] = useState<Record<string, string>>({})
  // Process de commande (migration 048) : présence annoncée par le client, démarche client absent.
  const [pst, setPst] = useState<PresenceState | null>(null)
  const [msgTick, setMsgTick] = useState(0)
  useEffect(() => {
    let alive = true
    const supabase = createClient()
    presenceAvailable(supabase).then(ok => ok ? getPresenceState(supabase, transactionId) : null).then(s => { if (alive) setPst(s) }).catch(() => { })
    return () => { alive = false }
  }, [transactionId, msgTick])
  const [reporting, setReporting] = useState(false)
  // Lot 24 : « Signaler l'échange à PING » (privé, table reports, migration 043) distinct du litige.
  // 'choix' tant que le signalement existe en base ; sinon on ouvre directement le litige, comme avant.
  const [reportKind, setReportKind] = useState<'choix' | 'litige' | 'signalement'>('litige')
  const [reportsOn, setReportsOn] = useState(false)
  useEffect(() => { reportsAvailable(createClient()).then(setReportsOn).catch(() => {}) }, [])
  const [sigCat, setSigCat] = useState('')
  const [sigBody, setSigBody] = useState('')
  const [sigBusy, setSigBusy] = useState(false)
  const [sigErr, setSigErr] = useState('')
  const [sigSent, setSigSent] = useState(false)
  function openReporting() {
    setReportKind(reportsOn ? 'choix' : 'litige'); setSigSent(false); setSigErr(''); setReporting(true)
  }
  async function submitSignalement() {
    if (sigBusy) return
    if (!sigCat) { setSigErr('Choisissez un motif.'); return }
    if (!sigBody.trim()) { setSigErr('Décrivez ce qui s’est passé.'); return }
    setSigBusy(true); setSigErr('')
    const r = await createReport(createClient(), { transactionId, category: sigCat, body: sigBody })
    setSigBusy(false)
    if ('error' in r) { setSigErr(r.error); return }
    setSigSent(true); setSigCat(''); setSigBody('')
  }
  const [reportReason, setReportReason] = useState('')
  const [reportSent, setReportSent] = useState(false)
  const [askReview, setAskReview] = useState(false)
  // Côté prestataire : son avis sur le client (table client_reviews, migration 016).
  const [askClientReview, setAskClientReview] = useState(false)
  // Fin de mission (064) : compte rendu déjà envoyé ? Litige ouvert ? (l'avis s'efface le temps du litige)
  const [hasClosing, setHasClosing] = useState(true)
  const [closingTick, setClosingTick] = useState(0)
  const [disputeOpen, setDisputeOpen] = useState(false)
  useEffect(() => {
    if (!tx?.id) return
    const sb = createClient()
    sb.from('mission_closings').select('transaction_id').eq('transaction_id', tx.id).maybeSingle()
      .then(({ data, error }) => { setHasClosing(error ? true : !!data) })
    sb.from('disputes').select('id').eq('transaction_id', tx.id).eq('status', 'open').limit(1)
      .then(({ data }) => { setDisputeOpen(!!data?.length) })
  }, [tx?.id, closingTick])
  const [myClientReview, setMyClientReview] = useState<{ stars: number; is_public: boolean; comment: string | null; tags: string[]; private_note?: string | null } | null>(null)
  const [clientNotes, setClientNotes] = useState<{ note: string; created_at: string; transaction_id: string }[]>([])
  const [clientRating, setClientRating] = useState<{ avg: number; n: number } | null>(null)
  const [req, setReq] = useState<any>(null)
  const [rdvAddr, setRdvAddr] = useState('')
  // Adresse d'intervention : celle du profil du client par défaut, une autre est soumise au prestataire.
  const [myProfileAddr, setMyProfileAddr] = useState<string | null>(null)
  const [rdvChoice, setRdvChoice] = useState<AddressValue>({ mode: 'profil', other: '', confirmed: false })
  const [addrBusy, setAddrBusy] = useState(false)
  const [rdvAt, setRdvAt] = useState('')
  const [rdvSaving, setRdvSaving] = useState(false)
  const [rdvError, setRdvError] = useState('')
  const [reportError, setReportError] = useState('')
  const [reportExtra, setReportExtra] = useState<DisputeExtra>(EMPTY_DISPUTE)
  const [reportBusy, setReportBusy] = useState(false)
  // Paiement en ligne actif : l'adresse du client n'est montrée au prestataire qu'une fois payé.
  const [payOn, setPayOn] = useState(false)
  useEffect(() => { paymentsActive().then(setPayOn) }, [])
  // Attestation d'assurance transmise sur demande (lien signé 7 jours, jamais publique).
  const [insuranceBusy, setInsuranceBusy] = useState(false)
  const [insuranceMissing, setInsuranceMissing] = useState(false)
  const [insuranceErr, setInsuranceErr] = useState('')
  const bottomRef = useRef<HTMLDivElement>(null)
  const meRef = useRef<string | null>(null)
  // Chat en direct (22/11) : ids déjà affichés (un message reçu par Realtime ET par la relecture n'apparaît qu'une fois),
  // date du dernier message (la relecture ne lit que ce qui est plus récent) et relecture appelable après un envoi.
  const seenIdsRef = useRef<Set<string>>(new Set())
  const lastAtRef = useRef<string | null>(null)
  const refreshRef = useRef<(() => Promise<void>) | null>(null)

  // Raccourcis depuis l'écran QR : ?signaler ouvre le signalement, ?avis l'avis (client, mission terminée).
  const shortcutDone = useRef(false)
  useEffect(() => {
    if (shortcutDone.current || !tx || !userId) return
    shortcutDone.current = true
    const q = new URLSearchParams(window.location.search)
    if (q.has('signaler')) { setReportKind('litige'); setReporting(true) }
    if (q.has('avis') && userId === tx.buyer_id && tx.completed_at) setAskReview(true)
    // Prestataire : « Noter » depuis l'onglet Terminées de l'agenda ouvre l'avis sur le client.
    if (q.has('avis') && userId === tx.seller_id && ['completed', 'released'].includes(tx.status)) {
      try { localStorage.removeItem(`ping_client_review_later_${tx.id}`) } catch { }
      setAskClientReview(true)
    }
    // ?devis=<prestation> (« Demander un devis » sur la fiche ou à la réservation) : message prérempli,
    // envoyé par le client lui-même, tant que le tarif n'est pas validé.
    const devis = q.get('devis')
    if (devis && userId === tx.buyer_id && !tx.price_confirmed) {
      setInput(`Bonjour, pourriez-vous me faire un devis pour « ${devis.slice(0, 80)} » ? `)
    }
    // ?tarif (« Proposer mon tarif » depuis une demande, carte prestataire) : ouvre le formulaire de tarif,
    // seulement tant que le prix n'est pas fixé (règle suprême du tarif).
    if (q.has('tarif') && userId === tx.seller_id && tx.status === 'pending' && !tx.price_confirmed) openOfferForm()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tx, userId])

  useEffect(() => {
    const supabase = createClient()
    // Autre conversation (même écran réutilisé) : on repart de zéro.
    seenIdsRef.current = new Set(); lastAtRef.current = null; setMsgs([])
    async function init() {
      // Audit ergonomie 21/11 : lecture en cascade (7 allers-retours l'un après l'autre) remplacée par des lectures
      // simultanées. Session locale (aucun appel réseau) ; l'expiration des réservations part en parallèle (le délai
      // dépassé est de toute façon affiché « expiré » par bookingLapsed).
      const uid = await sessionUserId(supabase)
      if (uid) { setUserId(uid); meRef.current = uid }
      const user = uid ? { id: uid } : null
      const msgsP = supabase.from('messages').select('*').eq('transaction_id', transactionId).order('created_at')
      const txP = supabase.from('transactions')
        .select('*, requests(id, title, description, category, desired_date, desired_slot, budget_min_cents, budget_max_cents, frequency, hours_wanted, linen_kg, linen_types, household_size, surface_m2, payment_pref)')
        .eq('id', transactionId).single()
      // profiles n'est lisible qu'en libre-service (RLS auth.uid() = id) : le nom de l'autre partie passe par une
      // fonction dédiée qui ne révèle que le vrai interlocuteur.
      const namesP = supabase.rpc('transaction_counterparts', { p_transaction_ids: [transactionId] })
      const profP = user ? supabase.from('profiles').select('address').eq('id', user.id).maybeSingle() : Promise.resolve({ data: null })
      expireBookings(supabase, uid)
      const { data } = await msgsP
      const loaded = (data ?? []) as Msg[]
      // Un message arrivé en direct pendant la lecture initiale est gardé (pas écrasé), sans doublon.
      const loadedIds = new Set(loaded.map(m => m.id))
      setMsgs(prev => [...loaded, ...prev.filter(m => !loadedIds.has(m.id))])
      loaded.forEach(m => { seenIdsRef.current.add(m.id); noteAt(m.created_at) })
      if (user) markRead(supabase, user.id, transactionId, loaded.length ? loaded[loaded.length - 1].created_at : null)
      resolvePhotoUrls(loaded)
      const { data: t0 } = await txP
      const t = t0 ? await withLocation(supabase, t0 as any) : t0
      setTx(t)
      if (!t) setMissing(true)
      if (t && user && user.id === t.buyer_id) {
        const { data: pr } = await profP
        setMyProfileAddr((pr as any)?.address?.trim() || null)
      }
      if (t?.requests) setReq(t.requests)
      if (t?.requests?.address) { setReqAddr(t.requests.address); setRdvAddr(t.requests.address) }
      if (t?.scheduled_at) setRdvAt(toLocalInput(t.scheduled_at))
      if (t && user) {
        const { data: names } = await namesP
        if (names?.[0]?.full_name) setCounterpart(names[0].full_name)

        const done = ['completed', 'released'].includes(t.status)
        // Mission terminée et pas encore notée par ce client : on demande son avis ici, c'est l'écran où il atterrit
        // après le scan de sortie.
        const clientSide = user.id === t.buyer_id && t.buyer_id !== t.seller_id && done
        const proSide = user.id === t.seller_id && t.buyer_id !== t.seller_id
        const [revR, baseR, pubR, notesR, mineR] = await Promise.all([
          clientSide ? supabase.from('reviews').select('stars, comment').eq('transaction_id', t.id).eq('rater_id', user.id).maybeSingle() : null,
          proSide ? supabase.from('provider_profiles').select('base_price_cents').eq('id', user.id).maybeSingle() : null,
          proSide ? supabase.from('client_reviews').select('stars').eq('client_id', t.buyer_id).eq('is_public', true) : null,
          proSide ? supabase.from('client_private_notes').select('note, created_at, transaction_id')
            .eq('seller_id', user.id).eq('client_id', t.buyer_id).order('created_at', { ascending: false }).limit(5) : null,
          proSide && done ? supabase.from('client_reviews').select('stars, is_public, comment, tags').eq('transaction_id', t.id).eq('rater_id', user.id).maybeSingle() : null,
        ])
        if (clientSide) { if (revR?.data) setMyReview(revR.data as any); else setAskReview(true) }
        // Note du prestataire dans l'en-tête, côté client (audit 27/11 : « je n'ai pas vu sa fiche ni sa note »).
        if (user.id === t.buyer_id && t.buyer_id !== t.seller_id) supabase.from('provider_profiles').select('rating, reviews_count').eq('id', t.seller_id).maybeSingle()
          .then(({ data }: any) => { if (data?.rating && data?.reviews_count) setClientRating({ avg: Number(data.rating), n: data.reviews_count }) }, () => { })
        if (proSide) {
          const pp: any = baseR?.data
          if (pp?.base_price_cents > 0) setMyBaseCents(pp.base_price_cents)
          const crErr = pubR?.error, pub: any[] | null | undefined = pubR?.data
          if (!crErr && pub?.length) setClientRating({ avg: pub.reduce((a: number, r: any) => a + r.stars, 0) / pub.length, n: pub.length })
          if (!notesR?.error && notesR?.data) setClientNotes(notesR.data as any)
          if (!crErr && done) { if (mineR?.data) setMyClientReview(mineR.data as any); else setAskClientReview(true) }
        }
      }
    }
    init()

    async function resolvePhotoUrls(list: Msg[]) {
      const withPhoto = list.filter(m => m.photo_path)
      for (const m of withPhoto) {
        // Photo d'arrivée (message système, migration 048) : bucket privé presence-photos.
        const bucket = (m.kind as string) !== 'offer' && isSystemMessage(m) ? (isClosingPhoto(m) ? CLOSING_PHOTO_BUCKET : PRESENCE_PHOTO_BUCKET) : 'offer-photos'
        const { data } = await supabase.storage.from(bucket).createSignedUrl(m.photo_path as string, 3600)
        if (data?.signedUrl) setPhotoUrls(prev => ({ ...prev, [m.id]: data.signedUrl }))
      }
    }

    function noteAt(at: string | null | undefined) {
      if (at && (!lastAtRef.current || at > lastAtRef.current)) lastAtRef.current = at
    }

    // Nouveau message (Realtime ou relecture) : affiché une seule fois, puis mêmes suites qu'avant.
    function onIncoming(m: Msg) {
      if (!m?.id || seenIdsRef.current.has(m.id)) return
      seenIdsRef.current.add(m.id)
      noteAt(m.created_at)
      setMsgs(prev => prev.some(x => x.id === m.id) ? prev : [...prev, m])
      // Conversation ouverte : le message de l'autre est lu à l'instant.
      if (meRef.current && m.sender_id !== meRef.current) markRead(supabase, meRef.current, transactionId, m.created_at)
      if (m.photo_path) resolvePhotoUrls([m])
      // Présence annoncée, photo d'arrivée, code envoyé : l'état de la mission du jour suit le fil.
      if (isSystemMessage(m) || /^(Code de validation|Mon code de fin)/.test(m.body || '')) setMsgTick(t => t + 1)
      // Réservation acceptée / refusée / expirée (052) : l'état de la réservation suit le fil, sans recharger.
      if (isSystemMessage(m) && /^[✓✕] Réservation (acceptée|refusée|expirée)/.test(m.body || '')) {
        supabase.from('transactions').select('booking_status, accepted_at, refused_at, expired_at, refusal_reason, status')
          .eq('id', transactionId).maybeSingle()
          .then(({ data: b }) => { if (b) setTx((t: any) => t ? { ...t, ...b } : t) })
      }
    }

    // Relecture légère : une seule requête, seulement les messages depuis le dernier affiché (au plus 50).
    let refreshing = false
    async function refresh() {
      if (refreshing) return
      refreshing = true
      try {
        let q = supabase.from('messages').select('*').eq('transaction_id', transactionId)
        if (lastAtRef.current) q = q.gte('created_at', lastAtRef.current)
        const { data } = await q.order('created_at').limit(50)
        ;((data ?? []) as Msg[]).forEach(onIncoming)
      } catch { /* réseau coupé : nouvel essai au prochain tour */ } finally { refreshing = false }
    }
    refreshRef.current = refresh

    // Repli si la connexion Realtime est coupée (refus, délai dépassé, fermée) : relecture toutes les 20 s,
    // seulement quand l'onglet est visible. Retour sur l'onglet : une relecture (le téléphone a pu couper la connexion).
    let live = false
    const poll = setInterval(() => { if (!live && !document.hidden) refresh() }, 20000)
    const onVisible = () => { if (!document.hidden) refresh() }
    document.addEventListener('visibilitychange', onVisible)

    const channel = supabase.channel(`chat:${transactionId}`)
      .on('postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'messages', filter: `transaction_id=eq.${transactionId}` },
        payload => onIncoming(payload.new as Msg))
      .on('postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'messages', filter: `transaction_id=eq.${transactionId}` },
        payload => setMsgs(prev => prev.map(m => m.id === payload.new.id ? payload.new as Msg : m)))
      .subscribe(status => {
        const wasLive = live
        live = status === 'SUBSCRIBED'
        // Reconnexion après une coupure : on rattrape ce qui est arrivé entre-temps.
        if (live && !wasLive && lastAtRef.current) refresh()
      })
    return () => {
      clearInterval(poll)
      document.removeEventListener('visibilitychange', onVisible)
      refreshRef.current = null
      supabase.removeChannel(channel)
    }
  }, [transactionId])

  useEffect(() => { bottomRef.current?.scrollIntoView({ behavior: 'smooth' }) }, [msgs])

  // Anti-doublon (audit 23/11, correction 5) : chaque message porte un identifiant unique fabriqué sur le téléphone.
  // Si la réponse du serveur se perd après coup et que l'on renvoie le même texte, le même identifiant est réutilisé :
  // la base refuse le second exemplaire (clé déjà prise, code 23505), ce qui vaut « déjà envoyé ». Aucune migration.
  const pendingSend = useRef<{ body: string; id: string } | null>(null)
  const sendingRef = useRef(false)
  async function send() {
    if (!input.trim() || !userId || sendingRef.current) return
    sendingRef.current = true
    try {
      const result = filterMessage(input)
      if (result.blocked) {
        setWarning(`Message filtré : ${result.reasons.join(', ')} interdits hors plateforme.`)
        setTimeout(() => setWarning(''), ERR_MS)
      }
      if (pendingSend.current?.body !== result.clean) pendingSend.current = { body: result.clean, id: newMessageId() }
      const supabase = createClient()
      const { error } = await supabase.from('messages').insert({
        id: pendingSend.current.id,
        transaction_id: transactionId,
        sender_id: userId,
        body: result.clean,
      })
      if (error && error.code !== '23505') {
        setWarning(isNetworkMessage(error.message) ? `Message non envoyé. ${OFFLINE_TEXT} Votre texte est gardé.` : 'Message non envoyé — réessayez. Votre texte est gardé.')
        setTimeout(() => setWarning(''), ERR_MS)
        return
      }
      pendingSend.current = null
      notifyOther(transactionId, 'message')
      markFirstAction('message')
      setInput('')
      // Le message envoyé s'affiche tout de suite, même si Realtime ne l'a pas encore renvoyé (sans doublon).
      refreshRef.current?.()
    } finally { sendingRef.current = false }
  }

  // Client : demande l'attestation d'assurance du prestataire (message dans le fil + e-mail).
  async function requestInsurance() {
    if (!tx || !userId || insuranceBusy) return
    setInsuranceBusy(true); setInsuranceErr('')
    const supabase = createClient()
    const { error } = await supabase.from('messages').insert({
      transaction_id: tx.id, ...(await systemSender(supabase)), body: INSURANCE_REQUEST_BODY,
    })
    setInsuranceBusy(false)
    if (error) { setInsuranceErr('Demande non envoyée — réessayez.'); return }
    notifyOther(tx.id, 'message')
  }

  // Prestataire : transmet SA pièce d'assurance par un lien signé de 7 jours (créé par lui, propriétaire).
  async function transmitInsurance() {
    if (!tx || !userId || insuranceBusy) return
    setInsuranceBusy(true); setInsuranceErr(''); setInsuranceMissing(false)
    const supabase = createClient()
    const res = await signMyInsurance(supabase, userId)
    if ('missing' in res) { setInsuranceBusy(false); setInsuranceMissing(true); return }
    if ('error' in res) { setInsuranceBusy(false); setInsuranceErr(res.error); return }
    const until = res.until.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' })
    const { error } = await supabase.from('messages').insert({
      transaction_id: tx.id, ...(await systemSender(supabase)),
      body: `${INSURANCE_SENT_PREFIX} (lien valable ${INSURANCE_LINK_DAYS} jours, jusqu’au ${until}) : ${res.url}`,
    })
    setInsuranceBusy(false)
    if (error) { setInsuranceErr('Attestation non transmise — réessayez.'); return }
    notifyOther(tx.id, 'message')
  }

  async function proposeOffer() {
    const cents = Math.round(Number(newAmount || 0) * 100)
    if (!cents || cents <= 0 || !userId) return
    // Règle suprême du tarif : une fois le prix validé, plus de proposition (seul un litige le rouvre).
    if (tx?.price_confirmed) { setOfferErr('Le tarif est déjà validé : il ne peut plus être modifié.'); return }
    // Heures incluses sans tarif de dépassement : elles étaient jetées sans prévenir.
    if (newIncludedHours && !(Number(newHourly) > 0)) {
      setOfferErr('Indiquez le tarif horaire appliqué au-delà des heures incluses, ou videz « Heures incluses ».')
      return
    }
    // Garde-fou contre une saisie à la suite (ex. « 3030 € ») : nettement au-dessus du budget du client.
    const ref = offerReference()
    if (ref && cents > 2 * ref.cents && !offerHighOk) {
      setOfferErr(`Vous proposez ${EUR(cents)}, soit plus de 2 fois ${ref.label} (${EUR(ref.cents)}). Vérifiez le montant ou envoyez quand même.`)
      setOfferHighOk(true)
      return
    }
    setOfferHighOk(false)
    setOfferErr('')
    setSendingOffer(true)
    const supabase = createClient()

    let photoPath: string | null = null
    if (newAmountPhoto) {
      const ext = newAmountPhoto.name.split('.').pop()
      const path = `${transactionId}/${userId}-${Date.now()}.${ext}`
      const { error: upErr } = await supabase.storage.from('offer-photos').upload(path, newAmountPhoto)
      if (!upErr) photoPath = path
    }

    const hourlyCents = newHourly ? Math.round(Number(newHourly) * 100) : null
    const includedHoursNum = (hourlyCents && newIncludedHours) ? Number(newIncludedHours) : null

    const { error: offerErr } = await supabase.from('messages').insert({
      transaction_id: transactionId,
      sender_id: userId,
      kind: 'offer',
      offer_cents: cents,
      offer_hourly_cents: hourlyCents,
      offer_included_hours: includedHoursNum,
      offer_status: 'pending',
      photo_path: photoPath,
      body: newAmountReason.trim() || (tx.subtotal_cents > 0 ? `Nouveau tarif proposé (au lieu de ${EUR(tx.subtotal_cents)})` : 'Proposition de tarif'),
    })
    if (offerErr) {
      setSendingOffer(false)
      setWarning('Proposition non envoyée — réessayez.'); setTimeout(() => setWarning(''), ERR_MS)
      return
    }

    notifyOther(transactionId, 'offer')
    markFirstAction('offre')
    setEditingPrice(false)
    setNewAmount('')
    setNewHourly('')
    setNewIncludedHours('')
    setNewAmountReason('')
    setNewAmountPhoto(null)
    setSendingOffer(false)
  }

  // Repère pour le formulaire de tarif : le budget du client s'il en a donné un, sinon le prix de base.
  function offerReference(): { cents: number; label: string } | null {
    const max = req?.budget_max_cents || req?.budget_min_cents
    if (max > 0) return { cents: max, label: 'le budget du client' }
    if (tx?.subtotal_cents > 0) return { cents: tx.subtotal_cents, label: 'le prix de départ' }
    return null
  }
  // Montant prérempli (audit ergonomie 18/11, amélioration 4) : le budget du client, sinon le prix de
  // départ de la mission, sinon celui de la fiche du prestataire. Simple suggestion : le champ reste
  // modifiable et son contenu est sélectionné au toucher (une frappe le remplace, jamais « 3030 € »).
  function offerSuggestion(): { cents: number; label: string } | null {
    const ref = offerReference()
    if (ref) return ref
    if (myBaseCents && myBaseCents > 0) return { cents: myBaseCents, label: 'votre prix de départ' }
    return null
  }
  function openOfferForm() {
    setLastOfferCents(null)
    const sug = userId && tx && userId === tx.seller_id ? offerSuggestion() : null
    setNewAmount(sug ? String(Math.round(sug.cents) / 100) : ''); setNewHourly(''); setNewIncludedHours(''); setNewAmountReason(''); setNewAmountPhoto(null); setOfferErr(''); setOfferHighOk(false)
    setEditingPrice(true)
  }

  // Même logique que « Accepter ce prestataire » de Mes demandes (src/lib/offers.ts) : prix figé,
  // commissions figées au taux du réglage, règle suprême du tarif.
  async function acceptOffer(m: Msg) {
    if (!m.offer_cents) return
    if (tx?.price_confirmed) return
    const r = await acceptOfferMessage(createClient(), transactionId, m as any)
    if ('error' in r) {
      setWarning(r.error); setTimeout(() => setWarning(''), ERR_MS)
      return
    }
    setTx(r.tx)
    setMsgs(prev => prev.map(x => x.id === m.id ? { ...x, offer_status: 'accepted' } : x))
  }

  async function declineOffer(m: Msg) {
    const supabase = createClient()
    await supabase.from('messages').update({ offer_status: 'declined' }).eq('id', m.id)
    setMsgs(prev => prev.map(x => x.id === m.id ? { ...x, offer_status: 'declined' } : x))
  }

  // Annulation (056) : fenêtre à paliers (gratuite / motif grave / frais totaux, ou motif du prestataire), voir MissionActions.
  const [cancelOpen, setCancelOpen] = useState(false)
  // Menu « … » de l'en-tête (audit 19/11, correction 5) : l'annulation n'est plus un lien de 17 px
  // posé dans le fil, qu'on touchait par erreur.
  const [moreOpen, setMoreOpen] = useState(false)

  async function counterOffer(m: Msg) {
    await declineOffer(m)
    // Montant vide (une saisie à la suite du prix prérempli donnait « 3030 € ») : la proposition
    // précédente reste lisible dans le fil et en indication dans le champ.
    setLastOfferCents(m.offer_cents || null)
    setOfferErr('')
    setNewAmount('')
    setNewHourly(m.offer_hourly_cents ? String(m.offer_hourly_cents / 100) : '')
    setNewIncludedHours(m.offer_included_hours != null ? String(m.offer_included_hours) : '')
    setNewAmountReason('')
    setNewAmountPhoto(null)
    setEditingPrice(true)
  }

  // Après accord sur le prix, le client donne l'adresse et l'heure du rendez-vous (une conversation
  // ouverte depuis la carte n'en a pas encore) : sans elles, le prestataire ne peut pas venir.
  async function saveRdv() {
    if (!tx || !rdvAt) { setRdvError('Choisissez la date et l\u2019heure.'); return }
    const chosenAddr = resolveAddress(myProfileAddr, rdvChoice)
    if ('error' in chosenAddr) { setRdvError(chosenAddr.error as string); return }
    const when = new Date(rdvAt)
    if (isNaN(when.getTime())) { setRdvError('Date invalide.'); return }
    setRdvSaving(true); setRdvError('')
    const supabase = createClient()
    const addr = chosenAddr.address
    if (chosenAddr.saveToProfile && userId) { await supabase.from('profiles').update({ address: addr }).eq('id', userId); setMyProfileAddr(addr) }
    if (req?.id && addr !== reqAddr) {
      const pos = await geocodeAddress(addr).catch(() => null)
      const { error } = await supabase.from('requests')
        .update({ address: addr, ...(pos ? { lat: pos.lat, lng: pos.lng } : {}) }).eq('id', req.id)
      if (error) { setRdvSaving(false); setRdvError('Adresse non enregistrée — réessayez.'); return }
      setReqAddr(addr)
      setReq((r: any) => ({ ...r, address: addr, ...(pos ? { lat: pos.lat, lng: pos.lng } : {}) }))
      setTx((t: any) => ({ ...t, requests: { ...(t.requests || {}), address: addr, ...(pos ? { lat: pos.lat, lng: pos.lng } : {}) } }))
    }
    const { data: upd, error: txErr } = await supabase.from('transactions')
      .update({ ...(tx.scheduled_at ? {} : { scheduled_at: when.toISOString() }), address_status: chosenAddr.status }).eq('id', tx.id).select().maybeSingle()
    if (txErr || !upd) { setRdvSaving(false); setRdvError('Date non enregistrée — réessayez.'); return }
    setTx((t: any) => ({ ...t, scheduled_at: upd.scheduled_at, address_status: upd.address_status }))
    await supabase.from('messages').insert({
      transaction_id: tx.id, ...(await systemSender(supabase)),
      body: chosenAddr.status === 'a_valider'
        ? `✓ Rendez-vous proposé : ${rdvLabel(upd.scheduled_at)} — autre adresse à valider par le prestataire : ${maskAddress(addr)}`
        : `✓ Rendez-vous fixé : ${rdvLabel(upd.scheduled_at)} — adresse transmise au prestataire`,
    })
    setRdvSaving(false)
  }

  // Le prestataire accepte ou refuse une adresse différente de celle du profil du client.
  async function answerAddress(ok: boolean) {
    if (!tx) return
    setAddrBusy(true)
    const supabase = createClient()
    const { data: upd, error } = await supabase.from('transactions').update({ address_status: ok ? 'acceptee' : 'refusee' }).eq('id', tx.id).select().maybeSingle()
    setAddrBusy(false)
    if (error || !upd) { setWarning('Réponse non enregistrée — réessayez.'); setTimeout(() => setWarning(''), ERR_MS); return }
    setTx((t: any) => ({ ...t, address_status: upd.address_status }))
    await supabase.from('messages').insert({
      transaction_id: tx.id, ...(await systemSender(supabase)),
      body: ok ? '✓ Adresse d’intervention acceptée par le prestataire' : '✕ Adresse d’intervention refusée par le prestataire : le client en propose une autre',
    })
  }

  async function submitReport() {
    if (!userId || reportBusy) return
    if (!reportExtra.category) { setReportError('Choisissez un motif.'); return }
    if (!reportReason.trim()) { setReportError('Décrivez ce qui ne va pas.'); return }
    const supabase = createClient()
    setReportError(''); setReportBusy(true)
    // Motif, montant réclamé et photos (DisputeFields) ; la date cible de réponse (48 h) est posée par la base.
    const created = await createDispute(supabase, { transactionId, userId, reason: reportReason.trim(), extra: reportExtra })
    setReportBusy(false)
    const dsp = 'error' in created ? null : { id: created.id }
    const error = 'error' in created ? created.error : null
    if (error || !dsp) { setReportError(error ?? 'Le litige n\u2019a pas pu être enregistré. Réessayez, ou écrivez à info@opconsult.co.'); return }
    // Le litige a son propre fil (comme Airbnb) : le motif en est le premier message.
    await supabase.from('dispute_messages').insert({ dispute_id: dsp.id, sender_id: userId, body: reportReason.trim(), kind: 'text' })
    await supabase.from('messages').insert({
      transaction_id: transactionId, ...(await systemSender(supabase)),
      body: 'Litige ouvert sur cette mission : le paiement est bloqué jusqu’à la résolution du litige. La discussion continue dans le dossier du litige.',
    })
    notifyOther(transactionId, 'dispute')
    alertAdminNow(transactionId, 'dispute_open')
    setReportReason(''); setReportExtra(EMPTY_DISPUTE)
    router.push(`/litiges/${dsp.id}`)
  }

  // Lien vers une mission supprimée ou qui ne concerne pas ce compte : pas de chat vide trompeur.
  if (missing) return (
    <div style={{ minHeight: '100vh', background: '#F3F6F5', fontFamily: 'Inter, sans-serif', padding: 20 }}>
      <div style={{ maxWidth: 480, margin: '40px auto', background: '#fff', borderRadius: 16, padding: 22, textAlign: 'center' }}>
        <h2 style={{ fontFamily: 'Quicksand, sans-serif', fontWeight: 700, fontSize: 16, color: '#123644', margin: 0 }}>Mission introuvable</h2>
        <p style={{ fontSize: 13, color: '#4E6470', marginTop: 6, lineHeight: 1.55 }}>Cette mission n&apos;existe plus ou ne vous concerne pas.</p>
        <a href="/messages" style={{ display: 'inline-block', marginTop: 12, color: '#0B8374', fontWeight: 700, fontSize: 13 }}>Ouvrir mes messages</a>
      </div>
    </div>
  )

  // Mission au prix déjà fixé (devis accepté ou réservation directe) : aucune offre ne s'accepte plus.
  const priceLocked = !!tx?.price_confirmed
  // Réservation directe acceptée par le prestataire (052 ; toujours vrai avant la migration et pour un devis
  // accepté). Avant : ni adresse exacte au prestataire, ni rendez-vous à fixer, ni « Je pars », ni QR.
  const accepted = bookingAccepted(tx)
  // Dernière proposition de tarif encore en attente (en-tête du chat).
  const pendingOffer = (() => { for (let i = msgs.length - 1; i >= 0; i--) { const m = msgs[i]; if (m.kind === 'offer' && m.offer_status === 'pending') return m } return null })()
  // Devis refusé automatiquement par une réservation directe (mission/new) chez le même prestataire.
  const replacedAfter = (m: Msg) => msgs.some(x => isSystemMessage(x) && x.body?.startsWith('Proposition remplacée') && x.created_at >= m.created_at)
  const budgetHint = (() => {
    const lo = req?.budget_min_cents, hi = req?.budget_max_cents
    const f = (c: number) => (c / 100).toLocaleString('fr-FR', { maximumFractionDigits: 2 })
    if (lo > 0 && hi > 0 && lo !== hi) return `Budget du client : ${f(lo)}–${f(hi)} €`
    if (hi > 0 || lo > 0) return `Budget du client : ${f(hi || lo)} €`
    return ''
  })()
  const amountPlaceholder = lastOfferCents
    ? `Proposition précédente : ${EUR(lastOfferCents)}`
    : budgetHint || (tx?.subtotal_cents > 0 ? `Prix de départ : ${EUR(tx.subtotal_cents)}` : 'Montant en euros')
  // Demande d'attestation en attente : une demande du client sans transmission postée après elle.
  // Process de commande (048) : où poser l'action du client absent dans le fil.
  const lastPhotoIdx = (() => { for (let i = msgs.length - 1; i >= 0; i--) if (isSystemMessage(msgs[i]) && msgs[i].photo_path && !isClosingPhoto(msgs[i])) return i; return -1 })()
  const lastEndAskIdx = (() => { for (let i = msgs.length - 1; i >= 0; i--) if (isSystemMessage(msgs[i]) && /^Le prestataire indique avoir terminé/.test(msgs[i].body || '')) return i; return -1 })()
  const lastInsReq = (() => { for (let i = msgs.length - 1; i >= 0; i--) if (isSystemMessage(msgs[i]) && isInsuranceRequest(msgs[i].body)) return i; return -1 })()
  const insurancePending = lastInsReq >= 0 && !msgs.slice(lastInsReq + 1).some(m => isSystemMessage(m) && isInsuranceSent(m.body) && m.sender_id === tx?.seller_id)
  const txOpen = !!tx && tx.status !== 'cancelled'
  // Annulation façon Uber : gratuite avant le départ du prestataire, payante une fois en route,
  // impossible une fois arrivé (passe alors par un litige).
  const canCancel = !!tx && !!userId && !tx.arrived_at && !['cancelled', 'completed', 'released'].includes(tx.status)
  const cancelLabel = (tx?.en_route_at && userId === tx?.buyer_id) ? 'Annuler (motif ou frais)' : tx?.price_confirmed ? 'Annuler cette réservation' : 'Annuler cette demande'
  // Prix écrit dans un message alors qu'aucun tarif n'est validé : rappel sous le dernier message concerné.
  const priceHintId = (() => {
    if (!tx || tx.price_confirmed || tx.status !== 'pending') return null
    for (let i = msgs.length - 1; i >= 0; i--) {
      const m = msgs[i]
      if (m.kind !== 'offer' && !isSystemMessage(m) && mentionsPrice(m.body)) return m.id
    }
    return null
  })()
  const hoursWithoutRate = !!newIncludedHours && Number(newIncludedHours) > 0 && !(Number(newHourly) > 0)
  const offerRecap = (() => {
    const cents = Math.round(Number(newAmount || 0) * 100)
    if (!(cents > 0) || !rates || !tx) return ''
    const hourly = Number(newHourly) > 0 ? Math.round(Number(newHourly) * 100) : null
    const hours = hourly && Number(newIncludedHours) > 0 ? Number(newIncludedHours) : null
    const total = cents + Math.round(cents * rates.buyer)
    const payout = cents - Math.round(cents * rates.seller)
    const shape = hourly && hours != null
      ? ` · ${hours} h incluse${hours > 1 ? 's' : ''}, puis ${EUR(hourly)}/h au-delà`
      : hourly ? ` · estimation, facturé ${EUR(hourly)}/h selon le temps réel` : ''
    return userId === tx.seller_id
      ? `Le client paie ${EUR(total)} · Vous percevez ${EUR(payout)} après commission PING${shape}`
      : `Vous paierez ${EUR(total)}, frais de service inclus${shape}`
  })()

  // Lecture aérée (24/11) : espace particulier seulement (le client de la mission) ; le prestataire garde ses tailles.
  const A = !!tx && !!userId && userId === tx.buyer_id
  return (
    <div className={A ? 'aere a-lift chat-aere' : undefined} style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column', background: A ? '#fff' : '#F3F6F5', fontFamily: 'Inter, sans-serif' }}>
      {/* Header — style /demo v_chat */}
      <div className="ping-chatbar">
        <button type="button" className="ic" aria-label="Retour" style={{ width: 44, height: 44, minWidth: 44, borderRadius: 12, display: 'grid', placeItems: 'center', cursor: 'pointer', border: 'none', background: 'transparent', padding: 0, marginLeft: -6 }} onClick={() => router.back()}>
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#123644" strokeWidth="2"><path d="M15 6l-6 6 6 6" /></svg>
        </button>
        {otherId && <Avatar url={otherPhoto} name={counterpart} size={36} style={{ marginRight: 10 }} />}
        <b role={A && tx?.seller_id ? 'link' : undefined} tabIndex={A && tx?.seller_id ? 0 : undefined}
          onClick={A && tx?.seller_id ? () => router.push(`/pro/${tx.seller_id}`) : undefined}
          onKeyDown={A && tx?.seller_id ? e => { if (e.key === 'Enter') router.push(`/pro/${tx.seller_id}`) } : undefined}
          aria-label={A && tx?.seller_id ? `${counterpart} : voir la fiche` : undefined}
          style={{ fontFamily: 'var(--fh)', fontWeight: 700, fontSize: 16, flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', cursor: A && tx?.seller_id ? 'pointer' : undefined, minHeight: 44, display: 'flex', alignItems: 'center' }}>
          {counterpart}
          {clientRating && <span style={{ fontFamily: 'Inter, sans-serif', fontSize: 11.5, fontWeight: 700, color: '#8a6520', marginLeft: 8 }}>★ {clientRating.avg.toFixed(1).replace('.', ',')} ({clientRating.n})</span>}
        </b>
        {/* Montant affiché : le prix validé, sinon l'offre en attente (et non un ancien prix de départ). */}
        {tx && (tx.price_confirmed ? tx.subtotal_cents > 0 : (pendingOffer?.offer_cents || tx.subtotal_cents > 0)) && (
          <button type="button" aria-label="Détails de la mission : accord, prix, rendez-vous" onClick={() => router.push(`/mission/${transactionId}/commande`)}
            style={{ padding: '6px 11px', minHeight: 44, border: 'none', borderRadius: 999, background: 'var(--paper)', color: 'var(--slate)', fontSize: 11.5, fontWeight: 700, flexShrink: 0, whiteSpace: 'nowrap', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
            {tx.price_confirmed ? EUR(tx.subtotal_cents)
              : pendingOffer?.offer_cents ? `${EUR(pendingOffer.offer_cents)} · offre en attente`
                : `${EUR(tx.subtotal_cents)} · à valider`}
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" aria-hidden="true"><path d="M9 6l6 6-6 6" /></svg>
          </button>
        )}
        <button type="button" onClick={openReporting} aria-label="Signaler un problème" style={{ border: 'none', background: 'none', minHeight: 44, minWidth: 44, padding: '0 4px 0 6px', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 1, flexShrink: 0, cursor: 'pointer', color: '#4E6470' }}>
          <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="#4E6470" strokeWidth="2" aria-hidden="true"><path d="M5 3v18" /><path d="M5 4h11l-1.5 4L16 12H5" /></svg>
          {!A && <span style={{ fontSize: 10.5, fontWeight: 700, lineHeight: 1 }}>Signaler</span>}
        </button>
        {canCancel && (
          <span style={{ position: 'relative', flexShrink: 0 }}>
            <button type="button" onClick={() => setMoreOpen(o => !o)} aria-label="Plus d’actions" aria-haspopup="menu" aria-expanded={moreOpen}
              style={{ width: 44, height: 44, border: 'none', background: 'none', borderRadius: 12, display: 'grid', placeItems: 'center', cursor: 'pointer', color: '#4E6470', marginRight: -6 }}>
              <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="5" cy="12" r="2" /><circle cx="12" cy="12" r="2" /><circle cx="19" cy="12" r="2" /></svg>
            </button>
            {moreOpen && (
              <>
                <div onClick={() => setMoreOpen(false)} style={{ position: 'fixed', inset: 0, zIndex: 40 }} />
                <div role="menu" style={{ position: 'absolute', right: -6, top: 48, zIndex: 41, minWidth: 250, background: '#fff', borderRadius: 14, boxShadow: '0 10px 30px rgba(18,54,68,.22)', border: '1px solid #E7EDEB', padding: 6 }}>
                  <button type="button" role="menuitem" onClick={() => { setMoreOpen(false); setCancelOpen(true) }}
                    style={{ width: '100%', minHeight: 48, display: 'flex', alignItems: 'center', gap: 10, border: 'none', background: 'none', borderRadius: 10, padding: '0 12px', textAlign: 'left', cursor: 'pointer', color: '#B3402F', fontWeight: 700, fontSize: 13.5 }}>
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><circle cx="12" cy="12" r="9" /><path d="M9 9l6 6M15 9l-6 6" /></svg>
                    {cancelLabel}
                  </button>
                </div>
              </>
            )}
          </span>
        )}
      </div>

      {/* Bandeau de la maquette (docs/maquette/maquette-ping-v11.html, .maskb) : texte copié tel quel. */}
      <div style={{ background: 'rgba(18,179,156,.1)', color: '#0B6F63', fontSize: A ? 15 : 11.5, lineHeight: A ? 1.5 : undefined, fontWeight: 600, textAlign: 'center', padding: A ? '12px 20px' : '8px 16px' }}>Téléphone et e-mail restent masqués : tout passe par PING</div>

      {tx && userId && tx.buyer_id !== tx.seller_id && <ChatOrderStrip tx={tx} refreshKey={String(reportSent)} />}

      {tx && tx.buyer_id === tx.seller_id && (
        <div style={{ margin: '10px 16px 0', padding: '10px 14px', borderRadius: 14, background: 'rgba(229,72,77,.08)', color: '#B3402F', fontSize: 12.5, fontWeight: 600, lineHeight: 1.5 }}>
          Mission de test invalide : vous êtes à la fois le client et le prestataire. Elle ne correspond à aucun vrai parcours et sera supprimée.
        </div>
      )}

      {/* Notes personnelles du prestataire sur ce client (jamais visibles du client). */}
      {tx && userId === tx.seller_id && clientNotes.length > 0 && (
        <div style={{ margin: '10px 16px 0', padding: '10px 14px', borderRadius: 14, background: '#fff', border: '1.5px solid #DCE5E3' }}>
          <div style={{ fontSize: 10.5, fontWeight: 700, color: '#4E6470', textTransform: 'uppercase', letterSpacing: '.05em', marginBottom: 4 }}>
            Vos notes personnelles sur ce client · visibles de vous seul
          </div>
          {clientNotes.map((n, i) => (
            <p key={i} style={{ fontSize: 13, color: '#3d5560', lineHeight: 1.5, margin: i ? '6px 0 0' : 0 }}>
              {n.note}
              <span style={{ color: '#4E6470', fontSize: 11 }}> · {new Date(n.created_at).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' })}</span>
            </p>
          ))}
        </div>
      )}

      {/* Récapitulatif complet (contrat, durée, montants, avis, litige, factures), des deux côtés. */}
      {tx && userId && tx.buyer_id !== tx.seller_id && (
        <MissionRecap tx={tx} userId={userId} counterpart={counterpart}
          address={userId === tx.buyer_id || (accepted && (!payOn || ['held', 'released'].includes(tx.payment_status)) && addressUsable(tx.address_status)) ? reqAddr : null}
          refreshKey={`${myReview?.stars ?? ''}-${myClientReview?.stars ?? ''}-${myClientReview?.is_public ?? ''}-${reportSent}`} />
      )}

      {/* Le prestataire annonce son depart ; le client suit l'approche. */}
      {tx && userId && (
        <DepartureBar tx={tx} userId={userId} onChange={setTx}
          address={(userId === tx.buyer_id || (accepted && (!payOn || ['held', 'released'].includes(tx.payment_status)) && addressUsable(tx.address_status))) ? reqAddr : null}
          confirmed={!!tx && !!tx.price_confirmed && accepted} />
      )}

      {/* Report, absence du prestataire, clôture sur preuve, annulation (056). */}
      {tx && userId && tx.buyer_id !== tx.seller_id && (
        <MissionActions tx={tx} userId={userId} onChange={patch => setTx((t: any) => ({ ...t, ...patch }))}
          cancelRequest={cancelOpen} onCancelClose={() => setCancelOpen(false)} />
      )}
      {tx && userId && tx.buyer_id === tx.seller_id && (
        cancelOpen && <CancelSheet tx={tx} userId={userId} open onClose={() => setCancelOpen(false)} onDone={patch => setTx((t: any) => ({ ...t, ...patch }))} />
      )}

      {/* Récapitulatif de la demande : ce que le client a demandé, visible des deux côtés. */}
      {tx && req && (req.title || req.description || req.desired_date || req.budget_max_cents || req.budget_min_cents) && (
        <details className="a-more" open={!A} style={{ margin: '10px 16px 0', background: '#fff', border: A ? 'none' : '1px solid #E7EDEB', borderRadius: 14, padding: A ? 0 : '10px 14px' }}>
          <summary style={{ display: A ? 'flex' : 'none', minHeight: 48, gap: 8, fontSize: 15, color: '#123644', fontWeight: 700, overflow: 'hidden' }}>
            <span style={{ flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>Demande{req.category ? ` · ${TRADES[req.category] || req.category}` : ''}{(req.title || req.description) ? ` : ${req.title || req.description}` : ''}</span>
          </summary>
          <div style={{ fontSize: 10.5, fontWeight: 700, color: '#4E6470', textTransform: 'uppercase', letterSpacing: '.04em' }}>
            Demande{req.category ? ` · ${TRADES[req.category] || req.category}` : ''}
          </div>
          {req.title && <div style={{ fontFamily: 'Quicksand, sans-serif', fontWeight: 700, fontSize: 14, color: '#123644', marginTop: 2 }}>{req.title}</div>}
          {req.description && <div style={{ fontSize: 12.5, color: '#3d5560', lineHeight: 1.5, marginTop: 3 }}>{req.description}</div>}
          <div style={{ marginTop: 6 }}><RequestDetails request={req} compact /></div>
          <div style={{ fontSize: 11.5, color: '#4E6470', marginTop: 4 }}>
            {[
              req.desired_date ? `Souhaité le ${new Date(req.desired_date).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })}${req.desired_slot ? `, ${SLOT_LABEL[req.desired_slot] || req.desired_slot}` : ''}` : null,
              (req.budget_min_cents || req.budget_max_cents) ? `Budget ${req.budget_min_cents ? EUR(req.budget_min_cents) : ''}${req.budget_min_cents && req.budget_max_cents ? ' – ' : ''}${req.budget_max_cents ? EUR(req.budget_max_cents) : ''}` : null,
            ].filter(Boolean).join(' · ')}
          </div>
        </details>
      )}

      {/* Autre adresse proposée par le client : le prestataire la voit sans le numéro et l'accepte ou non. */}
      {tx && userId === tx.seller_id && accepted && tx.address_status === 'a_valider' && reqAddr && !['cancelled', 'completed', 'released'].includes(tx.status) && (
        <div style={{ margin: '10px 16px 0', background: '#fff', border: '1.5px solid #F2A93B', borderRadius: 14, padding: 14 }}>
          <div style={{ fontFamily: 'Quicksand, sans-serif', fontWeight: 700, fontSize: 14, color: '#123644' }}>Adresse d&apos;intervention à valider</div>
          <p style={{ fontSize: 12.5, color: '#4E6470', margin: '4px 0 8px', lineHeight: 1.5 }}>Le client demande une intervention ailleurs qu&apos;à l&apos;adresse de son profil. Le numéro vous est transmis si vous acceptez.</p>
          <div style={{ fontSize: 14, fontWeight: 700, color: '#123644', marginBottom: 10 }}>{maskAddress(reqAddr)}</div>
          <div style={{ display: 'flex', gap: 8 }}>
            <button onClick={() => answerAddress(true)} disabled={addrBusy} style={{ flex: 1, minHeight: 44, padding: 11, borderRadius: 999, border: 'none', background: '#0B8374', color: '#fff', fontWeight: 700, cursor: 'pointer' }}>Accepter</button>
            <button onClick={() => answerAddress(false)} disabled={addrBusy} style={{ flex: 1, minHeight: 44, padding: 11, borderRadius: 999, border: '1px solid #DCE5E3', background: '#fff', color: '#123644', fontWeight: 700, cursor: 'pointer' }}>Refuser</button>
          </div>
        </div>
      )}
      {tx && userId === tx.buyer_id && tx.address_status === 'a_valider' && !['cancelled', 'completed', 'released'].includes(tx.status) && (
        <div style={{ margin: '10px 16px 0', padding: '10px 14px', borderRadius: 14, background: 'rgba(242,169,59,.12)', color: '#8a6520', fontSize: 12.5, fontWeight: 600 }}>
          Adresse d&apos;intervention en attente de validation par le prestataire.
        </div>
      )}

      {/* Réservation directe à accepter (052) : Accepter / Refuser (prestataire), en attente ou refusée (client). */}
      {tx && userId && (bookingPending(tx) || bookingEnded(tx)) && (
        <BookingCard tx={tx} userId={userId} counterpart={counterpart} style={{ margin: '10px 16px 0' }}
          onChange={patch => setTx((t: any) => ({ ...t, ...patch }))} />
      )}

      {/* Rendez-vous : le client complète l'adresse et l'heure dès que le tarif est validé. */}
      {tx && userId && tx.price_confirmed && accepted && !['cancelled', 'completed', 'released'].includes(tx.status) && (
        (!reqAddr || !tx.scheduled_at || tx.address_status === 'refusee') ? (
          userId === tx.buyer_id ? (
            <div style={{ margin: '10px 16px 0', background: '#fff', border: '1.5px solid #12B39C', borderRadius: 14, padding: 14 }}>
              <div style={{ fontFamily: 'Quicksand, sans-serif', fontWeight: 700, fontSize: 14, color: '#123644' }}>Fixez le rendez-vous</div>
              <p style={{ fontSize: 12, color: '#4E6470', margin: '3px 0 10px', lineHeight: 1.5 }}>Le tarif est validé. L&apos;adresse n&apos;est transmise qu&apos;au prestataire de cette mission.</p>
              {tx.address_status === 'refusee' && (
                <p style={{ fontSize: 12.5, color: '#B3402F', fontWeight: 600, margin: '0 0 10px' }}>Le prestataire n&apos;intervient pas à l&apos;adresse proposée : choisissez-en une autre.</p>
              )}
              <div style={{ marginBottom: 12 }}><AddressChoice profileAddress={myProfileAddr} value={rdvChoice} onChange={setRdvChoice} /></div>
              <label style={{ display: 'block', fontSize: 11, fontWeight: 700, color: '#4E6470', textTransform: 'uppercase', letterSpacing: '.03em', marginBottom: 5 }}>Date et heure</label>
              <div style={{ marginTop: 6 }}><DayTimePicker value={rdvAt} onChange={setRdvAt} /></div><div style={{ height: 10 }} />
              {rdvError && <p style={{ color: '#B3402F', fontSize: 12, margin: '0 0 8px' }}>{rdvError}</p>}
              <button onClick={saveRdv} disabled={rdvSaving} style={{ width: '100%', minHeight: 48, padding: 12, borderRadius: 999, border: 'none', background: '#0B8374', color: '#fff', fontFamily: 'Quicksand, sans-serif', fontWeight: 700, fontSize: 14, cursor: 'pointer', opacity: rdvSaving ? 0.7 : 1 }}>
                {rdvSaving ? 'Enregistrement…' : 'Confirmer le rendez-vous'}
              </button>
              <button onClick={() => router.push(`/mission/${tx.id}/jour`)} style={{ display: 'block', margin: '8px auto 0', minHeight: 44, padding: '0 12px', border: 'none', background: 'none', color: '#0B8374', fontWeight: 700, fontSize: 13, textDecoration: 'underline', cursor: 'pointer' }}>
                Mes codes QR (arrivée et fin)
              </button>
            </div>
          ) : (
            <div style={{ margin: '10px 16px 0', padding: '10px 14px', borderRadius: 14, background: 'rgba(242,169,59,.12)', color: '#8a6520', fontSize: 12.5, fontWeight: 600 }}>
              Tarif validé — en attente de l&apos;adresse et de l&apos;heure du rendez-vous par le client.
            </div>
          )
        ) : (
          <div style={{ margin: '10px 16px 0', background: '#fff', border: '1px solid #E7EDEB', borderRadius: 14, padding: '10px 14px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#0B8374" strokeWidth="2" style={{ flexShrink: 0 }}><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M3 10h18M8 3v4M16 3v4" /></svg>
              <span style={{ flex: 1, minWidth: 0, fontSize: 12.5, color: '#123644', fontWeight: 600 }}>Rendez-vous {rdvLabel(tx.scheduled_at)}</span>
              {/* Billet de mission : accès rapide à l'écran « Mission du jour » (QR / scanner / client absent / fin). */}
              {!tx.completed_at && (
                <button onClick={() => router.push(`/mission/${tx.id}/jour`)} style={{ border: 'none', background: '#0B8374', color: '#fff', borderRadius: 999, padding: '0 14px', minHeight: 44, fontWeight: 700, fontSize: 12, cursor: 'pointer', flexShrink: 0, whiteSpace: 'nowrap' }}>
                  {isTodayMission(tx) ? 'Mission du jour' : userId === tx.buyer_id ? 'Mes codes QR' : 'Voir la mission'}
                </button>
              )}
            </div>
            {/* Frise de suivi (lot 30) : Confirmée → En route → Sur place → Terminée → Facturée. */}
            <div style={{ marginTop: 8 }}><MissionSuivi tx={tx} compact airy={A} /></div>
            {/* Jour J (13/12, Romain) : le code d'accès et le QR arrivent dans le chat 1 h avant le rendez-vous. */}
            {userId === tx.buyer_id && accessCodeDue(tx) && <AccessCodeCard txId={tx.id} proName={counterpart || undefined} />}
            {/* Rendez-vous confirmé : l'ajouter à Google Agenda ou au calendrier du téléphone (adresse : client seulement, règle 4). */}
            {!tx.arrived_at && !tx.completed_at && !accessCodeDue(tx) && new Date(tx.scheduled_at).getTime() > Date.now() && (
              <AddToCalendar txId={tx.id} start={tx.scheduled_at} minutes={Math.round(Number(tx.included_hours || 2) * 60)}
                title={`PING · ${userId === tx.buyer_id ? 'avec' : 'chez'} ${counterpart || 'rendez-vous'}`}
                place={userId === tx.buyer_id ? reqAddr || null : null} />
            )}
            {/* Commande validée (maquette 18/11) : ce que chacun paie ou perçoit, puis la présence du client (048). */}
            {!tx.arrived_at && tx.status === 'pending' && (
              <div style={{ marginTop: 10, borderTop: '1px solid #EEF2F1', paddingTop: 10 }}>
                {userId === tx.buyer_id && hasProcess(pst) && !pst?.client_presence ? (
                  <>
                    <div style={{ fontFamily: 'Quicksand, sans-serif', fontWeight: 700, fontSize: 14, color: '#123644' }}>Commande validée. Serez-vous sur place ?</div>
                    <div style={{ margin: '6px 0 10px' }}><OrderCardLink tx={tx} asSeller={false} counterpart={counterpart || undefined} payOn={payOn} /></div>
                    <PresenceChoice txId={tx.id} presence={null} proName={counterpart || undefined} compact
                      onChange={(p: ClientPresence) => { setPst(s => s ? { ...s, client_presence: p } : s); setMsgTick(t => t + 1) }} />
                  </>
                ) : (
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                    {hasProcess(pst) && (userId === tx.buyer_id && pst?.client_presence
                      ? <div style={{ flex: '1 1 100%' }}><PresenceChoice txId={tx.id} presence={pst.client_presence} proName={counterpart || undefined} toggle
                          onChange={(p: ClientPresence) => { setPst(s => s ? { ...s, client_presence: p } : s); setMsgTick(t => t + 1) }} /></div>
                      : <PresenceTag presence={pst?.client_presence} asSeller={userId === tx.seller_id} />)}
                    <div style={{ flex: '1 1 100%', minWidth: 0 }}><OrderCardLink tx={tx} asSeller={userId === tx.seller_id} counterpart={counterpart || undefined} payOn={payOn} /></div>
                  </div>
                )}
              </div>
            )}
            {/* Le client a envoyé son code (048) : le prestataire le saisit dans la mission du jour. */}
            {userId === tx.seller_id && hasProcess(pst) && (['arrivee', 'fin'] as const).some(ph => pst?.remote?.[ph]?.etat === 'en_attente' && pst?.remote?.[ph]?.code_sent_at) && (
              <button onClick={() => router.push(`/mission/${tx.id}/jour`)} style={{ marginTop: 10, width: '100%', minHeight: 48, border: 'none', borderRadius: 999, background: '#B3402F', color: '#fff', fontWeight: 700, fontSize: 13.5, cursor: 'pointer' }}>
                {counterpart || 'Le client'} vous a envoyé son code : le saisir
              </button>
            )}
          </div>
        )
      )}

      {/* Mission terminée : la frise reste visible, toutes étapes cochées (la facture est posée à la fin). */}
      {tx && tx.price_confirmed && ['completed', 'released'].includes(tx.status) && (
        <div style={{ margin: '10px 16px 0', background: '#fff', border: '1px solid #E7EDEB', borderRadius: 14, padding: '10px 14px' }}>
          <MissionSuivi tx={tx} compact airy={A} />
        </div>
      )}

      {/* Mission terminée : la facture est dans le récapitulatif ci-dessus (bouton « Voir les factures »). */}

      {/* Annulation façon Uber : gratuite avant le départ du prestataire, payante
          une fois en route, impossible une fois arrivé (QR scanné — passe alors
          par un litige, pas une annulation). Rend réelle la promesse affichée à
          la réservation (mission/new) plutôt que de la laisser sans mécanisme. */}
      {/* L'annulation est dans le menu « … » de l'en-tête (canCancel). */}
      {tx && tx.status === 'cancelled' && (
        <div style={{ padding: '8px 16px', textAlign: 'center', fontSize: 11.5, fontWeight: 700, color: '#4E6470' }}>
          {tx.booking_status === 'refusee' ? 'Réservation refusée par le prestataire' : tx.booking_status === 'expiree' ? 'Réservation expirée' : tx.price_confirmed ? 'Réservation annulée' : 'Demande annulée'}
        </div>
      )}

      {tx && userId && askReview && (
        <ReviewModal
          open={askReview}
          onClose={() => setAskReview(false)}
          transactionId={tx.id}
          raterId={userId}
          rateeId={tx.seller_id}
          proName={counterpart}
          onSubmitted={(r) => setMyReview(r)}
        />
      )}

      {tx && userId && userId === tx.seller_id && askClientReview && (
        <ClientReviewModal
          open={askClientReview}
          onClose={() => setAskClientReview(false)}
          transactionId={tx.id}
          raterId={userId}
          clientId={tx.buyer_id}
          clientName={counterpart}
          onSubmitted={(r) => setMyClientReview(r)}
        />
      )}

      {/* Volet rendu dans <body> (portail) : toujours au-dessus de la barre de saisie collante et de la barre
          du bas, quel que soit le contexte d'empilement de la page (audit 19/11 bis n° 11). */}
      {reporting && typeof document !== 'undefined' && createPortal(
        <div onClick={() => setReporting(false)} style={{ position: 'fixed', inset: 0, background: 'rgba(18,54,68,.4)', display: 'flex', justifyContent: 'center', alignItems: 'flex-end', zIndex: 2000 }}>
          <div role="dialog" aria-modal="true" aria-label="Signaler ou ouvrir un litige" onClick={e => e.stopPropagation()} style={{ background: '#fff', width: '100%', maxWidth: 480, borderRadius: '20px 20px 0 0', padding: '20px 20px calc(20px + env(safe-area-inset-bottom, 0px))', maxHeight: '92dvh', overflowY: 'auto', overscrollBehavior: 'contain' }}>
            {reportKind === 'choix' ? (
              <>
                <h3 style={{ fontFamily: 'Quicksand, sans-serif', fontSize: 16, color: '#123644', marginBottom: 4 }}>Signaler</h3>
                <p style={{ fontSize: 12.5, color: '#4E6470', marginBottom: 14 }}>Que souhaitez-vous faire ?</p>
                <button type="button" onClick={() => setReportKind('signalement')} style={{ display: 'block', width: '100%', textAlign: 'left', padding: '14px 16px', borderRadius: 14, border: '1px solid #DCE5E3', background: '#fff', marginBottom: 10, cursor: 'pointer' }}>
                  <b style={{ display: 'block', fontFamily: 'Quicksand, sans-serif', fontSize: 14.5, color: '#123644' }}>Signaler l&apos;échange à PING</b>
                  <span style={{ display: 'block', fontSize: 12.5, color: '#4E6470', marginTop: 3, lineHeight: 1.45 }}>Propos déplacés, coordonnées partagées, demande suspecte. Privé : seul PING le lit, l&apos;autre personne n&apos;est pas prévenue.</span>
                </button>
                <button type="button" onClick={() => setReportKind('litige')} style={{ display: 'block', width: '100%', textAlign: 'left', padding: '14px 16px', borderRadius: 14, border: '1px solid #DCE5E3', background: '#fff', marginBottom: 6, cursor: 'pointer' }}>
                  <b style={{ display: 'block', fontFamily: 'Quicksand, sans-serif', fontSize: 14.5, color: '#123644' }}>Ouvrir un litige sur la prestation</b>
                  <span style={{ display: 'block', fontSize: 12.5, color: '#4E6470', marginTop: 3, lineHeight: 1.45 }}>Prestation non réalisée, qualité, retard, montant. Visible des deux parties, qui ont 48 h pour répondre.</span>
                </button>
              </>
            ) : reportKind === 'signalement' ? (
              sigSent ? (
                <>
                  <h3 style={{ fontFamily: 'Quicksand, sans-serif', fontSize: 16, color: '#123644', marginBottom: 6 }}>Signalement transmis</h3>
                  <p style={{ fontSize: 12.5, color: '#4E6470', marginBottom: 14, lineHeight: 1.5 }}>Merci. L&apos;équipe PING l&apos;examine ; l&apos;autre personne n&apos;en est pas informée. Si la prestation elle-même pose problème, vous pouvez aussi ouvrir un litige.</p>
                  <button onClick={() => { setReporting(false); setSigSent(false) }} style={{ width: '100%', padding: 14, borderRadius: 999, border: 'none', background: '#123644', color: '#fff', fontFamily: 'Quicksand, sans-serif', fontWeight: 700, fontSize: 14 }}>Fermer</button>
                </>
              ) : (
                <>
                  <h3 style={{ fontFamily: 'Quicksand, sans-serif', fontSize: 16, color: '#123644', marginBottom: 4 }}>Signaler l&apos;échange à PING</h3>
                  <p style={{ fontSize: 12.5, color: '#4E6470', marginBottom: 12 }}>Privé : seul PING lit ce signalement.</p>
                  <label htmlFor="sig-cat" style={{ display: 'block', fontSize: 11, fontWeight: 700, color: '#4E6470', textTransform: 'uppercase', letterSpacing: '.03em', margin: '0 0 5px' }}>Motif</label>
                  <select id="sig-cat" value={sigCat} onChange={e => { setSigCat(e.target.value); setSigErr('') }}
                    style={{ width: '100%', padding: '12px 12px', borderRadius: 12, border: '1px solid #DCE5E3', fontSize: 14, marginBottom: 10, background: '#fff', fontFamily: 'inherit' }}>
                    <option value="">Choisir…</option>
                    {REPORT_CATEGORIES.map(c => <option key={c.key} value={c.key}>{c.label}</option>)}
                  </select>
                  <label htmlFor="sig-body" style={{ display: 'block', fontSize: 11, fontWeight: 700, color: '#4E6470', textTransform: 'uppercase', letterSpacing: '.03em', margin: '0 0 5px' }}>Ce qui s&apos;est passé</label>
                  <textarea id="sig-body" value={sigBody} onChange={e => { setSigBody(e.target.value); setSigErr('') }} rows={4} maxLength={2000}
                    style={{ width: '100%', padding: '13px 14px', borderRadius: 12, border: '1px solid #DCE5E3', fontSize: 14, marginBottom: 12, fontFamily: 'inherit' }} />
                  {sigErr && <p role="alert" style={{ color: '#B3402F', fontSize: 12, margin: '-4px 0 10px' }}>{sigErr}</p>}
                  <button onClick={submitSignalement} disabled={sigBusy} style={{ width: '100%', padding: 14, borderRadius: 999, border: 'none', background: '#123644', color: '#fff', fontFamily: 'Quicksand, sans-serif', fontWeight: 700, fontSize: 14, opacity: sigBusy ? .6 : 1 }}>
                    {sigBusy ? 'Envoi…' : 'Envoyer à PING'}
                  </button>
                  <button type="button" onClick={() => setReportKind('choix')} style={{ display: 'block', minHeight: 44, minWidth: 88, padding: '0 16px', margin: '6px auto 0', border: 'none', background: 'none', borderRadius: 999, color: '#4E6470', fontSize: 13, fontWeight: 700, cursor: 'pointer' }}>Retour</button>
                </>
              )
            ) : reportSent ? (
              <>
                <h3 style={{ fontFamily: 'Quicksand, sans-serif', fontSize: 16, color: '#123644', marginBottom: 6 }}>Litige ouvert</h3>
                <p style={{ fontSize: 12.5, color: '#4E6470', marginBottom: 14 }}>C'est publié dans la conversation et visible dans "Litiges" pour les deux parties.</p>
                <button onClick={() => { setReporting(false); setReportSent(false) }} style={{ width: '100%', padding: 14, borderRadius: 999, border: 'none', background: '#123644', color: '#fff', fontFamily: 'Quicksand, sans-serif', fontWeight: 700, fontSize: 14 }}>Fermer</button>
              </>
            ) : (
              <>
                {!incidentOpen(tx) ? (<>
                <h3 style={{ fontFamily: 'Quicksand, sans-serif', fontSize: 16, color: '#123644', marginBottom: 4 }}>Délai dépassé</h3>
                <p style={{ fontSize: 12.5, color: '#4E6470', marginBottom: 14 }}>Un incident se signale dans les {INCIDENT_WINDOW_H} h qui suivent la fin de la mission. Ce délai est passé : le paiement est libéré au prestataire et un litige n&apos;est plus possible.</p>
                <button onClick={() => setReporting(false)} style={{ width: '100%', padding: 14, borderRadius: 999, border: 'none', background: '#123644', color: '#fff', fontFamily: 'Quicksand, sans-serif', fontWeight: 700, fontSize: 14 }}>Fermer</button>
                </>) : (<>
                <h3 style={{ fontFamily: 'Quicksand, sans-serif', fontSize: 16, color: '#123644', marginBottom: 4 }}>Signaler un problème</h3>
                <p style={{ fontSize: 12.5, color: '#4E6470', marginBottom: 14 }}>Choisissez un motif et décrivez ce qui ne va pas : c'est tracé et visible par les deux parties, qui disposent de 48 h pour répondre.{incidentDeadlineLabel(tx) ? ` Signalement possible ${incidentDeadlineLabel(tx)}, ensuite le paiement est libéré.` : ''}</p>
                <DisputeFields value={reportExtra} onChange={setReportExtra} />
                <label htmlFor="dispute-reason" style={{ display: 'block', fontSize: 11, fontWeight: 700, color: '#4E6470', textTransform: 'uppercase', letterSpacing: '.03em', margin: '0 0 5px' }}>Ce qui ne va pas</label>
                <textarea id="dispute-reason" value={reportReason} onChange={e => { setReportReason(e.target.value); setReportError('') }} rows={3} maxLength={2000}
                  placeholder="Décrivez les faits : ce qui était prévu, ce qui s’est passé."
                  style={{ width: '100%', boxSizing: 'border-box', padding: '13px 14px', borderRadius: 12, border: '1px solid #DCE5E3', fontSize: 14, marginBottom: 14, fontFamily: 'inherit' }} />
                {reportError && <p style={{ color: '#B3402F', fontSize: 12, margin: '-6px 0 10px' }}>{reportError}</p>}
                <button onClick={submitReport} disabled={reportBusy} style={{ width: '100%', padding: 14, borderRadius: 999, border: 'none', background: '#FF7A66', color: '#fff', fontFamily: 'Quicksand, sans-serif', fontWeight: 700, fontSize: 14, opacity: reportBusy ? .6 : 1 }}>
                  {reportBusy ? 'Envoi…' : 'Ouvrir le litige'}
                </button>
                </>)}
                {reportsOn && (
                  <button type="button" onClick={() => setReportKind('choix')} style={{ display: 'block', minHeight: 44, minWidth: 88, padding: '0 16px', margin: '6px auto 0', border: 'none', background: 'none', borderRadius: 999, color: '#4E6470', fontSize: 13, fontWeight: 700, cursor: 'pointer' }}>Retour</button>
                )}
              </>
            )}
          </div>
        </div>,
        document.body
      )}

      {editingPrice && (
        <div onClick={() => setEditingPrice(false)} style={{ position: 'fixed', inset: 0, background: 'rgba(18,54,68,.4)', display: 'flex', justifyContent: 'center', alignItems: 'flex-end', zIndex: 2000 }}>
          <div role="dialog" aria-modal="true" aria-label="Signaler ou ouvrir un litige" onClick={e => e.stopPropagation()} style={{ background: '#fff', width: '100%', maxWidth: 480, borderRadius: '20px 20px 0 0', padding: 20 }}>
            <h3 style={{ fontFamily: 'Quicksand, sans-serif', fontSize: 16, color: '#123644', marginBottom: 4 }}>{lastOfferCents ? 'Faire une contre-proposition' : 'Proposer un tarif'}</h3>
            <p style={{ fontSize: 12.5, color: '#4E6470', marginBottom: 14 }}>Ce n'est pas appliqué tout de suite — l'autre partie doit valider dans la conversation, avec la photo si elle justifie le changement.</p>
            <label style={{ display: 'block', fontSize: 11, fontWeight: 700, color: '#4E6470', textTransform: 'uppercase', letterSpacing: '.03em', margin: '0 0 5px' }}>Montant (€)</label>
            <input type="number" inputMode="decimal" value={newAmount} onChange={e => { setNewAmount(e.target.value); setOfferErr(''); setOfferHighOk(false) }} min="0" step="0.5"
              placeholder={amountPlaceholder} onFocus={e => e.currentTarget.select()} aria-describedby="offer-amount-hint"
              style={{ width: '100%', padding: '13px 14px', borderRadius: 12, border: '1px solid #DCE5E3', fontSize: 15, marginBottom: 4 }} />
            <p id="offer-amount-hint" style={{ fontSize: 11.5, color: '#4E6470', margin: '0 0 10px' }}>
              {!(Number(newAmount) > 0) ? 'Indiquez un montant pour envoyer la proposition.'
                : (() => { const sug = !lastOfferCents && userId === tx?.seller_id ? offerSuggestion() : null
                  return sug && Math.round(Number(newAmount) * 100) === sug.cents ? `Suggestion : ${sug.label}. Modifiable.` : (budgetHint || 'Montant libre.') })()}
            </p>
            <div style={{ display: 'flex', gap: 8, marginBottom: 4 }}>
              <div style={{ flex: 1, minWidth: 0 }}>
                <label style={{ display: 'block', fontSize: 11, fontWeight: 700, color: '#4E6470', textTransform: 'uppercase', letterSpacing: '.03em', margin: '0 0 5px' }}>Heures incluses</label>
                <input type="number" inputMode="decimal" value={newIncludedHours} onChange={e => { setNewIncludedHours(e.target.value); setOfferErr('') }} min="0" step="0.5"
                  style={{ width: '100%', padding: '13px 14px', borderRadius: 12, border: '1px solid #DCE5E3', fontSize: 13.5 }} />
              </div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <label style={{ display: 'block', fontSize: 11, fontWeight: 700, color: '#4E6470', textTransform: 'uppercase', letterSpacing: '.03em', margin: '0 0 5px' }}>Tarif horaire (€/h)</label>
                <input type="number" inputMode="decimal" value={newHourly} onChange={e => { setNewHourly(e.target.value); setOfferErr('') }} min="0" step="0.5"
                  style={{ width: '100%', padding: '13px 14px', borderRadius: 12, border: '1px solid #DCE5E3', fontSize: 13.5 }} />
              </div>
            </div>
            <p style={{ fontSize: 11, color: '#4E6470', marginBottom: 10 }}>Les deux vides : prix fixe. Tarif horaire seul : le montant est une estimation, la facture suit les heures réelles. Les deux remplis : forfait avec dépassement au-delà des heures incluses.</p>
            <label style={{ display: 'block', fontSize: 11, fontWeight: 700, color: '#4E6470', textTransform: 'uppercase', letterSpacing: '.03em', margin: '0 0 5px' }}>Motif (facultatif)</label>
            <textarea value={newAmountReason} onChange={e => setNewAmountReason(e.target.value)} rows={2}
              style={{ width: '100%', padding: '13px 14px', borderRadius: 12, border: '1px solid #DCE5E3', fontSize: 14, marginBottom: 10, fontFamily: 'inherit' }} />
            <label style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '11px 14px', borderRadius: 12, border: '1px dashed #DCE5E3', marginBottom: 14, cursor: 'pointer' }}>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#4E6470" strokeWidth="2"><rect x="3" y="5" width="18" height="14" rx="2" /><circle cx="12" cy="12" r="3" /></svg>
              <span style={{ fontSize: 12.5, color: '#4E6470', fontWeight: 600 }}>{newAmountPhoto ? newAmountPhoto.name : 'Ajouter une photo à l\u2019appui (facultatif)'}</span>
              <input type="file" accept="image/*" onChange={e => setNewAmountPhoto(e.target.files?.[0] || null)} style={{ display: 'none' }} />
            </label>
            {offerRecap && (
              <div style={{ padding: '10px 14px', borderRadius: 12, background: 'rgba(18,179,156,.08)', color: '#123644', fontSize: 12.5, lineHeight: 1.5, marginBottom: 10 }}>
                {offerRecap}
              </div>
            )}
            {hoursWithoutRate && (
              <p style={{ color: '#B3402F', fontSize: 12, margin: '0 0 10px' }}>Heures incluses sans tarif horaire : indiquez le tarif appliqué au-delà, ou videz « Heures incluses ».</p>
            )}
            {offerErr && !hoursWithoutRate && <p style={{ color: '#B3402F', fontSize: 12, margin: '0 0 10px' }}>{offerErr}</p>}
            <button onClick={proposeOffer} disabled={sendingOffer || !(Number(newAmount) > 0) || hoursWithoutRate} style={{ width: '100%', padding: 14, borderRadius: 999, border: 'none', background: (sendingOffer || !(Number(newAmount) > 0) || hoursWithoutRate) ? '#DCE5E3' : '#12B39C', color: '#fff', fontFamily: 'Quicksand, sans-serif', fontWeight: 700, fontSize: 14 }}>
              {sendingOffer ? 'Envoi…' : offerHighOk ? 'Envoyer quand même' : 'Envoyer la proposition'}
            </button>
          </div>
        </div>
      )}

      {/* Bannière sécurité */}
      {A ? (
        <p style={{ padding: '16px 20px 0', margin: 0, fontSize: 15, lineHeight: 1.55, color: '#4E6470', textAlign: 'center' }}>
          Échangez ici : l&apos;adresse s&apos;affiche une fois la mission validée et réglée.
        </p>
      ) : (
      <div style={{ padding: '8px 16px', fontSize: 11.5, fontWeight: 600, textAlign: 'center', background: 'rgba(18,179,156,.1)', color: '#0B8374' }}>
        Téléphone et e-mail restent masqués : échangez ici, l&apos;adresse s&apos;affiche une fois la mission validée et réglée
      </div>
      )}

      {/* Client : demander l'attestation d'assurance du prestataire (transmise dans ce fil, lien de 7 jours). */}
      {txOpen && userId && userId === tx.buyer_id && tx.buyer_id !== tx.seller_id && (
        <div style={{ padding: '8px 16px 0', textAlign: 'center' }}>
          {insurancePending ? (
            <span style={{ fontSize: 11.5, fontWeight: 700, color: '#4E6470' }}>Attestation d&apos;assurance demandée au prestataire</span>
          ) : (
            <button onClick={requestInsurance} disabled={insuranceBusy}
              style={{ display: 'inline-flex', alignItems: 'center', gap: 6, minHeight: 44, border: '1px solid #DCE5E3', background: '#fff', color: '#123644', borderRadius: 999, padding: '0 16px', fontSize: 13, fontWeight: 700, cursor: 'pointer', opacity: insuranceBusy ? .6 : 1 }}>
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#0B8374" strokeWidth="2"><path d="M12 3l8 4v5c0 5-3.5 8-8 10-4.5-2-8-5-8-10V7z" /></svg>
              {insuranceBusy ? 'Envoi…' : 'Demander l’attestation d’assurance'}
            </button>
          )}
          {insuranceErr && <div style={{ color: '#B3402F', fontSize: 11.5, fontWeight: 600, marginTop: 4 }}>{insuranceErr}</div>}
        </div>
      )}

      {/* Messages */}
      <div style={{ flex: 1, overflowY: 'auto', padding: '16px', display: 'flex', flexDirection: 'column', gap: 10 }}>
        {msgs.length === 0 && (
          <div style={{ textAlign: 'center', padding: '32px 8px' }}>
            <div style={{ color: '#123644', fontFamily: 'Quicksand, sans-serif', fontWeight: 700, fontSize: 15, marginBottom: 6 }}>Démarrez la conversation</div>
            <div style={{ color: '#4E6470', fontSize: 12.5, lineHeight: 1.5, marginBottom: 12 }}>
              {tx && userId === tx.buyer_id ? 'Décrivez votre besoin : surface, date souhaitée, fréquence.' : 'Présentez-vous et posez vos questions avant de proposer un tarif.'}
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, justifyContent: 'center' }}>
              {(tx && userId === tx.buyer_id
                ? ['Bonjour, êtes-vous disponible cette semaine ?', 'Il s’agit d’un appartement de 60 m².', 'Quel serait votre tarif ?']
                : ['Bonjour, merci pour votre demande.', 'Quelle est la surface à traiter ?', 'Quel jour vous arrangerait ?']
              ).map(t => (
                <button key={t} type="button" onClick={() => setInput(t)}
                  style={{ minHeight: 44, padding: '0 14px', borderRadius: 999, border: '1px solid #DCE5E3', background: '#fff', color: '#123644', fontSize: 12.5, fontWeight: 600, cursor: 'pointer' }}>{t}</button>
              ))}
            </div>
          </div>
        )}
        {msgs.map((m, i) => {
          const msgDate = new Date(m.created_at)
          const showDatePill = i === 0 || !sameDay(msgDate, new Date(msgs[i - 1].created_at))
          const datePill = showDatePill ? (
            <div key={`date-${m.id}`} style={{ alignSelf: 'center', margin: '4px 0', padding: '5px 14px', borderRadius: 999, background: 'rgba(18,54,68,.06)', color: '#4E6470', fontSize: 11, fontWeight: 700 }}>
              {dayLabel(msgDate)}
            </div>
          ) : null

          // Messages de PING et fil du litige recopié dans la conversation (migration 059b).
          const special = specialChatKind(m as any, tx)
          if (special) return <Fragment key={m.id}>{datePill}<ChatSpecialCard m={m as any} tx={tx} userId={userId} kind={special} /></Fragment>
          if (m.kind === 'offer') {
            const mine = m.sender_id === userId
            return (
              <Fragment key={m.id}>
                {datePill}
                <div style={{ alignSelf: 'center', maxWidth: '90%', width: '100%', background: '#fff', border: '1.5px solid #12B39C', borderRadius: 16, padding: '16px 18px', boxShadow: '0 4px 16px rgba(18,179,156,.12)' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 7, marginBottom: 10 }}>
                  <span style={{ width: 22, height: 22, borderRadius: 7, background: 'rgba(18,179,156,.12)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#0B8374" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="M9 11l3 3L22 4" /><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11" /></svg>
                  </span>
                  <span style={{ fontSize: 10.5, fontWeight: 700, color: '#0B8374', textTransform: 'uppercase', letterSpacing: '.05em' }}>Proposition de tarif</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', gap: 10, marginBottom: m.body ? 6 : 0 }}>
                  <span style={{ fontSize: 12, color: '#4E6470', lineHeight: 1.4 }}>{m.body}</span>
                  <span style={{ fontFamily: 'Quicksand, sans-serif', fontWeight: 700, fontSize: 21, color: '#123644', whiteSpace: 'nowrap' }}>{EUR(m.offer_cents || 0)}</span>
                </div>
                {m.offer_hourly_cents != null && m.offer_included_hours != null && (
                  <div style={{ fontSize: 11, color: '#8a6520', marginBottom: 6 }}>
                    {m.offer_included_hours} h incluse{m.offer_included_hours > 1 ? 's' : ''}, puis {EUR(m.offer_hourly_cents)}/h au-delà
                  </div>
                )}
                {m.offer_hourly_cents != null && m.offer_included_hours == null && (
                  <div style={{ fontSize: 11, color: '#8a6520', marginBottom: 6 }}>
                    Estimation — facturé {EUR(m.offer_hourly_cents)}/h selon le temps réel
                  </div>
                )}
                {userId === tx?.seller_id && (m.offer_cents || 0) > 0 && tx?.subtotal_cents > 0 && (
                  <div style={{ fontSize: 11, color: '#4E6470', marginBottom: 6 }}>
                    Vous percevez environ {EUR(Math.round((m.offer_cents || 0) * (1 - (tx.seller_fee_cents || 0) / tx.subtotal_cents)))} après commission PING
                  </div>
                )}
                {m.photo_path && (
                  photoUrls[m.id]
                    ? <img src={photoUrls[m.id]} alt="Photo à l'appui" style={{ width: '100%', borderRadius: 10, marginTop: 8, display: 'block' }} />
                    : <div style={{ fontSize: 11, color: '#4E6470', marginTop: 8 }}>Photo jointe…</div>
                )}
                {m.offer_status === 'pending' && priceLocked && (
                  <div style={{ marginTop: 10, textAlign: 'center', fontSize: 11.5, fontWeight: 700, color: '#4E6470' }}>Tarif déjà validé : proposition sans effet</div>
                )}
                {m.offer_status === 'pending' && !priceLocked && !mine && (
                  <div style={{ display: 'flex', gap: 8, marginTop: 12 }}>
                    <button onClick={() => counterOffer(m)} style={{ flex: 1, minHeight: 44, padding: '0 10px', borderRadius: 999, border: '1px solid #DCE5E3', background: '#fff', color: '#4E6470', fontWeight: 700, fontSize: 12.5 }}>Refaire une proposition</button>
                    <button onClick={() => acceptOffer(m)} style={{ flex: 1, minHeight: 44, padding: '0 10px', borderRadius: 999, border: 'none', background: '#0B8374', color: '#fff', fontWeight: 700, fontSize: 12.5 }}>Accepter</button>
                  </div>
                )}
                {m.offer_status === 'pending' && !priceLocked && mine && (
                  <div style={{ marginTop: 10 }}>
                    <div style={{ textAlign: 'center', fontSize: 11.5, fontWeight: 700, color: '#8a6520', marginBottom: 8 }}>En attente de validation</div>
                    <button onClick={() => counterOffer(m)} style={{ width: '100%', minHeight: 44, padding: '0 12px', borderRadius: 999, border: '1px solid #DCE5E3', background: '#fff', color: '#0B8374', fontWeight: 700, fontSize: 12.5, cursor: 'pointer' }}>Modifier ma proposition</button>
                  </div>
                )}
                {m.offer_status === 'accepted' && (
                  <div style={{ marginTop: 10, textAlign: 'center', fontSize: 11.5, fontWeight: 700, color: '#0B8374' }}>✓ Accepté — appliqué à la mission</div>
                )}
                {m.offer_status === 'declined' && (
                  <div style={{ marginTop: 10, textAlign: 'center', fontSize: 11.5, fontWeight: 700, color: '#4E6470' }}>
                    {replacedAfter(m) ? 'Remplacé par une réservation' : 'Refusé'}
                  </div>
                )}
                </div>
              </Fragment>
            )
          }
          if (isSystemMessage(m)) {
            // Attestation d'assurance transmise : lien signé (7 jours) du bucket privé, posté par le prestataire.
            if (isInsuranceSent(m.body) && m.sender_id === tx?.seller_id) {
              const link = insuranceLink(m.body)
              const expired = Date.now() - new Date(m.created_at).getTime() > INSURANCE_LINK_DAYS * 24 * 3600 * 1000
              const until = m.body.match(/\(([^)]*)\)/)?.[1]
              return (
                <Fragment key={m.id}>
                  {datePill}
                  <div style={{ alignSelf: 'center', maxWidth: '90%', background: '#fff', border: '1.5px solid #12B39C', borderRadius: 16, padding: '12px 16px', textAlign: 'center' }}>
                    <div style={{ fontSize: 12.5, fontWeight: 700, color: '#123644' }}>Attestation d&apos;assurance transmise par le prestataire</div>
                    <div style={{ fontSize: 11, color: '#4E6470', marginTop: 2 }}>{expired ? 'Lien expiré : demandez-la à nouveau si besoin.' : until ? `Visible des seules parties de cette mission · ${until}` : 'Visible des seules parties de cette mission'}</div>
                    {link && !expired && (
                      <a href={link} target="_blank" rel="noopener noreferrer"
                        style={{ display: 'inline-flex', alignItems: 'center', minHeight: 44, marginTop: 8, background: '#0B8374', color: '#fff', borderRadius: 999, padding: '0 18px', fontSize: 13, fontWeight: 700, textDecoration: 'none' }}>
                        Ouvrir l&apos;attestation
                      </a>
                    )}
                  </div>
                </Fragment>
              )
            }
            // Photo d'arrivée du prestataire, client absent (migration 048) : photo, distance et heure.
            if (m.photo_path) {
              return (
                <Fragment key={m.id}>
                  {datePill}
                  <div style={{ alignSelf: 'center', width: '90%', maxWidth: 360, background: '#fff', border: '1.5px solid #12B39C', borderRadius: 16, padding: 10 }}>
                    {photoUrls[m.id]
                      ? <img src={photoUrls[m.id]} alt={isClosingPhoto(m) ? 'Photo de fin de mission' : 'Photo d’arrivée du prestataire'} style={{ display: 'block', width: '100%', maxHeight: 240, objectFit: 'cover', borderRadius: 12 }} />
                      : <div style={{ height: 120, borderRadius: 12, background: '#F3F6F5', display: 'grid', placeItems: 'center', fontSize: 12, color: '#4E6470' }}>{isClosingPhoto(m) ? 'Photo de fin de mission' : 'Photo d’arrivée'}</div>}
                    <div style={{ fontSize: 12, color: '#123644', fontWeight: 600, lineHeight: 1.45, marginTop: 8 }}>{m.body}</div>
                  </div>
                  {/* Action du client sous la dernière photo : « Je confirme » en un appui, ou un code. */}
                  {i === lastPhotoIdx && userId === tx?.buyer_id && pst?.remote?.arrivee?.etat === 'en_attente' && (
                    <div style={{ alignSelf: 'center', width: '92%', maxWidth: 380 }}>
                      <ClientAbsentAction txId={transactionId} phase="arrivee" req={pst.remote.arrivee} proName={counterpart || undefined} onDone={() => setMsgTick(t => t + 1)} />
                    </div>
                  )}
                </Fragment>
              )
            }
            const endAsk = i === lastEndAskIdx && userId === tx?.buyer_id && pst?.remote?.fin?.etat === 'en_attente'
            const insReq = isInsuranceRequest(m.body) && i === lastInsReq && insurancePending && userId === tx?.seller_id && txOpen
            return (
              <Fragment key={m.id}>
                {datePill}
                {(() => {
                  // Étape (13/12, Romain) : une ligne claire (pictogramme, titre, heure), une précision courte, le reste derrière « Détails ».
                  const st = chatStep(m.body || '')
                  const open = !!openSteps[m.id]
                  const col = st.tone === 'warn' ? '#B85A2B' : st.tone === 'ok' ? '#0B8374' : '#4E6470'
                  const bgc = st.tone === 'warn' ? 'rgba(232,116,59,.12)' : st.tone === 'ok' ? 'rgba(18,179,156,.12)' : 'rgba(18,54,68,.07)'
                  const time = st.time || new Date(m.created_at).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })
                  return (
                    <button type="button" data-step={st.tone} onClick={st.details ? () => setOpenSteps(o => ({ ...o, [m.id]: !o[m.id] })) : undefined} aria-expanded={st.details ? open : undefined}
                      style={{ alignSelf: 'stretch', display: 'flex', gap: 10, alignItems: 'flex-start', textAlign: 'left', margin: '2px 4px', padding: '10px 12px', borderRadius: 14, border: '1px solid #E3EAE8', background: '#fff', cursor: st.details ? 'pointer' : 'default', fontFamily: 'Inter, sans-serif', minWidth: 0 }}>
                      <span aria-hidden style={{ width: 26, height: 26, flex: 'none', borderRadius: '50%', background: bgc, color: col, display: 'grid', placeItems: 'center' }}>
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round">{st.tone === 'ok' ? <path d="M5 12l5 5L20 7" /> : st.tone === 'warn' ? <><path d="M12 8v5" /><path d="M12 16.5v.5" /></> : <circle cx="12" cy="12" r="3.5" fill="currentColor" stroke="none" />}</svg>
                      </span>
                      <span style={{ flex: 1, minWidth: 0 }}>
                        <span style={{ display: 'flex', gap: 8, alignItems: 'baseline' }}>
                          <b style={{ flex: 1, minWidth: 0, fontSize: 14, lineHeight: 1.35, color: '#123644', overflowWrap: 'break-word' }}>{st.title}</b>
                          <span style={{ flex: 'none', fontSize: 12, color: '#4E6470' }}>{time}</span>
                        </span>
                        {st.sub && <span style={{ display: 'block', fontSize: 13, lineHeight: 1.4, color: '#4E6470', marginTop: 2, overflowWrap: 'break-word' }}>{st.sub}</span>}
                        {st.details && open && <span style={{ display: 'block', fontSize: 13, lineHeight: 1.45, color: '#123644', marginTop: 6, overflowWrap: 'break-word' }}>{st.details}</span>}
                        {st.details && <span style={{ display: 'block', fontSize: 12.5, fontWeight: 700, color: '#0B6B5F', marginTop: 4 }}>{open ? 'Masquer' : 'Détails'}</span>}
                      </span>
                    </button>
                  )
                })()}
                {/* Fin annoncée, client absent (048) : « Envoyer mon code de fin » sous le message. */}
                {endAsk && pst?.remote?.fin && (
                  <div style={{ alignSelf: 'center', width: '92%', maxWidth: 380 }}>
                    <ClientAbsentAction txId={transactionId} phase="fin" req={pst.remote.fin} proName={counterpart || undefined}
                      buyerFeeRate={tx?.subtotal_cents ? (tx.buyer_fee_cents || 0) / tx.subtotal_cents : null}
                      forfait={tx?.base_forfait_cents != null && tx?.included_hours != null} onDone={() => setMsgTick(t => t + 1)} />
                  </div>
                )}
                {insReq && (
                  <div style={{ alignSelf: 'center', maxWidth: '90%', textAlign: 'center' }}>
                    {insuranceMissing ? (
                      <div style={{ background: '#fff', border: '1.5px solid #F2A93B', borderRadius: 14, padding: '10px 14px' }}>
                        <div style={{ fontSize: 12.5, color: '#123644', fontWeight: 600, lineHeight: 1.5 }}>Vous n&apos;avez pas encore déposé d&apos;attestation d&apos;assurance (ou elle n&apos;est plus valable).</div>
                        <button onClick={() => router.push(`/pro/documents?retour=${encodeURIComponent(`/mission/${transactionId}/chat`)}`)}
                          style={{ marginTop: 8, minHeight: 44, border: 'none', background: '#0B8374', color: '#fff', borderRadius: 999, padding: '0 18px', fontSize: 13, fontWeight: 700, cursor: 'pointer' }}>
                          Déposer mon attestation
                        </button>
                      </div>
                    ) : (
                      <button onClick={transmitInsurance} disabled={insuranceBusy}
                        style={{ minHeight: 44, border: '1.5px solid #12B39C', background: '#fff', color: '#0B8374', borderRadius: 999, padding: '0 18px', fontSize: 13, fontWeight: 700, cursor: 'pointer', opacity: insuranceBusy ? .6 : 1 }}>
                        {insuranceBusy ? 'Transmission…' : 'Transmettre mon attestation'}
                      </button>
                    )}
                    {insuranceErr && <div style={{ color: '#B3402F', fontSize: 11.5, fontWeight: 600, marginTop: 4 }}>{insuranceErr}</div>}
                    <div style={{ fontSize: 10.5, color: '#4E6470', marginTop: 4 }}>Lien de {INSURANCE_LINK_DAYS} jours, visible du seul client de cette mission.</div>
                  </div>
                )}
              </Fragment>
            )
          }
          const mine = m.sender_id === userId
          return (
            <Fragment key={m.id}>
              {datePill}
              <div className={mine ? 'msg me' : 'msg them'}>
                {m.body}
              </div>
              {/* Prix écrit dans un message sans tarif validé : rappel discret, jamais bloquant. */}
              {m.id === priceHintId && (
                <div style={{ alignSelf: mine ? 'flex-end' : 'flex-start', maxWidth: '85%', background: 'rgba(242,169,59,.1)', border: '1px solid rgba(242,169,59,.35)', borderRadius: 12, padding: '8px 12px', marginTop: -4 }}>
                  <div style={{ fontSize: 11.5, color: '#6b4f17', lineHeight: 1.45 }}>
                    Pour que le prix compte, utilisez Proposer un tarif : seul un tarif validé des deux côtés est facturé (et protégé en cas de litige).
                  </div>
                  <button onClick={openOfferForm}
                    style={{ marginTop: 2, minHeight: 44, border: 'none', background: 'none', padding: '0 2px', color: '#0B8374', fontSize: 12, fontWeight: 700, textDecoration: 'underline', cursor: 'pointer' }}>
                    Proposer un tarif
                  </button>
                </div>
              )}
            </Fragment>
          )
        })}
        {myReview && !disputeOpen && (
          <div style={{ alignSelf: 'center', maxWidth: '90%', width: '100%', background: '#fff', border: '1.5px solid #F2A93B', borderRadius: 16, padding: '14px 18px' }}>
            <div style={{ fontSize: 10.5, fontWeight: 700, color: '#8a6520', textTransform: 'uppercase', letterSpacing: '.05em', marginBottom: 6 }}>Votre avis</div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <span style={{ fontSize: 18, color: '#F2A93B', letterSpacing: 1 }}>{'★'.repeat(myReview.stars)}<span style={{ color: '#DCE5E3' }}>{'★'.repeat(5 - myReview.stars)}</span></span>
              <span style={{ fontSize: 12.5, fontWeight: 700, color: '#123644' }}>{myReview.stars}/5</span>
            </div>
            {myReview.comment && <p style={{ fontSize: 13, color: '#3d5560', lineHeight: 1.5, margin: '8px 0 0' }}>{myReview.comment}</p>}
          </div>
        )}
        {myClientReview && (
          <div style={{ alignSelf: 'center', maxWidth: '90%', width: '100%', background: '#fff', border: '1.5px solid #DCE5E3', borderRadius: 16, padding: '14px 18px' }}>
            <div style={{ fontSize: 10.5, fontWeight: 700, color: '#4E6470', textTransform: 'uppercase', letterSpacing: '.05em', marginBottom: 6 }}>
              Mon avis sur le client · {myClientReview.is_public ? 'commentaire publié' : 'non publié'}
            </div>
            <span style={{ fontSize: 18, color: '#F2A93B', letterSpacing: 1 }}>{'★'.repeat(myClientReview.stars)}<span style={{ color: '#DCE5E3' }}>{'★'.repeat(5 - myClientReview.stars)}</span></span>
            {myClientReview.tags?.length > 0 && <div style={{ fontSize: 12, color: '#4E6470', marginTop: 6 }}>{myClientReview.tags.map(k => CLIENT_TAGS.find(t => t.key === k)?.label || k).join(' · ')}</div>}
            {myClientReview.comment && <p style={{ fontSize: 13, color: '#3d5560', lineHeight: 1.5, margin: '6px 0 0' }}>{myClientReview.comment}</p>}
            {myClientReview.private_note && <p style={{ fontSize: 12.5, color: '#4E6470', lineHeight: 1.5, margin: '6px 0 0' }}>Note personnelle (jamais publiée) : {myClientReview.private_note}</p>}
          </div>
        )}
        {tx && userId === tx.seller_id && tx.arrived_at && tx.status !== 'cancelled' && !hasClosing && (
          <ClosingReport txId={tx.id} userId={userId} onDone={() => { setHasClosing(true); setClosingTick(t => t + 1); setMsgTick(t => t + 1) }} />
        )}
        {tx && userId === tx.seller_id && !myClientReview && ['completed', 'released'].includes(tx.status) && tx.buyer_id !== tx.seller_id && (
          <button onClick={() => { try { localStorage.removeItem(`ping_client_review_later_${tx.id}`) } catch { } setAskClientReview(true) }}
            style={{ alignSelf: 'center', minHeight: 44, border: '1.5px solid #12B39C', background: '#fff', color: '#0B8374', borderRadius: 999, padding: '0 18px', fontWeight: 700, fontSize: 13, cursor: 'pointer' }}>
            Je note et commente mon client
          </button>
        )}
        <div ref={bottomRef} />
      </div>

      {/* Warning */}
      {warning && (
        <div style={{ margin: '0 16px 8px', padding: '9px 14px', borderRadius: 12, fontSize: 11.5, fontWeight: 700, textAlign: 'center', background: '#FEE2E2', color: '#B3402F' }}>
          {warning}
        </div>
      )}

      {/* Règle suprême du tarif : seulement tant que le prix n'est pas fixé (devis accepté OU
          réservation directe par mission/new, qui n'a aucun message d'offre). */}
      {tx && userId === tx.seller_id && tx.status === 'pending' && !tx.price_confirmed && !msgs.some(m => m.kind === 'offer' && (m.offer_status === 'pending' || m.offer_status === 'accepted')) && (
        <div style={{ padding: '0 16px 10px' }}>
          <button onClick={openOfferForm}
            style={{ width: '100%', minHeight: 48, padding: 12, borderRadius: 999, border: '1.5px solid #12B39C', background: 'rgba(18,179,156,.06)', color: '#0B8374', fontFamily: 'Quicksand, sans-serif', fontSize: 13.5, fontWeight: 700 }}>
            + Proposer un tarif
          </button>
        </div>
      )}

      {/* Input */}
      <div style={{ position: 'sticky', bottom: 'var(--tabbar-h, 0px)', zIndex: 5, padding: '12px 16px', background: '#fff', display: 'flex', gap: 8, alignItems: 'center', borderTop: '1px solid #E7EDEB' }}>
        <input className="a-keep" placeholder="Votre message" value={input} onChange={e => setInput(e.target.value)}
          onKeyDown={e => e.key === 'Enter' && send()}
          style={{ flex: 1, minWidth: 0, boxSizing: 'border-box', padding: '12px 18px', minHeight: 48, borderRadius: 999, fontSize: 16, border: '1px solid #DCE5E3', outline: 'none', background: '#F3F6F5' }}
 />
        <button onClick={send} aria-label="Envoyer le message"
          style={{ width: 44, height: 44, borderRadius: '50%', border: 'none', background: '#0B8374', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2.2"><path d="M22 2L11 13M22 2l-7 20-4-9-9-4z" /></svg>
        </button>
      </div>
    </div>
  )
}
