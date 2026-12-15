import { NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { requireAdmin, TABLES_INTERDITES } from '@/lib/adminServer'

export const dynamic = 'force-dynamic'

// Lecture seule pour « Voir comme » : rejoue côté serveur une chaîne .from(table).select(...).filtres...
// avec les droits admin. Seules les méthodes de lecture sont acceptées ; aucune écriture, aucun rpc.
const FILTRES = new Set(['eq', 'neq', 'gt', 'gte', 'lt', 'lte', 'like', 'ilike', 'is', 'in', 'contains', 'containedBy', 'overlaps',
  'or', 'and', 'not', 'filter', 'match', 'order', 'limit', 'range', 'single', 'maybeSingle', 'textSearch'])

export async function POST(req: Request) {
  const adm = await requireAdmin()
  if (!adm) return NextResponse.json({ error: { message: 'Réservé à un compte administrateur.' } }, { status: 403 })
  const body = await req.json().catch(() => null)
  const table = body?.table
  const calls: [string, unknown[]][] = Array.isArray(body?.calls) ? body.calls : []
  if (typeof table !== 'string' || !/^[a-z_][a-z0-9_]*$/.test(table)) return NextResponse.json({ error: { message: 'Table invalide.' } }, { status: 400 })
  if (TABLES_INTERDITES.has(table)) return NextResponse.json({ data: null, error: { message: 'Donnée non ouverte à l’assistance (décision de Romain).' } })
  if (calls.length === 0 || calls[0][0] !== 'select') return NextResponse.json({ data: null, error: { message: 'Lecture seule : vue assistance.' } })
  const db = createAdminClient()
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let q: any = db.from(table)
  for (const [m, args] of calls) {
    if (m !== 'select' && !FILTRES.has(m)) return NextResponse.json({ data: null, error: { message: 'Lecture seule : vue assistance.' } })
    if (!Array.isArray(args)) return NextResponse.json({ error: { message: 'Requête invalide.' } }, { status: 400 })
    q = q[m](...args)
  }
  const r = await q
  return NextResponse.json({ data: r.data ?? null, error: r.error ? { message: r.error.message, code: r.error.code } : null, count: r.count ?? null })
}
