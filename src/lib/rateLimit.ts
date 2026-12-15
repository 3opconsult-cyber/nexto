import { NextResponse } from 'next/server'
import { createAdminClient, hasServiceRole } from '@/lib/supabase/admin'

/**
 * Limite de débit côté serveur, PERSISTANTE (table `rate_limits`, migration 085) : le compteur est cumulé entre
 * toutes les instances Vercel, contrairement à une variable en mémoire. Audit sécurité du 15/12/2026.
 * Sans la migration ou sans la clé service, repli sur un compteur en mémoire de l'instance (moins fort,
 * mais jamais « ouvert » en grand) : la route ne tombe pas, elle est seulement moins bien protégée.
 */
const mem = new Map<string, { start: number; hits: number }>()
function memHit(key: string, max: number, windowS: number) {
  const now = Date.now(), e = mem.get(key)
  if (!e || now - e.start > windowS * 1000) { mem.set(key, { start: now, hits: 1 }); if (mem.size > 5000) mem.clear(); return true }
  e.hits++
  return e.hits <= max
}

export function clientIp(req: Request): string {
  const h = req.headers
  // Vercel pose x-real-ip / x-forwarded-for ; on ne garde que la première adresse, bornée.
  return (h.get('x-real-ip') || (h.get('x-forwarded-for') || '').split(',')[0] || 'inconnue').trim().slice(0, 64)
}

/** true = la requête passe ; false = trop de requêtes. */
export async function allow(key: string, max: number, windowS: number): Promise<boolean> {
  if (hasServiceRole()) {
    try {
      const { data, error } = await createAdminClient().rpc('rate_limit_hit', { p_key: key.slice(0, 200), p_max: max, p_window_s: windowS })
      if (!error && typeof data === 'boolean') return data
    } catch { /* repli mémoire */ }
  }
  return memHit(key, max, windowS)
}

/** À mettre en tête d'une route : renvoie une réponse 429 si la limite est dépassée, sinon null. */
export async function limited(req: Request, name: string, max: number, windowS: number, userId?: string | null): Promise<NextResponse | null> {
  const ok = await allow(`${name}:${userId || clientIp(req)}`, max, windowS)
  if (ok) return null
  return NextResponse.json({ error: 'Trop de requêtes, réessayez dans un instant.' }, { status: 429, headers: { 'Retry-After': String(windowS), 'Cache-Control': 'no-store' } })
}

/** Corps de requête borné (octets) : refuse avant de lire si Content-Length annonce plus. */
export function tooLarge(req: Request, maxBytes: number): NextResponse | null {
  const n = Number(req.headers.get('content-length') || 0)
  return n > maxBytes ? NextResponse.json({ error: 'Requête trop volumineuse.' }, { status: 413 }) : null
}
