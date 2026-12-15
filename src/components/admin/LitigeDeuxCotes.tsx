"use client"
import { useEffect, useState } from 'react'
import { fmtParis } from '@/lib/parisTime'
import { euros } from '@/components/admin/FicheLigne'

// Conciliation (assistance PING, admin seulement) : le dossier vu des DEUX côtés avec la chronologie complète,
// le fil du litige, le chat de la mission, les paiements et les photos. Lecture seule ; l'écran « Décider »
// reste celui de la page. Une pièce illisible est notée en bas (« Pièces non lues »), jamais inventée.
type Row = Record<string, any>
type Evt = { at: string; source: string; qui: string; texte: string }

export default function LitigeDeuxCotes({ disputeId }: { disputeId: string }) {
  const [d, setD] = useState<any>(null)
  const [err, setErr] = useState('')
  useEffect(() => {
    fetch(`/api/admin/litige/${disputeId}`).then(async r => {
      const j = await r.json().catch(() => ({}))
      if (!r.ok) setErr(j.error || 'Dossier illisible.'); else setD(j)
    }).catch(() => setErr('Réseau indisponible.'))
  }, [disputeId])
  if (err) return <div role="alert" style={{ padding: '12px 20px', fontSize: 15, color: '#B42318' }}>Vue assistance : {err}</div>
  if (!d) return null

  const qui = (id: string | null | undefined) => id === d.client.id ? 'Client' : id === d.pro.id ? 'Prestataire' : id ? 'PING' : 'Système'
  const evts: Evt[] = []
  const add = (at: unknown, source: string, who: string, texte: string) => { if (typeof at === 'string') evts.push({ at, source, qui: who, texte }) }
  add(d.mission.created_at, 'Mission', 'Système', 'Mission créée')
  add(d.mission.scheduled_at, 'Mission', 'Système', 'Rendez-vous prévu')
  add(d.mission.completed_at, 'Mission', 'Système', 'Mission terminée')
  add(d.litige.created_at, 'Litige', qui(d.litige.opened_by ?? d.litige.opener_id), `Litige ouvert : ${d.litige.reason ?? ''}${d.litige.description ? ' — ' + d.litige.description : ''}`)
  add(d.litige.mediation_requested_at, 'Litige', 'PING', 'Intervention de PING demandée')
  add(d.litige.decided_at, 'Litige', 'PING', `Décision PING${d.litige.decision_reason ? ' : ' + d.litige.decision_reason : ''}`)
  d.fil.forEach((m: Row) => add(m.created_at, 'Fil du litige', qui(m.sender_id), m.body))
  d.chat.forEach((m: Row) => add(m.created_at, 'Chat de la mission', qui(m.sender_id), m.body ?? ''))
  d.paiements.forEach((p: Row) => add(p.created_at, 'Paiement', 'Système', `${p.kind ?? 'paiement'} · ${euros(p.amount_cents)} · ${p.status ?? ''}`))
  d.annulations.forEach((a: Row) => add(a.created_at, 'Annulation', qui(a.cancelled_by ?? a.user_id), `Annulation ${a.reason ?? ''}`))
  d.preuves.forEach((a: Row) => add(a.created_at, 'Preuve de mission', qui(a.user_id ?? a.author_id), `Preuve : ${a.kind ?? ''}`))
  d.factures.forEach((a: Row) => add(a.created_at, 'Facture', 'Système', `Facture ${a.number ?? a.reference ?? ''} · ${euros(a.total_cents)}`))
  evts.sort((a, b) => a.at.localeCompare(b.at))

  const carte = (titre: string, c: Row, id: string) => (
    <div style={{ flex: '1 1 240px', background: '#F3F6F5', borderRadius: 14, padding: 14, fontSize: 15, color: '#123644' }}>
      <div style={{ fontWeight: 700 }}>{titre} : {c.nom}</div>
      <div style={{ color: '#4E6470', overflowWrap: 'anywhere' }}>{[c.ville, c.tel, c.email].filter(Boolean).join(' · ') || 'Coordonnées non lues'}</div>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 6 }}>
        <a href={`/admin/compte/${id}`} style={{ display: 'inline-flex', alignItems: 'center', minHeight: 44, fontWeight: 700, color: '#0B8374' }}>Fiche compte</a>
        <a href={`/admin/voir-comme/${id}`} style={{ display: 'inline-flex', alignItems: 'center', minHeight: 44, fontWeight: 700, color: '#0B8374' }}>Voir comme</a>
      </div>
    </div>
  )

  return (
    <details open style={{ maxWidth: 640, width: '100%', margin: '0 auto', padding: '16px 20px 0', boxSizing: 'border-box', fontFamily: 'Inter, sans-serif', color: '#123644' }}>
      <summary style={{ minHeight: 44, display: 'flex', alignItems: 'center', cursor: 'pointer', fontFamily: 'Quicksand, sans-serif', fontWeight: 700, fontSize: 18 }}>Conciliation : les deux côtés (assistance PING)</summary>
      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>{carte('Client', d.client, d.client.id)}{carte('Prestataire', d.pro, d.pro.id)}</div>
      <h3 style={{ fontSize: 16, margin: '16px 0 6px' }}>Chronologie complète (heure de Paris)</h3>
      <div style={{ background: '#fff', border: '1px solid #E3EAE8', borderRadius: 14, padding: '4px 14px' }}>
        {evts.map((e, i) => (
          <div key={i} style={{ padding: '10px 0', borderBottom: i < evts.length - 1 ? '1px solid #E3EAE8' : 'none', fontSize: 15, overflowWrap: 'anywhere' }}>
            <div style={{ color: '#4E6470' }}>{fmtParis(e.at)} · {e.source} · {e.qui}</div>
            <div>{e.texte}</div>
          </div>
        ))}
      </div>
      {d.photos.length > 0 && (
        <>
          <h3 style={{ fontSize: 16, margin: '16px 0 6px' }}>Photos du litige</h3>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {d.photos.map((u: string, i: number) => <a key={i} href={u} target="_blank" rel="noopener noreferrer"><img src={u} alt={`Photo ${i + 1} du litige`} style={{ width: 96, height: 96, objectFit: 'cover', borderRadius: 10 }} /></a>)}
          </div>
        </>
      )}
      {d.manquants.length > 0 && (
        <p style={{ fontSize: 15, color: '#8a6520', marginTop: 12 }}>Pièces non lues : {d.manquants.join(' ; ')}.</p>
      )}
    </details>
  )
}
