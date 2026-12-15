import type { SupabaseClient } from '@supabase/supabase-js'

/**
 * Colonnes de `provider_profiles` utiles à la fiche vue par un CLIENT. Jamais `location` (position exacte) ni
 * `website` ni les champs de paiement : avant la transaction, le client ne reçoit pas l'adresse du prestataire
 * (règle 4, décision de Romain du 14/12). Audit sécurité du 15/12/2026.
 * Si une colonne manque encore en base (migration non collée), repli sur « * » pour ne pas casser la fiche :
 * le verrou en base reste à faire (docs/claude/AUDIT-SECURITE-2026-12-15.md, point 1b).
 */
export const PRO_PUBLIC_COLUMNS = [
  'id', 'trade', 'bio', 'headline', 'highlights', 'gallery_paths', 'photo_url', 'logo_url', 'company_name',
  'base_price_cents', 'hourly_rate_cents', 'included_hours', 'min_quantity', 'price_unit', 'pricing_type', 'travel_fee',
  'rating', 'reviews_count', 'is_active', 'service_radius_km',
  'legal_status', 'legal_form', 'siret', 'vat_status', 'sap_number', 'accepts_cesu_prefinance',
].join(', ')

export async function fetchProPublicRow(supabase: SupabaseClient, proId: string) {
  const r = await supabase.from('provider_profiles').select(PRO_PUBLIC_COLUMNS).eq('id', proId).single()
  if (!r.error) return r
  return supabase.from('provider_profiles').select('*').eq('id', proId).single()
}
