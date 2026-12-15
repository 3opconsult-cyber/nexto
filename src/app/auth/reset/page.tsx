"use client"
import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { Sign } from '@/components/Brand'
import { EMAIL_RE, PASSWORD_RULES, RESEND_DELAY_S, RESET_URL, linkErrorMessage, mailErrorMessage, passwordOk } from '@/lib/authMail'
import { useCooldown } from '@/lib/useCooldown'

const inputStyle: React.CSSProperties = {
  width: '100%', minHeight: 56, padding: '14px 52px 14px 16px', border: '1.5px solid #CFDAD7', borderRadius: 14,
  fontSize: 17, fontFamily: 'Inter, sans-serif', fontWeight: 600, color: '#123644', outline: 'none', background: '#fff',
}
const labelStyle: React.CSSProperties = { display: 'block', fontSize: 16, fontWeight: 600, color: '#123644', marginBottom: 8 }
const primaryBtn: React.CSSProperties = {
  width: '100%', minHeight: 56, border: 'none', borderRadius: 16, background: '#0B8374', color: '#fff',
  fontFamily: 'Quicksand, sans-serif', fontWeight: 700, fontSize: 18, cursor: 'pointer',
}
const noteStyle: React.CSSProperties = { color: '#4E6470', fontSize: 15, lineHeight: 1.55, margin: 0 }

function EyeIcon({ off }: { off: boolean }) {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#4E6470" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {off
        ? <><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24" /><path d="M1 1l22 22" /></>
        : <><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" /><circle cx="12" cy="12" r="3" /></>}
    </svg>
  )
}

function RuleIcon({ ok }: { ok: boolean }) {
  return ok
    ? <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#0B8374" strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10" /><path d="M8 12.5l3 3 5-6" /></svg>
    : <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#8A9BA3" strokeWidth={2} aria-hidden="true"><circle cx="12" cy="12" r="10" /></svg>
}

// Arrivée depuis le lien reçu par e-mail : Supabase ouvre une session de récupération,
// on demande alors un nouveau mot de passe. Lien refusé ou expiré : on propose d'en recevoir un autre (délai 60 s).
export default function ResetPage() {
  const router = useRouter()
  const [ready, setReady] = useState(false)
  const [expired, setExpired] = useState(false)
  const [linkMsg, setLinkMsg] = useState('')
  const [pw, setPw] = useState('')
  const [pw2, setPw2] = useState('')
  const [show, setShow] = useState(false)
  const [error, setError] = useState('')
  const [done, setDone] = useState(false)
  const [loading, setLoading] = useState(false)
  // Nouvelle demande de lien depuis cet écran.
  const [email, setEmail] = useState('')
  const [sendBusy, setSendBusy] = useState(false)
  const [sendInfo, setSendInfo] = useState('')
  const [sendErr, setSendErr] = useState('')
  const wait = useCooldown()

  useEffect(() => {
    const supabase = createClient()
    const { data: sub } = supabase.auth.onAuthStateChange((ev, session) => {
      if (session && (ev === 'PASSWORD_RECOVERY' || ev === 'SIGNED_IN' || ev === 'INITIAL_SESSION')) setReady(true)
    })
    supabase.auth.getSession().then(({ data }) => { if (data.session) setReady(true) })
    // Lien invalide : Supabase renvoie l'erreur dans l'adresse (#error_description=… ou ?error_description=…).
    try {
      const m = linkErrorMessage(window.location.hash + '&' + window.location.search)
      if (m) { setLinkMsg(m); setExpired(true) }
    } catch { }
    // Sans session après 8 s : lien expiré, déjà utilisé, ou ouvert dans un autre navigateur que celui de la demande.
    const t = setTimeout(() => setExpired(true), 8000)
    return () => { sub.subscription.unsubscribe(); clearTimeout(t) }
  }, [])

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setError('')
    if (!passwordOk(pw)) { setError('Le mot de passe ne respecte pas encore toutes les règles ci-dessous.'); return }
    if (pw !== pw2) { setError('Les deux mots de passe ne sont pas identiques.'); return }
    setLoading(true)
    const { error } = await createClient().auth.updateUser({ password: pw })
    setLoading(false)
    if (error) {
      const m = (error.message || '').toLowerCase()
      if (m.includes('different from the old')) setError('Choisissez un mot de passe différent de l’ancien.')
      else if (m.includes('weak') || m.includes('least') || m.includes('should')) setError('Mot de passe trop faible : au moins 8 caractères, avec des lettres et des chiffres.')
      else if (m.includes('session') || m.includes('jwt') || m.includes('not authenticated')) setError('Le lien a expiré. Demandez-en un nouveau depuis la page de connexion.')
      else setError('Impossible de changer le mot de passe. Le lien a peut-être expiré : demandez-en un nouveau depuis la page de connexion.')
      return
    }
    setDone(true)
    setTimeout(() => router.push('/map'), 1500)
  }

  async function sendNewLink(e: React.FormEvent) {
    e.preventDefault()
    if (sendBusy || wait.left > 0) return
    setSendErr(''); setSendInfo('')
    const addr = email.trim()
    if (!EMAIL_RE.test(addr)) { setSendErr('Indiquez une adresse e-mail valide, par exemple prenom.nom@exemple.fr.'); return }
    setSendBusy(true)
    let err: { message?: string; status?: number; code?: string } | null = null
    try { err = (await createClient().auth.resetPasswordForEmail(addr, { redirectTo: RESET_URL() })).error } catch { err = { message: 'network' } }
    setSendBusy(false)
    if (err) { setSendErr(mailErrorMessage(err, 'L’envoi du lien a échoué. Réessayez dans un instant.')); return }
    wait.start(RESEND_DELAY_S)
    setSendInfo('Si un compte existe pour cet email, un nouveau lien vient d’y être envoyé. Ouvrez-le dans ce navigateur. Pensez à regarder dans les indésirables.')
  }

  return (
    <div style={{ minHeight: '100vh', background: '#F3F6F5', fontFamily: 'Inter, sans-serif', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20 }}>
      <div style={{ width: '100%', maxWidth: 400, background: '#fff', borderRadius: 24, padding: '28px 24px', boxShadow: '0 8px 30px rgba(18,54,68,.08)' }}>
        <div style={{ marginBottom: 14 }}><Sign /></div>
        <h1 style={{ fontFamily: 'Quicksand, sans-serif', fontWeight: 700, fontSize: 24, color: '#123644', margin: '0 0 12px' }}>Nouveau mot de passe</h1>
        {done ? (
          <p role="status" style={{ color: '#0B6F63', fontSize: 16, fontWeight: 600, lineHeight: 1.55, margin: 0 }}>Mot de passe modifié. Redirection en cours…</p>
        ) : !ready ? (
          expired ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
              <p role="alert" style={{ ...noteStyle, color: '#B3402F', fontWeight: 600 }}>{linkMsg || 'Ce lien n’est plus valable : il a expiré, il a déjà servi, ou il a été ouvert dans un autre navigateur que celui où vous l’avez demandé.'}</p>
              <form onSubmit={sendNewLink} noValidate style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                <div>
                  <label htmlFor="reset-email" style={labelStyle}>Recevoir un nouveau lien</label>
                  <input id="reset-email" type="email" autoComplete="email" inputMode="email" autoCapitalize="none" autoCorrect="off" placeholder="Votre email" value={email} onChange={e => setEmail(e.target.value)} style={{ ...inputStyle, paddingRight: 16 }} />
                </div>
                {sendErr && <p role="alert" style={{ ...noteStyle, color: '#B3402F', fontWeight: 600 }}>{sendErr}</p>}
                {sendInfo && <p role="status" style={{ ...noteStyle, color: '#0B6F63', fontWeight: 600 }}>{sendInfo}</p>}
                <button type="submit" disabled={sendBusy || wait.left > 0} style={{ ...primaryBtn, opacity: sendBusy || wait.left > 0 ? .6 : 1 }}>
                  {sendBusy ? 'Envoi…' : wait.left > 0 ? `Renvoyer le lien (${wait.left} s)` : sendInfo ? 'Renvoyer le lien' : 'Envoyer le lien'}
                </button>
              </form>
              <Link href="/auth/login" style={{ display: 'inline-flex', alignItems: 'center', minHeight: 48, color: '#0B8374', fontWeight: 700, fontSize: 16 }}>Retour à la connexion</Link>
            </div>
          ) : <p style={noteStyle}>Vérification du lien…</p>
        ) : (
          <form onSubmit={submit} noValidate style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
            <p style={noteStyle}>Choisissez un nouveau mot de passe.</p>
            <div>
              <label htmlFor="new-pw" style={labelStyle}>Nouveau mot de passe</label>
              <div style={{ position: 'relative' }}>
                <input id="new-pw" type={show ? 'text' : 'password'} autoComplete="new-password" value={pw} onChange={e => setPw(e.target.value)} style={inputStyle} />
                <button type="button" onClick={() => setShow(s => !s)} aria-label={show ? 'Masquer le mot de passe' : 'Afficher le mot de passe'}
                  style={{ position: 'absolute', right: 4, top: '50%', transform: 'translateY(-50%)', width: 48, height: 48, border: 'none', background: 'none', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}>
                  <EyeIcon off={show} />
                </button>
              </div>
              <ul style={{ listStyle: 'none', margin: '10px 0 0', padding: 0, display: 'flex', flexDirection: 'column', gap: 6 }}>
                {PASSWORD_RULES.map(r => {
                  const ok = r.test(pw)
                  return (
                    <li key={r.id} style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 15, fontWeight: 600, color: ok ? '#0B6F63' : '#4E6470' }}>
                      <RuleIcon ok={ok} /><span>{r.label}</span>
                    </li>
                  )
                })}
              </ul>
            </div>
            <div>
              <label htmlFor="new-pw2" style={labelStyle}>Confirmer le mot de passe</label>
              <input id="new-pw2" type={show ? 'text' : 'password'} autoComplete="new-password" value={pw2} onChange={e => setPw2(e.target.value)} style={{ ...inputStyle, paddingRight: 16 }} />
            </div>
            {error && <p role="alert" style={{ ...noteStyle, color: '#B3402F', fontWeight: 600 }}>{error}</p>}
            <button type="submit" disabled={loading} style={{ ...primaryBtn, opacity: loading ? .6 : 1 }}>
              {loading ? 'Enregistrement…' : 'Enregistrer'}
            </button>
          </form>
        )}
      </div>
    </div>
  )
}
