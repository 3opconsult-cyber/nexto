import { NextResponse } from 'next/server'
import { createAdminClient, hasServiceRole } from '@/lib/supabase/admin'
import { sweepSilentDisputes } from '@/lib/disputeSilence'

export const dynamic = 'force-dynamic'

// GET : cron serveur, protégé par CRON_SECRET comme /api/bookings/expire. « Silence = payé » (migration 067) :
// demandes de règlement du prestataire sans réponse du client sous 24 h = acceptées ; offre du prestataire sans
// réponse = prestation payée. Aussi appelée par /api/bookings/expire (cron quotidien de vercel.json).
export async function GET(req: Request) {
  if (!process.env.CRON_SECRET || req.headers.get('authorization') !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: 'Non autorisé.' }, { status: 401 })
  }
  if (!hasServiceRole()) return NextResponse.json({ actif: false, raison: 'SUPABASE_SERVICE_ROLE_KEY absente' })
  try { return NextResponse.json(await sweepSilentDisputes(createAdminClient())) }
  catch (e) { return NextResponse.json({ error: (e as Error).message || 'Erreur.' }, { status: 500 }) }
}
