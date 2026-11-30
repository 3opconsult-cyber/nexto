// Serveur uniquement. « Silence = payé » (migration 067) : demandes de règlement échues acceptées d'office, offres du
// prestataire restées sans réponse du client sous 24 h = prestation payée. Appelé par /api/disputes/silence et par le
// cron /api/bookings/expire. Sans la migration 067, la fonction est introuvable : rien ne se passe.
import type { SupabaseClient } from '@supabase/supabase-js'
import { paymentsProvider, sweepEndedMoney } from '@/lib/payments'

export async function sweepSilentDisputes(db: SupabaseClient) {
  const { data, error } = await db.rpc('settle_silent_disputes')
  if (error) return { actif: false, raison: error.message }
  let argent: unknown = { actif: false }
  const n = (data?.demandes_acceptees ?? 0) + (data?.offres_sans_reponse ?? 0)
  // Les litiges qui viennent de se clore (avoir > 0) : répartition chez le prestataire de paiement, comme à la main.
  if (n > 0 && paymentsProvider()) {
    try { argent = await sweepEndedMoney() } catch (e) { argent = { erreur: (e as Error).message } }
  }
  return { actif: true, ...(data ?? {}), argent }
}
