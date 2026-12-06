-- DÉMONSTRATION DE PROXIMITÉ autour du point des comptes de test (centre de Grasse), 6/12/2026.
-- À coller dans l'éditeur SQL Supabase : https://supabase.com/dashboard/project/wmiawwaxwlvascyflpba/sql/new
--
-- Pourquoi : la carte travaille maintenant de 5 m à 5 km (règle de proximité). Les prestataires fictifs 1 à 19 sont
-- éparpillés de Cannes à Menton : autour de Grasse, il n'en restait qu'UN à moins de 5 km, et 2 demandes. Ce script
-- AJOUTE (ne supprime et ne déplace rien) une zone de démonstration complète à moins de 5 km :
--   * 8 prestataires « Fictif 20 » à « Fictif 27 » (fictif20..27@ping-demo.invalid, même mot de passe que les
--     fictifs 1 à 19), de 40 m à 4,8 km, tous les statuts : particulier, auto-entrepreneur, EURL, SASU, SARL ;
--     en franchise de TVA ou assujettis (20, 10, 5,5 %), CESU préfinancé, numéro SAP (crédit d'impôt) ;
--     Fictif 21 propose TROIS prestations (ménage, repassage, mise en blanc) pour tester le choix du client ;
--     pièce d'identité et assurance validées ; créneaux libres dès aujourd'hui (achat quasi immédiat) puis 3 jours.
--   * 7 demandes de clients ouvertes, de 25 m à 4 km, pour aujourd'hui et demain, dont 2 urgentes.
--   * 2 missions de démonstration entre « Julie » (client.demo1) et Fictif 21 : une AUJOURD'HUI dans 2 heures
--     (« Je pars », QR, fin, facture jouables tout de suite) et une DEMAIN à 10 h. Prix validé, rendez-vous fixé.
-- Tout est reconnaissable (« Fictif », « démonstration », adresses en .invalid) et marqué fictif quand la colonne existe.
-- Rejouable sans doublon. Les missions rejouées ne sont recréées que si celle du jour n'existe plus.
-- Attention : terminer une mission de démonstration dans l'app émet ses vraies factures (comme une vraie mission).
--
-- NETTOYAGE (à coller seul, et seulement avec l'accord de Romain) :
--   begin;
--   create temp table _f as select id from auth.users where email ~ '^fictif2[0-7]@ping-demo\.invalid$';
--   create temp table _t as select id, request_id from public.transactions where seller_id in (select id from _f);
--   delete from public.messages where transaction_id in (select id from _t);
--   delete from public.invoices where transaction_id in (select id from _t);
--   delete from public.transactions where id in (select id from _t);
--   delete from public.requests where id in (select request_id from _t) or title like '% (démonstration de proximité)';
--   delete from public.provider_slots where provider_id in (select id from _f);
--   delete from public.services where provider_id in (select id from _f);
--   delete from auth.users where id in (select id from _f);
--   commit;

-- 1) Prestataires fictifs 20 à 27.
do $$
declare r record; uid uuid; pwd text := 'PingDemo2026!';
  col_inc boolean := exists (select 1 from information_schema.columns where table_schema='public' and table_name='provider_profiles' and column_name='included_hours');
  col_vat boolean := exists (select 1 from information_schema.columns where table_schema='public' and table_name='provider_profiles' and column_name='vat_status');
  col_rate boolean := exists (select 1 from information_schema.columns where table_schema='public' and table_name='provider_profiles' and column_name='vat_rate');
begin
  for r in
    select * from (values
      -- n, lieu, lat, lng, métier, statut, forme, siret, société, mode, forfait, horaire, heures incluses, TVA, taux, n° TVA, CESU, SAP
      (20, 'Grasse — à 40 m',     43.658711, 6.922748, 'menage',    'particulier',       null,    null,             null,                        'forfait', 4500, null, null, null,        null, null,            false, null),
      (21, 'Grasse — à 150 m',    43.657726, 6.924113, 'menage',    'auto_entrepreneur', 'micro', '81200000200021', null,                        'horaire', 0,    2000, null, 'franchise', null, null,            true,  'SAP812000002'),
      (22, 'Grasse — à 400 m',    43.655288, 6.920017, 'nettoyage', 'eurl',              'eurl',  '82200000200022', 'Clair Net Grasse (EURL)',   'forfait', 9000, 2800, 3,    'assujetti', 20,   'FR12822000002', false, null),
      (23, 'Grasse — à 800 m',    43.661993, 6.913897, 'repassage', 'auto_entrepreneur', 'micro', '83200000200023', null,                        'horaire', 0,    1600, null, 'franchise', null, null,            true,  null),
      (24, 'Grasse — à 1,5 km',   43.665137, 6.938630, 'nettoyage', 'sasu',              'sasu',  '84200000200024', 'Vitres du Pays (SASU)',     'forfait', 7000, null, null, 'assujetti', 10,   'FR32842000002', false, null),
      (25, 'Grasse — à 2,5 km',   43.636283, 6.927890, 'repassage', 'particulier',       null,    null,             null,                        'horaire', 0,    1500, null, null,        null, null,            false, null),
      (26, 'Grasse — à 3,5 km',   43.647647, 6.881662, 'menage',    'auto_entrepreneur', 'ei',    '86200000200026', null,                        'horaire', 0,    2200, null, 'franchise', null, null,            true,  'SAP862000002'),
      (27, 'Grasse — à 4,8 km',   43.698919, 6.902116, 'menage',    'sarl',              'sarl',  '87200000200027', 'Maison Nette (SARL)',       'forfait', 6000, 2200, 3,    'assujetti', 5.5,  'FR52872000002', true,  'SAP872000002')
    ) as t(n, lieu, lat, lng, trade, statut, forme, siret, societe, mode, forfait, horaire, inclus, tva, taux, tva_no, cesu, sap)
  loop
    select id into uid from auth.users where email = 'fictif' || r.n || '@ping-demo.invalid';
    if uid is null then
      uid := gen_random_uuid();
      insert into auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, created_at, updated_at,
                              raw_app_meta_data, raw_user_meta_data)
      values (uid, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
              'fictif' || r.n || '@ping-demo.invalid', crypt(pwd, gen_salt('bf')), now(), now(), now(),
              '{"provider":"email","providers":["email"]}'::jsonb,
              jsonb_build_object('first_name', 'Fictif ' || r.n, 'last_name', '', 'role', 'pro'));
    end if;
    update public.profiles set full_name = 'Fictif ' || r.n, first_name = 'Fictif ' || r.n, last_name = '',
      city = 'Grasse', address = r.lieu || ' (démonstration)', is_pro = true,
      phone_enc = '06 39 98 77 ' || lpad(r.n::text, 2, '0'), avatar_hue = (r.n * 37) % 360
    where id = uid;
    insert into public.provider_profiles (id, trade, legal_status, siret, company_name, bio, pricing_type,
       base_price_cents, hourly_rate_cents, lat, lng, location, rating, reviews_count, is_active, sap_number, accepts_cesu_prefinance)
    values (uid, r.trade, r.statut::legal_status, r.siret, r.societe,
      'Profil de démonstration PING, ' || r.lieu || ' du point de démonstration. Ne correspond à aucun prestataire réel.',
      r.mode::pricing_type, r.forfait, r.horaire, r.lat, r.lng, ST_SetSRID(ST_MakePoint(r.lng, r.lat), 4326)::geography,
      0, 0, true, r.sap, r.cesu)
    on conflict (id) do update set trade = excluded.trade, legal_status = excluded.legal_status, siret = excluded.siret,
      company_name = excluded.company_name, bio = excluded.bio, pricing_type = excluded.pricing_type,
      base_price_cents = excluded.base_price_cents, hourly_rate_cents = excluded.hourly_rate_cents,
      lat = excluded.lat, lng = excluded.lng, location = excluded.location, is_active = true,
      sap_number = excluded.sap_number, accepts_cesu_prefinance = excluded.accepts_cesu_prefinance;
    if col_inc then execute 'update public.provider_profiles set included_hours = $1 where id = $2' using r.inclus, uid; end if;
    if col_vat then
      execute 'update public.provider_profiles set legal_form = $1, vat_status = $2, vat_number = $3 where id = $4'
        using r.forme, r.tva, r.tva_no, uid;
    end if;
    if col_rate then execute 'update public.provider_profiles set vat_rate = $1 where id = $2' using r.taux, uid; end if;
    insert into public.documents (owner_id, kind, status, valid_until)
    select uid, 'identite'::doc_kind, 'valid'::doc_status, current_date + 365
    where not exists (select 1 from public.documents d where d.owner_id = uid and d.kind = 'identite');
    if r.statut <> 'particulier' then
      insert into public.documents (owner_id, kind, status, valid_until)
      select uid, 'rcpro'::doc_kind, 'valid'::doc_status, current_date + 365
      where not exists (select 1 from public.documents d where d.owner_id = uid and d.kind = 'rcpro');
    end if;
  end loop;
end $$;

-- 2) Fictif 21 : trois prestations au choix (ménage, repassage, mise en blanc).
insert into public.services (provider_id, name, price_cents, description, pricing_type, base_price_cents, hourly_rate_cents)
select u.id, s.name, s.price_cents, s.descr, s.mode::pricing_type, s.base, s.hourly
from auth.users u, (values
  ('Ménage', 2000, 'Ménage courant, à l''heure.', 'horaire', 0, 2000),
  ('Repassage', 1800, 'Repassage du linge courant, à l''heure.', 'horaire', 0, 1800),
  ('Mise en blanc (linge de maison)', 3500, 'Draps, serviettes et nappes lavés, repassés et pliés, forfait par panier.', 'forfait', 3500, null::integer)
) as s(name, price_cents, descr, mode, base, hourly)
where u.email = 'fictif21@ping-demo.invalid'
  and not exists (select 1 from public.services x where x.provider_id = u.id and x.name = s.name);
do $$ begin
  update public.services x set trade = case when x.name = 'Ménage' then 'menage' else 'repassage' end
  where x.provider_id = (select id from auth.users where email = 'fictif21@ping-demo.invalid') and x.trade is null;
exception when undefined_column then null; end $$;

-- 3) Créneaux libres : aujourd'hui (heures à venir) puis 3 jours, de 8 h à 18 h toutes les 2 heures (heure de Paris).
insert into public.provider_slots (provider_id, starts_at, duration_minutes)
select u.id, ((date_trunc('day', now() at time zone 'Europe/Paris') + make_interval(days => d, hours => h)) at time zone 'Europe/Paris'), 120
from auth.users u
cross join generate_series(0, 3) as d
cross join (values (8), (10), (12), (14), (16), (18)) as hh(h)
where u.email ~ '^fictif2[0-7]@ping-demo\.invalid$'
  and ((date_trunc('day', now() at time zone 'Europe/Paris') + make_interval(days => d, hours => h)) at time zone 'Europe/Paris') > now() + interval '1 hour'
on conflict (provider_id, starts_at) do nothing;

-- 4) Demandes ouvertes des clients fictifs, de 25 m à 4 km.
do $$
declare r record; buyer uuid; rid uuid;
  col_f boolean := exists (select 1 from information_schema.columns where table_schema='public' and table_name='requests' and column_name='fictif');
begin
  for r in
    select * from (values
      (1, 'menage',    'Ménage 2 h ce matin',              'Appartement de 45 m², produits fournis.',   43.658439, 6.922806, 0, 'matin',      true,  4000, 6000),
      (2, 'repassage', 'Panier de repassage',               'Une dizaine de chemises et du linge de maison.', 43.659956, 6.921258, 0, 'après-midi', false, 2500, 4000),
      (3, 'nettoyage', 'Vitres d''une maison',              'Six fenêtres et une baie vitrée.',          43.654959, 6.926491, 1, 'matin',      false, 6000, 9000),
      (4, 'menage',    'Ménage après départ de locataires', 'Studio à remettre en état, 3 h environ.',   43.666841, 6.926747, 1, 'journée',    true,  7000, 9000),
      (5, 'repassage', 'Repassage à l''heure',              'Linge de famille, 2 h environ.',            43.655280, 6.898044, 1, 'soir',       false, 3000, 4000),
      (6, 'menage',    'Ménage hebdomadaire',               'Maison de 90 m², toutes les semaines.',     43.646110, 6.969172, 2, 'matin',      false, 5000, 7000),
      (3, 'menage',    'Coup de main rapide',               'Cuisine et salle de bain, 1 h 30.',         43.658147, 6.922373, 0, 'dès que possible', true, 3000, 4500)
    ) as t(c, cat, titre, descr, lat, lng, jours, creneau, urgent, bmin, bmax)
  loop
    select id into buyer from auth.users where email = 'client.demo' || r.c || '@ping-demo.invalid';
    if buyer is null then continue; end if;
    if exists (select 1 from public.requests q where q.requester_id = buyer and q.title = r.titre || ' (démonstration de proximité)' and q.status = 'open') then continue; end if;
    insert into public.requests (requester_id, category, title, description, address, lat, lng, budget_cents,
                                 budget_min_cents, budget_max_cents, desired_date, desired_slot, urgent, status)
    values (buyer, r.cat, r.titre || ' (démonstration de proximité)', r.descr || ' Donnée fictive de démonstration.',
            'Grasse (adresse de démonstration)', r.lat, r.lng, r.bmax, r.bmin, r.bmax,
            (now() at time zone 'Europe/Paris')::date + r.jours, r.creneau, r.urgent, 'open')
    returning id into rid;
    if col_f then execute 'update public.requests set fictif = true where id = $1' using rid; end if;
  end loop;
end $$;

-- 5) Missions de démonstration : Julie (client.demo1) et Fictif 21, ménage 2 h à 20 €/h (40 €).
do $$
declare buyer uuid; seller uuid; rid uuid; tid uuid; m record;
  col_tf boolean := exists (select 1 from information_schema.columns where table_schema='public' and table_name='transactions' and column_name='fictif');
begin
  select id into buyer from auth.users where email = 'client.demo1@ping-demo.invalid';
  select id into seller from auth.users where email = 'fictif21@ping-demo.invalid';
  if buyer is null or seller is null then return; end if;
  for m in
    select * from (values
      ('aujourd''hui', now() + interval '2 hours'),
      ('demain', ((date_trunc('day', now() at time zone 'Europe/Paris') + interval '1 day 10 hours') at time zone 'Europe/Paris'))
    ) as t(quand, rdv)
  loop
    if exists (select 1 from public.transactions x where x.buyer_id = buyer and x.seller_id = seller and x.status not in ('cancelled', 'completed', 'released')
               and (x.scheduled_at at time zone 'Europe/Paris')::date = (m.rdv at time zone 'Europe/Paris')::date) then continue; end if;
    insert into public.requests (requester_id, category, title, description, address, lat, lng, budget_cents, status)
    values (buyer, 'menage', 'Ménage 2 h, ' || m.quand || ' (mission de démonstration)',
            'Mission fictive de démonstration : à jouer de bout en bout (Je pars, code ou QR, fin, facture).',
            '3 rue de la Démonstration, 06130 Grasse', 43.658439, 6.922806, 4000, 'matched')
    returning id into rid;
    insert into public.transactions (kind, buyer_id, seller_id, request_id, subtotal_cents, buyer_fee_cents, seller_fee_cents,
                                     total_charged_cents, payout_cents, status, price_confirmed, scheduled_at, hourly_rate_cents)
    values ('service', buyer, seller, rid, 4000, 320, 680, 4320, 3320, 'pending', true, m.rdv, 2000)
    returning id into tid;
    if col_tf then execute 'update public.transactions set fictif = true where id = $1' using tid; end if;
  end loop;
end $$;

-- Contrôle (facultatif) : prestataires et demandes à moins de 5 km du point de démonstration.
--   select count(*) from public.provider_profiles p where p.is_active
--     and ST_DWithin(p.location, ST_SetSRID(ST_MakePoint(6.9225, 43.6584), 4326)::geography, 5000);
--   select count(*) from public.requests r where r.status = 'open' and r.lat is not null
--     and ST_DWithin(ST_SetSRID(ST_MakePoint(r.lng, r.lat), 4326)::geography, ST_SetSRID(ST_MakePoint(6.9225, 43.6584), 4326)::geography, 5000);
