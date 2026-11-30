// Serveur uniquement. « Silence = payé » (migration 067) : demandes de règlement échues acceptées d'office, offres du
// prestataire restées sans réponse du client sous 24 h = prestation payée. Appelé par /api/disputes/silence et par le
// cron /api/bookings/expire. Sans la migration 067, la fonction est introuvable : rien ne se passe.
// Dès la clôture : répartition de l'argent (séquestre : X € rendus au client puis versement du reste au prestataire,
// tout de suite, sans attendre le cron de versement) et e-mail « litige clos » aux deux parties, une seule fois.
// Séquestre ÉTEINT tant que le prestataire de paiement n'est pas configuré : alors seul l'avoir/virement de la base s'applique.
import type { SupabaseClient } from '@supabase/supabase-js'
import { applyDisputeMoney, paymentsProvider } from '@/lib/payments'
import { sendMissionEmail } from '@/lib/notifyServer'

export async function sweepSilentDisputes(db: SupabaseClient) {
  const { data, error } = await db.rpc('settle_silent_disputes')
  if (error) return { actif: false, raison: error.message }
  const ids: string[] = Array.isArray(data?.dispute_ids) ? [...data.dispute_ids] : []
  // La passe horaire de la base (pg_cron) peut clore un litige avant ce cron : on reprend aussi ceux clos par silence
  // ces 3 derniers jours ; l'e-mail et la répartition de l'argent sont dédoublonnés (notification_log, money_applied_at).
  const { data: recent } = await db.from('disputes').select('id').not('silence_applied_at', 'is', null)
    .gte('silence_applied_at', new Date(Date.now() - 3 * 86400_000).toISOString()).neq('status', 'open').limit(100)
  for (const r of recent ?? []) if (!ids.includes(r.id)) ids.push(r.id)
  const litiges: unknown[] = []
  for (const id of ids) {
    const out: Record<string, unknown> = { id }
    try {
      if (paymentsProvider()) out.argent = await applyDisputeMoney(id)
      const { data: d } = await db.from('disputes').select('transaction_id, closed_at').eq('id', id).maybeSingle()
      const { data: tx } = d ? await db.from('transactions').select('buyer_id, seller_id').eq('id', d.transaction_id).maybeSingle() : { data: null }
      if (d && tx) {
        const since = d.closed_at || new Date(Date.now() - 3600_000).toISOString()
        for (const uid of [tx.buyer_id, tx.seller_id]) {
          const { data: sent } = await db.from('notification_log').select('id').eq('transaction_id', d.transaction_id).eq('user_id', uid).eq('event', 'dispute_closed').gte('created_at', since).limit(1)
          if (!sent?.length) await sendMissionEmail(db, { transactionId: d.transaction_id, recipientId: uid, event: 'dispute_closed', disputeId: id }).catch(() => null)
        }
      }
    } catch (e) { out.erreur = (e as Error).message }
    litiges.push(out)
  }
  return { actif: true, demandes_acceptees: data?.demandes_acceptees ?? 0, offres_sans_reponse: data?.offres_sans_reponse ?? 0, litiges }
}
