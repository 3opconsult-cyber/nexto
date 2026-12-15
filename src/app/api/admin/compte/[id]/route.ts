import { NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { requireAdmin, logAccess, isUuid } from '@/lib/adminServer'

export const dynamic = 'force-dynamic'

// Fiche compte complète pour l'assistance. Lecture seule, droits admin vérifiés côté serveur.
// Une section = une requête : si une table ou une colonne manque, la section dit « non lisible » avec
// le message de la base, sans casser les autres. NON LUS volontairement (décision de Romain attendue) :
// notes privées d'un pro sur un client, comptes de paiement, avances immédiates, journal d'e-mails.
const LIM = 200

export async function GET(req: Request, { params }: { params: { id: string } }) {
  const adm = await requireAdmin()
  if (!adm) return NextResponse.json({ error: 'Réservé à un compte administrateur.' }, { status: 403 })
  const id = params.id
  if (!isUuid(id)) return NextResponse.json({ error: 'Compte inconnu.' }, { status: 400 })
  const url = new URL(req.url)
  const section = url.searchParams.get('section') || 'profil'
  const db = createAdminClient()

  if (section === 'profil') {
    const j = await logAccess(adm.adminId, id, 'fiche')
    if (!j.ok) return NextResponse.json({ error: 'Journal des accès indisponible : ouverture refusée (migration 082 à coller).', detail: j.error }, { status: 503 })
  }

  const wrap = async (fn: () => PromiseLike<{ data: unknown; error: { message: string } | null }>) => {
    try { const r = await fn(); return r.error ? { error: r.error.message } : { rows: r.data } } catch (e) { return { error: (e as Error).message } }
  }
  // Missions du compte (clé de toutes les sections liées).
  const txs = async () => {
    const { data } = await db.from('transactions').select('id').or(`buyer_id.eq.${id},seller_id.eq.${id}`).limit(1000)
    return (data ?? []).map((t: { id: string }) => t.id)
  }

  switch (section) {
    case 'profil': {
      const [p, pp, au, act, logins] = await Promise.all([
        db.from('profiles').select('*').eq('id', id).maybeSingle(),
        db.from('provider_profiles').select('*').eq('id', id).maybeSingle(),
        db.auth.admin.getUserById(id),
        wrap(() => db.from('referrals').select('*').or(`referrer_id.eq.${id},referred_id.eq.${id}`).limit(LIM)),
        wrap(() => db.from('login_log').select('*').eq('user_id', id).order('at', { ascending: false }).limit(LIM)),
      ])
      if (!p.data) return NextResponse.json({ error: 'Compte introuvable.' }, { status: 404 })
      return NextResponse.json({
        profil: p.data, prestataire: pp.data,
        auth: au.data?.user ? { email: au.data.user.email, created_at: au.data.user.created_at, last_sign_in_at: au.data.user.last_sign_in_at, confirmed: !!au.data.user.email_confirmed_at } : null,
        parrainage: act, connexions: logins,
      })
    }
    case 'missions': {
      const [a, b] = await Promise.all([
        wrap(() => db.from('transactions').select('*, requests(title, description, category)').or(`buyer_id.eq.${id},seller_id.eq.${id}`).order('created_at', { ascending: false }).limit(LIM)),
        wrap(() => db.from('requests').select('*').eq('requester_id', id).order('created_at', { ascending: false }).limit(LIM)),
      ])
      return NextResponse.json({ missions: a, annonces: b })
    }
    case 'pieces': return NextResponse.json(await wrap(() => db.from('documents').select('*').eq('owner_id', id).order('created_at', { ascending: false }).limit(LIM)))
    case 'factures': {
      const ids = await txs()
      return NextResponse.json(ids.length ? await wrap(() => db.from('invoices').select('*').in('transaction_id', ids).order('created_at', { ascending: false }).limit(LIM)) : { rows: [] })
    }
    case 'paiements': {
      const ids = await txs()
      return NextResponse.json(ids.length ? await wrap(() => db.from('payments').select('*').in('transaction_id', ids).order('created_at', { ascending: false }).limit(LIM)) : { rows: [] })
    }
    case 'litiges': {
      const ids = await txs()
      return NextResponse.json(ids.length ? await wrap(() => db.from('disputes').select('*').in('transaction_id', ids).order('created_at', { ascending: false }).limit(LIM)) : { rows: [] })
    }
    case 'messages': {
      const ids = await txs()
      return NextResponse.json(ids.length ? await wrap(() => db.from('messages').select('*').in('transaction_id', ids).order('created_at', { ascending: false }).limit(LIM)) : { rows: [] })
    }
    case 'support': {
      const { data: conv } = await db.from('admin_conversations').select('id').eq('user_id', id).maybeSingle()
      return NextResponse.json(conv ? await wrap(() => db.from('admin_messages').select('*').eq('conversation_id', conv.id).order('created_at', { ascending: false }).limit(LIM)) : { rows: [] })
    }
    case 'avis': {
      const [a, b] = await Promise.all([
        wrap(() => db.from('reviews').select('*').or(`rater_id.eq.${id},ratee_id.eq.${id}`).order('created_at', { ascending: false }).limit(LIM)),
        wrap(() => db.from('client_reviews').select('*').or(`rater_id.eq.${id},ratee_id.eq.${id}`).order('created_at', { ascending: false }).limit(LIM)),
      ])
      return NextResponse.json({ avis: a, avisClients: b })
    }
    default: return NextResponse.json({ error: 'Section inconnue.' }, { status: 400 })
  }
}
