-- 084 : LECTURE SEULE (rien n'est modifié). À coller dans l'éditeur SQL Supabase, un bloc à la fois, puis renvoyer
-- les résultats à Claude pour compléter docs/claude/AUDIT-SECURITE-2026-12-15.md. Audit sécurité du 15/12/2026.

-- A. RLS activée ? (toute table « false » est ouverte à qui a la clé publique)
select c.relname as table, c.relrowsecurity as rls_active, c.relforcerowsecurity as rls_forcee
from pg_class c join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public' and c.relkind = 'r' order by c.relrowsecurity, c.relname;

-- B. Toutes les politiques des tables sensibles
select tablename, policyname, permissive, roles, cmd, qual, with_check
from pg_policies
where schemaname = 'public'
  and tablename in ('events','login_log','requests','messages','profiles','provider_profiles','invoices','transactions','documents','disputes','dispute_messages','app_settings','private_secrets')
order by tablename, cmd, policyname;

-- C. Droits directs de anon (visiteur sans compte) : il ne doit rester que le nécessaire
select table_name, string_agg(privilege_type, ', ' order by privilege_type) as droits
from information_schema.role_table_grants
where table_schema = 'public' and grantee = 'anon' group by 1 order by 1;

-- D. Colonnes de provider_profiles et requests lisibles par un compte connecté (location, website, lat, lng, address ?)
select table_name, column_name, grantee, privilege_type
from information_schema.column_privileges
where table_schema = 'public' and table_name in ('provider_profiles','requests') and grantee in ('anon','authenticated')
  and column_name in ('location','website','lat','lng','address') order by 1, 2, 3;

-- E. Fonctions SECURITY DEFINER sans search_path fixé (risque de détournement)
select p.oid::regprocedure as fonction
from pg_proc p join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public' and p.prosecdef
  and not exists (select 1 from unnest(coalesce(p.proconfig, '{}')) c where c like 'search_path=%')
order by 1;

-- F. Fonctions exécutables par un visiteur sans compte (anon) : doivent être peu nombreuses et voulues
select p.oid::regprocedure as fonction, p.prosecdef as security_definer
from pg_proc p join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public' and has_function_privilege('anon', p.oid, 'execute') order by 2 desc, 1;

-- G. Seaux de fichiers : public ? taille ? types ?
select id, public, file_size_limit, allowed_mime_types from storage.buckets order by id;

-- H. Politiques des fichiers (qui lit, qui écrit)
select policyname, cmd, roles, qual, with_check from pg_policies where schemaname = 'storage' and tablename = 'objects' order by policyname;

-- I. Tâches planifiées
select jobid, jobname, schedule, active from cron.job order by jobname;

-- J. Une règle de lecture de `requests` pour les parties d'une transaction existe-t-elle ?
select policyname, cmd, qual from pg_policies where schemaname = 'public' and tablename = 'requests' and cmd in ('SELECT','ALL');

-- K. Un compte peut-il se donner des droits ? (colonnes modifiables de profiles par le titulaire)
select column_name from information_schema.column_privileges
where table_schema = 'public' and table_name = 'profiles' and grantee = 'authenticated' and privilege_type = 'UPDATE'
  and column_name in ('is_admin','is_pro','role','verified','is_verified','suspended');
