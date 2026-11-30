import { NextResponse } from 'next/server'
import { timingSafeEqual } from 'crypto'
import { createClient } from '@supabase/supabase-js'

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

let fails = 0, windowStart = 0 // frein simple contre les essais répétés (par instance)

export async function POST(req: Request) {
  const noStore = { 'Cache-Control': 'no-store' }
  const cle = process.env.HUB_CLE
  if (!cle) return NextResponse.json({ error: 'non configuré' }, { status: 503, headers: noStore })
  if (Date.now() - windowStart > 10 * 60_000) { fails = 0; windowStart = Date.now() }
  if (fails >= 10) return NextResponse.json({ error: 'trop d’essais' }, { status: 429, headers: noStore })

  let body: { role?: string; cle?: string } = {}
  try { body = await req.json() } catch { /* corps invalide */ }
  if (!body.cle || !same(String(body.cle), cle)) {
    fails++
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
