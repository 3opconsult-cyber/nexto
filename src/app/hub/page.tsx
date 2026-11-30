import Link from 'next/link'

// Hub : trois vignettes (Admin, Pro, Client) + ouvrir l'application. Rien d'autre.
// Aucun mot de passe ici : chaque vignette ouvre son espace ; si la session est encore valide sur le téléphone,
// on entre directement, sinon la page de connexion s'affiche (l'admin reste protégé par le middleware).
// QR code, parrainage et vidéo : en attente de décision (A-FAIRE, section Design).
const ICONS: Record<string, JSX.Element> = {
  admin: <><path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z" /><path d="M9 12l2 2 4-4" /></>,
  pro: <><rect x="3" y="7" width="18" height="13" rx="2" /><path d="M9 7V5a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v2M3 13h18" /></>,
  client: <><circle cx="12" cy="8" r="4" /><path d="M4 21a8 8 0 0 1 16 0" /></>,
  app: <><path d="M9 4L3 6v14l6-2 6 2 6-2V4l-6 2-6-2z" /><path d="M9 4v14M15 6v14" /></>,
}

const TILES = [
  { key: 'admin', label: 'Admin', sub: 'Pilotage PING', href: '/admin' },
  { key: 'pro', label: 'Pro', sub: 'Mon espace prestataire', href: '/pro/dashboard' },
  { key: 'client', label: 'Client', sub: 'Mon espace client', href: '/client/profil' },
]

export default function Hub() {
  return (
    <main style={{ minHeight: '100dvh', background: '#123644', color: '#fff', padding: '32px 16px 40px', fontFamily: 'Quicksand, Inter, sans-serif' }}>
      <div style={{ maxWidth: 480, margin: '0 auto' }}>
        <h1 style={{ fontSize: 28, fontWeight: 700, margin: 0 }}>PING</h1>
        <p style={{ fontSize: 15, color: 'rgba(255,255,255,.8)', margin: '4px 0 24px' }}>Accès rapide</p>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
          {TILES.map(t => (
            <Link key={t.key} href={t.href} style={{
              display: 'flex', flexDirection: 'column', gap: 10, minHeight: 132, padding: 16, borderRadius: 20,
              background: 'rgba(255,255,255,.08)', border: '1px solid rgba(255,255,255,.14)', color: '#fff', textDecoration: 'none',
            }}>
              <span style={{ width: 48, height: 48, borderRadius: 14, background: '#0B8374', display: 'grid', placeItems: 'center' }}>
                <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden>{ICONS[t.key]}</svg>
              </span>
              <span style={{ fontSize: 18, fontWeight: 700 }}>{t.label}</span>
              <span style={{ fontSize: 15, color: 'rgba(255,255,255,.78)', lineHeight: 1.3 }}>{t.sub}</span>
            </Link>
          ))}
        </div>

        <Link href="/map" style={{
          display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 10, minHeight: 56, marginTop: 16, borderRadius: 16,
          background: '#12B39C', color: '#fff', fontWeight: 700, fontSize: 17, textDecoration: 'none',
        }}>
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden>{ICONS.app}</svg>
          Ouvrir l&apos;application
        </Link>

        <p style={{ fontSize: 14, color: 'rgba(255,255,255,.7)', lineHeight: 1.5, marginTop: 24 }}>
          Pour l&apos;avoir sur votre téléphone : ouvrez cette page, puis « Ajouter à l&apos;écran d&apos;accueil » dans le menu du navigateur.
        </p>
      </div>
    </main>
  )
}
