-- À COLLER dans Supabase (projet wmiawwaxwlvascyflpba) > SQL Editor > New query > Run. 13-14/12/2026.
-- Contient 078 (pas de double réservation), 079 (photos de profil visibles), 080 (scan sans réseau), 081 (commande à plusieurs prestations, minimum, déplacement). Ne supprime rien.

-- 078 : un prestataire ne peut pas être réservé deux fois sur la même plage horaire (Romain, 13/12/2026).
-- Avant : seul un créneau proposé (provider_slots) était bloqué ; une réservation à date libre pouvait tomber sur
-- une autre. Durée d'une mission : heures incluses, sinon montant / tarif horaire, sinon 2 h (entre 1 h et 12 h).
-- Ne supprime rien ; ne touche pas aux missions existantes (contrôle à la création et au changement d'heure).
create or replace function public._tx_duration(t public.transactions)
returns interval language sql immutable as $$
  select make_interval(mins => (60 * greatest(1, least(12, coalesce(
    t.included_hours,
    case when coalesce(t.hourly_rate_cents, 0) > 0 then t.subtotal_cents::numeric / t.hourly_rate_cents end,
    2))))::int)
$$;

create or replace function public._no_double_booking()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.scheduled_at is null or new.seller_id is null then return new; end if;
  if new.status::text in ('cancelled', 'refunded', 'completed') or new.booking_status in ('refusee', 'expiree') then return new; end if;
  if exists (
    select 1 from public.transactions t
    where t.seller_id = new.seller_id and t.id <> new.id and t.scheduled_at is not null
      and t.status::text not in ('cancelled', 'refunded', 'completed')
      and t.booking_status not in ('refusee', 'expiree')
      and tstzrange(t.scheduled_at, t.scheduled_at + public._tx_duration(t))
          && tstzrange(new.scheduled_at, new.scheduled_at + public._tx_duration(new))
  ) then
    raise exception 'Ce prestataire est déjà réservé à cette heure-là. Choisissez un autre horaire.';
  end if;
  return new;
end $$;

drop trigger if exists trg_no_double_booking on public.transactions;
create trigger trg_no_double_booking before insert or update of scheduled_at on public.transactions
  for each row execute function public._no_double_booking();

-- 079 : photo de profil visible sur les fiches résumé (Romain, 13/12/2026).
-- Renvoie SEULEMENT l'URL de la photo choisie par la personne (profiles.avatar_url), jamais le nom complet,
-- le téléphone, l'e-mail ou l'adresse (règle « Ce que l'un voit de l'autre »). Lecture ouverte (la carte se consulte sans compte) : on ne peut lire que des photos déjà publiques.
-- Ne supprime rien.
create or replace function public.public_avatars(p_ids uuid[])
returns table(id uuid, avatar_url text)
language sql stable security definer set search_path = public as $$
  select p.id, p.avatar_url from public.profiles p
  where p.id = any(p_ids[1:200]) and p.avatar_url is not null
$$;
revoke all on function public.public_avatars(uuid[]) from public;
grant execute on function public.public_avatars(uuid[]) to anon, authenticated; -- la carte se consulte aussi sans compte

-- Photo du client sur son annonce (carte du prestataire) : seulement la photo, jamais le nom complet ni l'adresse.
create or replace function public.request_client_avatar(p_request uuid)
returns text language sql stable security definer set search_path = public as $$
  select p.avatar_url from public.requests r join public.profiles p on p.id = r.requester_id
  where r.id = p_request and r.status = 'open'
$$;
revoke all on function public.request_client_avatar(uuid) from public;
grant execute on function public.request_client_avatar(uuid) to authenticated;

-- 080 : scan QR ou code fait SANS RÉSEAU (Romain, 13/12/2026 : « bien sûr qu'il y a un scan sans réseau »).
-- Le téléphone du prestataire garde le scan et son heure ; au retour du réseau, il l'envoie ici.
-- Accepté seulement si : le scan date de moins de 2 h, le code ou le QR était valable À L'HEURE DU SCAN, la fenêtre
-- horaire de la mission était ouverte à cette heure-là. L'heure retenue est celle du scan ; l'heure de réception
-- est gardée dans presence_notes (« le »), et un message prévient le client dans le chat (il peut contester :
-- litige, règles habituelles). Ne supprime rien ; validate_presence (en ligne) est inchangée.
create or replace function public.validate_presence_offline(p_transaction uuid, p_phase text, p_proof text, p_scanned_at timestamptz)
returns jsonb language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); t record; pr record; proof text := regexp_replace(coalesce(p_proof, ''), '\s', '', 'g');
        w jsonb; kind text; res jsonb; v_at timestamptz := p_scanned_at;
begin
  if uid is null then raise exception 'Connexion requise.'; end if;
  if p_phase not in ('arrivee', 'fin') then raise exception 'Phase inconnue.'; end if;
  if v_at is null or v_at > now() + interval '1 minute' or v_at < now() - interval '2 hours' then
    return jsonb_build_object('ok', false, 'reason', 'trop_tard',
      'message', 'Scan hors réseau trop ancien (plus de 2 h) : demandez au client un nouveau code.');
  end if;
  v_at := least(v_at, now());
  select id, seller_id, status, arrived_at, completed_at into t from public.transactions where id = p_transaction for update;
  if not found or t.seller_id <> uid then
    raise exception 'Ce code doit être validé depuis le compte du prestataire de cette mission.';
  end if;
  if t.status = 'cancelled' then return jsonb_build_object('ok', false, 'reason', 'annulee', 'message', 'Cette réservation a été annulée.'); end if;
  if p_phase = 'arrivee' and t.arrived_at is not null then return jsonb_build_object('ok', true, 'already', true); end if;
  if p_phase = 'fin' and t.completed_at is not null then return jsonb_build_object('ok', true, 'already', true); end if;
  if p_phase = 'fin' and t.arrived_at is not null and v_at < t.arrived_at then v_at := t.arrived_at; end if;
  w := public._presence_window(p_transaction, p_phase, v_at);
  if not coalesce((w->>'ok')::boolean, false) then return w; end if;

  select * into pr from public.mission_proofs where transaction_id = p_transaction and phase = p_phase for update;
  if not found or pr.used_at is not null then
    return jsonb_build_object('ok', false, 'reason', 'expired', 'message', 'Code déjà utilisé ou inconnu : demandez au client un nouveau code.');
  end if;
  if proof ~ '^[0-9]{6}$' then
    if pr.attempts < 5 and pr.expires_at > v_at and pr.code_hash = public._presence_hash(p_transaction, p_phase, proof) then kind := 'code';
    else return jsonb_build_object('ok', false, 'reason', 'bad_code', 'message', 'Code incorrect ou expiré à l''heure du scan.'); end if;
  elsif (pr.token = proof and pr.expires_at > v_at) or (pr.prev_token is not null and pr.prev_token = proof and pr.prev_expires_at > v_at) then
    kind := 'qr';
  else
    return jsonb_build_object('ok', false, 'reason', 'bad_token', 'message', 'QR invalide ou expiré à l''heure du scan.');
  end if;

  res := public._presence_apply(p_transaction, p_phase, kind, v_at, null, null, uid, false);
  if coalesce((res->>'ok')::boolean, false) and not coalesce((res->>'already')::boolean, false) then
    insert into public.messages (transaction_id, sender_id, kind, body) values (p_transaction, uid, 'system',
      format('%s faite sans réseau à %s — reçue par PING à %s. Si ce n''est pas exact, signalez-le depuis ce chat.',
        case when p_phase = 'arrivee' then 'Arrivée' else 'Fin' end,
        to_char(v_at at time zone 'Europe/Paris', 'HH24:MI'), to_char(now() at time zone 'Europe/Paris', 'HH24:MI')));
  end if;
  return res;
end $$;
revoke all on function public.validate_presence_offline(uuid, text, text, timestamptz) from public, anon;
grant execute on function public.validate_presence_offline(uuid, text, text, timestamptz) to authenticated;

-- 081 : « Ma commande » (Romain, 14/12/2026). Une réservation peut contenir PLUSIEURS prestations du même
-- prestataire, chacune avec sa quantité (heures, vêtements, m², fenêtres), le minimum fixé par le prestataire et
-- ses frais de déplacement (comptés une fois). Un seul rendez-vous, une seule mission, une seule facture.
-- La durée prévue (planned_minutes) sert au contrôle des doublons du planning (078) et au choix du créneau.
-- Prix toujours recalculés ICI à partir des tarifs du prestataire (règle 3 : prix figé au paramétrage).
-- Ne supprime rien. book_service (une prestation) reste inchangée.

alter table public.services          add column if not exists min_quantity numeric;
alter table public.provider_profiles add column if not exists min_quantity numeric;
-- provider_profiles.travel_fee (euros, migration 001) existe déjà : frais de déplacement, jamais utilisés jusqu'ici.
alter table public.transactions add column if not exists lines jsonb;
alter table public.transactions add column if not exists travel_fee_cents integer;
alter table public.transactions add column if not exists planned_minutes integer;

-- Durée d'une mission pour le planning : la durée prévue si elle est connue (078 l'utilise).
create or replace function public._tx_duration(t public.transactions)
returns interval language sql immutable as $$
  select make_interval(mins => greatest(60, least(720, coalesce(t.planned_minutes, (60 * coalesce(
    t.included_hours,
    case when coalesce(t.hourly_rate_cents, 0) > 0 then t.subtotal_cents::numeric / t.hourly_rate_cents end,
    2))::int))))
$$;

-- Prix d'UNE ligne, mêmes règles que book_service (070). Renvoie le montant, le libellé et la durée.
create or replace function public._order_line(p_provider uuid, p_service uuid, p_mode text, p_hours numeric, p_qty numeric)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare src jsonb; cat text; ptype text; base_c int; hourly_c int; incl numeric; unit_k text; mn numeric;
        has_flat boolean; has_hourly boolean; mode text; sub int; mins int; name text; q numeric;
begin
  if p_service is not null then
    select to_jsonb(s) into src from public.services s where s.id = p_service and s.provider_id = p_provider;
    if src is null then raise exception 'Une prestation de la commande n''existe plus.'; end if;
    if coalesce((src ->> 'hidden')::boolean, false) then raise exception 'Une prestation de la commande n''est plus proposée.'; end if;
  else
    select to_jsonb(pp) into src from public.provider_profiles pp where pp.id = p_provider;
    if src is null then raise exception 'Prestataire introuvable.'; end if;
  end if;
  select coalesce(nullif(src ->> 'trade', ''), pp.trade::text) into cat from public.provider_profiles pp where pp.id = p_provider;
  name := coalesce(nullif(src ->> 'name', ''), cat);
  ptype := coalesce(src ->> 'pricing_type', 'forfait');
  base_c := coalesce((src ->> 'base_price_cents')::int, 0);
  hourly_c := nullif((src ->> 'hourly_rate_cents')::int, 0);
  incl := (src ->> 'included_hours')::numeric;
  unit_k := nullif(src ->> 'price_unit', '');
  mn := nullif((src ->> 'min_quantity')::numeric, 0);
  if ptype = 'devis' then raise exception '« % » n''a pas encore de prix : écrivez au prestataire.', name; end if;

  if unit_k is not null then
    q := coalesce(p_qty, 0);
    if q <= 0 then raise exception 'Indiquez la quantité pour « % ».', name; end if;
    if mn is not null and q < mn then raise exception '« % » : minimum % demandé par le prestataire.', name, mn; end if;
    if unit_k in ('vetement', 'fenetre') and q <> trunc(q) then raise exception '« % » : indiquez un nombre entier.', name; end if;
    if q > 2000 then raise exception '« % » : quantité trop grande.', name; end if;
    sub := round(base_c * q)::int; mins := 0;
    return jsonb_build_object('service', p_service, 'name', name, 'unit', unit_k, 'quantity', q, 'unit_price_cents', base_c,
      'subtotal_cents', sub, 'minutes', mins, 'hourly_rate_cents', null);
  end if;

  has_flat := base_c > 0; has_hourly := hourly_c is not null and hourly_c > 0;
  mode := case when has_flat and has_hourly and incl is not null then 'forfait_plus'
               when p_mode = 'horaire' and has_hourly then 'horaire'
               when p_mode = 'forfait' and has_flat then 'forfait'
               when has_flat then 'forfait' when has_hourly then 'horaire' end;
  if mode is null then raise exception '« % » n''a pas encore de prix.', name; end if;
  if mode = 'horaire' then
    q := coalesce(p_hours, 0);
    if q <= 0 or q > 12 then raise exception '« % » : indiquez un nombre d''heures (entre 0,5 et 12).', name; end if;
    if mn is not null and q < mn then raise exception '« % » : minimum % h demandé par le prestataire.', name, mn; end if;
    sub := round(hourly_c * q)::int; mins := round(q * 60)::int;
    return jsonb_build_object('service', p_service, 'name', name, 'unit', 'heure', 'quantity', q, 'unit_price_cents', hourly_c,
      'subtotal_cents', sub, 'minutes', mins, 'hourly_rate_cents', hourly_c);
  end if;
  -- Forfait + heures en plus : la durée prévue peut dépasser les heures incluses (planning) ; le prix reste le forfait,
  -- le temps en plus est réglé selon la durée réelle.
  sub := base_c; mins := round(greatest(coalesce(incl, 2), case when mode = 'forfait_plus' then coalesce(p_hours, 0) else 0 end) * 60)::int;
  return jsonb_build_object('service', p_service, 'name', name, 'unit', 'forfait', 'quantity', 1, 'unit_price_cents', base_c,
    'subtotal_cents', sub, 'minutes', mins, 'included_hours', incl,
    'hourly_rate_cents', case when mode = 'forfait_plus' then hourly_c end);
end $$;

-- Commande : p_lines = [{"service": uuid|null, "mode": "horaire"|"forfait"|null, "hours": n|null, "quantity": n|null}, …]
create or replace function public.book_order(
  p_provider uuid, p_lines jsonb, p_address text, p_address_status text default 'profil',
  p_scheduled_at timestamptz default null, p_description text default null,
  p_lat double precision default null, p_lng double precision default null, p_payment_pref text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); l jsonb; ln jsonb; out_lines jsonb := '[]'::jsonb; sub int := 0; mins int := 0;
        travel int := 0; cat text; bfee int; sfee int; brate numeric; srate numeric; req_id uuid; tx_id uuid; v_deadline timestamptz;
        hourly_lines int := 0; h_rate int; h_hours numeric; label text;
begin
  if uid is null then raise exception 'Connectez-vous pour réserver.'; end if;
  if p_provider is null or p_provider = uid then raise exception 'Vous ne pouvez pas réserver vos propres services.'; end if;
  if p_address is null or char_length(trim(p_address)) < 5 then raise exception 'Indiquez l''adresse de l''intervention.'; end if;
  if char_length(p_address) > 300 then raise exception 'Adresse trop longue.'; end if;
  if coalesce(p_address_status, 'profil') not in ('profil', 'a_valider') then raise exception 'Adresse : statut inconnu.'; end if;
  if p_scheduled_at is not null and p_scheduled_at < now() - interval '5 minutes' then raise exception 'Choisissez une date à venir.'; end if;
  if p_payment_pref is not null and p_payment_pref not in ('cesu', 'direct', 'indifferent') then raise exception 'Mode de paiement inconnu.'; end if;
  if p_description is not null and char_length(p_description) > 2000 then raise exception 'Message trop long.'; end if;
  if jsonb_typeof(p_lines) <> 'array' or jsonb_array_length(p_lines) = 0 then raise exception 'Choisissez au moins une prestation.'; end if;
  if jsonb_array_length(p_lines) > 10 then raise exception 'Dix prestations au plus par commande.'; end if;

  for l in select * from jsonb_array_elements(p_lines) loop
    ln := public._order_line(p_provider, nullif(l ->> 'service', '')::uuid, l ->> 'mode', (l ->> 'hours')::numeric, (l ->> 'quantity')::numeric);
    out_lines := out_lines || jsonb_build_array(ln);
    sub := sub + (ln ->> 'subtotal_cents')::int;
    mins := mins + (ln ->> 'minutes')::int;
    if ln ->> 'hourly_rate_cents' is not null and ln ->> 'unit' = 'heure' then
      hourly_lines := hourly_lines + 1; h_rate := (ln ->> 'hourly_rate_cents')::int; h_hours := (ln ->> 'quantity')::numeric;
    end if;
  end loop;
  select pp.trade::text, round(coalesce(pp.travel_fee, 0) * 100)::int into cat, travel from public.provider_profiles pp where pp.id = p_provider;
  if not found then raise exception 'Prestataire introuvable.'; end if;
  if travel > 0 then
    out_lines := out_lines || jsonb_build_array(jsonb_build_object('name', 'Déplacement', 'unit', 'forfait', 'quantity', 1, 'unit_price_cents', travel, 'subtotal_cents', travel, 'minutes', 0));
    sub := sub + travel;
  end if;
  if sub <= 0 then raise exception 'Montant de la commande invalide.'; end if;
  mins := greatest(60, mins);

  brate := public._setting_rate('commission_buyer_rate', 0.08);
  srate := public._setting_rate('commission_seller_rate', 0.17);
  bfee := round(sub * brate)::int; sfee := round(sub * srate)::int;
  select string_agg((x ->> 'name'), ' + ') into label from jsonb_array_elements(out_lines) x where x ->> 'name' <> 'Déplacement';

  insert into public.requests (requester_id, category, description, address, budget_cents, status, payment_pref, lat, lng)
  -- La demande porte la liste des prestations (reprise sur la facture) ; le message du client part dans le chat.
  values (uid, cat, label, trim(p_address), sub + bfee, 'matched', p_payment_pref, p_lat, p_lng)
  returning id into req_id;

  -- Une seule ligne à l'heure : les heures commandées sont « incluses », le temps en plus suit le même tarif
  -- (empreinte bancaire, règle 10). Plusieurs lignes à l'heure : prix fixe, sans heures en plus automatiques.
  insert into public.transactions (
    kind, buyer_id, seller_id, request_id,
    subtotal_cents, buyer_fee_cents, seller_fee_cents, total_charged_cents, payout_cents,
    hourly_rate_cents, included_hours, base_forfait_cents,
    status, price_confirmed, address_status, scheduled_at, booking_status,
    lines, travel_fee_cents, planned_minutes)
  values (
    'service', uid, p_provider, req_id,
    sub, bfee, sfee, sub + bfee, sub - sfee,
    case when hourly_lines = 1 then h_rate end, case when hourly_lines = 1 then h_hours end, case when hourly_lines = 1 then sub end,
    'pending', true, coalesce(p_address_status, 'profil'), p_scheduled_at, 'en_attente',
    out_lines, nullif(travel, 0), mins)
  returning id, accept_deadline into tx_id, v_deadline;

  return jsonb_build_object('transaction_id', tx_id, 'request_id', req_id, 'lines', out_lines,
    'subtotal_cents', sub, 'buyer_fee_cents', bfee, 'total_charged_cents', sub + bfee, 'planned_minutes', mins,
    'booking_status', 'en_attente', 'accept_deadline', v_deadline);
end $$;
revoke all on function public.book_order(uuid, jsonb, text, text, timestamptz, text, double precision, double precision, text) from public, anon;
grant execute on function public.book_order(uuid, jsonb, text, text, timestamptz, text, double precision, double precision, text) to authenticated;

-- Le minimum s'applique aussi à une réservation d'une seule prestation (book_service) : contrôle à l'enregistrement.
create or replace function public._check_min_quantity()
returns trigger language plpgsql security definer set search_path = public as $$
declare mn numeric;
begin
  if new.lines is not null then return new; end if; -- commande : déjà contrôlée par _order_line
  if new.quantity is not null then
    select s.min_quantity into mn from public.services s join public.requests r on r.id = new.request_id
      where s.provider_id = new.seller_id and s.price_unit = new.price_unit and s.base_price_cents = new.unit_price_cents
      order by s.min_quantity desc nulls last limit 1;
    if mn is not null and new.quantity < mn then raise exception 'Minimum % demandé par le prestataire pour cette prestation.', mn; end if;
  end if;
  return new;
end $$;
drop trigger if exists trg_check_min_quantity on public.transactions;
create trigger trg_check_min_quantity before insert on public.transactions
  for each row execute function public._check_min_quantity();
