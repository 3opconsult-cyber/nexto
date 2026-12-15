import { NextRequest, NextResponse } from 'next/server'
import { limited, tooLarge } from '@/lib/rateLimit'

// Relais vers Nominatim (OpenStreetMap) pour retrouver une adresse (13/12/2026).
// Le navigateur appelle d'abord Nominatim directement ; quand il est refusé (cadence, CORS, réseau d'entreprise), la
// même requête passe ici. Seules les recherches et les recherches inverses de nominatim.openstreetmap.org sont relayées.
// Aucune donnée du compte n'est transmise : seulement le texte de la requête.
export const dynamic = 'force-dynamic'

export async function GET(req: NextRequest) {
  const lim = await limited(req, 'geocode', 60, 60)
  if (lim) return lim
  const raw = req.nextUrl.searchParams.get('u') || ''
  let url: URL
  try { url = new URL(raw) } catch { return NextResponse.json({ error: 'url' }, { status: 400 }) }
  if (url.protocol !== 'https:' || url.hostname !== 'nominatim.openstreetmap.org' || !/^\/(search|reverse)$/.test(url.pathname)) {
    return NextResponse.json({ error: 'refusé' }, { status: 400 })
  }
  try {
    const r = await fetch(url.toString(), { headers: { 'User-Agent': 'PING-geocodage/1.0', 'Accept-Language': 'fr' }, cache: 'no-store' })
    const body = await r.text()
    return new NextResponse(body, { status: r.status, headers: { 'Content-Type': 'application/json' } })
  } catch {
    return NextResponse.json({ error: 'réseau' }, { status: 502 })
  }
}
