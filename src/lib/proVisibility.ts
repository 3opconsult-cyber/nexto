// Deux rayons du prestataire (6/12/2026, Romain), séparés du rayon de la carte du client (`ping_radius_m`) :
// « Ce que je vois » (demandes affichées) et « Où on me voit » (visibilité). Gardés sur l'appareil, mêmes crans que RADII_M.
// « Où on me voit » est aussi enregistré en base (provider_profiles.visible_radius_m, RPC set_my_visible_radius) pour que la carte
// du client en tienne compte (RPC providers_hidden_at). Tant que ces éléments ne sont pas en base, tout se passe sur l'appareil seulement.
import { DEFAULT_RADIUS_M, RADII_M } from '@/lib/proximity'

const KEY_SEE = 'ping_pro_see_m'
const KEY_SEEN = 'ping_pro_seen_m'

function read(key: string): number {
  try {
    const s = localStorage.getItem(key)
    // Rien d'enregistré : ne pas convertir (Number(null) vaut 0, voir REGRESSIONS 28/11).
    const v = s == null || s === '' ? NaN : Number(s)
    if (RADII_M.includes(v)) return v
  } catch { }
  return DEFAULT_RADIUS_M
}
function save(key: string, m: number) {
  try { localStorage.setItem(key, String(m)) } catch { }
}

export const readProSeeM = () => read(KEY_SEE)
export const saveProSeeM = (m: number) => save(KEY_SEE, m)
export const readProSeenM = () => read(KEY_SEEN)
export const saveProSeenM = (m: number) => save(KEY_SEEN, m)

type Sb = { from: (t: string) => any; rpc: (f: string, a?: Record<string, unknown>) => any }

/** Rayon « Où on me voit » enregistré en base ; null si la colonne manque, si elle est vide ou si la lecture échoue. */
export async function fetchProSeenM(sb: Sb, uid: string): Promise<number | null> {
  try {
    const { data, error } = await sb.from('provider_profiles').select('visible_radius_m').eq('id', uid).maybeSingle()
    if (error || !data || data.visible_radius_m == null) return null
    const v = Number(data.visible_radius_m)
    return RADII_M.includes(v) ? v : null
  } catch { return null }
}

/** Enregistre le rayon « Où on me voit » en base ; l'erreur (fonction absente, hors ligne) est ignorée. */
export async function pushProSeenM(sb: Sb, m: number): Promise<void> {
  try { await sb.rpc('set_my_visible_radius', { p_m: m }) } catch { /* appareil seulement */ }
}
