-- Retour arrière de 082 (à faire APRÈS 083_retour_arriere_verrou_adresse.sql). Les données de request_private sont gardées.
update public.app_settings set value = 'false'::jsonb where key = 'mask_request_address';
drop trigger if exists trg_requests_keep_exact on public.requests;
-- (les fonctions et la table restent : sans effet sans le trigger)
