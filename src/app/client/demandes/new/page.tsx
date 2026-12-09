"use client"
import '../../../aere.css'
import { useEffect, useMemo, useState, type CSSProperties, type ReactNode } from 'react'
import { filterMessage } from '@/lib/chatFilter'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import NavDrawer from '@/components/NavDrawer'
import { cesuEligible } from '@/lib/trades'
import { useCatalog, type RequestField } from '@/lib/catalog'
import { geocodeAddress, addressLocality } from '@/lib/geocode'
import { OFFLINE_TEXT, isNetworkMessage } from '@/lib/netError'
import { clearDraft, readDraft, writeDraft } from '@/lib/draft'
import LocationAsk from '@/components/LocationAsk'
import { markFirstAction } from '@/lib/firstAction'
import type { Point } from '@/lib/location'
import AddressChoice, { resolveAddress, type AddressValue } from '@/components/AddressChoice'
import { FREQUENCIES, HOUSEHOLD, LINEN_TYPES, PAYMENTS } from '@/components/RequestDetails'

const SLOTS = [
  { key: 'matin', label: 'Matin' },
  { key: 'apres-midi', label: 'Après-midi' },
  { key: 'soir', label: 'Soir' },
]
const HOURS = [1, 1.5, 2, 2.5, 3, 4, 5, 6]
const KILOS = [2, 4, 6, 8, 10, 15]

// Défini hors du composant : déclaré à l'intérieur, chaque frappe recréerait la section et ferait perdre
// le focus du champ en cours de saisie.
function Section({ title: t, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  return (
    <div style={{ padding: '0 0 28px', marginBottom: 28, borderBottom: '1px solid #E3EAE8' }}>
      <div style={{ fontFamily: 'Quicksand, sans-serif', fontWeight: 700, fontSize: 20, lineHeight: 1.5, color: '#123644' }}>{t}</div>
      {hint && <div style={{ fontSize: 15, lineHeight: 1.55, color: '#4E6470', marginTop: 4 }}>{hint}</div>}
      <div style={{ marginTop: 16 }}>{children}</div>
    </div>
  )
}

// Annonce du particulier (Romain 31/10, « comme sur Airbnb ») : un besoin publié à son adresse, visible des
// prestataires à proximité (requests_nearby, status='open') sans prix fixe. Ils répondent depuis /pro/carte
// (provider_respond_to_request) et le prix se fixe dans la conversation. Détails selon le service :
// surface et heures pour le ménage / nettoyage, kilos et types de linge pour le repassage.
export default function NewOpenRequestPage() {
  const router = useRouter()
  // Services proposés et champs de l'annonce : catalogue en base (admin > Catalogue), repli trades.ts.
  const catalog = useCatalog()
  const [category, setCategory] = useState('menage')
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [surface, setSurface] = useState('')
  const [pieces, setPieces] = useState(0)
  const [hours, setHours] = useState<number | null>(2)
  const [kilos, setKilos] = useState<number | null>(null)
  const [linen, setLinen] = useState<string[]>([])
  const [frequency, setFrequency] = useState('ponctuel')
  const [household, setHousehold] = useState<string | null>(null)
  const [payment, setPayment] = useState('indifferent')
  const [desiredDate, setDesiredDate] = useState('')
  const [desiredSlot, setDesiredSlot] = useState('matin')
  const [budgetMin, setBudgetMin] = useState('')
  const [budgetMax, setBudgetMax] = useState('')
  const [urgent, setUrgent] = useState(false)
  // Combien de prestataires peuvent contacter le client (9/12, Romain) : l'annonce se cache une fois ce nombre atteint.
  const [maxContacts, setMaxContacts] = useState(3)
  const [profileAddress, setProfileAddress] = useState<string | null>(null)
  const [addr, setAddr] = useState<AddressValue>({ mode: 'profil', other: '', confirmed: false })
  const [error, setError] = useState('')
  const [creating, setCreating] = useState(false)
  // Sections facultatives (types de linge, foyer, mode de paiement) repliées par défaut (audit 19/11,
  // correction 18) : le formulaire tient sans défilement obligatoire jusqu'à « Publier ».
  const [more, setMore] = useState(false)

  // Brouillon d'annonce (audit 23/11, correction 5) : gardé dans le navigateur de CE téléphone (jamais envoyé), repris
  // après un rechargement ou une coupure, effacé à la publication ou au bout de 7 jours. Un brouillon par compte.
  const [draftUid, setDraftUid] = useState<string | null>(null)
  const [draftReady, setDraftReady] = useState(false)
  const [draftRestored, setDraftRestored] = useState(false)

  useEffect(() => {
    const sb = createClient()
    sb.auth.getUser().then(async ({ data: { user } }) => {
      if (!user) { router.push('/auth/login?next=/client/demandes/new'); return }
      setDraftUid(user.id)
      const d = readDraft(user.id)
      if (d) {
        const today = new Date(); today.setHours(0, 0, 0, 0)
        const todayIso = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`
        if (typeof d.category === 'string') setCategory(d.category)
        if (typeof d.title === 'string') setTitle(d.title)
        if (typeof d.description === 'string') setDescription(d.description)
        if (typeof d.surface === 'string') setSurface(d.surface)
        if (typeof d.pieces === 'number') setPieces(d.pieces)
        if (d.hours === null || typeof d.hours === 'number') setHours(d.hours)
        if (d.kilos === null || typeof d.kilos === 'number') setKilos(d.kilos)
        if (Array.isArray(d.linen)) setLinen(d.linen.filter((x: unknown) => typeof x === 'string'))
        if (typeof d.frequency === 'string') setFrequency(d.frequency)
        if (d.household === null || typeof d.household === 'string') setHousehold(d.household)
        if (typeof d.payment === 'string') setPayment(d.payment)
        if (typeof d.desiredDate === 'string' && d.desiredDate >= todayIso) setDesiredDate(d.desiredDate)
        if (typeof d.desiredSlot === 'string') setDesiredSlot(d.desiredSlot)
        if (typeof d.budgetMin === 'string') setBudgetMin(d.budgetMin)
        if (typeof d.budgetMax === 'string') setBudgetMax(d.budgetMax)
        if (typeof d.urgent === 'boolean') setUrgent(d.urgent)
        if (d.addr && (d.addr.mode === 'profil' || d.addr.mode === 'autre') && typeof d.addr.other === 'string') setAddr({ mode: d.addr.mode, other: d.addr.other, confirmed: !!d.addr.confirmed })
        if (typeof d.more === 'boolean') setMore(d.more)
        setDraftRestored(true)
      }
      setDraftReady(true)
      const { data } = await sb.from('profiles').select('address').eq('id', user.id).maybeSingle()
      setProfileAddress(data?.address?.trim() || null)
    })
  }, [router])
  useEffect(() => {
    if (!draftReady || !draftUid) return
    const t = setTimeout(() => {
      writeDraft(draftUid, { category, title, description, surface, pieces, hours, kilos, linen, frequency, household, payment, desiredDate, desiredSlot, budgetMin, budgetMax, urgent, addr, more })
    }, 400)
    return () => clearTimeout(t)
  }, [draftReady, draftUid, category, title, description, surface, pieces, hours, kilos, linen, frequency, household, payment, desiredDate, desiredSlot, budgetMin, budgetMax, urgent, addr, more])

  // Champs de l'annonce du service choisi (catalogue) : linge pour le repassage, logement sinon.
  const fields = new Set<RequestField>(catalog.get(category)?.request_fields ?? [])
  const has = (f: RequestField) => fields.has(f)
  const linenService = has('linen_kg') || has('linen_types')
  const homeService = has('surface_m2') || has('nombre_pieces') || has('hours_wanted')
  useEffect(() => {
    if (catalog.selectable.length && !catalog.selectable.some(s => s.key === category)) setCategory(catalog.selectable[0].key)
  }, [catalog.selectable, category])
  // « Payer en CESU préfinancé » : seulement pour un service éligible (src/lib/trades.ts, cesuEligible).
  const cesuOk = cesuEligible(category)
  const paymentChoices = PAYMENTS.filter(p => p.key !== 'cesu' || cesuOk)
    .map(p => p.key === 'cesu' ? { ...p, label: 'Payer en CESU préfinancé' } : p)
  useEffect(() => { if (!cesuOk && payment === 'cesu') setPayment('indifferent') }, [cesuOk, payment])
  const days = useMemo(() => {
    const out: Date[] = []; const d0 = new Date(); d0.setHours(0, 0, 0, 0)
    for (let i = 0; i < 14; i++) { const d = new Date(d0); d.setDate(d0.getDate() + i); out.push(d) }
    return out
  }, [])
  const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

  // Adresse non reconnue : on explique avant de demander la position (qc-production B2), puis on reprend l'envoi.
  const [askPos, setAskPos] = useState(false)

  async function submit(fallbackPoint?: Point) {
    if (!title.trim()) { setError('Indiquez un titre pour votre annonce.'); return }
    const chosen = resolveAddress(profileAddress, addr)
    if ('error' in chosen) { setError(chosen.error as string); return }
    const address = chosen.address
    // Anti-contournement : l'annonce est lue par tous les prestataires du secteur ; un numéro ou un
    // e-mail permettrait de traiter hors de PING (et sans commission). Les échanges se font dans le chat.
    const leak = filterMessage(`${title} ${description}`).reasons.filter(r => r !== 'coordonnées hors plateforme')
    if (leak.length) { setError(`Retirez le ${leak[0]} : vos coordonnées restent masquées, les prestataires vous écrivent dans PING.`); return }
    setError('')
    setCreating(true)

    // Position de l'annonce = l'adresse d'intervention (géocodée), pas l'endroit où se trouve le téléphone.
    // La position de l'appareil ne sert qu'en secours si l'adresse n'est pas reconnue.
    let point = fallbackPoint || await geocodeAddress(address).catch(() => null)
    // Adresse complète non reconnue : on réessaie avec le code postal et la ville de CETTE adresse
    // (jamais une ville choisie ailleurs : l'annonce reste dans la commune du client).
    if (!point) point = await geocodeAddress(addressLocality(address)).catch(() => null)
    if (!point) {
      setCreating(false)
      // Hors ligne, l'adresse ne peut pas être reconnue : ce n'est pas un problème de position (audit 23/11).
      if (typeof navigator !== 'undefined' && navigator.onLine === false) { setError(`${OFFLINE_TEXT} Votre brouillon est gardé sur ce téléphone.`); return }
      setAskPos(true)
      return
    }

    const supabase = createClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) { router.push('/auth/login?next=/client/demandes/new'); return }
    if (chosen.saveToProfile) await supabase.from('profiles').update({ address }).eq('id', user.id)

    const minCents = budgetMin ? Math.round(Number(budgetMin) * 100) : null
    const maxCents = budgetMax ? Math.round(Number(budgetMax) * 100) : null
    const surfaceN = surface ? Math.round(Number(surface)) : null

    const row: Record<string, any> = {
      requester_id: user.id, category, title: title.trim(), description: description.trim(),
      budget_min_cents: minCents, budget_max_cents: maxCents,
      budget_cents: maxCents ?? minCents,
      desired_date: desiredDate || null, desired_slot: desiredSlot, frequency,
      hours_wanted: has('hours_wanted') ? hours : null,
      surface_m2: has('surface_m2') && surfaceN && surfaceN > 0 ? surfaceN : null,
      linen_kg: has('linen_kg') ? kilos : null,
      linen_types: has('linen_types') && linen.length ? linen : null,
      household_size: has('household_size') ? household : null, payment_pref: payment === 'cesu' && !cesuOk ? 'indifferent' : payment,
      address,
      lat: point.lat, lng: point.lng,
      status: 'open', urgent, max_contacts: maxContacts,
    }
    if (has('nombre_pieces') && pieces > 0) row.nombre_pieces = pieces
    let { error: reqErr } = await supabase.from('requests').insert(row)
    // Colonne nombre_pieces pas encore posée (migration 032) : on republie sans ce champ.
    // Colonne max_contacts pas encore posée (migration 072) : on republie sans ce champ.
    if (reqErr && /max_contacts/i.test(reqErr.message || '')) {
      delete row.max_contacts
      ;({ error: reqErr } = await supabase.from('requests').insert(row))
    }
    if (reqErr && 'nombre_pieces' in row && /nombre_pieces/i.test(reqErr.message || '')) {
      delete row.nombre_pieces
      ;({ error: reqErr } = await supabase.from('requests').insert(row))
    }
    if (reqErr) {
      setError(isNetworkMessage(reqErr.message) ? `${OFFLINE_TEXT} Votre brouillon est gardé sur ce téléphone.` : 'Impossible de publier l’annonce. Réessayez dans un instant.')
      setCreating(false); return
    }

    clearDraft(user.id)
    markFirstAction('demande')
    router.push('/client/demandes')
  }

  const fieldStyle: CSSProperties = { display: 'block', width: '100%', marginTop: 6, border: '1.5px solid #CFDAD7', borderRadius: 14, padding: '12px 16px', minHeight: 52, fontSize: 16, lineHeight: 1.4, background: '#fff', boxSizing: 'border-box' }
  const labelStyle: CSSProperties = { fontSize: 15, lineHeight: 1.5, color: '#123644', fontWeight: 600 }
  const chip = (on: boolean): CSSProperties => ({
    minHeight: 48, padding: '0 18px', borderRadius: 999, cursor: 'pointer', fontWeight: 700, fontSize: 15, color: on ? '#fff' : '#123644',
    border: 'none', background: on ? '#0B8374' : '#EEF3F2',
  })

  return (
    <div className="aere a-lift" style={{ minHeight: '100vh', background: '#123644', fontFamily: 'Inter, sans-serif', paddingBottom: 100 }}>
      <div style={{ padding: '16px 20px 0', display: 'flex', alignItems: 'center', gap: 10 }}>
        <NavDrawer />
        <button onClick={() => router.back()} style={{ color: '#fff', background: 'rgba(255,255,255,.1)', border: 'none', borderRadius: 12, minHeight: 48, padding: '0 16px', fontSize: 15, fontWeight: 700, cursor: 'pointer' }}>← Retour</button>
      </div>
      <div style={{ padding: '20px 20px 16px' }}>
        <div style={{ fontFamily: 'Quicksand, sans-serif', fontWeight: 700, fontSize: 22, color: '#fff' }}>Déposer une demande</div>
        <p style={{ fontSize: 15, lineHeight: 1.55, color: 'rgba(255,255,255,.9)', marginTop: 8, maxWidth: '40ch' }}>
          Votre annonce est visible des prestataires à proximité, sans votre adresse exacte. Ils vous font une proposition chiffrée, à négocier dans la conversation.
        </p>
      </div>

      <div style={{ background: '#F3F6F5', borderRadius: '20px 20px 0 0', padding: '28px 20px', minHeight: '60vh', maxWidth: 640, margin: '0 auto' }}>
        {draftRestored && (
          <div role="status" data-draft-note style={{ display: 'flex', alignItems: 'center', gap: 10, background: 'transparent', border: 'none', borderRadius: 12, padding: '0 0 8px', marginBottom: 20, fontSize: 15, lineHeight: 1.55, color: '#123644', fontWeight: 600 }}>
            <span style={{ flex: 1 }}>Votre brouillon a été repris : il est gardé sur ce téléphone jusqu’à la publication.</span>
            <button type="button" onClick={() => { if (draftUid) clearDraft(draftUid); window.location.reload() }}
              style={{ minHeight: 44, padding: '0 12px', border: 'none', background: 'none', color: '#0B8374', fontWeight: 700, fontSize: 15, textDecoration: 'underline', cursor: 'pointer' }}>Repartir de zéro</button>
          </div>
        )}
        <Section title="Quel service ?">
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {catalog.selectable.map(t => <button key={t.key} type="button" onClick={() => setCategory(t.key)} style={chip(category === t.key)}>{t.label}</button>)}
          </div>
        </Section>

        <Section title="Votre besoin">
          <label style={{ display: 'block', marginBottom: 12 }}>
            <span style={labelStyle}>Titre de l’annonce</span>
            <input value={title} onChange={e => setTitle(e.target.value)} style={fieldStyle} />
          </label>
          <label style={{ display: 'block' }}>
            <span style={labelStyle}>Description <span style={{ fontWeight: 500 }}>(facultatif)</span></span>
            <textarea value={description} onChange={e => setDescription(e.target.value)} rows={3}
              style={{ ...fieldStyle, fontFamily: 'inherit' }} />
          </label>
        </Section>

        {linenService && (has('linen_kg') || more) && (
          <Section title="Le linge" hint="Une idée de la quantité aide le prestataire à chiffrer.">
            {has('linen_kg') && <>
            <span style={labelStyle}>Quantité</span>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', margin: '8px 0 14px' }}>
              {KILOS.map(k => <button key={k} type="button" onClick={() => setKilos(kilos === k ? null : k)} style={chip(kilos === k)}>{k} kg{k === 15 ? ' et +' : ''}</button>)}
            </div>
            </>}
            {has('linen_types') && more && <>
            <span style={labelStyle}>Types de linge</span>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 8 }}>
              {LINEN_TYPES.map(l => {
                const on = linen.includes(l.key)
                return <button key={l.key} type="button" aria-pressed={on} onClick={() => setLinen(on ? linen.filter(x => x !== l.key) : [...linen, l.key])} style={chip(on)}>{l.label}</button>
              })}
            </div>
            </>}
          </Section>
        )}
        {!linenService && homeService && (
          <Section title="Le logement" hint="Surface et durée souhaitée, pour une proposition au plus juste.">
            {(has('surface_m2') || has('nombre_pieces')) && (
            <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap', alignItems: 'flex-end', marginBottom: 14 }}>
              {has('surface_m2') && (
              <label style={{ display: 'block' }}>
                <span style={labelStyle}>Surface (m²)</span>
                <input type="number" inputMode="numeric" min="1" value={surface} onChange={e => setSurface(e.target.value)} style={{ ...fieldStyle, width: 140 }} />
              </label>
              )}
              {has('nombre_pieces') && (
              <div>
                <span style={labelStyle}>Nombre de pièces</span>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginTop: 6 }}>
                  <button type="button" aria-label="Moins de pièces" disabled={pieces <= 0} onClick={() => setPieces(Math.max(0, pieces - 1))}
                    style={{ width: 44, height: 44, borderRadius: 12, border: 'none', background: '#EEF3F2', fontSize: 20, fontWeight: 700, color: '#123644', cursor: 'pointer', opacity: pieces <= 0 ? .45 : 1 }}>−</button>
                  <span aria-live="polite" style={{ minWidth: 28, textAlign: 'center', fontWeight: 700, fontSize: 18, color: '#123644' }}>{pieces || '–'}</span>
                  <button type="button" aria-label="Plus de pièces" disabled={pieces >= 30} onClick={() => setPieces(Math.min(30, pieces + 1))}
                    style={{ width: 44, height: 44, borderRadius: 12, border: 'none', background: '#EEF3F2', fontSize: 20, fontWeight: 700, color: '#123644', cursor: 'pointer', opacity: pieces >= 30 ? .45 : 1 }}>+</button>
                </div>
              </div>
              )}
            </div>
            )}
            {has('hours_wanted') && <>
            <span style={labelStyle}>Nombre d’heures souhaité</span>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 8 }}>
              {HOURS.map(h => <button key={h} type="button" onClick={() => setHours(hours === h ? null : h)} style={chip(hours === h)}>{String(h).replace('.', ',')} h</button>)}
            </div>
            </>}
          </Section>
        )}

        {has('household_size') && more && (
        <Section title="Votre foyer">
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {HOUSEHOLD.map(h => <button key={h.key} type="button" onClick={() => setHousehold(household === h.key ? null : h.key)} style={chip(household === h.key)}>{h.label}</button>)}
          </div>
        </Section>
        )}

        <Section title="Quand ?">
          <span style={labelStyle}>Fréquence</span>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', margin: '8px 0 14px' }}>
            {FREQUENCIES.map(f => <button key={f.key} type="button" onClick={() => setFrequency(f.key)} style={chip(frequency === f.key)}>{f.label}</button>)}
          </div>
          <span style={labelStyle}>{frequency === 'ponctuel' ? 'Jour souhaité' : 'À partir du'}</span>
          <div style={{ display: 'flex', gap: 10, overflowX: 'auto', padding: '10px 0 10px' }}>
            {days.map((d, i) => {
              const k = iso(d); const on = desiredDate === k
              return (
                <button key={k} type="button" onClick={() => setDesiredDate(on ? '' : k)}
                  style={{ ...chip(on), flex: '0 0 auto', width: 66, minHeight: 80, padding: '8px 0', textAlign: 'center', borderRadius: 14, background: on ? '#0B8374' : '#EEF3F2', color: on ? '#fff' : '#123644', border: 'none' }}>
                  <div style={{ fontSize: 13, fontWeight: 600, textTransform: 'capitalize' }}>{i === 0 ? 'Auj.' : d.toLocaleDateString('fr-FR', { weekday: 'short' }).replace('.', '')}</div>
                  <div style={{ fontSize: 18, lineHeight: 1.3 }}>{d.getDate()}</div>
                  <div style={{ fontSize: 13, fontWeight: 600 }}>{d.toLocaleDateString('fr-FR', { month: 'short' }).replace('.', '')}</div>
                </button>
              )
            })}
          </div>
          <div style={{ display: 'flex', gap: 10, marginTop: 14, flexWrap: 'wrap' }}>
            {SLOTS.map(s => <button key={s.key} type="button" onClick={() => setDesiredSlot(s.key)} style={{ ...chip(desiredSlot === s.key), flex: 1 }}>{s.label}</button>)}
          </div>
          <div style={{ marginTop: 20 }}>
            <span style={{ display: 'block', fontWeight: 700, fontSize: 16, color: '#123644' }}>Combien de prestataires peuvent vous contacter ?</span>
            <span style={{ display: 'block', fontSize: 15, lineHeight: 1.5, color: '#4E6470', marginBottom: 10 }}>Une fois ce nombre atteint, votre annonce n’est plus montrée. Elle revient si vous clôturez une discussion.</span>
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
              {[1, 3, 5, 10].map(n => <button key={n} type="button" onClick={() => setMaxContacts(n)} aria-pressed={maxContacts === n} style={{ ...chip(maxContacts === n), flex: 1 }}>{n}</button>)}
            </div>
          </div>
          <button type="button" onClick={() => setUrgent(!urgent)} aria-pressed={urgent}
            style={{ display: 'flex', alignItems: 'center', gap: 12, width: '100%', textAlign: 'left', padding: '14px 16px', marginTop: 20, minHeight: 64, borderRadius: 16, cursor: 'pointer', border: 'none', background: urgent ? 'rgba(232,116,59,.12)' : '#EEF3F2' }}>
            <span style={{ width: 38, height: 22, borderRadius: 999, background: urgent ? '#E8743B' : '#DCE5E3', position: 'relative', flexShrink: 0 }}>
              <span style={{ position: 'absolute', top: 2, left: urgent ? 18 : 2, width: 18, height: 18, borderRadius: '50%', background: '#fff', transition: 'left .15s' }} />
            </span>
            <span>
              <span style={{ display: 'block', fontWeight: 700, fontSize: 16, color: '#123644' }}>C’est urgent</span>
              <span style={{ display: 'block', fontSize: 15, lineHeight: 1.5, color: '#4E6470' }}>Votre annonce passe en tête et s’affiche en orange chez les prestataires.</span>
            </span>
          </button>
        </Section>

        <Section title={more ? 'Budget et paiement' : 'Budget'}>
          <div style={{ display: 'flex', gap: 8 }}>
            <label style={{ flex: 1 }}>
              <span style={labelStyle}>Budget minimum (€)</span>
              <input type="number" value={budgetMin} onChange={e => setBudgetMin(e.target.value)} min="0" step="1" style={fieldStyle} />
            </label>
            <label style={{ flex: 1 }}>
              <span style={labelStyle}>Budget maximum (€)</span>
              <input type="number" value={budgetMax} onChange={e => setBudgetMax(e.target.value)} min="0" step="1" style={fieldStyle} />
            </label>
          </div>
          <p style={{ fontSize: 15, lineHeight: 1.55, color: '#4E6470', margin: '10px 0 0' }}>Indicatif seulement : les propositions reçues peuvent différer, vous restez libre de refuser.</p>
          {more && <>
          <div style={{ height: 14 }} />
          <span style={labelStyle}>Mode de paiement souhaité</span>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 8 }}>
            {paymentChoices.map(p => <button key={p.key} type="button" onClick={() => setPayment(p.key)} style={chip(payment === p.key)}>{p.label}</button>)}
          </div>
          {cesuOk && <p style={{ fontSize: 15, lineHeight: 1.55, color: '#4E6470', marginTop: 10 }}>Le CESU préfinancé (titres remis par un employeur ou un comité d’entreprise) n’est possible qu’avec un prestataire qui l’accepte : c’est indiqué sur son profil. Vous gérez vous-même votre crédit d’impôt.</p>}
          </>}
        </Section>

        {/* Précisions facultatives repliées (foyer, types de linge, mode de paiement dont CESU). */}
        <button type="button" onClick={() => setMore(m => !m)} aria-expanded={more}
          style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, width: '100%', minHeight: 56, marginBottom: 28, padding: '0 0', borderRadius: 16, border: 'none', background: 'transparent', cursor: 'pointer', textAlign: 'left' }}>
          <span>
            <span style={{ display: 'block', fontWeight: 700, fontSize: 16, color: '#0B8374' }}>{more ? 'Masquer les précisions' : 'Ajouter des précisions (facultatif)'}</span>
            {!more && <span style={{ display: 'block', fontSize: 15, color: '#4E6470' }}>{[linenService && has('linen_types') ? 'types de linge' : null, has('household_size') ? 'foyer' : null, cesuOk ? 'paiement, CESU' : 'mode de paiement'].filter(Boolean).join(', ')}</span>}
          </span>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#4E6470" strokeWidth="2.2" aria-hidden="true" style={{ transform: more ? 'rotate(180deg)' : 'none', flexShrink: 0 }}><path d="M6 9l6 6 6-6" /></svg>
        </button>

        <Section title="Adresse d’intervention" hint="Communiquée au prestataire seulement une fois la mission confirmée. Les prestataires voient seulement la distance.">
          <AddressChoice profileAddress={profileAddress} value={addr} onChange={setAddr} />
        </Section>

        {askPos && (
          <LocationAsk remember={false} modal allowCity={false} title="Adresse non reconnue"
            text="Précisez l’adresse (numéro, rue, code postal, ville), ou placez votre demande là où vous êtes : PING a besoin de sa position pour la montrer aux prestataires du secteur (relevée une fois, jamais suivie, jamais partagée)."
            gpsLabel="Utiliser ma position"
            onClose={() => setAskPos(false)}
            onChoose={p => { setAskPos(false); submit(p) }} />
        )}

        {/* « Publier » collant au-dessus de la barre du bas (audit 19/11, correction 18). */}
        <div style={{ position: 'sticky', bottom: 'var(--tabbar-h, 0px)', zIndex: 20, margin: '0 -20px', padding: '12px 20px calc(12px + env(safe-area-inset-bottom, 0px))', background: '#F3F6F5', borderTop: 'none' }}>
          {error && <p role="alert" style={{ color: '#B3402F', fontSize: 15, lineHeight: 1.5, fontWeight: 600, margin: '0 0 8px' }}>{error}</p>}
          <button onClick={() => submit()} disabled={creating} style={{ width: '100%', minHeight: 50, border: 'none', background: '#0B8374', color: '#fff', fontFamily: 'Quicksand, sans-serif', fontWeight: 700, fontSize: 17, padding: 14, borderRadius: 999, cursor: 'pointer', opacity: creating ? 0.7 : 1 }}>
            {creating ? 'Publication…' : 'Publier mon annonce'}
          </button>
        </div>
      </div>
    </div>
  )
}

