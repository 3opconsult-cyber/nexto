-- 068 — RETOUR ARRIÈRE (tarifs libres, prix par vêtement / au m²). À coller seulement si 068 pose problème.
-- Rejouable. Sans DROP de colonne et sans DELETE : aucune donnée n'est perdue (règle 1 : aucune suppression sans
-- l'accord de Romain). Les colonnes `price_unit`, `quantity`, `unit_price_cents` restent en place, inertes.
--
-- AVANT de coller : lister les prestataires qui ont déjà un prix par vêtement / au m², car l'ancienne application les
-- lirait comme un forfait au prix unitaire :
--   select id, trade, base_price_cents, price_unit from public.provider_profiles where price_unit is not null;
--   select id, provider_id, name, base_price_cents, price_unit from public.services where price_unit is not null;
-- S'il y en a, leur demander de repasser en forfait, ou les corriger avec l'accord de Romain.
--
-- Ce que le retour arrière fait :
--  1. Remet la fonction `book_service` de la 052 (11 paramètres) et retire celle à 12 paramètres.
--  2. Catalogue : retire 'vetement' et 'm2' des modes, remet 'devis' (valeur d'origine de la 050), puis remet la
--     contrainte `service_catalog_pricing_modes_ok` d'origine et retire la règle « m² seulement vitres ».
--  3. « Nettoyage fin de chantier » et « Remise en blanc » : masqués et désactivés (pas supprimés : une mission ou une
--     prestation qui les cite garde son libellé).

-- 1. book_service d'origine (copie exacte de la 052, section 7) ------------------------------------------------
drop function if exists public.book_service(uuid, uuid, text, numeric, text, text, timestamptz, text, double precision, double precision, text, numeric);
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
  p_payment_pref text default null
) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
  src jsonb;
  cat text; label text;
  base_c integer; hourly_c integer; incl numeric; ptype text;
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
  select coalesce(nullif(src ->> 'trade', ''), pp.trade), pp.trade into cat, label
    from public.provider_profiles pp where pp.id = p_provider;
  if not found then raise exception 'Prestataire introuvable.'; end if;

  ptype    := coalesce(src ->> 'pricing_type', 'forfait');
  base_c   := coalesce((src ->> 'base_price_cents')::integer, 0);
  hourly_c := nullif((src ->> 'hourly_rate_cents')::integer, 0);
  incl     := (src ->> 'included_hours')::numeric;
  if ptype = 'devis' then raise exception 'Prestation sur devis : demandez un devis dans la conversation.'; end if;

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

  if mode = 'horaire' and not has_overtime then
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
    status, price_confirmed, address_status, scheduled_at, booking_status)
  values (
    'service', uid, p_provider, req_id,
    sub, bfee, sfee, sub + bfee, sub - sfee,
    case when has_overtime or mode = 'horaire' then hourly_c end,
    case when has_overtime then incl end,
    case when has_overtime then base_c end,
    'pending', true, coalesce(p_address_status, 'profil'), p_scheduled_at, 'en_attente')
  returning id, accept_deadline into tx_id, v_deadline;

  return jsonb_build_object(
    'transaction_id', tx_id, 'request_id', req_id, 'mode', mode,
    'subtotal_cents', sub, 'buyer_fee_cents', bfee, 'seller_fee_cents', sfee,
    'total_charged_cents', sub + bfee, 'payout_cents', sub - sfee,
    'base_price_cents', base_c, 'hourly_rate_cents', hourly_c, 'included_hours', incl,
    'buyer_rate', brate, 'seller_rate', srate,
    'booking_status', 'en_attente', 'accept_deadline', v_deadline);
end $$;
revoke all on function public.book_service(uuid, uuid, text, numeric, text, text, timestamptz, text, double precision, double precision, text) from public, anon;
grant execute on function public.book_service(uuid, uuid, text, numeric, text, text, timestamptz, text, double precision, double precision, text) to authenticated;

-- 2. Catalogue -----------------------------------------------------------------------------------------------------
alter table public.service_catalog drop constraint if exists service_catalog_unit_rules;
alter table public.service_catalog drop constraint if exists service_catalog_pricing_modes_ok;
update public.service_catalog
   set pricing_modes = array_remove(array_remove(pricing_modes, 'vetement'), 'm2'),
       unit = case when unit in ('vetement', 'm2') then null else unit end
 where ('vetement' = any (pricing_modes) or 'm2' = any (pricing_modes))
   and cardinality(array_remove(array_remove(pricing_modes, 'vetement'), 'm2')) >= 1;
update public.service_catalog
   set pricing_modes = pricing_modes || array['devis']::text[]
 where key in ('menage', 'repassage', 'nettoyage', 'vitres') and not ('devis' = any (pricing_modes));
alter table public.service_catalog add constraint service_catalog_pricing_modes_ok
  check (cardinality(pricing_modes) >= 1
         and pricing_modes <@ array['forfait','horaire','forfait_heures','devis']::text[]);

-- 3. Deux services ajoutés : masqués et désactivés, jamais supprimés.
update public.service_catalog set active = false, hidden = true where key in ('fin_chantier', 'remise_blanc');

-- Vérification : select proname, pronargs from pg_proc where proname = 'book_service';  -> une ligne, pronargs = 11.
--                select key, pricing_modes, active, hidden from public.service_catalog order by sort_order;
