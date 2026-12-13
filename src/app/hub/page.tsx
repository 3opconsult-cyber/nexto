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
// Parrainer (13/12) : ouvre le compte client du hub directement sur sa page de parrainage (lien et QR personnels).
const PARRAIN = { key: 'client' as Role, label: 'Parrainer', dest: '/client/parrainage' }
// Communication (13/12) : supports à montrer ou à envoyer.
const COMM: { label: string; sub: string; href: string }[] = [
  { label: 'La vidéo', sub: '« Et si ce que vous cherchiez se trouvait juste à côté ? »', href: '/animation-courte' },
  { label: 'Les plaquettes', sub: 'Client et prestataire, à montrer ou à imprimer', href: '/plaquettes' },
  { label: 'Vidéo client', sub: 'Version longue, côté client', href: '/animation-courte-client' },
  { label: 'Vidéo prestataire', sub: 'Version longue, côté prestataire', href: '/animation-courte-prestataire' },
]
const PLAY = <><circle cx="12" cy="12" r="9" /><path d="M10 8.5l5.5 3.5-5.5 3.5z" /></>
const GIFT = <><rect x="3" y="8" width="18" height="13" rx="2" /><path d="M12 8v13M3 12h18M12 8c-2-4-6-4-6-1s6 1 6 1zm0 0c2-4 6-4 6-1s-6 1-6 1z" /></>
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

// Présentation « tableau de bord » (demande Romain 30/11 et 7/12) : grandes vignettes colorées sur deux colonnes.
const tile: React.CSSProperties = {
  display: 'block', textAlign: 'left', minHeight: 168, padding: 18, borderRadius: 26, border: 'none', color: '#fff', width: '100%', boxSizing: 'border-box',
  boxShadow: '0 5px 0 rgba(18,54,68,.22)', fontFamily: 'Inter, sans-serif', cursor: 'pointer',
}
const GRAD: Record<Role | 'invite' | 'comm' | 'parrain', string> = {
  client: 'linear-gradient(135deg,#F0883A,#EA6234)', pro: 'linear-gradient(135deg,#4A78E8,#2E4FD0)',
  admin: 'linear-gradient(135deg,#6B7280,#3A4050)', invite: 'linear-gradient(135deg,#4FB083,#35805E)',
  comm: 'linear-gradient(135deg,#8E6BD8,#6A48B8)', parrain: 'linear-gradient(135deg,#E0A93B,#C2861E)',
}
const SUB: Record<Role, string> = { admin: 'Gérer l’application', client: 'L’app, comme un client', pro: 'L’espace prestataire' }
const badge: React.CSSProperties = { width: 50, height: 50, borderRadius: 16, background: 'rgba(255,255,255,.2)', display: 'grid', placeItems: 'center' }
const tileTitle: React.CSSProperties = { display: 'block', fontFamily: 'Quicksand, sans-serif', fontWeight: 700, fontSize: 'clamp(15px, 4.4vw, 21px)', marginTop: 14, whiteSpace: 'nowrap' }
const tileSub: React.CSSProperties = { display: 'block', fontSize: 15, fontWeight: 600, marginTop: 6, lineHeight: 1.35 }
const pill: React.CSSProperties = {
  display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 8, minHeight: 48, padding: '10px 18px', borderRadius: 999,
  border: '1px solid #CFDAD7', background: '#fff', color: '#123644', fontSize: 16, fontWeight: 700, fontFamily: 'Inter, sans-serif', cursor: 'pointer',
}

export default function Hub() {
  const [link, setLink] = useState('')
  const [copied, setCopied] = useState(false)
  const [busy, setBusy] = useState<Role | null>(null)
  const [note, setNote] = useState('')
  // 13/12 (Romain) : l'icône PING de l'écran d'accueil (iPhone) a sa propre mémoire, séparée de Safari ; la clé
  // gardée par Safari n'y est pas, et le message d'erreur s'affichait SOUS les vignettes, hors de l'écran.
  // La clé (ou le lien privé entier) peut donc être collée ici, et l'encadré est en haut.
  const [needKey, setNeedKey] = useState(false)
  const [keyInput, setKeyInput] = useState('')

  useEffect(() => {
    setLink(window.location.origin + '/auth/signup') // le QR code et le lien mènent à l'inscription (« Déjà un compte ? » y est proposé)
    // Lien privé /hub?cle=… : la clé est gardée sur l'appareil, puis retirée de l'adresse.
    const k = new URLSearchParams(window.location.search).get('cle')
    if (k) {
      try { localStorage.setItem(CLE, k) } catch { /* stockage indisponible */ }
      window.history.replaceState(null, '', '/hub')
      setNote('Appareil enregistré. Touchez une vignette.')
    } else if (!getCle()) setNeedKey(true)
  }, [])

  function saveKey() {
    const v = keyInput.trim()
    const k = (v.match(/[?&]cle=([^&#\s]+)/)?.[1] || v).trim()
    if (k.length < 8) { setNote('Collez le lien privé du hub, ou la clé seule.'); return }
    try { localStorage.setItem(CLE, decodeURIComponent(k)) } catch { setNote('Mémoire du téléphone indisponible.'); return }
    setNeedKey(false); setKeyInput(''); setNote('Appareil enregistré. Touchez une vignette.')
  }

  // Retour par la flèche du navigateur : la page revient de la mémoire avec l'état « ouverture en cours » : on le remet à zéro.
  useEffect(() => {
    const reset = () => setBusy(null)
    const vis = () => { if (document.visibilityState === 'visible') setBusy(null) }
    window.addEventListener('pageshow', reset)
    document.addEventListener('visibilitychange', vis)
    return () => { window.removeEventListener('pageshow', reset); document.removeEventListener('visibilitychange', vis) }
  }, [])

  async function open(r: { key: Role; label: string; dest: string }) {
    const cle = getCle()
    if (!cle) { setNeedKey(true); setNote('Appareil non enregistré : collez votre lien privé ci-dessus.'); return }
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
      const refused = (e as Error)?.message === '401'
      if (refused) setNeedKey(true)
      setNote(refused ? 'Clé refusée : collez votre lien privé ci-dessus.' : `Ouverture impossible (${(e as Error)?.message || 'erreur'}), réessayez.`)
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
    <main style={{ minHeight: '100dvh', background: 'linear-gradient(180deg,#BFE0E6,#E4F1F2 55%)', fontFamily: 'Inter, sans-serif', color: '#123644' }}>
      <div style={{ maxWidth: 520, margin: '0 auto', padding: '20px 16px calc(20px + env(safe-area-inset-bottom))' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', margin: '0 0 16px' }}>
          <h1 style={{ fontFamily: 'Quicksand, sans-serif', fontWeight: 700, fontSize: 26, margin: 0 }}>Accueil PING</h1>
          <span style={{ padding: '9px 16px', borderRadius: 999, background: '#FBE3DC', color: '#B5482E', fontWeight: 700, fontSize: 15 }}>Hub</span>
        </div>

        {needKey && (
          <div style={{ background: '#fff', border: '2px solid #B5482E', borderRadius: 18, padding: 16, margin: '0 0 16px' }}>
            <b style={{ display: 'block', fontSize: 16, marginBottom: 8 }}>Cet appareil n’est pas encore enregistré</b>
            <span style={{ display: 'block', fontSize: 14, color: '#4E6470', marginBottom: 10 }}>Collez votre lien privé du hub (ou la clé seule), une seule fois.</span>
            <input value={keyInput} onChange={e => setKeyInput(e.target.value)} placeholder="Lien privé ou clé" autoCapitalize="off" autoCorrect="off" spellCheck={false}
              style={{ width: '100%', boxSizing: 'border-box', minHeight: 48, borderRadius: 12, border: '1px solid #CFDAD7', padding: '0 12px', fontSize: 16 }} />
            <button type="button" onClick={saveKey} style={{ ...pill, width: '100%', marginTop: 10, minHeight: 48, background: '#0B8374', color: '#fff', border: 'none' }}>Enregistrer cet appareil</button>
          </div>
        )}
        {note && <p role="status" style={{ fontSize: 15, fontWeight: 600, color: '#0B6B5F', margin: '0 0 14px' }}>{note}</p>}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 16 }}>
          {ROLES.map(r => (
            <button key={r.key} type="button" onClick={() => open(r)} disabled={busy === r.key} style={{ ...tile, background: GRAD[r.key] }}>
              <span style={badge}><Svg d={ICON[r.key]} s={26} /></span>
              <b style={tileTitle}>{busy === r.key ? 'Ouverture…' : r.label}</b>
              <span style={tileSub}>{SUB[r.key]}</span>
            </button>
          ))}
          <button type="button" onClick={() => open(PARRAIN)} disabled={busy === 'client'} style={{ ...tile, background: GRAD.parrain }}>
            <span style={badge}><Svg d={GIFT} s={26} /></span>
            <b style={tileTitle}>{busy === 'client' ? 'Ouverture…' : 'Parrainer'}</b>
            <span style={tileSub}>Mon lien et mon QR de parrainage</span>
          </button>
          <a href="#communication" style={{ ...tile, background: GRAD.comm, textDecoration: 'none' }}>
            <span style={badge}><Svg d={PLAY} s={26} /></span>
            <b style={tileTitle}>Communication</b>
            <span style={tileSub}>Vidéo et plaquettes</span>
          </a>
          <a href="#inviter" style={{ ...tile, background: GRAD.invite, textDecoration: 'none' }}>
            <span style={badge}><Svg d={SHARE} s={26} /></span>
            <b style={tileTitle}>Inviter</b>
            <span style={tileSub}>QR code et lien d’inscription</span>
          </a>
        </div>

 <section id="communication" style={{ marginTop: 20, padding: '16px 16px 18px', borderRadius: 20, background: '#fff', border: '1px solid #E7EDEB' }}>
          <h2 style={{ fontFamily: 'Quicksand, sans-serif', fontWeight: 700, fontSize: 20, margin: '0 0 12px' }}>Communication</h2>
          <div style={{ display: 'grid', gap: 10 }}>
            {COMM.map(c => (
              <div key={c.href} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '10px 12px', borderRadius: 14, border: '1px solid #E7EDEB' }}>
                <a href={c.href} target="_blank" rel="noopener" style={{ flex: 1, minWidth: 0, minHeight: 44, color: '#123644', textDecoration: 'none', display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
                  <b style={{ fontSize: 16 }}>{c.label}</b>
                  <span style={{ fontSize: 14, color: '#4E6470' }}>{c.sub}</span>
                </a>
                <button type="button" style={{ ...pill, minHeight: 44, padding: '8px 14px', fontSize: 15 }} onClick={async () => {
                  const url = window.location.origin + c.href
                  try { if (navigator.share) await navigator.share({ title: 'PING', text: c.label + ' — PING', url }); else { await navigator.clipboard.writeText(url); setNote('Lien copié : ' + c.label) } } catch { /* partage annulé */ }
                }}><Svg d={SHARE} s={16} />Envoyer</button>
              </div>
            ))}
          </div>
        </section>

        <section id="inviter" style={{ marginTop: 20, padding: '16px 16px 18px', borderRadius: 20, background: '#fff', border: '1px solid #E7EDEB', textAlign: 'center' }}>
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
