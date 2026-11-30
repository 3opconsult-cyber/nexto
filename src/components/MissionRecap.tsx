"use client"
import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { EUR } from '@/lib/invoice-pdf'
import { overtimeOf } from '@/lib/billing'
import { proofLabel } from '@/lib/presence'
import { TRADES } from '@/lib/trades'
import { CLIENT_TAGS } from '@/lib/clientTags'
import { TRANSFER_STATUS, TRANSFER_LABEL, transferDue, transferState, transfersFor, type Transfer } from '@/lib/transfers'
import AmicableSettlement, { type SettlementDispute } from '@/components/AmicableSettlement'

/**
 * Récapitulatif complet d'une mission, en tête du chat, côté client comme côté prestataire :
 * le contrat (tarif accepté, rendez-vous, durée scannée, montant final, ce que chacun paie ou perçoit),
 * l'avis du client sur le prestataire, l'avis du prestataire sur le client, le litige, les documents.
 * Chaque partie ne voit que SA part des frais (frais de service côté client, commission côté pro).
 * L'adresse n'est passée par le parent que si elle est autorisée (confirmée et réglée pour le pro).
 */
const C = { teal: '#12B39C', tealD: '#0B8374', navy: '#123644', slate: '#4E6470', line: '#E7EDEB', gold: '#F2A93B' }
const DISPUTE_STATUS: Record<string, string> = { open: 'En cours', resolved: 'Résolu', rejected: 'Rejeté' }

type Review = { stars: number; quality_stars: number | null; service_stars: number | null; recommend: boolean | null; tip_cents: number | null; comment: string | null; created_at: string }
type ClientReview = { stars: number; accuracy_stars: number | null; welcome_stars: number | null; recommend: boolean | null; tags: string[]; comment: string | null; is_public: boolean; rater_id: string }
type Dispute = SettlementDispute & { reason: string; created_at: string; resolution: string | null }

const fmtDate = (iso: string) => new Date(iso).toLocaleString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
const fmtTime = (iso: string) => new Date(iso).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })
const fmtDur = (min: number) => `${Math.floor(min / 60) ? Math.floor(min / 60) + ' h ' : ''}${String(min % 60).padStart(2, '0')} min`

export function contractLabel(tx: any): string {
  if (tx.hourly_rate_cents != null && tx.included_hours != null) {
    return `Forfait + heures sup. · ${EUR(tx.base_forfait_cents ?? tx.subtotal_cents)} pour ${tx.included_hours} h, puis ${EUR(tx.hourly_rate_cents)}/h`
  }
  if (tx.hourly_rate_cents != null) return `À l'heure · ${EUR(tx.hourly_rate_cents)}/h`
  return `Forfait · ${EUR(tx.subtotal_cents)}`
}

function Stars({ n, size = 15 }: { n: number; size?: number }) {
  return (
    <span aria-label={`${n} sur 5`} style={{ display: 'inline-flex', gap: 1 }}>
      {[1, 2, 3, 4, 5].map(i => (
        <svg key={i} width={size} height={size} viewBox="0 0 24 24" fill={i <= n ? C.gold : '#DCE5E3'}><path d="M12 2l3 6.9 7.5.7-5.7 5 1.7 7.4L12 18l-6.5 4 1.7-7.4-5.7-5 7.5-.7z" /></svg>
      ))}
    </span>
  )
}

function Row({ label, value, strong }: { label: string; value: React.ReactNode; strong?: boolean }) {
  return (
    <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, padding: '5px 0', fontSize: 12.5 }}>
      <span style={{ color: C.slate }}>{label}</span>
      <span style={{ color: C.navy, fontWeight: strong ? 800 : 600, textAlign: 'right' }}>{value}</span>
    </div>
  )
}

/** Une ligne par information ; le détail se déplie au toucher (maquette v14, écran 7). */
function Fold({ label, value, strong, children }: { label: string; value: React.ReactNode; strong?: boolean; children?: React.ReactNode }) {
  const [o, setO] = useState(false)
  if (!children) return <div style={{ minHeight: 40, display: 'flex', alignItems: 'center', borderTop: `1px solid ${C.line}` }}><div style={{ flex: 1 }}><Row label={label} value={value} strong={strong} /></div></div>
  return (
    <div style={{ borderTop: `1px solid ${C.line}` }}>
      <button type="button" onClick={() => setO(v => !v)} aria-expanded={o}
        style={{ width: '100%', display: 'flex', alignItems: 'center', gap: 8, minHeight: 44, border: 'none', background: 'none', padding: 0, cursor: 'pointer', textAlign: 'left', fontSize: 12.5 }}>
        <span style={{ color: C.slate }}>{label}</span>
        <span style={{ flex: 1, color: C.navy, fontWeight: strong ? 800 : 600, textAlign: 'right' }}>{value}</span>
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke={C.slate} strokeWidth="2.4" aria-hidden="true" style={{ flexShrink: 0, transform: o ? 'rotate(180deg)' : 'none', transition: 'transform .15s' }}><path d="M6 9l6 6 6-6" /></svg>
      </button>
      {o && <div style={{ padding: '0 0 6px 10px', borderLeft: `2px solid ${C.line}`, marginBottom: 6 }}>{children}</div>}
    </div>
  )
}

export default function MissionRecap({ tx, userId, counterpart, address, refreshKey }: {
  tx: any; userId: string; counterpart: string
  /** Change quand un avis vient d'être déposé dans le chat : relit avis et litige. */
  refreshKey?: string
  /** Adresse du rendez-vous, déjà filtrée par le parent (null si le prestataire n'y a pas encore droit). */
  address: string | null
}) {
  const router = useRouter()
  const isBuyer = userId === tx.buyer_id
  const done = ['completed', 'released'].includes(tx.status)
  const [review, setReview] = useState<Review | null>(null)
  const [clientReview, setClientReview] = useState<ClientReview | null>(null)
  const [dispute, setDispute] = useState<Dispute | null>(null)
  const [invoiceCount, setInvoiceCount] = useState(0)
  const [transfers, setTransfers] = useState<Transfer[]>([])
  const [open, setOpen] = useState<boolean | null>(null)
  const [settled, setSettled] = useState(0)

  useEffect(() => {
    const supabase = createClient()
    let alive = true
    ;(async () => {
      const [rv, cr, dp, inv] = await Promise.all([
        supabase.from('reviews').select('stars, quality_stars, service_stars, recommend, tip_cents, comment, created_at').eq('transaction_id', tx.id).maybeSingle(),
        supabase.from('client_reviews').select('stars, accuracy_stars, welcome_stars, recommend, tags, comment, is_public, rater_id').eq('transaction_id', tx.id).maybeSingle(),
        supabase.from('disputes').select('*').eq('transaction_id', tx.id).order('created_at', { ascending: false }).limit(1),
        supabase.from('invoices').select('id', { count: 'exact', head: true }).eq('transaction_id', tx.id),
      ])
      if (!alive) return
      if (!rv.error) setReview(rv.data as Review | null)
      if (!cr.error) setClientReview(cr.data as ClientReview | null)
      if (!dp.error) setDispute((dp.data?.[0] as Dispute) ?? null)
      if (!inv.error) setInvoiceCount(inv.count ?? 0)
      // Virements SEPA (migration 025) : seulement ceux que ce compte doit faire ou recevoir (RLS).
      const tr = await transfersFor(supabase, tx.id)
      // Chacun ne voit que SES lignes (Romain 27/11) : le pro ne voit pas les frais de service du client, le client ne voit
      // pas la commission du pro (la RLS peut en renvoyer davantage).
      if (alive) setTransfers(tr.filter(t => t.payer_id === userId || t.payee_id === userId))
    })()
    return () => { alive = false }
  }, [tx.id, tx.status, tx.completed_at, refreshKey, settled])

  // Ouvert d'office quand il y a un bilan à lire (mission terminée ou litige) ; replié sinon.
  const expanded = open ?? (done || !!dispute)
  const overtime = done ? overtimeOf(tx) : null

  if (!tx.price_confirmed && !done) return null

  const trade = tx.requests?.category ? (TRADES[tx.requests.category] || tx.requests.category) : null
  const summary = [contractLabel(tx), tx.scheduled_at ? `RDV ${fmtDate(tx.scheduled_at)}` : null].filter(Boolean).join(' · ')
  const statusLabel = tx.status === 'cancelled' ? 'Annulée' : dispute?.status === 'open' ? 'Litige en cours' : done ? 'Terminée' : tx.arrived_at ? 'En cours' : 'Confirmée'
  const statusColor = tx.status === 'cancelled' ? '#B3402F' : dispute?.status === 'open' ? '#B54708' : done ? C.tealD : C.navy

  return (
    <div style={{ margin: '10px 16px 0', background: '#fff', border: `1px solid ${C.line}`, borderRadius: 14, padding: '10px 14px' }}>
      <button type="button" onClick={() => setOpen(!expanded)} aria-expanded={expanded}
        style={{ width: '100%', display: 'flex', alignItems: 'center', gap: 10, border: 'none', background: 'none', padding: 0, minHeight: 44, cursor: 'pointer', textAlign: 'left' }}>
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke={C.tealD} strokeWidth="2" style={{ flexShrink: 0 }}><path d="M6 2h9l3 3v17H6z" /><path d="M9 9h6M9 13h6M9 17h4" /></svg>
        <span style={{ flex: 1, minWidth: 0 }}>
          <span style={{ display: 'block', fontFamily: 'Quicksand, sans-serif', fontWeight: 700, fontSize: 14, color: C.navy }}>
            Récapitulatif de la mission <span style={{ fontFamily: 'Inter, sans-serif', fontSize: 11, fontWeight: 700, color: statusColor, marginLeft: 4 }}>{statusLabel}</span>
          </span>
          {!expanded && <span style={{ display: 'block', fontSize: 12, color: C.slate, marginTop: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>Contrat : {summary}</span>}
        </span>
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke={C.slate} strokeWidth="2.2" style={{ flexShrink: 0, transform: expanded ? 'rotate(180deg)' : 'none', transition: 'transform .15s' }}><path d="M6 9l6 6 6-6" /></svg>
      </button>

      {expanded && (
        <>
          {overtime && (
            <div role="note" data-overtime style={{ marginTop: 8, padding: '10px 12px', borderRadius: 12, background: 'rgba(242,169,59,.14)', display: 'flex', gap: 10, alignItems: 'center' }}>
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#8A5A00" strokeWidth="2" strokeLinecap="round" aria-hidden="true" style={{ flexShrink: 0 }}><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></svg>
              <span style={{ flex: 1, minWidth: 0, fontSize: 12.5, lineHeight: 1.45, color: C.navy }}>
                <b>Heures supplémentaires : {EUR(overtime.cents)}</b> ({String(overtime.hours).replace('.', ',')} h au-delà du forfait).{' '}
                {isBuyer ? 'Ce montant est inclus dans le total de la facture, à régler par virement.' : 'Ce montant est inclus dans votre facture.'}
              </span>
              <a href={`/mission/${tx.id}/facture`} style={{ display: 'inline-flex', alignItems: 'center', minHeight: 44, fontSize: 13, fontWeight: 700, color: C.tealD, whiteSpace: 'nowrap' }}>{isBuyer ? 'Régler' : 'Facture'}</a>
            </div>
          )}
          <div style={{ marginTop: 8 }}>
            <Fold label={isBuyer ? 'Prestataire' : 'Client'} value={counterpart} />
            <Fold label={trade || 'Prestation'} value={contractLabel(tx)} />
            {tx.scheduled_at && <Fold label="Rendez-vous" value={fmtDate(tx.scheduled_at)} />}
            <Fold label="Adresse" value={address || (isBuyer ? 'À compléter' : 'Communiquée une fois la mission validée et réglée')} />

            {(tx.arrived_at || tx.completed_at) && (
              <Fold label="Intervention" value={tx.duration_minutes != null ? fmtDur(tx.duration_minutes) : tx.completed_at ? 'Terminée' : 'En cours'}>
                {tx.arrived_at && <Row label="Arrivée" value={`${fmtDate(tx.arrived_at)}${proofLabel(tx.arrival_proof || tx.arrival_method, 'arrivee') ? ` · ${proofLabel(tx.arrival_proof || tx.arrival_method, 'arrivee')}` : ''}`} />}
                {tx.completed_at && <Row label="Fin" value={`${fmtTime(tx.completed_at)}${proofLabel(tx.completion_proof, 'fin') ? ` · ${proofLabel(tx.completion_proof, 'fin')}` : ''}`} />}
              </Fold>
            )}

            {/* Chacun ne voit que SA part : frais de service côté client, commission côté prestataire. */}
            {isBuyer ? (
              <Fold label={done ? 'Total' : 'Total prévu'} value={EUR(tx.total_charged_cents)} strong>
                <Row label="Prestation" value={EUR(tx.subtotal_cents)} />
                {tx.base_forfait_cents != null && tx.included_hours != null && Number(tx.subtotal_cents) > Number(tx.base_forfait_cents) && (
                  <Row label={`Dont dépassement d’horaire (au-delà de ${String(tx.included_hours).replace('.', ',')} h)`} value={EUR(Number(tx.subtotal_cents) - Number(tx.base_forfait_cents))} />
                )}
                <Row label="Frais de service PING" value={EUR(tx.buyer_fee_cents)} />
                {review?.tip_cents ? <Row label="Pourboire laissé" value={EUR(review.tip_cents)} /> : null}
              </Fold>
            ) : (
              <Fold label={done ? 'Vous percevez' : 'Vous percevrez'} value={EUR(tx.payout_cents)} strong>
                <Row label="Prestation" value={EUR(tx.subtotal_cents)} />
                {tx.base_forfait_cents != null && tx.included_hours != null && Number(tx.subtotal_cents) > Number(tx.base_forfait_cents) && (
                  <Row label={`Dont dépassement d’horaire (au-delà de ${String(tx.included_hours).replace('.', ',')} h)`} value={EUR(Number(tx.subtotal_cents) - Number(tx.base_forfait_cents))} />
                )}
                <Row label="Commission PING" value={`− ${EUR(tx.seller_fee_cents)}`} />
                {review?.tip_cents ? <Row label="Pourboire indiqué par le client" value={EUR(review.tip_cents)} /> : null}
              </Fold>
            )}

            {transfers.length > 0 && (
              <Fold label="Règlement" value={transfers.every(t => t.status === 'recu') ? 'Reçu' : `${transfers.length} virement${transfers.length > 1 ? 's' : ''}`}>
                {transfers.map(t => (
                  <Row key={t.id} label={`${TRANSFER_LABEL(t, t.payer_id === userId)} · ${EUR(transferDue(t))}`}
                    value={<span style={{ color: TRANSFER_STATUS[transferState(t)].fg }}>{TRANSFER_STATUS[transferState(t)].t}</span>} />
                ))}
                {transfers.some(t => t.status !== 'recu') && (
                  <a href={`/mission/${tx.id}/facture`} style={{ display: 'inline-flex', alignItems: 'center', minHeight: 44, fontSize: 13, fontWeight: 700, color: C.tealD }}>
                    {transfers.some(t => t.payer_id === userId && t.status !== 'recu') ? 'Coordonnées bancaires et références' : 'Suivre le paiement'}
                  </a>
                )}
              </Fold>
            )}

            {done && (
              <Fold label={isBuyer ? 'Votre avis' : 'Avis du client'} value={review ? <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}><Stars n={review.stars} size={13} />{review.stars}/5</span> : (isBuyer ? 'Pas encore noté' : 'Pas encore d’avis')}>
                {review && (
                  <>
                    {review.quality_stars != null && <Row label="Qualité du travail" value={<Stars n={review.quality_stars} size={13} />} />}
                    {review.service_stars != null && <Row label="Contact et ponctualité" value={<Stars n={review.service_stars} size={13} />} />}
                    {review.recommend != null && <Row label="Recommande" value={review.recommend ? 'Oui' : 'Non'} />}
                    {review.comment && <p style={{ fontSize: 12.5, color: '#3d5560', lineHeight: 1.5, margin: '4px 0 0', fontStyle: 'italic' }}>« {review.comment} »</p>}
                  </>
                )}
              </Fold>
            )}

            {done && (!isBuyer || clientReview) && (
              <Fold label={isBuyer ? 'Avis du prestataire' : 'Votre avis sur le client'} value={clientReview ? <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}><Stars n={clientReview.stars} size={13} />{clientReview.stars}/5</span> : 'Pas encore noté'}>
                {clientReview && (
                  <>
                    {!isBuyer && <Row label="Commentaire" value={clientReview.is_public ? 'Publié' : 'Non publié'} />}
                    {clientReview.accuracy_stars != null && <Row label="Demande conforme à la réalité" value={<Stars n={clientReview.accuracy_stars} size={13} />} />}
                    {clientReview.welcome_stars != null && <Row label="Accueil, accès, ponctualité" value={<Stars n={clientReview.welcome_stars} size={13} />} />}
                    {clientReview.recommend != null && <Row label="Retravaillerait pour ce client" value={clientReview.recommend ? 'Oui' : 'Non'} />}
                    {clientReview.tags?.length > 0 && (
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5, marginTop: 4 }}>
                        {clientReview.tags.map(t => (
                          <span key={t} style={{ padding: '3px 9px', borderRadius: 999, background: 'rgba(18,179,156,.1)', color: C.tealD, fontSize: 11, fontWeight: 700 }}>
                            {CLIENT_TAGS.find(x => x.key === t)?.label || t}
                          </span>
                        ))}
                      </div>
                    )}
                    {clientReview.comment && <p style={{ fontSize: 12.5, color: '#3d5560', lineHeight: 1.5, margin: '6px 0 0', fontStyle: 'italic' }}>« {clientReview.comment} »</p>}
                  </>
                )}
              </Fold>
            )}

            {dispute && (
              <Fold label="Litige" value={DISPUTE_STATUS[dispute.status] || dispute.status}>
                <Row label="Ouvert le" value={new Date(dispute.created_at).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })} />
                <p style={{ fontSize: 12.5, color: '#3d5560', lineHeight: 1.5, margin: '4px 0 0' }}>{dispute.reason}</p>
                {dispute.resolution && <p style={{ fontSize: 12.5, color: C.navy, fontWeight: 600, lineHeight: 1.5, margin: '6px 0 0' }}>Décision : {dispute.resolution}</p>}
                <AmicableSettlement dispute={dispute} buyerId={tx.buyer_id} sellerId={tx.seller_id} userId={userId}
                  ceilingCents={tx.subtotal_cents} onChange={() => setSettled(n => n + 1)} />
                {dispute.id && <a href={`/litiges/${dispute.id}`} style={{ display: 'inline-flex', alignItems: 'center', minHeight: 44, marginTop: 4, fontSize: 13, fontWeight: 700, color: C.tealD }}>Ouvrir le dossier du litige</a>}
              </Fold>
            )}
          </div>

          <div style={{ display: 'flex', gap: 8, marginTop: 12, flexWrap: 'wrap' }}>
            {(done || invoiceCount > 0) && (
              <button type="button" onClick={() => router.push(`/mission/${tx.id}/facture`)}
                style={{ flex: 1, minWidth: 130, minHeight: 44, padding: '9px 12px', borderRadius: 999, border: 'none', background: C.teal, color: '#fff', fontFamily: 'Quicksand, sans-serif', fontWeight: 700, fontSize: 13, cursor: 'pointer' }}>
                Voir les factures
              </button>
            )}
            {/* Mission du jour : QR et code du client, scanner du prestataire (qui n'a jamais les codes). */}
            {tx.price_confirmed && tx.status !== 'cancelled' && !tx.completed_at && (
              <button type="button" onClick={() => router.push(`/mission/${tx.id}/jour`)}
                style={{ flex: 1, minWidth: 130, minHeight: 44, padding: '9px 12px', borderRadius: 999, border: `1.5px solid ${C.teal}`, background: '#fff', color: C.tealD, fontFamily: 'Quicksand, sans-serif', fontWeight: 700, fontSize: 13, cursor: 'pointer' }}>
                {isBuyer ? 'Codes QR' : 'Mission du jour'}
              </button>
            )}
          </div>
        </>
      )}
    </div>
  )
}
