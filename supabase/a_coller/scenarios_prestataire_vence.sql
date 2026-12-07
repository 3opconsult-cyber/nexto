-- SCÉNARIOS DU PRESTATAIRE AUTOUR DE VENCE (centre 43.7223, 7.1118), 07/12/2026.
-- À coller dans l'éditeur SQL Supabase : https://supabase.com/dashboard/project/wmiawwaxwlvascyflpba/sql/new
-- Ordre conseillé : d'abord 069_visibilite_prestataire.sql (rayon « Où on me voit »), puis ce fichier.
-- Sans 069, ce fichier marche aussi : seuls les rayons de visibilité ne sont pas posés (colonne absente).
--
-- CE QUE ÇA CRÉE (tout est fictif et reconnaissable : e-mails en .invalid, noms « QA » ou « Fictif »,
-- titres finissant par « (scénario Vence) », colonne fictif = true quand elle existe) :
--   a) « QA Scénario » (scenario.pro@ping-demo.invalid), auto-entrepreneur à ~120 m du centre de Vence :
--      ménage 20 €/h et repassage 18 €/h (prix de Fictif 21, demo_proximite.sql), pièce d'identité et assurance
--      validées, créneaux libres aujourd'hui puis 3 jours (8 h à 18 h), rayon « Où on me voit » = 2 km (si 069).
--   b) Avec les clients client.demo1..4@ping-demo.invalid (réutilisés, créés seulement s'ils manquent) :
--      (1) mission VALIDÉE à venir : ménage 2 h, aujourd'hui dans 2 heures (Je pars, QR ou code, fin : jouables) ;
--      (2) mission terminée avec un LITIGE EN COURS (ouvert par le client il y a quelques heures) ;
--      (3) mission terminée avec un LITIGE SOLDÉ par une décision de PING (10 € rendus au client) ;
--      (4) mission terminée VALIDÉE, notée 5 étoiles avec un commentaire (et compte rendu de fin si la table existe) ;
--      (5) trois autres missions terminées notées 5 étoiles (nombre de prestations réalisées : 6, avec 066).
--      Chaque conversation contient quelques messages courts.
--   c) 12 demandes ouvertes de clients fictifs, de 20 m à 9 km du centre de Vence, ménage, repassage, nettoyage
--      (« fin de chantier » n'existe pas au catalogue le 07/12/2026 : remplacé par un nettoyage après petits travaux),
--      pour aujourd'hui et demain, dont 2 urgentes.
--   d) 6 prestataires « Fictif 28 » à « Fictif 33 » (fictif28..33@ping-demo.invalid), de 30 m à 8 km, avec des rayons
--      « Où on me voit » différents (100 m, 500 m, 500 m, aucun, 2 km, 10 km) pour vérifier côté client que la
--      visibilité réelle change (depuis le centre de Vence : Fictif 30 et Fictif 32 doivent être cachés).
--
-- SE CONNECTER : scenario.pro@ping-demo.invalid (prestataire) ; client.demo1..4@ping-demo.invalid (clients) ;
-- fictif28..33@ping-demo.invalid. Même mot de passe que les comptes fictifs : le mot de passe n'est écrit nulle
-- part ici, il est RECOPIÉ (empreinte chiffrée) du compte fictif1@ping-demo.invalid (ou fictif11 / fictif20).
--
-- CHOIX POUR QUE « QA SCÉNARIO » NE SOIT PAS SUSPENDU (piège décrit dans prestataires_fictifs_scenarios.sql) :
--   * les missions terminées (2) à (5) sont INSÉRÉES directement au statut « completed » : le déclencheur de
--     facturation ne réagit qu'à une MISE À JOUR du statut, donc aucune facture, aucun virement de commission
--     à payer, aucune dette, aucune suspension. Conséquence : pas de bouton facture sur ces missions-là ;
--   * seule la mission (1), si elle est terminée dans l'application, émet ses vraies factures : commission du
--     prestataire 17 % de 40 € = 6,80 €. Non réglée, elle passe « en retard » après 15 jours ; la suspension n'a
--     lieu qu'au-delà du plafond (unpaid_ceiling_cents = 50 € le 07/12/2026), soit plus de 7 missions (1) jouées
--     jusqu'au bout et jamais réglées. Après chaque série de tests : marquer la commission « reçue » dans
--     l'administration, ou demander le nettoyage ci-dessous ;
--   * le litige (3) est décidé sans facture : aucun avoir n'est émis, rien n'est dû.
-- Autres effets à connaître : ouvrir les litiges (2) et (3) crée les alertes « Litige ouvert » de l'administration
-- (celle du (3) est aussitôt marquée traitée, le litige étant clos). La décision (3) est écrite directement (la
-- fonction ping_decide_dispute exige un compte administrateur, qu'on ne crée pas) : decided_by reste vide.
-- Un litige ne peut être ouvert que dans les 24 h après la fin (055) : les missions (2) et (3) sont terminées
-- il y a 5 h et 20 h au moment du collage.
--
-- REJOUABLE sans doublon : comptes par e-mail (rien n'est modifié sur un compte qui existe déjà : ni adresse, ni
-- position, ni rayon), créneaux par (prestataire, heure), missions et demandes par titre. La mission (1) est recréée
-- seulement s'il n'y en a plus une en cours aujourd'hui ; une demande ouverte seulement si celle du même titre est
-- périmée (date passée). Rien n'est effacé ni déplacé.
--
-- NETTOYAGE (à coller seul, et SEULEMENT avec l'accord écrit de Romain ; ne touche pas client.demo1..4) :
--   begin;
--   create temp table _f as select id from auth.users
--     where email = 'scenario.pro@ping-demo.invalid' or email ~ '^fictif(2[89]|3[0-3])@ping-demo\.invalid$';
--   create temp table _t as select id, request_id from public.transactions where seller_id in (select id from _f);
--   delete from public.reviews          where transaction_id in (select id from _t);
--   delete from public.client_reviews   where transaction_id in (select id from _t);
--   delete from public.mission_closings where transaction_id in (select id from _t);
--   delete from public.dispute_messages where dispute_id in (select id from public.disputes where transaction_id in (select id from _t));
--   delete from public.disputes         where transaction_id in (select id from _t);
--   delete from public.messages         where transaction_id in (select id from _t);
--   delete from public.transfer_payments where transaction_id in (select id from _t);
--   delete from public.invoices         where transaction_id in (select id from _t);
--   delete from public.commission_debts where transaction_id in (select id from _t);
--   delete from public.transactions     where id in (select id from _t);
--   delete from public.requests         where id in (select request_id from _t) or title like '%(scénario Vence)';
--   delete from public.provider_slots   where provider_id in (select id from _f);
--   delete from public.services         where provider_id in (select id from _f);
--   delete from auth.users              where id in (select id from _f);   -- profils, fiches, pièces en cascade
--   commit;
--   (Les alertes d'administration des deux litiges restent : elles sont marquées traitées ou à traiter à la main.)

-- 0) Prérequis : un compte fictif existant dont on recopie l'empreinte du mot de passe. Arrêt net sinon.
do $$ begin
  if not exists (select 1 from auth.users
                 where email in ('fictif1@ping-demo.invalid', 'fictif11@ping-demo.invalid', 'fictif20@ping-demo.invalid')
                   and encrypted_password is not null) then
    raise exception 'Aucun compte fictif (fictif1, fictif11 ou fictif20) : collez d''abord les scripts des prestataires fictifs.';
  end if;
end $$;

-- 1) Clients fictifs client.demo1..4 : réutilisés ; créés seulement s'ils manquent (rien n'est changé s'ils existent).
do $$
declare r record; v_uid uuid;
  v_hash text := (select encrypted_password from auth.users
                  where email in ('fictif1@ping-demo.invalid', 'fictif11@ping-demo.invalid', 'fictif20@ping-demo.invalid')
                    and encrypted_password is not null order by email limit 1);
begin
  for r in
    select * from (values
      ('client.demo1@ping-demo.invalid', 'Camille'), ('client.demo2@ping-demo.invalid', 'Thomas'),
      ('client.demo3@ping-demo.invalid', 'Léa'),     ('client.demo4@ping-demo.invalid', 'Antoine')
    ) as t(email, prenom)
  loop
    select id into v_uid from auth.users where email = r.email;
    if v_uid is not null then continue; end if;
    v_uid := gen_random_uuid();
    insert into auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, created_at, updated_at,
                            confirmation_token, recovery_token, email_change_token_new, email_change,
                            raw_app_meta_data, raw_user_meta_data)
    values (v_uid, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', r.email, v_hash,
            now(), now(), now(), '', '', '', '',
            '{"provider":"email","providers":["email"]}'::jsonb,
            jsonb_build_object('first_name', r.prenom, 'last_name', '', 'role', 'client'));
    update public.profiles set full_name = r.prenom, first_name = r.prenom, last_name = '', city = 'Vence',
      address = 'Vence (adresse de démonstration)', is_pro = false, phone_enc = coalesce(phone_enc, '06 39 97 00 00'),
      avatar_hue = (('x' || substr(md5(r.email), 1, 6))::bit(24)::int) % 360
    where id = v_uid;
  end loop;
end $$;

-- 2) Prestataires : QA Scénario et Fictif 28 à 33. Position calculée depuis le centre de Vence (distance, cap).
--    Un compte qui existe déjà n'est ni modifié ni déplacé (fiche insérée seulement si elle manque).
do $$
declare r record; v_uid uuid; v_new boolean; v_n integer; v_lat double precision; v_lng double precision;
  v_hash text := (select encrypted_password from auth.users
                  where email in ('fictif1@ping-demo.invalid', 'fictif11@ping-demo.invalid', 'fictif20@ping-demo.invalid')
                    and encrypted_password is not null order by email limit 1);
  v_col_inc  boolean := exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'provider_profiles' and column_name = 'included_hours');
  v_col_vat  boolean := exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'provider_profiles' and column_name = 'vat_status');
  v_col_rad  boolean := exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'provider_profiles' and column_name = 'visible_radius_m');
  v_col_sap  boolean := exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'provider_profiles' and column_name = 'sap_number');
begin
  for r in
    select * from (values
      -- e-mail, nom, distance (m), cap (°), métier, statut, forme, siret, société, mode, forfait, horaire, heures incluses, TVA, rayon visible (m)
      -- Prix repris des scripts existants : 20 €/h (Fictif 21), 22 €/h (Fictif 13, 26), 16 €/h (Fictif 23),
      -- 90 € + 28 €/h, 3 h (Fictif 22), 15 €/h (Fictif 25), 60 € + 22 €/h, 3 h (Fictif 27).
      ('scenario.pro@ping-demo.invalid', 'QA Scénario', 120, 40, 'menage',    'auto_entrepreneur', 'micro', '89900000200099', null,                    'horaire', 0,    2000, null::integer, 'franchise', 2000),
      ('fictif28@ping-demo.invalid',     'Fictif 28',    30, 300, 'menage',    'auto_entrepreneur', 'micro', '88200000200028', null,                    'horaire', 0,    2200, null, 'franchise', 100),
      ('fictif29@ping-demo.invalid',     'Fictif 29',   400, 200, 'repassage', 'auto_entrepreneur', 'micro', '88200000200029', null,                    'horaire', 0,    1600, null, 'franchise', 500),
      ('fictif30@ping-demo.invalid',     'Fictif 30',   900,  90, 'nettoyage', 'eurl',              'eurl',  '88200000200030', 'Vence Net QA (EURL)',   'forfait', 9000, 2800, 3,    'assujetti', 500),
      ('fictif31@ping-demo.invalid',     'Fictif 31',  2000, 160, 'menage',    'particulier',       null,    null,             null,                    'horaire', 0,    2200, null, null,        null),
      ('fictif32@ping-demo.invalid',     'Fictif 32',  4500, 250, 'repassage', 'particulier',       null,    null,             null,                    'horaire', 0,    1500, null, null,        2000),
      ('fictif33@ping-demo.invalid',     'Fictif 33',  8000, 120, 'menage',    'sarl',              'sarl',  '88200000200033', 'Maison Nette QA (SARL)', 'forfait', 6000, 2200, 3,    'assujetti', 10000)
    ) as t(email, nom, dist, cap, trade, statut, forme, siret, societe, mode, forfait, horaire, inclus, tva, rayon)
  loop
    v_lat := 43.7223 + r.dist * cos(radians(r.cap)) / 111320.0;
    v_lng := 7.1118  + r.dist * sin(radians(r.cap)) / (111320.0 * cos(radians(43.7223)));
    v_new := false;
    select id into v_uid from auth.users where email = r.email;
    if v_uid is null then
      v_uid := gen_random_uuid(); v_new := true;
      insert into auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, created_at, updated_at,
                              confirmation_token, recovery_token, email_change_token_new, email_change,
                              raw_app_meta_data, raw_user_meta_data)
      values (v_uid, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', r.email, v_hash,
              now(), now(), now(), '', '', '', '',
              '{"provider":"email","providers":["email"]}'::jsonb,
              jsonb_build_object('first_name', r.nom, 'last_name', '', 'role', 'pro'));
      update public.profiles set full_name = r.nom, first_name = r.nom, last_name = '', city = 'Vence',
        address = 'Vence, à ' || r.dist || ' m du centre (démonstration)', is_pro = true,
        phone_enc = '06 39 98 78 ' || lpad(((('x' || substr(md5(r.email), 1, 6))::bit(24)::int) % 100)::text, 2, '0'),
        avatar_hue = (('x' || substr(md5(r.email), 1, 6))::bit(24)::int) % 360
      where id = v_uid;
    end if;

    insert into public.provider_profiles (id, trade, legal_status, siret, company_name, bio, pricing_type,
       base_price_cents, hourly_rate_cents, lat, lng, location, rating, reviews_count, is_active)
    values (v_uid, r.trade, r.statut::legal_status, r.siret, r.societe,
      'Profil de démonstration PING (scénario Vence), à ' || r.dist || ' m du centre de Vence. Ne correspond à aucun prestataire réel.',
      r.mode::pricing_type, r.forfait, r.horaire, v_lat, v_lng, ST_SetSRID(ST_MakePoint(v_lng, v_lat), 4326)::geography, 0, 0, true)
    on conflict (id) do nothing;
    get diagnostics v_n = row_count;

    if v_n = 1 then   -- fiche créée à l'instant : réglages complémentaires (jamais sur une fiche existante)
      if v_col_inc then execute 'update public.provider_profiles set included_hours = $1 where id = $2' using r.inclus, v_uid; end if;
      if v_col_vat then
        execute 'update public.provider_profiles set legal_form = $1, vat_status = $2 where id = $3' using r.forme, r.tva, v_uid;
      end if;
      if v_col_sap then execute 'update public.provider_profiles set accepts_cesu_prefinance = false where id = $1' using v_uid; end if;
    end if;
    -- Rayon « Où on me voit » (069) : posé seulement s'il n'est pas déjà réglé (un réglage fait dans l'app est gardé).
    if v_col_rad and r.rayon is not null then
      execute 'update public.provider_profiles set visible_radius_m = $1 where id = $2 and visible_radius_m is null' using r.rayon, v_uid;
    end if;

    insert into public.documents (owner_id, kind, status, valid_until)
    select v_uid, 'identite'::doc_kind, 'valid'::doc_status, current_date + 365
    where not exists (select 1 from public.documents d where d.owner_id = v_uid and d.kind = 'identite');
    if r.statut <> 'particulier' then
      insert into public.documents (owner_id, kind, status, valid_until)
      select v_uid, 'rcpro'::doc_kind, 'valid'::doc_status, current_date + 365
      where not exists (select 1 from public.documents d where d.owner_id = v_uid and d.kind = 'rcpro');
    end if;
  end loop;
end $$;

-- 3) QA Scénario : deux prestations au choix, ménage 20 €/h et repassage 18 €/h (prix de Fictif 21).
insert into public.services (provider_id, name, price_cents, description, pricing_type, base_price_cents, hourly_rate_cents)
select u.id, s.name, s.price_cents, s.descr, s.mode::pricing_type, s.base, s.hourly
from auth.users u, (values
  ('Ménage',    2000, 'Ménage courant, à l''heure.',             'horaire', 0, 2000),
  ('Repassage', 1800, 'Repassage du linge courant, à l''heure.', 'horaire', 0, 1800)
) as s(name, price_cents, descr, mode, base, hourly)
where u.email = 'scenario.pro@ping-demo.invalid'
  and not exists (select 1 from public.services x where x.provider_id = u.id and x.name = s.name);
do $$ begin
  update public.services x set trade = case when x.name = 'Ménage' then 'menage' else 'repassage' end
  where x.provider_id = (select id from auth.users where email = 'scenario.pro@ping-demo.invalid') and x.trade is null;
exception when undefined_column then null; end $$;

-- 4) Missions de QA Scénario avec les clients client.demo1..4, conversations, litiges, avis.
do $$
declare
  m record; v_seller uuid; v_buyer uuid; v_rid uuid; v_tid uuid; v_did uuid; v_done timestamptz; v_start timestamptz;
  v_br numeric; v_sr numeric; v_bf integer; v_sf integer; v_label text; i integer; v_msg text[];
  v_col_tf  boolean := exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'transactions' and column_name = 'fictif');
  v_col_rf  boolean := exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'requests' and column_name = 'fictif');
  v_col_bk  boolean := exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'transactions' and column_name = 'booking_status');
  v_col_med boolean := exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'disputes' and column_name = 'decided_at');
  v_tab_cl  boolean := to_regclass('public.mission_closings') is not null;
begin
  select id into v_seller from auth.users where email = 'scenario.pro@ping-demo.invalid';
  if v_seller is null then return; end if;
  -- Taux de commission lus en base (réglables, jamais en dur) ; repli sur les valeurs du 26/10/2026.
  select coalesce(max(case when key = 'commission_buyer_rate'  and jsonb_typeof(value) = 'number' then (value #>> '{}')::numeric end), 0.08),
         coalesce(max(case when key = 'commission_seller_rate' and jsonb_typeof(value) = 'number' then (value #>> '{}')::numeric end), 0.17)
    into v_br, v_sr
    from public.app_settings where key in ('commission_buyer_rate', 'commission_seller_rate');

  for m in
    select * from (values
      -- n, client, métier, titre, montant (cts), taux horaire (cts), minutes, terminée il y a (heures ; null = à venir), étoiles, commentaire, messages (client | prestataire alternés)
      (1, 1, 'menage',    'Ménage 2 h aujourd''hui, mission validée à venir (scénario Vence)', 4000, 2000, 120, null::integer, null::integer, null::text,
         array['Bonjour, l''interphone est au nom de Camille, 2e étage.', 'Bien noté, je vous préviens quand je pars.', 'Parfait, à tout à l''heure.']),
      (2, 2, 'menage',    'Ménage 3 h, litige en cours (scénario Vence)',                      6000, 2000, 180, 5,    null, null,
         array['Bonjour, les produits sont sous l''évier.', 'Merci, j''arrive à l''heure prévue.', 'La porte sera ouverte.']),
      (3, 3, 'repassage', 'Repassage 2 h, litige soldé par PING (scénario Vence)',             3600, 1800, 120, 20,   null, null,
         array['Bonjour, le panier est dans l''entrée.', 'Très bien, je m''en occupe en arrivant.']),
      (4, 4, 'menage',    'Ménage 2 h, mission validée et notée (scénario Vence)',             4000, 2000, 120, 72,   5,
         'Appartement impeccable, ponctuelle et très agréable. Je recommande.',
         array['Bonjour, pouvez-vous insister sur la cuisine ?', 'Oui, je commence par la cuisine.', 'Merci beaucoup, c''est parfait.']),
      (5, 1, 'repassage', 'Repassage 2 h, mission notée (scénario Vence)',                     3600, 1800, 120, 216,  5,
         'Chemises parfaitement repassées, merci.',
         array['Bonjour, une dizaine de chemises cette fois.', 'Pas de souci, à demain 10 h.']),
      (6, 2, 'menage',    'Ménage 2 h, mission notée (scénario Vence)',                        4000, 2000, 120, 384,  5,
         'Travail soigné et rapide, rien à redire.',
         array['Bonjour, je laisse la clé chez la gardienne.', 'Bien noté, merci.']),
      (7, 3, 'menage',    'Ménage 3 h, mission notée (scénario Vence)',                        6000, 2000, 180, 600,  5,
         'Maison nette du sol au plafond, je la reprendrai.',
         array['Bonjour, trois chambres et deux salles de bain.', 'Entendu, je prévois les trois heures.'])
    ) as t(n, c, cat, titre, montant, taux, minutes, heures, etoiles, avis, msgs)
  loop
    select id into v_buyer from auth.users where email = 'client.demo' || m.c || '@ping-demo.invalid';
    if v_buyer is null then continue; end if;

    if m.heures is null then
      -- (1) Recréée seulement s'il n'y a plus de mission (1) en cours aujourd'hui (heure de Paris).
      if exists (select 1 from public.transactions x join public.requests q on q.id = x.request_id
                 where x.seller_id = v_seller and q.title = m.titre and x.status::text not in ('cancelled', 'completed', 'released')
                   and (x.scheduled_at at time zone 'Europe/Paris')::date = (now() at time zone 'Europe/Paris')::date) then
        continue;
      end if;
    elsif exists (select 1 from public.transactions x join public.requests q on q.id = x.request_id
                  where x.seller_id = v_seller and q.title = m.titre) then
      continue;
    end if;

    v_bf := round(m.montant * v_br); v_sf := round(m.montant * v_sr);
    insert into public.requests (requester_id, category, title, description, address, lat, lng, budget_cents, status)
    values (v_buyer, m.cat, m.titre, 'Mission fictive de démonstration (scénario Vence). Donnée fictive.',
            m.c || ' avenue de la Démonstration, 06140 Vence (adresse fictive)',
            43.7223 + (0.0015 * m.c), 7.1118 - (0.0012 * m.c), m.montant, 'matched')
    returning id into v_rid;
    if v_col_rf then execute 'update public.requests set fictif = true where id = $1' using v_rid; end if;

    if m.heures is null then
      v_start := now() + interval '2 hours';
      insert into public.transactions (kind, buyer_id, seller_id, request_id, subtotal_cents, buyer_fee_cents, seller_fee_cents,
                                       total_charged_cents, payout_cents, status, price_confirmed, scheduled_at, hourly_rate_cents, created_at)
      values ('service', v_buyer, v_seller, v_rid, m.montant, v_bf, v_sf, m.montant + v_bf, m.montant - v_sf,
              'pending', true, v_start, m.taux, now() - interval '1 hour')
      returning id into v_tid;
    else
      v_done := now() - make_interval(hours => m.heures);
      v_start := v_done - make_interval(mins => m.minutes);
      insert into public.transactions (kind, buyer_id, seller_id, request_id, subtotal_cents, buyer_fee_cents, seller_fee_cents,
                                       total_charged_cents, payout_cents, status, price_confirmed, scheduled_at, arrived_at,
                                       completed_at, duration_minutes, hourly_rate_cents, created_at)
      values ('service', v_buyer, v_seller, v_rid, m.montant, v_bf, v_sf, m.montant + v_bf, m.montant - v_sf,
              'completed', true, v_start, v_start, v_done, m.minutes, m.taux, v_start - interval '2 days')
      returning id into v_tid;
    end if;
    if v_col_tf then execute 'update public.transactions set fictif = true where id = $1' using v_tid; end if;
    if v_col_bk then
      execute 'update public.transactions set booking_status = ''acceptee'', accepted_at = coalesce(accepted_at, created_at + interval ''10 minutes'') where id = $1' using v_tid;
    end if;

    -- Conversation : client puis prestataire, en alternance, avant le rendez-vous.
    v_msg := m.msgs;
    for i in 1 .. coalesce(array_length(v_msg, 1), 0) loop
      insert into public.messages (transaction_id, sender_id, kind, body, created_at)
      values (v_tid, case when i % 2 = 1 then v_buyer else v_seller end, 'text', v_msg[i],
              least(v_start, now()) - make_interval(mins => (60 - i * 10)));
    end loop;

    -- (2) Litige en cours, ouvert par le client 1 h après la fin (aucune offre en attente : rien ne le clôt tout seul).
    if m.n = 2 then
      insert into public.disputes (transaction_id, opener_id, reason, category, claimed_cents, created_at)
      values (v_tid, v_buyer, 'La salle de bain et la cuisine n''ont pas été faites, il manque environ une heure de ménage.',
              'qualite', 2000, v_done + interval '1 hour')
      returning id into v_did;
      insert into public.dispute_messages (dispute_id, sender_id, kind, body, created_at) values
        (v_did, v_buyer,  'text', 'Bonjour, la salle de bain n''a pas été nettoyée. Je demande 20 €.', v_done + interval '70 minutes'),
        (v_did, v_seller, 'text', 'Bonjour, nous avions commencé par les chambres. Je peux repasser jeudi pour la salle de bain.', v_done + interval '100 minutes'),
        (v_did, v_buyer,  'text', 'Je préfère un geste sur le prix, on en parle ici.', v_done + interval '2 hours');
    end if;

    -- (3) Litige soldé par une décision de PING : 10 € rendus au client, 26 € pour le prestataire.
    if m.n = 3 then
      insert into public.disputes (transaction_id, opener_id, reason, category, claimed_cents, created_at)
      values (v_tid, v_buyer, 'Une partie du linge a été rendue froissée, je conteste le montant.', 'montant', 1800, v_done + interval '30 minutes')
      returning id into v_did;
      insert into public.dispute_messages (dispute_id, sender_id, kind, body, created_at) values
        (v_did, v_buyer,  'text', 'Bonjour, quatre chemises sont à reprendre. Je demande 18 €.', v_done + interval '40 minutes'),
        (v_did, v_seller, 'text', 'Bonjour, deux chemises étaient encore humides. Je propose 5 €.', v_done + interval '90 minutes');
      if v_col_med then
        v_label := 'Décision de PING : 10,00 € rendus au client, 26,00 € pour le prestataire. Motif : linge en partie à reprendre, '
                   || 'constaté sur les photos ; le reste de la prestation est dû.';
        insert into public.dispute_messages (dispute_id, sender_id, kind, body, created_at) values
          (v_did, v_buyer, 'system', 'Le client demande l''intervention de PING. PING prend le relais dans ce fil : il lit les échanges '
             || 'et les pièces, puis rend sa décision (montant rendu au client, reste versé au prestataire). Le paiement reste bloqué d''ici là.',
           v_done + interval '3 hours'),
          (v_did, null, 'mediation', v_label || '. Litige clos. Le paiement est débloqué selon cette décision.', v_done + interval '5 hours');
        execute 'update public.disputes set mediation_requested_at = $2, mediation_requested_by = $3,
                   decision_refund_cents = 1000, decision_payout_cents = 2600, decision_reason = $4,
                   decided_at = $5, status = ''resolved'', resolution = left($6, 1000), closed_at = $5
                 where id = $1'
          using v_did, v_done + interval '3 hours', v_buyer,
                'Linge en partie à reprendre, constaté sur les photos ; le reste de la prestation est dû.',
                v_done + interval '5 hours', v_label;
      else
        v_label := 'Décision de PING : 10,00 € rendus au client, 26,00 € pour le prestataire';
        update public.disputes set status = 'resolved', resolution = v_label where id = v_did;
      end if;
      insert into public.messages (transaction_id, sender_id, kind, body, created_at)
      values (v_tid, v_seller, 'system', 'Litige clos. ' || v_label || '.', v_done + interval '5 hours');
    end if;

    -- Chronologie des fils (2) et (3) : le message « paiement bloqué » (posé par 054 à l'heure du collage) et les
    -- copies des messages du litige dans la conversation (059b) reprennent l'heure de leur original.
    if m.n in (2, 3) then
      update public.dispute_messages dm set created_at = d.created_at
        from public.disputes d
       where d.id = v_did and dm.dispute_id = v_did and dm.kind = 'system' and dm.created_at > now() - interval '1 minute';
      begin
        execute 'update public.messages m set created_at = dm.created_at from public.dispute_messages dm
                  where m.dispute_message_id = dm.id and dm.dispute_id = $1' using v_did;
      exception when undefined_column then null;
      end;
    end if;

    -- (4) et (5) : avis 5 étoiles du client.
    if m.etoiles is not null then
      insert into public.reviews (transaction_id, rater_id, ratee_id, stars, quality_stars, service_stars, recommend, tip_cents, comment, created_at)
      values (v_tid, v_buyer, v_seller, m.etoiles, m.etoiles, m.etoiles, true, 0, m.avis, v_done + interval '2 hours');
    end if;
    -- (4) : compte rendu de fin du prestataire (table de 069_cloture_note_photos_geste), sans photo.
    if m.n = 4 and v_tab_cl then
      execute 'insert into public.mission_closings (transaction_id, author_id, note, created_at) values ($1, $2, $3, $4) on conflict do nothing'
        using v_tid, v_seller, 'Ménage complet : cuisine, salle de bain et sols. Clés rendues à la gardienne.', v_done;
    end if;
  end loop;
end $$;

-- 5) Créneaux libres : aujourd'hui (heures à venir) puis 3 jours, 8 h à 18 h toutes les 2 heures (heure de Paris).
--    Pour QA Scénario, aucun créneau libre ne chevauche la mission (1) du jour.
insert into public.provider_slots (provider_id, starts_at, duration_minutes)
select u.id, s.t, 120
from auth.users u
cross join generate_series(0, 3) as d
cross join (values (8), (10), (12), (14), (16), (18)) as hh(h)
cross join lateral (select ((date_trunc('day', now() at time zone 'Europe/Paris') + make_interval(days => d, hours => h)) at time zone 'Europe/Paris') as t) s
where (u.email = 'scenario.pro@ping-demo.invalid' or u.email ~ '^fictif(2[89]|3[0-3])@ping-demo\.invalid$')
  and s.t > now() + interval '1 hour'
  and not exists (select 1 from public.transactions x
                  where x.seller_id = u.id and x.status::text not in ('cancelled', 'completed', 'released')
                    and x.scheduled_at > s.t - interval '2 hours' and x.scheduled_at < s.t + interval '2 hours')
on conflict (provider_id, starts_at) do nothing;

-- 6) Douze demandes ouvertes autour de Vence, de 20 m à 9 km (crans du rayon « Ce que je vois »), 2 urgentes.
do $$
declare r record; v_buyer uuid; v_rid uuid; v_lat double precision; v_lng double precision; v_titre text;
  v_col_rf boolean := exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'requests' and column_name = 'fictif');
begin
  for r in
    select * from (values
      -- client, métier, titre, description, distance (m), cap (°), jour (0 = aujourd'hui), créneau, urgente, budget min, budget max
      -- Budgets repris de demo_proximite.sql.
      (1, 'menage',    'Ménage 2 h ce matin',                   'Appartement de 45 m², produits fournis.',            20,   10, 0, 'matin',            true,  4000, 6000),
      (2, 'repassage', 'Panier de repassage',                   'Une dizaine de chemises et du linge de maison.',     60,  100, 0, 'après-midi',       false, 2500, 4000),
      (3, 'nettoyage', 'Vitres d''une maison',                  'Six fenêtres et une baie vitrée.',                  120,  200, 1, 'matin',            false, 6000, 9000),
      (4, 'menage',    'Ménage après départ de locataires',     'Studio à remettre en état, 3 h environ.',           300,  290, 1, 'journée',          false, 7000, 9000),
      (1, 'repassage', 'Repassage à l''heure',                  'Linge de famille, 2 h environ.',                    450,   45, 0, 'soir',             false, 3000, 4000),
      (2, 'menage',    'Ménage hebdomadaire',                   'Maison de 90 m², toutes les semaines.',             800,  135, 1, 'matin',            false, 5000, 7000),
      (3, 'menage',    'Coup de main rapide',                   'Cuisine et salle de bain, 1 h 30.',                1500,  225, 0, 'dès que possible', true,  3000, 4500),
      (4, 'nettoyage', 'Nettoyage après petits travaux',        'Poussière de plâtre dans deux pièces, sols et vitres.', 3000, 315, 1, 'journée',     false, 7000, 9000),
      (1, 'repassage', 'Repassage de draps',                    'Quatre parures de lit.',                           4800,   80, 1, 'après-midi',       false, 2500, 4000),
      (2, 'menage',    'Ménage de printemps',                   'Maison T4, placards et vitres intérieures.',        6500,  170, 1, 'journée',          false, 7000, 9000),
      (3, 'nettoyage', 'Nettoyage d''une terrasse',             'Terrasse de 20 m² et salon de jardin.',            8000,  260, 0, 'après-midi',       false, 6000, 9000),
      (4, 'menage',    'Ménage d''un bureau',                   'Bureau de 40 m², une fois.',                       9000,  350, 1, 'soir',             false, 4000, 6000)
    ) as t(c, cat, titre, descr, dist, cap, jours, creneau, urgent, bmin, bmax)
  loop
    select id into v_buyer from auth.users where email = 'client.demo' || r.c || '@ping-demo.invalid';
    if v_buyer is null then continue; end if;
    v_titre := r.titre || ' (scénario Vence)';
    if exists (select 1 from public.requests q where q.requester_id = v_buyer and q.title = v_titre and q.status = 'open'
               and coalesce(q.desired_date, current_date) >= (now() at time zone 'Europe/Paris')::date) then continue; end if;
    v_lat := 43.7223 + r.dist * cos(radians(r.cap)) / 111320.0;
    v_lng := 7.1118  + r.dist * sin(radians(r.cap)) / (111320.0 * cos(radians(43.7223)));
    insert into public.requests (requester_id, category, title, description, address, lat, lng, budget_cents,
                                 budget_min_cents, budget_max_cents, desired_date, desired_slot, urgent, status)
    values (v_buyer, r.cat, v_titre, r.descr || ' Donnée fictive de démonstration, à ' || r.dist || ' m du centre de Vence.',
            'Vence (adresse de démonstration)', v_lat, v_lng, r.bmax, r.bmin, r.bmax,
            (now() at time zone 'Europe/Paris')::date + r.jours, r.creneau, r.urgent, 'open')
    returning id into v_rid;
    if v_col_rf then execute 'update public.requests set fictif = true where id = $1' using v_rid; end if;
  end loop;
end $$;

-- 7) Note moyenne et nombre d'avis des fiches créées ici (le trigger les recalcule déjà ; ceci sécurise).
update public.provider_profiles pp set
  rating = coalesce((select round(avg(stars)::numeric, 1) from public.reviews where ratee_id = pp.id), 0),
  reviews_count = (select count(*) from public.reviews where ratee_id = pp.id)
where pp.id in (select id from auth.users
                where email = 'scenario.pro@ping-demo.invalid' or email ~ '^fictif(2[89]|3[0-3])@ping-demo\.invalid$');

-- VÉRIFICATIONS après collage (facultatif) :
--   -- a) et d) : comptes, distance au centre de Vence, rayon (colonne de 069), créneaux libres à venir.
--   select u.email, pr.full_name, round(ST_Distance(pp.location, ST_SetSRID(ST_MakePoint(7.1118, 43.7223), 4326)::geography)) as distance_m,
--          to_jsonb(pp) -> 'visible_radius_m' as rayon, pp.rating, pp.reviews_count, pp.is_active,
--          (select count(*) from public.provider_slots s where s.provider_id = pp.id and s.starts_at > now()) as creneaux
--   from public.provider_profiles pp join auth.users u on u.id = pp.id join public.profiles pr on pr.id = pp.id
--   where u.email = 'scenario.pro@ping-demo.invalid' or u.email ~ '^fictif(2[89]|3[0-3])@ping-demo\.invalid$' order by 3;
--   -- b) : missions de QA Scénario, litiges, avis (7 lignes attendues au premier collage).
--   select q.title, t.status, t.scheduled_at, t.completed_at, d.status as litige, r.stars,
--          (select count(*) from public.messages m where m.transaction_id = t.id) as messages
--   from public.transactions t join public.requests q on q.id = t.request_id
--   left join public.disputes d on d.transaction_id = t.id left join public.reviews r on r.transaction_id = t.id
--   where t.seller_id = (select id from auth.users where email = 'scenario.pro@ping-demo.invalid') order by t.scheduled_at;
--   -- Le compte QA Scénario n'est pas suspendu et n'a aucune dette :
--   select pp.is_active, pp.payments_suspended_at,
--          (select count(*) from public.commission_debts c where c.provider_id = pp.id and c.status = 'open') as dettes
--   from public.provider_profiles pp where pp.id = (select id from auth.users where email = 'scenario.pro@ping-demo.invalid');
--   -- c) : demandes ouvertes (12 attendues).
--   select title, category, urgent, desired_date,
--          round(ST_Distance(ST_SetSRID(ST_MakePoint(lng, lat), 4326)::geography, ST_SetSRID(ST_MakePoint(7.1118, 43.7223), 4326)::geography)) as distance_m
--   from public.requests where title like '%(scénario Vence)' and status = 'open' order by distance_m;
--   -- Visibilité depuis le centre de Vence (après 069) : Fictif 30 et Fictif 32 attendus.
--   select pr.full_name from public.providers_hidden_at(43.7223, 7.1118,
--     array(select id from auth.users where email = 'scenario.pro@ping-demo.invalid' or email ~ '^fictif(2[89]|3[0-3])@ping-demo\.invalid$')) h
--   join public.profiles pr on pr.id = h;
