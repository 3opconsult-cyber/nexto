"use client"
import { useEffect, useState } from 'react'
import QrCode from '@/components/QrCode'
import { createClient } from '@/lib/supabase/client'

// Hub PING (30/11/2026) : trois vignettes (Admin, Client, Prestataire) et l'invitation à tester.
// Accès sans mot de passe : la PREMIÈRE fois, on se connecte normalement (une seule fois) ; le hub retient alors la
// session de ce compte SUR CET APPAREIL seulement (stockage du navigateur, comme le fait déjà l'application).
// Ensuite la vignette rouvre le compte d'un toucher. Aucun mot de passe ni jeton dans le code (règle 1),
// aucun accès admin créé : le hub rouvre le compte admin de Romain, il n'en fabrique pas.
// Les e-mails pré-remplis pour Client et Prestataire sont ceux des comptes de test existants (@ping-demo.invalid, « QA »).
type Role = 'admin' | 'client' | 'pro'
const ROLES: { key: Role; label: string; sub: string; dest: string; email?: string }[] = [
  { key: 'admin', label: 'Admin', sub: 'Tableau de pilotage', dest: '/admin' },
  { key: 'client', label: 'Client', sub: 'Compte de test', dest: '/map', email: 'audit.client.claude@ping-demo.invalid' },
  { key: 'pro', label: 'Prestataire', sub: 'Compte de test', dest: '/pro/carte', email: 'audit.pro.claude@ping-demo.invalid' },
]
type Slot = { access_token: string; refresh_token: string; uid: string }
type Slots = Partial<Record<Role, Slot>>
const STORE = 'ping_hub_acces'
const readSlots = (): Slots => { try { return JSON.parse(localStorage.getItem(STORE) || '{}') } catch { return {} } }
const writeSlots = (v: Slots) => { try { localStorage.setItem(STORE, JSON.stringify(v)) } catch { /* stockage indisponible */ } }
const pack = (s: { access_token: string; refresh_token: string; user: { id: string } }): Slot => ({ access_token: s.access_token, refresh_token: s.refresh_token, uid: s.user.id })

const login = (role: Role, email?: string) =>
  `/auth/login?${email ? `email=${encodeURIComponent(email)}&` : ''}next=${encodeURIComponent('/hub?retenir=' + role)}`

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
  const [slots, setSlots] = useState<Slots>({})
  const [busy, setBusy] = useState<Role | null>(null)
  const [note, setNote] = useState('')

  useEffect(() => {
    setLink(window.location.origin + '/')
    ;(async () => {
      const slots = readSlots()
      try {
        const supabase = createClient()
        const { data: { session } } = await supabase.auth.getSession()
        const want = new URLSearchParams(window.location.search).get('retenir') as Role | null
        if (session) {
          if (want && ROLES.some(r => r.key === want)) {
            const { data: p } = await supabase.from('profiles').select('is_admin, is_pro').eq('id', session.user.id).maybeSingle()
            const ok = want === 'admin' ? !!p?.is_admin : want === 'pro' ? !!p?.is_pro : (!p?.is_admin && !p?.is_pro)
            const name = ROLES.find(r => r.key === want)!.label
            if (ok) { slots[want] = pack(session); setNote(`Compte ${name} retenu sur cet appareil.`) }
            else setNote(`Ce compte n’est pas un compte ${name}. Rien n’a été retenu.`)
            window.history.replaceState(null, '', '/hub')
          }
          // garde à jour la session retenue du compte actuellement ouvert (les jetons se renouvellent)
          for (const r of ROLES) { const sl = slots[r.key]; if (sl && sl.uid === session.user.id) slots[r.key] = pack(session) }
          writeSlots(slots)
        }
      } catch { /* hors ligne : on affiche les vignettes telles quelles */ }
      setSlots(slots)
    })()
  }, [])

  async function open(r: (typeof ROLES)[number]) {
    const slot = slots[r.key]
    if (!slot) { window.location.href = login(r.key, r.email); return }
    setBusy(r.key); setNote('')
    try { localStorage.removeItem('ping_forget_me_owner') } catch { /* ignore */ }
    try {
      const { data, error } = await createClient().auth.setSession({ access_token: slot.access_token, refresh_token: slot.refresh_token })
      if (error || !data.session) throw new Error('expirée')
      writeSlots({ ...readSlots(), [r.key]: pack(data.session) })
      window.location.href = r.dest
    } catch {
      const rest = { ...readSlots() }; delete rest[r.key]; writeSlots(rest); setSlots(rest); setBusy(null)
      window.location.href = login(r.key, r.email) // session expirée : une nouvelle connexion, puis c'est de nouveau d'un toucher
    }
  }
  function forgetAll() { try { localStorage.removeItem(STORE) } catch { /* ignore */ } setSlots({}); setNote('Accès retirés de cet appareil.') }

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
          {ROLES.map(r => (
            <button key={r.key} type="button" onClick={() => open(r)} disabled={busy !== null} style={{ ...door, width: '100%', textAlign: 'left', cursor: 'pointer', font: 'inherit' }}>
              <span style={round}><Pic d={ICON[r.key]} /></span>
              <span style={{ flex: 1 }}>
                <b style={{ display: 'block', fontSize: 18 }}>{r.label}</b>
                <span style={{ fontSize: 15, color: '#4E6470' }}>
                  {busy === r.key ? 'Ouverture…' : slots[r.key] ? 'Ouvert sur cet appareil' : 'Première fois : une connexion, puis d’un toucher'}
                </span>
              </span>
            </button>
          ))}
        </div>
        {note && <p role="status" style={{ fontSize: 16, fontWeight: 600, color: '#0B8374', margin: '20px 0 0' }}>{note}</p>}
        {Object.keys(slots).length > 0 && (
          <button type="button" onClick={forgetAll} style={{ ...pill, marginTop: 20, minHeight: 48, border: 'none', background: 'transparent', color: '#4E6470', fontWeight: 600, textDecoration: 'underline' }}>
            Retirer les accès de cet appareil
          </button>
        )}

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
