// Deux rayons du prestataire (6/12/2026, Romain), séparés du rayon de la carte du client (`ping_radius_m`) :
// « Ce que je vois » (demandes affichées) et « Où on me voit » (visibilité). Gardés sur l'appareil, mêmes crans que RADII_M.
// « Où on me voit » n'est PAS encore appliqué en base : la visibilité réelle dépend de providers_nearby et de service_radius_km.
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
