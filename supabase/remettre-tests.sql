-- Primus : remettre un profil enlevé par erreur par nettoyer-tests.sql.
-- Remplace PRENOM ci-dessous par le prénom à remettre (tel qu'il apparaissait dans la liste), puis Run.
-- (Réactions, « rappelle-lui » et duels du jour ne reviennent pas ; tout le reste oui.)

begin;
create temp table r_dev on commit drop as select dev from public.corbeille_primus_users where lower(trim(name)) = lower('PRENOM');
create temp table r_uid on commit drop as select id  from public.corbeille_soc_users    where lower(trim(name)) = lower('PRENOM');

insert into public.primus_users select * from public.corbeille_primus_users where dev in (select dev from r_dev) on conflict do nothing;
insert into public.primus_days  select * from public.corbeille_primus_days  where dev in (select dev from r_dev) on conflict do nothing;
insert into public.soc_users    select * from public.corbeille_soc_users    where id  in (select id from r_uid) on conflict do nothing;
insert into public.soc_days     select * from public.corbeille_soc_days     where uid in (select id from r_uid) on conflict do nothing;
insert into public.soc_groups   select * from public.corbeille_soc_groups g
  where exists (select 1 from public.corbeille_soc_members m where m.gid = g.id and m.uid in (select id from r_uid)) on conflict do nothing;
insert into public.soc_links    select l.* from public.corbeille_soc_links l
  where (l.src in (select id from r_uid) or l.dst in (select id from r_uid))
    and exists (select 1 from public.soc_users u where u.id = l.src) and exists (select 1 from public.soc_users u where u.id = l.dst)
  on conflict do nothing;
insert into public.soc_members  select m.* from public.corbeille_soc_members m
  where m.uid in (select id from r_uid) and exists (select 1 from public.soc_groups g where g.id = m.gid) on conflict do nothing;

delete from public.corbeille_primus_users where dev in (select dev from r_dev);
delete from public.corbeille_soc_users    where id  in (select id from r_uid);
commit;

select 'Remis : ' || count(*) as resultat from public.primus_users where lower(trim(name)) = lower('PRENOM');
