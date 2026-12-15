// Réservation en étapes numérotées (maquette v11) : mobile 390x844, compte audit client.
// Parcourt « Prestation, Quand, Fréquence, Adresse, Paiement » jusqu'à l'écran de confirmation et vérifie le calcul
// « 4 réservations de X € = total Y € ». NE CRÉE AUCUNE RÉSERVATION : les appels book_service et book_slot sont
// bloqués côté navigateur (le compteur doit rester à 0).
//   BASE=http://localhost:3000 node scripts/e2e/reservation-etapes.mjs        (depuis la racine du dépôt)
// Écrit docs/maquette-ecarts-2026-11-23/*-5.jpg et reservation-etapes.json. Mot de passe des comptes audit : lu dans
// parcours.mjs, jamais recopié.
import { chromium } from 'playwright'
import fs from 'fs'

const BASE = process.env.BASE || 'http://localhost:3000'
const CLIENT = 'audit.client.claude@ping-demo.invalid'
const PRO_ID = 'b9f8cd9a-16de-4a36-afd8-10a2135ab970'
const PWD = process.env.AUDIT_PWD || fs.readFileSync(new URL('./parcours.mjs', import.meta.url), 'utf8').match(/PWD = '([^']+)'/)[1]
const OUT = new URL('../../docs/maquette-ecarts-2026-11-23/', import.meta.url).pathname
fs.mkdirSync(OUT, { recursive: true })
const res = { base: BASE, checks: [] }
const check = (k, v, ok) => { res.checks.push({ k, v, ok: !!ok }); console.log(ok ? 'OK' : 'KO', k, typeof v === 'string' ? v : JSON.stringify(v)); return ok }
const shot = (page, name) => page.screenshot({ path: `${OUT}${name}.jpg`, quality: 72, type: 'jpeg', fullPage: true })
const eur = c => new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR' }).format(c / 100)
const norm = s => s.replace(/[\s  ]+/g, ' ').trim()
const parseEur = s => { const m = norm(s).match(/(\d+(?:[ ]\d{3})*(?:,\d{1,2})?)\s*€/); return m ? Math.round(parseFloat(m[1].replace(/ /g, '').replace(',', '.')) * 100) : null }

const browser = await chromium.launch()
try {
  const c = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true, locale: 'fr-FR', timezoneId: 'Europe/Paris' })
  const page = await c.newPage()
  const errs = []; page.on('pageerror', e => errs.push(e.message.slice(0, 160)))
  let bookAttempts = 0
  await page.route(/\/rpc\/(book_service|book_slot)/, r => { bookAttempts++; r.abort() })
  await page.goto(BASE + '/auth/login', { waitUntil: 'networkidle' })
  await page.locator('input[type=email]').fill(CLIENT)
  await page.locator('input[type=password]').fill(PWD)
  await page.locator('button[type=submit], button:has-text("connecter")').first().click()
  await page.waitForTimeout(3500)

  // Date de départ : dans 3 jours à 10 h (heure locale du navigateur), comme un préremplissage venu de /map.
  const d = new Date(Date.now() + 3 * 86400000); d.setHours(10, 0, 0, 0)
  const when = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}T10:00`

  async function open(url) {
    await page.goto(BASE + url, { waitUntil: 'networkidle' }).catch(() => { })
    await page.waitForFunction(() => /Confirmer la réservation|Confirmer les|Demander un devis/.test(document.body.innerText), null, { timeout: 25000 }).catch(() => { })
    await page.waitForTimeout(1200)
  }
  const body = async () => norm(await page.locator('body').innerText())

  const next = async () => { await page.getByRole('button', { name: /^(Continuer|Voir le récapitulatif)$/ }).tap(); await page.waitForTimeout(500) }
  // 1. Sans préremplissage : assistant en 4 étapes (15/12), une seule visible à la fois, total toujours affiché.
  await open(`/mission/new?pro=${PRO_ID}`)
  let b = await body()
  check('étape 1 sur 4 « Votre commande » affichée', (b.match(/Étape \d sur 4/) || [''])[0], /Étape 1 sur 4/.test(b) && /Votre commande/.test(b))
  check('une seule étape visible (pas de « Quand ? » ni « Adresse » sous la commande)', '', !/Date et heure souhaitées/.test(b) && !/Fréquence/.test(b))
  check('total tout compris visible dès l’étape 1', (b.match(/Total tout compris[^A-Z]{0,20}/) || [''])[0], /Total tout compris\s+[\d\s,]+€/.test(b))
  await shot(page, 'reservation-etapes-5-app-complet')
  await next()
  b = await body()
  check('étape 2 « Quand ? »', '', /Étape 2 sur 4/.test(b) && /Date et heure souhaitées|Choisir un créneau|créneau/i.test(b))
  await next() // sans date : l'étape ne change pas, l'erreur est affichée
  b = await body()
  check('sans date, « Continuer » reste à l’étape 2 avec un message', '', /Étape 2 sur 4/.test(b) && /(Indiquez la date|Choisissez un créneau)/.test(b))

  // 2. Préremplissage depuis /map : date connue repliée (une ligne + Modifier), on avance jusqu'au récapitulatif.
  await open(`/mission/new?pro=${PRO_ID}&trade=menage&when=${encodeURIComponent(when)}&need=${encodeURIComponent('Ménage')}`)
  b = await body()
  await next() // -> 2 : la date venue de la carte est repliée sur une ligne
  const modifier = await page.getByRole('button', { name: /^Modifier/ }).count()
  check('étapes connues repliées avec « Modifier »', modifier, modifier >= 1)
  await shot(page, 'reservation-etapes-5-app-chaque-semaine')

  // 3. Fréquence « Chaque semaine » (étape 2) : « 4 réservations de X € = total Y € » au récapitulatif.
  const weekly = page.getByRole('button', { name: 'Chaque semaine (4 semaines)' })
  const hasWeekly = await weekly.count()
  if (check('bouton Chaque semaine présent (hors devis)', hasWeekly, hasWeekly === 1)) {
    const wb = await weekly.boundingBox()
    check('cible >= 44 px', `${Math.round(wb.width)}x${Math.round(wb.height)}`, wb.height >= 43.5)
    await weekly.tap()
    await page.waitForTimeout(500)
    await next(); await next() // -> 3 -> 4 (récapitulatif)
    b = await body()
    check('étape 4 « Récapitulatif » avec lignes Commande / Quand / Adresse', '', /Étape 4 sur 4/.test(b) && /Commande/.test(b) && /Quand/.test(b) && /Adresse/.test(b))
    const prixUn = parseEur(await page.locator('[data-testid="prix-un"]').innerText())
    const ligne = norm(await page.locator('[data-testid="rep-total"]').innerText().catch(() => ''))
    const m = ligne.match(/^(\d+) réservations de (.+?) = total (.+)$/)
    check('ligne « N réservations de X € = total Y € »', ligne, !!m)
    if (m) {
      const n = +m[1], x = parseEur(m[2]), y = parseEur(m[3])
      check('X = prix affiché pour une réservation', `${x} / ${prixUn}`, x === prixUn)
      check('total = N × X', `${n} x ${x} = ${y}`, y === n * x)
      check('4 réservations quand les 4 semaines existent', n, n === 4 || /Aucun créneau publié/.test(await body()))
    }
    await shot(page, 'reservation-etapes-5-app-prerempli')
    const bt = norm(await page.getByRole('button', { name: /^Confirmer/ }).innerText())
    check('bouton de confirmation affiche le total', bt, /Confirmer (la|les \d+) réservations? · /.test(bt))
  }
  // Cibles tactiles de la page.
  const petits = await page.evaluate(() => [...document.querySelectorAll('button, a[href], input[type=checkbox]')].filter(e => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && Math.min(r.width, r.height) < 43.5 }).map(e => `${(e.getAttribute('aria-label') || e.innerText || '').trim().slice(0, 28)} ${Math.round(e.getBoundingClientRect().width)}x${Math.round(e.getBoundingClientRect().height)}`))
  check('cibles < 44 px sur l’écran', petits, petits.length === 0)
  check('aucune réservation créée (book_service / book_slot jamais envoyés)', bookAttempts, bookAttempts === 0)
  check('erreurs de page', errs, errs.length === 0)
  await c.close()
} finally { await browser.close() }
fs.writeFileSync(`${OUT}reservation-etapes.json`, JSON.stringify(res, null, 1))
const ko = res.checks.filter(x => !x.ok)
console.log(ko.length ? `${ko.length} KO` : 'tout OK')
process.exit(ko.length ? 1 : 0)
