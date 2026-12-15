import type { SupabaseClient } from '@supabase/supabase-js'

// Lecture paginée des événements pour /admin/visites et /admin/parcours (plus de limite silencieuse) :
// filtre par compte et par jour de Paris, curseur « avant ».
export type Ev = { id: string; user_id: string | null; session_id: string; event_type: string; path: string | null; created_at: string; metadata: any }

export async function fetchEvents(p: { user?: string; du?: string; au?: string; avant?: string | null }): Promise<{ rows: Ev[]; next: string | null; error?: string }> {
  const q = new URLSearchParams({ limite: '500' })
  if (p.user) q.set('user', p.user)
  if (p.du) q.set('du', p.du)
  if (p.au) q.set('au', p.au)
  if (p.avant) q.set('avant', p.avant)
  try {
    const r = await fetch('/api/admin/evenements?' + q.toString())
    const j = await r.json().catch(() => ({}))
    if (!r.ok) return { rows: [], next: null, error: j.error || 'Lecture impossible.' }
    return { rows: j.rows ?? [], next: j.next ?? null }
  } catch { return { rows: [], next: null, error: 'Réseau indisponible.' } }
}

// Profils des seuls comptes présents dans les événements affichés (au lieu des 150/300 derniers).
export async function fetchProfilesFor<T extends { id: string }>(supabase: SupabaseClient, ids: string[], cols: string, already: Record<string, T>): Promise<Record<string, T>> {
  const need = Array.from(new Set(ids)).filter(i => i && !already[i])
  const out = { ...already }
  for (let i = 0; i < need.length; i += 100) {
    const { data } = await supabase.from('profiles').select(cols).in('id', need.slice(i, i + 100))
    ;((data ?? []) as unknown as T[]).forEach(p => { out[p.id] = p })
  }
  return out
}
