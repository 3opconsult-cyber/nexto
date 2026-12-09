-- À coller en une fois dans Supabase > SQL Editor (projet wmiawwaxwlvascyflpba), puis Run. Copie exacte de 071 puis 072 (9/12/2026).
-- 071 — Note et nombre de missions du client, montrés au prestataire sur une demande ouverte (Romain, 9/12).
-- NON APPLIQUÉE par Claude (accès SQL refusé) : à appliquer par la session Données SQL.
-- Aucune identité renvoyée : seulement la moyenne des avis laissés par les prestataires, leur nombre, et le
-- nombre de missions terminées du client. Demande ouverte seulement. Lecture seule, sans DROP ni DELETE.
-- Vérification : select * from public.request_client_stats('<id d''une demande ouverte>');
create or replace function public.request_client_stats(p_request uuid)
returns table(rating numeric, reviews integer, done integer)
language sql stable security definer set search_path = public as $$
  select
    (select round(avg(cr.stars)::numeric, 1) from public.client_reviews cr where cr.client_id = r.requester_id),
    (select count(*)::int from public.client_reviews cr where cr.client_id = r.requester_id),
    (select count(*)::int from public.transactions t where t.buyer_id = r.requester_id and t.status in ('completed', 'released'))
  from public.requests r
  where r.id = p_request and r.status = 'open';
$$;
revoke all on function public.request_client_stats(uuid) from public, anon;
grant execute on function public.request_client_stats(uuid) to authenticated;

-- 072 — Nombre de prestataires en contact sur une annonce, choisi par le client (Romain, 9/12).
-- NON APPLIQUÉE par Claude (accès SQL refusé) : à appliquer par la session Données SQL, APRÈS 071.
-- 1. requests.max_contacts (1 à 10, 3 par défaut) : le client choisit combien de prestataires peuvent le contacter.
-- 2. requests_nearby : l'annonce n'apparaît plus quand ce nombre est atteint (même signature : pas de DROP).
--    Elle revient dès qu'une discussion est annulée (transaction « cancelled »).
-- 3. Garde à l'écriture : un contact de plus est refusé (« request_full »), même si deux prestataires appuient ensemble.
-- 4. request_client_stats renvoie aussi le nombre de contacts en cours et le maximum.
-- Sans DROP de table ni DELETE. Vérification :
--   select column_name from information_schema.columns where table_name = 'requests' and column_name = 'max_contacts';

alter table public.requests add column if not exists max_contacts integer not null default 3
  check (max_contacts between 1 and 10);

create or replace function public.requests_nearby(p_lat double precision, p_lng double precision, radius_m integer default 15000)
returns table(id uuid, category text, title text, description text, budget_cents integer, budget_min_cents integer,
  budget_max_cents integer, desired_date date, desired_slot text, frequency text, urgent boolean,
  hours_wanted numeric, linen_kg numeric, linen_types text[], household_size text, surface_m2 integer, payment_pref text,
  lat double precision, lng double precision, distance_m double precision, created_at timestamptz)
language sql stable security definer set search_path = public, extensions as $$
  select r.id, r.category, r.title, r.description, r.budget_cents, r.budget_min_cents, r.budget_max_cents,
    r.desired_date, r.desired_slot, r.frequency, coalesce(r.urgent, false),
    r.hours_wanted, r.linen_kg, r.linen_types, r.household_size, r.surface_m2, r.payment_pref,
    round(r.lat::numeric / 0.005) * 0.005 + ((('x' || substr(md5(r.id::text), 1, 4))::bit(16)::int % 100) - 50) * 0.00003,
    round(r.lng::numeric / 0.005) * 0.005 + ((('x' || substr(md5(r.id::text), 5, 4))::bit(16)::int % 100) - 50) * 0.00003,
    ST_Distance(ST_SetSRID(ST_MakePoint(r.lng, r.lat), 4326)::geography,
                ST_SetSRID(ST_MakePoint(p_lng, p_lat), 4326)::geography) as distance_m,
    r.created_at
  from public.requests r
  where r.status = 'open'
    and r.lat is not null and r.lng is not null
    and r.requester_id is distinct from auth.uid()
    -- 9/12 : l'annonce se cache quand le nombre de prestataires en contact atteint le choix du client.
    and (select count(*) from public.transactions t where t.request_id = r.id and t.status <> 'cancelled') < coalesce(r.max_contacts, 3)
    and ST_DWithin(ST_SetSRID(ST_MakePoint(r.lng, r.lat), 4326)::geography,
                   ST_SetSRID(ST_MakePoint(p_lng, p_lat), 4326)::geography, radius_m)
  order by coalesce(r.urgent, false) desc, distance_m;
$$;
revoke all on function public.requests_nearby(double precision, double precision, integer) from public, anon;
grant execute on function public.requests_nearby(double precision, double precision, integer) to authenticated;

create or replace function public._request_contacts_guard()
returns trigger language plpgsql security definer set search_path = public as $$
declare n integer; m integer;
begin
  if new.request_id is null then return new; end if;
  select coalesce(max_contacts, 3) into m from public.requests where id = new.request_id for update;
  select count(*) into n from public.transactions where request_id = new.request_id and status <> 'cancelled';
  if n >= coalesce(m, 3) then raise exception 'request_full'; end if;
  return new;
end;
$$;
create or replace trigger trg_request_contacts_guard
  before insert on public.transactions
  for each row execute function public._request_contacts_guard();

drop function if exists public.request_client_stats(uuid);
create function public.request_client_stats(p_request uuid)
returns table(rating numeric, reviews integer, done integer, contacts integer, max_contacts integer)
language sql stable security definer set search_path = public as $$
  select
    (select round(avg(cr.stars)::numeric, 1) from public.client_reviews cr where cr.client_id = r.requester_id),
    (select count(*)::int from public.client_reviews cr where cr.client_id = r.requester_id),
    (select count(*)::int from public.transactions t where t.buyer_id = r.requester_id and t.status in ('completed', 'released')),
    (select count(*)::int from public.transactions t where t.request_id = r.id and t.status <> 'cancelled'),
    coalesce(r.max_contacts, 3)
  from public.requests r
  where r.id = p_request and r.status = 'open';
$$;
revoke all on function public.request_client_stats(uuid) from public, anon;
grant execute on function public.request_client_stats(uuid) to authenticated;
