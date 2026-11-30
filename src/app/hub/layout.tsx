import type { Metadata } from 'next'

// Hub de Romain : écran d'accès rapide, installable sur l'écran d'accueil du téléphone.
// Manifeste à lui (démarre sur /hub, pas sur /map). Pas d'indexation.
export const metadata: Metadata = {
  title: 'PING Hub',
  description: 'Accès rapide à PING : Admin, Pro, Client.',
  manifest: '/hub-manifest.webmanifest',
  robots: { index: false, follow: false },
  appleWebApp: { capable: true, statusBarStyle: 'black-translucent', title: 'PING Hub' },
}

export default function HubLayout({ children }: { children: React.ReactNode }) {
  return children
}
