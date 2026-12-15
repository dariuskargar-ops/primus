-- Primus · Amis simplifiés (15/12/2026, retours des testeurs)
-- À coller une fois dans Supabase > SQL Editor > Run. Ne supprime aucune donnée.
-- 1. Chaque ami renvoie « week » : ses jours validés (60 ou plus) depuis lundi, pour le classement.
-- 2. Quand quelqu'un valide sa journée, ses amis reçoivent une notification (une seule fois par jour,
--    seulement s'ils ont activé les rappels).

create or replace function public.soc_card(u uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'id', s.id, 'h', s.handle, 'name', s.name, 'av', s.av, 'bd', s.bd, 'crown', soc_crown(s.id),
    'ok', coalesce(t.score, 0) >= 60,
    'n',  case when s.share then t.score end,
    'pil', case when s.share then coalesce(t.pil, '{}'::jsonb) else '{}'::jsonb end,
    'streak', case when s.streak_day >= soc_today() - 1 then s.streak else 0 end,
    'week', (select count(*) from soc_days w where w.uid = s.id and w.score >= 60
               and w.day between soc_today() - ((extract(isodow from soc_today()))::int - 1) and soc_today()),
    'seen', s.last_seen)
  from soc_users s
  left join soc_days t on t.uid = s.id and t.day = soc_today()
  where s.id = u;
$$;

create table if not exists public.soc_valnotif (
  uid uuid not null references public.soc_users(id) on delete cascade,
  day date not null,
  primary key (uid, day)
);
alter table public.soc_valnotif enable row level security;
revoke all on public.soc_valnotif from anon, authenticated;

create or replace function public.soc_days_val() returns trigger
language plpgsql security definer set search_path = public as $$
declare f record;
begin
  if new.day = soc_today() and new.score >= 60 then
    insert into soc_valnotif (uid, day) values (new.uid, new.day) on conflict do nothing;
    if found then
      for f in select l.dst from soc_links l where l.src = new.uid and l.st = 'ok' and soc_friends(new.uid, l.dst) loop
        perform soc_notify(f.dst, '✅ ' || soc_nm(new.uid) || ' a validé sa journée', 'Envoie-lui un 🔥 sur Primus, ou valide la tienne !');
      end loop;
    end if;
    delete from soc_valnotif where day < soc_today() - 7;
  end if;
  return new;
end $$;

drop trigger if exists soc_days_val on public.soc_days;
create trigger soc_days_val after insert or update on public.soc_days
  for each row execute function public.soc_days_val();
