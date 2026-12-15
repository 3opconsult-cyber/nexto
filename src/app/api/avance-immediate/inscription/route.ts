import { NextResponse } from 'next/server'
import { limited, tooLarge } from '@/lib/rateLimit'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient, hasServiceRole } from '@/lib/supabase/admin'
import { inscrireParticulier, isConfigured, UrssafError, type Particulier } from '@/lib/urssaf/avanceImmediate'

export const dynamic = 'force-dynamic'

const REQUIRED: (keyof Particulier)[] = ['civilite', 'nomNaissance', 'prenoms', 'dateNaissance', 'lieuNaissance', 'numeroTelephonePortable', 'adresseMail', 'adressePostale', 'coordonneeBancaire']

// Inscrit le particulier connecté auprès de l'Urssaf. Les coordonnées bancaires partent directement
// à l'Urssaf et ne sont jamais enregistrées chez PING.
export async function POST(req: Request) {
  const lim = await limited(req, 'avance-inscription', 10, 60) || tooLarge(req, 8_000)
  if (lim) return lim
  if (!isConfigured()) return NextResponse.json({ error: "L'avance immédiate n'est pas encore active." }, { status: 503 })

  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Connexion requise.' }, { status: 401 })

  const body = await req.json().catch(() => null) as Particulier | null
  const missing = body ? REQUIRED.filter(k => !body[k]) : REQUIRED
  if (missing.length) return NextResponse.json({ error: 'Champs manquants.', champs: missing }, { status: 400 })

  // Statut d'inscription (migration 046) : écrit par le serveur seul (clé service), jamais par le client.
  // Sans clé service, on garde la session (ne marche plus qu'avant la 046).
  const db = hasServiceRole() ? createAdminClient() : supabase
  try {
    const { idClient } = await inscrireParticulier(body!)
    await db.from('avance_immediate_clients').upsert({
      user_id: user.id, urssaf_id_client: idClient, date_naissance: body!.dateNaissance,
      statut: 'inscrit', message: null, updated_at: new Date().toISOString(),
    })
    return NextResponse.json({ statut: 'inscrit' })
  } catch (e) {
    const err = e as UrssafError
    await db.from('avance_immediate_clients').upsert({
      user_id: user.id, statut: 'refuse', message: err.message, updated_at: new Date().toISOString(),
    })
    return NextResponse.json({ error: err.message, details: err.details ?? null }, { status: err.status && err.status < 500 ? 422 : 502 })
  }
}
