import type { SupabaseClient } from '@supabase/supabase-js'
import { isMissingFunction } from '@/lib/presence'

/**
 * Adresse et position d'une mission, servies par la base (migration 086, `get_request_location`) :
 * client et admin reçoivent l'exact ; le prestataire ne reçoit l'exact qu'une fois la mission acceptée ET payée
 * (ou paiement en ligne éteint et prix validé), sinon la commune seule et une position floutée.
 * Règle 4 d'ESSENTIEL, décision de Romain du 14/12. Les lectures `requests(address, lat, lng)` côté
 * navigateur sont supprimées : le masquage n'est plus seulement visuel.
 * Tant que la migration 086 n'est pas collée, repli sur l'ancienne lecture directe (aucun changement visible).
 */
export type RequestLocation = { address: string | null; lat: number | null; lng: number | null; released: boolean; exact: boolean }

export async function fetchRequestLocation(supabase: SupabaseClient, txId: string, requestId?: string | null): Promise<RequestLocation | null> {
  const { data, error } = await supabase.rpc('get_request_location', { p_tx: txId })
  if (!error) {
    const r: any = Array.isArray(data) ? data[0] : data
    return r ? { address: r.address ?? null, lat: r.lat ?? null, lng: r.lng ?? null, released: !!r.released, exact: !!r.exact } : null
  }
  if (!isMissingFunction(error) || !requestId) return null
  const { data: rq } = await supabase.from('requests').select('address, lat, lng').eq('id', requestId).maybeSingle()
  return rq ? { address: (rq as any).address ?? null, lat: (rq as any).lat ?? null, lng: (rq as any).lng ?? null, released: true, exact: true } : null
}

/** Ajoute adresse et position à `tx.requests` (les colonnes ne sont plus demandées dans la jointure). */
export async function withLocation<T extends { id: string; request_id?: string | null; requests?: any }>(supabase: SupabaseClient, tx: T): Promise<T> {
  if (!tx) return tx
  const loc = await fetchRequestLocation(supabase, tx.id, tx.request_id)
  const base = Array.isArray(tx.requests) ? tx.requests[0] : tx.requests
  return { ...tx, requests: { ...(base || {}), address: loc?.address ?? null, lat: loc?.lat ?? null, lng: loc?.lng ?? null, addressExact: !!loc?.exact } }
}
