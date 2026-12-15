-- 082 — Journal des accès de l'assistance (Romain, 15/12/2026). NON APPLIQUÉE : à coller par Romain.
-- Chaque ouverture d'une fiche compte, d'un « Voir comme » ou d'un dossier de litige est écrite ici par le
-- serveur (clé de service) : qui (admin), quel compte, quand. Sans cette table, les routes refusent d'ouvrir
-- (rien ne s'ouvre sans trace). Ne modifie aucune donnée existante.
create table if not exists public.admin_access_log (
  id         uuid primary key default gen_random_uuid(),
  admin_id   uuid not null,
  target_id  uuid not null,
  kind       text not null check (kind in ('fiche', 'voir_comme', 'litige')),
  detail     text,
  created_at timestamptz not null default now()
);
create index if not exists admin_access_log_target_idx on public.admin_access_log (target_id, created_at desc);
create index if not exists admin_access_log_admin_idx on public.admin_access_log (admin_id, created_at desc);

alter table public.admin_access_log enable row level security;
-- Lecture réservée aux admins ; aucune écriture depuis le navigateur (le serveur écrit avec la clé de service).
drop policy if exists "admin_access_log lecture admin" on public.admin_access_log;
create policy "admin_access_log lecture admin" on public.admin_access_log for select to authenticated using (public.is_admin());
revoke all on public.admin_access_log from anon;
revoke insert, update, delete on public.admin_access_log from authenticated;

-- Pas de clé étrangère volontaire : le journal ne doit jamais bloquer ni disparaître avec un compte.
-- Retour arrière (si besoin) : drop table public.admin_access_log;
