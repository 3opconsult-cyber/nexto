"use client"
import { useEffect, useState } from 'react'
import Link from 'next/link'
import QrCode from '@/components/QrCode'

// Hub PING (30/11/2026) : trois portes d'entrée et l'invitation à tester. Rien d'autre.
// Aucun mot de passe ici (règle 1) : les boutons de test ouvrent la connexion avec l'e-mail du compte de test
// déjà rempli ; le mot de passe est celui du compte de test, que le téléphone peut retenir.
// Comptes de test existants (e-mails @ping-demo.invalid, données « QA »), voir ACCES.md.
const CLIENT_TEST = 'audit.client.claude@ping-demo.invalid'
const PRO_TEST = 'audit.pro.claude@ping-demo.invalid'

const login = (email: string, next: string) =>
  `/auth/login?email=${encodeURIComponent(email)}&next=${encodeURIComponent(next)}`

const ICON = {
  admin: <><path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z" /><path d="M9 12l2 2 4-4" /></>,
  client: <><circle cx="12" cy="8" r="4" /><path d="M4 21a8 8 0 0 1 16 0" /></>,
  pro: <><path d="M3 11l9-7 9 7" /><path d="M5 10v10h14V10" /><path d="M10 20v-6h4v6" /></>,
  copy: <><rect x="9" y="9" width="13" height="13" rx="2" /><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" /></>,
  share: <><circle cx="18" cy="5" r="3" /><circle cx="6" cy="12" r="3" /><circle cx="18" cy="19" r="3" /><path d="M8.6 10.5l6.8-4M8.6 13.5l6.8 4" /></>,
}
const Pic = ({ d }: { d: JSX.Element }) => (
  <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{d}</svg>
)

const door: React.CSSProperties = {
  display: 'flex', alignItems: 'center', gap: 16, minHeight: 72, padding: '14px 18px', borderRadius: 16,
  background: '#fff', border: '1px solid #E7EDEB', color: '#123644', textDecoration: 'none',
}
const round: React.CSSProperties = {
  width: 48, height: 48, borderRadius: 14, background: 'rgba(18,179,156,.12)', color: '#0B8374',
  display: 'grid', placeItems: 'center', flex: '0 0 auto',
}
const pill: React.CSSProperties = {
  display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 10, minHeight: 48, padding: '12px 20px',
  borderRadius: 999, border: '1px solid #CFDAD7', background: '#fff', color: '#123644', fontSize: 16, fontWeight: 700,
  fontFamily: 'Inter, sans-serif', cursor: 'pointer',
}

export default function Hub() {
  const [link, setLink] = useState('')
  const [copied, setCopied] = useState(false)
  useEffect(() => { setLink(window.location.origin + '/') }, [])

  async function copy() {
    try { await navigator.clipboard.writeText(link); setCopied(true); setTimeout(() => setCopied(false), 2000) } catch { /* copie impossible */ }
  }
  async function share() {
    try {
      if (navigator.share) await navigator.share({ title: 'PING', text: 'Essaie PING, services de proximité sur la Côte d’Azur :', url: link })
      else await copy()
    } catch { /* partage annulé */ }
  }

  return (
    <main style={{ minHeight: '100vh', background: '#F3F6F5', fontFamily: 'Inter, sans-serif', color: '#123644' }}>
      <div style={{ maxWidth: 520, margin: '0 auto', padding: '32px 20px calc(40px + env(safe-area-inset-bottom))' }}>
        <h1 style={{ fontFamily: 'Quicksand, sans-serif', fontWeight: 700, fontSize: 30, margin: 0 }}>PING</h1>
        <p style={{ fontSize: 16, color: '#4E6470', margin: '6px 0 28px' }}>Accès rapide</p>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
          <Link href="/admin" style={door}>
            <span style={round}><Pic d={ICON.admin} /></span>
            <span style={{ flex: 1 }}>
              <b style={{ display: 'block', fontSize: 18 }}>Admin</b>
              <span style={{ fontSize: 15, color: '#4E6470' }}>Tableau de pilotage</span>
            </span>
          </Link>
          <Link href={login(CLIENT_TEST, '/client/profil')} style={door}>
            <span style={round}><Pic d={ICON.client} /></span>
            <span style={{ flex: 1 }}>
              <b style={{ display: 'block', fontSize: 18 }}>Particulier de test</b>
              <span style={{ fontSize: 15, color: '#4E6470' }}>Compte client « QA »</span>
            </span>
          </Link>
          <Link href={login(PRO_TEST, '/pro/dashboard')} style={door}>
            <span style={round}><Pic d={ICON.pro} /></span>
            <span style={{ flex: 1 }}>
              <b style={{ display: 'block', fontSize: 18 }}>Prestataire de test</b>
              <span style={{ fontSize: 15, color: '#4E6470' }}>Compte prestataire « QA »</span>
            </span>
          </Link>
        </div>

        <section style={{ marginTop: 36, padding: 24, borderRadius: 20, background: '#fff', border: '1px solid #E7EDEB', textAlign: 'center' }}>
          <h2 style={{ fontFamily: 'Quicksand, sans-serif', fontWeight: 700, fontSize: 22, margin: 0 }}>Inviter à tester PING</h2>
          <p style={{ fontSize: 16, color: '#4E6470', margin: '8px 0 20px' }}>Faites scanner le code ou envoyez le lien.</p>
          {link && (
            <div style={{ display: 'inline-block', padding: 14, background: '#fff', borderRadius: 14, border: '1px solid #E7EDEB' }}>
              <QrCode data={link} size={220} />
            </div>
          )}
          <p style={{ fontSize: 16, fontWeight: 600, margin: '20px 0', wordBreak: 'break-all' }}>{link}</p>
          <div style={{ display: 'flex', gap: 12, justifyContent: 'center', flexWrap: 'wrap' }}>
            <button type="button" style={pill} onClick={copy}>
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{ICON.copy}</svg>
              {copied ? 'Lien copié' : 'Copier le lien'}
            </button>
            <button type="button" style={pill} onClick={share}>
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{ICON.share}</svg>
              Envoyer
            </button>
          </div>
        </section>
      </div>
    </main>
  )
}
