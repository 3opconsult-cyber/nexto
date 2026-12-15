-- Retour arrière de 085 : retire les déclencheurs et politiques ajoutés. Aucune donnée supprimée
-- (la table rate_limits et les limites de seaux restent ; sans effet sans les déclencheurs).
drop trigger if exists trg_rl_messages on public.messages;
drop trigger if exists trg_rl_requests on public.requests;
drop trigger if exists trg_chat_filter_server on public.messages;
do $$ begin
  if to_regclass('public.events') is not null then
    execute 'drop trigger if exists trg_rl_events on public.events';
    execute 'drop policy if exists "events insert own id" on public.events';
  end if;
  if to_regclass('public.login_log') is not null then
    execute 'drop policy if exists "login_log insert own id" on public.login_log';
  end if;
end $$;
