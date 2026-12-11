-- 073 — PING Matching (Romain, 11/12/2026). APPLIQUÉE par Claude le 11/12 (connecteur Supabase).
-- Le client garde des critères (services, rayon, prix facultatif). Quand son PING est actif, le SERVEUR cherche les
-- prestataires visibles dans sa zone et lui présente leur fiche : 3 fiches « à voir » au plus à la fois.
-- Garder (pour plus tard) ou passer ; une fiche passée ne revient pas avant `match_repass_hours` (24 h par défaut,
-- réglable dans app_settings). Aucune position ni distance n'est renvoyée : ni le client ni le prestataire ne voit
-- où est l'autre. Additive, sans DROP ni DELETE. Retour arrière : drop des 2 tables et des 4 fonctions.
create table if not exists public.match_criteria (
  client_id uuid primary key references auth.users(id) on delete cascade,
  trades text[] not null default '{}',
  radius_m integer not null default 2000 check (radius_m between 5 and 10000),
  max_price_cents integer check (max_price_cents is null or max_price_cents > 0),
  active boolean not null default true,
  updated_at timestamptz not null default now()
);
create table if not exists public.matches (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references auth.users(id) on delete cascade,
  provider_id uuid not null references auth.users(id) on delete cascade,
  status text not null default 'voir' check (status in ('voir', 'garde', 'passe')),
  hidden_until timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (client_id, provider_id)
);
create index if not exists matches_client_status on public.matches (client_id, status);
alter table public.match_criteria enable row level security;
alter table public.matches enable row level security;
do $$ begin
  if not exists (select 1 from pg_policies where tablename = 'match_criteria' and policyname = 'match_criteria owner') then
    create policy "match_criteria owner" on public.match_criteria for all to authenticated
      using (client_id = auth.uid()) with check (client_id = auth.uid());
  end if;
  if not exists (select 1 from pg_policies where tablename = 'matches' and policyname = 'matches owner read') then
    create policy "matches owner read" on public.matches for select to authenticated using (client_id = auth.uid());
  end if;
end $$;
grant select, insert, update on public.match_criteria to authenticated;
grant select on public.matches to authenticated;
insert into public.app_settings (key, value) values ('match_repass_hours', '24'::jsonb) on conflict (key) do nothing;

-- Le matching : appelé par l'app quand le client active son PING. Renvoie le nombre de nouvelles fiches.
create or replace function public.ping_match(p_lat double precision, p_lng double precision)
returns integer language plpgsql security definer set search_path = public, extensions as $$
declare uid uuid := auth.uid(); c public.match_criteria; libres integer; n integer := 0;
begin
  if uid is null or p_lat is null or p_lng is null then return 0; end if;
  select * into c from public.match_criteria where client_id = uid and active;
  if not found then return 0; end if;
  select 3 - count(*) into libres from public.matches where client_id = uid and status = 'voir';
  if libres <= 0 then return 0; end if;
  with cand as (
    select pp.id
    from public.provider_profiles pp
    where pp.is_active and pp.id <> uid and pp.location is not null
      and ST_DWithin(pp.location, ST_SetSRID(ST_MakePoint(p_lng, p_lat), 4326)::geography, c.radius_m)
      and (cardinality(c.trades) = 0 or pp.trade::text = any (c.trades)
           or exists (select 1 from public.services s where s.provider_id = pp.id and s.trade::text = any (c.trades) and not coalesce(s.hidden, false)))
      and (c.max_price_cents is null
           or coalesce(nullif(pp.hourly_rate_cents, 0), nullif(pp.base_price_cents, 0)) <= c.max_price_cents)
      and not exists (select 1 from public.matches m where m.client_id = uid and m.provider_id = pp.id
                        and (m.status in ('voir', 'garde') or (m.status = 'passe' and coalesce(m.hidden_until, now()) > now())))
    order by ST_Distance(pp.location, ST_SetSRID(ST_MakePoint(p_lng, p_lat), 4326)::geography)
    limit libres),
  ins as (
    insert into public.matches (client_id, provider_id, status)
    select uid, id, 'voir' from cand
    on conflict (client_id, provider_id) do update set status = 'voir', hidden_until = null, updated_at = now()
    returning 1)
  select count(*) into n from ins;
  return n;
end $$;

-- Garder, passer, ou remettre à voir une fiche.
create or replace function public.match_set(p_match uuid, p_status text)
returns boolean language plpgsql security definer set search_path = public as $$
declare h numeric;
begin
  if auth.uid() is null or p_status not in ('voir', 'garde', 'passe') then return false; end if;
  select coalesce((select (value #>> '{}')::numeric from public.app_settings where key = 'match_repass_hours'), 24) into h;
  update public.matches set status = p_status, updated_at = now(),
    hidden_until = case when p_status = 'passe' then now() + make_interval(mins => (h * 60)::int) end
  where id = p_match and client_id = auth.uid();
  return found;
end $$;

-- Les fiches du client : ce qu'on montre d'un prestataire sur la carte, SANS position ni distance.
create or replace function public.my_matches()
returns table(match_id uuid, status text, provider_id uuid, full_name text, avatar_hue integer, trade text,
  rating numeric, reviews_count integer, pricing_type text, base_price_cents integer, hourly_rate_cents integer,
  included_hours numeric, price_unit text, done_count integer, created_at timestamptz)
language sql stable security definer set search_path = public as $$
  select m.id, m.status, pp.id, pr.full_name, pr.avatar_hue, pp.trade::text, pp.rating, pp.reviews_count,
    pp.pricing_type::text, pp.base_price_cents, pp.hourly_rate_cents, pp.included_hours, pp.price_unit,
    (select count(*)::int from public.transactions t where t.seller_id = pp.id and t.completed_at is not null and t.status is distinct from 'cancelled'),
    m.created_at
  from public.matches m
  join public.provider_profiles pp on pp.id = m.provider_id and pp.is_active
  join public.profiles pr on pr.id = pp.id
  where m.client_id = auth.uid() and m.status in ('voir', 'garde')
  order by m.status desc, m.created_at desc;
$$;
revoke all on function public.ping_match(double precision, double precision) from public, anon;
revoke all on function public.match_set(uuid, text) from public, anon;
revoke all on function public.my_matches() from public, anon;
grant execute on function public.ping_match(double precision, double precision) to authenticated;
grant execute on function public.match_set(uuid, text) to authenticated;
grant execute on function public.my_matches() to authenticated;
