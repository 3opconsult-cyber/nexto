"use client"
import { useEffect, useState } from 'react'
import QrCode from '@/components/QrCode'
import { createClient } from '@/lib/supabase/client'
import { whatsappUrl } from '@/lib/invoiceShare'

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
// Mot de passe des deux comptes de test `.invalid` (déjà celui des scripts de test du dépôt). Jamais celui d'un vrai compte.
const TEST_PWD = 'AuditPing2026!'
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
  play: <path d="M8 5v14l11-7z" />,
  doc: <><path d="M6 2h9l3 3v17H6z" /><path d="M9 9h6M9 13h6M9 17h4" /></>,
  copy: <><rect x="9" y="9" width="13" height="13" rx="2" /><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" /></>,
  share: <><circle cx="18" cy="5" r="3" /><circle cx="6" cy="12" r="3" /><circle cx="18" cy="19" r="3" /><path d="M8.6 10.5l6.8-4M8.6 13.5l6.8 4" /></>,
}
const Pic = ({ d }: { d: JSX.Element }) => (
  <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{d}</svg>
)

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
    if (!slot) {
      // Comptes de test (demande Romain 30/11) : ouverture directe, sans rien taper. Accès provisoire, à retirer ensuite.
      if (r.email) {
        setBusy(r.key); setNote('')
        try {
          const { data, error } = await createClient().auth.signInWithPassword({ email: r.email, password: TEST_PWD })
          if (!error && data.session) { writeSlots({ ...readSlots(), [r.key]: pack(data.session) }); window.location.href = r.dest; return }
        } catch { /* on retombe sur la connexion */ }
        setBusy(null)
      }
      window.location.href = login(r.key, r.email); return
    }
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

  // Présentation « tableau de bord » (demande Romain 30/11) : grandes vignettes colorées sur deux colonnes.
  const GRAD: Record<string, string> = {
    client: 'linear-gradient(135deg,#F0883A,#EA6234)', pro: 'linear-gradient(135deg,#4A78E8,#2E4FD0)',
    admin: 'linear-gradient(135deg,#6B7280,#3A4050)', invite: 'linear-gradient(135deg,#4FB083,#35805E)',
    violet: 'linear-gradient(135deg,#6A4C9C,#7A62B8)', bleu: 'linear-gradient(135deg,#3B5890,#4F6FAE)',
    vert: 'linear-gradient(135deg,#3F7A66,#4F9079)', gris: 'linear-gradient(135deg,#4E5866,#6A7482)',
  }
  const tile = (g: string): React.CSSProperties => ({
    display: 'block', textAlign: 'left', minHeight: 172, padding: 18, borderRadius: 26, border: 'none', background: GRAD[g], color: '#fff',
    boxShadow: '0 5px 0 rgba(18,54,68,.22)', textDecoration: 'none', cursor: 'pointer', font: 'inherit', width: '100%', boxSizing: 'border-box',
  })
  const Tile = ({ g, icon, label, sub }: { g: string; icon: JSX.Element; label: string; sub: string }) => (
    <>
      <span style={{ width: 50, height: 50, borderRadius: 16, background: 'rgba(255,255,255,.2)', display: 'grid', placeItems: 'center' }}><Pic d={icon} /></span>
      <b style={{ display: 'block', fontFamily: 'Quicksand, sans-serif', fontWeight: 700, fontSize: 21, marginTop: 14 }}>{label}</b>
      <span style={{ display: 'block', fontSize: 15, fontWeight: 600, marginTop: 6, lineHeight: 1.35, opacity: .95 }}>{sub}</span>
    </>
  )
  const SUPPORTS = [
    { g: 'violet', icon: ICON.play, label: 'Animation client', sub: 'La vidéo pour les particuliers', href: '/animation-client' },
    { g: 'bleu', icon: ICON.play, label: 'Animation pro', sub: 'La vidéo pour les prestataires', href: '/animation-prestataire' },
    { g: 'vert', icon: ICON.doc, label: 'Plaquettes', sub: 'Supports à imprimer', href: '/plaquettes' },
    { g: 'gris', icon: ICON.doc, label: 'Présentation', sub: 'Le pitch complet', href: '/presentation' },
  ]
  const grid: React.CSSProperties = { display: 'grid', gridTemplateColumns: 'repeat(2,minmax(0,1fr))', gap: 16 }
  const message = `Essaie PING, services de proximité sur la Côte d’Azur : ${link}`

  return (
    <main style={{ minHeight: '100vh', background: 'linear-gradient(180deg,#BFE0E6,#E4F1F2 55%)', fontFamily: 'Inter, sans-serif', color: '#123644' }}>
      <header style={{ position: 'sticky', top: 0, zIndex: 5, background: '#F2FAFB', borderBottom: '1px solid #C9DDE0', padding: 'calc(14px + env(safe-area-inset-top)) 20px 14px' }}>
        <div style={{ maxWidth: 720, margin: '0 auto', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <h1 style={{ fontFamily: 'Quicksand, sans-serif', fontWeight: 700, fontSize: 24, margin: 0 }}>Accueil PING</h1>
          <span style={{ padding: '9px 16px', borderRadius: 999, background: '#FBE3DC', color: '#C8553A', fontWeight: 700, fontSize: 15 }}>Hub</span>
        </div>
      </header>
      <div style={{ maxWidth: 720, margin: '0 auto', padding: '18px 20px calc(40px + env(safe-area-inset-bottom))' }}>
        <div style={grid}>
          {ROLES.map(r => (
            <button key={r.key} type="button" onClick={() => open(r)} disabled={busy !== null} style={tile(r.key)}>
              <Tile g={r.key} icon={ICON[r.key]} label={r.label}
                sub={busy === r.key ? 'Ouverture…' : slots[r.key] ? (r.key === 'admin' ? 'Gérer l’application' : r.key === 'client' ? 'L’app, comme un client' : 'L’espace prestataire') : r.email ? 'Compte de test, accès direct' : 'Première fois : une connexion'} />
            </button>
          ))}
          <a href="#inviter" style={tile('invite')}><Tile g="invite" icon={ICON.share} label="Inviter" sub="QR code, lien, WhatsApp" /></a>
        </div>
        {note && <p role="status" style={{ fontSize: 16, fontWeight: 600, color: '#0B8374', margin: '18px 0 0' }}>{note}</p>}
        {Object.keys(slots).length > 0 && (
          <button type="button" onClick={forgetAll} style={{ minHeight: 48, marginTop: 10, padding: 0, border: 'none', background: 'transparent', color: '#4E6470', fontSize: 16, fontFamily: 'Inter, sans-serif', textDecoration: 'underline', cursor: 'pointer' }}>
            Retirer les accès de cet appareil ›
          </button>
        )}

        <p style={{ fontSize: 17, color: '#3D5560', margin: '22px 0 14px' }}>Animations et supports à montrer.</p>
        <div style={grid}>
          {SUPPORTS.map(t => <a key={t.href} href={t.href} style={tile(t.g)}><Tile g={t.g} icon={t.icon} label={t.label} sub={t.sub} /></a>)}
        </div>

        <section id="inviter" style={{ marginTop: 28, padding: 24, borderRadius: 26, background: '#fff', boxShadow: '0 5px 0 rgba(18,54,68,.12)', textAlign: 'center', scrollMarginTop: 90 }}>
          <h2 style={{ fontFamily: 'Quicksand, sans-serif', fontWeight: 700, fontSize: 22, margin: 0 }}>Inviter à tester PING</h2>
          <p style={{ fontSize: 16, color: '#4E6470', margin: '8px 0 20px' }}>Faites scanner le code ou envoyez le lien.</p>
          {link && (
            <div style={{ display: 'inline-block', padding: 14, background: '#fff', borderRadius: 14, border: '1px solid #E7EDEB' }}>
              <QrCode data={link} size={220} />
            </div>
          )}
          <p style={{ fontSize: 16, fontWeight: 600, margin: '20px 0', wordBreak: 'break-all' }}>{link}</p>
          <div style={{ display: 'flex', gap: 12, justifyContent: 'center', flexWrap: 'wrap' }}>
            <a href={link ? whatsappUrl(message) : '#'} target="_blank" rel="noopener noreferrer" style={{ ...pill, background: '#0B8374', borderColor: '#0B8374', color: '#fff', textDecoration: 'none' }}>WhatsApp</a>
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
