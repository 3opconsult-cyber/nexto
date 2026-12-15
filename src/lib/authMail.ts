// E-mails d'authentification (mot de passe oublié, confirmation d'inscription) : outils partagés.
// Ces e-mails partent de Supabase Auth (SMTP réglé dans Supabase, pas ici). Voir docs/claude/EMAIL-RESEND-A-FAIRE.md.

/** Adresse de production : le lien reçu par e-mail doit toujours y mener (jamais une adresse de prévisualisation). */
const PROD_URL = 'https://nexto-eta.vercel.app'

/** Base des liens d'e-mail : adresse locale en développement, sinon NEXT_PUBLIC_APP_URL, sinon la production. */
export function authBaseUrl(): string {
  if (typeof window !== 'undefined') {
    const h = window.location.hostname
    if (h === 'localhost' || h === '127.0.0.1') return window.location.origin
  }
  const env = (process.env.NEXT_PUBLIC_APP_URL || '').trim().replace(/\/+$/, '')
  return /^https:\/\//.test(env) ? env : PROD_URL
}

export const RESET_URL = () => `${authBaseUrl()}/auth/reset`
export const CONFIRM_URL = (next?: string | null) =>
  `${authBaseUrl()}/auth/callback${next ? `?next=${encodeURIComponent(next)}` : ''}`

export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
export const RESEND_DELAY_S = 60

/** Règles du mot de passe (affichées et contrôlées avec les mêmes critères). */
export const PASSWORD_RULES = [
  { id: 'len', label: 'Au moins 8 caractères', test: (p: string) => p.length >= 8 },
  { id: 'letter', label: 'Au moins une lettre', test: (p: string) => /[A-Za-zÀ-ÿ]/.test(p) },
  { id: 'digit', label: 'Au moins un chiffre', test: (p: string) => /\d/.test(p) },
] as const

export const passwordOk = (p: string) => PASSWORD_RULES.every(r => r.test(p))

type AuthErr = { message?: string; status?: number; code?: string } | null | undefined

/** Traduit une erreur d'envoi d'e-mail Supabase en phrase lisible (jamais d'indice sur l'existence du compte). */
export function mailErrorMessage(error: AuthErr, fallback: string): string {
  if (!error) return ''
  const msg = (error.message || '').toLowerCase()
  const code = error.code || ''
  if (error.status === 429 || code.includes('rate_limit') || msg.includes('rate limit') || msg.includes('security purposes')) {
    const wait = msg.match(/after (\d+) second/)
    return wait
      ? `Un e-mail vient déjà d’être demandé. Patientez ${wait[1]} secondes avant d’en redemander un.`
      : 'Trop de demandes en peu de temps. Réessayez dans quelques minutes.'
  }
  if (msg.includes('failed to fetch') || msg.includes('network')) return 'Connexion impossible : vérifiez votre réseau puis réessayez.'
  return fallback
}

/** Explique un lien reçu par e-mail refusé (lu dans l'adresse : ?error_code=… ou #error_description=…). */
export function linkErrorMessage(url: string): string | null {
  if (!/error(_code|_description)?=/.test(url)) return null
  if (/otp_expired|expired/i.test(url)) return 'Ce lien a expiré ou a déjà servi. Chaque lien ne marche qu’une fois et pendant un temps limité.'
  return 'Ce lien n’est pas valable.'
}
