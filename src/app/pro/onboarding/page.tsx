"use client"
import { useState, useRef, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { trackEvent } from '@/lib/tracking'
import { geocodeAddress, addressLocality } from '@/lib/geocode'
import OnboardingStep from '@/components/OnboardingStep'
import LocationAsk from '@/components/LocationAsk'
import { TRADES } from '@/lib/trades'
import { useCatalog, fetchCatalog, catalogView } from '@/lib/catalog'
import PricingEditor from '@/components/PricingEditor'
import { CGV_VERSION } from '@/lib/cgv'
import { type PricingDraft, draftFromColumns, emptyDraft, toColumns, validateDraft } from '@/lib/servicePricing'
import { writeMode } from '@/lib/mode'

// Numéro français : 10 chiffres commençant par 0, ou +33 / 0033 suivi de 9 chiffres (espaces, points, tirets tolérés).
function cleanPhone(v: string) { return v.replace(/[\s.\-()]/g, '') }
function phoneValid(v: string) { return /^(0\d{9}|\+33\d{9}|0033\d{9})$/.test(cleanPhone(v)) }

// Brouillon de l'assistant (lot 5, 18/11/2026) : seulement à la création d'une activité (jamais quand un
// prestataire modifie un profil existant, qui se recharge depuis la base). Lié au compte (uid), repris à la
// même étape ; « Plus tard » ou un retour par « Espace prestataire » ne perdent rien. Effacé à « Terminer ».
const DRAFT_KEY = 'ping_pro_draft'
// Trois écrans (bloc 3, 29/11/2026) : (1) service et tarif ; (2) adresse validée AVEC position + téléphone ;
// (3) présentation + « Publier ». Le statut, l'entreprise, la TVA, le CESU et le SAP se complètent ensuite
// dans « Mon statut » (/pro/statut). Un brouillon plus ancien (7 étapes) se relit : ses champs de statut sont ignorés.
const STEPS = ['service', 'adresse', 'bio'] as const
const OLD_STEP: Record<string, typeof STEPS[number]> = { service: 'service', tarif: 'service', statut: 'adresse', entreprise: 'adresse', forme: 'adresse', adresse: 'adresse', bio: 'bio' }
type ProDraft = {
  v: 1; uid: string | null; stepKey: string
  services: string[]; pricing: Record<string, PricingDraft>
  address: string; coords: { lat: number; lng: number } | null
  phone: string; confirmedInfo: boolean; bio: string
}
function readDraft(): ProDraft | null {
  try {
    const d = JSON.parse(localStorage.getItem(DRAFT_KEY) || 'null')
    return d && d.v === 1 && Array.isArray(d.services) ? d as ProDraft : null
  } catch { return null }
}

const NAVY = '#123644', SLATE = '#4E6470', TEAL = '#0B8374', GREEN = '#12B39C'

// Pictogrammes SVG des services (repli : étincelle). Aucun emoji.
function ServicePic({ k, color }: { k: string; color: string }) {
  const p = { width: 30, height: 30, viewBox: '0 0 24 24', fill: 'none', stroke: color, strokeWidth: 1.8, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, 'aria-hidden': true }
  switch (k) {
    case 'menage': return <svg {...p}><path d="M3 11l9-7 9 7" /><path d="M5 10v10h14V10" /><path d="M10 20v-5h4v5" /></svg>
    case 'repassage': return <svg {...p}><path d="M3 17c0-5 4-9 9-9h3c3 0 6 2 6 5v4H3z" /><path d="M3 20h18M9 13h4" /></svg>
    case 'nettoyage': return <svg {...p}><path d="M9 3h5v4H9zM11 7v3M8 10h9l-1 11H9z" /><path d="M5 5l-2-1M5 8H3" /></svg>
    case 'vitres': return <svg {...p}><rect x="4" y="3" width="16" height="18" rx="1.5" /><path d="M12 3v18M4 12h16" /></svg>
    default: return <svg {...p}><path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z" /></svg>
  }
}

function Check({ on }: { on: boolean }) {
  return (
    <span aria-hidden style={{ width: 24, height: 24, borderRadius: '50%', flex: '0 0 auto', display: 'grid', placeItems: 'center', background: on ? GREEN : '#fff', border: on ? `2px solid ${GREEN}` : '2px solid #CBD7D4' }}>
      {on && <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12l5 5 9-10" /></svg>}
    </span>
  )
}

export default function ProOnboarding() {
  const router = useRouter()
  // Services proposés au choix : catalogue en base (admin > Catalogue des services), repli trades.ts.
  const catalog = useCatalog()
  const SERVICES = catalog.selectable.map(s => ({ key: s.key, label: s.label }))

  const [services, setServices] = useState<string[]>([])
  // Un tarif par service (ménage, repassage, nettoyage) : chacun son mode et ses prix.
  const [pricing, setPricing] = useState<Record<string, PricingDraft>>({})
  const [showPricingErrors, setShowPricingErrors] = useState(false)
  const [address, setAddress] = useState('')
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(null)
  const [geocoding, setGeocoding] = useState(false)
  const [geocodeError, setGeocodeError] = useState('')
  const [phone, setPhone] = useState('')
  const [phoneTouched, setPhoneTouched] = useState(false)
  const [prefilled, setPrefilled] = useState(false)   // infos reprises du compte : à confirmer
  const [confirmedInfo, setConfirmedInfo] = useState(false)
  const [bio, setBio] = useState('')
  // CGV prestataires + contrat de commission : case obligatoire au dernier écran (déjà cochée si la
  // version en vigueur a été acceptée, la date d'origine est alors conservée).
  const [cgvOk, setCgvOk] = useState(false)
  const [cgvAlready, setCgvAlready] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  // Profil déjà existant (« Modifier ») : on garde la visibilité et le statut déjà renseignés (jamais
  // réécrits ici : ils se modifient dans « Mon statut »), et on ne recrée pas les services déjà présents.
  const [existing, setExisting] = useState<{ isActive: boolean; serviceIds: Record<string, string> } | null>(null)

  // Brouillon actif (création d'activité, compte connu) : sauvegarde à chaque saisie.
  const [draftOn, setDraftOn] = useState(false)
  const uidRef = useRef<string | null>(null)
  const backTo = useRef<string | null>(null)

  const [stepIndex, setStepIndex] = useState(0)
  const stepKey = STEPS[stepIndex]

  // Pré-remplissage si un profil existe déjà : « Modifier mes informations » doit éditer les vraies valeurs.
  useEffect(() => {
    try {
      const q = new URLSearchParams(window.location.search)
      // Ancien lien vers le statut : l'écran « Mon statut » a sa propre page.
      if (q.get('etape') === 'statut') { router.replace('/pro/statut' + (q.get('retour') ? `?retour=${encodeURIComponent(q.get('retour')!)}` : '')); return }
      const r = q.get('retour')
      if (r && r.startsWith('/') && !r.startsWith('//')) backTo.current = r
    } catch { }
    const supabase = createClient()
    supabase.auth.getUser().then(async ({ data: { user } }) => {
      if (!user) return
      const { data: pp } = await supabase.from('provider_profiles').select('*').eq('id', user.id).maybeSingle()
      if (pp) {
        const { data: extra } = await supabase.from('services')
          .select('id, name, pricing_type, base_price_cents, included_hours, hourly_rate_cents, price_cents')
          .eq('provider_id', user.id)
        // Seuls les services du catalogue (ménage, repassage…) reviennent dans la liste des métiers ;
        // les prestations du catalogue « Mes tarifs » restent gérées sur leur propre page.
        const known = catalogView(await fetchCatalog()).selectable.map(s => ({ key: s.key, label: s.label }))
        const tradeKey = (n: string) => known.find(t => t.key === n.toLowerCase() || t.label.toLowerCase() === n.toLowerCase())?.key
        const serviceIds: Record<string, string> = {}
        const drafts: Record<string, PricingDraft> = {}
        for (const row of (extra ?? []) as any[]) {
          const k = tradeKey(String(row.name || ''))
          if (!k || k === pp.trade || serviceIds[k]) continue
          serviceIds[k] = row.id
          drafts[k] = draftFromColumns(row)
        }
        if (pp.trade) {
          setServices(Array.from(new Set([pp.trade, ...Object.keys(serviceIds)])))
          // « Sur devis » n'est plus proposé pour un service principal : le prestataire choisit un des 3 modes.
          drafts[pp.trade] = pp.pricing_type === 'devis' ? emptyDraft() : draftFromColumns(pp)
        }
        setPricing(drafts)
        setExisting({ isActive: pp.is_active !== false, serviceIds })
        if (pp.lat != null && pp.lng != null) setCoords({ lat: pp.lat, lng: pp.lng })
        setBio(pp.bio || '')
        if (pp.cgv_version === CGV_VERSION) { setCgvOk(true); setCgvAlready(true) }
      }
      const { data: prof } = await supabase.from('profiles').select('address, phone_enc').eq('id', user.id).maybeSingle()
      if (prof) {
        if (prof.address) setAddress(prof.address)
        if (prof.phone_enc) setPhone(prof.phone_enc)
        if (prof.address || prof.phone_enc) setPrefilled(true)
      }
      if (pp) return
      // Création : reprise du brouillon de ce compte (ou d'une saisie faite juste avant l'inscription).
      const d = readDraft()
      if (d && (d.uid === null || d.uid === user.id)) {
        setServices(d.services)
        setPricing(d.pricing || {})
        if (d.address) setAddress(d.address)
        if (d.coords) setCoords(d.coords)
        if (d.phone) setPhone(d.phone)
        setConfirmedInfo(!!d.confirmedInfo)
        setBio(d.bio || '')
        const i = STEPS.indexOf(OLD_STEP[d.stepKey])
        // Un écran n'est repris que si les précédents sont remplis (au moins un service choisi).
        if (i > 0 && d.services.length > 0) setStepIndex(i)
      }
      uidRef.current = user.id
      setDraftOn(true)
    })
  }, [router])

  useEffect(() => {
    if (!draftOn) return
    const d: ProDraft = { v: 1, uid: uidRef.current, stepKey, services, pricing, address, coords, phone, confirmedInfo, bio }
    try { localStorage.setItem(DRAFT_KEY, JSON.stringify(d)) } catch { }
  }, [draftOn, stepKey, services, pricing, address, coords, phone, confirmedInfo, bio])

  // « Plus tard » : retour à l'espace particulier, le brouillon reste (repris par « Devenir prestataire »).
  function later() {
    writeMode('particulier')
    router.push('/map')
  }
  const laterProps = draftOn ? { onLater: later, laterNote: 'Brouillon enregistré' } : {}

  // Repli quand la géolocalisation échoue ou est refusée (poste fixe, permission bloquée).
  async function searchAddress() {
    if (!address.trim()) return
    setGeocoding(true)
    setGeocodeError('')
    const result = await geocodeAddress(address)
    setGeocoding(false)
    if (result) setCoords(result)
    else setGeocodeError("Adresse introuvable : précisez-la (numéro, rue, ville) ou réessayez. Une adresse reconnue est nécessaire pour apparaître au bon endroit sur la carte.")
  }

  function next() { setError(''); setStepIndex(i => Math.min(i + 1, STEPS.length - 1)) }
  function back() { setError(''); setStepIndex(i => Math.max(i - 1, 0)) }

  async function finish() {
    if (!cgvOk) { setError('Cochez l’acceptation des CGV prestataires et du contrat de commission pour publier.'); return }
    if (!coords) { setError('Une adresse validée avec position est nécessaire : revenez à l’écran précédent.'); return }
    setLoading(true); setError('')
    const supabase = createClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) {
      // Session perdue en cours de route : la saisie reste dans le brouillon, reprise après l'inscription
      // ou la connexion (lien « Se connecter » de l'inscription, qui garde ?next=).
      if (draftOn) {
        const d = readDraft()
        if (d) { try { localStorage.setItem(DRAFT_KEY, JSON.stringify({ ...d, uid: null })) } catch { } }
      }
      router.push(`/auth/signup?role=pro&next=${encodeURIComponent('/pro/onboarding')}`)
      return
    }

    const primaryCols = toColumns(pricing[services[0]] ?? emptyDraft())
    const position = coords

    const { error: profileErr } = await supabase.from('profiles').update({
      phone_enc: phone.trim() ? cleanPhone(phone) : null,
      address: address || null,
      is_pro: true,
    }).eq('id', user.id)
    if (profileErr) { setError("L'enregistrement de vos coordonnées a échoué. Vérifiez votre connexion et réessayez."); setLoading(false); return }

    // Statut juridique, SIRET, entreprise, TVA, CESU, SAP et site : jamais écrits ici (« Mon statut »).
    // À la création : particulier par défaut ; en modification : colonnes non envoyées, donc conservées.
    const baseRow = {
      id: user.id,
      trade: services[0],
      pricing_type: primaryCols.pricing_type,
      base_price_cents: primaryCols.base_price_cents,
      hourly_rate_cents: primaryCols.hourly_rate_cents,
      included_hours: primaryCols.included_hours,
      bio,
      ...(cgvAlready ? {} : { cgv_accepted_at: new Date().toISOString(), cgv_version: CGV_VERSION }),
      // Première inscription : visible tout de suite. Modification : on garde le choix du prestataire.
      is_active: existing ? existing.isActive : true,
      ...(existing ? {} : { legal_status: 'particulier' }),
      lat: position.lat,
      lng: position.lng,
      location: `SRID=4326;POINT(${position.lng} ${position.lat})`,
    }
    const { error: dbError } = await supabase.from('provider_profiles').upsert(baseRow)
    if (dbError) { setError("L'enregistrement de votre profil a échoué. Vérifiez votre connexion et réessayez."); setLoading(false); return }

    // Services supplémentaires : chacun son propre tarif, une ligne par service dans « Mes tarifs ».
    // Mise à jour si la ligne existe déjà (retour sur « Modifier »), création sinon — jamais de doublon.
    const ids = existing?.serviceIds ?? {}
    for (const k of services.slice(1)) {
      const cols = toColumns(pricing[k] ?? emptyDraft())
      const { error: svcErr } = ids[k]
        ? await supabase.from('services').update(cols).eq('id', ids[k])
        : await supabase.from('services').insert({ provider_id: user.id, name: TRADES[k] || k, ...cols })
      if (svcErr) { setError(`Votre profil est enregistré, mais le tarif « ${TRADES[k] || k} » n'a pas pu l'être. Corrigez-le dans « Mes tarifs ».`); setLoading(false); return }
    }

    try { localStorage.removeItem(DRAFT_KEY) } catch { }
    setDraftOn(false)
    trackEvent('pro_onboarding_completed', { services, pricing: services.map(k => pricing[k]?.mode), screens: STEPS.length })
    router.push(existing && backTo.current ? backTo.current : '/pro/onboarding/documents')
  }

  const inputStyle: React.CSSProperties = {
    display: 'block', width: '100%', border: '1px solid #DCE5E3', borderRadius: 12,
    padding: '14px 14px', fontSize: 16, fontFamily: 'inherit', color: NAVY, minHeight: 48,
  }
  const labelStyle: React.CSSProperties = { fontSize: 15, color: SLATE, fontWeight: 600 }
  const noteStyle: React.CSSProperties = { display: 'block', fontSize: 14, color: SLATE, marginTop: 5, lineHeight: 1.45 }

  if (stepKey === 'service') {
    const draftFor = (k: string) => pricing[k] ?? emptyDraft()
    const allValid = services.length > 0 && services.every(k => !validateDraft(draftFor(k)))
    const toggle = (k: string) => setServices(x => x.includes(k) ? x.filter(v => v !== k) : [...x, k])
    return (
      <OnboardingStep step={stepIndex} total={STEPS.length} {...laterProps}
        title="Votre service et votre prix"
        subtitle="Touchez un service, puis fixez votre prix. Vous pourrez le modifier plus tard."
        onCta={() => { if (allValid) { setShowPricingErrors(false); next() } else setShowPricingErrors(true) }}
        ctaDisabled={services.length === 0}>
        <div role="group" aria-label="Services proposés" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))', gap: 10 }}>
          {SERVICES.map(s => {
            const on = services.includes(s.key)
            return (
              <button key={s.key} type="button" onClick={() => toggle(s.key)} aria-pressed={on}
                style={{ position: 'relative', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8, padding: '18px 10px 14px', minHeight: 112, borderRadius: 16, cursor: 'pointer', fontFamily: 'inherit',
                  border: on ? `2px solid ${GREEN}` : '2px solid #E7EDEB', background: on ? 'rgba(18,179,156,.06)' : '#fff', color: NAVY }}>
                <span aria-hidden style={{ width: 52, height: 52, borderRadius: 14, background: on ? 'rgba(18,179,156,.14)' : '#F3F6F5', display: 'grid', placeItems: 'center' }}><ServicePic k={s.key} color={on ? TEAL : SLATE} /></span>
                <b style={{ fontSize: 16, fontFamily: 'Quicksand, sans-serif' }}>{s.label}</b>
                <span style={{ position: 'absolute', top: 10, right: 10 }}><Check on={on} /></span>
              </button>
            )
          })}
        </div>
        {services.map(k => (
          <div key={k} style={{ border: '1px solid #E7EDEB', borderRadius: 16, padding: 14, marginTop: 14, background: '#fff' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 10 }}>
              <ServicePic k={k} color={TEAL} />
              <span style={{ fontFamily: 'Quicksand, sans-serif', fontWeight: 700, fontSize: 17, color: NAVY }}>Prix · {TRADES[k] || k}</span>
            </div>
            <PricingEditor value={draftFor(k)} showError={showPricingErrors}
              allowedModes={catalog.get(k)?.pricing_modes}
              onChange={d => setPricing(p => ({ ...p, [k]: d }))} />
          </div>
        ))}
        {showPricingErrors && !allValid && (
          <p role="alert" style={{ color: 'var(--danger, #B3402F)', fontSize: 15, fontWeight: 600, marginTop: 12 }}>Complétez le prix de chaque service pour continuer.</p>
        )}
      </OnboardingStep>
    )
  }

  if (stepKey === 'adresse') {
    return (
      <OnboardingStep step={stepIndex} total={STEPS.length} {...laterProps}
        title="Où intervenez-vous ?"
        subtitle="Votre adresse est le point vert de la carte : c’est là que vos clients vous voient."
        onBack={back} onCta={async () => {
          setPhoneTouched(true)
          if (!phoneValid(phone)) return
          // Adresse validée AVEC position obligatoire : c'est le point de référence de la carte (jamais Grasse par défaut).
          // 13/12/2026 : un seul appui. L'adresse (celle du compte pour un client qui devient prestataire) est retrouvée
          // puis on passe à la suite ; la case à cocher qui laissait « Continuer » grisé sans explication est retirée
          // (Sarah Miller, bloquée à cette étape) : toucher « Continuer » vaut confirmation.
          if (!coords) {
            if (!address.trim()) return
            setGeocoding(true); setGeocodeError('')
            // Adresse exacte inconnue d'OpenStreetMap (rue récente, numéro) : repli sur le code postal et la ville de SA propre adresse.
            const loc = addressLocality(address)
            const found = (await geocodeAddress(address)) || (loc ? await geocodeAddress(loc) : null)
            setGeocoding(false)
            if (!found) { setGeocodeError("Adresse introuvable : précisez-la (numéro, rue, ville) ou réessayez. Une adresse reconnue est nécessaire pour apparaître au bon endroit sur la carte."); return }
            setCoords(found)
          }
          setConfirmedInfo(true)
          next()
        }}
        ctaDisabled={geocoding || (!coords && !address.trim()) || (phoneTouched && !phoneValid(phone))}>
        {/* Position expliquée avant la fenêtre du navigateur (qc-production B2). */}
        {coords ? (
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, width: '100%', padding: '14px 14px', borderRadius: 14, background: 'rgba(18,179,156,.1)', color: TEAL, fontWeight: 700, fontSize: 16, marginBottom: 14 }}>
            <svg aria-hidden width="26" height="26" viewBox="0 0 24 24" fill="none" stroke={TEAL} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 21s-7-6.2-7-11a7 7 0 0114 0c0 4.8-7 11-7 11z" /><circle cx="12" cy="10" r="2.5" /></svg>
            <span style={{ flex: 1 }}>Position enregistrée</span>
            <button type="button" onClick={() => { setCoords(null); setGeocodeError('') }}
              style={{ minHeight: 44, background: 'none', border: 'none', color: TEAL, fontWeight: 700, fontSize: 15, textDecoration: 'underline', cursor: 'pointer' }}>Modifier</button>
          </div>
        ) : (
          <div style={{ marginBottom: 14 }}>
            <LocationAsk overlay={false} remember={false} title="Votre position"
              text="Pour vous montrer aux clients près de chez vous, PING a besoin de votre position (relevée une fois, jamais suivie, jamais partagée)."
              onChoose={(p, label) => { setCoords(p); setGeocodeError(''); if (label && !address.trim()) setAddress(label) }} />
          </div>
        )}
        <label>
          <span style={labelStyle}>Adresse {coords ? '(affichée sur votre profil)' : '— sert aussi à vous localiser si la géolocalisation ne fonctionne pas'}</span>
          <input value={address} onChange={e => setAddress(e.target.value)} autoComplete="street-address" style={{ ...inputStyle, marginTop: 6 }} />
        </label>
        {!coords && (
          <button type="button" onClick={searchAddress} disabled={!address.trim() || geocoding}
            style={{ width: '100%', marginTop: 10, minHeight: 48, padding: 12, borderRadius: 12, border: `1.5px solid ${GREEN}`, background: '#fff', color: TEAL, fontWeight: 700, fontSize: 16, opacity: (!address.trim() || geocoding) ? .5 : 1 }}>
            {geocoding ? 'Recherche…' : 'Retrouver cette adresse sur la carte'}
          </button>
        )}
        {geocodeError && <p role="alert" style={{ fontSize: 15, color: '#B3402F', marginTop: 10, lineHeight: 1.5 }}>{geocodeError}</p>}
        {prefilled && (
          <p style={{ fontSize: 15, color: '#8A5A00', background: '#FFF4DD', borderRadius: 12, padding: 12, marginTop: 14, lineHeight: 1.5 }}>
            Ces informations viennent de votre compte. Relisez-les, corrigez-les si besoin, puis touchez « Continuer ».
          </p>
        )}
        <label style={{ display: 'block', marginTop: 16 }}>
          <span style={labelStyle}>Téléphone</span>
          <input value={phone} onChange={e => setPhone(e.target.value)} onBlur={() => phone.trim() && setPhoneTouched(true)}
            type="tel" inputMode="tel" autoComplete="tel" aria-invalid={phoneTouched && !phoneValid(phone)}
            style={{ ...inputStyle, marginTop: 6, borderColor: phoneTouched && !phoneValid(phone) ? '#B3402F' : '#DCE5E3' }} />
          {phoneTouched && !phoneValid(phone)
            ? <span style={{ ...noteStyle, color: '#B3402F', fontWeight: 600 }}>Numéro invalide : saisissez 10 chiffres commençant par 0, ou un numéro en +33.</span>
            : <span style={noteStyle}>Obligatoire. Visible uniquement par PING, jamais publié.</span>}
        </label>
      </OnboardingStep>
    )
  }

  // bio — dernier écran
  return (
    <OnboardingStep step={stepIndex} total={STEPS.length} {...laterProps}
      title="Un mot pour vous présenter"
      subtitle="Une phrase suffit. Vous pourrez la modifier plus tard."
      onBack={back}
      onCta={finish} ctaLabel="Publier" ctaLoading={loading} ctaDisabled={!cgvOk}>
      <textarea value={bio} onChange={e => setBio(e.target.value)} rows={4} aria-label="Votre présentation"
        style={{ ...inputStyle, resize: 'vertical' }} />
      <p style={{ fontSize: 14, color: SLATE, marginTop: 8, lineHeight: 1.45 }}>
        Ce texte est public. Pour votre sécurité, n’y indiquez ni numéro de téléphone ni nom d’enseigne :
        les échanges et paiements passent par PING.
      </p>
      <label style={{ display: 'flex', gap: 12, alignItems: 'flex-start', marginTop: 16, padding: 14, borderRadius: 12, border: cgvOk ? `1.5px solid ${GREEN}` : '1.5px solid #DCE5E3', background: cgvOk ? 'rgba(18,179,156,.06)' : '#fff', cursor: 'pointer' }}>
        <input type="checkbox" checked={cgvOk} onChange={e => { setCgvOk(e.target.checked); setError('') }} style={{ marginTop: 0, width: 24, height: 24, accentColor: GREEN, flexShrink: 0 }} />
        <span style={{ fontSize: 15, color: NAVY, lineHeight: 1.5 }}>
          J&apos;accepte les <a href="/cgu#prestataires" target="_blank" rel="noreferrer" style={{ color: TEAL, fontWeight: 700 }}>CGV prestataires et le contrat de commission</a> :
          commission PING retenue sur mes versements, prélèvement SEPA des commissions non retenues, suspension en cas d&apos;impayé.
        </span>
      </label>
      <p style={{ ...noteStyle, marginTop: 14 }}>Statut, entreprise, TVA : à compléter ensuite depuis votre accueil (« Mon statut »). Vous êtes déjà réservable.</p>
      {error && <p role="alert" style={{ color: '#B3402F', fontSize: 15, marginTop: 10 }}>{error}</p>}
    </OnboardingStep>
  )
}
