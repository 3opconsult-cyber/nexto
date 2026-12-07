"use client"
import { useEffect, useState } from 'react'
import { useParams, useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import '../../../aere.css'

/**
 * Fiche du client, vue par le prestataire depuis un rendez-vous (Romain, 7/12) : prénom, note moyenne laissée par les
 * prestataires (avis publiés seulement), missions terminées ensemble, « Ouvrir le chat ».
 * Jamais d'adresse (règle 4 : visible seulement mission confirmée ET payée, sur l'écran de la mission), jamais de
 * téléphone ni d'e-mail. Lecture seule. Côté client, la fiche du prestataire existe déjà : /pro/[id].
 */
export default function FicheClient() {
  const { id } = useParams<{ id: string }>()
  const router = useRouter()
  const [state, setState] = useState<'load' | 'missing'>('load')
  const [first, setFirst] = useState('')
  const [rating, setRating] = useState<{ avg: number; n: number } | null>(null)
  const [together, setTogether] = useState<number | null>(null)

  useEffect(() => {
    let alive = true
    ;(async () => {
      const supabase = createClient()
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) { router.replace(`/auth/login?next=${encodeURIComponent(`/mission/${id}/fiche-client`)}`); return }
      const { data: t, error } = await supabase.from('transactions').select('id, buyer_id, seller_id').eq('id', id).maybeSingle()
      if (!alive || error) return
      if (!t || t.buyer_id === t.seller_id) { setState('missing'); return }
      // Le client voit la fiche du prestataire ; cette fiche-ci est réservée au prestataire de la mission.
      if (user.id === t.buyer_id) { router.replace(`/pro/${t.seller_id}`); return }
      if (user.id !== t.seller_id) { setState('missing'); return }
      const [names, rev, tx] = await Promise.all([
        supabase.rpc('transaction_counterparts', { p_transaction_ids: [id] }),
        supabase.from('client_reviews').select('stars').eq('client_id', t.buyer_id).eq('is_public', true),
        supabase.from('transactions').select('id', { count: 'exact', head: true }).eq('seller_id', user.id).eq('buyer_id', t.buyer_id).in('status', ['completed', 'released']),
      ])
      if (!alive) return
      const full = ((names.data ?? [])[0] as any)?.full_name as string | undefined
      setFirst(full ? full.trim().split(/\s+/)[0] : '')
      const rows = (rev.error ? [] : rev.data ?? []) as { stars: number }[]
      if (rows.length) setRating({ avg: rows.reduce((a, r) => a + r.stars, 0) / rows.length, n: rows.length })
      setTogether(tx.error ? null : (tx.count ?? 0))
    })()
    return () => { alive = false }
  }, [id, router])

  const row = (label: string, value: React.ReactNode) => (
    <div style={{ padding: '16px 0', minHeight: 64 }}>
      <div style={{ fontSize: 15, lineHeight: 1.5, color: '#4E6470' }}>{label}</div>
      <div style={{ fontSize: 17, lineHeight: 1.5, fontWeight: 700, color: '#123644', marginTop: 2 }}>{value}</div>
    </div>
  )

  return (
    <div className="aere" style={{ minHeight: '100vh', background: '#fff', fontFamily: 'Inter, sans-serif', paddingBottom: 100 }}>
      <div style={{ position: 'sticky', top: 0, zIndex: 20, height: 60, background: '#fff', display: 'flex', alignItems: 'center', gap: 8, padding: '0 12px' }}>
        <button onClick={() => router.back()} aria-label="Retour" style={{ width: 48, height: 48, borderRadius: 12, display: 'grid', placeItems: 'center', border: 'none', background: 'none', cursor: 'pointer' }}>
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#123644" strokeWidth="2"><path d="M15 6l-6 6 6 6" /></svg>
        </button>
        <b style={{ fontFamily: 'Quicksand, sans-serif', fontWeight: 700, fontSize: 20, color: '#123644' }}>Fiche du client</b>
      </div>
      <div className="a-page" style={{ maxWidth: 480, margin: '0 auto', padding: '24px 20px 48px' }}>
        {state === 'missing' ? (
          <p style={{ fontSize: 16, lineHeight: 1.55, color: '#4E6470' }}>Fiche introuvable pour ce compte.</p>
        ) : (
          <div className="a-block">
            <h1 className="a-title" data-fiche-client-name>{first || 'Client'}</h1>
            <div className="a-details">
              {row('Note moyenne laissée par les prestataires', rating ? `${rating.avg.toFixed(1).replace('.', ',')} sur 5 (${rating.n} avis publié${rating.n > 1 ? 's' : ''})` : 'Pas encore d’avis publié')}
              {row('Missions terminées avec vous', together == null ? '…' : String(together))}
            </div>
            <p className="a-info">L’adresse s’affiche sur l’écran de la mission, une fois la mission confirmée et payée. Téléphone et e-mail restent masqués : tout passe par le chat.</p>
            <button type="button" className="a-btn" onClick={() => router.push(`/mission/${id}/chat`)}>Ouvrir le chat</button>
          </div>
        )}
      </div>
    </div>
  )
}
