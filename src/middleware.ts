import { NextResponse, type NextRequest } from 'next/server'
import { createServerClient, type CookieOptions } from '@supabase/ssr'

// La vraie protection est un vrai compte avec is_admin=true.
// Cle de secours optionnelle : variable d'environnement ADMIN_FALLBACK_KEY (Vercel, production), jamais ecrite
// dans le code. Sans cette variable, le secours est desactive.
const FALLBACK_KEY = process.env.ADMIN_FALLBACK_KEY || ''

async function fingerprint(key: string) {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('ping_admin:' + key))
  return Array.from(new Uint8Array(d)).map(b => b.toString(16).padStart(2, '0')).join('')
}

export async function middleware(request: NextRequest) {
  const path = request.nextUrl.pathname
  // /admin (réécrit vers /admin.html), /admin/* et l'accès direct au fichier statique /admin.html
  // (qc-production B5 : il s'ouvrait sans session). Les icônes et le manifeste (/admin-icon-*.png,
  // /admin-manifest.webmanifest) restent publics : ils ne sont pas dans le matcher ci-dessous.
  const isAdmin = path === '/admin' || path === '/admin.html' || path.startsWith('/admin/')
  if (!isAdmin) return NextResponse.next()

  let response = NextResponse.next({ request })

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      // @supabase/ssr 0.3 : get / set / remove (getAll / setAll serait ignoré en silence).
      cookies: {
        get(name: string) { return request.cookies.get(name)?.value },
        set(name: string, value: string, options: CookieOptions) {
          request.cookies.set({ name, value, ...options })
          response = NextResponse.next({ request })
          response.cookies.set({ name, value, ...options })
        },
        remove(name: string, options: CookieOptions) {
          request.cookies.set({ name, value: '', ...options })
          response = NextResponse.next({ request })
          response.cookies.set({ name, value: '', ...options })
        },
      },
    }
  )

  const { data: { user } } = await supabase.auth.getUser()

  if (user) {
    const { data: profile } = await supabase
      .from('profiles')
      .select('is_admin')
      .eq('id', user.id)
      .maybeSingle()
    if (profile?.is_admin) return response
  }

  // Secours (clé partagée) : DÉSACTIVÉ par défaut depuis l'audit sécurité du 15/12/2026, car le compte admin est actif
  // (le hub ouvre la vraie session). Passer la clé dans l'adresse (?key=) la laisse dans les journaux, l'historique
  // du navigateur et l'en-tête Referer. Pour le rallumer en urgence : ADMIN_FALLBACK_KEY et
  // ADMIN_FALLBACK_ALLOW_QUERY=1 sur Vercel (temporaire). Le cookie ne contient plus la clé mais son empreinte,
  // reste 8 h, et n'est envoyé qu'en HTTPS, au même site.
  if (FALLBACK_KEY && process.env.ADMIN_FALLBACK_ALLOW_QUERY === '1') {
    const fp = await fingerprint(FALLBACK_KEY)
    if (request.nextUrl.searchParams.get('key') === FALLBACK_KEY) {
      response.cookies.set('ping_admin', fp, { maxAge: 60 * 60 * 8, httpOnly: true, secure: true, sameSite: 'strict', path: '/' })
      return response
    }
    if (request.cookies.get('ping_admin')?.value === fp) return response
  }

  if (!user) {
    const url = request.nextUrl.clone()
    url.pathname = '/auth/login'
    url.search = '?next=' + encodeURIComponent(path === '/admin.html' ? '/admin' : path)
    return NextResponse.redirect(url)
  }
  return new NextResponse('Accès refusé — ce compte n’est pas administrateur. Connectez-vous avec 3op.consult@gmail.com', { status: 401 })
}

export const config = {
  matcher: ['/admin/:path*', '/admin', '/admin.html'],
}
