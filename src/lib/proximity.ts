// Rayon de proximité (3/12/2026, décision de Romain) : PING cherche près de l'endroit où l'on se trouve.
// Un seul réglage, le même sur la carte du particulier et sur celle du prestataire, gardé sur l'appareil.
// 2 km au départ, 5 km au plus ; jamais d'élargissement automatique.
export const RADII_M = [500, 1000, 2000, 3000, 5000]
export const DEFAULT_RADIUS_M = 2000
export const MAX_RADIUS_M = RADII_M[RADII_M.length - 1]
const KEY = 'ping_radius_m'

export const radiusLabel = (m: number) => m < 1000 ? `${m} m` : `${String(m / 1000).replace('.', ',')} km`

export function readRadiusM(): number {
  try {
    const s = localStorage.getItem(KEY)
    // Rien d'enregistré : ne pas convertir (Number(null) vaut 0, voir REGRESSIONS 28/11).
    const v = s == null || s === '' ? NaN : Number(s)
    if (RADII_M.includes(v)) return v
  } catch { }
  return DEFAULT_RADIUS_M
}
export function saveRadiusM(m: number) {
  try { localStorage.setItem(KEY, String(m)) } catch { }
}
