-- 085 : sécurité de la base (audit du 15/12/2026). Rejouable, sans DROP ni DELETE de données.
--   1. limite de débit PERSISTANTE (table rate_limits) utilisée par les routes serveur (src/lib/rateLimit.ts) ;
--   2. limites par compte en base : messages (30 par minute), demandes (20 par heure), événements de suivi ;
--   3. filtre du chat REJOUÉ côté base (téléphone, e-mail, 9 chiffres ou plus, site) : le navigateur ne suffit plus ;
--   4. journaux `events` et `login_log` : on n'écrit que sous son propre identifiant (politiques RESTRICTIVE,
--      qui ne peuvent que retirer des droits) et la taille d'un événement est bornée ;
--   5. envoi de fichiers : taille et types contrôlés sur les seaux documents, offer-photos, avatars.
-- Réglages (app_settings, optionnels) : rl_messages_per_min, rl_requests_per_hour, rl_events_per_min.
-- Retour arrière : 085_retour_arriere.sql.

-- 1. Compteur de débit ---------------------------------------------------------------------------------------------
create table if not exists public.rate_limits (
  key text primary key,
  window_start timestamptz not null default now(),
  hits integer not null default 0
);
alter table public.rate_limits enable row level security;
revoke all on public.rate_limits from public, anon, authenticated;

create or replace function public._rl_hit(p_key text, p_max integer, p_window_s integer) returns boolean
language plpgsql security definer set search_path = public as $$
declare v_hits integer;
begin
  insert into public.rate_limits(key, window_start, hits) values (p_key, now(), 1)
  on conflict (key) do update set
    hits = case when public.rate_limits.window_start < now() - make_interval(secs => p_window_s) then 1 else public.rate_limits.hits + 1 end,
    window_start = case when public.rate_limits.window_start < now() - make_interval(secs => p_window_s) then now() else public.rate_limits.window_start end
  returning hits into v_hits;
  return v_hits <= p_max;
end $$;
revoke all on function public._rl_hit(text, integer, integer) from public, anon, authenticated;

-- Appelée par les routes serveur (clé service) seulement : un compte ne peut pas remplir ni bloquer les compteurs des autres.
create or replace function public.rate_limit_hit(p_key text, p_max integer, p_window_s integer) returns boolean
language sql security definer set search_path = public as $$
  select public._rl_hit(left(p_key, 200), greatest(p_max, 1), greatest(p_window_s, 1))
$$;
revoke all on function public.rate_limit_hit(text, integer, integer) from public, anon, authenticated;
grant execute on function public.rate_limit_hit(text, integer, integer) to service_role;

create or replace function public._setting_int(p_key text, p_default integer) returns integer
language sql stable security definer set search_path = public as $$
  select coalesce((select nullif(value #>> '{}', '')::integer from public.app_settings where key = p_key), p_default)
$$;
revoke all on function public._setting_int(text, integer) from public, anon, authenticated;

-- 2. Limites par compte --------------------------------------------------------------------------------------------
create or replace function public._rl_trigger() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_ok boolean := true; v_who text;
begin
  if TG_TABLE_NAME = 'messages' then
    v_who := NEW.sender_id::text;
    if v_who is not null then v_ok := public._rl_hit('msg:' || v_who, public._setting_int('rl_messages_per_min', 30), 60); end if;
  elsif TG_TABLE_NAME = 'requests' then
    v_who := NEW.requester_id::text;
    if v_who is not null then v_ok := public._rl_hit('req:' || v_who, public._setting_int('rl_requests_per_hour', 20), 3600); end if;
  elsif TG_TABLE_NAME = 'events' then
    v_who := coalesce(to_jsonb(NEW)->>'user_id', to_jsonb(NEW)->>'session_id', 'anonyme');
    v_ok := public._rl_hit('ev:' || left(v_who, 80), public._setting_int('rl_events_per_min', 120), 60);
    if length(to_jsonb(NEW)::text) > 12000 then raise exception 'evenement_trop_gros' using errcode = 'P0001'; end if;
  end if;
  if not v_ok then raise exception 'trop_de_requetes' using errcode = 'P0001', hint = 'Réessayez dans un instant.'; end if;
  return NEW;
end $$;
revoke all on function public._rl_trigger() from public, anon, authenticated;

drop trigger if exists trg_rl_messages on public.messages;
create trigger trg_rl_messages before insert on public.messages for each row execute function public._rl_trigger();
drop trigger if exists trg_rl_requests on public.requests;
create trigger trg_rl_requests before insert on public.requests for each row execute function public._rl_trigger();
do $$ begin
  if to_regclass('public.events') is not null then
    execute 'drop trigger if exists trg_rl_events on public.events';
    execute 'create trigger trg_rl_events before insert on public.events for each row execute function public._rl_trigger()';
  end if;
end $$;

-- 3. Filtre du chat côté base ---------------------------------------------------------------------------------------
-- Mêmes motifs durs que src/lib/chatFilter.ts (le navigateur remplace déjà ces textes par « ••• » : un message honnête
-- passe). Mots-clés (« rue », « directement »…) laissés au navigateur : trop de faux positifs côté base.
-- Ne vise que les messages texte (kind absent ou « text ») d'un expéditeur identifié.
create or replace function public._chat_filter_server() returns trigger
language plpgsql set search_path = public as $$
declare b text := coalesce(NEW.body, '');
begin
  if NEW.sender_id is null or coalesce(NEW.kind, 'text') <> 'text' or b = '' then return NEW; end if;
  if b ~* '(?:(?:\+|00)33|0)\s*[1-9](?:[\s.-]*\d{2}){4}'
     or b ~* '[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}'
     or b ~ '(?:\d[\s.-]*){9,}'
     or b ~* '(?:https?://|www\.)\S+'
     or b ~* '(^|[^a-z0-9-])[a-z0-9][a-z0-9-]{1,40}\.(fr|com|net|org|io|eu|biz|info|pro)($|[^a-z0-9])' then
    raise exception 'message_bloque' using errcode = 'P0001', hint = 'Les coordonnées et les liens ne passent pas par la messagerie.';
  end if;
  return NEW;
end $$;
drop trigger if exists trg_chat_filter_server on public.messages;
create trigger trg_chat_filter_server before insert on public.messages for each row execute function public._chat_filter_server();

-- 4. Journaux : sous son propre identifiant seulement ----------------------------------------------------------------
do $$ begin
  if to_regclass('public.events') is not null then
    execute 'drop policy if exists "events insert own id" on public.events';
    execute 'create policy "events insert own id" on public.events as restrictive for insert to authenticated with check (user_id is null or user_id = auth.uid())';
  end if;
  if to_regclass('public.login_log') is not null then
    execute 'drop policy if exists "login_log insert own id" on public.login_log';
    execute 'create policy "login_log insert own id" on public.login_log as restrictive for insert to authenticated with check (user_id = auth.uid())';
  end if;
end $$;

-- 5. Seaux de fichiers : taille et types ------------------------------------------------------------------------------
update storage.buckets set file_size_limit = 10485760,
  allowed_mime_types = array['image/jpeg','image/png','image/webp','image/heic','image/heif','application/pdf']
  where id = 'documents' and (file_size_limit is null or allowed_mime_types is null);
update storage.buckets set file_size_limit = 10485760, allowed_mime_types = array['image/jpeg','image/png','image/webp','image/heic','image/heif']
  where id = 'offer-photos' and (file_size_limit is null or allowed_mime_types is null);
update storage.buckets set file_size_limit = 5242880, allowed_mime_types = array['image/jpeg','image/png','image/webp']
  where id = 'avatars' and (file_size_limit is null or allowed_mime_types is null);

-- Vérification : select tgname from pg_trigger where tgname in ('trg_rl_messages','trg_rl_requests','trg_chat_filter_server');
--                select id, file_size_limit, allowed_mime_types from storage.buckets order by id;
