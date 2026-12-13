"use client"
// Le jour J, côté client (Romain, 13/12/2026) : « 1 heure avant, voici votre code d'accès et votre QR code à donner
// ou à scanner pour le prestataire ». Visible dans le chat dès 1 h avant le rendez-vous (ou dès « en route »),
// jusqu'à l'arrivée. Le code vient du serveur (get_mission_proof, usage unique) ; le QR s'affiche en grand dans
// « Mission du jour ».
import { useEffect, useState } from 'react'
import Link from 'next/link'
import { createClient } from '@/lib/supabase/client'
import { getMissionProof } from '@/lib/presence'

export function accessCodeDue(tx: { scheduled_at?: string | null; en_route_at?: string | null; arrived_at?: string | null; completed_at?: string | null; status?: string }, now = Date.now()) {
  if (!tx.scheduled_at || tx.arrived_at || tx.completed_at || tx.status === 'cancelled') return false
  return !!tx.en_route_at || new Date(tx.scheduled_at).getTime() - now <= 60 * 60000
}

export default function AccessCodeCard({ txId, proName }: { txId: string; proName?: string }) {
  const [code, setCode] = useState<string | null>(null)
  useEffect(() => {
    let off = false
    getMissionProof(createClient(), txId, 'arrivee').then(r => { if (!off && r.proof?.code) setCode(r.proof.code) })
    return () => { off = true }
  }, [txId])
  return (
    <div style={{ marginTop: 10, borderRadius: 16, background: 'linear-gradient(160deg,#0B8374,#08695D)', color: '#fff', padding: 16 }}>
      <div style={{ fontFamily: 'Quicksand, sans-serif', fontWeight: 700, fontSize: 16 }}>Votre code d’accès</div>
      <div style={{ fontSize: 13, opacity: .9, marginTop: 2 }}>À donner à {proName || 'votre prestataire'} à son arrivée, ou faites-lui scanner le QR.</div>
      {code && <div aria-label={`Code ${code.split('').join(' ')}`} style={{ fontFamily: 'Quicksand, sans-serif', fontWeight: 700, fontSize: 30, letterSpacing: 6, margin: '10px 0 4px' }}>{code.replace(/(\d{3})(\d{3})/, '$1 $2')}</div>}
      <Link href={`/mission/${txId}/jour`} style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: 48, marginTop: 10, borderRadius: 999, background: '#fff', color: '#0B6B5F', fontWeight: 700, fontSize: 15, textDecoration: 'none' }}>
        Afficher mon QR code
      </Link>
    </div>
  )
}
