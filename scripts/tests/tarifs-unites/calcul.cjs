// Test du calcul et des libellés de src/lib/servicePricing.ts (par vêtement, au m², « prix à fixer »), sans navigateur :
// le fichier TypeScript est transpilé puis chargé avec un faux `EUR` (invoice-pdf n'est pas nécessaire ici).
//   node scripts/tests/tarifs-unites/calcul.cjs
const fs = require('fs'), path = require('path'), ts = require('typescript'), Module = require('module')
const src = fs.readFileSync(path.join(__dirname, '../../../src/lib/servicePricing.ts'), 'utf8')
const out = ts.transpileModule(src, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText
const m = new Module('servicePricing'); m.paths = []
m.require = id => id.endsWith('invoice-pdf') ? { EUR: c => `${(c / 100).toFixed(2).replace('.', ',')} €` } : require(id)
m._compile(out, 'servicePricing.js')
const S = m.exports
let nOk = 0, nKo = 0
const ok = (n, c, e) => { if (c) { nOk++; console.log('OK   ' + n) } else { nKo++; console.log('KO   ' + n + (e !== undefined ? ' : ' + e : '')) } }
const eq = (n, a, b) => ok(n, a === b, `${JSON.stringify(a)} != ${JSON.stringify(b)}`)

// Libellés côté client
eq('« 2 € / vêtement »', S.pricingShort({ base_price_cents: 200, price_unit: 'vetement', pricing_type: 'forfait' }), '2 € / vêtement')
eq('« 12 € / m² »', S.pricingShort({ base_price_cents: 1200, price_unit: 'm2', pricing_type: 'forfait' }), '12 € / m²')
eq('libellé complet vêtement à 1,50 €', S.pricingLabel({ base_price_cents: 150, price_unit: 'vetement', pricing_type: 'forfait' }), '1,50 € / vêtement')
eq('forfait inchangé', S.pricingShort({ base_price_cents: 9000, pricing_type: 'forfait' }), '90 €')
eq('horaire inchangé', S.pricingShort({ hourly_rate_cents: 2500, pricing_type: 'horaire' }), '25 €/h')
eq('forfait + heures inchangé', S.pricingLabel({ base_price_cents: 10000, included_hours: 3, hourly_rate_cents: 2500, pricing_type: 'forfait' }), '100 € pour 3 h, puis 25 €/h')
eq('unité ignorée si le prix est 0', S.modeOf({ base_price_cents: 0, price_unit: 'vetement' }), 'forfait')

// « Sur devis » : plus de libellé, état « prix à fixer », rien n'est modifié
eq('ancien « sur devis » : pas de libellé court', S.pricingShort({ pricing_type: 'devis', base_price_cents: 0 }), null)
eq('ancien « sur devis » : pas de libellé complet', S.pricingLabel({ pricing_type: 'devis', base_price_cents: 0 }), null)
ok('ancien « sur devis » : prix à fixer', S.priceToSet({ pricing_type: 'devis', base_price_cents: 0 }) === true)
ok('prix absent : prix à fixer', S.priceToSet({ pricing_type: 'forfait', base_price_cents: 0, hourly_rate_cents: null, price_cents: 0 }) === true)
ok('forfait saisi : pas « à fixer »', S.priceToSet({ pricing_type: 'forfait', base_price_cents: 9000 }) === false)
ok('plus aucun mode « devis » à la saisie', !S.MAIN_MODES.some(x => x.key === 'devis'))
eq('saisie : modes proposés', S.MAIN_MODES.map(x => x.key).join(','), 'forfait,horaire,forfait_heures,vetement,m2,fenetre')
ok('le texte « Sur devis » n\'apparaît dans aucun libellé', !/devis/i.test(JSON.stringify(S.MAIN_MODES)) && !/devis/i.test(S.pricingSummary({ pricing_type: 'devis' })))

// Saisie côté pro
const d = { mode: 'vetement', flat: '2,5', hours: '', hourly: '' }
eq('saisie vêtement : colonnes', JSON.stringify(S.toColumns(d)), JSON.stringify({ pricing_type: 'forfait', base_price_cents: 250, included_hours: null, hourly_rate_cents: null, price_cents: 250, price_unit: 'vetement' }))
eq('saisie m² : colonnes', S.toColumns({ ...d, mode: 'm2', flat: '12' }).price_unit, 'm2')
eq('prix vêtement vide : message', S.validateDraft({ ...d, flat: '' }), 'Indiquez votre prix par vêtement.')
eq('prix m² vide : message', S.validateDraft({ ...d, mode: 'm2', flat: '' }), 'Indiquez votre prix au m².')
eq('lecture : une fiche vêtement redonne le mode et le prix', JSON.stringify(S.draftFromColumns({ base_price_cents: 250, price_unit: 'vetement', pricing_type: 'forfait' })), JSON.stringify({ mode: 'vetement', flat: '2.5', hours: '', hourly: '' }))
ok('forfait : price_unit absent des colonnes avant la migration', !('price_unit' in S.columnsForSave(S.toColumns({ mode: 'forfait', flat: '90', hours: '', hourly: '' }), false)))
ok('forfait : price_unit remis à null si la colonne existe (changement d\'unité vers forfait)', S.columnsForSave(S.toColumns({ mode: 'forfait', flat: '90', hours: '', hourly: '' }), true).price_unit === null)

// Calcul de la réservation (mêmes arrondis que book_service)
eq('5 vêtements x 2 € = 1000 centimes', S.unitSubtotalCents(200, 5), 1000)
eq('12,5 m² x 12 € = 15000 centimes', S.unitSubtotalCents(1200, 12.5), 15000)
eq('3 vêtements x 1,55 € = 465', S.unitSubtotalCents(155, 3), 465)
eq('0,5 m² x 0,99 € arrondi au centime', S.unitSubtotalCents(99, 0.5), 50)
ok('quantité vêtements : 0 refusé', S.quantityError('vetement', 0) !== null)
ok('quantité vêtements : 2,5 refusé', S.quantityError('vetement', 2.5) !== null)
ok('quantité vêtements : 301 refusé', S.quantityError('vetement', 301) !== null)
ok('quantité vêtements : 300 accepté', S.quantityError('vetement', 300) === null)
ok('quantité m² : 12,5 accepté', S.quantityError('m2', 12.5) === null)
ok('quantité m² : 2001 refusé', S.quantityError('m2', 2001) !== null)
ok('quantité absente (NaN) refusée', S.quantityError('m2', NaN) !== null)

// Règle Romain : m² seulement vitres
ok('m² : vitres oui', S.unitAllowedForTrade('m2', 'vitres'))
ok('m² : repassage non', !S.unitAllowedForTrade('m2', 'repassage'))
ok('m² : ménage non', !S.unitAllowedForTrade('m2', 'menage'))
ok('m² : prestation sans métier non', !S.unitAllowedForTrade('m2', null))
ok('vêtement : repassage oui', S.unitAllowedForTrade('vetement', 'repassage'))
ok('vêtement : vitres non', !S.unitAllowedForTrade('vetement', 'vitres'))
console.log(`\n${nOk} OK, ${nKo} KO`); process.exit(nKo ? 1 : 0)
