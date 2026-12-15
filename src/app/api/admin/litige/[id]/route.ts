import { NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { requireAdmin, logAccess, isUuid } from '@/lib/adminServer'

export const dynamic = 'force-dynamic'

// Conciliation : le dossier d'un litige vu des DEUX côtés (client et prestataire), chronologie complète
// (litige, fil du litige, chat de la mission, paiements, annulations, preuves, factures) et photos.
// Lecture seule. Toute pièce non lisible est notée dans `manquants`, rien n'est inventé.
export async function GET(_req: Request, { params }: { params: { id: string } }) {
  const adm = await requireAdmin()
  if (!adm) return NextResponse.json({ error: 'Réservé à un compte administrateur.' }, { status: 403 })
  if (!isUuid(params.id)) return NextResponse.json({ error: 'Litige inconnu.' }, { status: 400 })
  const db = createAdminClient()
  const manquants: string[] = []
  const lire = async (nom: string, fn: () => PromiseLike<{ data: unknown; error: { message: string } | null }>) => {
    try { const r = await fn(); if (r.error) { manquants.push(`${nom} : ${r.error.message}`); return [] } return (r.data as unknown[]) ?? [] }
    catch (e) { manquants.push(`${nom} : ${(e as Error).message}`); return [] }
  }
  const { data: d } = await db.from('disputes').select('*').eq('id', params.id).maybeSingle()
  if (!d) return NextResponse.json({ error: 'Litige introuvable.' }, { status: 404 })
  const { data: t } = await db.from('transactions').select('*, requests(title, description, category)').eq('id', d.transaction_id).maybeSingle()
  if (!t) return NextResponse.json({ error: 'Mission du litige introuvable.' }, { status: 404 })
  const j = await logAccess(adm.adminId, t.buyer_id, 'litige', `litige ${params.id}`)
  if (!j.ok) return NextResponse.json({ error: 'Journal des accès indisponible : ouverture refusée (migration 082 à coller).', detail: j.error }, { status: 503 })

  const side = async (uid: string) => {
    const [{ data: p }, au] = await Promise.all([
      db.from('profiles').select('id, full_name, first_name, last_name, phone_enc, city, is_pro').eq('id', uid).maybeSingle(),
      db.auth.admin.getUserById(uid),
    ])
    return { id: uid, nom: p?.full_name || [p?.first_name, p?.last_name].filter(Boolean).join(' ') || '—', ville: p?.city ?? null, tel: p?.phone_enc ?? null, email: au.data?.user?.email ?? null }
  }
  const [client, pro, fil, chat, paiements, annulations, preuves, factures] = await Promise.all([
    side(t.buyer_id), side(t.seller_id),
    lire('fil du litige', () => db.from('dispute_messages').select('*').eq('dispute_id', d.id).order('created_at')),
    lire('chat de la mission', () => db.from('messages').select('*').eq('transaction_id', t.id).order('created_at')),
    lire('paiements', () => db.from('payments').select('*').eq('transaction_id', t.id).order('created_at')),
    lire('annulations', () => db.from('mission_cancellations').select('*').eq('transaction_id', t.id).order('created_at')),
    lire('preuves de mission', () => db.from('mission_proofs').select('*').eq('transaction_id', t.id).order('created_at')),
    lire('factures', () => db.from('invoices').select('*').eq('transaction_id', t.id).order('created_at')),
  ])
  const paths: string[] = Array.isArray(d.photo_paths) ? d.photo_paths : []
  const photos = (await Promise.all(paths.map(async p => (await db.storage.from('dispute-photos').createSignedUrl(p, 3600)).data?.signedUrl ?? null))).filter(Boolean)
  if (paths.length && photos.length < paths.length) manquants.push('photos du litige : une partie illisible')
  return NextResponse.json({ litige: d, mission: t, client, pro, fil, chat, paiements, annulations, preuves, factures, photos, manquants })
}
