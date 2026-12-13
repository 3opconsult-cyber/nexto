-- 076 — Parrainage et suivi des comptes (Romain, 13/12/2026).
-- 1. Chaque compte a un code de parrainage dès l'inscription (avant : créé seulement à la 1re visite de la page ;
--    48 comptes sur 51 n'en avaient pas le 13/12).
-- 2. admin_users_activity() : e-mail, date et heure d'inscription, dernière connexion, nombre de connexions,
--    code de parrainage, parrain, filleuls. Réservé aux admins (is_admin()).
-- Ne supprime aucune donnée ; remplit seulement les codes vides.
-- Appliquée le 13/12/2026 : 51 comptes sur 51 ont un code, tous différents.
create or replace function public._make_referral_code(p_first text)
returns text language plpgsql volatile set search_path = public as $$
declare base text; c text; i int := 0;
begin
  base := left(regexp_replace(upper(translate(coalesce(p_first, ''), 'àâäéèêëîïôöùûüçÀÂÄÉÈÊËÎÏÔÖÙÛÜÇ', 'aaaeeeeiioouuucAAAEEEEIIOOUUUC')), '[^A-Z]', '', 'g'), 6);
  if base = '' then base := 'PING'; end if;
  loop
    c := base || upper(substr(md5(random()::text || clock_timestamp()::text), 1, 4));
    exit when not exists (select 1 from public.profiles where upper(referral_code) = c) or i > 20;
    i := i + 1;
  end loop;
  return c;
end $$;

create or replace function public._profile_referral_code()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.referral_code is null or btrim(new.referral_code) = '' then
    new.referral_code := public._make_referral_code(coalesce(new.first_name, split_part(coalesce(new.full_name, ''), ' ', 1)));
  end if;
  return new;
end $$;
create or replace trigger trg_profile_referral_code before insert or update on public.profiles
  for each row when (new.referral_code is null or btrim(new.referral_code) = '')
  execute function public._profile_referral_code();

update public.profiles set referral_code = public._make_referral_code(coalesce(first_name, split_part(coalesce(full_name, ''), ' ', 1)))
 where referral_code is null or btrim(referral_code) = '';

create or replace function public.admin_users_activity()
returns table(user_id uuid, email text, signed_up_at timestamptz, last_login_at timestamptz, login_count integer,
  referral_code text, referrer_id uuid, referrer_name text, referred_at timestamptz, referred_count integer)
language sql stable security definer set search_path = public as $$
  select u.id, u.email::text, u.created_at,
    (select max(l.at) from public.login_log l where l.user_id = u.id),
    (select count(*)::int from public.login_log l where l.user_id = u.id),
    p.referral_code,
    r.referrer_id, rp.full_name, r.created_at,
    (select count(*)::int from public.referrals r2 where r2.referrer_id = u.id)
  from auth.users u
  join public.profiles p on p.id = u.id
  left join public.referrals r on r.referred_id = u.id
  left join public.profiles rp on rp.id = r.referrer_id
  where public.is_admin()
  order by u.created_at desc;
$$;
revoke all on function public.admin_users_activity() from public, anon;
grant execute on function public.admin_users_activity() to authenticated;
