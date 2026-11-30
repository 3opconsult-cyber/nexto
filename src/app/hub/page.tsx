"use client"
import { useEffect, useState } from 'react'
import QrCode from '@/components/QrCode'
import { createClient } from '@/lib/supabase/client'

// Hub PING (30/11/2026) : trois vignettes côte à côte (Admin, Client, Prestataire) + invitation à tester. Un seul écran, sans défilement.
// Un toucher ouvre la session : le hub envoie la clé privée de l'appareil à /api/hub/ouvrir, qui connecte le compte
// (identifiants dans les variables Vercel, jamais dans le code), puis le navigateur installe la session.
// Première fois sur un appareil : ouvrir le lien privé /hub?cle=… une seule fois ; la clé est gardée dans le navigateur.
type Role = 'admin' | 'client' | 'pro'
const ROLES: { key: Role; label: string; dest: string }[] = [
  { key: 'admin', label: 'Admin', dest: '/admin' },
  { key: 'client', label: 'Client', dest: '/map' },
  { key: 'pro', label: 'Prestataire', dest: '/pro/carte' },
]
const CLE = 'ping_hub_cle'
const getCle = () => { try { return localStorage.getItem(CLE) } catch { return null } }

const ICON: Record<Role, JSX.Element> = {
  admin: <><path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z" /><path d="M9 12l2 2 4-4" /></>,
  client: <><circle cx="12" cy="8" r="4" /><path d="M4 21a8 8 0 0 1 16 0" /></>,
  pro: <><path d="M3 11l9-7 9 7" /><path d="M5 10v10h14V10" /><path d="M10 20v-6h4v6" /></>,
}
const SHARE = <><circle cx="18" cy="5" r="3" /><circle cx="6" cy="12" r="3" /><circle cx="18" cy="19" r="3" /><path d="M8.6 10.5l6.8-4M8.6 13.5l6.8 4" /></>
const COPY = <><rect x="9" y="9" width="13" height="13" rx="2" /><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" /></>
const Svg = ({ d, s }: { d: JSX.Element; s: number }) => (
  <svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{d}</svg>
)

const tile: React.CSSProperties = {
  display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 10, minHeight: 124, padding: '14px 6px',
  borderRadius: 18, background: '#fff', border: '1px solid #E7EDEB', color: '#123644', fontFamily: 'Inter, sans-serif', cursor: 'pointer',
}
const pill: React.CSSProperties = {
  display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 8, minHeight: 48, padding: '10px 18px', borderRadius: 999,
  border: '1px solid #CFDAD7', background: '#fff', color: '#123644', fontSize: 16, fontWeight: 700, fontFamily: 'Inter, sans-serif', cursor: 'pointer',
}

export default function Hub() {
  const [link, setLink] = useState('')
  const [copied, setCopied] = useState(false)
  const [busy, setBusy] = useState<Role | null>(null)
  const [note, setNote] = useState('')

  useEffect(() => {
    setLink(window.location.origin + '/auth/signup') // le QR code et le lien mènent à l'inscription (« Déjà un compte ? » y est proposé)
    // Lien privé /hub?cle=… : la clé est gardée sur l'appareil, puis retirée de l'adresse.
    const k = new URLSearchParams(window.location.search).get('cle')
    if (k) {
      try { localStorage.setItem(CLE, k) } catch { /* stockage indisponible */ }
      window.history.replaceState(null, '', '/hub')
      setNote('Appareil enregistré. Touchez une vignette.')
    }
  }, [])

  // Retour par la flèche du navigateur : la page revient de la mémoire avec l'état « ouverture en cours » : on le remet à zéro.
  useEffect(() => {
    const reset = () => setBusy(null)
    const vis = () => { if (document.visibilityState === 'visible') setBusy(null) }
    window.addEventListener('pageshow', reset)
    document.addEventListener('visibilitychange', vis)
    return () => { window.removeEventListener('pageshow', reset); document.removeEventListener('visibilitychange', vis) }
  }, [])

  async function open(r: (typeof ROLES)[number]) {
    const cle = getCle()
    if (!cle) { setNote('Appareil non enregistré : ouvrez une fois votre lien privé du hub.'); return }
    setBusy(r.key); setNote('')
    setTimeout(() => setBusy(b => (b === r.key ? null : b)), 10000) // jamais de vignette bloquée plus de 10 s
    try {
      const res = await fetch('/api/hub/ouvrir', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ role: r.key, cle }) })
      if (!res.ok) throw new Error(String(res.status))
      const t = await res.json()
      try { localStorage.removeItem('ping_forget_me_owner') } catch { /* ignore */ }
      const sb = createClient()
      await sb.auth.signOut({ scope: 'local' }) // ferme la session précédente (changement de vignette) avant d'installer la nouvelle
      const { error } = await sb.auth.setSession({ access_token: t.access_token, refresh_token: t.refresh_token })
      if (error) throw error
      const { data: chk } = await sb.auth.getSession()
      if (chk.session?.access_token !== t.access_token) throw new Error('session')
      await new Promise(ok => setTimeout(ok, 250)) // laisse le navigateur écrire la session avant de changer de page
      window.location.href = r.dest
    } catch (e) {
      setBusy(null)
      setNote((e as Error)?.message === '401' ? 'Clé refusée : rouvrez votre lien privé du hub.' : `Ouverture impossible (${(e as Error)?.message || 'erreur'}), réessayez.`)
    }
  }

  // Prospection : chaque inscription venue du hub est comptée (utm), en distinguant le QR scanné et le lien envoyé.
  const tag = (medium: string) => `${link}?utm_source=hub_ping&utm_medium=${medium}&utm_campaign=prospection`

  async function copy() {
    try { await navigator.clipboard.writeText(tag('lien')); setCopied(true); setTimeout(() => setCopied(false), 2000) } catch { /* copie impossible */ }
  }
  async function share() {
    try {
      if (navigator.share) await navigator.share({ title: 'PING', text: 'Inscris-toi sur PING, services de proximité sur la Côte d’Azur :', url: tag('lien') })
      else await copy()
    } catch { /* partage annulé */ }
  }

  return (
    <main style={{ minHeight: '100dvh', background: '#F3F6F5', fontFamily: 'Inter, sans-serif', color: '#123644' }}>
      <div style={{ maxWidth: 520, margin: '0 auto', padding: '20px 16px calc(20px + env(safe-area-inset-bottom))' }}>
        <h1 style={{ fontFamily: 'Quicksand, sans-serif', fontWeight: 700, fontSize: 28, margin: '0 0 16px' }}>PING</h1>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 12 }}>
          {ROLES.map(r => (
            <button key={r.key} type="button" onClick={() => open(r)} disabled={busy === r.key} style={tile}>
              <span style={{ width: 52, height: 52, borderRadius: 16, background: 'rgba(18,179,156,.12)', color: '#0B8374', display: 'grid', placeItems: 'center' }}>
                <Svg d={ICON[r.key]} s={28} />
              </span>
              <b style={{ fontSize: 16 }}>{busy === r.key ? '…' : r.label}</b>
            </button>
          ))}
        </div>
        <p role="status" style={{ fontSize: 15, fontWeight: 600, color: '#0B8374', margin: note ? '12px 0 0' : 0, minHeight: note ? undefined : 0 }}>{note}</p>

        <section style={{ marginTop: 16, padding: '16px 16px 18px', borderRadius: 20, background: '#fff', border: '1px solid #E7EDEB', textAlign: 'center' }}>
          <h2 style={{ fontFamily: 'Quicksand, sans-serif', fontWeight: 700, fontSize: 20, margin: '0 0 12px' }}>Inviter à tester PING</h2>
          {link && (
            <div style={{ display: 'inline-block', padding: 10, background: '#fff', borderRadius: 14, border: '1px solid #E7EDEB' }}>
              <QrCode data={tag('qr')} size={168} />
            </div>
          )}
          <p style={{ fontSize: 15, fontWeight: 600, margin: '10px 0 12px', wordBreak: 'break-all' }}>{link.replace(/^https?:\/\//, '')}</p>
          <div style={{ display: 'flex', gap: 10, justifyContent: 'center', flexWrap: 'wrap' }}>
            <button type="button" style={pill} onClick={copy}><Svg d={COPY} s={18} />{copied ? 'Copié' : 'Copier'}</button>
            <button type="button" style={pill} onClick={share}><Svg d={SHARE} s={18} />Envoyer</button>
          </div>
        </section>
      </div>
    </main>
  )
}
