-- 077 : chaque connexion est journalisée côté serveur (une session Supabase créée = une connexion),
-- même si l'appli ne l'écrit pas. Rien n'est supprimé. Appliquée le 13/12/2026 (kind 'login', mode 'serveur' : la contrainte n'accepte que login/signup) : 2190 lignes, 9 comptes, depuis le 24/08.
create or replace function public._log_session_login()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.login_log(user_id, kind, mode, user_agent, at)
  values (new.user_id, 'login', 'serveur', left(coalesce(new.user_agent, ''), 200), coalesce(new.created_at, now()));
  return new;
exception when others then return new;
end $$;
drop trigger if exists trg_log_session_login on auth.sessions;
create trigger trg_log_session_login after insert on auth.sessions
  for each row execute function public._log_session_login();

-- Reprise de l'historique déjà présent dans auth.sessions (317 sessions depuis le 24/08/2026).
insert into public.login_log(user_id, kind, mode, user_agent, at)
select s.user_id, 'login', 'serveur', left(coalesce(s.user_agent, ''), 200), s.created_at
from auth.sessions s
where not exists (select 1 from public.login_log l where l.user_id = s.user_id and abs(extract(epoch from (l.at - s.created_at))) < 5);
