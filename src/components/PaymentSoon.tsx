"use client"

/**
 * Ligne « Paiement en ligne bientôt », à l'endroit où l'on s'attend à saisir une carte (écran de commande),
 * tant que le paiement en ligne est éteint (séquestre éteint, D-19). Aucune saisie de carte : c'est une information.
 * Pictogramme SVG, langage déclaratif. Utilisé par : src/app/mission/[id]/commande/page.tsx.
 */
export default function PaymentSoon() {
  return (
    <div role="note" data-payment-soon style={{ display: 'flex', alignItems: 'center', gap: 12, minHeight: 56, padding: '10px 14px', borderRadius: 14, background: 'rgba(18,179,156,.08)' }}>
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#0B8374" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ flexShrink: 0 }}>
        <rect x="2.5" y="5" width="19" height="14" rx="2.5" /><path d="M2.5 10h19" /><path d="M6 15h4" />
      </svg>
      <span style={{ minWidth: 0 }}>
        <span style={{ display: 'block', fontFamily: 'Quicksand, sans-serif', fontWeight: 700, fontSize: 16, color: '#123644' }}>Paiement en ligne bientôt</span>
        <span style={{ display: 'block', fontSize: 14, color: '#4E6470', lineHeight: 1.45, marginTop: 1 }}>Pour l’instant, le règlement se fait par virement sur facture. Aucune carte n’est demandée.</span>
      </span>
    </div>
  )
}
