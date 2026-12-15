-- Primus · Rappels des tâches de « S'organiser » (15/12/2026)
-- À coller une fois dans Supabase > SQL Editor > Run. Ne supprime aucune donnée existante.
-- Le téléphone envoie la liste de ses tâches à rappeler (heure + titre, 40 au plus, 14 jours max).
-- Toutes les 5 minutes, les rappels dus passent dans soc_push : la fonction « rappels » (déjà en place) les envoie.
-- Un rappel envoyé est effacé tout de suite.

create table if not exists public.org_rem (
  id  bigserial primary key,
  ep  text not null,
  at  timestamptz not null,
  t   text not null
);
create index if not exists org_rem_at on public.org_rem (at);
alter table public.org_rem enable row level security;
revoke all on public.org_rem from anon, authenticated;

-- Remplace la liste des rappels d'un téléphone (identifié par son abonnement aux notifications).
create or replace function public.org_rem_set(ep text, l jsonb) returns void
language plpgsql security definer set search_path = public as $$
begin
  if org_rem_set.ep is null or org_rem_set.ep !~ '^https://' or length(org_rem_set.ep) > 1000 then return; end if;
  if not exists (select 1 from push_subs s where s.endpoint = org_rem_set.ep) then return; end if;
  delete from org_rem r where r.ep = org_rem_set.ep;
  insert into org_rem (ep, at, t)
  select org_rem_set.ep, (x->>'at')::timestamptz, left(coalesce(x->>'t', ''), 60)
  from jsonb_array_elements(case when jsonb_typeof(l) = 'array' then l else '[]'::jsonb end) x
  where (x->>'at') is not null and (x->>'at')::timestamptz > now() and (x->>'at')::timestamptz < now() + interval '15 days'
  limit 40;
end $$;
revoke all on function public.org_rem_set(text, jsonb) from public;
grant execute on function public.org_rem_set(text, jsonb) to anon;

-- Passe les rappels dus dans la file d'envoi.
create or replace function public.org_rem_due() returns void
language plpgsql security definer set search_path = public as $$
begin
  with due as (delete from org_rem where at <= now() + interval '2 minutes' returning ep, t, at)
  insert into soc_push (ep, title, body)
  select ep, '⏰ ' || t, 'C''est l''heure ! Coche-la dans Primus quand c''est fait.' from due
  where at > now() - interval '1 hour';
end $$;
revoke all on function public.org_rem_due() from public, anon, authenticated;

select cron.unschedule('primus-org') where exists (select 1 from cron.job where jobname = 'primus-org');
select cron.schedule('primus-org', '*/5 * * * *', 'select public.org_rem_due()');
