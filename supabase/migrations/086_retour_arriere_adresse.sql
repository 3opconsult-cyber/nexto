-- Retour arrière de 086 (à faire APRÈS 087_retour_arriere_verrou_adresse.sql). Les données de request_private sont gardées.
update public.app_settings set value = 'false'::jsonb where key = 'mask_request_address';
drop trigger if exists trg_requests_keep_exact on public.requests;
-- (les fonctions et la table restent : sans effet sans le trigger)
