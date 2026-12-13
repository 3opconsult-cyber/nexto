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
