/** @type {import('next').NextConfig} */
const nextConfig = {
  // Aucune image n'utilise next/image : on coupe le service d'optimisation (failles GHSA signalées par npm audit, 21/11/2026).
  images: { unoptimized: true },
  async headers() {
    // En-têtes de sécurité (audit du 15/12/2026), pour toutes les pages.
    // - CSP appliquée : seulement ce qui ne peut pas casser l'affichage (pas d'encadrement par un autre site,
    //   pas de <base> ni de formulaire vers l'extérieur, pas de plugin).
    // - CSP complète en MODE OBSERVATION (Report-Only) : elle ne bloque rien ; la console du navigateur liste
    //   ce qu'elle bloquerait (Leaflet/OSM, OpenFreeMap, polices Google, Supabase, scan caméra). À durcir quand
    //   l'observation est vue propre. NON vérifiée à l'écran.
    // - Les fichiers statiques /admin.html etc. chargent des scripts de cdnjs.cloudflare.com et esm.sh.
    const supa = 'https://wmiawwaxwlvascyflpba.supabase.co wss://wmiawwaxwlvascyflpba.supabase.co'
    const enforce = "frame-ancestors 'self'; base-uri 'self'; object-src 'none'; form-action 'self'"
    const observe = [
      "default-src 'self'",
      "script-src 'self' 'unsafe-inline' 'unsafe-eval' https://cdnjs.cloudflare.com https://esm.sh",
      "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com https://cdnjs.cloudflare.com",
      "font-src 'self' data: https://fonts.gstatic.com",
      "img-src 'self' data: blob: https://*.tile.openstreetmap.org https://tiles.openfreemap.org https://wmiawwaxwlvascyflpba.supabase.co",
      `connect-src 'self' ${supa} https://nominatim.openstreetmap.org https://tiles.openfreemap.org https://geo.api.gouv.fr https://recherche-entreprises.api.gouv.fr https://esm.sh`,
      "media-src 'self' blob: data:",
      "worker-src 'self' blob:",
      "frame-src 'self'",
    ].join('; ')
    const securite = [
      { key: 'Content-Security-Policy', value: enforce },
      { key: 'Content-Security-Policy-Report-Only', value: observe },
      { key: 'Strict-Transport-Security', value: 'max-age=31536000; includeSubDomains' },
      { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
      { key: 'X-Content-Type-Options', value: 'nosniff' },
      { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
      // Caméra (scan du code) et position : seulement ce site. Micro, paiement, USB : coupés.
      { key: 'Permissions-Policy', value: 'camera=(self), geolocation=(self), microphone=(), payment=(), usb=(), interest-cohort=()' },
    ]
    return [
      { source: '/:path*', headers: securite },
      {
        source: '/:path(admin|demo|client|demo-parcours|presentation|parcours-navigable|landing-particulier|landing-pro|planche-de-marque|maquette-inscription-telephone|plaquettes|animation|animation-pro|animation-inscription|animation-ping|animation-client|animation-prestataire|animation-tuto|animation-tuto-absent|animation-courte|animation-courte-client|animation-courte-prestataire|bienvenue|plan-marketing|maquette|maquette-jouable|maquette-jouable-client|maquette-jouable-prestataire|maquette-jouable-admin).html',
        headers: [{ key: 'Cache-Control', value: 'no-cache, no-store, must-revalidate' }],
      },
      {
        source: '/:path(icon-64|icon-192|icon-512|apple-touch-icon|favicon).:ext(png|ico)',
        headers: [{ key: 'Cache-Control', value: 'no-cache, no-store, must-revalidate' }],
      },
    ]
  },
  async redirects() {
    return [
      // '/' pointait vers le fallback statique client.html "tant que la home React
      // n'etait pas portee" (commentaire historique) : /map EST la vraie app depuis
      // longtemps, mais la racine du site continuait a servir la maquette figee,
      // avec sa propre navigation limitee (elle ne bouge jamais l'URL, ce qui la
      // fait passer pour un bug de la vraie app). Direction sans ambiguite vers /map.
      { source: '/', destination: '/map', permanent: false },
      // Anciennes entrées du prototype (fallback retiré) : vers les vrais espaces.
      { source: '/client', destination: '/client/profil', permanent: false },
      { source: '/pro', destination: '/pro/carte', permanent: false },
      // L'ancienne vidéo enchaînait client puis prestataire : chaque rôle a désormais sa vidéo.
      { source: '/animation-ping', has: [{ type: 'query', key: 'role', value: 'pro' }], destination: '/animation-prestataire?role=pro', permanent: false },
      { source: '/animation-ping', destination: '/animation-client', permanent: false },
    ]
  },
  async rewrites() {
    return {
      beforeFiles: [
        // Fichiers de reference intacts (presentation, admin, marketing).
        { source: '/demo', destination: '/app.html' },
        { source: '/admin', destination: '/admin.html' },
        { source: '/presentation', destination: '/presentation.html' },
        { source: '/parcours-navigable', destination: '/parcours-navigable.html' },
        { source: '/demo-parcours', destination: '/demo-parcours.html' },
        { source: '/landing-particulier', destination: '/landing-particulier.html' },
        { source: '/landing-pro', destination: '/landing-pro.html' },
        { source: '/planche-de-marque', destination: '/planche-de-marque.html' },
        { source: '/maquette-inscription-telephone', destination: '/maquette-inscription-telephone.html' },
        { source: '/plaquettes', destination: '/plaquettes.html' },
        { source: '/animation', destination: '/animation.html' },
        { source: '/animation-pro', destination: '/animation-pro.html' },
        { source: '/animation-inscription', destination: '/animation-inscription.html' },
        { source: '/animation-ping', destination: '/animation-ping.html' },
        { source: '/animation-client', destination: '/animation-client.html' },
        { source: '/animation-prestataire', destination: '/animation-prestataire.html' },
        { source: '/animation-tuto', destination: '/animation-tuto.html' },
        { source: '/animation-tuto-absent', destination: '/animation-tuto-absent.html' },
        { source: '/animation-courte', destination: '/animation-courte.html' },
        { source: '/animation-courte-client', destination: '/animation-courte-client.html' },
        { source: '/animation-courte-prestataire', destination: '/animation-courte-prestataire.html' },
        { source: '/bienvenue', destination: '/bienvenue.html' },
        { source: '/plan-marketing', destination: '/plan-marketing.html' },
        { source: '/maquette', destination: '/maquette.html' },
        // Maquettes jouables de validation, une par profil (docs/claude/BRIEF-MAQUETTES-JOUABLES.md).
        { source: '/maquette-jouable', destination: '/maquette-jouable.html' },
        { source: '/maquette-jouable-client', destination: '/maquette-jouable-client.html' },
        { source: '/maquette-jouable-prestataire', destination: '/maquette-jouable-prestataire.html' },
        { source: '/maquette-jouable-admin', destination: '/maquette-jouable-admin.html' },
      ],
      // Plus de fallback vers le prototype client.html : une adresse inconnue
      // renvoie la vraie page « introuvable » (src/app/not-found.tsx, statut 404).
      // Le prototype reste servi tel quel sur /client.html.
    }
  },
}
module.exports = nextConfig
