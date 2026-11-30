"use client"
import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { DOC_TYPES } from '@/lib/documents'
import { useCatalog, docsForServices } from '@/lib/catalog'
import { fetchProviderActivities } from '@/lib/services'
import { Ic } from '@/components/PingIcons'

const STATUS_LABEL: Record<string, string> = {
  pending: 'Reçu — en cours de traitement',
  valid: 'Fourni',
  rejected: 'Refusé — à redéposer',
  expired: 'À renouveler',
}

export default function ProAttente() {
  const router = useRouter()
  const [loading, setLoading] = useState(true)
  const [isActive, setIsActive] = useState(false)
  const [placed, setPlaced] = useState(true)
  const [particulier, setParticulier] = useState(false)
  const [docs, setDocs] = useState<Record<string, string>>({})
  const catalog = useCatalog()
  const [myTrades, setMyTrades] = useState<string[]>([])

  useEffect(() => {
    const supabase = createClient()
    async function load() {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) { router.push('/auth/login'); return }

      const { data: pp } = await supabase.from('provider_profiles').select('is_active, lat, lng, legal_status, trade').eq('id', user.id).single()
      if (!pp) { router.push('/pro/onboarding'); return }
      setIsActive(pp.is_active)
      setParticulier(pp.legal_status === 'particulier')
      setPlaced(pp.lat != null && pp.lng != null)
      fetchProviderActivities([{ id: user.id, trade: pp.trade || '' }]).then(a => setMyTrades(a[user.id] ?? []), () => {})

      const { data: documents } = await supabase.from('documents').select('kind, status').eq('owner_id', user.id)
      const map: Record<string, string> = {}
      ;(documents ?? []).forEach((d: any) => { map[d.kind] = d.status })
      setDocs(map)
      setLoading(false)
    }
    load()
  }, [router])

  if (loading) {
    return (
      <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#123644' }}>
        <div style={{ color: '#fff', fontFamily: 'Quicksand, sans-serif', fontSize: 16 }}>Chargement…</div>
      </div>
    )
  }

  return (
    <div style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: '24px', textAlign: 'center', background: '#123644', fontFamily: 'Inter, sans-serif' }}>
      <h1 style={{ fontFamily: 'Quicksand, sans-serif', fontWeight: 700, fontSize: 24, color: '#fff', marginBottom: 10 }}>
        {isActive && placed ? 'Votre profil est en ligne' : 'Dossier enregistré'}
      </h1>
      <p style={{ fontSize: 13.5, fontWeight: 500, color: 'rgba(255,255,255,.8)', maxWidth: 320, lineHeight: 1.6, marginBottom: 28 }}>
        {!placed
          ? "Votre adresse n'a pas pu être placée sur la carte : les clients ne vous voient pas encore. Précisez-la pour apparaître près d'eux."
          : isActive
            ? "Vous êtes dès à présent visible sur la carte et joignable par les clients à proximité."
            : "Votre annonce est en pause : remettez-la en ligne depuis Mon annonce pour apparaître sur la carte."}
      </p>
      {!placed && (
        <button onClick={() => router.push(`/pro/onboarding?etape=adresse&retour=${encodeURIComponent('/pro/attente')}`)}
          style={{ marginTop: -14, marginBottom: 24, background: 'none', border: 'none', color: '#12B39C', fontWeight: 700, fontSize: 13.5, textDecoration: 'underline', cursor: 'pointer' }}>
          Corriger mon adresse
        </button>
      )}

      <div style={{ width: '100%', maxWidth: 340, display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div style={{ padding: 16, borderRadius: 16, textAlign: 'left', background: 'rgba(255,255,255,.08)' }}>
          <div style={{ fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '.03em', color: 'rgba(255,255,255,.72)', marginBottom: 10 }}>Documents</div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {/* Mêmes pièces que le tunnel (/pro/onboarding/documents) : pièces de base, puis celles que le catalogue demande pour ses services. */}
            {[
              ...DOC_TYPES.filter(d => !(particulier && d.key === 'kbis')).map(d => ({ key: d.key, label: d.label })),
              ...docsForServices(catalog, myTrades).map(a => ({ key: a.kind, label: a.label })),
            ].filter((d, i, all) => all.findIndex(x => x.key === d.key && x.label === d.label) === i).map(doc => {
              const status = docs[doc.key]
              return (
                <div key={doc.key} style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <div style={{
                    width: 22, height: 22, borderRadius: '50%', flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 11,
                    background: status === 'valid' ? '#12B39C' : status ? 'rgba(255,255,255,.2)' : 'rgba(255,255,255,.08)',
                    color: '#fff',
                  }}>
                    {status === 'valid' ? <Ic name="check" size={13} /> : null}
                  </div>
                  <span style={{ fontSize: 13, fontWeight: 600, color: status ? '#fff' : 'rgba(255,255,255,.4)' }}>{doc.label}</span>
                  <span style={{ marginLeft: 'auto', fontSize: 11, fontWeight: 600, color: 'rgba(255,255,255,.72)' }}>
                    {status ? (STATUS_LABEL[status] || 'Reçu') : 'Non fourni'}
                  </span>
                </div>
              )
            })}
          </div>
        </div>

        <button onClick={() => router.push('/pro/onboarding/documents')}
          style={{ width: '100%', padding: 14, borderRadius: 999, border: '1.5px solid rgba(255,255,255,.2)', background: 'rgba(255,255,255,.06)', color: '#fff', fontFamily: 'Quicksand, sans-serif', fontWeight: 700, fontSize: 14 }}>
          Compléter mes documents
        </button>
        <button onClick={() => router.push('/pro/annonce')}
          style={{ width: '100%', padding: 14, borderRadius: 999, border: 'none', background: '#0B8374', color: '#fff', fontFamily: 'Quicksand, sans-serif', fontWeight: 700, fontSize: 14 }}>
          Voir et lancer mon annonce
        </button>
        <button onClick={() => router.push('/pro/dashboard')}
          style={{ width: '100%', padding: 12, borderRadius: 999, border: 'none', background: 'none', color: 'rgba(255,255,255,.85)', fontFamily: 'Quicksand, sans-serif', fontWeight: 700, fontSize: 13.5, textDecoration: 'underline', cursor: 'pointer' }}>
          Accéder à Mon entreprise
        </button>
      </div>
    </div>
  )
}
