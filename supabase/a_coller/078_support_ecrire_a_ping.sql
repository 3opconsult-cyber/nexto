-- 078 : écrire au support PING (13/12/2026).
-- Constat (journaux du 13/12) : 8 envois de suite refusés (403) à une cliente sur /support. La table
-- admin_conversations n'acceptait une création que d'un admin : une personne qui n'avait jamais reçu de
-- message de PING ne pouvait pas ouvrir la conversation, son texte était perdu sans aucun message d'erreur.
-- Correction : chacun peut créer SA conversation (une seule ligne, la sienne) ; la date du dernier message
-- est posée par la base à chaque message (l'utilisateur n'a toujours aucun droit de modifier la conversation).
-- Rejouable, sans DROP ni DELETE. Sans elle : le support reste fermé aux nouveaux comptes.
set search_path = public;

do $$
begin
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'admin_conversations'
                 and policyname = 'admin_conv self creates') then
    create policy "admin_conv self creates" on public.admin_conversations
      for insert to authenticated with check (auth.uid() = user_id);
  end if;
end $$;

create or replace function public._admin_message_touch() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  update public.admin_conversations set last_message_at = new.created_at where id = new.conversation_id;
  return new;
exception when others then
  return new;  -- ne bloque jamais l'envoi d'un message
end $$;
revoke all on function public._admin_message_touch() from public, anon, authenticated;

do $$
begin
  if not exists (select 1 from pg_trigger where tgname = 'trg_admin_message_touch' and not tgisinternal) then
    create trigger trg_admin_message_touch after insert on public.admin_messages
      for each row execute function public._admin_message_touch();
  end if;
end $$;

-- Vérification :
--   select policyname from pg_policies where tablename = 'admin_conversations' and cmd = 'INSERT';
--   select tgname from pg_trigger where tgname = 'trg_admin_message_touch';
