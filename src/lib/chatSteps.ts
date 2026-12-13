// Étapes du chat (Romain, 13/12/2026 : « peu d'informations, claires, esthétiques, mise en forme propre »).
// Un message automatique devient UNE ligne : pictogramme, titre court, heure ; une précision courte en dessous ;
// le texte complet reste disponible derrière « Détails ». Rien n'est perdu, rien n'est réécrit en base.

export type StepTone = 'ok' | 'warn' | 'info'
export type ChatStep = { title: string; sub?: string; time?: string; details?: string; tone: StepTone }

const CUT = 56

export function chatStep(body: string): ChatStep {
  let t = (body || '').trim()
  let tone: StepTone = 'info'
  if (/^✓/.test(t)) tone = 'ok'
  if (/^(✕|⚠)/.test(t) || /\b(litige|annul|refus|expir|bloqu|retard|alerte)/i.test(t.slice(0, 60))) tone = 'warn'
  t = t.replace(/^[✓✕→⚠•\s]+/, '')

  // Tête : avant « — », sinon la première phrase.
  let head = t, rest = ''
  const dash = t.indexOf(' — ')
  if (dash > 0) { head = t.slice(0, dash); rest = t.slice(dash + 3) }
  else {
    const dot = t.search(/\.\s/)
    if (dot > 0 && dot < 90) { head = t.slice(0, dot); rest = t.slice(dot + 2) }
  }

  // Heure « à 12:49 » sortie du titre.
  let time: string | undefined
  const tm = head.match(/\s(?:à|a)\s(\d{1,2}[:h]\d{2})\b/)
  if (tm && !/(lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche|\d{1,2} (janv|févr|mars|avr|mai|juin|juil|août|sept|oct|nov|déc))/i.test(head)) {
    time = tm[1].replace('h', ':'); head = head.replace(tm[0], '')
  }

  // « Titre : précision » quand la précision est courte.
  let title = head.trim(), sub: string | undefined
  const colon = title.indexOf(' : ')
  if (colon > 0 && colon < 40) {
    const after = title.slice(colon + 3).trim()
    title = title.slice(0, colon).trim()
    if (after.length <= CUT) sub = after; else rest = after + (rest ? ' ' + rest : '')
  }
  if (title.length > CUT) { rest = title + (rest ? ' ' + rest : ''); title = title.slice(0, title.lastIndexOf(' ', CUT - 1)) + '…' }
  title = title.charAt(0).toUpperCase() + title.slice(1)
  rest = rest.trim()
  // Sans précision : la première partie du reste, si elle est courte (« arrivée estimée dans 10 min »).
  if (!sub && rest) {
    const m = rest.match(/^(.+?)(?: — |\.\s|$)/)
    if (m && m[1].length <= CUT) { sub = m[1].replace(/\.$/, ''); rest = rest.slice(m[0].length).trim() }
  }
  return { title, sub, time, details: rest && rest !== sub ? rest : undefined, tone }
}
