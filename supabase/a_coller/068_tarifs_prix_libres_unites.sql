-- 068 — Tarifs libres : prix « par vêtement » et « au m² » (vitres seulement), fin de « Sur devis »,
-- deux services de plus au catalogue. NON APPLIQUÉE (Romain la colle dans Supabase > SQL Editor).
--
-- Décision de Romain du 29/11/2026 : les prix sont libres, saisis par chaque prestataire ; PING ne fixe aucun
-- prix ni pourcentage (la commission reste réglable dans `app_settings`, jamais en dur ici). Cinq manières de
-- tarifer : forfait, à l'heure, forfait + heures sup. (déjà là), par vêtement (repassage), au m² (vitres SEULEMENT,
-- jamais pour les vêtements ni le repassage).
--
-- À coller APRÈS 052 (elle réécrit `book_service`, définie en 045/052) et après 050 (table `service_catalog`).
-- Sans 068, l'application garde le fonctionnement actuel : les deux nouveaux modes ne sont pas proposés (le catalogue
-- de repli de src/lib/catalog.ts n'a que les trois modes d'avant) et aucun écran n'écrit la colonne `price_unit`.
--
-- Additive et rejouable (collée deux fois : même résultat). Aucune ligne existante n'est modifiée ni supprimée côté
-- prestataires, prestations, missions : les prestataires qui ont encore « Sur devis » (`pricing_type = 'devis'`)
-- gardent leur ligne telle quelle ; l'application l'affiche « Prix à fixer » et la rend non réservable jusqu'à ce que
-- le prestataire saisisse un prix. Retour arrière : 068_retour_arriere_tarifs.sql.
--
-- Ce que fait la migration :
--  1. Colonne `price_unit` ('vetement' | 'm2') sur `provider_profiles` et `services` : le PRIX UNITAIRE reste dans
--     `base_price_cents` (pricing_type 'forfait'), l'unité est dans `price_unit`. Règle en base : m² = vitres seulement,
--     vêtement jamais pour les vitres, un prix unitaire exige un prix > 0.
--  2. Colonnes `quantity`, `price_unit`, `unit_price_cents` sur `transactions` : ce que le client a réservé (3 vêtements
--     à 2 €...) est conservé pour le prestataire et pour les litiges ; le montant reste dans `subtotal_cents`.
--  3. Contrainte `service_catalog.pricing_modes` élargie à 'vetement' et 'm2' ('devis' reste admise : les lignes
--     existantes et le retour arrière restent valides) + règle « m² seulement vitres » dans le catalogue.
--  4. Catalogue : repassage = forfait, heure, forfait + heures, vêtement ; vitres = forfait, heure, forfait + heures, m² ;
--     'devis' retiré des modes proposés ; ajout de « Nettoyage fin de chantier » et « Remise en blanc » (actifs, non CESU).
--  5. `book_service` : nouveau paramètre `p_quantity` ; pour un prix unitaire le montant est recalculé EN BASE
--     (prix du prestataire x quantité), le client n'envoie jamais un montant. Ancienne signature retirée (sinon deux
--     fonctions de même nom seraient ambiguës pour l'appel par noms de PostgREST) ; le retour arrière la remet.
-- Vérification : voir la fin du fichier.

-- 0. Prérequis ------------------------------------------------------------------------------------------------
do $$ begin
  if to_regclass('public.service_catalog') is null then
    raise exception '068 : collez d''abord 050_catalogue_services.sql (table service_catalog absente).';
  end if;
  if not exists (select 1 from information_schema.columns where table_schema = 'public'
                   and table_name = 'transactions' and column_name = 'booking_status') then
    raise exception '068 : collez d''abord 052_reservation_a_accepter.sql (réservation à accepter, book_service).';
  end if;
  if to_regprocedure('public._setting_rate(text, numeric)') is null then
    raise exception '068 : fonction _setting_rate absente (052 non collée entièrement).';
  end if;
end $$;

-- 1. Prix unitaire sur la fiche de prix ---------------------------------------------------------------------
alter table public.provider_profiles add column if not exists price_unit text;
alter table public.services          add column if not exists price_unit text;
comment on column public.provider_profiles.price_unit is 'Unité du prix de base : vetement | m2 (m2 = vitres seulement). Null = forfait, heure ou forfait + heures. Le prix unitaire est dans base_price_cents.';
comment on column public.services.price_unit          is 'Unité du prix de base : vetement | m2 (m2 = vitres seulement). Null = forfait, heure ou forfait + heures. Le prix unitaire est dans base_price_cents.';

do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'provider_profiles_price_unit_ok') then
    alter table public.provider_profiles add constraint provider_profiles_price_unit_ok check (
      price_unit is null or (
        price_unit in ('vetement', 'm2') and base_price_cents > 0
        and (price_unit <> 'm2' or trade::text = 'vitres')
        and (price_unit <> 'vetement' or trade::text <> 'vitres')));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'services_price_unit_ok') then
    if exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'services' and column_name = 'trade') then
      alter table public.services add constraint services_price_unit_ok check (
        price_unit is null or (
          price_unit in ('vetement', 'm2') and base_price_cents > 0
          and (price_unit <> 'm2' or coalesce(trade::text, '') = 'vitres')
          and (price_unit <> 'vetement' or coalesce(trade::text, '') <> 'vitres')));
    else
      -- Migration 041 absente : pas de colonne `trade`, seules l'unité et le prix sont contrôlés (book_service contrôle le reste).
      alter table public.services add constraint services_price_unit_ok check (
        price_unit is null or (price_unit in ('vetement', 'm2') and base_price_cents > 0));
    end if;
  end if;
end $$;

-- 2. Quantité réservée sur la mission -------------------------------------------------------------------------
alter table public.transactions add column if not exists quantity numeric;
alter table public.transactions add column if not exists price_unit text;
alter table public.transactions add column if not exists unit_price_cents integer;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'transactions_unit_booking_ok') then
    alter table public.transactions add constraint transactions_unit_booking_ok check (
      (quantity is null and price_unit is null and unit_price_cents is null)
      or (price_unit in ('vetement', 'm2') and quantity > 0 and unit_price_cents > 0));
  end if;
end $$;
comment on column public.transactions.quantity is 'Quantité réservée pour un prix unitaire (nombre de vêtements, m²). Null = forfait ou heure. subtotal_cents = unit_price_cents x quantity.';

-- 3. Catalogue : contrainte élargie + règle « m² seulement vitres » -------------------------------------------
do $$ begin
  alter table public.service_catalog drop constraint if exists service_catalog_pricing_modes_ok;
  alter table public.service_catalog add constraint service_catalog_pricing_modes_ok
    check (cardinality(pricing_modes) >= 1
           and pricing_modes <@ array['forfait','horaire','forfait_heures','devis','vetement','m2']::text[]);
end $$;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'service_catalog_unit_rules') then
    alter table public.service_catalog add constraint service_catalog_unit_rules
      check ((not ('m2' = any (pricing_modes)) or key = 'vitres')
         and (not ('vetement' = any (pricing_modes)) or key <> 'vitres'));
  end if;
end $$;

-- 4. Catalogue : modes par service, unité, deux services de plus -----------------------------------------------
-- « Sur devis » n'est plus proposé (décision Romain 27/11) : retiré des modes proposés, sans toucher aux prestataires.
update public.service_catalog
   set pricing_modes = array_remove(pricing_modes, 'devis')
 where 'devis' = any (pricing_modes) and cardinality(array_remove(pricing_modes, 'devis')) >= 1;
-- Repassage : par vêtement. Vitres : au m² (seul service concerné). Le champ `linen_kg` de l'annonce reste (information pour le pro).
update public.service_catalog
   set pricing_modes = pricing_modes || array['vetement']::text[], unit = 'vetement'
 where key = 'repassage' and not ('vetement' = any (pricing_modes));
update public.service_catalog
   set pricing_modes = pricing_modes || array['m2']::text[], unit = 'm2'
 where key = 'vitres' and not ('m2' = any (pricing_modes));

insert into public.service_catalog
  (key, label, icon, domain, pricing_modes, unit, cesu_eligible, request_fields, required_docs, active, hidden, sort_order)
values
  ('fin_chantier', 'Nettoyage fin de chantier', 's_chantier', 'Bâtiment', array['forfait','horaire','forfait_heures'], null, false,
     array['surface_m2','nombre_pieces','hours_wanted'], '[]'::jsonb, true, false, 50),
  ('remise_blanc', 'Remise en blanc', 's_chantier', 'Bâtiment', array['forfait','horaire','forfait_heures'], null, false,
     array['surface_m2','nombre_pieces','hours_wanted'], '[]'::jsonb, true, false, 60)
on conflict (key) do nothing;

-- 5. book_service : quantité pour un prix unitaire --------------------------------------------------------------
-- Corps de la 052 (section 7) inchangé, sauf : paramètre p_quantity, prix unitaire x quantité, quantité enregistrée.
drop function if exists public.book_service(uuid, uuid, text, numeric, text, text, timestamptz, text, double precision, double precision, text);
create or replace function public.book_service(
  p_provider uuid,
  p_service uuid default null,
  p_mode text default null,
  p_estimated_hours numeric default null,
  p_address text default null,
  p_address_status text default 'profil',
  p_scheduled_at timestamptz default null,
  p_description text default null,
  p_lat double precision default null,
  p_lng double precision default null,
  p_payment_pref text default null,
  p_quantity numeric default null
) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
  src jsonb;
  cat text; label text;
  base_c integer; hourly_c integer; incl numeric; ptype text; unit_k text;
  has_flat boolean; has_hourly boolean; has_overtime boolean; mode text;
  sub integer; bfee integer; sfee integer; brate numeric; srate numeric;
  req_id uuid; tx_id uuid; v_deadline timestamptz;
begin
  if uid is null then raise exception 'Connectez-vous pour réserver.'; end if;
  if p_provider is null or p_provider = uid then raise exception 'Vous ne pouvez pas réserver vos propres services.'; end if;
  if p_address is null or char_length(trim(p_address)) < 5 then raise exception 'Indiquez l''adresse de l''intervention.'; end if;
  if char_length(p_address) > 300 then raise exception 'Adresse trop longue.'; end if;
  if coalesce(p_address_status, 'profil') not in ('profil', 'a_valider') then raise exception 'Adresse : statut inconnu.'; end if;
  if p_scheduled_at is not null and p_scheduled_at < now() - interval '5 minutes' then raise exception 'Choisissez une date à venir.'; end if;
  if p_payment_pref is not null and p_payment_pref not in ('cesu', 'direct', 'indifferent') then raise exception 'Mode de paiement inconnu.'; end if;
  if p_description is not null and char_length(p_description) > 2000 then raise exception 'Description trop longue.'; end if;

  if p_service is not null then
    select to_jsonb(s) into src from public.services s where s.id = p_service and s.provider_id = p_provider;
    if src is null then raise exception 'Cette prestation n''existe plus.'; end if;
    if coalesce((src ->> 'hidden')::boolean, false) then raise exception 'Cette prestation n''est plus proposée.'; end if;
  else
    select to_jsonb(pp) into src from public.provider_profiles pp where pp.id = p_provider;
    if src is null then raise exception 'Prestataire introuvable.'; end if;
  end if;
  select coalesce(nullif(src ->> 'trade', ''), pp.trade::text), pp.trade::text into cat, label
    from public.provider_profiles pp where pp.id = p_provider;
  if not found then raise exception 'Prestataire introuvable.'; end if;

  ptype    := coalesce(src ->> 'pricing_type', 'forfait');
  base_c   := coalesce((src ->> 'base_price_cents')::integer, 0);
  hourly_c := nullif((src ->> 'hourly_rate_cents')::integer, 0);
  incl     := (src ->> 'included_hours')::numeric;
  unit_k   := nullif(src ->> 'price_unit', '');
  if ptype = 'devis' then raise exception 'Ce prestataire n''a pas encore fixé son prix pour cette prestation : écrivez-lui dans la conversation.'; end if;

  if unit_k is not null then
    -- Prix par vêtement / au m² : le prix unitaire est base_c ; ni heure ni heures incluses.
    if unit_k not in ('vetement', 'm2') then raise exception 'Unité de prix inconnue.'; end if;
    if unit_k = 'm2' and cat is distinct from 'vitres' then raise exception 'Le prix au m² n''existe que pour les vitres.'; end if;
    if unit_k = 'vetement' and cat is not distinct from 'vitres' then raise exception 'Le prix par vêtement n''existe pas pour les vitres.'; end if;
    hourly_c := null; incl := null;
  end if;

  has_flat     := base_c > 0;
  has_hourly   := hourly_c is not null and hourly_c > 0;
  has_overtime := has_flat and has_hourly and incl is not null;
  mode := case
    when has_overtime then 'forfait'
    when p_mode = 'horaire' and has_hourly then 'horaire'
    when p_mode = 'forfait' and has_flat then 'forfait'
    when has_flat then 'forfait'
    when has_hourly then 'horaire'
  end;
  if mode is null then raise exception 'Ce prestataire n''a pas encore de prix.'; end if;

  if unit_k is not null then
    if p_quantity is null or p_quantity <= 0 then
      raise exception '%', case when unit_k = 'vetement' then 'Indiquez le nombre de vêtements.' else 'Indiquez la surface en m².' end;
    end if;
    if unit_k = 'vetement' and (p_quantity > 300 or p_quantity <> trunc(p_quantity)) then
      raise exception 'Indiquez un nombre entier de vêtements (300 au plus).';
    end if;
    if unit_k = 'm2' and p_quantity > 2000 then raise exception 'Surface trop grande (2000 m² au plus).'; end if;
    sub := round(base_c * p_quantity)::integer;
  elsif mode = 'horaire' and not has_overtime then
    if p_estimated_hours is null or p_estimated_hours <= 0 or p_estimated_hours > 24 then
      raise exception 'Indiquez une durée estimée (entre 0,5 et 24 h).';
    end if;
    sub := round(hourly_c * p_estimated_hours)::integer;
  else
    sub := base_c;
  end if;
  if sub is null or sub <= 0 then raise exception 'Montant de la prestation invalide.'; end if;

  brate := public._setting_rate('commission_buyer_rate', 0.08);
  srate := public._setting_rate('commission_seller_rate', 0.17);
  bfee := round(sub * brate)::integer;
  sfee := round(sub * srate)::integer;

  insert into public.requests (requester_id, category, description, address, budget_cents, status, payment_pref, lat, lng)
  values (uid, coalesce(cat, label), coalesce(nullif(trim(p_description), ''), coalesce(src ->> 'name', '')),
          trim(p_address), sub + bfee, 'matched', p_payment_pref, p_lat, p_lng)
  returning id into req_id;

  insert into public.transactions (
    kind, buyer_id, seller_id, request_id,
    subtotal_cents, buyer_fee_cents, seller_fee_cents, total_charged_cents, payout_cents,
    hourly_rate_cents, included_hours, base_forfait_cents,
    status, price_confirmed, address_status, scheduled_at, booking_status,
    quantity, price_unit, unit_price_cents)
  values (
    'service', uid, p_provider, req_id,
    sub, bfee, sfee, sub + bfee, sub - sfee,
    case when has_overtime or mode = 'horaire' then hourly_c end,
    case when has_overtime then incl end,
    case when has_overtime then base_c end,
    'pending', true, coalesce(p_address_status, 'profil'), p_scheduled_at, 'en_attente',
    case when unit_k is not null then p_quantity end, unit_k, case when unit_k is not null then base_c end)
  returning id, accept_deadline into tx_id, v_deadline;

  return jsonb_build_object(
    'transaction_id', tx_id, 'request_id', req_id, 'mode', mode,
    'subtotal_cents', sub, 'buyer_fee_cents', bfee, 'seller_fee_cents', sfee,
    'total_charged_cents', sub + bfee, 'payout_cents', sub - sfee,
    'base_price_cents', base_c, 'hourly_rate_cents', hourly_c, 'included_hours', incl,
    'price_unit', unit_k, 'quantity', case when unit_k is not null then p_quantity end,
    'buyer_rate', brate, 'seller_rate', srate,
    'booking_status', 'en_attente', 'accept_deadline', v_deadline);
end $$;
revoke all on function public.book_service(uuid, uuid, text, numeric, text, text, timestamptz, text, double precision, double precision, text, numeric) from public, anon;
grant execute on function public.book_service(uuid, uuid, text, numeric, text, text, timestamptz, text, double precision, double precision, text, numeric) to authenticated;

-- Vérification après collage :
--   select key, pricing_modes, unit, active, hidden from public.service_catalog order by sort_order;
--     -> repassage {forfait,horaire,forfait_heures,vetement} ; vitres {…,m2} ; fin_chantier et remise_blanc présents ; plus de 'devis'.
--   select proname, pronargs from pg_proc where proname = 'book_service';   -> une seule ligne, pronargs = 12.
--   select count(*) from public.provider_profiles where pricing_type = 'devis';   -> prestataires encore « Sur devis » (à fixer par eux).
--   select count(*) from public.services where pricing_type = 'devis';
