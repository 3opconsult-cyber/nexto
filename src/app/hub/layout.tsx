import type { Metadata } from 'next'

// Hub installable sur l'écran d'accueil (30/11, Romain) : manifeste à lui, l'icône « PING Hub » rouvre /hub
// (le manifeste général de l'application démarre sur /map). La page elle-même n'est pas modifiée ici.
export const metadata: Metadata = {
  title: 'PING Hub',
  manifest: '/hub-manifest.webmanifest',
  robots: { index: false, follow: false },
  appleWebApp: { capable: true, statusBarStyle: 'black-translucent', title: 'PING Hub' },
}

export default function HubLayout({ children }: { children: React.ReactNode }) {
  return children
}
