"use client"
// Grosses pastilles pour choisir un jour puis une heure (15/12/2026, Romain : « on ne voit rien, trop petit »).
// Jours : 4 pastilles entières à la fois (jamais coupées au repos), défilement par pastille, ombre à droite tant qu'il en reste.
// Heures : grille de 3 pastilles de 56 px. Utilisé par DayTimePicker (mode `big`) et par SlotPicker (créneaux du prestataire).
import { useEffect, useRef, useState } from 'react'

const pad = (n: number) => String(n).padStart(2, '0')
export const localDayKey = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`

export type StripDay = { key: string; d: Date; today?: boolean }

export function DayStrip({ days, value, onPick }: { days: StripDay[]; value: string; onPick: (key: string) => void }) {
  const ref = useRef<HTMLDivElement>(null)
  const [ends, setEnds] = useState({ start: true, end: false })
  const check = () => { const el = ref.current; if (el) setEnds({ start: el.scrollLeft <= 2, end: el.scrollLeft + el.clientWidth >= el.scrollWidth - 2 }) }
  // Le jour choisi est toujours ramené à gauche de la bande : il n'est jamais coupé.
  useEffect(() => {
    const el = ref.current; if (!el) return
    const btn = el.querySelector<HTMLElement>(`[data-k="${value}"]`)
    if (btn) el.scrollTo({ left: Math.max(0, btn.offsetLeft - el.offsetLeft), behavior: 'auto' })
    check()
  }, [value, days.length]) // eslint-disable-line react-hooks/exhaustive-deps
  const page = (dir: 1 | -1) => { const el = ref.current; if (el) el.scrollBy({ left: dir * (el.clientWidth + 10), behavior: 'smooth' }) }
  const cur = days.find(x => x.key === value) ?? days[0]
  const arrow = (dir: 1 | -1, off: boolean): React.CSSProperties => ({ width: 48, height: 48, borderRadius: '50%', border: 'none', background: off ? '#F3F6F5' : '#EEF3F2', color: off ? '#B7C3C0' : '#123644', cursor: off ? 'default' : 'pointer', display: 'grid', placeItems: 'center', padding: 0, flex: 'none' })
  return (
    <div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10 }}>
        <b style={{ flex: 1, minWidth: 0, fontFamily: 'Quicksand, sans-serif', fontSize: 18, color: '#123644', textTransform: 'capitalize' }}>{cur ? cur.d.toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' }) : ''}</b>
        <button type="button" aria-label="Jours précédents" disabled={ends.start} onClick={() => page(-1)} style={arrow(-1, ends.start)}>
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M15 18l-6-6 6-6" /></svg>
        </button>
        <button type="button" aria-label="Jours suivants" disabled={ends.end} onClick={() => page(1)} style={arrow(1, ends.end)}>
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M9 18l6-6-6-6" /></svg>
        </button>
      </div>
      <div ref={ref} onScroll={check} role="listbox" aria-label="Jour"
        style={{ display: 'flex', gap: 10, overflowX: 'auto', scrollSnapType: 'x mandatory', scrollbarWidth: 'none', WebkitOverflowScrolling: 'touch' }}>
        {days.map(x => {
          const on = x.key === value
          return (
            <button key={x.key} type="button" role="option" aria-selected={on} data-k={x.key} onClick={() => onPick(x.key)}
              style={{ flex: '0 0 calc((100% - 30px) / 4)', minWidth: 0, scrollSnapAlign: 'start', minHeight: 92, padding: '8px 0', borderRadius: 16, border: 'none', cursor: 'pointer', textAlign: 'center', fontFamily: 'Inter, sans-serif',
                background: on ? '#0B8374' : '#EEF3F2', color: on ? '#fff' : '#123644' }}>
              <span style={{ display: 'block', fontSize: 15, fontWeight: 600, textTransform: 'capitalize' }}>{x.today ? 'Auj.' : x.d.toLocaleDateString('fr-FR', { weekday: 'short' }).replace('.', '')}</span>
              <span style={{ display: 'block', fontSize: 26, lineHeight: 1.2, fontWeight: 700, fontFamily: 'Quicksand, sans-serif' }}>{x.d.getDate()}</span>
              <span style={{ display: 'block', fontSize: 15, fontWeight: 600 }}>{x.d.toLocaleDateString('fr-FR', { month: 'short' }).replace('.', '')}</span>
            </button>
          )
        })}
      </div>
    </div>
  )
}

export function TimeGrid({ items, value, onPick, isDisabled }: { items: string[]; value: string; onPick: (t: string) => void; isDisabled?: (t: string) => boolean }) {
  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 10 }}>
      {items.map(t => {
        const off = !!isDisabled?.(t), on = value === t
        return (
          <button key={t} type="button" disabled={off} aria-pressed={on} onClick={() => onPick(t)}
            style={{ minHeight: 56, padding: '0 4px', border: 'none', borderRadius: 14, fontFamily: 'Inter, sans-serif', fontWeight: 700, fontSize: 17, cursor: off ? 'default' : 'pointer',
              background: on ? '#0B8374' : off ? '#F3F6F5' : '#EEF3F2', color: on ? '#fff' : off ? '#A5B3B9' : '#123644' }}>
            {t.replace(':', ' h ')}
          </button>
        )
      })}
    </div>
  )
}

// Créneaux publiés par le prestataire : jours qui ont un créneau, puis ses horaires.
export function SlotPicker({ slots, value, onPick }: { slots: { id: string; starts_at: string }[]; value: string | null; onPick: (id: string) => void }) {
  const byDay = new Map<string, { id: string; t: string }[]>()
  const dayOf = new Map<string, Date>()
  for (const s of slots) {
    const d = new Date(s.starts_at), k = localDayKey(d)
    if (!byDay.has(k)) { byDay.set(k, []); dayOf.set(k, d) }
    byDay.get(k)!.push({ id: s.id, t: `${pad(d.getHours())}:${pad(d.getMinutes())}` })
  }
  const keys = Array.from(byDay.keys()).sort()
  const chosenDay = value ? keys.find(k => byDay.get(k)!.some(x => x.id === value)) : undefined
  const [picked, setPicked] = useState<string | null>(null)
  const day = (picked && byDay.has(picked) ? picked : null) || chosenDay || keys[0]
  if (!day) return null
  const todayKey = localDayKey(new Date())
  const list = byDay.get(day)!.sort((a, b) => a.t.localeCompare(b.t))
  const chosenT = list.find(x => x.id === value)?.t || ''
  return (
    <div>
      <DayStrip days={keys.map(k => ({ key: k, d: dayOf.get(k)!, today: k === todayKey }))} value={day} onPick={setPicked} />
      <div style={{ height: 14 }} />
      <TimeGrid items={list.map(x => x.t)} value={chosenT} onPick={t => { const s = list.find(x => x.t === t); if (s) onPick(s.id) }} />
    </div>
  )
}
