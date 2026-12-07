-- 069 : « Où on me voit » (visibilité réglée par le prestataire), 07/12/2026.
-- À coller par Romain dans l'éditeur SQL : https://supabase.com/dashboard/project/wmiawwaxwlvascyflpba/sql/new
-- Copie identique dans supabase/a_coller/069_visibilite_prestataire.sql. Numéro : un autre fichier
-- 069_cloture_note_photos_geste.sql existe (appliqué le 30/11 sous un autre nom) ; les deux sont indépendants.
--
-- But : le prestataire choisit un rayon (crans de l'application : 5, 50, 100, 250, 500, 1000, 2000, 5000, 10000 m) ;
-- un client qui cherche depuis un point plus loin que ce rayon ne voit pas ce prestataire.
--   * provider_profiles.visible_radius_m : null = pas de limite propre (comportement d'avant), sinon 5 à 10000 m.
--   * set_my_visible_radius(p_m) : le prestataire connecté règle SON rayon (null = retirer la limite).
--   * providers_hidden_at(p_lat, p_lng, p_ids) : parmi les identifiants affichés par la carte (500 au plus), ceux
--     qu'il faut cacher depuis ce point. La carte est publique : anon et authenticated.
--
-- Sécurité (position) : la distance est calculée depuis la position FLOUTÉE déjà publiée par la carte
-- (public._blur_point de 064, même sel, même réglage map_blur_m), JAMAIS depuis la position exacte : sinon des
-- sondages « caché / pas caché » autour du prestataire redonneraient son adresse. Tolérance : on ne cache que si la
-- distance au point flouté dépasse rayon + flou + 10 m ; le point exact étant à moins de « flou » du point flouté,
-- un client réellement dans le rayon n'est jamais caché à tort. Seule information nouvelle donnée par la réponse :
-- le rayon choisi (réglage public par nature, il décide de l'affichage).
-- Position d'intervention (058) : si le prestataire a activé « Je suis en intervention ici », il n'est pas caché
-- quand le client est dans le rayon autour de ce secteur (déjà arrondi à une grille d'environ 2 km et déjà publié
-- par providers_live_zones) ; tolérance = demi-diagonale d'une case, 1 420 m.
--
-- Uniquement des ajouts : ni providers_nearby ni providers_nearby_public ne sont modifiées (la version en production
-- peut différer du dépôt). Sans cette migration, l'application marche comme avant (fonctions absentes = rien caché).
-- Rejouable, sans DROP ni DELETE. Prérequis : 064 (_blur_point, présente en production le 07/12/2026) ; 058 facultative.

-- 1. Colonne et borne -------------------------------------------------------------------------------------------
alter table public.provider_profiles add column if not exists visible_radius_m integer;
do $$ begin
  alter table public.provider_profiles add constraint provider_profiles_visible_radius_m_check
    check (visible_radius_m is null or visible_radius_m between 5 and 10000);
exception when duplicate_object then null; end $$;
comment on column public.provider_profiles.visible_radius_m is
  'Rayon « Où on me voit » choisi par le prestataire, en mètres (5 à 10000). Null = pas de limite propre. Appliqué par providers_hidden_at (069), depuis la position floutée.';

-- 2. Réglage par le prestataire connecté ------------------------------------------------------------------------
create or replace function public.set_my_visible_radius(p_m integer) returns void
language plpgsql security definer set search_path = public as $$
declare v_uid uuid := auth.uid();
begin
  if v_uid is null then raise exception 'Connexion requise.' using errcode = '28000'; end if;
  if p_m is not null and (p_m < 5 or p_m > 10000) then
    raise exception 'Rayon hors bornes : de 5 m à 10 km.' using errcode = '22023';
  end if;
  update public.provider_profiles set visible_radius_m = p_m where id = v_uid;
  if not found then raise exception 'Réservé aux prestataires.' using errcode = '42501'; end if;
end $$;
revoke all on function public.set_my_visible_radius(integer) from public, anon;
grant execute on function public.set_my_visible_radius(integer) to authenticated;

-- 3. Qui cacher depuis ce point (lecture publique, sans position exacte) -----------------------------------------
create or replace function public.providers_hidden_at(p_lat double precision, p_lng double precision, p_ids uuid[])
returns setof uuid
language plpgsql stable security definer set search_path = public as $$
declare
  v_blur double precision;
  v_zone_margin constant double precision := 1420;   -- demi-diagonale d'une case de 058 (0,018° soit ~2 km)
  v_pt geography;
begin
  if p_lat is null or p_lng is null or p_ids is null or cardinality(p_ids) = 0
     or p_lat < -90 or p_lat > 90 or p_lng < -180 or p_lng > 180 then
    return;
  end if;
  if cardinality(p_ids) > 500 then
    raise exception 'Trop d''identifiants : 500 au plus.' using errcode = '22023';
  end if;
  -- Même rayon de flou que _blur_point (064) : décalage de flou/2 à flou, plancher 10 m.
  select (value #>> '{}')::double precision into v_blur from public.app_settings where key = 'map_blur_m';
  v_blur := greatest(coalesce(v_blur, 50), 10);
  v_pt := ST_SetSRID(ST_MakePoint(p_lng, p_lat), 4326)::geography;

  if to_regclass('public.provider_live_zone') is null then
    return query
    select p.id
    from public.provider_profiles p
    cross join lateral public._blur_point(p.id, ST_Y(p.location::geometry), ST_X(p.location::geometry)) b
    where p.id = any(p_ids) and p.visible_radius_m is not null and p.location is not null
      and ST_Distance(ST_SetSRID(ST_MakePoint(b.lng, b.lat), 4326)::geography, v_pt) > p.visible_radius_m + v_blur + 10;
  else
    return query
    select p.id
    from public.provider_profiles p
    cross join lateral public._blur_point(p.id, ST_Y(p.location::geometry), ST_X(p.location::geometry)) b
    where p.id = any(p_ids) and p.visible_radius_m is not null and p.location is not null
      and ST_Distance(ST_SetSRID(ST_MakePoint(b.lng, b.lat), 4326)::geography, v_pt) > p.visible_radius_m + v_blur + 10
      and not exists (
        select 1 from public.provider_live_zone z
        where z.provider_id = p.id and z.ended_at is null and z.expires_at > now()
          and ST_Distance(ST_SetSRID(ST_MakePoint(z.lng, z.lat), 4326)::geography, v_pt) <= p.visible_radius_m + v_zone_margin);
  end if;
end $$;
revoke all on function public.providers_hidden_at(double precision, double precision, uuid[]) from public;
grant execute on function public.providers_hidden_at(double precision, double precision, uuid[]) to anon, authenticated;

-- Vérification après collage (4 lignes attendues : colonne, contrainte, 2 fonctions ; puis un appel qui répond) :
--   select column_name, data_type from information_schema.columns
--    where table_schema = 'public' and table_name = 'provider_profiles' and column_name = 'visible_radius_m';
--   select conname from pg_constraint where conname = 'provider_profiles_visible_radius_m_check';
--   select p.proname, p.prosecdef, array_to_string(p.proacl, ' ') as droits from pg_proc p
--    where p.pronamespace = 'public'::regnamespace and p.proname in ('set_my_visible_radius', 'providers_hidden_at');
--   select * from public.providers_hidden_at(43.7223, 7.1118, array(select id from public.provider_profiles where visible_radius_m is not null limit 500));
--   -- droits attendus : set_my_visible_radius exécutable par authenticated seulement ; providers_hidden_at par anon et authenticated.
