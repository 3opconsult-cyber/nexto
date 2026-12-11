"use client"
// Mes matchs (PING Matching, 11/12/2026) : critères simples, 3 fiches à voir au plus, garder ou passer.
import { useCallback, useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import NavDrawer from '@/components/NavDrawer'
import { TRADES } from '@/lib/trades'
import { useCatalog } from '@/lib/catalog'
import { RADII_M, radiusLabel, DEFAULT_RADIUS_M } from '@/lib/proximity'
import { sessionUserId } from '@/lib/screenCache'
import { createClient } from '@/lib/supabase/client'
import { fetchCriteria, saveCriteria, fetchMatches, setMatch, runPingMatch, matchPrice, MAX_MATCHES_SHOWN, type MatchCard, type MatchCriteria } from '@/lib/matching'

const INK = '#123644', SLATE = '#4E6470', TEAL = '#0B8374', LINE = '#E7EDEB'
const card = { background: '#fff', border: `1px solid ${LINE}`, borderRadius: 16, padding: 14, marginBottom: 12 } as const
const btn = (kind: 'main' | 'ghost') => ({ flex: 1, minHeight: 48, borderRadius: 14, fontWeight: 700, fontSize: 16, cursor: 'pointer', border: kind === 'main' ? 'none' : `1.5px solid ${LINE}`, background: kind === 'main' ? TEAL : '#fff', color: kind === 'main' ? '#fff' : INK }) as const
const chip = (on: boolean) => ({ minHeight: 44, padding: '0 14px', borderRadius: 999, fontWeight: 700, fontSize: 15, cursor: 'pointer', border: `1.5px solid ${on ? TEAL : LINE}`, background: on ? TEAL : '#fff', color: on ? '#fff' : INK }) as const

export default function MatchsPage() {
  const router = useRouter()
  const catalog = useCatalog()
  const [loading, setLoading] = useState(true)
  const [crit, setCrit] = useState<MatchCriteria>({ trades: [], radius_m: DEFAULT_RADIUS_M, max_price_cents: null, active: true })
  const [hasCrit, setHasCrit] = useState(false)
  const [edit, setEdit] = useState(false)
  const [rows, setRows] = useState<MatchCard[]>([])
  const [tab, setTab] = useState<'voir' | 'garde'>('voir')
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState(false)

  const reload = useCallback(async () => { setRows(await fetchMatches()) }, [])
  useEffect(() => {
    (async () => {
      const uid = await sessionUserId(createClient())
      if (!uid) { router.push('/auth/login?next=/client/matchs'); return }
      const c = await fetchCriteria()
      if (c) { setCrit(c); setHasCrit(true) } else setEdit(true)
      if (c?.active) await runPingMatch()
      await reload(); setLoading(false)
    })()
  }, [router, reload])

  async function save() {
    setBusy(true)
    const ok = await saveCriteria(crit)
    if (ok) { setHasCrit(true); setEdit(false); const n = crit.active ? await runPingMatch() : 0; await reload(); setMsg(n > 0 ? `${n} fiche${n > 1 ? 's' : ''} reçue${n > 1 ? 's' : ''}` : 'Critères enregistrés') }
    else setMsg('Enregistrement impossible : vérifiez le réseau.')
    setBusy(false)
  }
  async function ping() {
    setBusy(true)
    const n = await runPingMatch(); await reload()
    setMsg(n > 0 ? `${n} nouvelle${n > 1 ? 's' : ''} fiche${n > 1 ? 's' : ''}` : rows.filter(r => r.status === 'voir').length >= MAX_MATCHES_SHOWN ? 'Gardez ou passez une fiche pour en recevoir une autre.' : 'Personne de nouveau dans votre zone pour le moment.')
    setBusy(false)
  }
  async function act(m: MatchCard, s: 'garde' | 'passe' | 'voir') {
    if (!(await setMatch(m.match_id, s))) { setMsg('Action impossible : vérifiez le réseau.'); return }
    setMsg(s === 'garde' ? 'Fiche gardée' : s === 'passe' ? 'Fiche passée : elle pourra revenir plus tard.' : '')
    if (s === 'passe' && crit.active) await runPingMatch()
    await reload()
  }
  const toggleTrade = (k: string) => setCrit(c => ({ ...c, trades: c.trades.includes(k) ? c.trades.filter(x => x !== k) : [...c.trades, k] }))
  const lab = (k: string) => catalog.visible.find(s => s.key === k)?.label || TRADES[k] || k
  const idx = Math.max(0, RADII_M.indexOf(crit.radius_m))
  const shown = rows.filter(r => r.status === tab)
  const nVoir = rows.filter(r => r.status === 'voir').length, nGarde = rows.filter(r => r.status === 'garde').length

  return (
    <div style={{ minHeight: '100vh', background: '#F3F6F5', fontFamily: 'Inter, sans-serif', paddingBottom: 90, color: INK }}>
      <div style={{ padding: '14px 16px', background: INK, display: 'flex', alignItems: 'center', gap: 12 }}>
        <NavDrawer />
        <span style={{ fontFamily: 'Quicksand, sans-serif', fontWeight: 700, fontSize: 17, color: '#fff' }}>Mes matchs</span>
      </div>
      <div style={{ padding: 16, maxWidth: 560, margin: '0 auto' }}>
        {loading ? <p style={{ textAlign: 'center', padding: 40, color: SLATE, fontWeight: 600 }}>Chargement…</p> : <>
          {/* Critères */}
          <div style={card} data-match-criteria>
            {!edit ? (
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <b style={{ display: 'block', fontSize: 16 }}>{crit.active ? 'PING Matching actif' : 'PING Matching en pause'}</b>
                  <span style={{ fontSize: 14, color: SLATE }}>{crit.trades.length ? crit.trades.map(lab).join(', ') : 'Tous les services'} · {radiusLabel(crit.radius_m)}{crit.max_price_cents ? ` · ${crit.max_price_cents / 100} € max` : ''}</span>
                </div>
                <button type="button" onClick={() => setEdit(true)} style={{ ...chip(false), flex: 'none' }}>Modifier</button>
              </div>
            ) : (
              <>
                <b style={{ display: 'block', fontSize: 17, fontFamily: 'Quicksand, sans-serif' }}>Que cherchez-vous ?</b>
                <p style={{ fontSize: 15, color: SLATE, margin: '4px 0 10px' }}>PING vous présente les prestataires qui correspondent, autour de vous. Trois fiches au plus à la fois.</p>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  <button type="button" style={chip(crit.trades.length === 0)} aria-pressed={crit.trades.length === 0} onClick={() => setCrit(c => ({ ...c, trades: [] }))}>Tous</button>
                  {catalog.visible.map(s => <button key={s.key} type="button" style={chip(crit.trades.includes(s.key))} aria-pressed={crit.trades.includes(s.key)} onClick={() => toggleTrade(s.key)}>{s.label}</button>)}
                </div>
                <label style={{ display: 'flex', alignItems: 'center', gap: 12, marginTop: 16, minHeight: 44 }}>
                  <span style={{ fontWeight: 700, fontSize: 15 }}>Rayon</span>
                  <input type="range" min={0} max={RADII_M.length - 1} step={1} value={idx} aria-label="Rayon du matching" onChange={e => setCrit(c => ({ ...c, radius_m: RADII_M[Number(e.target.value)] }))} style={{ flex: 1, accentColor: TEAL, height: 44 }} />
                  <b style={{ minWidth: 56, textAlign: 'right' }}>{radiusLabel(crit.radius_m)}</b>
                </label>
                <label style={{ display: 'block', marginTop: 8 }}>
                  <span style={{ fontWeight: 700, fontSize: 15 }}>Prix maximum (facultatif)</span>
                  <input inputMode="numeric" placeholder="Laissez vide : pas de limite" value={crit.max_price_cents ? String(crit.max_price_cents / 100) : ''} onChange={e => { const n = Math.round(Number(e.target.value.replace(',', '.')) * 100); setCrit(c => ({ ...c, max_price_cents: n > 0 ? n : null })) }}
                    style={{ display: 'block', width: '100%', minHeight: 48, marginTop: 6, borderRadius: 12, border: `1.5px solid ${LINE}`, padding: '0 12px', fontSize: 16, boxSizing: 'border-box' }} />
                </label>
                <button type="button" onClick={() => setCrit(c => ({ ...c, active: !c.active }))} aria-pressed={crit.active} style={{ display: 'flex', alignItems: 'center', gap: 12, width: '100%', minHeight: 56, marginTop: 12, border: 'none', background: 'none', padding: 0, textAlign: 'left', cursor: 'pointer' }}>
                  <span style={{ width: 46, height: 26, borderRadius: 999, background: crit.active ? TEAL : '#DCE5E3', position: 'relative', flex: 'none' }}><span style={{ position: 'absolute', top: 3, left: crit.active ? 23 : 3, width: 20, height: 20, borderRadius: '50%', background: '#fff', transition: 'left .15s' }} /></span>
                  <span style={{ fontSize: 15 }}><b style={{ display: 'block' }}>Recevoir des fiches</b><span style={{ color: SLATE }}>À chaque PING, à l’ouverture de la carte.</span></span>
                </button>
                <div style={{ display: 'flex', gap: 10, marginTop: 12 }}>
                  {hasCrit && <button type="button" style={btn('ghost')} onClick={() => setEdit(false)}>Annuler</button>}
                  <button type="button" style={btn('main')} disabled={busy} onClick={save}>{busy ? 'Enregistrement…' : 'Enregistrer'}</button>
                </div>
              </>
            )}
          </div>

          {hasCrit && !edit && <>
            <div style={{ display: 'flex', gap: 8, marginBottom: 12 }}>
              <button type="button" style={{ ...chip(tab === 'voir'), flex: 1 }} aria-pressed={tab === 'voir'} onClick={() => setTab('voir')}>À voir ({nVoir})</button>
              <button type="button" style={{ ...chip(tab === 'garde'), flex: 1 }} aria-pressed={tab === 'garde'} onClick={() => setTab('garde')}>Gardées ({nGarde})</button>
            </div>
            {msg && <p role="status" style={{ fontSize: 15, fontWeight: 700, color: TEAL, margin: '0 0 10px' }}>{msg}</p>}
            {shown.length === 0 && (
              <div style={{ ...card, textAlign: 'center', padding: 24 }}>
                <b style={{ display: 'block', fontSize: 16 }}>{tab === 'voir' ? 'Aucune fiche à voir' : 'Aucune fiche gardée'}</b>
                <span style={{ fontSize: 15, color: SLATE }}>{tab === 'voir' ? 'Activez votre PING : les prestataires de votre zone arrivent ici.' : 'Touchez « Garder » sur une fiche pour la retrouver ici.'}</span>
              </div>
            )}
            {shown.map(m => {
              const name = m.full_name?.trim() || lab(m.trade)
              const bg = m.avatar_hue != null ? `hsl(${m.avatar_hue}, 55%, 42%)` : '#0B8374'
              const r = Number(m.rating) || 0
              return (
                <div key={m.match_id} style={card} data-match-card={m.status}>
                  <button type="button" onClick={() => router.push(`/pro/${m.provider_id}`)} aria-label={`Voir la fiche de ${name}`} style={{ display: 'flex', alignItems: 'center', gap: 12, width: '100%', minHeight: 64, border: 'none', background: 'none', padding: 0, textAlign: 'left', cursor: 'pointer', color: INK }}>
                    <span style={{ width: 48, height: 48, borderRadius: 14, flex: 'none', background: bg, color: '#fff', display: 'grid', placeItems: 'center', fontFamily: 'Quicksand, sans-serif', fontWeight: 700, fontSize: 20 }}>{name.charAt(0).toUpperCase()}</span>
                    <span style={{ flex: 1, minWidth: 0 }}>
                      <b style={{ display: 'block', fontFamily: 'Quicksand, sans-serif', fontSize: 17 }}>{name}</b>
                      <span style={{ display: 'block', fontSize: 14, color: SLATE }}>{lab(m.trade)} · dans votre zone</span>
                      <span style={{ display: 'block', fontSize: 14 }}>{m.reviews_count > 0 ? <><span style={{ color: '#F2A93B' }}>{'★'.repeat(Math.round(r))}{'☆'.repeat(5 - Math.round(r))}</span> <b>{String(r.toFixed(1)).replace('.', ',')}</b> ({m.reviews_count} avis)</> : <b>Nouveau</b>}{m.done_count > 0 ? ` · ${m.done_count} transaction${m.done_count > 1 ? 's' : ''} réalisée${m.done_count > 1 ? 's' : ''}` : ''}</span>
                    </span>
                    <span style={{ flex: 'none', textAlign: 'right' }}><b style={{ display: 'block', fontFamily: 'Quicksand, sans-serif', fontSize: 17 }}>{matchPrice(m)}</b><span style={{ fontSize: 14, fontWeight: 700, color: TEAL }}>Voir ›</span></span>
                  </button>
                  <div style={{ display: 'flex', gap: 10, marginTop: 12 }}>
                    {m.status === 'voir'
                      ? <><button type="button" style={btn('ghost')} onClick={() => act(m, 'passe')}>Passer</button><button type="button" style={btn('main')} onClick={() => act(m, 'garde')}>Garder</button></>
                      : <><button type="button" style={btn('ghost')} onClick={() => act(m, 'passe')}>Retirer</button><button type="button" style={btn('main')} onClick={() => router.push(`/pro/${m.provider_id}`)}>Voir la fiche</button></>}
                  </div>
                </div>
              )
            })}
            {tab === 'voir' && crit.active && <button type="button" style={{ ...btn('ghost'), width: '100%' }} disabled={busy} onClick={ping}>{busy ? 'Recherche…' : 'Lancer un PING'}</button>}
            <p style={{ fontSize: 14, color: SLATE, lineHeight: 1.5, marginTop: 14 }}>Le matching se fait chez PING : ni vous ni le prestataire ne voyez la position de l’autre. Une fiche passée peut vous être présentée de nouveau plus tard.</p>
          </>}
        </>}
      </div>
    </div>
  )
}
