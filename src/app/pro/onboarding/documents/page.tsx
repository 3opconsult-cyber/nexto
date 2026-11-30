"use client"
import { notifyAdminDocument } from '@/lib/notify'
import { useState, useRef, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { trackEvent } from '@/lib/tracking'
import OnboardingStep from '@/components/OnboardingStep'
import { DOC_TYPES } from '@/lib/documents'
import { Ic } from '@/components/PingIcons'
import { useCatalog, docsForServices } from '@/lib/catalog'
import { fetchProviderActivities } from '@/lib/services'

// Une étape du tunnel : les pièces de base (DOC_TYPES), puis celles que le catalogue des services
// demande pour les métiers choisis (lot 27). `id` = clé de l'étape ; `kind` = rubrique de Mes pièces ;
// `type` = type de pièce dans la rubrique (fichier `<kind>--<type>-…`, comme dans Mes pièces).
type Step = { id: string; kind: string; type: string | null; question: string; subtitle?: string; label: string }

const ICONS: Record<string, JSX.Element> = {
  identite: (
    <svg width="38" height="38" viewBox="0 0 24 24" fill="none" stroke="#123644" strokeWidth="1.6"><rect x="2" y="5" width="20" height="14" rx="2"/><circle cx="8" cy="12" r="2.2"/><path d="M13 10.5h6M13 13.5h4"/><path d="M5.5 16.5c.5-1.5 1.8-2.3 2.5-2.3s2 .8 2.5 2.3"/></svg>
  ),
  rcpro: (
    <svg width="38" height="38" viewBox="0 0 24 24" fill="none" stroke="#123644" strokeWidth="1.6"><path d="M12 2l8 4v5c0 5-3.5 8-8 10-4.5-2-8-5-8-10V6z"/><path d="M9 12l2 2 4-4"/></svg>
  ),
  kbis: (
    <svg width="38" height="38" viewBox="0 0 24 24" fill="none" stroke="#123644" strokeWidth="1.6"><path d="M4 4h10l6 6v10H4z"/><path d="M14 4v6h6"/><path d="M8 13h8M8 16.5h5"/></svg>
  ),
  diplome: (
    <svg width="38" height="38" viewBox="0 0 24 24" fill="none" stroke="#123644" strokeWidth="1.6"><path d="M12 2l9 5-9 5-9-5 9-5z"/><path d="M6 10.5V16c0 1.5 2.7 3 6 3s6-1.5 6-3v-5.5"/><path d="M21 8v6"/></svg>
  ),
}

export default function ProDocuments() {
  const router = useRouter()
  const [stepIndex, setStepIndex] = useState(0)
  const [uploaded, setUploaded] = useState<Record<string, string>>({})
  const [uploading, setUploading] = useState(false)
  const [ready, setReady] = useState(false)
  const [particulier, setParticulier] = useState(false)
  const [error, setError] = useState('')
  const inputRef = useRef<HTMLInputElement>(null)
  const catalog = useCatalog()
  const [myTrades, setMyTrades] = useState<string[]>([])

  useEffect(() => {
    const supabase = createClient()
    supabase.auth.getUser().then(async ({ data: { user } }) => {
      if (!user) { setReady(true); return }
      const { data: pp } = await supabase.from('provider_profiles').select('legal_status, trade').eq('id', user.id).single()
      setParticulier(pp?.legal_status === 'particulier')
      fetchProviderActivities([{ id: user.id, trade: pp?.trade || '' }]).then(a => setMyTrades(a[user.id] ?? []), () => {})
      const { data } = await supabase.from('documents').select('kind, storage_path').eq('owner_id', user.id)
      const map: Record<string, string> = {}
      // Nom lisible du justificatif (jamais le nom technique du fichier stocké).
      ;(data ?? []).forEach((d: any) => { map[d.kind] = DOC_TYPES.find(t => t.key === d.kind)?.label || 'Document déposé' })
      setUploaded(map)
      setReady(true)
    })
  }, [])

  // Un particulier n'a pas d'entreprise : jamais de justificatif SIRET / Kbis pour lui.
  const base: Step[] = (particulier ? DOC_TYPES.filter(t => t.key !== 'kbis') : DOC_TYPES)
    .map(t => ({ id: t.key, kind: t.key, type: null, question: t.question, subtitle: t.subtitle, label: t.label }))
  const asked: Step[] = docsForServices(catalog, myTrades).map(a => ({
    id: `${a.kind}--${a.type}`, kind: a.kind, type: a.type, label: a.label,
    question: `Avez-vous ce document : ${a.label} ?`,
    subtitle: `Demandé par PING pour ${a.services.join(', ').toLowerCase()}.${a.required ? '' : ' Facultatif.'}`,
  }))
  const docTypes = [...base, ...asked]
  const doc = docTypes[Math.min(stepIndex, docTypes.length - 1)]
  const isLast = stepIndex === docTypes.length - 1

  if (!ready) {
    return (
      <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#123644' }}>
        <div style={{ color: '#fff', fontFamily: 'Quicksand, sans-serif', fontSize: 16 }}>Chargement…</div>
      </div>
    )
  }

  async function handleFile(file: File) {
    setError('')
    if (file.size > 10 * 1024 * 1024) { setError('Fichier trop lourd : 10 Mo maximum.'); return }
    setUploading(true)
    const supabase = createClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) { setUploading(false); setError('Session expirée : reconnectez-vous pour déposer ce document.'); return }

    const ext = file.name.split('.').pop()
    const path = doc.type ? `${user.id}/${doc.kind}--${doc.type}-${Date.now()}.${ext}` : `${user.id}/${doc.kind}-${Date.now()}.${ext}`
    const { error: upErr } = await supabase.storage.from('documents').upload(path, file, { upsert: true })

    if (upErr) { setError("L'envoi du fichier a échoué. Vérifiez votre connexion et réessayez."); setUploading(false); return }
    const { error: rowErr } = await supabase.from('documents').upsert({
      owner_id: user.id, kind: doc.kind, storage_path: path, status: 'pending',
    }, { onConflict: 'owner_id,kind' })
    if (rowErr) { setError("Le fichier est envoyé mais n'a pas pu être enregistré. Réessayez."); setUploading(false); return }
    setUploaded(u => ({ ...u, [doc.id]: file.name }))
    notifyAdminDocument()
    trackEvent('document_uploaded', doc.type ? { kind: doc.kind, type: doc.type } : { kind: doc.kind })
    setUploading(false)
  }

  function goNext() {
    setError('')
    if (isLast) router.push('/pro/attente')
    else setStepIndex(i => i + 1)
  }

  return (
    <OnboardingStep
      aere
      step={stepIndex}
      total={docTypes.length}
      title={doc.question}
      subtitle={doc.subtitle || "Facultatif pour apparaître sur la carte : il rassure vos futurs clients."}
      onBack={stepIndex > 0 ? () => setStepIndex(i => i - 1) : undefined}
      onSkip={goNext}
      skipLabel="Passer, je le ferai plus tard"
      onCta={goNext}
      ctaLabel={uploaded[doc.id] ? (isLast ? 'Terminer' : 'Continuer') : 'Continuer sans ce document'}
      ctaLoading={uploading}
    >
      <input ref={inputRef} type="file" style={{ display: 'none' }} accept=".pdf,.jpg,.jpeg,.png"
        onChange={e => { if (e.target.files?.[0]) { handleFile(e.target.files[0]); e.target.value = '' } }} />

      {doc.kind !== 'diplome' && (
        <div style={{ display: 'flex', gap: 12, alignItems: 'flex-start', padding: '18px 16px', borderRadius: 16, background: 'rgba(18,179,156,.1)', border: 'none', marginBottom: 24 }}>
          <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="#12B39C" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ flexShrink: 0, marginTop: 1 }}><path d="M12 2l8 4v5c0 5-3.5 8-8 10-4.5-2-8-5-8-10V6z"/><path d="M9 12l2 2 4-4"/></svg>
          <div>
            <div style={{ fontFamily: 'Quicksand, sans-serif', fontWeight: 700, fontSize: 15, color: '#123644' }}>Rassurez vos futurs clients</div>
            <div style={{ fontSize: 12.5, color: '#4E6470', lineHeight: 1.5, marginTop: 3 }}>Votre pièce apparaîtra aux clients comme « pièce fournie ». Elle reste visible uniquement par vous et l&apos;équipe PING.</div>
          </div>
        </div>
      )}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, justifyContent: 'center', marginBottom: 6 }} aria-label="Formats acceptés">
        {['PDF', 'JPG', 'PNG', '10 Mo maximum'].map(c => (
          <span key={c} className="a-pill" style={{ padding: '5px 12px', borderRadius: 999, background: '#F3F6F5', border: 'none', color: '#123644', fontSize: 13, fontWeight: 700 }}>{c}</span>
        ))}
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', paddingTop: 10 }}>
        <div style={{
          width: 92, height: 92, borderRadius: 24, display: 'flex', alignItems: 'center', justifyContent: 'center',
          fontSize: 40, marginBottom: 22,
          background: uploaded[doc.id] ? 'rgba(18,179,156,.12)' : '#F3F6F5',
          border: uploaded[doc.id] ? '2px solid #12B39C' : 'none',
        }}>
          {uploaded[doc.id] ? <span style={{ color: '#12B39C', display: 'inline-flex' }}><Ic name="check" size={36} /></span> : ICONS[doc.kind]}
        </div>

        {uploaded[doc.id] ? (
          <div style={{ textAlign: 'center' }}>
            <div style={{ fontWeight: 700, fontSize: 14, color: '#123644' }}>{uploaded[doc.id]}</div>
            <div style={{ fontSize: 12, color: '#0B8374', fontWeight: 600, marginTop: 4 }}>Fourni — reçu par PING</div>
            <button onClick={() => inputRef.current?.click()} style={{ marginTop: 14, background: 'none', border: 'none', color: '#4E6470', fontSize: 15, fontWeight: 700, textDecoration: 'underline', minHeight: 48 }}>
              Remplacer le fichier
            </button>
          </div>
        ) : (
          <button onClick={() => inputRef.current?.click()} disabled={uploading}
            style={{ padding: '13px 26px', minHeight: 54, borderRadius: 999, border: 'none', background: '#123644', color: '#fff', fontFamily: 'Quicksand, sans-serif', fontWeight: 700, fontSize: 17 }}>
            {uploading ? 'Envoi…' : 'Télécharger le document'}
          </button>
        )}
        {error && <p style={{ color: '#B3402F', fontSize: 12.5, marginTop: 14, textAlign: 'center' }}>{error}</p>}
      </div>
    </OnboardingStep>
  )
}
