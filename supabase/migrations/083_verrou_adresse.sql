-- 083 : VERROU. À coller SEULEMENT après 082 ET après le déploiement de l'application qui lit l'adresse par
-- get_request_location (branche securite-2026-12-15) ET après avoir fait lire l'exact à l'écran admin
-- (table request_private, lisible de l'admin). Ensuite `requests.address/lat/lng` ne contiennent plus que la
-- commune et une position floutée : un prestataire qui interroge la table directement n'obtient rien d'exact.
-- Rejouable, sans DROP ni DELETE. Retour arrière : 083_retour_arriere_verrou_adresse.sql (l'exact est dans request_private).
do $$ begin
  if to_regclass('public.request_private') is null then raise exception '083 : coller 082 d''abord.'; end if;
end $$;

-- l'exact est d'abord (re)copié, sans rien écraser
insert into public.request_private(request_id, address, lat, lng)
select id, address, lat, lng from public.requests on conflict (request_id) do nothing;

alter table public.requests disable trigger trg_requests_keep_exact;
update public.requests r set
  address = public._commune_only(p.address),
  lat = case when p.lat is not null and p.lng is not null then (select b.lat from public._blur_point(r.id, p.lat, p.lng) b) else r.lat end,
  lng = case when p.lat is not null and p.lng is not null then (select b.lng from public._blur_point(r.id, p.lat, p.lng) b) else r.lng end
from public.request_private p where p.request_id = r.id;
alter table public.requests enable trigger trg_requests_keep_exact;

update public.app_settings set value = 'true'::jsonb where key = 'mask_request_address';

-- Vérification : select address, lat, lng from public.requests limit 5;   -- communes et positions floutées
--                select address from public.request_private limit 5;      -- l'exact (client, admin)
