"use client"
// « Ajouter à mon agenda » (Romain, 13/12/2026) : le rendez-vous confirmé part dans Google Agenda ou dans le
// calendrier du téléphone (fichier .ics, lu par iPhone, Android, Outlook). Aucune donnée envoyée à PING ni à un tiers :
// le lien Google est ouvert par la personne, le fichier est créé sur le téléphone.

type Props = { txId: string; start: string; minutes: number; title: string; place?: string | null }

const stamp = (d: Date) => d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '')

export default function AddToCalendar({ txId, start, minutes, title, place }: Props) {
  const s = new Date(start), e = new Date(s.getTime() + Math.max(30, minutes) * 60000)
  const url = typeof window !== 'undefined' ? `${window.location.origin}/mission/${txId}/chat` : ''
  const details = `Rendez-vous PING. Conversation, codes et QR : ${url}`
  const google = `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${encodeURIComponent(title)}&dates=${stamp(s)}/${stamp(e)}&details=${encodeURIComponent(details)}${place ? `&location=${encodeURIComponent(place)}` : ''}`
  function ics() {
    const esc = (t: string) => t.replace(/[\\,;]/g, m => '\\' + m).replace(/\n/g, '\\n')
    const body = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//PING//FR', 'BEGIN:VEVENT', `UID:${txId}@ping`, `DTSTAMP:${stamp(new Date())}`,
      `DTSTART:${stamp(s)}`, `DTEND:${stamp(e)}`, `SUMMARY:${esc(title)}`, `DESCRIPTION:${esc(details)}`, place ? `LOCATION:${esc(place)}` : '',
      'BEGIN:VALARM', 'TRIGGER:-PT1H', 'ACTION:DISPLAY', `DESCRIPTION:${esc(title)}`, 'END:VALARM', 'END:VEVENT', 'END:VCALENDAR'].filter(Boolean).join('\r\n')
    const a = document.createElement('a')
    a.href = URL.createObjectURL(new Blob([body], { type: 'text/calendar;charset=utf-8' }))
    a.download = 'rendez-vous-ping.ics'
    document.body.appendChild(a); a.click(); a.remove()
  }
  const btn: React.CSSProperties = { flex: 1, minWidth: 0, minHeight: 44, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', borderRadius: 999, border: '1px solid #CFDAD7', background: '#fff', color: '#0B6B5F', fontWeight: 700, fontSize: 14, textDecoration: 'none', cursor: 'pointer', fontFamily: 'Inter, sans-serif', whiteSpace: 'nowrap' }
  return (
    <div style={{ marginTop: 10 }}>
      <div style={{ fontSize: 13, color: '#4E6470', marginBottom: 6 }}>Ajouter à mon agenda (rappel 1 h avant)</div>
      <div style={{ display: 'flex', gap: 8 }}>
        <a href={google} target="_blank" rel="noopener noreferrer" style={btn}>Google Agenda</a>
        <button type="button" onClick={ics} style={btn}>iPhone / autre</button>
      </div>
    </div>
  )
}
