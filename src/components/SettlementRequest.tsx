"use client"
import { useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import { EUR } from '@/lib/invoice-pdf'
import { amountToCents } from '@/lib/dispute'
import { SETTLEMENT_RESPONSE_H, SILENCE_NOTE } from '@/lib/incident'

/**
 * Litige, suite (migration 067, règle validée par Romain le 26/11/2026) : maquette v14 écrans 5 et 6.
 *  - prestataire : « Autres choix » > « Refuser et demander le règlement » (montant + motif), réponse du client sous 24 h ;
 *  - client : un bouton fort « Accepter de payer », « Refuser » ouvre un motif OBLIGATOIRE ; sans réponse = accepté ;
 *  - auteur du litige : « Autres choix » > « Annuler mon litige ».
 * Sans la migration 067, la ligne du litige n'a pas `request_status` : le composant ne rend rien, aucun appel.
 */
export type RequestDispute = {
  id?: string; status: string; opener_id?: string | null
  request_status?: 'en_attente' | 'acceptee' | 'acceptee_silence' | 'refusee' | null
  request_cents?: number | null; request_reason?: string | null; request_due_at?: string | null; request_decline_reason?: string | null
}

const C = { teal: '#12B39C', tealD: '#0B8374', navy: '#123644', slate: '#4E6470', line: '#E7EDEB', amber: '#F2A93B' }
export const requestAvailable = (d: unknown) => !!d && typeof d === 'object' && 'request_status' in (d as object)

function left(due?: string | null) {
  if (!due) return `${SETTLEMENT_RESPONSE_H} h`
  const ms = new Date(due).getTime() - Date.now()
  if (ms <= 0) return 'quelques minutes'
  const h = Math.floor(ms / 3600_000), m = Math.floor((ms % 3600_000) / 60_000)
  return h > 0 ? `${h} h ${String(m).padStart(2, '0')}` : `${m} min`
}

export default function SettlementRequest({ dispute, buyerId, sellerId, userId, ceilingCents, onChange }: {
  dispute: RequestDispute; buyerId: string; sellerId: string; userId: string
  ceilingCents?: number | null; onChange: () => void
}) {
  const [more, setMore] = useState(false)
  const [mode, setMode] = useState<'none' | 'request' | 'decline' | 'withdraw'>('none')
  const [amount, setAmount] = useState(ceilingCents != null ? (ceilingCents / 100).toString().replace('.', ',') : '')
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')

  if (!requestAvailable(dispute) || !dispute.id || dispute.status !== 'open') return null
  const isBuyer = userId === buyerId, isSeller = userId === sellerId
  if (!isBuyer && !isSeller) return null
  const st = dispute.request_status ?? null
  const cents = dispute.request_cents ?? 0
  const isOpener = dispute.opener_id === userId

  async function call(fn: string, args: Record<string, unknown>, apply = false) {
    setBusy(true); setErr('')
    const { error } = await createClient().rpc(fn, args)
    setBusy(false)
    if (error) { setErr(error.message || 'Action impossible. Réessayez.'); return }
    // Accord conclu avec un montant rendu : le serveur répartit l'argent (séquestre) et prévient les deux parties.
    if (apply) fetch('/api/disputes/apply', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ disputeId: dispute.id }), keepalive: true }).catch(() => { })
    setMode('none'); setMore(false); setReason(''); onChange()
  }

  const btn = (primary: boolean): React.CSSProperties => ({
    width: '100%', minHeight: 48, padding: '10px 14px', borderRadius: 999, cursor: busy ? 'default' : 'pointer', opacity: busy ? .6 : 1,
    border: primary ? 'none' : `1.5px solid ${C.line}`, background: primary ? C.teal : '#fff', color: primary ? '#fff' : C.navy,
    fontFamily: 'Quicksand, sans-serif', fontWeight: 700, fontSize: 14.5,
  })
  const link: React.CSSProperties = { border: 'none', background: 'none', padding: '0 4px', minHeight: 44, color: C.tealD, fontWeight: 700, fontSize: 13.5, cursor: 'pointer', fontFamily: 'inherit' }
  const field: React.CSSProperties = { width: '100%', boxSizing: 'border-box', padding: '10px 12px', borderRadius: 12, border: '1px solid #DCE5E3', fontSize: 15, fontFamily: 'inherit', minHeight: 44 }
  const card: React.CSSProperties = { marginTop: 10, padding: 14, borderRadius: 12, background: '#fff', border: `1.5px solid ${st === 'en_attente' && isBuyer ? C.amber : C.line}` }
  const note = <div style={{ fontSize: 12.5, color: C.slate, marginTop: 8, lineHeight: 1.5 }}>{SILENCE_NOTE}</div>

  // Écran 6 : demande reçue, côté client.
  if (st === 'en_attente' && isBuyer) {
    return (
      <div style={card}>
        <div style={{ fontFamily: 'Quicksand, sans-serif', fontWeight: 700, fontSize: 15, color: C.navy }}>Le prestataire demande {EUR(cents)}</div>
        {dispute.request_reason && <div style={{ fontSize: 13, color: C.slate, margin: '4px 0 12px', lineHeight: 1.5 }}>« {dispute.request_reason} »</div>}
        <button type="button" disabled={busy} onClick={() => call('answer_payment_request', { p_dispute: dispute.id, p_accept: true }, true)} style={btn(true)}>Accepter de payer</button>
        {mode !== 'decline' ? (
          <button type="button" onClick={() => { setMode('decline'); setErr('') }} style={{ ...link, marginTop: 6 }}>Refuser</button>
        ) : (
          <div style={{ marginTop: 10 }}>
            <label htmlFor={`refus-${dispute.id}`} style={{ display: 'block', fontSize: 12.5, color: C.slate, marginBottom: 6 }}>Pourquoi refusez-vous ? (obligatoire)</label>
            <textarea id={`refus-${dispute.id}`} value={reason} onChange={e => setReason(e.target.value)} rows={3} autoFocus style={{ ...field, resize: 'vertical' }} />
            <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
              <button type="button" disabled={busy || reason.trim().length < 3} onClick={() => call('answer_payment_request', { p_dispute: dispute.id, p_accept: false, p_reason: reason.trim() })}
                style={{ ...btn(false), opacity: busy || reason.trim().length < 3 ? .5 : 1 }}>Envoyer le refus</button>
              <button type="button" onClick={() => { setMode('none'); setReason('') }} style={{ ...link, color: C.slate, flexShrink: 0 }}>Retour</button>
            </div>
          </div>
        )}
        <div style={{ fontSize: 12.5, color: C.slate, marginTop: 8, lineHeight: 1.5 }}>Sans réponse sous {left(dispute.request_due_at)}, le paiement est accepté. {SILENCE_NOTE}</div>
        {err && <div role="alert" style={{ color: '#B3402F', fontSize: 12.5, marginTop: 8 }}>{err}</div>}
      </div>
    )
  }

  // Demande envoyée, côté prestataire.
  if (st === 'en_attente' && isSeller) {
    return (
      <div style={card}>
        <div style={{ fontFamily: 'Quicksand, sans-serif', fontWeight: 700, fontSize: 14.5, color: C.navy }}>Demande de règlement envoyée : {EUR(cents)}</div>
        <div style={{ fontSize: 12.5, color: C.slate, marginTop: 4, lineHeight: 1.5 }}>Le client répond sous {left(dispute.request_due_at)}. Sans réponse, le paiement est accepté. {SILENCE_NOTE}</div>
      </div>
    )
  }

  const refused = st === 'refusee' ? (
    <div style={{ marginTop: 10, fontSize: 12.5, color: C.slate, lineHeight: 1.5 }}>
      Demande de règlement de {EUR(cents)} refusée par le client{dispute.request_decline_reason ? <> : « {dispute.request_decline_reason} »</> : null}. Chacun peut proposer un montant, ou demander la médiation de PING.
    </div>
  ) : null

  if (!isSeller && !isOpener) return refused
  return (
    <div style={{ marginTop: 10 }}>
      {refused}
      {mode === 'none' && (
        <button type="button" onClick={() => setMore(v => !v)} aria-expanded={more} style={{ ...link, display: 'block', marginTop: 4 }}>Autres choix</button>
      )}
      {more && mode === 'none' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 4 }}>
          {isSeller && st !== 'refusee' && <button type="button" onClick={() => { setMode('request'); setErr('') }} style={btn(false)}>Refuser et demander le règlement</button>}
          {isOpener && <button type="button" onClick={() => { setMode('withdraw'); setErr('') }} style={btn(false)}>Annuler mon litige</button>}
        </div>
      )}
      {mode === 'request' && (
        <div style={{ padding: 14, borderRadius: 12, background: '#fff', border: `1.5px solid ${C.line}` }}>
          <div style={{ fontSize: 12.5, color: C.slate, marginBottom: 8, lineHeight: 1.5 }}>
            Si le problème vient du client, demandez le règlement avec une justification. Le client accepte ou refuse (motif obligatoire) sous {SETTLEMENT_RESPONSE_H} h. {SILENCE_NOTE}
          </div>
          <label htmlFor={`dem-m-${dispute.id}`} style={{ fontSize: 12.5, color: C.slate }}>Montant demandé{ceilingCents != null ? ` (au plus ${EUR(ceilingCents)})` : ''}</label>
          <input id={`dem-m-${dispute.id}`} value={amount} onChange={e => setAmount(e.target.value)} inputMode="decimal" autoComplete="off" style={{ ...field, margin: '4px 0 10px' }} />
          <label htmlFor={`dem-r-${dispute.id}`} style={{ fontSize: 12.5, color: C.slate }}>Justification (obligatoire)</label>
          <textarea id={`dem-r-${dispute.id}`} value={reason} onChange={e => setReason(e.target.value)} rows={3} style={{ ...field, resize: 'vertical', marginTop: 4 }} />
          <div style={{ display: 'flex', gap: 8, marginTop: 10 }}>
            <button type="button" disabled={busy || reason.trim().length < 5} style={{ ...btn(true), opacity: busy || reason.trim().length < 5 ? .5 : 1 }}
              onClick={() => {
                const c = amountToCents(amount)
                if (c == null || c <= 0) { setErr('Indiquez un montant en euros.'); return }
                if (ceilingCents != null && c > ceilingCents) { setErr(`Au plus ${EUR(ceilingCents)}, le prix de la prestation.`); return }
                call('request_payment', { p_dispute: dispute.id, p_amount_cents: c, p_reason: reason.trim() })
              }}>Envoyer la demande</button>
            <button type="button" onClick={() => { setMode('none'); setErr('') }} style={{ ...link, color: C.slate, flexShrink: 0 }}>Retour</button>
          </div>
        </div>
      )}
      {mode === 'withdraw' && (
        <div style={{ padding: 14, borderRadius: 12, background: '#fff', border: `1.5px solid ${C.line}` }}>
          <div style={{ fontSize: 13.5, color: C.navy, lineHeight: 1.5 }}>Annuler votre litige ? Il sera clos, aucun montant ne sera rendu et la prestation suit son cours normal.</div>
          <div style={{ display: 'flex', gap: 8, marginTop: 10 }}>
            <button type="button" disabled={busy} onClick={() => call('withdraw_dispute', { p_dispute: dispute.id }, true)} style={btn(true)}>Confirmer l’annulation</button>
            <button type="button" onClick={() => setMode('none')} style={{ ...link, color: C.slate, flexShrink: 0 }}>Retour</button>
          </div>
        </div>
      )}
      {err && <div role="alert" style={{ color: '#B3402F', fontSize: 12.5, marginTop: 8 }}>{err}</div>}
    </div>
  )
}
