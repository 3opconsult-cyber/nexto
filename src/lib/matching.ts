// PING Matching (Romain, 11/12/2026, migration 073) : le client garde des critères ; quand son PING est actif, le
// serveur lui présente les fiches des prestataires visibles dans sa zone (3 « à voir » au plus). Garder ou passer ;
// une fiche passée peut revenir plus tard. Aucune position ni distance n'est échangée entre client et prestataire.
import { createClient } from '@/lib/supabase/client'
import { fetchProfileCenter, readPositionOnce, type Point } from '@/lib/location'

export type MatchCriteria = { trades: string[]; radius_m: number; max_price_cents: number | null; active: boolean }
export type MatchCard = {
  match_id: string; status: 'voir' | 'garde'; provider_id: string; full_name: string | null; avatar_hue: number | null
  trade: string; rating: number | null; reviews_count: number; pricing_type: string; base_price_cents: number | null
  hourly_rate_cents: number | null; included_hours: number | null; price_unit: string | null; done_count: number
}
export const MAX_MATCHES_SHOWN = 3

export async function fetchCriteria(): Promise<MatchCriteria | null> {
  const { data } = await createClient().from('match_criteria').select('trades, radius_m, max_price_cents, active').maybeSingle()
  return (data as MatchCriteria | null) ?? null
}
export async function saveCriteria(c: MatchCriteria): Promise<boolean> {
  const sb = createClient()
  const { data: { user } } = await sb.auth.getUser()
  if (!user) return false
  const { error } = await sb.from('match_criteria').upsert({ client_id: user.id, ...c, updated_at: new Date().toISOString() })
  return !error
}
export async function fetchMatches(): Promise<MatchCard[]> {
  const { data, error } = await createClient().rpc('my_matches')
  return error || !Array.isArray(data) ? [] : (data as MatchCard[])
}
export async function setMatch(id: string, status: 'voir' | 'garde' | 'passe'): Promise<boolean> {
  const { data, error } = await createClient().rpc('match_set', { p_match: id, p_status: status })
  return !error && data === true
}
/** Lance le matching autour d'un point (celui de la carte du client). Renvoie le nombre de nouvelles fiches. */
export async function runPingMatch(point?: Point | null): Promise<number> {
  try {
    let p = point ?? null
    if (!p) p = (await fetchProfileCenter('client'))?.point ?? null
    if (!p) p = await readPositionOnce(8000).catch(() => null)
    if (!p) return 0
    const { data, error } = await createClient().rpc('ping_match', { p_lat: p.lat, p_lng: p.lng })
    return error ? 0 : Number(data) || 0
  } catch { return 0 }
}
export function matchPrice(m: MatchCard): string {
  const eur = (c: number) => `${String(Math.round(c) / 100).replace('.', ',')} €`
  if (m.price_unit && m.base_price_cents) return `${eur(m.base_price_cents)} / ${m.price_unit === 'vetement' ? 'vêtement' : m.price_unit === 'm2' ? 'm²' : 'fenêtre'}`
  if (m.base_price_cents && m.base_price_cents > 0) return eur(m.base_price_cents)
  if (m.hourly_rate_cents) return `${eur(m.hourly_rate_cents)}/h`
  return 'Prix à fixer'
}
