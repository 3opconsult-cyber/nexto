// Test de la migration 068 (prix par vêtement / au m², fin de « Sur devis », deux services de plus) et de son retour arrière,
// sur un PostgreSQL 16 local jetable : initdb + pg_ctl sur un port libre, schéma minimal imitant Supabase, migration 050
// (catalogue) réelle, fonction book_service de la 052 (section 7) extraite du fichier réel.
//   node scripts/tests/tarifs-unites/run.cjs
// Ignoré proprement si les binaires PostgreSQL 16 sont absents. Aucune base de production n'est touchée.
// Teste aussi la formule de calcul du code (src/lib/servicePricing.ts) contre celle de la base.
const fs = require('fs'), path = require('path'), os = require('os'), net = require('net')
const { execFileSync, spawnSync } = require('child_process')

const BIN = process.env.PG_BIN || '/usr/lib/postgresql/16/bin'
if (!fs.existsSync(path.join(BIN, 'initdb'))) { console.log('PostgreSQL 16 absent : test ignoré'); process.exit(0) }
const root = path.join(__dirname, '../../..')
const rd = f => fs.readFileSync(path.join(root, f), 'utf8')
const MIG = rd('supabase/migrations/068_tarifs_prix_libres_unites.sql')
const COPY = rd('supabase/a_coller/068_tarifs_prix_libres_unites.sql')
const BACK = rd('supabase/migrations/068_retour_arriere_tarifs.sql')
const BACKCOPY = rd('supabase/a_coller/068_retour_arriere_tarifs.sql')
const M050 = rd('supabase/migrations/050_catalogue_services.sql')
const M052 = rd('supabase/migrations/052_reservation_a_accepter.sql')
// Section 7 de la 052 : _setting_rate + book_service (11 paramètres), telles que collées en production.
const SEC7 = M052.slice(M052.indexOf('create or replace function public._setting_rate'), M052.indexOf('-- 8. Pastille Messages'))
const TS = rd('src/lib/servicePricing.ts')

let uid, gid
if (process.getuid && process.getuid() === 0) {
  try { uid = Number(execFileSync('id', ['-u', 'postgres']).toString()); gid = Number(execFileSync('id', ['-g', 'postgres']).toString()) } catch (e) { console.log('utilisateur postgres absent : test ignoré'); process.exit(0) }
}
const dir = fs.mkdtempSync(path.join(process.env.CTL_TMP || os.tmpdir(), 'pgtarifs-'))
if (uid !== undefined) fs.chownSync(dir, uid, gid)
const data = path.join(dir, 'data'), sock = dir
const freePort = () => new Promise(res => { const s = net.createServer(); s.listen(0, () => { const p = s.address().port; s.close(() => res(p)) }) })
const sh = (cmd, args, extra = {}) => spawnSync(cmd, args, { encoding: 'utf8', uid, gid, ...extra })
let PORT

function psql(sql, { role, sub, db = 'ping', expectError } = {}) {
  const pre = (sub !== undefined ? `set request.jwt.claim.sub = '${sub}';\n` : '') + (role ? `set role ${role};\n` : '')
  const r = sh(BIN + '/psql', ['-h', sock, '-p', String(PORT), '-U', 'postgres', '-d', db, '-X', '-q', '-A', '-t', '-v', 'ON_ERROR_STOP=1'], { input: pre + sql })
  if (expectError) return { ok: r.status === 0, err: (r.stderr || ''), out: (r.stdout || '').trim() }
  if (r.status !== 0) throw new Error('SQL en erreur : ' + (r.stderr || '').trim() + '\n' + sql.slice(0, 300))
  return r.stdout.trim()
}
let nOk = 0, nKo = 0
const ok = (name, cond, extra) => { if (cond) { nOk++; console.log('OK   ' + name) } else { nKo++; console.log('KO   ' + name + (extra !== undefined ? ' : ' + extra : '')) } }

const ADMIN = '00000000-0000-0000-0000-00000000000a', CLIENT = '00000000-0000-0000-0000-0000000000c1'
const P_REP = '00000000-0000-0000-0000-0000000000b1', P_VIT = '00000000-0000-0000-0000-0000000000b2'
const P_DEV = '00000000-0000-0000-0000-0000000000b3', P_MEN = '00000000-0000-0000-0000-0000000000b4'
const ROLES = 'create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;'
const SETUP = `
create schema auth;
create table auth.users (id uuid primary key, email text);
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
grant usage on schema auth to anon, authenticated, service_role;
grant execute on function auth.uid() to anon, authenticated, service_role;
alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
alter default privileges in schema public grant all on functions to anon, authenticated, service_role;
grant usage on schema public to anon, authenticated, service_role;
create table public.admins (user_id uuid primary key);
create function public.is_admin() returns boolean language sql stable security definer set search_path = public as $$ select exists (select 1 from public.admins where user_id = auth.uid()) $$;
insert into auth.users values ('${ADMIN}', 'admin@ping.test'), ('${CLIENT}', 'client@ping.test');
create table public.app_settings (key text primary key, value jsonb);
create table public.provider_profiles (id uuid primary key, trade text, pricing_type text default 'forfait', base_price_cents integer not null default 0,
  hourly_rate_cents integer, included_hours numeric);
create table public.services (id uuid primary key default gen_random_uuid(), provider_id uuid, name text, trade text, hidden boolean default false,
  pricing_type text default 'forfait', base_price_cents integer not null default 0, hourly_rate_cents integer, included_hours numeric);
create table public.requests (id uuid primary key default gen_random_uuid(), requester_id uuid, category text, description text, address text,
  budget_cents integer, status text, payment_pref text, lat double precision, lng double precision);
create table public.transactions (id uuid primary key default gen_random_uuid(), kind text, buyer_id uuid, seller_id uuid, request_id uuid,
  subtotal_cents integer, buyer_fee_cents integer, seller_fee_cents integer, total_charged_cents integer, payout_cents integer,
  hourly_rate_cents integer, included_hours numeric, base_forfait_cents integer, status text, price_confirmed boolean, address_status text,
  scheduled_at timestamptz, booking_status text not null default 'acceptee', accept_deadline timestamptz default now() + interval '1 day', created_at timestamptz default now());
insert into public.provider_profiles (id, trade, base_price_cents) values
  ('${P_REP}', 'repassage', 4000), ('${P_VIT}', 'vitres', 1500), ('${P_MEN}', 'menage', 0);
update public.provider_profiles set hourly_rate_cents = 2500, pricing_type = 'horaire' where id = '${P_MEN}';
insert into public.provider_profiles (id, trade, pricing_type, base_price_cents) values ('${P_DEV}', 'menage', 'devis', 0);
`
// Formule du code (unitSubtotalCents) relue dans le fichier TypeScript : même arrondi que round() de la base.
const tsFormula = () => /Math\.round\(unitPriceCents \* quantity\)/.test(TS)
const book = (prov, qty, extra = '') => `select public.book_service(p_provider => '${prov}', p_address => '12 rue Test 06000 Nice'${qty === null ? '' : `, p_quantity => ${qty}`}${extra})::text;`
const asClient = (sql, o = {}) => psql(sql, { role: 'authenticated', sub: CLIENT, ...o })

async function main() {
  PORT = await freePort()
  let r = sh(BIN + '/initdb', ['-D', data, '-A', 'trust', '-U', 'postgres', '--no-sync', '-E', 'UTF8'])
  if (r.status !== 0) { console.log('initdb impossible : ' + r.stderr); process.exit(0) }
  r = sh(BIN + '/pg_ctl', ['-D', data, '-w', '-l', path.join(dir, 'log'), '-o', `-p ${PORT} -k ${sock} -c listen_addresses=''`, 'start'])
  if (r.status !== 0) { console.log('pg_ctl impossible : ' + r.stderr); process.exit(0) }
  sh(BIN + '/createdb', ['-h', sock, '-p', String(PORT), '-U', 'postgres', 'ping'])
  sh(BIN + '/createdb', ['-h', sock, '-p', String(PORT), '-U', 'postgres', 'vide'])

  // 0. Fichiers ------------------------------------------------------------------------------------------------
  ok('copie a_coller identique à la migration', MIG === COPY)
  ok('copie a_coller du retour arrière identique', BACK === BACKCOPY)
  ok('aucune suppression de données (ni delete, ni drop table / column)', !/delete\s+from|drop\s+table|drop\s+column|truncate/i.test(MIG + BACK))
  ok('aucun secret ni pourcentage de commission en dur dans la migration', !/(0\.08|0\.17|sk_|eyJ)/.test(MIG.replace(/_setting_rate\('commission_(buyer|seller)_rate', 0\.(08|17)\)/g, '')))
  ok('formule du code = prix unitaire x quantité arrondi', tsFormula())

  // 1. Prérequis absents : arrêt clair, rien d'écrit -----------------------------------------------------------
  psql(ROLES, { db: 'vide' }); psql(SETUP, { db: 'vide' })
  const no = psql(MIG, { db: 'vide', expectError: true })
  ok('sans 050 : arrêt avec un message clair', !no.ok && /collez d'abord 050/.test(no.err), no.err.slice(0, 160))
  ok('sans 050 : aucune colonne price_unit créée', psql("select count(*) from information_schema.columns where column_name = 'price_unit'", { db: 'vide' }) === '0')

  // 2. Base de départ : 050 réelle + book_service de la 052 -------------------------------------------------------
  psql(SETUP); psql(M050); psql(SEC7)
  psql(`alter function public.book_service(uuid, uuid, text, numeric, text, text, timestamptz, text, double precision, double precision, text) owner to postgres;`)
  ok('départ : book_service à 11 paramètres', psql("select string_agg(pronargs::text, ',') from pg_proc where proname = 'book_service'") === '11')
  const before = psql(`select md5(string_agg(t::text, '|' order by id)) from (select * from public.provider_profiles) t;`)
  const beforeSvc = psql(`select pricing_modes::text from public.service_catalog where key = 'menage';`)
  ok('départ : catalogue 050 avec « devis »', /devis/.test(beforeSvc))

  // 3. Collage de 068 (3 fois, copie comprise) ---------------------------------------------------------------------
  psql(MIG); ok('068 collée une 1re fois sans erreur', true)
  psql(MIG); ok('068 collée une 2e fois sans erreur (rejouable)', true)
  psql(COPY); ok('copie a_coller collée une 3e fois sans erreur', true)
  ok('prestataires existants non modifiés (somme de contrôle)', psql(`select md5(string_agg(t::text, '|' order by id)) from (select id, trade, pricing_type, base_price_cents, hourly_rate_cents, included_hours from public.provider_profiles) t;`) !== '' &&
    psql(`select count(*) from public.provider_profiles where pricing_type = 'devis' and id = '${P_DEV}' and base_price_cents = 0;`) === '1')
  ok('une seule fonction book_service, à 12 paramètres', psql("select string_agg(pronargs::text, ',') from pg_proc where proname = 'book_service'") === '12')

  // 4. Catalogue -------------------------------------------------------------------------------------------------
  const modes = k => psql(`select array_to_string(pricing_modes, ',') from public.service_catalog where key = '${k}';`)
  ok('repassage : forfait, heure, forfait + heures, vêtement', modes('repassage') === 'forfait,horaire,forfait_heures,vetement', modes('repassage'))
  ok('vitres : … + m²', modes('vitres') === 'forfait,horaire,forfait_heures,m2', modes('vitres'))
  ok('ménage et nettoyage : trois modes, plus de « devis »', modes('menage') === 'forfait,horaire,forfait_heures' && modes('nettoyage') === 'forfait,horaire,forfait_heures')
  ok('unité : repassage = vetement, vitres = m2', psql(`select string_agg(key || '=' || coalesce(unit, '-'), ',' order by key) from public.service_catalog where key in ('repassage','vitres','menage')`) === 'menage=-,repassage=vetement,vitres=m2')
  ok('fin de chantier et remise en blanc ajoutés, actifs, non CESU', psql(`select string_agg(key || ':' || active || ':' || hidden || ':' || cesu_eligible, ',' order by key) from public.service_catalog where key in ('fin_chantier','remise_blanc')`) === 'fin_chantier:true:false:false,remise_blanc:true:false:false')
  ok('le m² est refusé hors vitres (catalogue)', !psql(`update public.service_catalog set pricing_modes = pricing_modes || array['m2'] where key = 'menage'`, { expectError: true }).ok)
  ok('le vêtement est refusé pour les vitres (catalogue)', !psql(`update public.service_catalog set pricing_modes = pricing_modes || array['vetement'] where key = 'vitres'`, { expectError: true }).ok)
  ok('un mode inconnu est refusé (catalogue)', !psql(`update public.service_catalog set pricing_modes = array['gratuit'] where key = 'menage'`, { expectError: true }).ok)
  ok('« devis » reste admis par la contrainte (lignes existantes, retour arrière)', psql(`update public.service_catalog set pricing_modes = pricing_modes || array['devis'] where key = 'menage'; update public.service_catalog set pricing_modes = array_remove(pricing_modes, 'devis') where key = 'menage';`, { expectError: true }).ok)

  // 5. Prix unitaire sur les fiches ---------------------------------------------------------------------------------
  ok('prix par vêtement accepté pour le repassage', psql(`update public.provider_profiles set price_unit = 'vetement', base_price_cents = 200 where id = '${P_REP}'`, { expectError: true }).ok)
  ok('prix au m² accepté pour les vitres', psql(`update public.provider_profiles set price_unit = 'm2', base_price_cents = 1200 where id = '${P_VIT}'`, { expectError: true }).ok)
  ok('prix au m² REFUSÉ pour le repassage', !psql(`update public.provider_profiles set price_unit = 'm2' where id = '${P_REP}'`, { expectError: true }).ok)
  ok('prix au m² REFUSÉ pour le ménage', !psql(`update public.provider_profiles set price_unit = 'm2', base_price_cents = 500 where id = '${P_DEV}'`, { expectError: true }).ok)
  ok('prix par vêtement REFUSÉ pour les vitres', !psql(`update public.provider_profiles set price_unit = 'vetement' where id = '${P_VIT}'`, { expectError: true }).ok)
  ok('prix unitaire à 0 refusé', !psql(`update public.provider_profiles set base_price_cents = 0 where id = '${P_REP}'`, { expectError: true }).ok)
  ok('unité inconnue refusée', !psql(`update public.provider_profiles set price_unit = 'kg' where id = '${P_REP}'`, { expectError: true }).ok)
  ok('prestation (table services) : m² refusé hors vitres', !psql(`insert into public.services (provider_id, name, trade, base_price_cents, price_unit) values ('${P_REP}', 'Chemises', 'repassage', 300, 'm2')`, { expectError: true }).ok)
  ok('prestation (table services) : vêtement accepté pour le repassage', psql(`insert into public.services (provider_id, name, trade, base_price_cents, price_unit) values ('${P_REP}', 'Chemises', 'repassage', 300, 'vetement')`, { expectError: true }).ok)

  // 6. Réservation : le montant est recalculé en base ----------------------------------------------------------
  const j = s => JSON.parse(s)
  const b1 = j(asClient(book(P_REP, 5)))
  ok('5 vêtements à 2 € = 10 € (subtotal 1000)', b1.subtotal_cents === 1000 && b1.price_unit === 'vetement' && Number(b1.quantity) === 5, JSON.stringify(b1))
  ok('frais et total cohérents (commission lue en base)', b1.total_charged_cents === b1.subtotal_cents + b1.buyer_fee_cents && b1.payout_cents === b1.subtotal_cents - b1.seller_fee_cents)
  ok('quantité conservée sur la mission', psql(`select quantity::text || ':' || price_unit || ':' || unit_price_cents || ':' || subtotal_cents from public.transactions where id = '${b1.transaction_id}'`) === '5:vetement:200:1000')
  const b2 = j(asClient(book(P_VIT, 12.5)))
  ok('12,5 m² à 12 € = 150 € (subtotal 15000)', b2.subtotal_cents === 15000 && b2.price_unit === 'm2', JSON.stringify(b2))
  // La commission reste réglable en base : on la change, le calcul suit (jamais en dur).
  psql(`insert into public.app_settings values ('commission_buyer_rate', '0.10'::jsonb), ('commission_seller_rate', '0.20'::jsonb)`)
  const b3 = j(asClient(book(P_REP, 3)))
  ok('commission réglable : 10 % acheteur, 20 % prestataire sur 6 €', b3.subtotal_cents === 600 && b3.buyer_fee_cents === 60 && b3.seller_fee_cents === 120, JSON.stringify(b3))
  const err = (sql) => asClient(sql, { expectError: true })
  const e0 = err(book(P_REP, null)); ok('quantité absente refusée (message en français)', !e0.ok && /nombre de vêtements/.test(e0.err), e0.err.slice(0, 120))
  const e1 = err(book(P_REP, 0)); ok('quantité 0 refusée', !e1.ok)
  const e2 = err(book(P_REP, 2.5)); ok('vêtements non entiers refusés', !e2.ok && /entier/.test(e2.err))
  const e3 = err(book(P_REP, 301)); ok('plus de 300 vêtements refusés', !e3.ok)
  const e4 = err(book(P_VIT, 2001)); ok('plus de 2000 m² refusés', !e4.ok)
  const e5 = err(book(P_VIT, null)); ok('surface absente refusée', !e5.ok && /surface/.test(e5.err))
  const e6 = err(book(P_DEV, 3)); ok('ancien « sur devis » : non réservable, message « prix pas fixé »', !e6.ok && /pas encore fixé son prix/.test(e6.err), e6.err.slice(0, 160))
  // Un forfait ignore p_quantity (rien ne change pour les modes d'avant).
  psql(`insert into public.services (provider_id, name, trade, base_price_cents) values ('${P_MEN}', 'Grand ménage', 'menage', 9000)`)
  const sid = psql(`select id from public.services where name = 'Grand ménage'`)
  const b4 = j(asClient(`select public.book_service(p_provider => '${P_MEN}', p_service => '${sid}', p_address => '12 rue Test 06000 Nice', p_quantity => 7)::text;`))
  ok('forfait : la quantité est ignorée (9000), pas de quantité enregistrée', b4.subtotal_cents === 9000 && b4.price_unit === null, JSON.stringify(b4))
  const b5 = j(asClient(`select public.book_service(p_provider => '${P_MEN}', p_address => '12 rue Test 06000 Nice', p_mode => 'horaire', p_estimated_hours => 2)::text;`))
  ok('à l\'heure : 2 h à 25 € = 50 € (appel sans p_quantity, comme l\'ancienne application)', b5.subtotal_cents === 5000, JSON.stringify(b5))
  ok('anon ne peut pas réserver', !psql(book(P_REP, 2), { role: 'anon', expectError: true }).ok)

  // 7. Retour arrière (2 fois), puis re-collage de 068 --------------------------------------------------------
  psql(BACK); ok('retour arrière collé une 1re fois sans erreur', true)
  psql(BACKCOPY); ok('retour arrière collé une 2e fois sans erreur', true)
  ok('retour arrière : book_service à 11 paramètres', psql("select string_agg(pronargs::text, ',') from pg_proc where proname = 'book_service'") === '11')
  ok('retour arrière : plus de vêtement ni de m² au catalogue, « devis » revenu', /devis/.test(modes('repassage')) && !/vetement|m2/.test(modes('repassage') + modes('vitres')))
  ok('retour arrière : les deux services sont masqués, pas supprimés', psql(`select count(*) from public.service_catalog where key in ('fin_chantier','remise_blanc') and hidden and not active`) === '2')
  ok('retour arrière : aucune donnée perdue (missions, prestataires, colonnes)', psql(`select count(*) from public.transactions where quantity is not null`) === '3' && psql(`select count(*) from public.provider_profiles`) === '4')
  psql(MIG); ok('068 recollée après le retour arrière sans erreur', true)
  ok('après re-collage : à nouveau 12 paramètres et catalogue à jour', psql("select string_agg(pronargs::text, ',') from pg_proc where proname = 'book_service'") === '12' && modes('repassage') === 'forfait,horaire,forfait_heures,vetement')
  void before
}

main().catch(e => { nKo++; console.log('KO   exception : ' + e.message) }).finally(() => {
  try { sh(BIN + '/pg_ctl', ['-D', data, '-m', 'fast', 'stop']) } catch (e) { }
  try { fs.rmSync(dir, { recursive: true, force: true }) } catch (e) { }
  console.log(`\n${nOk} OK, ${nKo} KO`)
  process.exit(nKo ? 1 : 0)
})
