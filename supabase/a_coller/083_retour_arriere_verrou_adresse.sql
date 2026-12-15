-- Retour arrière de 083 : remet l'exact dans `requests` depuis `request_private` et coupe le masquage.
-- Aucune donnée supprimée.
update public.app_settings set value = 'false'::jsonb where key = 'mask_request_address';
alter table public.requests disable trigger trg_requests_keep_exact;
update public.requests r set address = p.address, lat = p.lat, lng = p.lng
from public.request_private p where p.request_id = r.id;
alter table public.requests enable trigger trg_requests_keep_exact;
