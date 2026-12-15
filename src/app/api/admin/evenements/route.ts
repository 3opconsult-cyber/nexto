import { NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { requireAdmin, isUuid } from '@/lib/adminServer'
import { parisDayStartIso, parisNextDayStartIso } from '@/lib/parisTime'

export const dynamic = 'force-dynamic'

// Navigation page par page (table events), paginée : filtre par compte et par jour de Paris, curseur « avant »
// (date du dernier événement reçu). Remplace les limites silencieuses de /admin/visites et /admin/parcours.
export async function GET(req: Request) {
  const adm = await requireAdmin()
  if (!adm) return NextResponse.json({ error: 'Réservé à un compte administrateur.' }, { status: 403 })
  const u = new URL(req.url)
  const user = u.searchParams.get('user')
  const du = u.searchParams.get('du')
  const au = u.searchParams.get('au')
  const avant = u.searchParams.get('avant')
  const limite = Math.min(Math.max(Number(u.searchParams.get('limite')) || 200, 1), 500)
  if (user && !isUuid(user)) return NextResponse.json({ error: 'Compte invalide.' }, { status: 400 })
  let q = createAdminClient().from('events').select('id, user_id, session_id, event_type, path, created_at, metadata').order('created_at', { ascending: false }).order('id', { ascending: false }).limit(limite + 1)
  if (user) q = q.eq('user_id', user)
  const from = du ? parisDayStartIso(du) : null
  const to = au ? parisNextDayStartIso(au) : null
  if (from) q = q.gte('created_at', from)
  if (to) q = q.lt('created_at', to)
  if (avant && !isNaN(new Date(avant).getTime())) q = q.lt('created_at', avant)
  const { data, error } = await q
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  const rows = data ?? []
  const more = rows.length > limite
  const page = more ? rows.slice(0, limite) : rows
  return NextResponse.json({ rows: page, next: more ? page[page.length - 1].created_at : null })
}
