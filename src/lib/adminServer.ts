import { createClient } from '@/lib/supabase/server'
import { createAdminClient, hasServiceRole } from '@/lib/supabase/admin'

// Serveur uniquement. Assistance PING : seul un compte réel avec is_admin = true passe (la clé de secours
// du middleware n'a pas d'utilisateur et n'est PAS acceptée ici : on ne lit pas un compte sans savoir qui).
export async function requireAdmin(): Promise<{ adminId: string } | null> {
  if (!hasServiceRole()) return null
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return null
  const { data: prof } = await supabase.from('profiles').select('is_admin').eq('id', user.id).maybeSingle()
  return prof?.is_admin ? { adminId: user.id } : null
}

// Journal des accès de l'assistance (table admin_access_log, migration 082). Refus si l'écriture échoue :
// on n'ouvre pas un compte sans trace (ni quand la table n'existe pas encore).
export async function logAccess(adminId: string, targetId: string, kind: 'fiche' | 'voir_comme' | 'litige', detail?: string): Promise<{ ok: boolean; error?: string }> {
  const { error } = await createAdminClient().from('admin_access_log').insert({ admin_id: adminId, target_id: targetId, kind, detail: detail ?? null })
  return error ? { ok: false, error: error.message } : { ok: true }
}

export const isUuid = (s: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s)

// Tables jamais lues par l'assistance sans décision de Romain (notes privées, comptes de paiement,
// avances immédiates, secrets, codes d'arrivée, jetons, journal d'e-mails).
export const TABLES_INTERDITES = new Set([
  'client_private_notes', 'payment_accounts', 'avance_immediate_clients', 'avance_immediate_demandes',
  'private_secrets', 'provider_private', 'arrival_codes', 'mission_onsite_tokens', 'notification_log',
])
