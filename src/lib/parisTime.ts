// Date et heure à l'heure de PARIS (Europe/Paris), année comprise, quel que soit le fuseau de l'appareil.
// Les dates sont stockées en UTC dans la base ; l'assistance lit toujours l'heure de Paris (Romain, 15/12).
const TZ = 'Europe/Paris'

export function fmtParis(iso: string | null | undefined): string {
  if (!iso) return '—'
  const d = new Date(iso)
  if (isNaN(d.getTime())) return '—'
  return d.toLocaleString('fr-FR', { timeZone: TZ, day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })
}

export function fmtParisDate(iso: string | null | undefined): string {
  if (!iso) return '—'
  const d = new Date(iso)
  if (isNaN(d.getTime())) return '—'
  return d.toLocaleDateString('fr-FR', { timeZone: TZ, day: '2-digit', month: '2-digit', year: 'numeric' })
}

// Décalage de Paris par rapport à UTC (en minutes) à un instant donné.
function parisOffsetMin(at: Date): number {
  const p = new Intl.DateTimeFormat('en-US', { timeZone: TZ, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' }).formatToParts(at)
  const g = (t: string) => Number(p.find(x => x.type === t)?.value)
  const asUtc = Date.UTC(g('year'), g('month') - 1, g('day'), g('hour'), g('minute'), g('second'))
  return Math.round((asUtc - at.getTime()) / 60000)
}

// « 2026-12-15 » (jour de Paris) -> instant UTC (ISO) du début de ce jour à Paris.
export function parisDayStartIso(day: string): string | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(day)
  if (!m) return null
  const naive = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]))
  let t = naive - parisOffsetMin(new Date(naive)) * 60000
  t = naive - parisOffsetMin(new Date(t)) * 60000
  return new Date(t).toISOString()
}

// Début du jour suivant à Paris (borne haute exclusive d'un filtre « jusqu'au »).
export function parisNextDayStartIso(day: string): string | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(day)
  if (!m) return null
  const next = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]) + 1)).toISOString().slice(0, 10)
  return parisDayStartIso(next)
}
