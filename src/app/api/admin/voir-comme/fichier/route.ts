import { NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { requireAdmin } from '@/lib/adminServer'

export const dynamic = 'force-dynamic'

// Photos et pièces (buckets privés) pour « Voir comme » et la fiche compte : adresse signée 1 h, lecture seule.
export async function POST(req: Request) {
  const adm = await requireAdmin()
  if (!adm) return NextResponse.json({ error: { message: 'Réservé à un compte administrateur.' } }, { status: 403 })
  const { bucket, paths } = await req.json().catch(() => ({}))
  if (typeof bucket !== 'string' || !/^[a-z0-9_-]+$/i.test(bucket) || !Array.isArray(paths) || paths.length > 60) {
    return NextResponse.json({ error: { message: 'Requête invalide.' } }, { status: 400 })
  }
  const db = createAdminClient()
  const urls = await Promise.all(paths.map(async (p: unknown) => {
    if (typeof p !== 'string') return null
    const { data } = await db.storage.from(bucket).createSignedUrl(p, 3600)
    return data?.signedUrl ?? null
  }))
  return NextResponse.json({ urls })
}
