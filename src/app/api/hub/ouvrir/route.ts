import { NextResponse } from 'next/server'
import { timingSafeEqual } from 'crypto'
import { createClient } from '@supabase/supabase-js'
import { allow, clientIp, tooLarge } from '@/lib/rateLimit'

// Hub PING : ouvre une session Admin / Client / Prestataire d'un toucher (demande de Romain, 30/11/2026).
// Les identifiants vivent UNIQUEMENT dans les variables Vercel (HUB_*), jamais dans le code ni dans le navigateur.
// La route ne répond qu'avec la clé privée HUB_CLE, que le hub garde sur l'appareil de Romain.
// Elle renvoie les jetons de session ; le navigateur les installe (auth.setSession). Sécurité à revoir après validation
// des interfaces (Romain) : comptes de test à retirer, clé à changer.
export const dynamic = 'force-dynamic'

const ROLES = ['admin', 'client', 'pro'] as const
type Role = (typeof ROLES)[number]

function same(a: string, b: string) {
  const x = Buffer.from(a), y = Buffer.from(b)
  return x.length === y.length && timingSafeEqual(x, y)
}


export async function POST(req: Request) {
  const noStore = { 'Cache-Control': 'no-store' }
  const cle = process.env.HUB_CLE
  if (!cle) return NextResponse.json({ error: 'non configuré' }, { status: 503, headers: noStore })
  // Frein PERSISTANT (table rate_limits, migration 085) : 10 essais par 10 minutes et par adresse, et 40 au total
  // par 10 minutes (une attaque répartie sur plusieurs adresses). Tout appel compte, réussi ou non.
  const tropLarge = tooLarge(req, 2_000)
  if (tropLarge) return tropLarge
  if (!(await allow(`hub:${clientIp(req)}`, 10, 600)) || !(await allow('hub:all', 40, 600))) {
    return NextResponse.json({ error: 'trop d’essais' }, { status: 429, headers: noStore })
  }

  let body: { role?: string; cle?: string } = {}
  try { body = await req.json() } catch { /* corps invalide */ }
  if (!body.cle || !same(String(body.cle), cle)) {
    console.log('[hub] clé refusée')
    return NextResponse.json({ error: 'clé refusée' }, { status: 401, headers: noStore })
  }
  const role = body.role as Role
  if (!ROLES.includes(role)) return NextResponse.json({ error: 'rôle inconnu' }, { status: 400, headers: noStore })

  const up = role.toUpperCase()
  const email = process.env[`HUB_${up}_EMAIL`], password = process.env[`HUB_${up}_PASSWORD`]
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL, key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
  if (!email || !password || !url || !key) return NextResponse.json({ error: 'non configuré' }, { status: 503, headers: noStore })

  const supabase = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } })
  const { data, error } = await supabase.auth.signInWithPassword({ email, password })
  console.log('[hub] ouverture', role, error ? 'refusée : ' + error.message : 'ok')
  if (error || !data.session) return NextResponse.json({ error: 'connexion refusée' }, { status: 401, headers: noStore })
  return NextResponse.json(
    { access_token: data.session.access_token, refresh_token: data.session.refresh_token },
    { headers: noStore },
  )
}
