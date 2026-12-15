"use client"
// Mes matchs (PING Matching, 11/12/2026) : critères simples, 3 fiches à voir au plus, garder ou passer.
import Avatar from '@/components/Avatar'
import { useAvatars } from '@/lib/avatars'
import { useCallback, useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import NavDrawer from '@/components/NavDrawer'
import StepCard, { STEP_ICON } from '@/components/StepCard'
import { TRADES } from '@/lib/trades'
import { useCatalog } from '@/lib/catalog'
import { RADII_M, radiusLabel, DEFAULT_RADIUS_M } from '@/lib/proximity'
import { sessionUserId } from '@/lib/screenCache'
import { createClient } from '@/lib/supabase/client'
import { fetchCriteria, saveCriteria, fetchMatches, setMatch, runPingMatch, matchPrice, fetchMatchHistory, fetchZones, clearZones, MAX_MATCHES_SHOWN, type MatchCard, type MatchCriteria, type MatchHistory } from '@/lib/matching'

const INK = '#123644', SLATE = '#4E6470', TEAL = '#0B8374', LINE = '#E7EDEB'
const card = { background: '#fff', border: `1px solid ${LINE}`, borderRadius: 20, padding: 16, marginBottom: 16 } as const
const btn = (kind: 'main' | 'ghost') => ({ flex: 1, minHeight: 56, borderRadius: 16, fontWeight: 700, fontSize: 17, cursor: 'pointer', border: kind === 'main' ? 'none' : `1.5px solid ${LINE}`, background: kind === 'main' ? TEAL : '#fff', color: kind === 'main' ? '#fff' : INK }) as const
// Curseur de rayon : piste de 12 px, poignée de 36 px, partie choisie en vert.
const RANGE_CSS = `.mt-range{-webkit-appearance:none;appearance:none;display:block;width:100%;height:56px;margin:4px 0 0;background:transparent;cursor:pointer}.mt-range::-webkit-slider-runnable-track{height:12px;border-radius:999px;background:linear-gradient(90deg,#0B8374 var(--p),#DCE5E3 var(--p))}.mt-range::-webkit-slider-thumb{-webkit-appearance:none;box-sizing:border-box;width:40px;height:40px;margin-top:-14px;border-radius:50%;background:#0B8374;border:5px solid #fff;box-shadow:0 1px 8px rgba(18,54,68,.35)}.mt-range::-moz-range-track{height:12px;border-radius:999px;background:linear-gradient(90deg,#0B8374 var(--p),#DCE5E3 var(--p))}.mt-range::-moz-range-thumb{box-sizing:border-box;width:40px;height:40px;border-radius:50%;background:#0B8374;border:5px solid #fff;box-shadow:0 1px 8px rgba(18,54,68,.35)}.mt-range:focus-visible{outline:3px solid #12B39C;outline-offset:2px;border-radius:12px}`
const chip = (on: boolean) => ({ minHeight: 56, padding: '0 18px', borderRadius: 16, fontWeight: 700, fontSize: 16, cursor: 'pointer', border: `1.5px solid ${on ? TEAL : LINE}`, background: on ? TEAL : '#fff', color: on ? '#fff' : INK }) as const

export default function MatchsPage() {
  const router = useRouter()
  const catalog = useCatalog()
  const [loading, setLoading] = useState(true)
  const [crit, setCrit] = useState<MatchCriteria>({ trades: [], radius_m: DEFAULT_RADIUS_M, max_price_cents: null, active: true, keep_zone: true })
  const [hasCrit, setHasCrit] = useState(false)
  const [edit, setEdit] = useState(false)
  const [rows, setRows] = useState<MatchCard[]>([])
  const [tab, setTab] = useState<'voir' | 'garde' | 'histo'>('voir')
  const [histo, setHisto] = useState<MatchHistory[]>([])
  const [zones, setZones] = useState<{ id: string; place: string | null; created_at: string }[]>([])
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState(false)

  const reload = useCallback(async () => { const [m, h, z] = await Promise.all([fetchMatches(), fetchMatchHistory(), fetchZones()]); setRows(m); setHisto(h); setZones(z) }, [])
  useEffect(() => {
    (async () => {
      const uid = await sessionUserId(createClient())
      if (!uid) { router.push('/auth/login?next=/client/matchs'); return }
      const c = await fetchCriteria()
      if (c) { setCrit(c); setHasCrit(true) } else setEdit(true)
      if (c) setCrit({ ...c, keep_zone: c.keep_zone !== false })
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
  const photos = useAvatars(rows.map(r => r.provider_id)) // photo de profil (13/12, Romain)
  const nVoir = rows.filter(r => r.status === 'voir').length, nGarde = rows.filter(r => r.status === 'garde').length

  return (
    <div style={{ minHeight: '100vh', background: '#F3F6F5', fontFamily: 'Inter, sans-serif', paddingBottom: 90, color: INK }}>
      <div style={{ padding: '14px 16px', background: INK, display: 'flex', alignItems: 'center', gap: 12 }}>
        <NavDrawer />
        <span style={{ fontFamily: 'Quicksand, sans-serif', fontWeight: 700, fontSize: 17, color: '#fff' }}>Mes matchs</span>
      </div>
      <div style={{ padding: 16, maxWidth: 560, margin: '0 auto' }}>
        {loading ? <p style={{ textAlign: 'center', padding: 40, color: SLATE, fontWeight: 600 }}>Chargement…</p> : <>
          {/* Critères : une carte par étape, grosses pastilles (15/12/2026, Romain : « visuellement dégueulasse, on ne voit rien »). */}
          {!edit ? (
            <div style={card} data-match-criteria>
              <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                <span style={{ flex: 'none', width: 48, height: 48, borderRadius: 16, background: crit.active ? '#EAF3F1' : '#EEF3F2', display: 'grid', placeItems: 'center' }}>
                  <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke={crit.active ? TEAL : SLATE} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{STEP_ICON.radar}</svg>
                </span>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <b style={{ display: 'block', fontSize: 18, fontFamily: 'Quicksand, sans-serif' }}>{crit.active ? 'PING Matching actif' : 'PING Matching en pause'}</b>
                  <span style={{ display: 'block', fontSize: 15, color: SLATE, lineHeight: 1.45, overflowWrap: 'anywhere' }}>{crit.trades.length ? crit.trades.map(lab).join(', ') : 'Tous les services'} · {radiusLabel(crit.radius_m)}{crit.max_price_cents ? ` · ${crit.max_price_cents / 100} € max` : ''}</span>
                </div>
                <button type="button" onClick={() => setEdit(true)} style={{ ...chip(false), flex: 'none' }}>Modifier</button>
              </div>
            </div>
          ) : (
            <div data-match-criteria>
              <style>{RANGE_CSS}</style>
              <StepCard n={1} title="Quel service ?" icon={STEP_ICON.svc} sub="PING vous présente les prestataires qui correspondent, trois fiches au plus à la fois.">
                <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                  <button type="button" style={chip(crit.trades.length === 0)} aria-pressed={crit.trades.length === 0} onClick={() => setCrit(c => ({ ...c, trades: [] }))}>Tous</button>
                  {catalog.visible.map(s => <button key={s.key} type="button" style={chip(crit.trades.includes(s.key))} aria-pressed={crit.trades.includes(s.key)} onClick={() => toggleTrade(s.key)}>{s.label}</button>)}
                </div>
              </StepCard>
              <StepCard n={2} title="Quel prix ?" icon={STEP_ICON.euro} sub="Facultatif : laissez vide pour ne pas limiter.">
                <label style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <input inputMode="numeric" aria-label="Prix maximum en euros" placeholder="Prix maximum" value={crit.max_price_cents ? String(crit.max_price_cents / 100) : ''} onChange={e => { const n = Math.round(Number(e.target.value.replace(',', '.')) * 100); setCrit(c => ({ ...c, max_price_cents: n > 0 ? n : null })) }}
                    style={{ flex: 1, minWidth: 0, minHeight: 56, borderRadius: 14, border: `1.5px solid ${LINE}`, padding: '0 14px', fontSize: 20, fontWeight: 700, boxSizing: 'border-box', color: INK }} />
                  <b style={{ fontSize: 24, fontFamily: 'Quicksand, sans-serif' }}>€</b>
                </label>
              </StepCard>
              <StepCard n={3} title="Jusqu’où ?" icon={STEP_ICON.pin} sub="Autour de vous, de 5 m à 10 km.">
                <div style={{ textAlign: 'center', fontFamily: 'Quicksand, sans-serif', fontWeight: 700, fontSize: 34, lineHeight: 1.2, color: INK }} data-testid="rayon-valeur">{radiusLabel(crit.radius_m)}</div>
                <input className="mt-range" type="range" min={0} max={RADII_M.length - 1} step={1} value={idx} aria-label="Rayon du matching" aria-valuetext={radiusLabel(crit.radius_m)}
                  onChange={e => setCrit(c => ({ ...c, radius_m: RADII_M[Number(e.target.value)] }))} style={{ ['--p' as any]: `${(idx / (RADII_M.length - 1)) * 100}%` }} />
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 15, color: SLATE, fontWeight: 600 }}><span>{radiusLabel(RADII_M[0])}</span><span>{radiusLabel(RADII_M[RADII_M.length - 1])}</span></div>
              </StepCard>
              <StepCard n={4} title="Être prévenu" icon={STEP_ICON.bell}>
                {([['active', 'Recevoir des fiches', 'À chaque PING, à l’ouverture de la carte.'], ['keep_zone', 'Garder mes zones 30 jours', 'PING cherche aussi autour des endroits où vous l’avez activé, application fermée.']] as const).map(([k, t, d]) => {
                  const on = !!crit[k]
                  return (
                    <button key={k} type="button" role="switch" aria-checked={on} onClick={() => setCrit(c => ({ ...c, [k]: !c[k] }))} style={{ display: 'flex', alignItems: 'center', gap: 14, width: '100%', minHeight: 64, border: 'none', background: 'none', padding: '6px 0', textAlign: 'left', cursor: 'pointer', color: INK, fontFamily: 'inherit' }}>
                      <span style={{ width: 58, height: 34, borderRadius: 999, background: on ? TEAL : '#C9D5D2', position: 'relative', flex: 'none' }}><span style={{ position: 'absolute', top: 4, left: on ? 28 : 4, width: 26, height: 26, borderRadius: '50%', background: '#fff', transition: 'left .15s' }} /></span>
                      <span style={{ fontSize: 16, lineHeight: 1.4 }}><b style={{ display: 'block', fontSize: 17 }}>{t}</b><span style={{ color: SLATE, fontSize: 15 }}>{d}</span></span>
                    </button>
                  )
                })}
              </StepCard>
              <div style={{ display: 'flex', gap: 12, marginBottom: 12 }}>
                {hasCrit && <button type="button" style={btn('ghost')} onClick={() => setEdit(false)}>Annuler</button>}
                <button type="button" style={btn('main')} disabled={busy} onClick={save}>{busy ? 'Enregistrement…' : 'Enregistrer'}</button>
              </div>
            </div>
          )}

          {hasCrit && !edit && <>
            <div style={{ display: 'flex', gap: 8, marginBottom: 12 }}>
              <button type="button" style={{ ...chip(tab === 'voir'), flex: 1 }} aria-pressed={tab === 'voir'} onClick={() => setTab('voir')}>À voir ({nVoir})</button>
              <button type="button" style={{ ...chip(tab === 'garde'), flex: 1 }} aria-pressed={tab === 'garde'} onClick={() => setTab('garde')}>Gardées ({nGarde})</button>
              <button type="button" style={{ ...chip(tab === 'histo'), flex: 1 }} aria-pressed={tab === 'histo'} onClick={() => setTab('histo')}>Historique</button>
            </div>
            {msg && <p role="status" style={{ fontSize: 15, fontWeight: 700, color: TEAL, margin: '0 0 10px' }}>{msg}</p>}
            {tab === 'histo' && (
              <div data-match-history>
                {histo.length === 0 && <div style={{ ...card, textAlign: 'center', padding: 24 }}><b style={{ display: 'block', fontSize: 16 }}>Aucun match pour l’instant</b><span style={{ fontSize: 15, color: SLATE }}>Vos rencontres des 30 derniers jours s’afficheront ici, avec le lieu et la date.</span></div>}
                {histo.map(h => {
                  const name = h.full_name?.trim() || lab(h.trade)
                  return (
                    <button key={h.match_id} type="button" onClick={() => router.push(`/pro/${h.provider_id}`)} style={{ ...card, display: 'flex', alignItems: 'center', gap: 12, width: '100%', minHeight: 64, textAlign: 'left', cursor: 'pointer', color: INK }}>
                      <span style={{ flex: 1, minWidth: 0 }}>
                        <b style={{ display: 'block', fontSize: 16 }}>{name} · {lab(h.trade)}</b>
                        <span style={{ display: 'block', fontSize: 15, color: SLATE }}>{h.place || 'Dans votre zone'} · {new Date(h.created_at).toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short' })}</span>
                      </span>
                      <span style={{ flex: 'none', fontSize: 15, fontWeight: 700, borderRadius: 999, padding: '6px 12px', background: h.status === 'garde' ? 'rgba(18,179,156,.14)' : h.status === 'voir' ? 'rgba(242,169,59,.18)' : '#EEF3F2', color: h.status === 'garde' ? '#097A6C' : h.status === 'voir' ? '#8A6520' : SLATE }}>{h.status === 'garde' ? 'Gardée' : h.status === 'voir' ? 'À voir' : 'Passée'}</span>
                    </button>
                  )
                })}
                <div style={card}>
                  <b style={{ display: 'block', fontSize: 16 }}>Mes zones de PING ({zones.length})</b>
                  <span style={{ display: 'block', fontSize: 15, color: SLATE, margin: '2px 0 8px' }}>{zones.length ? zones.slice(0, 6).map(z => `${z.place || 'Zone'} (${new Date(z.created_at).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })})`).join(' · ') : crit.keep_zone ? 'Aucune zone gardée pour l’instant.' : 'La conservation des zones est coupée.'}</span>
                  <span style={{ display: 'block', fontSize: 15, color: SLATE, marginBottom: 8 }}>Gardées 30 jours, arrondies à environ 100 m, visibles de vous seul.</span>
                  {zones.length > 0 && <button type="button" style={{ ...btn('ghost'), width: '100%' }} onClick={async () => { if (await clearZones()) { setMsg('Zones effacées'); await reload() } }}>Effacer mes zones</button>}
                </div>
              </div>
            )}
            {tab !== 'histo' && shown.length === 0 && (
              <div style={{ ...card, textAlign: 'center', padding: 24 }}>
                <b style={{ display: 'block', fontSize: 16 }}>{tab === 'voir' ? 'Aucune fiche à voir' : 'Aucune fiche gardée'}</b>
                <span style={{ fontSize: 15, color: SLATE }}>{tab === 'voir' ? 'Activez votre PING : les prestataires de votre zone arrivent ici.' : 'Touchez « Garder » sur une fiche pour la retrouver ici.'}</span>
              </div>
            )}
            {tab !== 'histo' && shown.map(m => {
              const name = m.full_name?.trim() || lab(m.trade)
              const bg = m.avatar_hue != null ? `hsl(${m.avatar_hue}, 55%, 42%)` : '#0B8374'
              const r = Number(m.rating) || 0
              return (
                <div key={m.match_id} style={card} data-match-card={m.status}>
                  <button type="button" onClick={() => router.push(`/pro/${m.provider_id}`)} aria-label={`Voir la fiche de ${name}`} style={{ display: 'flex', alignItems: 'center', gap: 12, width: '100%', minHeight: 64, border: 'none', background: 'none', padding: 0, textAlign: 'left', cursor: 'pointer', color: INK }}>
                    <Avatar url={photos[m.provider_id]} name={name} size={56} bg={bg} style={{ fontFamily: 'Quicksand, sans-serif' }} />
                    <span style={{ flex: 1, minWidth: 0 }}>
                      <b style={{ display: 'block', fontFamily: 'Quicksand, sans-serif', fontSize: 17 }}>{name}</b>
                      <span style={{ display: 'block', fontSize: 15, color: SLATE }}>{lab(m.trade)} · dans votre zone</span>
                      <span style={{ display: 'block', fontSize: 15 }}>{m.reviews_count > 0 ? <><span style={{ color: '#F2A93B' }}>{'★'.repeat(Math.round(r))}{'☆'.repeat(5 - Math.round(r))}</span> <b>{String(r.toFixed(1)).replace('.', ',')}</b> ({m.reviews_count} avis)</> : <b>Nouveau</b>}{m.done_count > 0 ? ` · ${m.done_count} transaction${m.done_count > 1 ? 's' : ''} réalisée${m.done_count > 1 ? 's' : ''}` : ''}</span>
                    </span>
                    <span style={{ flex: 'none', textAlign: 'right' }}><b style={{ display: 'block', fontFamily: 'Quicksand, sans-serif', fontSize: 17 }}>{matchPrice(m)}</b><span style={{ fontSize: 15, fontWeight: 700, color: TEAL }}>Voir ›</span></span>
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
            <p style={{ fontSize: 15, color: SLATE, lineHeight: 1.5, marginTop: 14 }}>Le matching se fait chez PING, en continu : ni vous ni le prestataire ne voyez la position de l’autre. Une fiche passée peut vous être présentée de nouveau plus tard.</p>
          </>}
        </>}
      </div>
    </div>
  )
}
