"use client"
import { useCallback, useEffect, useRef, useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import { geocodeAddress, addressLocality, nominatimFetch } from '@/lib/geocode'
import { sessionUserId } from '@/lib/screenCache'

// Position de l'utilisateur, demandée APRÈS une explication (qc-production B2) :
// on n'ouvre jamais la fenêtre du navigateur sans avoir dit pourquoi. Un seul relevé,
// jamais de suivi (invariant « pas de GPS »). Le choix est retenu sur l'appareil
// (localStorage 'ping_loc') : une ville choisie, ou l'accord pour la position.

export type Point = { lat: number; lng: number }
type Saved = { kind: 'gps' } | { kind: 'city'; label: string; lat: number; lng: number }
const KEY = 'ping_loc'

export function readSavedLocation(): Saved | null {
  try {
    const raw = localStorage.getItem(KEY)
    if (!raw) return null
    const v = JSON.parse(raw)
    if (v?.kind === 'gps') return { kind: 'gps' }
    if (v?.kind === 'city' && Number.isFinite(v.lat) && Number.isFinite(v.lng)) return { kind: 'city', label: String(v.label || ''), lat: v.lat, lng: v.lng }
  } catch { }
  return null
}
export function saveLocationChoice(v: Saved) {
  try { localStorage.setItem(KEY, JSON.stringify(v)) } catch { }
}

/** État de l'autorisation, sans ouvrir la fenêtre du navigateur. */
export async function geoPermission(): Promise<'granted' | 'denied' | 'prompt' | 'unknown'> {
  try {
    if (!navigator.permissions?.query) return 'unknown'
    const r = await navigator.permissions.query({ name: 'geolocation' as PermissionName })
    return r.state
  } catch { return 'unknown' }
}

/** Incertitude (m) du dernier relevé : sert à dire « position approximative » au lieu de « Vous êtes ici ». */
let lastAccuracyM: number | null = null
export const lastPositionAccuracy = () => lastAccuracyM

/**
 * Relevé précis (GPS), un seul : le relevé rapide ci-dessous est approximatif sur iPhone (Wi-Fi / antennes, parfois à
 * plusieurs kilomètres : capture du 23/11, « Vous êtes ici » au mauvais endroit). Rejette en cas d'échec ; l'appelant
 * garde alors le relevé rapide.
 */
export function readPositionPrecise(timeout = 12000): Promise<Point & { accuracyM: number }> {
  return new Promise((resolve, reject) => {
    // `reason` (même vocabulaire que src/lib/position.ts, GeoFail) : permet d'afficher le bon message (geoMessage).
    const fail = (m: string, reason: 'denied' | 'timeout' | 'unavailable' | 'unsupported') => reject(Object.assign(new Error(m), { reason }))
    if (typeof navigator === 'undefined' || !navigator.geolocation) { fail('Localisation indisponible.', 'unsupported'); return }
    navigator.geolocation.getCurrentPosition(
      p => { lastAccuracyM = p.coords.accuracy; resolve({ lat: p.coords.latitude, lng: p.coords.longitude, accuracyM: p.coords.accuracy }) },
      e => fail('Position précise indisponible.', e.code === 1 ? 'denied' : e.code === 3 ? 'timeout' : 'unavailable'),
      { enableHighAccuracy: true, timeout, maximumAge: 0 },
    )
  })
}

/** Texte de précision : « ±40 m » (relevé précis) ou « ±3 km » ; au-delà de 100 m la position est dite approximative. */
export function accuracyText(m: number): string {
  if (m < 1000) return `±${Math.max(5, Math.round(m / 5) * 5)} m`
  const km = m >= 10000 ? String(Math.round(m / 1000)) : (Math.round(m / 100) / 10).toFixed(1).replace(/\.0$/, '').replace('.', ',')
  return `±${km} km`
}

/** Un seul relevé rapide (approximatif possible). Rejette avec un message lisible. */
export function readPositionOnce(timeout = 8000): Promise<Point> {
  return new Promise((resolve, reject) => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) { reject(new Error('Localisation indisponible sur cet appareil.')); return }
    navigator.geolocation.getCurrentPosition(
      p => { lastAccuracyM = p.coords.accuracy; resolve({ lat: p.coords.latitude, lng: p.coords.longitude }) },
      e => reject(new Error(e.code === 1
        ? 'Position refusée dans le navigateur. Choisissez une ville, ou autorisez la localisation dans les réglages du navigateur.'
        : 'Position indisponible pour le moment. Choisissez une ville.')),
      { timeout },
    )
  })
}

/**
 * Centre déduit du profil (audit ergonomie 18/11, amélioration 1) : l'adresse du profil client
 * (géocodée, mise en cache sur l'appareil) ou la position déclarée du prestataire
 * (provider_profiles.lat/lng, posée à l'onboarding). Sert seulement à CENTRER la carte : rien
 * n'est enregistré comme choix de position, et une annonce n'est jamais déplacée par ce centre.
 */
export async function fetchProfileCenter(kind: 'client' | 'pro'): Promise<{ point: Point; label: string } | null> {
  try {
    const sb = createClient()
    // Session locale (aucun aller-retour) : sert seulement à centrer la carte, la RLS reste la garde.
    const uid = await sessionUserId(sb)
    if (!uid) return null
    const user = { id: uid }
    // Prestataire (Romain, 7/12) : le point de référence est l'ADRESSE DU PROFIL, la même que côté client, pour
    // qu'un changement d'espace ne déplace jamais la carte (avant : la position posée à l'inscription passait en
    // premier, et restait sur l'ancien repli de Grasse quand l'adresse avait changé ensuite). La position de
    // l'inscription ne sert plus que si le profil n'a aucune adresse exploitable (voir plus bas).
    const proPoint = async (): Promise<{ point: Point; label: string } | null> => {
      if (kind !== 'pro') return null
      const { data } = await sb.from('provider_profiles').select('lat, lng').eq('id', user.id).maybeSingle()
      const lat = Number(data?.lat), lng = Number(data?.lng)
      if (!data || !Number.isFinite(lat) || !Number.isFinite(lng) || !(lat || lng)) return null
      // Ancien repli de Grasse enregistré comme position : ce n'est pas une adresse, on ne s'en sert pas.
      if (Math.abs(lat - 43.6584) < 1e-4 && Math.abs(lng - 6.9225) < 1e-4) return null
      return { point: { lat, lng }, label: 'votre adresse' }
    }
    const { data: pr } = await sb.from('profiles').select('address, city').eq('id', user.id).maybeSingle()
    const addr = (pr?.address || '').trim()
    const city = ((pr as { city?: string | null } | null)?.city || '').trim()
    // Clé du cache : adresse et ville du profil (le centre suit un changement d'adresse).
    const key = `v4|${addr}|${city}`
    if (addr.length < 3 && city.length < 2) return proPoint()
    try {
      const c = JSON.parse(localStorage.getItem(KEY + '_profile') || 'null')
      if ((c?.key === key || (c?.addr === addr && !c?.key)) && Number.isFinite(c.lat) && Number.isFinite(c.lng)) return { point: { lat: c.lat, lng: c.lng }, label: 'votre adresse' }
    } catch { }
    // Comme pour une demande (client/demandes/new) : adresse complète, puis code postal et ville de cette
    // adresse, puis ville du profil. Sans aucun des trois, l'encart « Où êtes-vous ? » reste le repli
    // (audit 19/11, correction 9 : il s'affichait alors que l'adresse du profil était exploitable).
    // 9/12 (Romain) : « 40 rue des Arcs » cherché seul tombait sur une autre « rue des Arcs » de France, au milieu
    // de nulle part. On cherche l'adresse AVEC sa ville, et on refuse un résultat à plus de 15 km de la ville.
    const loc = addr ? addressLocality(addr) : ''
    const hasPlace = !!addr && (/\b\d{5}\b/.test(addr) || (!!city && addr.toLowerCase().includes(city.toLowerCase())))
    const full = addr && !hasPlace && city ? `${addr}, ${city}` : addr
    // L'adresse n'est gardée que si le résultat est bien dans la ville du profil. Plusieurs écritures sont essayées
    // (« 40 rue des Arcs, 06140 Vence », « 40 rue des Arcs, Vence ») ; en dernier recours, le CENTRE de la ville
    // cherché par son NOM : le code postal seul tombait au milieu de la campagne (9/12, Romain, Vence).
    const town = (city || loc.replace(/\b\d{5}\b/g, '')).replace(/,/g, ' ').trim()
    const street = addr.split(',')[0].replace(/\b\d{5}\b.*$/, '').trim()
    // 13/12 (Romain, compte du hub) : « 40 rue des arcs » SANS ville ni code postal tombait sur une rue des Arcs
    // près de Saint-Étienne. Une rue seule n'est jamais placée : sans ville connue, on demande « Où cherchez-vous ? ».
    if (!town && !/\b\d{5}\b/.test(addr)) return proPoint()
    const tries = [full, street && town ? `${street}, ${town}` : ''].filter((q, i, a) => q.length >= 3 && a.indexOf(q) === i)
    let g: Point | null = null
    for (const q of tries) { g = await geocodeInPlace(q, town || loc); if (g) break }
    if (!g && town.length >= 2) g = await geocodeAddress(town)
    if (!g && loc && loc !== addr) g = await geocodeAddress(loc)
    if (!g) return proPoint()
    try { localStorage.setItem(KEY + '_profile', JSON.stringify({ key, addr, ...g })) } catch { }
    return { point: g, label: 'votre adresse' }
  } catch { return null }
}

/**
 * Position de départ d'une carte. Sans choix connu ni autorisation déjà donnée,
 * la carte se centre sur l'adresse du profil si `profile` est donné (aucune fenêtre) ; sinon
 * `ask` passe à true : la page affiche <LocationAsk> (encart non bloquant) au lieu d'ouvrir la
 * fenêtre du navigateur.
 */
const norm = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()
/** Adresse cherchée dans sa ville : résultat retenu seulement si sa commune ou son code postal correspond. */
async function geocodeInPlace(q: string, place: string): Promise<Point | null> {
  try {
    const res = await nominatimFetch(`https://nominatim.openstreetmap.org/search?format=json&limit=5&addressdetails=1&countrycodes=fr&q=${encodeURIComponent(q)}`)
    if (!res.ok) return null
    const data = await res.json()
    const want = norm(place)
    for (const r of Array.isArray(data) ? data : []) {
      const a = r.address || {}
      const names = [a.city, a.town, a.village, a.municipality, a.hamlet, a.postcode].filter(Boolean).map((x: string) => norm(String(x)))
      const ok = !want || names.some(n => n && (want.includes(n) || n.includes(want)))
      const lat = Number(r.lat), lng = Number(r.lon)
      if (ok && Number.isFinite(lat) && Number.isFinite(lng)) return { lat, lng }
    }
    return null
  } catch { return null }
}

export function useInitialPosition(fallback: Point, profile?: 'client' | 'pro') {
  const profileRef = useRef(profile)
  const [pos, setPos] = useState<Point>(fallback)
  const [ask, setAsk] = useState(false)
  const [city, setCity] = useState('')
  // D'où vient le point : GPS, ville choisie, adresse du profil. Sert à ne plus écrire « Vous êtes ici » quand c'est faux.
  const [source, setSource] = useState<'fallback' | 'gps' | 'city' | 'profile'>('fallback')
  const [accuracyM, setAccuracyM] = useState<number | null>(null)
  // Point GPS (9/12, Romain) : affiché EN PLUS de l'adresse de référence. Lu une fois à l'ouverture de la carte,
  // jamais enregistré ni envoyé.
  const [gps, setGps] = useState<Point | null>(null)
  useEffect(() => {
    let off = false
    // L'iPhone ne dit jamais à l'avance que la localisation est permise : on lit la position sauf refus déclaré.
    // Paramètre par défaut (9/12, Romain) : la localisation est activée ; le choix est gardé sur l'appareil.
    geoPermission().then(st => { if (!off && st !== 'denied') readPositionOnce(10000).then(p => { if (off) return; setGps(p); if (!readSavedLocation()) saveLocationChoice({ kind: 'gps' }) }).catch(() => { }) })
    return () => { off = true }
  }, [])
  useEffect(() => {
    let off = false
    // Prestataire : le point vert est le point fixe de référence, lié à l'adresse du profil. Il passe AVANT la ville
    // mémorisée et le GPS (qui ne servent qu'à une demande explicite : « Utiliser ma position »). Sans adresse
    // enregistrée, on retombe sur l'ancien ordre.
    const run = () => {
      const saved = readSavedLocation()
      if (saved?.kind === 'city') { setPos({ lat: saved.lat, lng: saved.lng }); setCity(saved.label); setSource('city'); return }
      let dismissed = false
      try { dismissed = sessionStorage.getItem(KEY + '_later') === '1' } catch { }
      // Sans position connue : centre du profil s'il existe, sinon l'encart (sauf « Plus tard »).
      const fromProfile = async (orAsk: boolean) => {
        const c = profileRef.current ? await fetchProfileCenter(profileRef.current) : null
        if (off) return
        if (c) { setPos(c.point); setCity(c.label); setSource('profile'); return }
        if (orAsk) setAsk(true)
      }
      geoPermission().then(state => {
        if (off) return
        if (state === 'granted' || (saved?.kind === 'gps' && state !== 'denied')) {
          readPositionOnce(5000).then(p => {
            if (off) return
            setPos(p); setSource('gps'); setAccuracyM(lastPositionAccuracy())
            // Affinage : relevé GPS précis ; le point ne bouge que s'il s'écarte de plus de 150 m du relevé rapide.
            readPositionPrecise(12000).then(q => {
              if (off) return
              setAccuracyM(q.accuracyM)
              const dLat = (q.lat - p.lat) * 111000, dLng = (q.lng - p.lng) * 111000 * Math.cos(p.lat * Math.PI / 180)
              if (Math.hypot(dLat, dLng) > 150) setPos({ lat: q.lat, lng: q.lng })
            }).catch(() => { /* on garde le relevé rapide, marqué approximatif */ })
          }).catch(() => { fromProfile(true) })
        } else fromProfile(true)
      })
    }
    // Règle de Romain (6/12/2026), client ET prestataire : 1. l'adresse enregistrée du profil ; 2. à défaut, la
    // géolocalisation ; 3. sinon on demande « Où cherchez-vous ? ». Jamais de ville par défaut.
    if (profileRef.current) {
      fetchProfileCenter(profileRef.current).then(c => {
        if (off) return
        if (c) { setPos(c.point); setCity(c.label); setSource('profile'); return }
        run()
      }).catch(() => { if (!off) run() })
    } else run()
    return () => { off = true }
  }, [])
  const choose = useCallback((p: Point, label?: string, src?: 'gps' | 'city' | 'profile') => {
    setPos(p); setAsk(false); setCity(label || '')
    if (src) setSource(src)
  }, [])
  // « Utiliser ma position » (feuille de la carte) : UN relevé précis sur demande, jamais de suivi. Le point devient
  // la position de la carte (source GPS) ; la précision est rendue à l'appelant pour l'afficher honnêtement.
  const locate = useCallback(async (): Promise<{ ok: true; accuracyM: number } | { ok: false; reason: 'denied' | 'timeout' | 'unavailable' | 'unsupported' }> => {
    try {
      const q = await readPositionPrecise(15000)
      saveLocationChoice({ kind: 'gps' })
      setPos({ lat: q.lat, lng: q.lng }); setAsk(false); setSource('gps'); setAccuracyM(q.accuracyM); setGps({ lat: q.lat, lng: q.lng })
      return { ok: true, accuracyM: q.accuracyM }
    } catch (e: any) {
      return { ok: false, reason: e?.reason || 'unavailable' }
    }
  }, [])
  // « Plus tard » (croix) : l'encart ne revient pas avant la prochaine session du navigateur.
  const dismiss = useCallback(() => {
    setAsk(false)
    try { sessionStorage.setItem(KEY + '_later', '1') } catch { }
  }, [])
  // Bouton PING : relit la position (rouvre la demande d'autorisation si besoin) pour réafficher le point GPS.
  const refreshGps = useCallback(async (): Promise<'ok' | 'denied' | 'unavailable'> => {
    try { const p = await readPositionOnce(10000); setGps(p); saveLocationChoice({ kind: 'gps' }); return 'ok' }
    catch (e: any) { return (await geoPermission()) === 'denied' || /refusée/.test(String(e?.message)) ? 'denied' : 'unavailable' }
  }, [])
  return { pos, ask, setAsk, choose, city, dismiss, source, accuracyM, locate, gps, refreshGps }
}
