"use client"
import '../../../aere.css'
import { useEffect, useState } from 'react'
import { useParams, useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { DONE, durationMinutes } from '@/lib/agenda'

/**
 * Écran « Mission terminée » (29/11) : le pro ouvre une mission terminée depuis Missions et voit tout de suite
 * le récapitulatif, sa facture et l'avis, jamais un écran vide. Lecture seule : aucun prix ni aucune règle ici.
 * Le détail de la facture reste sur /mission/[id]/facture (autre chantier).
 */
const TRAD: Record<string, string> = { menage: 'Ménage', repassage: 'Repassage', nettoyage: 'Nettoyage', vitres: 'Vitres' }
const eur = (c?: number | null) => c != null ? `${(c / 100).toFixed(2).replace('.', ',')} €` : null
const dur = (min: number) => min >= 60 ? `${Math.floor(min / 60)} h${min % 60 ? ` ${String(min % 60).padStart(2, '0')}` : ''}` : `${min} min`
const when = (iso?: string | null) => iso ? new Date(iso).toLocaleString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' }) : null

function Star({ on }: { on: boolean }) {
  return <svg aria-hidden width="26" height="26" viewBox="0 0 24 24" fill={on ? '#F2A93B' : 'none'} stroke={on ? '#F2A93B' : '#C3D0CD'} strokeWidth={1.8} strokeLinejoin="round"><path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z" /></svg>
}

function Block({ icon, title, children }: { icon: React.ReactNode; title: string; children: React.ReactNode }) {
  return (
    <section style={{ background: '#fff', border: '1px solid #E7EDEB', borderRadius: 16, padding: 18, marginBottom: 14 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 12 }}>
        <span aria-hidden style={{ width: 44, height: 44, borderRadius: 14, background: 'rgba(18,179,156,.12)', color: '#0B8374', display: 'grid', placeItems: 'center', flexShrink: 0 }}>
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">{icon}</svg>
        </span>
        <h2 style={{ margin: 0, fontFamily: 'Quicksand, sans-serif', fontWeight: 700, fontSize: 18, color: '#123644' }}>{title}</h2>
      </div>
      {children}
    </section>
  )
}

const line: React.CSSProperties = { display: 'flex', justifyContent: 'space-between', gap: 12, padding: '10px 0', fontSize: 16, lineHeight: 1.5, color: '#123644', borderTop: '1px solid #EEF2F1' }
const btn: React.CSSProperties = { width: '100%', minHeight: 52, borderRadius: 14, border: 'none', background: '#0B8374', color: '#fff', fontFamily: 'Quicksand, sans-serif', fontWeight: 700, fontSize: 17, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 10, marginTop: 12 }
const btn2: React.CSSProperties = { ...btn, background: '#fff', color: '#0B8374', boxShadow: 'inset 0 0 0 1.5px #0B8374' }

export default function MissionTerminee() {
  const { id } = useParams<{ id: string }>()
  const router = useRouter()
  const [state, setState] = useState<'load' | 'missing' | 'ok'>('load')
  const [tx, setTx] = useState<any>(null)
  const [uid, setUid] = useState('')
  const [name, setName] = useState('')
  const [invoice, setInvoice] = useState<any>(null)
  const [myReview, setMyReview] = useState<{ stars: number; comment?: string | null } | null>(null)
  const [theirReview, setTheirReview] = useState<{ stars: number; comment?: string | null } | null>(null)

  useEffect(() => {
    let alive = true
    ;(async () => {
      const supabase = createClient()
      const { data: { session } } = await supabase.auth.getSession()
      const user = session?.user
      if (!user) { router.replace(`/auth/login?next=${encodeURIComponent(`/mission/${id}/terminee`)}`); return }
      const { data: t } = await supabase.from('transactions').select('*, requests(description, category)').eq('id', id).maybeSingle()
      if (!alive) return
      if (!t || (t.buyer_id !== user.id && t.seller_id !== user.id)) { setState('missing'); return }
      setUid(user.id); setTx(t); setState('ok')
      const seller = t.seller_id === user.id
      const [{ data: rows }, { data: inv }, mine, theirs] = await Promise.all([
        supabase.rpc('transaction_counterparts', { p_transaction_ids: [id] }),
        supabase.from('invoices').select('id, kind, number, issued_at, net_cents').eq('transaction_id', id).eq('kind', 'prestation').order('issued_at', { ascending: false }).limit(1),
        // Mon avis : le prestataire note le client (client_reviews), le client note le prestataire (reviews).
        supabase.from(seller ? 'client_reviews' : 'reviews').select('stars, comment').eq('transaction_id', id).eq('rater_id', user.id).maybeSingle(),
        // L'avis de l'autre partie, seulement s'il est lisible (RLS) : sinon on dit qu'il n'est pas là.
        supabase.from(seller ? 'reviews' : 'client_reviews').select('stars, comment').eq('transaction_id', id).neq('rater_id', user.id).maybeSingle(),
      ])
      if (!alive) return
      const n = (rows ?? []).find((r: any) => r.transaction_id === id)?.full_name
      if (n) setName(n)
      setInvoice(inv?.[0] ?? null)
      setMyReview(mine?.data ?? null)
      setTheirReview(theirs?.data ?? null)
    })().catch(() => { if (alive) setState(s => s === 'load' ? 'missing' : s) })
    return () => { alive = false }
  }, [id, router])

  const back = () => router.push('/missions?vue=terminees')
  const Header = (
    <div style={{ position: 'sticky', top: 0, zIndex: 20, minHeight: 56, background: '#123644', display: 'flex', alignItems: 'center', gap: 8, padding: '0 12px' }}>
      <button type="button" onClick={back} aria-label="Retour aux missions" style={{ width: 44, height: 44, border: 'none', borderRadius: 14, background: 'rgba(255,255,255,.12)', color: '#fff', display: 'grid', placeItems: 'center', cursor: 'pointer' }}>
        <svg aria-hidden width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round"><path d="M15 6l-6 6 6 6" /></svg>
      </button>
      <h1 style={{ margin: 0, fontFamily: 'Quicksand, sans-serif', fontWeight: 700, fontSize: 20, color: '#fff' }}>Mission terminée</h1>
    </div>
  )
  const page = (c: React.ReactNode) => <div className="aere" style={{ minHeight: '100vh', background: '#F3F6F5', fontFamily: 'Inter, sans-serif', paddingBottom: 100 }}>{Header}<div style={{ maxWidth: 480, margin: '0 auto', padding: '20px 16px' }}>{c}</div></div>

  if (state === 'load') return page(<p style={{ textAlign: 'center', color: '#4E6470', fontWeight: 600 }}>Chargement…</p>)
  if (state === 'missing' || !tx) return page(<p style={{ color: '#4E6470', fontSize: 16, lineHeight: 1.55 }}>Mission introuvable pour ce compte.</p>)

  const isSeller = tx.seller_id === uid
  const done = DONE.includes(tx.status) || !!tx.completed_at
  // Pas terminée : on envoie vers la fiche plutôt que d'afficher un faux récapitulatif.
  if (!done) return page(
    <>
      <p style={{ color: '#4E6470', fontSize: 16, lineHeight: 1.55, margin: '0 0 8px' }}>Cette mission n’est pas encore terminée.</p>
      <button type="button" style={btn} onClick={() => router.push(`/mission/${id}/commande`)}>Ouvrir la fiche de la mission</button>
    </>
  )

  const other = name || (isSeller ? 'Le client' : 'Le prestataire')
  const service = tx.requests?.category ? (TRAD[tx.requests.category] || tx.requests.category) : 'Mission'
  const real = tx.arrived_at && tx.completed_at ? Math.max(1, Math.round((new Date(tx.completed_at).getTime() - new Date(tx.arrived_at).getTime()) / 60000)) : null
  const price = eur(tx.subtotal_cents)

  return page(
    <>
      <div style={{ textAlign: 'center', padding: '8px 0 22px' }}>
        <span aria-hidden style={{ width: 64, height: 64, borderRadius: '50%', background: '#0B8374', color: '#fff', display: 'inline-grid', placeItems: 'center' }}>
          <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round"><path d="M20 6L9 17l-5-5" /></svg>
        </span>
        <div style={{ fontFamily: 'Quicksand, sans-serif', fontWeight: 700, fontSize: 22, color: '#123644', marginTop: 12 }}>{service} · {other}</div>
        <div style={{ fontSize: 15, color: '#4E6470', marginTop: 4 }}>Terminée {tx.completed_at ? `le ${new Date(tx.completed_at).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' })}` : ''}</div>
      </div>

      <Block title="Récapitulatif" icon={<><rect x="5" y="3" width="14" height="18" rx="2" /><path d="M9 8h6M9 12h6M9 16h3" /></>}>
        <div style={{ ...line, borderTop: 'none' }}><span style={{ color: '#4E6470', whiteSpace: 'nowrap' }}>Prestation</span><b>{service}</b></div>
        {tx.scheduled_at && <div style={line}><span style={{ color: '#4E6470', whiteSpace: 'nowrap' }}>Rendez-vous</span><b style={{ textAlign: 'right' }}>{when(tx.scheduled_at)}</b></div>}
        <div style={line}><span style={{ color: '#4E6470', whiteSpace: 'nowrap' }}>Durée</span><b>{real ? `${dur(real)} sur place` : `${dur(durationMinutes(tx))} prévues`}</b></div>
        {price && <div style={line}><span style={{ color: '#4E6470', whiteSpace: 'nowrap' }}>Prix de la prestation</span><b>{price}</b></div>}
      </Block>

      <Block title="Facture" icon={<><path d="M6 2h9l5 5v15H6z" /><path d="M14 2v6h6M9 13h6M9 17h6" /></>}>
        {invoice ? (
          <p style={{ margin: 0, fontSize: 16, lineHeight: 1.5, color: '#123644' }}>Facture <b>{invoice.number}</b>{invoice.net_cents != null ? ` · ${eur(invoice.net_cents)}` : ''}<br /><span style={{ color: '#4E6470', fontSize: 15 }}>Émise le {new Date(invoice.issued_at).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' })}</span></p>
        ) : (
          <p style={{ margin: 0, fontSize: 16, lineHeight: 1.5, color: '#4E6470' }}>La facture se prépare à la fin de la mission. Elle apparaît ici dès qu’elle est émise.</p>
        )}
        <button type="button" style={btn} onClick={() => router.push(`/mission/${id}/facture`)}>
          <svg aria-hidden width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"><path d="M6 2h9l5 5v15H6z" /><path d="M14 2v6h6" /></svg>
          Ouvrir la facture
        </button>
      </Block>

      <Block title="Avis" icon={<path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z" />}>
        {myReview ? (
          <>
            <div style={{ fontSize: 15, color: '#4E6470', marginBottom: 6 }}>Votre avis sur {other.toLowerCase() === 'le client' ? 'le client' : other}</div>
            <div role="img" aria-label={`${myReview.stars} étoiles sur 5`} style={{ display: 'flex', gap: 4 }}>{[1, 2, 3, 4, 5].map(i => <Star key={i} on={i <= myReview.stars} />)}</div>
            {myReview.comment && <p style={{ margin: '10px 0 0', fontSize: 16, lineHeight: 1.5, color: '#123644' }}>{myReview.comment}</p>}
          </>
        ) : (
          <>
            <p style={{ margin: 0, fontSize: 16, lineHeight: 1.5, color: '#123644' }}>Vous n’avez pas encore donné votre avis sur {isSeller ? 'le client' : 'le prestataire'}. Cela prend quelques secondes.</p>
            <button type="button" style={btn} onClick={() => router.push(`/mission/${id}/chat?avis`)}>{isSeller ? 'Noter le client' : 'Noter le prestataire'}</button>
          </>
        )}
        <div style={{ borderTop: '1px solid #EEF2F1', marginTop: 14, paddingTop: 12 }}>
          {theirReview ? (
            <>
              <div style={{ fontSize: 15, color: '#4E6470', marginBottom: 6 }}>Son avis sur vous</div>
              <div role="img" aria-label={`${theirReview.stars} étoiles sur 5`} style={{ display: 'flex', gap: 4 }}>{[1, 2, 3, 4, 5].map(i => <Star key={i} on={i <= theirReview.stars} />)}</div>
              {theirReview.comment && <p style={{ margin: '10px 0 0', fontSize: 16, lineHeight: 1.5, color: '#123644' }}>{theirReview.comment}</p>}
            </>
          ) : (
            <p style={{ margin: 0, fontSize: 15, lineHeight: 1.5, color: '#4E6470' }}>{isSeller ? 'Le client' : 'Le prestataire'} n’a pas encore donné d’avis.</p>
          )}
        </div>
      </Block>

      <button type="button" style={btn2} onClick={() => router.push(`/mission/${id}/chat`)}>
        <svg aria-hidden width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" /></svg>
        Chat
      </button>
    </>
  )
}
