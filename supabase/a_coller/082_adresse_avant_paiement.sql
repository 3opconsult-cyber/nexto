-- 082 : adresse exacte du client JAMAIS lisible du prestataire avant « mission acceptée ET payée »
-- (règle 4, décision de Romain 14/12 ; audit sécurité 15/12/2026).
-- Cette migration est ADDITIVE : elle ne change encore rien à ce que voit l'application.
--   1. table `request_private` : l'adresse et les coordonnées EXACTES (client et admin seulement) ;
--   2. trigger sur `requests` : recopie l'exact dans `request_private` ; quand le réglage
--      `mask_request_address` vaut true (migration 083), `requests.address/lat/lng` ne gardent que la
--      commune et une position floutée ;
--   3. `request_location_released(tx)` et `get_request_location(tx)` : l'exact n'est rendu au prestataire
--      que si la réservation est acceptée, l'adresse acceptée, le prix validé ET (payée, ou paiement en
--      ligne éteint). Réglage `payments_online_on` (app_settings, faux par défaut) : à passer à true le
--      jour où le paiement en ligne est allumé.
-- Prérequis : 064 (`_blur_point`). Rejouable, sans DROP ni DELETE. Retour arrière : 083_retour_arriere_verrou_adresse.sql
-- puis 082_retour_arriere_adresse.sql.
do $$ begin
  if to_regprocedure('public._blur_point(uuid,double precision,double precision)') is null then
    raise exception '082 : coller 064_position_floutee.sql d''abord (fonction _blur_point absente).';
  end if;
end $$;

insert into public.app_settings(key, value) values ('mask_request_address', 'false'::jsonb) on conflict (key) do nothing;
insert into public.app_settings(key, value) values ('payments_online_on', 'false'::jsonb) on conflict (key) do nothing;

create table if not exists public.request_private (
  request_id uuid primary key references public.requests(id) on delete cascade deferrable initially deferred,
  address text, lat double precision, lng double precision,
  updated_at timestamptz not null default now()
);
alter table public.request_private enable row level security;
revoke all on public.request_private from public, anon;
grant select on public.request_private to authenticated;
drop policy if exists "request_private client lit" on public.request_private;
create policy "request_private client lit" on public.request_private for select to authenticated
  using (exists (select 1 from public.requests r where r.id = request_id and r.requester_id = auth.uid()));
drop policy if exists "request_private admin lit" on public.request_private;
create policy "request_private admin lit" on public.request_private for select to authenticated
  using (public.is_admin());

-- Rattrapage : l'exact actuel est copié (sans rien écraser).
insert into public.request_private(request_id, address, lat, lng)
select id, address, lat, lng from public.requests on conflict (request_id) do nothing;

create or replace function public._setting_true(p_key text) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select value #>> '{}' from public.app_settings where key = p_key), 'false') = 'true'
$$;
revoke all on function public._setting_true(text) from public, anon, authenticated;

-- « 12 bis av. des Poilus, 06140 Vence » -> « 06140 Vence » ; sans code postal : « Adresse masquée ».
create or replace function public._commune_only(p_addr text) returns text
language sql immutable set search_path = public as $$
  select coalesce(
    nullif(btrim(substring(p_addr from '(\d{5}\s+[^,\d][^,]*)\s*$')), ''),
    nullif(btrim(substring(p_addr from '(\d{5}\s+[^,]+)')), ''),
    case when p_addr is null or btrim(p_addr) = '' then null else 'Adresse masquée' end)
$$;
revoke all on function public._commune_only(text) from public, anon, authenticated;

create or replace function public._requests_keep_exact() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_old public.request_private%rowtype;
  v_addr text; v_lat double precision; v_lng double precision;
  v_b record;
begin
  if TG_OP = 'UPDATE' then
    select * into v_old from public.request_private where request_id = NEW.id;
    v_addr := case when NEW.address is distinct from OLD.address or not found then NEW.address else v_old.address end;
    v_lat  := case when NEW.lat is distinct from OLD.lat or not found then NEW.lat else v_old.lat end;
    v_lng  := case when NEW.lng is distinct from OLD.lng or not found then NEW.lng else v_old.lng end;
  else
    v_addr := NEW.address; v_lat := NEW.lat; v_lng := NEW.lng;
  end if;

  -- clé étrangère différée : la copie exacte peut être écrite avant que la ligne de `requests` existe (insertion)
  insert into public.request_private(request_id, address, lat, lng) values (NEW.id, v_addr, v_lat, v_lng)
  on conflict (request_id) do update set address = excluded.address, lat = excluded.lat, lng = excluded.lng, updated_at = now();

  if public._setting_true('mask_request_address') then
    NEW.address := public._commune_only(v_addr);
    if v_lat is not null and v_lng is not null then
      select * into v_b from public._blur_point(NEW.id, v_lat, v_lng);
      NEW.lat := v_b.lat; NEW.lng := v_b.lng;
    end if;
  end if;
  return NEW;
end $$;
revoke all on function public._requests_keep_exact() from public, anon, authenticated;

drop trigger if exists trg_requests_keep_exact on public.requests;
create trigger trg_requests_keep_exact before insert or update on public.requests
  for each row execute function public._requests_keep_exact();

-- Réservation « libérée » : le prestataire a droit à l'adresse exacte.
create or replace function public.request_location_released(p_tx uuid) returns boolean
language plpgsql stable security definer set search_path = public as $$
declare v_t jsonb; v_on boolean := public._setting_true('payments_online_on');
begin
  select to_jsonb(t) into v_t from public.transactions t where t.id = p_tx;
  if v_t is null then return false; end if;
  return coalesce(v_t->>'status', '') <> 'cancelled'
     and coalesce((v_t->>'price_confirmed')::boolean, false)
     and coalesce(v_t->>'booking_status', 'acceptee') = 'acceptee'
     and coalesce(v_t->>'address_status', 'profil') in ('profil', 'acceptee')
     and (coalesce(v_t->>'payment_status', 'none') in ('held', 'released', 'complement_due') or not v_on);
end $$;
revoke all on function public.request_location_released(uuid) from public, anon;
grant execute on function public.request_location_released(uuid) to authenticated;

-- Adresse d'une mission pour son appelant : client et admin = exact ; prestataire = exact seulement si libérée,
-- sinon la commune et une position floutée. Tout autre appelant : aucune ligne.
create or replace function public.get_request_location(p_tx uuid)
returns table(address text, lat double precision, lng double precision, released boolean, exact boolean)
language plpgsql stable security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid(); v_buyer uuid; v_seller uuid; v_req uuid;
  v_addr text; v_lat double precision; v_lng double precision; v_rel boolean; v_b record;
begin
  if v_uid is null then return; end if;
  select t.buyer_id, t.seller_id, t.request_id into v_buyer, v_seller, v_req from public.transactions t where t.id = p_tx;
  if v_req is null then return; end if;
  select coalesce(p.address, r.address), coalesce(p.lat, r.lat), coalesce(p.lng, r.lng)
    into v_addr, v_lat, v_lng
    from public.requests r left join public.request_private p on p.request_id = r.id where r.id = v_req;
  v_rel := public.request_location_released(p_tx);
  if v_uid = v_buyer or public.is_admin() or (v_uid = v_seller and v_rel) then
    return query select v_addr, v_lat, v_lng, v_rel, true; return;
  end if;
  if v_uid = v_seller then
    if v_lat is not null and v_lng is not null then select * into v_b from public._blur_point(v_req, v_lat, v_lng); end if;
    return query select public._commune_only(v_addr), v_b.lat, v_b.lng, false, false;
  end if;
end $$;
revoke all on function public.get_request_location(uuid) from public, anon;
grant execute on function public.get_request_location(uuid) to authenticated;

-- Vérification : select proname from pg_proc where proname in ('get_request_location','request_location_released');
--                select count(*) from public.request_private;   -- égal au nombre de demandes
