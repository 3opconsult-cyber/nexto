"use client"
// Une carte par étape (15/12/2026, Romain : « un seul geste par étape, pictogrammes trop petits ») :
// numéro et titre en gros, pictogramme de 26 px dans une pastille de 48 px. Utilisé par la réservation et par Mes matchs.
import type { ReactNode } from 'react'

// Une carte par étape : numéro et titre en gros, pictogramme de 26 px dans une pastille de 48 px (15/12/2026, Romain).
export const STEP_ICON = {
  svc: <path d="M12 3l1.9 5.4L19.5 10l-5.6 1.7L12 17l-1.9-5.3L4.5 10l5.6-1.6zM19 16l.8 2.2L22 19l-2.2.8L19 22l-.8-2.2L16 19l2.2-.8z" />,
  cal: <><rect x="3.5" y="5" width="17" height="15" rx="3" /><path d="M3.5 10h17M8 3v4M16 3v4" /></>,
  chat: <path d="M5 4h14a2 2 0 012 2v9a2 2 0 01-2 2h-8l-5 4v-4H5a2 2 0 01-2-2V6a2 2 0 012-2z" />,
  repeat: <path d="M17 2l3 3-3 3M20 5H8a4 4 0 00-4 4v1M7 22l-3-3 3-3M4 19h12a4 4 0 004-4v-1" />,
  pin: <><path d="M12 21s7-6.2 7-11a7 7 0 10-14 0c0 4.8 7 11 7 11z" /><circle cx="12" cy="10" r="2.5" /></>,
  card: <><rect x="3" y="5" width="18" height="14" rx="3" /><path d="M3 10h18" /></>,
  radar: <><circle cx="12" cy="12" r="9" /><circle cx="12" cy="12" r="5" /><circle cx="12" cy="12" r="1.2" /></>,
  euro: <path d="M17 6.5A6.5 6.5 0 007 8.6M17 17.5a6.5 6.5 0 01-10-2.1M5 10.5h8M5 13.5h8" />,
  bell: <path d="M6 17V11a6 6 0 1112 0v6l1.5 2h-15zM10 21h4" />,
}
export default function StepCard({ n, title, icon, sub, children }: { n: number; title: string; icon: ReactNode; sub?: string; children: ReactNode }) {
  return (
    <section data-step-card={n} style={{ background: '#fff', borderRadius: 20, padding: 18, marginBottom: 16, boxShadow: '0 1px 0 #E3EAE8, 0 6px 18px rgba(18,54,68,.05)', scrollMarginBottom: 220 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 16 }}>
        <span style={{ flex: 'none', width: 48, height: 48, borderRadius: 16, background: '#EAF3F1', display: 'grid', placeItems: 'center' }}>
          <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="#0B8374" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{icon}</svg>
        </span>
        <span style={{ flex: 1, minWidth: 0 }}>
          <h2 style={{ font: '700 21px/1.3 Quicksand, sans-serif', color: '#123644', margin: 0 }}>{n}. {title}</h2>
          {sub && <span style={{ display: 'block', fontSize: 15, lineHeight: 1.4, color: '#4E6470', marginTop: 2, overflowWrap: 'anywhere' }}>{sub}</span>}
        </span>
      </div>
      {children}
    </section>
  )
}

