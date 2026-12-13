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
