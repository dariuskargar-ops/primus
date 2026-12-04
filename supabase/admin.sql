-- Primus : statistiques d'utilisation pour le tableau de bord de Darius + blocage.
-- À coller une seule fois dans Supabase : SQL Editor > New query > coller > Run.
-- AVANT de cliquer sur Run : remplace TON_EMAIL@exemple.fr (tout en bas) par ton adresse e-mail.
--
-- Ce qui est envoyé par l'appli (seulement après « J'accepte ») : un identifiant au hasard du téléphone,
-- le prénom, les piliers choisis, la note du jour et la note de chaque pilier, le temps passé (au total
-- et par onglet), le nombre d'utilisations de chaque fonction. Jamais les montants, la spiritualité ni le cycle.

-- 1. Les testeurs (une ligne par téléphone)
create table if not exists public.primus_users (
  dev        text primary key,              -- identifiant au hasard du téléphone
  name       text not null default '',
  pillars    text[] not null default '{}',
  blocked    boolean not null default false, -- true = écran « Game Over :) »
  consent_at timestamptz,
  first_seen timestamptz not null default now(),
  last_seen  timestamptz not null default now(),
  cur        text not null default '',       -- onglet ouvert au dernier signal
  sess_start timestamptz                     -- début de la session en cours
);

-- 2. Une ligne par testeur et par jour
create table if not exists public.primus_days (
  dev   text not null references public.primus_users(dev) on delete cascade,
  day   date not null,
  secs  int  not null default 0,             -- temps d'écran du jour, en secondes
  score int,                                 -- note du jour /100
  pil   jsonb not null default '{}',         -- note de chaque pilier ce jour-là
  tabs  jsonb not null default '{}',         -- secondes passées dans chaque onglet
  acts  jsonb not null default '{}',         -- nombre d'utilisations de chaque fonction
  primary key (dev, day)
);

-- 3. Qui a le droit de voir le tableau de bord (ton e-mail, ajouté tout en bas)
create table if not exists public.primus_admins (email text primary key);

alter table public.primus_users  enable row level security;
alter table public.primus_days   enable row level security;
alter table public.primus_admins enable row level security;
revoke all on public.primus_users, public.primus_days, public.primus_admins from anon, authenticated;

create or replace function public.primus_is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from primus_admins a where lower(a.email) = lower(coalesce(auth.jwt()->>'email','')));
$$;

-- Seul l'admin connecté peut lire les tableaux (les testeurs ne voient rien).
grant select on public.primus_users, public.primus_days to authenticated;
drop policy if exists primus_users_admin on public.primus_users;
create policy primus_users_admin on public.primus_users for select to authenticated using (public.primus_is_admin());
drop policy if exists primus_days_admin on public.primus_days;
create policy primus_days_admin on public.primus_days for select to authenticated using (public.primus_is_admin());

-- 4. Le signal envoyé par l'appli (toutes les 30 s quand elle est ouverte). Renvoie true si le téléphone est bloqué.
create or replace function public.primus_ping(p jsonb) returns boolean
language plpgsql security definer set search_path = public as $$
declare
  d text := left(coalesce(p->>'dev',''), 40);
  b boolean; x jsonb; dd date;
  today date := (now() at time zone 'Europe/Paris')::date;
begin
  if length(d) < 8 or length(p::text) > 60000 then return false; end if;
  if not exists (select 1 from primus_users where dev = d) and (select count(*) from primus_users) >= 300 then return false; end if;
  insert into primus_users as u (dev, name, pillars, consent_at, last_seen, cur, sess_start)
  values (d, left(coalesce(p->>'name',''), 40),
          coalesce((select array_agg(left(v, 20)) from (select jsonb_array_elements_text(coalesce(p->'pillars','[]')) v limit 10) s), '{}'),
          now(), now(), left(coalesce(p->>'cur',''), 20), now())
  on conflict (dev) do update set
    name       = case when p ? 'name' then excluded.name else u.name end,
    pillars    = case when p ? 'pillars' then excluded.pillars else u.pillars end,
    consent_at = coalesce(u.consent_at, now()),
    cur        = case when coalesce(p->>'bye','') = '1' then '' else excluded.cur end,
    sess_start = case when coalesce(p->>'bye','') = '1' then null
                      when u.sess_start is null or u.last_seen < now() - interval '2 minutes' then now()
                      else u.sess_start end,
    last_seen  = now()
  returning blocked into b;

  -- les jours (au plus 14, jamais dans le futur) : l'appli envoie ses totaux du jour, on garde le plus grand
  for x in select * from jsonb_array_elements(coalesce(p->'days','[]')) limit 14 loop
    begin dd := (x->>'d')::date; exception when others then continue; end;
    if dd > today or dd < today - 30 then continue; end if;
    insert into primus_days as t (dev, day, secs, score, pil, tabs, acts)
    values (d, dd, least(greatest(coalesce((x->>'s')::int,0),0), 86400),
            (x->>'n')::int, coalesce(x->'p','{}'), coalesce(x->'t','{}'), coalesce(x->'a','{}'))
    on conflict (dev, day) do update set
      secs  = greatest(t.secs, excluded.secs),
      score = coalesce(excluded.score, t.score),
      pil   = excluded.pil,
      tabs  = excluded.tabs,
      acts  = excluded.acts;
  end loop;
  return coalesce(b, false);
end $$;

-- 5. Bloquer / débloquer (seulement toi, une fois connecté)
create or replace function public.primus_block(dev text, b boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.primus_is_admin() then raise exception 'interdit'; end if;
  update primus_users set blocked = b where primus_users.dev = primus_block.dev;
end $$;

-- 6. Supprimer les stats d'un testeur dans Supabase (sur demande). Ne touche JAMAIS aux données dans son téléphone.
create or replace function public.primus_forget(dev text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.primus_is_admin() then raise exception 'interdit'; end if;
  delete from primus_users where primus_users.dev = primus_forget.dev;
end $$;

revoke all on function public.primus_ping(jsonb) from public;
revoke all on function public.primus_block(text, boolean) from public;
revoke all on function public.primus_forget(text) from public;
revoke all on function public.primus_is_admin() from public;
grant execute on function public.primus_ping(jsonb) to anon, authenticated;
grant execute on function public.primus_block(text, boolean) to authenticated;
grant execute on function public.primus_forget(text) to authenticated;
grant execute on function public.primus_is_admin() to authenticated;

-- 7. TON e-mail (celui avec lequel tu te connecteras au tableau de bord)
insert into public.primus_admins (email) values (lower('TON_EMAIL@exemple.fr')) on conflict do nothing;
