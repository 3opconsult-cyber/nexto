-- 069 (appliquée en base le 30/11 sous le nom 064) : fin de mission (note + photos du prestataire, heures en plus dans le chat) et geste commercial après litige.
-- Additif seulement : aucune table ni fonction existante n'est modifiée ni supprimée. Relançable sans effet (if not exists).
-- Décisions de Romain, 30/11/2026 : note et jusqu'à 5 photos à la fin ; le chat ne montre que des montants convenus (jamais de frais) ;
-- geste commercial = 50 % sur les frais client de la prochaine réservation (le crédit est enregistré ici, son application à la
-- réservation reste à brancher). Le délai de clôture sans réponse du client (2 h -> 24 h) n'est PAS changé ici : le même réglage
-- `client_silence_hours` sert aussi à l'arrivée, voir A-FAIRE.

-- 1. Rapport de fin de mission -----------------------------------------------------------------------------------
create table if not exists public.mission_closings (
  transaction_id uuid primary key references public.transactions(id) on delete cascade,
  author_id uuid not null,
  note text,
  photo_paths text[] not null default '{}',
  extra_cents bigint not null default 0,
  created_at timestamptz not null default now(),
  constraint mission_closings_photos_max check (coalesce(array_length(photo_paths, 1), 0) <= 5),
  constraint mission_closings_note_len check (note is null or char_length(note) <= 2000)
);
alter table public.mission_closings enable row level security;
do $$ begin
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'mission_closings' and policyname = 'mission_closings_read') then
    create policy mission_closings_read on public.mission_closings for select to authenticated
      using (public.is_admin() or exists (select 1 from public.transactions t
        where t.id = transaction_id and auth.uid() in (t.buyer_id, t.seller_id)));
  end if;
end $$;
-- Aucune policy d'écriture : tout passe par submit_closing_report().

-- 2. Photos de fin : bucket privé, écriture par le prestataire de la mission après l'arrivée -----------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('closing-photos', 'closing-photos', false, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

create or replace function public._closing_photo_writer(p_folder text) returns boolean
language plpgsql stable security definer set search_path = public as $$
declare v uuid;
begin
  begin v := p_folder::uuid; exception when others then return false; end;
  return exists (select 1 from public.transactions t
    where t.id = v and auth.uid() is not null and t.seller_id = auth.uid()
      and t.arrived_at is not null and t.status <> 'cancelled'
      and not exists (select 1 from public.mission_closings c where c.transaction_id = t.id));
end $$;
revoke all on function public._closing_photo_writer(text) from public, anon;
grant execute on function public._closing_photo_writer(text) to authenticated;

do $$ begin
  if not exists (select 1 from pg_policies where schemaname = 'storage' and tablename = 'objects' and policyname = 'closing_photos_read') then
    create policy closing_photos_read on storage.objects for select to authenticated
      using (bucket_id = 'closing-photos' and public._presence_photo_reader((storage.foldername(name))[2]));
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'storage' and tablename = 'objects' and policyname = 'closing_photos_insert') then
    create policy closing_photos_insert on storage.objects for insert to authenticated
      with check (bucket_id = 'closing-photos' and (storage.foldername(name))[1] = auth.uid()::text
                  and public._closing_photo_writer((storage.foldername(name))[2]));
  end if;
end $$;
-- Pas de modification ni de suppression : une photo envoyée reste la preuve.

-- 3. Envoi du rapport : note, photos, heures en plus, tout dans le chat --------------------------------------
create or replace function public.submit_closing_report(p_transaction uuid, p_note text, p_photos text[])
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  uid uuid := auth.uid(); t record; n int; i int; pth text; note_ text := nullif(trim(coalesce(p_note, '')), '');
  extra bigint := 0; extra_h numeric; hr bigint; hh text;
begin
  if uid is null then raise exception 'Connexion requise.'; end if;
  select * into t from public.transactions where id = p_transaction for update;
  if not found or t.seller_id <> uid then raise exception 'Réservé au prestataire de la mission.'; end if;
  if t.status = 'cancelled' then return jsonb_build_object('ok', false, 'reason', 'annulee', 'message', 'Cette mission est annulée.'); end if;
  if t.arrived_at is null then return jsonb_build_object('ok', false, 'reason', 'pas_arrive', 'message', 'L''arrivée n''a pas encore été validée.'); end if;
  if exists (select 1 from public.mission_closings where transaction_id = p_transaction) then
    return jsonb_build_object('ok', true, 'already', true);
  end if;
  n := coalesce(array_length(p_photos, 1), 0);
  if n > 5 then raise exception '5 photos au maximum.'; end if;
  if note_ is null and n = 0 then raise exception 'Ajoutez une note ou au moins une photo.'; end if;
  if note_ is not null and char_length(note_) > 2000 then raise exception 'Note trop longue (2000 caractères).'; end if;
  for i in 1..n loop
    pth := p_photos[i];
    if pth is null or pth not like (uid::text || '/' || p_transaction::text || '/%') then raise exception 'Photo invalide.'; end if;
  end loop;

  -- Heures en plus : seulement le montant convenu (forfait ou heures incluses dépassés), jamais de frais.
  hr := coalesce(t.hourly_rate_cents, 0);
  if t.completed_at is not null and hr > 0 then
    if t.base_forfait_cents is not null then extra := coalesce(t.subtotal_cents, 0) - t.base_forfait_cents;
    elsif t.included_hours is not null then extra := coalesce(t.subtotal_cents, 0) - (t.included_hours * hr)::bigint;
    end if;
    if extra < 0 then extra := 0; end if;
  end if;

  insert into public.mission_closings (transaction_id, author_id, note, photo_paths, extra_cents)
    values (p_transaction, uid, note_, coalesce(p_photos, '{}'), extra);

  perform public._cx_say(p_transaction, uid, 'Fin de mission : le prestataire a laissé un compte rendu.');
  if extra > 0 then
    extra_h := round(extra::numeric / hr, 2);
    hh := trim(trailing '.' from trim(trailing '0' from replace(extra_h::text, ',', '.')));
    perform public._cx_say(p_transaction, uid, format('Heures en plus facturées : %s h à %s, soit %s.',
      replace(hh, '.', ','), public._cx_eur(hr), public._cx_eur(extra)));
  end if;
  if note_ is not null then
    perform public._cx_say(p_transaction, uid, 'Note du prestataire : ' || note_);
  end if;
  for i in 1..n loop
    insert into public.messages (transaction_id, sender_id, kind, body, photo_path)
      values (p_transaction, uid, 'system', format('Photo de fin de mission %s sur %s', i, n), p_photos[i]);
  end loop;
  return jsonb_build_object('ok', true, 'extra_cents', extra, 'photos', n);
end $$;
revoke all on function public.submit_closing_report(uuid, text, text[]) from public, anon;
grant execute on function public.submit_closing_report(uuid, text, text[]) to authenticated;

-- 4. Geste commercial après litige (crédit sur les frais client de la prochaine réservation) ----------------
create table if not exists public.client_credits (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  kind text not null default 'geste_commercial',
  percent int not null check (percent between 1 and 100),
  applies_to text not null default 'buyer_fee',
  dispute_id uuid references public.disputes(id) on delete set null,
  granted_by uuid,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '6 months'),
  used_transaction_id uuid,
  used_at timestamptz
);
alter table public.client_credits enable row level security;
do $$ begin
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'client_credits' and policyname = 'client_credits_read') then
    create policy client_credits_read on public.client_credits for select to authenticated
      using (user_id = auth.uid() or public.is_admin());
  end if;
end $$;

create or replace function public.grant_goodwill_credit(p_dispute uuid, p_percent int default 50)
returns jsonb language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); d record; t record; cid uuid;
begin
  if uid is null or not public.is_admin() then raise exception 'Réservé à PING.'; end if;
  select * into d from public.disputes where id = p_dispute;
  if not found then raise exception 'Litige introuvable.'; end if;
  select * into t from public.transactions where id = d.transaction_id;
  if exists (select 1 from public.client_credits where dispute_id = p_dispute and kind = 'geste_commercial') then
    return jsonb_build_object('ok', true, 'already', true);
  end if;
  insert into public.client_credits (user_id, percent, dispute_id, granted_by)
    values (t.buyer_id, p_percent, p_dispute, uid) returning id into cid;
  perform public._cx_say(t.id, uid, format('Geste commercial de PING : %s %% de réduction sur les frais de service de votre prochaine réservation.', p_percent));
  return jsonb_build_object('ok', true, 'credit', cid);
end $$;
revoke all on function public.grant_goodwill_credit(uuid, int) from public, anon;
grant execute on function public.grant_goodwill_credit(uuid, int) to authenticated;

-- Retour arrière (à exécuter seulement sur demande de Romain) :
--   drop function public.grant_goodwill_credit(uuid, int); drop table public.client_credits;
--   drop function public.submit_closing_report(uuid, text, text[]); drop table public.mission_closings;
--   drop policy closing_photos_read on storage.objects; drop policy closing_photos_insert on storage.objects;
--   drop function public._closing_photo_writer(text);
