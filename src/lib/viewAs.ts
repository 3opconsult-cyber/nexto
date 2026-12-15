// « Voir comme » (assistance PING) : contexte « utilisateur simulé », LECTURE SEULE.
// - Le drapeau vit dans sessionStorage (cet onglet seulement) ; « Quitter » l'efface.
// - createClient() (src/lib/supabase/client.ts) rend alors un faux client : auth.getUser() = la personne
//   regardée, .from().select() passe par /api/admin/voir-comme/lire (droits admin vérifiés côté serveur),
//   toute écriture / rpc / envoi de fichier est refusé, aucun jeton ni session n'est créé pour la personne.
// - fetch() est bloqué pour toute écriture (POST...) sauf les routes de lecture « voir-comme » : les écrans
//   appellent des routes /api/* avec la session de l'ADMIN, elles ne doivent jamais partir.
const KEY = 'ping_voir_comme'
export type ViewAs = { id: string; firstName: string; isPro: boolean }
const REFUS = 'Lecture seule : vue assistance. Aucune action possible.'

export function getViewAs(): ViewAs | null {
  if (typeof window === 'undefined') return null
  try { const v = JSON.parse(sessionStorage.getItem(KEY) || 'null'); return v && v.id ? v : null } catch { return null }
}
export function setViewAs(v: ViewAs) { try { sessionStorage.setItem(KEY, JSON.stringify(v)) } catch { /* onglet privé */ } }
export function clearViewAs() { try { sessionStorage.removeItem(KEY) } catch { /* rien */ } }

let fetchGuarded = false
export function guardFetch() {
  if (typeof window === 'undefined' || fetchGuarded) return
  fetchGuarded = true
  const orig = window.fetch.bind(window)
  window.fetch = ((input: RequestInfo | URL, init?: RequestInit) => {
    const method = (init?.method || (input instanceof Request ? input.method : 'GET')).toUpperCase()
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url
    if (method !== 'GET' && method !== 'HEAD' && !url.includes('/api/admin/voir-comme/')) {
      return Promise.resolve(new Response(JSON.stringify({ error: REFUS }), { status: 403, headers: { 'Content-Type': 'application/json' } }))
    }
    return orig(input, init)
  }) as typeof window.fetch
  if (navigator.sendBeacon) navigator.sendBeacon = () => false
}

const ECRITURES = new Set(['insert', 'update', 'delete', 'upsert'])
const refus = () => ({ data: null, error: { message: REFUS }, count: null })

// Constructeur de requête : enregistre la chaîne d'appels, l'exécute à l'« await » (thenable).
function requete(table: string) {
  const calls: [string, unknown[]][] = []
  let ecriture = false
  const exec = async () => {
    if (ecriture) return refus()
    try {
      const r = await fetch('/api/admin/voir-comme/lire', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ table, calls }) })
      const j = await r.json().catch(() => null)
      if (!j) return { data: null, error: { message: 'Lecture impossible.' }, count: null }
      return { data: j.data ?? null, error: j.error ?? null, count: j.count ?? null }
    } catch { return { data: null, error: { message: 'Réseau indisponible.' }, count: null } }
  }
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const p: any = new Proxy(function () { }, {
    get(_t, prop: string) {
      if (prop === 'then') return (res: (v: unknown) => unknown, rej: (e: unknown) => unknown) => exec().then(res, rej)
      return (...args: unknown[]) => { if (ECRITURES.has(prop)) ecriture = true; calls.push([prop, args]); return p }
    },
  })
  return p
}

const canalVide = () => { const c = { on: () => c, subscribe: () => c, unsubscribe: () => c }; return c }

// Faux client Supabase de la personne regardée. `reel` = vrai client (session de l'admin) pour quelques
// lectures sans effet de bord (liste blanche de rpc) ; jamais pour les tables.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function faussClient(v: ViewAs, reel: () => any): any {
  const user = { id: v.id, email: undefined, app_metadata: {}, user_metadata: {}, aud: 'authenticated', created_at: '' }
  const RPC_LECTURE = new Set(['transaction_counterparts'])
  return {
    from: (t: string) => requete(t),
    rpc: (name: string, args?: unknown) => {
      if (name === 'is_admin') return Promise.resolve({ data: false, error: null })
      if (RPC_LECTURE.has(name)) return reel().rpc(name, args)
      return Promise.resolve({ data: null, error: { message: REFUS } })
    },
    auth: {
      getUser: () => Promise.resolve({ data: { user }, error: null }),
      getSession: () => Promise.resolve({ data: { session: null }, error: null }),
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe() { } } } }),
      signOut: () => Promise.resolve({ error: { message: REFUS } }),
      signInWithPassword: () => Promise.resolve({ data: null, error: { message: REFUS } }),
      updateUser: () => Promise.resolve({ data: null, error: { message: REFUS } }),
    },
    storage: {
      from: (bucket: string) => ({
        createSignedUrl: async (path: string) => {
          const r = await fetch('/api/admin/voir-comme/fichier', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ bucket, paths: [path] }) })
          const j = await r.json().catch(() => null)
          const url = j?.urls?.[0] ?? null
          return { data: url ? { signedUrl: url } : null, error: url ? null : { message: 'Fichier illisible.' } }
        },
        createSignedUrls: async (paths: string[]) => {
          const r = await fetch('/api/admin/voir-comme/fichier', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ bucket, paths }) })
          const j = await r.json().catch(() => null)
          return { data: (j?.urls ?? []).map((u: string | null, i: number) => ({ path: paths[i], signedUrl: u, error: u ? null : 'illisible' })), error: null }
        },
        getPublicUrl: (path: string) => ({ data: { publicUrl: `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/${bucket}/${path}` } }),
        upload: () => Promise.resolve({ data: null, error: { message: REFUS } }),
        remove: () => Promise.resolve({ data: null, error: { message: REFUS } }),
        download: () => Promise.resolve({ data: null, error: { message: REFUS } }),
      }),
    },
    channel: () => canalVide(),
    removeChannel: () => Promise.resolve('ok'),
    removeAllChannels: () => Promise.resolve([]),
  }
}
