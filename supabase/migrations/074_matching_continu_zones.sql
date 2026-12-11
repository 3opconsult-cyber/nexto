-- 074 — PING Matching en continu (Romain, 11/12/2026). APPLIQUÉE par Claude (connecteur Supabase).
-- 1. Les zones où le client a activé son PING sont gardées (arrondies à ~100 m) pendant `match_point_days`
--    (30 jours par défaut), s'il n'a pas coupé « Garder mes zones ». Il peut les effacer.
-- 2. Le serveur refait le matching autour de ces zones toutes les 15 minutes (pg_cron), app fermée.
-- 3. Chaque fiche garde le lieu de sa rencontre : historique des matchs.
-- Additive. Les zones plus vieilles que la durée de conservation sont effacées par le passage automatique.
alter table public.match_criteria add column if not exists keep_zone boolean not null default true;
alter table public.matches add column if not exists place text;
create table if not exists public.match_points (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references auth.users(id) on delete cascade,
  lat double precision not null, lng double precision not null,
  location geography(Point, 4326) not null,
  place text,
  created_at timestamptz not null default now()
);
create index if not exists match_points_client on public.match_points (client_id, created_at desc);
alter table public.match_points enable row level security;
do $$ begin
  if not exists (select 1 from pg_policies where tablename = 'match_points' and policyname = 'match_points owner') then
    create policy "match_points owner" on public.match_points for select to authenticated using (client_id = auth.uid());
  end if;
  if not exists (select 1 from pg_policies where tablename = 'match_points' and policyname = 'match_points owner delete') then
    create policy "match_points owner delete" on public.match_points for delete to authenticated using (client_id = auth.uid());
  end if;
end $$;
grant select, delete on public.match_points to authenticated;
insert into public.app_settings (key, value) values ('match_point_days', '30'::jsonb) on conflict (key) do nothing;

-- Cœur du matching, pour un client et un point. Interne (appelé par ping_match_here et par le passage automatique).
create or replace function public._match_fill(p_client uuid, p_lat double precision, p_lng double precision, p_place text)
returns integer language plpgsql security definer set search_path = public, extensions as $$
declare c public.match_criteria; libres integer; n integer := 0;
begin
  select * into c from public.match_criteria where client_id = p_client and active;
  if not found then return 0; end if;
  select 3 - count(*) into libres from public.matches where client_id = p_client and status = 'voir';
  if libres <= 0 then return 0; end if;
  with cand as (
    select pp.id
    from public.provider_profiles pp
    where pp.is_active and pp.id <> p_client and pp.location is not null
      and ST_DWithin(pp.location, ST_SetSRID(ST_MakePoint(p_lng, p_lat), 4326)::geography, c.radius_m)
      and (cardinality(c.trades) = 0 or pp.trade::text = any (c.trades)
           or exists (select 1 from public.services s where s.provider_id = pp.id and s.trade::text = any (c.trades) and not coalesce(s.hidden, false)))
      and (c.max_price_cents is null
           or coalesce(nullif(pp.hourly_rate_cents, 0), nullif(pp.base_price_cents, 0)) <= c.max_price_cents)
      and not exists (select 1 from public.matches m where m.client_id = p_client and m.provider_id = pp.id
                        and (m.status in ('voir', 'garde') or (m.status = 'passe' and coalesce(m.hidden_until, now()) > now())))
    order by ST_Distance(pp.location, ST_SetSRID(ST_MakePoint(p_lng, p_lat), 4326)::geography)
    limit libres),
  ins as (
    insert into public.matches (client_id, provider_id, status, place)
    select p_client, id, 'voir', nullif(trim(p_place), '') from cand
    on conflict (client_id, provider_id) do update
      set status = 'voir', hidden_until = null, updated_at = now(), place = coalesce(excluded.place, public.matches.place)
    returning 1)
  select count(*) into n from ins;
  return n;
end $$;
revoke all on function public._match_fill(uuid, double precision, double precision, text) from public, anon, authenticated;

-- PING du client, app ouverte : garde la zone (si accepté) puis fait le matching à cet endroit.
create or replace function public.ping_match_here(p_lat double precision, p_lng double precision, p_place text default null)
returns integer language plpgsql security definer set search_path = public, extensions as $$
declare uid uuid := auth.uid(); keep boolean; la double precision; lo double precision;
begin
  if uid is null or p_lat is null or p_lng is null then return 0; end if;
  select keep_zone into keep from public.match_criteria where client_id = uid and active;
  if not found then return 0; end if;
  if keep then
    la := round(p_lat::numeric, 3); lo := round(p_lng::numeric, 3);
    if not exists (select 1 from public.match_points mp where mp.client_id = uid and mp.created_at > now() - interval '24 hours'
                     and ST_DWithin(mp.location, ST_SetSRID(ST_MakePoint(lo, la), 4326)::geography, 300)) then
      insert into public.match_points (client_id, lat, lng, location, place)
      values (uid, la, lo, ST_SetSRID(ST_MakePoint(lo, la), 4326)::geography, nullif(left(trim(coalesce(p_place, '')), 80), ''));
    end if;
  end if;
  return public._match_fill(uid, p_lat, p_lng, p_place);
end $$;
create or replace function public.ping_match(p_lat double precision, p_lng double precision)
returns integer language sql security definer set search_path = public as $$
  select public.ping_match_here(p_lat, p_lng, null);
$$;

-- Passage automatique (pg_cron, toutes les 15 min) : matching autour des zones gardées ; zones trop vieilles effacées.
create or replace function public.match_sweep()
returns integer language plpgsql security definer set search_path = public, extensions as $$
declare d numeric; c record; pt record; total integer := 0;
begin
  select coalesce((select (value #>> '{}')::numeric from public.app_settings where key = 'match_point_days'), 30) into d;
  delete from public.match_points where created_at < now() - make_interval(days => d::int);
  for c in select mc.client_id from public.match_criteria mc where mc.active and mc.keep_zone loop
    for pt in select lat, lng, place from public.match_points where client_id = c.client_id order by created_at desc limit 30 loop
      exit when (select count(*) from public.matches where client_id = c.client_id and status = 'voir') >= 3;
      total := total + public._match_fill(c.client_id, pt.lat, pt.lng, pt.place);
    end loop;
  end loop;
  return total;
end $$;
revoke all on function public.match_sweep() from public, anon, authenticated;

-- Historique : toutes les fiches du client (à voir, gardées, passées) avec le lieu et la date, sans position.
create or replace function public.my_match_history()
returns table(match_id uuid, status text, provider_id uuid, full_name text, avatar_hue integer, trade text,
  place text, created_at timestamptz, updated_at timestamptz)
language sql stable security definer set search_path = public as $$
  select m.id, m.status, pp.id, pr.full_name, pr.avatar_hue, pp.trade::text, m.place, m.created_at, m.updated_at
  from public.matches m
  join public.provider_profiles pp on pp.id = m.provider_id
  join public.profiles pr on pr.id = pp.id
  where m.client_id = auth.uid()
  order by m.updated_at desc limit 100;
$$;
revoke all on function public.ping_match_here(double precision, double precision, text) from public, anon;
revoke all on function public.my_match_history() from public, anon;
grant execute on function public.ping_match_here(double precision, double precision, text) to authenticated;
grant execute on function public.my_match_history() to authenticated;
