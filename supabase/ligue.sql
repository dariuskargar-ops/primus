-- Primus · Ligue entre proches (15/12/2026)
-- À coller une fois dans Supabase > SQL Editor > Run. Ne supprime aucune donnée.
-- 1. soc_card renvoie aussi « lw » : les jours validés de la semaine dernière (pour le podium du lundi).
-- 2. Quand quelqu'un valide sa journée et passe devant un ami au classement de la semaine,
--    cet ami reçoit « 😱 Eva vient de te passer devant ». Les autres amis gardent le message habituel.
-- 3. Chaque dimanche à 19 h (heure de Paris), ceux qui ne sont pas premiers reçoivent
--    « Dernier jour pour passer devant ». Une notif seulement si la personne a gardé les notifs des amis.

-- Jours validés (60 ou plus) entre deux dates.
create or replace function public.soc_wk(u uuid, d0 date, d1 date) returns int
language sql stable security definer set search_path = public as $$
  select count(*)::int from soc_days where uid = u and score >= 60 and day between d0 and d1
$$;

-- Lundi de la semaine en cours (heure de Paris).
create or replace function public.soc_mon() returns date
language sql stable as $$ select soc_today() - ((extract(isodow from soc_today()))::int - 1) $$;

create or replace function public.soc_card(u uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'id', s.id, 'h', s.handle, 'name', s.name, 'av', s.av, 'bd', s.bd, 'crown', soc_crown(s.id),
    'ok', coalesce(t.score, 0) >= 60,
    'n',  case when s.share then t.score end,
    'pil', case when s.share then coalesce(t.pil, '{}'::jsonb) else '{}'::jsonb end,
    'streak', case when s.streak_day >= soc_today() - 1 then s.streak else 0 end,
    'week', soc_wk(s.id, soc_mon(), soc_today()),
    'lw', soc_wk(s.id, soc_mon() - 7, soc_mon() - 1),
    'seen', s.last_seen)
  from soc_users s
  left join soc_days t on t.uid = s.id and t.day = soc_today()
  where s.id = u;
$$;

create or replace function public.soc_days_val() returns trigger
language plpgsql security definer set search_path = public as $$
declare f record; w int; fw int;
begin
  if new.day = soc_today() and new.score >= 60 then
    insert into soc_valnotif (uid, day) values (new.uid, new.day) on conflict do nothing;
    if found then
      w := soc_wk(new.uid, soc_mon(), soc_today());
      for f in select l.dst from soc_links l where l.src = new.uid and l.st = 'ok' and soc_friends(new.uid, l.dst) loop
        fw := soc_wk(f.dst, soc_mon(), soc_today());
        if w = fw + 1 then
          perform soc_notify(f.dst, '😱 ' || soc_nm(new.uid) || ' vient de te passer devant',
            'Valide ta journée pour reprendre ta place au classement.');
        else
          perform soc_notify(f.dst, '✅ ' || soc_nm(new.uid) || ' a validé sa journée', 'Envoie-lui un 🔥 sur Primus, ou valide la tienne !');
        end if;
      end loop;
    end if;
    delete from soc_valnotif where day < soc_today() - 7;
  end if;
  return new;
end $$;

drop trigger if exists soc_days_val on public.soc_days;
create trigger soc_days_val after insert or update on public.soc_days
  for each row execute function public.soc_days_val();

-- Dimanche soir : « dernier jour pour passer devant ».
create or replace function public.soc_league_sunday() returns void
language plpgsql security definer set search_path = public as $$
declare u record; me int; best int; who text; nb int;
begin
  if extract(isodow from soc_today()) <> 7 then return; end if;
  for u in select id from soc_users where ep is not null and last_seen > now() - interval '7 days' loop
    me := soc_wk(u.id, soc_mon(), soc_today());
    select max(soc_wk(l.dst, soc_mon(), soc_today())), count(*) into best, nb
      from soc_links l where l.src = u.id and l.st = 'ok' and soc_friends(u.id, l.dst);
    if nb = 0 or best is null or best < me then continue; end if;
    select soc_nm(l.dst) into who from soc_links l
      where l.src = u.id and l.st = 'ok' and soc_friends(u.id, l.dst)
      order by soc_wk(l.dst, soc_mon(), soc_today()) desc limit 1;
    if best = me then
      perform soc_notify(u.id, '🏁 Égalité avec ' || who, 'Dernier jour de la semaine : valide ta journée pour finir premier.');
    elsif best = me + 1 then
      perform soc_notify(u.id, '🏁 Dernier jour pour passer devant', 'Il te manque 1 jour pour rattraper ' || who || '. Valide ta journée ce soir !');
    end if;
  end loop;
end $$;

revoke all on function public.soc_wk(uuid, date, date), public.soc_mon(), public.soc_league_sunday() from public, anon, authenticated;

select cron.unschedule('primus-ligue') where exists (select 1 from cron.job where jobname = 'primus-ligue');
-- 19 h à Paris : 18 h UTC en hiver, 17 h UTC en été. On lance aux deux heures, la fonction ne s'exécute que le dimanche.
select cron.schedule('primus-ligue', '0 17,18 * * 0', $$select public.soc_league_sunday() where (now() at time zone 'Europe/Paris')::time between '18:55' and '19:10'$$);
