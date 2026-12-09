-- Prestataires fictifs : prénoms + référence F1 à F19, tous actifs sur la carte (Romain, 9/12/2026).
-- À appliquer par Claude dès que l'accès en écriture est donné (ou à coller dans Supabase > SQL Editor).
-- Les comptes restent reconnaissables : e-mails fictifN@ping-demo.invalid (règle 2) et référence « FN » dans le nom.
-- Aucune suppression. Rejouable. Pour les retirer plus tard : le nettoyage du script prestataires_fictifs_scenarios.sql
-- (comptes fictif1..19@ping-demo.invalid).
begin;
with noms(n, prenom) as (values
  (1,'Léa'),(2,'Sarah'),(3,'Julie'),(4,'Nadia'),(5,'Clara'),(6,'Inès'),(7,'Marc'),(8,'Sofia'),(9,'Yanis'),(10,'Emma'),
  (11,'Chloé'),(12,'Lucas'),(13,'Manon'),(14,'Karim'),(15,'Laura'),(16,'Hugo'),(17,'Alice'),(18,'Mehdi'),(19,'Pauline')),
comptes as (
  select u.id, n.n, n.prenom from auth.users u
  join noms n on u.email = 'fictif' || n.n || '@ping-demo.invalid')
update public.profiles p set full_name = c.prenom || ' F' || c.n, first_name = c.prenom || ' F' || c.n, last_name = ''
from comptes c where p.id = c.id;
update public.provider_profiles pp set is_active = true
where pp.id in (select id from auth.users where email ~ '^fictif[0-9]+@ping-demo\.invalid$');
-- Contrôle : 19 lignes attendues, toutes actives.
select p.full_name, pp.is_active from public.profiles p join public.provider_profiles pp on pp.id = p.id
join auth.users u on u.id = p.id where u.email ~ '^fictif[0-9]+@ping-demo\.invalid$' order by p.full_name;
commit;
