-- À COLLER dans Supabase (projet wmiawwaxwlvascyflpba) > SQL Editor > New query > Run. 13/12/2026.
-- Contient 078 (pas de double réservation), 079 (photos de profil visibles), 080 (scan sans réseau). Ne supprime rien.

-- 078 : un prestataire ne peut pas être réservé deux fois sur la même plage horaire (Romain, 13/12/2026).
-- Avant : seul un créneau proposé (provider_slots) était bloqué ; une réservation à date libre pouvait tomber sur
-- une autre. Durée d'une mission : heures incluses, sinon montant / tarif horaire, sinon 2 h (entre 1 h et 12 h).
-- Ne supprime rien ; ne touche pas aux missions existantes (contrôle à la création et au changement d'heure).
create or replace function public._tx_duration(t public.transactions)
returns interval language sql immutable as $$
  select make_interval(mins => (60 * greatest(1, least(12, coalesce(
    t.included_hours,
    case when coalesce(t.hourly_rate_cents, 0) > 0 then t.subtotal_cents::numeric / t.hourly_rate_cents end,
    2))))::int)
$$;

create or replace function public._no_double_booking()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.scheduled_at is null or new.seller_id is null then return new; end if;
  if new.status::text in ('cancelled', 'refunded', 'completed') or new.booking_status in ('refusee', 'expiree') then return new; end if;
  if exists (
    select 1 from public.transactions t
    where t.seller_id = new.seller_id and t.id <> new.id and t.scheduled_at is not null
      and t.status::text not in ('cancelled', 'refunded', 'completed')
      and t.booking_status not in ('refusee', 'expiree')
      and tstzrange(t.scheduled_at, t.scheduled_at + public._tx_duration(t))
          && tstzrange(new.scheduled_at, new.scheduled_at + public._tx_duration(new))
  ) then
    raise exception 'Ce prestataire est déjà réservé à cette heure-là. Choisissez un autre horaire.';
  end if;
  return new;
end $$;

drop trigger if exists trg_no_double_booking on public.transactions;
create trigger trg_no_double_booking before insert or update of scheduled_at on public.transactions
  for each row execute function public._no_double_booking();

-- 079 : photo de profil visible sur les fiches résumé (Romain, 13/12/2026).
-- Renvoie SEULEMENT l'URL de la photo choisie par la personne (profiles.avatar_url), jamais le nom complet,
-- le téléphone, l'e-mail ou l'adresse (règle « Ce que l'un voit de l'autre »). Lecture ouverte (la carte se consulte sans compte) : on ne peut lire que des photos déjà publiques.
-- Ne supprime rien.
create or replace function public.public_avatars(p_ids uuid[])
returns table(id uuid, avatar_url text)
language sql stable security definer set search_path = public as $$
  select p.id, p.avatar_url from public.profiles p
  where p.id = any(p_ids[1:200]) and p.avatar_url is not null
$$;
revoke all on function public.public_avatars(uuid[]) from public;
grant execute on function public.public_avatars(uuid[]) to anon, authenticated; -- la carte se consulte aussi sans compte

-- Photo du client sur son annonce (carte du prestataire) : seulement la photo, jamais le nom complet ni l'adresse.
create or replace function public.request_client_avatar(p_request uuid)
returns text language sql stable security definer set search_path = public as $$
  select p.avatar_url from public.requests r join public.profiles p on p.id = r.requester_id
  where r.id = p_request and r.status = 'open'
$$;
revoke all on function public.request_client_avatar(uuid) from public;
grant execute on function public.request_client_avatar(uuid) to authenticated;

-- 080 : scan QR ou code fait SANS RÉSEAU (Romain, 13/12/2026 : « bien sûr qu'il y a un scan sans réseau »).
-- Le téléphone du prestataire garde le scan et son heure ; au retour du réseau, il l'envoie ici.
-- Accepté seulement si : le scan date de moins de 2 h, le code ou le QR était valable À L'HEURE DU SCAN, la fenêtre
-- horaire de la mission était ouverte à cette heure-là. L'heure retenue est celle du scan ; l'heure de réception
-- est gardée dans presence_notes (« le »), et un message prévient le client dans le chat (il peut contester :
-- litige, règles habituelles). Ne supprime rien ; validate_presence (en ligne) est inchangée.
create or replace function public.validate_presence_offline(p_transaction uuid, p_phase text, p_proof text, p_scanned_at timestamptz)
returns jsonb language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); t record; pr record; proof text := regexp_replace(coalesce(p_proof, ''), '\s', '', 'g');
        w jsonb; kind text; res jsonb; v_at timestamptz := p_scanned_at;
begin
  if uid is null then raise exception 'Connexion requise.'; end if;
  if p_phase not in ('arrivee', 'fin') then raise exception 'Phase inconnue.'; end if;
  if v_at is null or v_at > now() + interval '1 minute' or v_at < now() - interval '2 hours' then
    return jsonb_build_object('ok', false, 'reason', 'trop_tard',
      'message', 'Scan hors réseau trop ancien (plus de 2 h) : demandez au client un nouveau code.');
  end if;
  v_at := least(v_at, now());
  select id, seller_id, status, arrived_at, completed_at into t from public.transactions where id = p_transaction for update;
  if not found or t.seller_id <> uid then
    raise exception 'Ce code doit être validé depuis le compte du prestataire de cette mission.';
  end if;
  if t.status = 'cancelled' then return jsonb_build_object('ok', false, 'reason', 'annulee', 'message', 'Cette réservation a été annulée.'); end if;
  if p_phase = 'arrivee' and t.arrived_at is not null then return jsonb_build_object('ok', true, 'already', true); end if;
  if p_phase = 'fin' and t.completed_at is not null then return jsonb_build_object('ok', true, 'already', true); end if;
  if p_phase = 'fin' and t.arrived_at is not null and v_at < t.arrived_at then v_at := t.arrived_at; end if;
  w := public._presence_window(p_transaction, p_phase, v_at);
  if not coalesce((w->>'ok')::boolean, false) then return w; end if;

  select * into pr from public.mission_proofs where transaction_id = p_transaction and phase = p_phase for update;
  if not found or pr.used_at is not null then
    return jsonb_build_object('ok', false, 'reason', 'expired', 'message', 'Code déjà utilisé ou inconnu : demandez au client un nouveau code.');
  end if;
  if proof ~ '^[0-9]{6}$' then
    if pr.attempts < 5 and pr.expires_at > v_at and pr.code_hash = public._presence_hash(p_transaction, p_phase, proof) then kind := 'code';
    else return jsonb_build_object('ok', false, 'reason', 'bad_code', 'message', 'Code incorrect ou expiré à l''heure du scan.'); end if;
  elsif (pr.token = proof and pr.expires_at > v_at) or (pr.prev_token is not null and pr.prev_token = proof and pr.prev_expires_at > v_at) then
    kind := 'qr';
  else
    return jsonb_build_object('ok', false, 'reason', 'bad_token', 'message', 'QR invalide ou expiré à l''heure du scan.');
  end if;

  res := public._presence_apply(p_transaction, p_phase, kind, v_at, null, null, uid, false);
  if coalesce((res->>'ok')::boolean, false) and not coalesce((res->>'already')::boolean, false) then
    insert into public.messages (transaction_id, sender_id, kind, body) values (p_transaction, uid, 'system',
      format('%s faite sans réseau à %s — reçue par PING à %s. Si ce n''est pas exact, signalez-le depuis ce chat.',
        case when p_phase = 'arrivee' then 'Arrivée' else 'Fin' end,
        to_char(v_at at time zone 'Europe/Paris', 'HH24:MI'), to_char(now() at time zone 'Europe/Paris', 'HH24:MI')));
  end if;
  return res;
end $$;
revoke all on function public.validate_presence_offline(uuid, text, text, timestamptz) from public, anon;
grant execute on function public.validate_presence_offline(uuid, text, text, timestamptz) to authenticated;
