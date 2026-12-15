"use client"
import { useCallback, useEffect, useState } from 'react'
import { useParams } from 'next/navigation'
import FicheLigne, { valeur, type Row } from '@/components/admin/FicheLigne'
import { fmtParis } from '@/lib/parisTime'

// Fiche compte complète pour l'assistance (Romain, 15/12) : tout l'historique d'une personne, dates et heures
// de Paris, année comprise. Lecture seule. Chaque ouverture est journalisée (admin_access_log, migration 082).
// Volontairement NON affichés, en attente d'une décision de Romain : notes privées d'un pro sur un client,
// comptes de paiement, avances immédiates, journal d'e-mails.
const ONGLETS = [
  ['profil', 'Profil'], ['missions', 'Missions et annonces'], ['pieces', 'Pièces'], ['factures', 'Factures'], ['paiements', 'Paiements'],
  ['litiges', 'Litiges'], ['messages', 'Messages'], ['support', 'Support'], ['avis', 'Avis'], ['navigation', 'Navigation'],
] as const
type Onglet = typeof ONGLETS[number][0]

const C = { navy: '#123644', mute: '#4E6470', line: '#E3EAE8' }
const nomDe = (p: Row) => (p.full_name as string) || [p.first_name, p.last_name].filter(Boolean).join(' ') || 'Sans nom'

function Etat({ r, vide }: { r: { rows?: unknown; error?: string } | undefined; vide: string }) {
  if (!r) return <p style={{ fontSize: 15, color: C.mute }}>Chargement…</p>
  if (r.error) return <p style={{ fontSize: 15, color: '#B42318' }}>Non lisible : {r.error}</p>
  if (!Array.isArray(r.rows) || r.rows.length === 0) return <p style={{ fontSize: 15, color: C.mute }}>{vide}</p>
  return null
}
const lignes = (r: { rows?: unknown } | undefined): Row[] => (r && Array.isArray(r.rows) ? (r.rows as Row[]) : [])

export default function FicheCompte() {
  const { id } = useParams<{ id: string }>()
  const [onglet, setOnglet] = useState<Onglet>('profil')
  const [data, setData] = useState<Record<string, any>>({})
  const [err, setErr] = useState('')

  const charge = useCallback(async (section: string) => {
    try {
      const r = await fetch(`/api/admin/compte/${id}?section=${section}`)
      const j = await r.json().catch(() => ({}))
      if (!r.ok) { if (section === 'profil') setErr(j.error || 'Ouverture refusée.'); return }
      setData(d => ({ ...d, [section]: j }))
    } catch { if (section === 'profil') setErr('Réseau indisponible.') }
  }, [id])

  useEffect(() => { charge('profil') }, [charge])
  useEffect(() => { if (onglet !== 'navigation' && onglet !== 'profil' && !data[onglet]) charge(onglet) }, [onglet, data, charge])

  const p = data.profil
  return (
    <div style={{ minHeight: '100vh', background: '#F3F6F5', fontFamily: 'Inter, sans-serif', color: C.navy }}>
      <div style={{ padding: '16px', maxWidth: 760, margin: '0 auto' }}>
        <a href="/admin" style={{ display: 'inline-flex', alignItems: 'center', minHeight: 44, fontSize: 15, fontWeight: 700, color: C.mute, textDecoration: 'none' }}>← Retour à l’admin</a>
        {err && <p role="alert" style={{ fontSize: 15, color: '#B42318', fontWeight: 600 }}>{err}</p>}
        {!err && !p && <p style={{ fontSize: 15 }}>Chargement…</p>}
        {p && (
          <>
            <h1 style={{ fontFamily: 'Quicksand, sans-serif', fontSize: 22, margin: '4px 0' }}>{nomDe(p.profil)}</h1>
            <p style={{ fontSize: 15, color: C.mute, margin: 0 }}>{p.prestataire ? 'Client et prestataire' : 'Client'} · {p.auth?.email || 'e-mail non lu'}</p>
            <a href={`/admin/voir-comme/${id}`} style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', minHeight: 48, marginTop: 12, padding: '0 18px', borderRadius: 999, background: C.navy, color: '#fff', fontWeight: 700, fontSize: 15, textDecoration: 'none' }}>Voir comme (lecture seule)</a>
          </>
        )}
        <div role="tablist" style={{ display: 'flex', gap: 8, overflowX: 'auto', margin: '16px -16px 0', padding: '0 16px 8px' }}>
          {ONGLETS.map(([k, label]) => (
            <button key={k} role="tab" aria-selected={onglet === k} onClick={() => setOnglet(k)}
              style={{ flex: 'none', minHeight: 44, padding: '0 14px', borderRadius: 999, border: `1px solid ${C.navy}`, background: onglet === k ? C.navy : '#fff', color: onglet === k ? '#fff' : C.navy, fontWeight: 700, fontSize: 15, cursor: 'pointer' }}>{label}</button>
          ))}
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginTop: 8 }}>
          {onglet === 'profil' && p && <Profil p={p} />}
          {onglet === 'missions' && <Missions d={data.missions} />}
          {onglet === 'pieces' && <Pieces d={data.pieces} />}
          {onglet === 'factures' && <><Etat r={data.factures} vide="Aucune facture." />{lignes(data.factures).map(r => <FicheLigne key={String(r.id)} row={r} titre={`Facture ${r.number ?? r.reference ?? String(r.id).slice(0, 8)}`} cles={['kind', 'total_cents', 'status', 'created_at', 'transaction_id']} />)}</>}
          {onglet === 'paiements' && <><Etat r={data.paiements} vide="Aucun paiement." />{lignes(data.paiements).map(r => <FicheLigne key={String(r.id)} row={r} titre={`${r.kind ?? 'Paiement'} · ${valeur('amount_cents', r.amount_cents)}`} cles={['status', 'provider', 'created_at', 'transaction_id']} />)}</>}
          {onglet === 'litiges' && <><Etat r={data.litiges} vide="Aucun litige." />{lignes(data.litiges).map(r => <FicheLigne key={String(r.id)} row={r} titre={`Litige · ${r.status ?? ''}`} cles={['reason', 'status', 'created_at', 'resolved_at', 'transaction_id']} lien={{ href: `/litiges/${r.id}`, texte: 'Ouvrir le dossier (deux côtés, décision)' }} />)}</>}
          {onglet === 'messages' && <><Etat r={data.messages} vide="Aucun message de mission." />{lignes(data.messages).map(r => <FicheLigne key={String(r.id)} row={r} titre={fmtParis(r.created_at as string)} cles={['sender_id', 'body', 'kind', 'transaction_id']} />)}</>}
          {onglet === 'support' && <><Etat r={data.support} vide="Aucun message de support." />{lignes(data.support).map(r => <FicheLigne key={String(r.id)} row={r} titre={`${r.sender_is_admin ? 'PING' : 'La personne'} · ${fmtParis(r.created_at as string)}`} cles={['body']} />)}</>}
          {onglet === 'avis' && <Avis d={data.avis} />}
          {onglet === 'navigation' && <Navigation userId={id} />}
        </div>
        <p style={{ fontSize: 15, color: C.mute, marginTop: 24 }}>Non affiché, en attente d’une décision : notes privées d’un prestataire sur un client, comptes de paiement, avances immédiates, journal d’e-mails.</p>
      </div>
    </div>
  )
}

function Profil({ p }: { p: any }) {
  const pr: Row = p.profil
  return (
    <>
      <FicheLigne row={pr} titre="Profil et coordonnées" cles={['full_name', 'first_name', 'last_name', 'phone_enc', 'address', 'city', 'is_pro', 'created_at']} />
      {p.auth && <FicheLigne row={{ email: p.auth.email, inscrit_le: p.auth.created_at, derniere_connexion: p.auth.last_sign_in_at, e_mail_confirme: p.auth.confirmed }} titre="Inscription et connexion" cles={['email', 'inscrit_le', 'derniere_connexion', 'e_mail_confirme']} />}
      {p.prestataire && <FicheLigne row={p.prestataire} titre="Fiche prestataire" cles={['trade', 'pricing_type', 'base_price_cents', 'hourly_rate_cents', 'is_active', 'rating', 'created_at']} />}
      <h2 style={{ fontSize: 17, margin: '12px 0 0' }}>Parrainage</h2>
      <Etat r={p.parrainage} vide="Aucun parrainage." />
      {lignes(p.parrainage).map((r: Row, i: number) => <FicheLigne key={i} row={r} titre={`Parrainage · ${fmtParis(r.created_at as string)}`} cles={['referrer_id', 'referred_id', 'created_at']} />)}
      <h2 style={{ fontSize: 17, margin: '12px 0 0' }}>Historique de connexion</h2>
      <Etat r={p.connexions} vide="Aucune connexion journalisée (journal depuis le 24/08)." />
      <div style={{ background: '#fff', borderRadius: 14, border: `1px solid ${C.line}`, padding: '4px 16px' }}>
        {lignes(p.connexions).map((r: Row, i: number) => <div key={i} style={{ minHeight: 44, display: 'flex', alignItems: 'center', fontSize: 15 }}>{fmtParis((r.at as string) || (r.created_at as string))}</div>)}
      </div>
    </>
  )
}

function Missions({ d }: { d: any }) {
  if (!d) return <p style={{ fontSize: 15 }}>Chargement…</p>
  return (
    <>
      <h2 style={{ fontSize: 17, margin: '4px 0 0' }}>Missions</h2>
      <Etat r={d.missions} vide="Aucune mission." />
      {lignes(d.missions).map(r => <FicheLigne key={String(r.id)} row={r} titre={`${(r.requests as Row | null)?.title ?? (r.requests as Row | null)?.category ?? 'Mission'} · ${r.status}`} cles={['status', 'scheduled_at', 'completed_at', 'subtotal_cents', 'total_charged_cents', 'payment_status', 'created_at']} />)}
      <h2 style={{ fontSize: 17, margin: '12px 0 0' }}>Annonces (demandes)</h2>
      <Etat r={d.annonces} vide="Aucune annonce." />
      {lignes(d.annonces).map(r => <FicheLigne key={String(r.id)} row={r} titre={`${r.title ?? r.category ?? 'Annonce'} · ${r.status}`} cles={['category', 'status', 'description', 'created_at']} />)}
    </>
  )
}

function Pieces({ d }: { d: any }) {
  const [urls, setUrls] = useState<Record<string, string>>({})
  async function voir(r: Row) {
    const path = r.storage_path as string
    const rep = await fetch('/api/admin/voir-comme/fichier', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ bucket: 'documents', paths: [path] }) })
    const j = await rep.json().catch(() => ({}))
    const u = j.urls?.[0]
    if (u) { setUrls(x => ({ ...x, [String(r.id)]: u })); window.open(u, '_blank', 'noopener') }
  }
  if (!d) return <p style={{ fontSize: 15 }}>Chargement…</p>
  return (
    <>
      <Etat r={d} vide="Aucune pièce déposée." />
      {lignes(d).map(r => (
        <FicheLigne key={String(r.id)} row={r} titre={`${r.kind} · ${r.status}`} cles={['kind', 'status', 'expires_at', 'reject_reason', 'created_at']}
          extra={r.storage_path ? <button type="button" onClick={() => voir(r)} style={{ minHeight: 44, marginTop: 8, padding: '0 16px', borderRadius: 999, border: `1px solid ${C.navy}`, background: '#fff', fontWeight: 700, fontSize: 15, cursor: 'pointer', color: C.navy }}>{urls[String(r.id)] ? 'Rouvrir la pièce' : 'Voir la pièce'}</button> : undefined} />
      ))}
    </>
  )
}

function Avis({ d }: { d: any }) {
  if (!d) return <p style={{ fontSize: 15 }}>Chargement…</p>
  return (
    <>
      <Etat r={d.avis} vide="Aucun avis (sur un prestataire)." />
      {lignes(d.avis).map(r => <FicheLigne key={String(r.id)} row={r} titre={`Avis · ${r.stars ?? ''} / 5`} cles={['stars', 'comment', 'rater_id', 'ratee_id', 'created_at']} />)}
      <Etat r={d.avisClients} vide="Aucun avis sur un client." />
      {lignes(d.avisClients).map(r => <FicheLigne key={String(r.id)} row={r} titre={`Avis client · ${r.stars ?? ''} / 5`} cles={['stars', 'comment', 'rater_id', 'ratee_id', 'created_at']} />)}
    </>
  )
}

// Navigation page par page : filtre par jour de Paris, « Charger plus » (plus de limite silencieuse).
function Navigation({ userId }: { userId: string }) {
  const [du, setDu] = useState('')
  const [au, setAu] = useState('')
  const [rows, setRows] = useState<Row[]>([])
  const [next, setNext] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [fait, setFait] = useState(false)
  const charge = useCallback(async (avant?: string | null, reset?: boolean) => {
    setBusy(true); setErr('')
    const q = new URLSearchParams({ user: userId, limite: '200' })
    if (du) q.set('du', du); if (au) q.set('au', au); if (avant) q.set('avant', avant)
    const r = await fetch('/api/admin/evenements?' + q.toString()).catch(() => null)
    const j = r ? await r.json().catch(() => ({})) : {}
    setBusy(false); setFait(true)
    if (!r || !r.ok) { setErr(j.error || 'Lecture impossible.'); return }
    setRows(x => (reset ? j.rows : [...x, ...j.rows])); setNext(j.next)
  }, [userId, du, au])
  useEffect(() => { charge(null, true) /* eslint-disable-next-line */ }, [userId])
  const champ: React.CSSProperties = { minHeight: 44, padding: '0 10px', fontSize: 15, borderRadius: 10, border: `1px solid ${C.line}`, background: '#fff', color: C.navy }
  return (
    <>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
        <label style={{ fontSize: 15 }}>Du <input type="date" value={du} onChange={e => setDu(e.target.value)} style={champ} /></label>
        <label style={{ fontSize: 15 }}>au <input type="date" value={au} onChange={e => setAu(e.target.value)} style={champ} /></label>
        <button type="button" onClick={() => charge(null, true)} style={{ ...champ, background: C.navy, color: '#fff', fontWeight: 700, cursor: 'pointer' }}>Filtrer</button>
      </div>
      <p style={{ fontSize: 15, color: C.mute, margin: 0 }}>Jours et heures de Paris. {rows.length} événement{rows.length > 1 ? 's' : ''} affiché{rows.length > 1 ? 's' : ''}.</p>
      {err && <p role="alert" style={{ fontSize: 15, color: '#B42318' }}>{err}</p>}
      {fait && !err && rows.length === 0 && <p style={{ fontSize: 15, color: C.mute }}>Aucun événement sur cette période.</p>}
      <div style={{ background: '#fff', borderRadius: 14, border: `1px solid ${C.line}`, padding: '4px 16px' }}>
        {rows.map(r => (
          <div key={String(r.id)} style={{ minHeight: 44, padding: '8px 0', borderBottom: `1px solid ${C.line}`, fontSize: 15, overflowWrap: 'anywhere' }}>
            <div style={{ color: C.mute }}>{fmtParis(r.created_at as string)}</div>
            <div>{r.event_type === 'page_view' ? (r.path as string) || '/' : `${r.event_type}${r.path ? ' · ' + r.path : ''}`}</div>
          </div>
        ))}
      </div>
      {next && <button type="button" disabled={busy} onClick={() => charge(next)} style={{ ...champ, fontWeight: 700, cursor: 'pointer' }}>{busy ? 'Chargement…' : 'Charger plus ancien'}</button>}
    </>
  )
}
