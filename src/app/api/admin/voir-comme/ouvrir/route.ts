import { NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { requireAdmin, logAccess, isUuid } from '@/lib/adminServer'

export const dynamic = 'force-dynamic'

// « Voir comme » : ouvre l'écran d'une personne en LECTURE SEULE. Ne crée aucune session, aucun jeton,
// ne change aucun mot de passe : renvoie seulement l'identité à afficher, et journalise l'ouverture.
export async function POST(req: Request) {
  const adm = await requireAdmin()
  if (!adm) return NextResponse.json({ error: 'Réservé à un compte administrateur.' }, { status: 403 })
  const { targetId } = await req.json().catch(() => ({}))
  if (typeof targetId !== 'string' || !isUuid(targetId)) return NextResponse.json({ error: 'Compte inconnu.' }, { status: 400 })
  const db = createAdminClient()
  const { data: prof } = await db.from('profiles').select('id, first_name, last_name, full_name, is_pro').eq('id', targetId).maybeSingle()
  if (!prof) return NextResponse.json({ error: 'Compte introuvable.' }, { status: 404 })
  const j = await logAccess(adm.adminId, targetId, 'voir_comme')
  if (!j.ok) return NextResponse.json({ error: 'Journal des accès indisponible : ouverture refusée (migration 082 à coller).', detail: j.error }, { status: 503 })
  const { data: pp } = await db.from('provider_profiles').select('id').eq('id', targetId).maybeSingle()
  const first = prof.first_name || (prof.full_name || '').split(' ')[0] || 'Personne'
  return NextResponse.json({ id: prof.id, firstName: first, isPro: !!pp })
}
