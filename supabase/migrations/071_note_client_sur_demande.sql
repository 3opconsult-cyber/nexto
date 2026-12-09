-- 071 — Note et nombre de missions du client, montrés au prestataire sur une demande ouverte (Romain, 9/12).
-- NON APPLIQUÉE par Claude (accès SQL refusé) : à appliquer par la session Données SQL.
-- Aucune identité renvoyée : seulement la moyenne des avis laissés par les prestataires, leur nombre, et le
-- nombre de missions terminées du client. Demande ouverte seulement. Lecture seule, sans DROP ni DELETE.
-- Vérification : select * from public.request_client_stats('<id d''une demande ouverte>');
create or replace function public.request_client_stats(p_request uuid)
returns table(rating numeric, reviews integer, done integer)
language sql stable security definer set search_path = public as $$
  select
    (select round(avg(cr.stars)::numeric, 1) from public.client_reviews cr where cr.client_id = r.requester_id),
    (select count(*)::int from public.client_reviews cr where cr.client_id = r.requester_id),
    (select count(*)::int from public.transactions t where t.buyer_id = r.requester_id and t.status in ('completed', 'released'))
  from public.requests r
  where r.id = p_request and r.status = 'open';
$$;
revoke all on function public.request_client_stats(uuid) from public, anon;
grant execute on function public.request_client_stats(uuid) to authenticated;
