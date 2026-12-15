/**
 * Adresse montrée au prestataire avant « mission acceptée ET payée » : la commune seule (règle 4, décision de
 * Romain du 14/12/2026, qui remplace la règle du 31/10 « rue et ville sans le numéro »).
 * « 12 bis avenue des Poilus, 06140 Vence » -> « 06140 Vence ». Même règle que la fonction SQL `_commune_only`.
 * Sans code postal reconnu : « Adresse masquée » (jamais la rue).
 */
export function maskAddress(addr: string | null | undefined) {
  const s = String(addr ?? '').trim()
  if (!s) return ''
  const m = s.match(/(\d{5}\s+[^,\d][^,]*)\s*$/) || s.match(/(\d{5}\s+[^,]+)/)
  return m ? m[1].trim() : 'Adresse masquée'
}

export type AddressStatus = 'profil' | 'a_valider' | 'acceptee' | 'refusee'
/** L'adresse exacte n'est transmise au prestataire que si elle est celle du profil ou qu'il l'a acceptée. */
export const addressUsable = (s?: string | null) => !s || s === 'profil' || s === 'acceptee'
