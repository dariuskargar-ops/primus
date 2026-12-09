-- Primus : enlever de l'admin les faux testeurs créés par les tests de Claude (08-09/12).
-- À coller une seule fois dans Supabase : SQL Editor > New query > coller > Run.
--
-- Qui est enlevé : les profils apparus depuis le lundi 08/12 dont le prénom n'est PAS celui d'un vrai testeur
-- (Romane, Ryan, Myron, Armand, Corinne, MF, Justine, Eva, Kiana, Shameer, Darius).
-- Rien n'est perdu : tout est d'abord copié dans des tables « corbeille_* ».
-- Le tableau affiché à la fin = la liste de ce qui a été enlevé. Si un vrai testeur y est, dis-le à Claude :
-- le fichier supabase/remettre-tests.sql le remet tel quel.

begin;

-- 1. Les profils suspects
create temp table t_dev on commit drop as
  select dev from public.primus_users
  where first_seen >= timestamptz '2026-12-08 00:00 Europe/Paris'
    and lower(trim(name)) !~ '^(romane|ryan|myron|armand|corinne|mf|justine|eva|kiana|shameer|darius)([^a-z]|$)';

create temp table t_uid on commit drop as
  select id from public.soc_users
  where created_at >= timestamptz '2026-12-08 00:00 Europe/Paris'
    and lower(trim(name)) !~ '^(romane|ryan|myron|armand|corinne|mf|justine|eva|kiana|shameer|darius)([^a-z]|$)';

-- groupes dont tous les membres sont des suspects (ou vides et créés par un suspect)
create temp table t_gid on commit drop as
  select g.id from public.soc_groups g
  where g.created_at >= timestamptz '2026-12-08 00:00 Europe/Paris'
    and not exists (select 1 from public.soc_members m where m.gid = g.id and m.uid not in (select id from t_uid))
    and (g.owner is null or g.owner in (select id from t_uid));

-- 2. Copie de sécurité (corbeille)
create table if not exists public.corbeille_primus_users as select * from public.primus_users where false;
create table if not exists public.corbeille_primus_days  as select * from public.primus_days  where false;
create table if not exists public.corbeille_soc_users    as select * from public.soc_users    where false;
create table if not exists public.corbeille_soc_days     as select * from public.soc_days     where false;
create table if not exists public.corbeille_soc_links    as select * from public.soc_links    where false;
create table if not exists public.corbeille_soc_groups   as select * from public.soc_groups   where false;
create table if not exists public.corbeille_soc_members  as select * from public.soc_members  where false;
alter table public.corbeille_primus_users enable row level security;
alter table public.corbeille_primus_days  enable row level security;
alter table public.corbeille_soc_users    enable row level security;
alter table public.corbeille_soc_days     enable row level security;
alter table public.corbeille_soc_links    enable row level security;
alter table public.corbeille_soc_groups   enable row level security;
alter table public.corbeille_soc_members  enable row level security;

insert into public.corbeille_primus_users select * from public.primus_users where dev in (select dev from t_dev);
insert into public.corbeille_primus_days  select * from public.primus_days  where dev in (select dev from t_dev);
insert into public.corbeille_soc_users    select * from public.soc_users    where id  in (select id from t_uid);
insert into public.corbeille_soc_days     select * from public.soc_days     where uid in (select id from t_uid);
insert into public.corbeille_soc_links    select * from public.soc_links    where src in (select id from t_uid) or dst in (select id from t_uid);
insert into public.corbeille_soc_groups   select * from public.soc_groups   where id  in (select id from t_gid);
insert into public.corbeille_soc_members  select * from public.soc_members  where uid in (select id from t_uid) or gid in (select id from t_gid);

-- 3. On enlève (les jours, amitiés, réactions, etc. partent avec)
delete from public.soc_groups   where id  in (select id from t_gid);
delete from public.soc_users    where id  in (select id from t_uid);
delete from public.primus_users where dev in (select dev from t_dev);

commit;

-- 4. Ce qui a été enlevé
select 'Testeur (admin)' as type, name as prenom, to_char(first_seen at time zone 'Europe/Paris','DD/MM HH24:MI') as arrive_le
  from public.corbeille_primus_users
union all
select 'Profil Amis', name || ' (@' || handle || ')', to_char(created_at at time zone 'Europe/Paris','DD/MM HH24:MI')
  from public.corbeille_soc_users
union all
select 'Groupe', name, to_char(created_at at time zone 'Europe/Paris','DD/MM HH24:MI')
  from public.corbeille_soc_groups
order by 1, 3;
