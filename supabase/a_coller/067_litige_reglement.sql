-- 067 : litige, annulation, demande de règlement du prestataire (24 h) et « silence = payé ».
-- Règle VALIDÉE par Romain (26/11/2026, précisée le 27/11 : s'AJOUTE au délai de 24 h de 055).
-- NON APPLIQUÉE par Claude : Romain colle. Additive, rejouable, sans DROP ni DELETE. À coller APRÈS 062 (et 054).
-- Copie identique à la fin de supabase/a_coller/PING-A-POUSSER-SUPABASE.sql.
-- Numéro : un autre fichier 067_taux_tva_prestataire.sql existe (autre session) : les deux sont indépendants,
-- dans le fichier unique ils se suivent (litige d'abord).
--
-- (a) Fin de mission sans litige déclaré dans le délai (055) = prestation payée : déjà en place, rien à écrire.
-- (b) Litige ouvert par le client, le prestataire répond par une offre (propose_settlement, 040) et le client reste
--     silencieux 24 h = prestation payée. Phrase affichée : « En l'absence de réponse ou de motif, la prestation sera payée. »
-- (c) Demande de règlement du prestataire (request_payment) : le client a 24 h pour accepter ou refuser ; le refus
--     exige un motif ; sans réponse = accepté.
-- Délai réglable : app_settings.settlement_response_hours (24 par défaut), jamais en dur.
-- Annuler son litige : withdraw_dispute (l'auteur du litige, tant qu'il est ouvert et que PING n'a pas décidé).
-- Tout passe par des RPC SECURITY DEFINER ; la tâche automatique settle_silent_disputes() est réservée à la clé service
-- (route /api/disputes/silence, cron serveur) et à pg_cron si l'extension est installée.

-- 1. Colonnes ------------------------------------------------------------------------------------------------
alter table public.disputes add column if not exists request_cents integer;
alter table public.disputes add column if not exists request_by uuid;
alter table public.disputes add column if not exists request_reason text;
alter table public.disputes add column if not exists request_at timestamptz;
alter table public.disputes add column if not exists request_due_at timestamptz;
alter table public.disputes add column if not exists request_status text;
alter table public.disputes add column if not exists request_decline_reason text;
alter table public.disputes add column if not exists withdrawn_at timestamptz;
alter table public.disputes add column if not exists withdrawn_by uuid;
alter table public.disputes add column if not exists silence_applied_at timestamptz;

do $$ begin
  alter table public.disputes add constraint disputes_request_status_check
    check (request_status is null or request_status in ('en_attente', 'acceptee', 'acceptee_silence', 'refusee'));
exception when duplicate_object then null; end $$;
do $$ begin
  alter table public.disputes add constraint disputes_request_cents_check
    check (request_cents is null or (request_cents >= 0 and request_cents <= 10000000));
exception when duplicate_object then null; end $$;

insert into public.app_settings (key, value)
values ('settlement_response_hours', '24'::jsonb)
on conflict (key) do nothing;

create or replace function public.settlement_response_hours() returns numeric
language sql stable security definer set search_path = public as $$
  select coalesce((select (value #>> '{}')::numeric from public.app_settings where key = 'settlement_response_hours'), 24)
$$;
revoke execute on function public.settlement_response_hours() from public, anon;
grant execute on function public.settlement_response_hours() to authenticated, service_role;

-- 2. Outil interne : clore un litige en rendant X € au client (X = 0 : le prestataire est payé en entier) ---
-- Le message du fil est écrit AVANT la clôture (le fil refuse les messages d'un litige clos pour les parties).
create or replace function public._dispute_close(p_dispute uuid, p_actor uuid, p_refund integer, p_label text, p_note text)
returns void language plpgsql security definer set search_path = public as $$
declare d record;
begin
  select * into d from public.disputes where id = p_dispute for update;
  if not found or d.status::text <> 'open' then return; end if;
  insert into public.dispute_messages (dispute_id, sender_id, kind, body)
  values (d.id, p_actor, 'system', p_label || '. ' || p_note || ' Litige clos.');
  if coalesce(p_refund, 0) > 0 then
    update public.disputes
       set settlement_cents = p_refund, settlement_by = coalesce(p_actor, settlement_by), settlement_at = now(),
           settlement_status = 'acceptee', agreed_cents = p_refund,
           status = 'resolved', resolution = left(p_label, 1000), closed_at = now()
     where id = d.id;
  else
    update public.disputes
       set status = 'rejected', resolution = left(p_label, 1000), closed_at = now()
     where id = d.id;
  end if;
  insert into public.messages (transaction_id, sender_id, kind, body)
  values (d.transaction_id, p_actor, 'system', 'Litige clos. ' || p_label || '.');
  if coalesce(p_refund, 0) > 0 then perform public.apply_amicable_settlement(d.id); end if;
end $$;
revoke execute on function public._dispute_close(uuid, uuid, integer, text, text) from public, anon, authenticated;

-- 3. Annuler son litige (côté auteur) ----------------------------------------------------------------------
create or replace function public.withdraw_dispute(p_dispute uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); d record;
begin
  if uid is null then raise exception 'Connectez-vous pour annuler votre litige.'; end if;
  select * into d from public.disputes where id = p_dispute for update;
  if not found then raise exception 'Litige introuvable.'; end if;
  if d.opener_id is distinct from uid then raise exception 'Seul l''auteur du litige peut l''annuler.'; end if;
  if d.status::text <> 'open' then raise exception 'Ce litige est déjà clos.'; end if;
  if d.mediation_requested_at is not null and d.decided_at is not null then
    raise exception 'PING a déjà décidé : le litige ne peut plus être annulé.';
  end if;
  update public.disputes set withdrawn_at = now(), withdrawn_by = uid, request_status = case when request_status = 'en_attente' then null else request_status end
   where id = d.id;
  perform public._dispute_close(d.id, uid, 0, 'Litige annulé par son auteur', 'Aucun montant n''est rendu : la prestation suit son cours normal.');
  return jsonb_build_object('status', 'annule');
end $$;
revoke execute on function public.withdraw_dispute(uuid) from public, anon;
grant execute on function public.withdraw_dispute(uuid) to authenticated;

-- 4. Demande de règlement du prestataire (le client a 24 h ; refus motivé ; silence = accepté) -------------
create or replace function public.request_payment(p_dispute uuid, p_amount_cents integer, p_reason text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); d record; t record; plafond integer; why text := trim(coalesce(p_reason, '')); due timestamptz;
begin
  if uid is null then raise exception 'Connectez-vous pour demander le règlement.'; end if;
  select * into d from public.disputes where id = p_dispute for update;
  if not found then raise exception 'Litige introuvable.'; end if;
  select buyer_id, seller_id into t from public.transactions where id = d.transaction_id;
  if t is null or uid is distinct from t.seller_id then raise exception 'Seul le prestataire de la mission demande le règlement.'; end if;
  if d.status::text <> 'open' then raise exception 'Ce litige est déjà clos.'; end if;
  if d.request_status = 'en_attente' then raise exception 'Une demande de règlement est déjà en attente de réponse.'; end if;
  if length(why) < 5 then raise exception 'Expliquez en une phrase pourquoi le règlement est dû.'; end if;
  plafond := public.amiable_ceiling(d.transaction_id);
  if plafond is null then raise exception 'Le montant de la prestation n''est pas encore connu.'; end if;
  if p_amount_cents is null or p_amount_cents <= 0 or p_amount_cents > plafond then
    raise exception 'Le montant demandé va de 0,01 € au prix de la prestation (%).', public.amiable_eur(plafond);
  end if;
  due := now() + make_interval(secs => public.settlement_response_hours() * 3600);

  insert into public.dispute_messages (dispute_id, sender_id, kind, body)
  values (d.id, uid, 'system', 'Le prestataire demande le règlement de ' || public.amiable_eur(p_amount_cents)
          || '. Motif : ' || left(why, 500) || '. Le client accepte ou refuse (motif obligatoire) sous '
          || trim(to_char(public.settlement_response_hours(), 'FM999990')) || ' h. En l''absence de réponse ou de motif, la prestation sera payée.');
  update public.disputes
     set request_cents = p_amount_cents, request_by = uid, request_reason = left(why, 500), request_at = now(),
         request_due_at = due, request_status = 'en_attente', request_decline_reason = null
   where id = d.id;
  return jsonb_build_object('status', 'en_attente', 'due_at', due, 'amount_cents', p_amount_cents);
end $$;
revoke execute on function public.request_payment(uuid, integer, text) from public, anon;
grant execute on function public.request_payment(uuid, integer, text) to authenticated;

-- Réponse du client : accepter de payer, ou refuser avec un motif obligatoire (le litige reste ouvert ;
-- chacun peut ensuite proposer un montant ou demander la médiation de PING).
create or replace function public.answer_payment_request(p_dispute uuid, p_accept boolean, p_reason text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); d record; t record; plafond integer; refund integer; why text := trim(coalesce(p_reason, ''));
begin
  if uid is null then raise exception 'Connectez-vous pour répondre.'; end if;
  select * into d from public.disputes where id = p_dispute for update;
  if not found then raise exception 'Litige introuvable.'; end if;
  select buyer_id, seller_id into t from public.transactions where id = d.transaction_id;
  if t is null or uid is distinct from t.buyer_id then raise exception 'Seul le client de la mission répond à cette demande.'; end if;
  if d.status::text <> 'open' then raise exception 'Ce litige est déjà clos.'; end if;
  if d.request_status is distinct from 'en_attente' then raise exception 'Aucune demande de règlement en attente.'; end if;

  if p_accept then
    plafond := coalesce(public.amiable_ceiling(d.transaction_id), d.request_cents);
    refund := greatest(0, plafond - d.request_cents);
    update public.disputes set request_status = 'acceptee' where id = d.id;
    perform public._dispute_close(d.id, uid, refund,
      case when refund > 0 then 'Règlement accepté par le client : ' || public.amiable_eur(d.request_cents) || ' pour le prestataire, ' || public.amiable_eur(refund) || ' rendus au client'
           else 'Règlement accepté par le client : ' || public.amiable_eur(d.request_cents) || ' pour le prestataire' end,
      'Le paiement est débloqué.');
    return jsonb_build_object('status', 'acceptee', 'refund_cents', refund);
  end if;

  if length(why) < 3 then raise exception 'Indiquez pourquoi vous refusez : le motif est obligatoire.'; end if;
  insert into public.dispute_messages (dispute_id, sender_id, kind, body)
  values (d.id, uid, 'system', 'Le client refuse la demande de règlement de ' || public.amiable_eur(d.request_cents)
          || '. Motif : ' || left(why, 500) || '. Chacun peut proposer un montant, ou demander la médiation de PING.');
  update public.disputes set request_status = 'refusee', request_decline_reason = left(why, 500) where id = d.id;
  return jsonb_build_object('status', 'refusee');
end $$;
revoke execute on function public.answer_payment_request(uuid, boolean, text) from public, anon;
grant execute on function public.answer_payment_request(uuid, boolean, text) to authenticated;

-- 5. « Silence = payé » : tâche automatique (clé service ou pg_cron) ---------------------------------------
-- (c) demandes de règlement échues : acceptées d'office ; (b) offre du prestataire sans réponse du client : prestation payée.
-- Sans effet tant que la médiation de PING est demandée (PING décide). Idempotente (silence_applied_at).
create or replace function public.settle_silent_disputes()
returns jsonb language plpgsql security definer set search_path = public as $$
declare r record; t record; plafond integer; refund integer; n_req int := 0; n_offer int := 0; ids uuid[] := '{}'; hrs numeric := public.settlement_response_hours();
begin
  for r in select * from public.disputes
            where status::text = 'open' and request_status = 'en_attente' and request_due_at is not null and request_due_at < now()
              and mediation_requested_at is null for update skip locked loop
    select buyer_id, seller_id into t from public.transactions where id = r.transaction_id;
    plafond := coalesce(public.amiable_ceiling(r.transaction_id), r.request_cents);
    refund := greatest(0, plafond - r.request_cents);
    update public.disputes set request_status = 'acceptee_silence', silence_applied_at = now() where id = r.id;
    perform public._dispute_close(r.id, t.seller_id, refund,
      'Sans réponse du client sous ' || trim(to_char(hrs, 'FM999990')) || ' h, le règlement demandé est accepté : '
        || public.amiable_eur(r.request_cents) || ' pour le prestataire'
        || case when refund > 0 then ', ' || public.amiable_eur(refund) || ' rendus au client' else '' end,
      'En l''absence de réponse ou de motif, la prestation est payée.');
    n_req := n_req + 1; ids := ids || r.id;
  end loop;

  for r in select d.* from public.disputes d join public.transactions x on x.id = d.transaction_id
            where d.status::text = 'open' and d.settlement_status = 'proposee' and d.settlement_by = x.seller_id
              and d.opener_id = x.buyer_id and d.settlement_at < now() - make_interval(secs => hrs * 3600)
              and d.mediation_requested_at is null and coalesce(d.request_status, '') <> 'en_attente' for update of d skip locked loop
    select buyer_id, seller_id into t from public.transactions where id = r.transaction_id;
    update public.disputes set silence_applied_at = now() where id = r.id;
    perform public._dispute_close(r.id, t.seller_id, 0,
      'Sans réponse du client sous ' || trim(to_char(hrs, 'FM999990')) || ' h à l''offre du prestataire, la prestation est payée',
      'En l''absence de réponse ou de motif, la prestation est payée.');
    n_offer := n_offer + 1; ids := ids || r.id;
  end loop;
  return jsonb_build_object('demandes_acceptees', n_req, 'offres_sans_reponse', n_offer, 'dispute_ids', to_jsonb(ids));
end $$;
revoke execute on function public.settle_silent_disputes() from public, anon, authenticated;
grant execute on function public.settle_silent_disputes() to service_role;

-- Planification toutes les heures si pg_cron est installé (sinon : le cron serveur /api/disputes/silence s'en charge).
do $$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    if not exists (select 1 from cron.job where jobname = 'ping_litiges_silence') then
      perform cron.schedule('ping_litiges_silence', '17 * * * *', 'select public.settle_silent_disputes()');
    end if;
  end if;
exception when others then null; end $$;

-- Vérification :
--   select proname from pg_proc where proname in ('withdraw_dispute','request_payment','answer_payment_request','settle_silent_disputes','_dispute_close');
--   select column_name from information_schema.columns where table_name = 'disputes' and column_name like 'request_%';
