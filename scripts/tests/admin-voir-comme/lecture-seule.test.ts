// Test du mode « Voir comme » (lecture seule) et des dates de Paris. Lancer : TZ=America/New_York node --experimental-strip-types scripts/tests/admin-voir-comme/lecture-seule.test.ts
import { faussClient, guardFetch } from '../../../src/lib/viewAs.ts'
import { parisDayStartIso, parisNextDayStartIso, fmtParis } from '../../../src/lib/parisTime.ts'
let ok = 0, ko = 0
const eq = (n: string, a: unknown, b: unknown) => { if (JSON.stringify(a) === JSON.stringify(b)) ok++; else { ko++; console.log('KO', n, JSON.stringify(a), JSON.stringify(b)) } }
const calls: any[] = []
;(globalThis as any).window = globalThis
Object.defineProperty(globalThis, 'navigator', { value: { sendBeacon: () => true }, configurable: true })
;(globalThis as any).fetch = async (url: string, init?: any) => { calls.push([url, init?.method || 'GET', init?.body]); return new Response(JSON.stringify({ data: [{ id: 1 }], error: null }), { status: 200 }) }
guardFetch()
const c = faussClient({ id: 'u1', firstName: 'Léa', isPro: false }, () => ({ rpc: async () => ({ data: 'reel', error: null }) }))
;(async () => {
  const u = await c.auth.getUser(); eq('user', u.data.user.id, 'u1')
  const r = await c.from('transactions').select('*').eq('buyer_id', 'u1').order('created_at', { ascending: false }).limit(5)
  eq('lecture', r.data, [{ id: 1 }])
  eq('appel serveur', calls.length, 1)
  eq('corps', JSON.parse(calls[0][2]).calls.map((x: any) => x[0]), ['select', 'eq', 'order', 'limit'])
  const w = await c.from('transactions').update({ status: 'x' }).eq('id', 'a'); eq('update refusé', !!w.error, true)
  const w2 = await c.from('messages').insert({ body: 'a' }); eq('insert refusé', !!w2.error, true)
  const w3 = await c.from('transactions').select('*').insert({}); eq('insert après select refusé', !!w3.error, true)
  eq('aucun appel réseau pour les écritures', calls.length, 1)
  eq('rpc écriture refusée', !!(await c.rpc('cancel_booking', {})).error, true)
  eq('is_admin faux', (await c.rpc('is_admin')).data, false)
  eq('rpc lecture ok', (await c.rpc('transaction_counterparts', {})).data, 'reel')
  eq('upload refusé', !!(await c.storage.from('x').upload('a', 'b')).error, true)
  const f = await fetch('/api/disputes/apply', { method: 'POST' }); eq('POST /api bloqué', f.status, 403)
  const n = calls.length; await fetch('/api/admin/voir-comme/lire', { method: 'POST', body: '{}' }); eq('lecture voir-comme passe', calls.length, n + 1)
  await fetch('/api/x'); eq('GET passe', calls.length, n + 2)
  // Paris
  eq('début jour hiver', parisDayStartIso('2026-12-15'), '2026-12-14T23:00:00.000Z')
  eq('début jour été', parisDayStartIso('2026-07-01'), '2026-06-30T22:00:00.000Z')
  eq('jour suivant', parisNextDayStartIso('2026-12-15'), '2026-12-15T23:00:00.000Z')
  eq('changement d\'heure', parisDayStartIso('2026-03-29'), '2026-03-28T23:00:00.000Z')
  eq('fmt Paris', fmtParis('2026-12-15T23:30:00Z'), '16/12/2026 00:30')
  console.log(`${ok} OK, ${ko} KO`)
})()
