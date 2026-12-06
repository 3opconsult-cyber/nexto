// Rayon de proximité (3/12/2026, décision de Romain) : PING cherche près de l'endroit où l'on se trouve.
// Un seul réglage, le même sur la carte du particulier et sur celle du prestataire, gardé sur l'appareil.
// 2 km au départ ; le curseur va de 5 m à 5 km (Romain, 4/12/2026) ; jamais d'élargissement automatique.
// Un rayon enregistré avant ce changement et supérieur à 5 km n'est plus dans la liste : retour à 2 km.
// Les positions affichées sont floutées (environ 50 m pour un prestataire) : en dessous de 50 m la liste est le plus souvent vide.
// 6/12/2026 (Romain) : de 5 m à 10 km.
export const RADII_M = [5, 50, 100, 250, 500, 1000, 2000, 5000, 10000]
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
