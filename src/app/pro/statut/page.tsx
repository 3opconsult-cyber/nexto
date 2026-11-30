"use client"
// « Mon statut » (bloc 3, 29/11/2026) : le statut juridique, l'entreprise (SIRET), la forme, la TVA, le CESU
// et le numéro SAP ne sont plus demandés à l'inscription ; le prestataire les complète ici, depuis la carte
// « Rassurez vos clients » de l'accueil. Valeur par défaut : particulier. Tant que ce n'est pas renseigné, le
// prestataire est réservable et ses documents sont des « Reçus » (règle d'un non-immatriculé, inchangée).
// Les colonnes de PRO_STATUS_COLUMNS sont écrites avec leur repli si la base ne les connaît pas (migration 039).
import { useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { searchCompany, guessLegalStatus, CompanyMatch } from '@/lib/legalLookup'
import OnboardingStep from '@/components/OnboardingStep'
import { cesuEligible } from '@/lib/trades'
import { LEGAL_FORMS, type LegalForm, type VatStatus, VAT_FRANCHISE_MENTION, guessLegalForm, legalStatusFor, cleanVat, vatNumberValid, isMissingColumnError, VAT_RATES, PRO_STATUS_COLUMNS } from '@/lib/proStatus'
import { STATUS_DONE_KEY } from '@/lib/proStatusDone'

type Status = 'particulier' | 'professionnel' | null

const NAVY = '#123644', SLATE = '#4E6470', TEAL = '#0B8374', GREEN = '#12B39C'

function Pic({ name }: { name: 'person' | 'brief' }) {
  const p = { width: 28, height: 28, viewBox: '0 0 24 24', fill: 'none', stroke: TEAL, strokeWidth: 2, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, 'aria-hidden': true }
  return name === 'person'
    ? <svg {...p}><circle cx="12" cy="8" r="3.5" /><path d="M5 20c.8-3.6 3.6-5.5 7-5.5s6.2 1.9 7 5.5" /></svg>
    : <svg {...p}><rect x="3" y="7" width="18" height="13" rx="2" /><path d="M9 7V5h6v2M3 13h18" /></svg>
}

export default function ProStatut() {
  const router = useRouter()
  const [ready, setReady] = useState(false)
  const [status, setStatus] = useState<Status>('particulier')
  const [companyQuery, setCompanyQuery] = useState('')
  const [companyResults, setCompanyResults] = useState<CompanyMatch[]>([])
  const [selectedCompany, setSelectedCompany] = useState<CompanyMatch | null>(null)
  const [manualEntry, setManualEntry] = useState(false)
  const [siret, setSiret] = useState('')
  const [sapNumber, setSapNumber] = useState('')
  const [legalForm, setLegalForm] = useState<LegalForm | null>(null)
  const [vatStatus, setVatStatus] = useState<VatStatus | null>(null)
  const [vatNumber, setVatNumber] = useState('')
  const [vatRate, setVatRate] = useState<number | null>(null)
  const [vatTouched, setVatTouched] = useState(false)
  const [acceptsCesu, setAcceptsCesu] = useState(false)
  const [website, setWebsite] = useState('')
  const [trades, setTrades] = useState<string[]>([])
  const [existingLegal, setExistingLegal] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const uidRef = useRef<string | null>(null)
  const searchTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const backTo = useRef('/pro/dashboard')

  useEffect(() => {
    try {
      const r = new URLSearchParams(window.location.search).get('retour')
      if (r && r.startsWith('/') && !r.startsWith('//')) backTo.current = r
    } catch { }
    const supabase = createClient()
    supabase.auth.getUser().then(async ({ data: { user } }) => {
      if (!user) { router.push('/auth/login?next=' + encodeURIComponent('/pro/statut')); return }
      uidRef.current = user.id
      const { data: pp } = await supabase.from('provider_profiles').select('*').eq('id', user.id).maybeSingle()
      if (!pp) { router.push('/pro/onboarding'); return }
      const { data: extra } = await supabase.from('services').select('name').eq('provider_id', user.id)
      const names = [pp.trade, ...((extra ?? []) as any[]).map(r => String(r.name || '').toLowerCase())].filter(Boolean) as string[]
      setTrades(names)
      setExistingLegal(pp.legal_status ?? null)
      setStatus(pp.legal_status && pp.legal_status !== 'particulier' ? 'professionnel' : 'particulier')
      setSiret(pp.siret || '')
      setSapNumber(pp.sap_number || '')
      if (pp.legal_form) setLegalForm(pp.legal_form)
      else if (pp.legal_status === 'auto_entrepreneur') setLegalForm('micro')
      else if (['eurl', 'sasu', 'sarl'].includes(pp.legal_status)) setLegalForm(pp.legal_status)
      if (pp.vat_status) setVatStatus(pp.vat_status)
      if (pp.vat_number) setVatNumber(pp.vat_number)
      if (pp.vat_rate != null) setVatRate(Number(pp.vat_rate))
      if (pp.accepts_cesu_prefinance) setAcceptsCesu(true)
      if (pp.company_name) setCompanyQuery(pp.company_name)
      setWebsite(pp.website || '')
      setReady(true)
    })
  }, [router])

  useEffect(() => {
    if (companyQuery.trim().length < 2 || selectedCompany) { setCompanyResults([]); return }
    if (searchTimer.current) clearTimeout(searchTimer.current)
    searchTimer.current = setTimeout(async () => { setCompanyResults(await searchCompany(companyQuery)) }, 400)
    return () => { if (searchTimer.current) clearTimeout(searchTimer.current) }
  }, [companyQuery, selectedCompany])

  function pickCompany(c: CompanyMatch) {
    setSelectedCompany(c); setCompanyQuery(c.name); setCompanyResults([]); setSiret(c.siret)
    const g = guessLegalForm(c.natureJuridique)
    if (g) setLegalForm(g)
  }

  const isPro = status === 'professionnel'
  const vatOk = vatStatus === 'franchise' || (vatStatus === 'assujetti' && vatNumberValid(vatNumber) && vatRate != null)
  const hasCompany = !!(siret.trim() || selectedCompany || companyQuery.trim())
  const canSave = !!status && (!isPro || (hasCompany && !!legalForm && !!vatStatus && vatOk))

  async function save() {
    if (!canSave || !uidRef.current) { setVatTouched(true); return }
    setLoading(true); setError('')
    const supabase = createClient()
    const legalStatus = !isPro
      ? 'particulier'
      : legalStatusFor(legalForm, selectedCompany ? guessLegalStatus(selectedCompany.natureJuridique)
        : (existingLegal && existingLegal !== 'particulier' ? existingLegal : 'auto_entrepreneur'))
    const offersCesu = trades.some(cesuEligible)
    const statusCols: Record<string, any> = {
      legal_form: isPro ? legalForm : null,
      vat_status: isPro ? vatStatus : null,
      vat_number: isPro && vatStatus === 'assujetti' && vatNumber.trim() ? cleanVat(vatNumber) : null,
      vat_rate: isPro && vatStatus === 'assujetti' ? vatRate : null,
      accepts_cesu_prefinance: isPro && offersCesu && acceptsCesu,
    }
    const baseRow = {
      legal_status: legalStatus,
      siret: isPro ? (siret.trim() || null) : null,
      sap_number: isPro ? (sapNumber.trim() || null) : null,
      company_name: isPro ? (selectedCompany?.name || companyQuery.trim() || null) : null,
      website: website.trim() || null,
    }
    let { error: dbError } = await supabase.from('provider_profiles').update({ ...baseRow, ...statusCols }).eq('id', uidRef.current)
    if (dbError && isMissingColumnError(dbError)) {
      // Migration 039 pas encore appliquée : on enregistre sans le statut détaillé.
      const row: Record<string, any> = { ...baseRow, ...statusCols }
      for (const c of PRO_STATUS_COLUMNS) delete row[c]
      ;({ error: dbError } = await supabase.from('provider_profiles').update(row).eq('id', uidRef.current))
    }
    if (dbError) { setError('L’enregistrement a échoué. Vérifiez votre connexion et réessayez.'); setLoading(false); return }
    // Un particulier n'a rien d'autre à renseigner : on retient qu'il a confirmé son statut (sur cet appareil).
    try { localStorage.setItem(STATUS_DONE_KEY, uidRef.current) } catch { }
    router.push(backTo.current)
  }

  const inputStyle: React.CSSProperties = { display: 'block', width: '100%', border: '1px solid #DCE5E3', borderRadius: 12, padding: '14px 14px', fontSize: 16, fontFamily: 'inherit', color: NAVY, minHeight: 48 }
  const label: React.CSSProperties = { fontSize: 15, color: SLATE, fontWeight: 600 }
  const note: React.CSSProperties = { display: 'block', fontSize: 14, color: SLATE, marginTop: 5, lineHeight: 1.45 }
  const tile = (active: boolean): React.CSSProperties => ({
    display: 'flex', alignItems: 'center', gap: 14, width: '100%', textAlign: 'left', padding: 16, minHeight: 72, borderRadius: 16, marginBottom: 10, cursor: 'pointer', fontFamily: 'inherit',
    border: active ? `2px solid ${GREEN}` : '2px solid #E7EDEB', background: active ? 'rgba(18,179,156,.06)' : '#fff', color: NAVY,
  })
  const chip = (active: boolean): React.CSSProperties => ({ border: active ? `2px solid ${GREEN}` : '2px solid #E7EDEB', background: active ? 'rgba(18,179,156,.06)' : '#fff', color: NAVY, borderRadius: 999, padding: '0 16px', minHeight: 44, fontWeight: 700, fontSize: 15, cursor: 'pointer', fontFamily: 'Inter, sans-serif' })

  return (
    <OnboardingStep step={0} total={1} title="Mon statut"
      subtitle="Facultatif pour démarrer : vos clients vous réservent déjà. Renseigné, il apparaît sur votre profil et sur vos documents."
      onBack={() => router.push(backTo.current)} onCta={save} ctaLabel="Enregistrer" ctaLoading={loading || !ready} ctaDisabled={!canSave}>
      <button type="button" onClick={() => setStatus('particulier')} aria-pressed={status === 'particulier'} style={tile(status === 'particulier')}>
        <span aria-hidden style={{ width: 48, height: 48, borderRadius: 14, background: 'rgba(18,179,156,.1)', display: 'grid', placeItems: 'center', flex: '0 0 auto' }}><Pic name="person" /></span>
        <span><b style={{ display: 'block', fontSize: 17 }}>Un particulier</b><span style={{ fontSize: 14, fontWeight: 500, color: SLATE }}>Voisin, étudiant… pas de structure déclarée. Vos documents sont des « Reçus ».</span></span>
      </button>
      <button type="button" onClick={() => setStatus('professionnel')} aria-pressed={status === 'professionnel'} style={tile(status === 'professionnel')}>
        <span aria-hidden style={{ width: 48, height: 48, borderRadius: 14, background: 'rgba(18,179,156,.1)', display: 'grid', placeItems: 'center', flex: '0 0 auto' }}><Pic name="brief" /></span>
        <span><b style={{ display: 'block', fontSize: 17 }}>Un professionnel</b><span style={{ fontSize: 14, fontWeight: 500, color: SLATE }}>Auto-entrepreneur, société… avec un SIRET.</span></span>
      </button>

      {isPro && (
        <>
          <h2 style={{ fontFamily: 'Quicksand, sans-serif', fontSize: 18, color: NAVY, margin: '22px 0 6px' }}>Votre entreprise</h2>
          <span style={label}>Tapez son nom, on retrouve le SIRET pour vous.</span>
          <input value={companyQuery} onChange={e => { setCompanyQuery(e.target.value); setSelectedCompany(null) }} style={{ ...inputStyle, marginTop: 8 }} aria-label="Nom de l’entreprise" />
          {companyResults.length > 0 && (
            <div style={{ marginTop: 8, border: '1px solid #E7EDEB', borderRadius: 12, overflow: 'hidden' }}>
              {companyResults.map(c => (
                <button key={c.siret || c.siren} type="button" onClick={() => pickCompany(c)}
                  style={{ display: 'block', width: '100%', textAlign: 'left', padding: '12px 14px', minHeight: 56, border: 'none', borderBottom: '1px solid #F3F6F5', background: '#fff', cursor: 'pointer' }}>
                  <div style={{ fontWeight: 700, fontSize: 15, color: NAVY }}>{c.name}</div>
                  <div style={{ fontSize: 14, color: SLATE, marginTop: 2 }}>{[c.address, c.postalCode, c.city].filter(Boolean).join(', ') || 'Adresse non communiquée'}</div>
                </button>
              ))}
            </div>
          )}
          {(selectedCompany || (siret && !manualEntry)) && (
            <div style={{ marginTop: 12, padding: 12, borderRadius: 12, background: 'rgba(18,179,156,.08)', fontSize: 15, color: TEAL, fontWeight: 600 }}>SIRET {selectedCompany?.siret || siret}</div>
          )}
          <button type="button" onClick={() => { setManualEntry(m => !m); setSelectedCompany(null) }}
            style={{ marginTop: 10, minHeight: 44, background: 'none', border: 'none', color: SLATE, fontSize: 15, fontWeight: 700, textDecoration: 'underline', cursor: 'pointer' }}>
            {manualEntry ? 'Revenir à la recherche' : 'Je ne trouve pas mon entreprise : saisir le SIRET'}
          </button>
          {manualEntry && <input value={siret} onChange={e => setSiret(e.target.value)} inputMode="numeric" aria-label="SIRET" style={{ ...inputStyle, marginTop: 4 }} />}

          <h2 style={{ fontFamily: 'Quicksand, sans-serif', fontSize: 18, color: NAVY, margin: '22px 0 8px' }}>Forme juridique</h2>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 6 }}>
            {LEGAL_FORMS.map(f => (
              <button key={f.key} type="button" onClick={() => setLegalForm(f.key)} aria-pressed={legalForm === f.key} style={chip(legalForm === f.key)}>{f.label}</button>
            ))}
          </div>

          <h2 style={{ fontFamily: 'Quicksand, sans-serif', fontSize: 18, color: NAVY, margin: '22px 0 8px' }}>TVA</h2>
          <button type="button" onClick={() => setVatStatus('franchise')} aria-pressed={vatStatus === 'franchise'} style={tile(vatStatus === 'franchise')}>
            <span><b style={{ display: 'block', fontSize: 16 }}>Je ne facture pas la TVA</b><span style={{ fontSize: 14, fontWeight: 500, color: SLATE }}>Franchise en base : « {VAT_FRANCHISE_MENTION} » sur vos factures</span></span>
          </button>
          <button type="button" onClick={() => setVatStatus('assujetti')} aria-pressed={vatStatus === 'assujetti'} style={tile(vatStatus === 'assujetti')}>
            <span><b style={{ display: 'block', fontSize: 16 }}>Je suis assujetti à la TVA</b><span style={{ fontSize: 14, fontWeight: 500, color: SLATE }}>Votre numéro de TVA intracommunautaire figure sur vos factures</span></span>
          </button>
          {vatStatus === 'assujetti' && (
            <>
              <label style={{ display: 'block', marginTop: 4 }}>
                <span style={label}>N° de TVA intracommunautaire</span>
                <input value={vatNumber} onChange={e => setVatNumber(e.target.value)} onBlur={() => vatNumber.trim() && setVatTouched(true)}
                  autoCapitalize="characters" aria-invalid={vatTouched && !vatNumberValid(vatNumber)}
                  style={{ ...inputStyle, marginTop: 6, borderColor: vatTouched && !vatNumberValid(vatNumber) ? '#B3402F' : '#DCE5E3' }} />
                {vatTouched && !vatNumberValid(vatNumber) && <span style={{ ...note, color: '#B3402F', fontWeight: 600 }}>Numéro invalide : FR suivi de 11 caractères (ex. FR 12 345678901).</span>}
              </label>
              <div style={{ marginTop: 12 }}>
                <span style={label}>Taux de TVA de vos prestations</span>
                <div style={{ display: 'flex', gap: 8, marginTop: 6 }}>
                  {VAT_RATES.map(r => (
                    <button key={r} type="button" onClick={() => setVatRate(r)} aria-pressed={vatRate === r}
                      style={{ flex: 1, minHeight: 48, borderRadius: 12, border: vatRate === r ? `1.5px solid ${GREEN}` : '1px solid #DCE5E3', background: vatRate === r ? '#E6F8F5' : '#fff', color: NAVY, fontWeight: 700, fontSize: 16, cursor: 'pointer' }}>
                      {String(r).replace('.', ',')} %
                    </button>
                  ))}
                </div>
                <span style={note}>Vos prix affichés sont TTC : la facture en déduit le hors taxe et la TVA.</span>
              </div>
            </>
          )}

          <label style={{ display: 'block', marginTop: 22 }}>
            <span style={label}>Numéro de déclaration SAP (facultatif)</span>
            <input value={sapNumber} onChange={e => setSapNumber(e.target.value)} style={{ ...inputStyle, marginTop: 6 }} />
            <span style={note}>Si vous l’avez, vos clients peuvent bénéficier du crédit d’impôt de 50 %.</span>
          </label>
          {trades.some(cesuEligible) && (
            <label style={{ display: 'flex', gap: 12, alignItems: 'flex-start', marginTop: 16, padding: 14, borderRadius: 12, border: acceptsCesu ? `1.5px solid ${GREEN}` : '1.5px solid #DCE5E3', background: acceptsCesu ? 'rgba(18,179,156,.06)' : '#fff', cursor: 'pointer' }}>
              <input type="checkbox" checked={acceptsCesu} onChange={e => setAcceptsCesu(e.target.checked)} style={{ width: 24, height: 24, margin: 0, accentColor: GREEN, flexShrink: 0 }} />
              <span style={{ fontSize: 15, color: NAVY, lineHeight: 1.5 }}>
                <b>J’accepte le CESU préfinancé</b>
                <span style={note}>Titres remis au client par son employeur. Il faut être déclaré services à la personne et affilié au CRCESU. Affiché « Accepte le CESU préfinancé » sur votre profil.</span>
              </span>
            </label>
          )}
        </>
      )}

      <label style={{ display: 'block', marginTop: 22 }}>
        <span style={label}>Site internet (facultatif)</span>
        <input value={website} onChange={e => setWebsite(e.target.value)} inputMode="url" style={{ ...inputStyle, marginTop: 6 }} />
      </label>
      {error && <p role="alert" style={{ color: '#B3402F', fontSize: 15, marginTop: 12 }}>{error}</p>}
    </OnboardingStep>
  )
}
