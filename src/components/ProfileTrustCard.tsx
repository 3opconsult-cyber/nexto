'use client'
import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { statusConfirmedHere } from '@/lib/proStatusDone'
import { BIO_MIN } from '@/lib/listing'

// « Rassurez vos clients » (accueil du pro, audit ergonomie 28/11) : plus le profil est rempli, plus le client est
// rassuré. Une jauge, une ligne par élément avec son pictogramme, une phrase sur l'intérêt et UN bouton pour ajouter.
// Langage déclaratif : ce sont des informations « fournies » ou « renseignées », jamais « certifiées » ni « garanties ».
// Lecture seule ici : les saisies se font sur les écrans existants (Mes pièces, Mon annonce, Revenus).

const NAVY = '#123644', SLATE = '#4E6470', TEAL = '#0B8374'
const RET = `?retour=${encodeURIComponent('/pro/dashboard')}`

type Item = { key: string; label: string; gain: string; done: boolean; href: string; icon: 'id' | 'shield' | 'doc' | 'photo' | 'text' | 'card' | 'status' }

function Pic({ name, color }: { name: Item['icon']; color: string }) {
  const p = { width: 22, height: 22, viewBox: '0 0 24 24', fill: 'none', stroke: color, strokeWidth: 2, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, 'aria-hidden': true }
  switch (name) {
    case 'id': return <svg {...p}><rect x="3" y="5" width="18" height="14" rx="2" /><circle cx="9" cy="11" r="2" /><path d="M6.5 16c.6-1.4 1.6-2 2.5-2s1.9.6 2.5 2M14 10h4M14 14h3" /></svg>
    case 'shield': return <svg {...p}><path d="M12 3l7 3v5c0 4.5-3 8-7 10-4-2-7-5.5-7-10V6z" /><path d="M9 12l2 2 4-4" /></svg>
    case 'doc': return <svg {...p}><path d="M7 3h7l4 4v14H7z" /><path d="M14 3v4h4M10 12h5M10 16h5" /></svg>
    case 'photo': return <svg {...p}><rect x="3" y="6" width="18" height="14" rx="2" /><circle cx="12" cy="13" r="3.2" /><path d="M8 6l1.5-2h5L16 6" /></svg>
    case 'text': return <svg {...p}><path d="M4 6h16M4 11h16M4 16h10" /></svg>
    case 'status': return <svg {...p}><rect x="3" y="7" width="18" height="13" rx="2" /><path d="M9 7V5h6v2M3 13h18" /></svg>
    default: return <svg {...p}><rect x="3" y="6" width="18" height="12" rx="2" /><path d="M3 10h18M7 15h3" /></svg>
  }
}

export default function ProfileTrustCard({ pro, docs }: { pro: any; docs: Record<string, { status: string } | undefined> }) {
  const router = useRouter()
  // « Mon statut » : renseigné si le profil porte une forme juridique / une TVA / un SIRET, ou si le prestataire
  // a confirmé « particulier » sur cet appareil (pas de colonne en base pour le retenir ailleurs).
  const [statusSeen, setStatusSeen] = useState(false)
  useEffect(() => { setStatusSeen(statusConfirmedHere(pro?.id)) }, [pro?.id])
  const has = (k: string) => docs[k]?.status === 'valid' || docs[k]?.status === 'pending'
  const professional = !!(pro?.siret || (pro?.legal_status && pro.legal_status !== 'particulier'))
  const items: Item[] = [
    { key: 'statut', label: 'Mon statut', gain: 'Particulier ou professionnel, TVA, SIRET : affiché sur votre profil et vos documents.', done: !!(pro?.legal_form || pro?.vat_status || pro?.siret || statusSeen), href: `/pro/statut${RET}`, icon: 'status' },
    { key: 'id', label: 'Pièce d’identité', gain: 'Les clients voient « pièce d’identité fournie ».', done: has('identite'), href: `/pro/documents${RET}`, icon: 'id' },
    { key: 'rc', label: 'Assurance RC Pro', gain: 'Les clients voient « assurance renseignée ».', done: has('rcpro'), href: `/pro/documents${RET}`, icon: 'shield' },
    ...(professional ? [{ key: 'kbis', label: 'Justificatif SIRET ou Kbis', gain: 'Montre que votre activité est déclarée.', done: has('kbis'), href: `/pro/documents${RET}`, icon: 'doc' } as Item] : []),
    { key: 'photo', label: 'Une photo', gain: 'Un visage ou un logo : on réserve plus volontiers.', done: !!(pro?.photo_url || pro?.logo_url), href: '/pro/annonce#ann-photos', icon: 'photo' },
    { key: 'bio', label: 'Une présentation', gain: 'Dites en quelques lignes comment vous travaillez.', done: (pro?.bio || '').trim().length >= BIO_MIN, href: '/pro/annonce#ann-bio', icon: 'text' },
    { key: 'sap', label: 'Numéro SAP', gain: 'Vos clients peuvent bénéficier du crédit d’impôt.', done: !!pro?.sap_number || has('sap'), href: '/pro/revenus#sap', icon: 'card' },
  ]
  const done = items.filter(i => i.done).length
  const pct = Math.round((done / items.length) * 100)
  const todo = items.filter(i => !i.done)

  return (
    <section data-trust-card aria-label="Rassurez vos clients" style={{ borderRadius: 18, border: '1.5px solid #E3EBE9', padding: 20 }}>
      <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 12 }}>
        <h2 style={{ fontFamily: 'Quicksand, sans-serif', fontWeight: 700, fontSize: 20, lineHeight: 1.3, color: NAVY, margin: 0 }}>Rassurez vos clients</h2>
        <b style={{ fontFamily: 'Quicksand, sans-serif', fontSize: 18, color: TEAL }}>{pct} %</b>
      </div>
      <div role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct} aria-label="Profil complété"
        style={{ height: 10, borderRadius: 999, background: '#E8EFED', marginTop: 12, overflow: 'hidden' }}>
        <div style={{ width: `${pct}%`, height: '100%', background: '#12B39C', transition: 'width .3s' }} />
      </div>
      <p style={{ fontSize: 15, lineHeight: 1.5, color: SLATE, margin: '12px 0 4px' }}>
        {todo.length === 0 ? 'Votre profil est complet. Vos clients voient toutes vos informations.' : 'Plus votre profil est rempli, plus vos futurs clients sont rassurés.'}
      </p>
      {todo.map(i => (
        <button key={i.key} type="button" onClick={() => router.push(i.href)} aria-label={`Ajouter : ${i.label}`}
          style={{ display: 'flex', alignItems: 'center', gap: 14, width: '100%', minHeight: 64, padding: '10px 0', border: 0, borderTop: '1px solid #EEF2F1', background: 'none', textAlign: 'left', cursor: 'pointer', fontFamily: 'inherit' }}>
          <span aria-hidden style={{ width: 44, height: 44, borderRadius: 12, background: 'rgba(18,179,156,.1)', display: 'grid', placeItems: 'center', flex: '0 0 auto' }}><Pic name={i.icon} color={TEAL} /></span>
          <span style={{ flex: 1, minWidth: 0 }}>
            <b style={{ display: 'block', fontSize: 16, color: NAVY, lineHeight: 1.3 }}>{i.label}</b>
            <small style={{ display: 'block', fontSize: 14, color: SLATE, lineHeight: 1.4 }}>{i.gain}</small>
          </span>
          <span style={{ flex: '0 0 auto', minHeight: 44, display: 'inline-flex', alignItems: 'center', padding: '0 16px', borderRadius: 999, background: TEAL, color: '#fff', fontWeight: 700, fontSize: 14 }}>Ajouter</span>
        </button>
      ))}
    </section>
  )
}
