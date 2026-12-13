// Débordements de texte (Romain, 13/12/2026 : « attention aux typographies et au débordement des textes »).
// PROD, comptes audit, lecture seule (aucune écriture : toute requête d'écriture vers la base est bloquée).
// Pour chaque écran à 360 et 390 px : défilement horizontal, texte coupé sans « … », texte qui sort de l'écran,
// texte raccourci par « … » (signalé à part). Usage : node scripts/e2e/debordements.mjs
import { chromium } from 'playwright'
import fs from 'fs'
const BASE = process.env.BASE || 'https://nexto-eta.vercel.app'
const PWD = fs.readFileSync(new URL('./parcours.mjs', import.meta.url), 'utf8').match(/PWD = '([^']+)'/)[1]
const CLIENT = 'audit.client.claude@ping-demo.invalid', PRO = 'audit.pro.claude@ping-demo.invalid'
const PID = 'b9f8cd9a-16de-4a36-afd8-10a2135ab970'
const PAGES = {
  public: ['/', '/auth/login', '/auth/signup', '/comment-ca-marche', '/aide', '/hub'],
  client: ['/map', '/agenda', '/messages', '/client/demandes', '/client/demandes/new', '/client/profil', '/client/matchs', '/client/paiements', '/client/favoris', '/client/parrainage', '/litiges', `/pro/${PID}`, `/mission/new?pro=${PID}`],
  pro: ['/pro/dashboard', '/pro/carte', '/pro/annonce', '/pro/tarifs', '/pro/disponibilites', '/pro/documents', '/pro/revenus', '/agenda', '/messages'],
}
const sleep = ms => new Promise(r => setTimeout(r, ms))

function measure() {
  const vw = document.documentElement.clientWidth
  const out = { hscroll: document.documentElement.scrollWidth > vw + 1, coupe: [], sort: [], points: [] }
  const vis = el => { const r = el.getBoundingClientRect(); const s = getComputedStyle(el); return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none' && s.opacity !== '0' }
  const inScroller = el => { for (let a = el.parentElement; a; a = a.parentElement) { const o = getComputedStyle(a).overflowX; if (o === 'auto' || o === 'scroll') return true } return false }
  const label = el => (el.innerText || el.value || '').trim().replace(/\s+/g, ' ').slice(0, 50)
  for (const el of document.querySelectorAll('body *')) {
    if (!vis(el) || ['SCRIPT', 'STYLE', 'svg', 'path', 'IMG', 'CANVAS', 'VIDEO', 'IFRAME'].includes(el.tagName)) continue
    if (el.closest('.maplibregl-map, .leaflet-container, [aria-hidden=true]')) continue
    const ownText = [...el.childNodes].some(n => n.nodeType === 3 && n.textContent.trim().length > 1)
    if (!ownText) continue
    const s = getComputedStyle(el), r = el.getBoundingClientRect()
    const clipX = s.overflowX !== 'visible' || s.overflow === 'hidden'
    if (el.scrollWidth > el.clientWidth + 2 && clipX) (s.textOverflow === 'ellipsis' ? out.points : out.coupe).push(label(el))
    if ((r.right > vw + 1 || r.left < -1) && !inScroller(el)) out.sort.push(label(el))
  }
  for (const k of ['coupe', 'sort', 'points']) out[k] = [...new Set(out[k])].filter(Boolean).slice(0, 8)
  return out
}

async function login(ctx, email) {
  const page = await ctx.newPage()
  await page.goto(BASE + '/auth/login', { waitUntil: 'networkidle' })
  await page.locator('input[type=email]').fill(email)
  await page.locator('input[type=password]').fill(PWD)
  await page.locator('button[type=submit]').first().click()
  await sleep(4000)
  return page
}

const b = await chromium.launch()
let bad = 0
for (const width of [360, 390]) {
  for (const who of ['public', 'client', 'pro']) {
    const ctx = await b.newContext({ viewport: { width, height: 800 }, geolocation: { latitude: 43.7225, longitude: 7.1117 }, permissions: ['geolocation'] })
    await ctx.route(/\/rest\/v1\//, r => (r.request().method() === 'GET' || r.request().method() === 'HEAD' || r.request().url().includes('/rpc/')) ? r.continue() : r.abort())
    const page = who === 'public' ? await ctx.newPage() : await login(ctx, who === 'client' ? CLIENT : PRO)
    for (const path of PAGES[who]) {
      await page.goto(BASE + path, { waitUntil: 'networkidle', timeout: 45000 }).catch(() => { })
      await sleep(/map|carte/.test(path) ? 4500 : 1800)
      const m = await page.evaluate(measure).catch(e => ({ fail: String(e).slice(0, 80) }))
      const ko = m.fail || m.hscroll || m.coupe?.length || m.sort?.length
      if (ko) bad++
      console.log(`${ko ? 'KO' : 'OK'} ${width}px ${who} ${path}` + (ko || m.points?.length ? ' ' + JSON.stringify(m) : ''))
    }
    await ctx.close()
  }
}
await b.close()
console.log(`${bad} écran(s) avec débordement`)
