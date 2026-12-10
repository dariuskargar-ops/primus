-- Primus : le réseau social (amis, réactions, « rappelle-lui », série à deux, défi d'équipe contre un boss).
-- À coller une seule fois dans Supabase : SQL Editor > New query > coller > Run.
-- On peut le recoller sans risque : rien n'est effacé.
--
-- Comment ça marche : pas d'e-mail ni de mot de passe. Le téléphone crée une clé secrète au hasard
-- (gardée dans le téléphone et dans la sauvegarde Primus). Ici, on ne garde que son empreinte.
-- L'appli ne lit jamais les tables directement : elle passe par les fonctions soc_… ci-dessous,
-- qui vérifient la clé et ne renvoient que ce qu'on a le droit de voir.
--
-- Ce qui est gardé : pseudo, prénom, avatar, badges, liste d'amis, groupes, duels, et pour chaque jour la note et la note
-- de chaque pilier. Jamais les montants d'argent, ni le cycle. La spiritualité seulement si on l'a choisi.

create extension if not exists pgcrypto with schema extensions;

-- 1. Les profils (un par téléphone)
create table if not exists public.soc_users (
  id         uuid primary key default gen_random_uuid(),
  kh         text not null unique,               -- empreinte de la clé secrète (la clé n'est jamais gardée)
  handle     text not null unique,               -- pseudo, ex. romane
  name       text not null default '',           -- prénom
  av         jsonb not null default '{}',        -- avatar {f, c}
  share      boolean not null default true,      -- montrer sa note et ses piliers à ses amis
  spi        boolean not null default false,     -- montrer la spiritualité (caché par défaut)
  streak     int not null default 0,             -- série de jours validés
  streak_day date,                               -- jour où la série a été envoyée
  ep         text,                               -- adresse des rappels du téléphone (pour « rappelle-lui »)
  created_at timestamptz not null default now(),
  last_seen  timestamptz not null default now()
);

-- 2. Une ligne par profil et par jour
create table if not exists public.soc_days (
  uid   uuid not null references public.soc_users(id) on delete cascade,
  day   date not null,
  score int  not null default 0,
  pil   jsonb not null default '{}',             -- note de chaque pilier
  primary key (uid, day)
);

-- 3. Les liens : 'ask' = demande envoyée, 'ok' = amis (une ligne dans chaque sens), 'block' = bloqué
create table if not exists public.soc_links (
  src uuid not null references public.soc_users(id) on delete cascade,
  dst uuid not null references public.soc_users(id) on delete cascade,
  st  text not null check (st in ('ask','ok','block')),
  at  timestamptz not null default now(),
  primary key (src, dst)
);

-- 4. Réactions emoji et « rappelle-lui »
create table if not exists public.soc_reacts (
  src uuid not null references public.soc_users(id) on delete cascade,
  dst uuid not null references public.soc_users(id) on delete cascade,
  day date not null,
  e   text not null,
  at  timestamptz not null default now(),
  primary key (src, dst, day, e)
);
create table if not exists public.soc_nudges (
  src uuid not null references public.soc_users(id) on delete cascade,
  dst uuid not null references public.soc_users(id) on delete cascade,
  day date not null,
  at  timestamptz not null default now(),
  primary key (src, dst, day)
);

-- 5. Notifications à envoyer (lues par la fonction « rappels », toutes les 5 minutes)
create table if not exists public.soc_push (
  id    bigserial primary key,
  ep    text not null,
  title text not null,
  body  text not null,
  at    timestamptz not null default now()
);

-- 6. Groupes (défi d'équipe)
create table if not exists public.soc_groups (
  id         uuid primary key default gen_random_uuid(),
  name       text not null,
  code       text not null unique,               -- code d'invitation, ex. K7P2QX
  owner      uuid references public.soc_users(id) on delete set null,
  created_at timestamptz not null default now()
);
create table if not exists public.soc_members (
  gid uuid not null references public.soc_groups(id) on delete cascade,
  uid uuid not null references public.soc_users(id) on delete cascade,
  at  timestamptz not null default now(),
  primary key (gid, uid)
);

create table if not exists public.soc_ginv (          -- invitations dans un groupe, envoyées dans Primus
  gid uuid not null references public.soc_groups(id) on delete cascade,
  uid uuid not null references public.soc_users(id) on delete cascade,
  by  uuid references public.soc_users(id) on delete cascade,
  at  timestamptz not null default now(),
  primary key (gid, uid)
);

create table if not exists public.soc_duels (         -- duel d'une semaine entre deux amis
  id  bigserial primary key,
  a   uuid not null references public.soc_users(id) on delete cascade,   -- celui qui défie
  b   uuid not null references public.soc_users(id) on delete cascade,   -- celui qui est défié
  st  text not null default 'ask' check (st in ('ask','ok')),
  d0  date,                                                             -- 1er jour du duel (jour où il est accepté)
  at  timestamptz not null default now()
);

-- Ajouts de la mise à jour « récompenses » (sans rien effacer)
alter table public.soc_users add column if not exists bd jsonb not null default '[]';   -- badges gagnés, visibles par les amis
alter table public.soc_days  add column if not exists va timestamptz;                    -- moment où la journée a été validée (pour le coup final)

-- Personne ne lit ni ne modifie ces tables directement depuis l'appli.
alter table public.soc_users   enable row level security;
alter table public.soc_days    enable row level security;
alter table public.soc_links   enable row level security;
alter table public.soc_reacts  enable row level security;
alter table public.soc_nudges  enable row level security;
alter table public.soc_push    enable row level security;
alter table public.soc_groups  enable row level security;
alter table public.soc_members enable row level security;
alter table public.soc_ginv    enable row level security;
alter table public.soc_duels   enable row level security;
revoke all on public.soc_users, public.soc_days, public.soc_links, public.soc_reacts, public.soc_nudges,
              public.soc_push, public.soc_groups, public.soc_members, public.soc_ginv, public.soc_duels from anon, authenticated;

-- ---------- outils internes ----------
create or replace function public.soc_today() returns date
language sql stable as $$ select (now() at time zone 'Europe/Paris')::date $$;

-- Retrouve le profil à partir de la clé du téléphone (ou refuse).
create or replace function public.soc_me(k text) returns uuid
language plpgsql stable security definer set search_path = public, extensions as $$
declare i uuid;
begin
  if length(coalesce(k,'')) < 32 or length(k) > 128 then raise exception 'soc:nokey'; end if;
  select id into i from soc_users where kh = encode(digest(k, 'sha256'), 'hex');
  if i is null then raise exception 'soc:nokey'; end if;
  return i;
end $$;

-- Avatar envoyé par l'appli : forme, couleur, aura (récompense) et Gardien choisi, rien d'autre.
create or replace function public.soc_av(j jsonb) returns jsonb
language sql immutable as $$
  select case when jsonb_typeof(j) = 'object' then jsonb_strip_nulls(jsonb_build_object('f', left(j->>'f', 20),
    'c', case when j->>'c' ~ '^[0-9]{1,2}$' then (j->>'c')::int end, 'a', left(j->>'a', 12),
    'g', case when j->>'g' in ('onyx', 'nacre', 'prisme') then j->>'g' end)) else '{}'::jsonb end
$$;

-- Prépare une notification pour quelqu'un (s'il a activé les rappels). Envoyée dans les 5 minutes.
create or replace function public.soc_notify(u uuid, t text, b text) returns void
language plpgsql security definer set search_path = public as $$
declare e text;
begin
  select ep into e from soc_users where id = u;
  if e is not null then insert into soc_push (ep, title, body) values (e, t, b); end if;
end $$;

-- Prénom (ou pseudo) à afficher dans une notification.
create or replace function public.soc_nm(u uuid) returns text
language sql stable security definer set search_path = public as $$
  select coalesce(nullif(name, ''), '@' || handle) from soc_users where id = u
$$;

-- Duel : nombre de jours validés de u pendant le duel.
create or replace function public.soc_dn(u uuid, d0 date) returns int
language sql stable security definer set search_path = public as $$
  select count(*)::int from soc_days where uid = u and day between d0 and least(d0 + 6, soc_today()) and score >= 60
$$;

-- Couronne : u a gagné un duel terminé il y a moins de 7 jours.
create or replace function public.soc_crown(u uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from soc_duels x where x.st = 'ok' and soc_today() between x.d0 + 7 and x.d0 + 13 and u in (x.a, x.b)
                 and soc_dn(u, x.d0) > soc_dn(case when u = x.a then x.b else x.a end, x.d0))
$$;

create or replace function public.soc_friends(a uuid, b uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from soc_links where src = a and dst = b and st = 'ok')
     and exists (select 1 from soc_links where src = b and dst = a and st = 'ok');
$$;

-- Série à deux : jours d'affilée où les deux ont validé (note de 60 ou plus).
-- Aujourd'hui compte si les deux ont déjà validé ; sinon on part d'hier.
create or replace function public.soc_duo(a uuid, b uuid) returns int
language plpgsql stable security definer set search_path = public as $$
declare d date := soc_today(); n int := 0;
begin
  if not (exists (select 1 from soc_days where uid = a and day = d and score >= 60)
      and exists (select 1 from soc_days where uid = b and day = d and score >= 60)) then
    d := d - 1;
  end if;
  while n < 400
    and exists (select 1 from soc_days where uid = a and day = d and score >= 60)
    and exists (select 1 from soc_days where uid = b and day = d and score >= 60) loop
    n := n + 1; d := d - 1;
  end loop;
  return n;
end $$;

-- Ce qu'on montre d'un profil à quelqu'un d'autre.
create or replace function public.soc_card(u uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'id', s.id, 'h', s.handle, 'name', s.name, 'av', s.av, 'bd', s.bd, 'crown', soc_crown(s.id),
    'ok', coalesce(t.score, 0) >= 60,
    'n',  case when s.share then t.score end,
    'pil', case when s.share then coalesce(t.pil, '{}'::jsonb) else '{}'::jsonb end,
    'streak', case when s.streak_day >= soc_today() - 1 then s.streak else 0 end,
    'seen', s.last_seen)
  from soc_users s
  left join soc_days t on t.uid = s.id and t.day = soc_today()
  where s.id = u;
$$;

-- Boss de la semaine (même boss pour tous, remis à zéro le lundi).
create or replace function public.soc_boss(gid uuid, wk date) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  -- les boss, tous sur le thème de la procrastination et de la flemme
  names text[] := array['La Flemme','La Procrastination','Monsieur « Je le ferai demain »','Le Scroll Infini',
                        'Le Canapé Magnétique','Le Snooze','L''Excuse Parfaite','La Grasse Mat'''];
  emo   text[] := array['🦥','👾','⏳','📱','🛋️','⏰','🙄','😴'];
  taunt text[] := array['« Allez, une petite sieste et on verra… »','« Pourquoi aujourd''hui ? Demain, c''est mieux. »',
                        '« Lundi, promis, tu commences. »','« Encore une vidéo, juste une. »','« Reste assis, t''es bien là. »',
                        '« 5 minutes de plus… puis 5 autres. »','« T''as une bonne raison de pas le faire. »','« Midi, c''est encore le matin. »'];
  i int := (((wk - date '2026-11-30') / 7) % 8 + 8) % 8 + 1;
  m int; dmg int; hp int; fin uuid;
begin
  select count(*) into m from soc_members where soc_members.gid = soc_boss.gid;
  hp := greatest(m, 1) * 4;
  select count(*) into dmg from soc_days d join soc_members x on x.uid = d.uid and x.gid = soc_boss.gid
    where d.day between wk and least(wk + 6, soc_today()) and d.score >= 60;
  if dmg >= hp then  -- le coup final : la journée validée qui a fait tomber le boss
    select d.uid into fin from soc_days d join soc_members x on x.uid = d.uid and x.gid = soc_boss.gid
      where d.day between wk and least(wk + 6, soc_today()) and d.score >= 60
      order by d.day, coalesce(d.va, d.day + time '23:59'), d.uid offset hp - 1 limit 1;
  end if;
  return jsonb_build_object('i', i, 'name', names[i], 'e', emo[i], 't', taunt[i], 'hp', hp, 'dmg', dmg, 'wk', wk,
    'fin', fin, 'finn', case when fin is not null then soc_nm(fin) end);
end $$;

-- ---------- fonctions appelées par l'appli ----------

-- Créer son profil. Renvoie 'ok', 'pris' (pseudo déjà utilisé), 'invalide' ou 'plein'.
create or replace function public.soc_join(p jsonb) returns text
language plpgsql security definer set search_path = public, extensions as $$
declare k text := coalesce(p->>'key',''); h text := lower(ltrim(trim(coalesce(p->>'h','')), '@'));
begin
  if length(k) < 32 or length(k) > 128 or h !~ '^[a-z0-9_.]{3,20}$' then return 'invalide'; end if;
  if exists (select 1 from soc_users where kh = encode(digest(k, 'sha256'), 'hex')) then return 'ok'; end if;
  if exists (select 1 from soc_users where handle = h) then return 'pris'; end if;
  if (select count(*) from soc_users) >= 1000 then return 'plein'; end if;
  insert into soc_users (kh, handle, name, av)
  values (encode(digest(k, 'sha256'), 'hex'), h, left(coalesce(p->>'name',''), 30),
          soc_av(p->'av'));
  return 'ok';
exception when unique_violation then return 'pris';
end $$;

-- Envoie sa journée et récupère tout ce qu'il faut pour l'onglet Amis.
create or replace function public.soc_sync(k text, p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  me uuid := soc_me(k); u soc_users; x jsonb; dd date; pl jsonb;
  today date := soc_today(); wk date; out jsonb;
begin
  wk := today - ((extract(isodow from today))::int - 1);
  update soc_users set
    name   = case when p ? 'name' then left(coalesce(p->>'name',''), 30) else name end,
    av     = case when jsonb_typeof(p->'av') = 'object' then soc_av(p->'av') else av end,
    bd     = case when jsonb_typeof(p->'bd') = 'array' then coalesce((select jsonb_agg(distinct v) from jsonb_array_elements_text(p->'bd') v
               where v in ('ami1','ami5','fidele','tot','encou','grace','chasseur','duo7','duo30','duo100','boss1','duel')), '[]'::jsonb) else bd end,
    share  = case when p ? 'share' then (p->>'share')::boolean else share end,
    spi    = case when p ? 'spi' then (p->>'spi')::boolean else spi end,
    streak = case when p ? 'streak' then least(greatest(coalesce((p->>'streak')::int, 0), 0), 5000) else streak end,
    streak_day = case when p ? 'streak' then today else streak_day end,
    ep     = case when p ? 'ep' then nullif(left(case when p->>'ep' ~ '^https://' then p->>'ep' else '' end, 1000), '') else ep end,
    last_seen = now()
  where id = me returning * into u;

  -- les jours : au plus 40, jamais dans le futur ; la spiritualité seulement si elle est partagée
  for x in select * from jsonb_array_elements(coalesce(p->'days','[]'::jsonb)) limit 40 loop
    begin
    dd := (x->>'d')::date;
    if dd > today or dd < today - 40 then continue; end if;
    pl := '{}'::jsonb;
    if jsonb_typeof(x->'p') = 'object' then
      select coalesce(jsonb_object_agg(left(key, 20), least(greatest(round(value::text::numeric)::int, 0), 100)), '{}'::jsonb) into pl
      from (select key, value from jsonb_each(x->'p')
            where jsonb_typeof(value) = 'number' and key <> 'argent_montant' and key <> 'cycle'
              and (u.spi or key <> 'spiritualite') limit 12) s;
    end if;
    insert into soc_days as t (uid, day, score, pil, va)
    values (me, dd, least(greatest(coalesce(round((x->>'n')::numeric)::int, 0), 0), 100), pl,
            case when (x->>'n')::numeric >= 60 then now() end)
    on conflict (uid, day) do update set score = excluded.score, pil = excluded.pil,
      va = case when excluded.score >= 60 then coalesce(t.va, now()) end;
    exception when others then continue;  -- une ligne mal formée est ignorée
    end;
  end loop;
  if not u.spi then update soc_days set pil = pil - 'spiritualite' where uid = me and pil ? 'spiritualite'; end if;

  -- ménage
  delete from soc_days where uid = me and day < today - 60;
  delete from soc_reacts where day < today - 7;
  delete from soc_nudges where day < today - 7;
  delete from soc_push where at < now() - interval '1 day';
  delete from soc_users where last_seen < now() - interval '90 days';  -- profils abandonnés depuis 3 mois : le pseudo redevient libre
  delete from soc_groups g where not exists (select 1 from soc_members m where m.gid = g.id);
  delete from soc_duels where (st = 'ask' and at < now() - interval '7 days') or d0 < today - 30;

  select jsonb_build_object(
    'me', jsonb_build_object('id', u.id, 'h', u.handle, 'share', u.share, 'spi', u.spi, 'crown', soc_crown(me)),
    'friends', coalesce((
      select jsonb_agg(soc_card(f.dst) || jsonb_build_object(
               'duo', soc_duo(me, f.dst),
               'mine', coalesce((select jsonb_agg(r.e) from soc_reacts r where r.src = me and r.dst = f.dst and r.day = today), '[]'::jsonb),
               'nudged', exists (select 1 from soc_nudges n where n.src = me and n.dst = f.dst and n.day = today),
               'duel', (select jsonb_build_object('id', x.id, 'st', x.st, 'mine', x.a = me, 'd0', x.d0,
                          'end', x.d0 + 6, 'done', x.d0 + 6 < today, 'me', case when x.d0 is not null then soc_dn(me, x.d0) end,
                          'him', case when x.d0 is not null then soc_dn(f.dst, x.d0) end)
                        from soc_duels x where ((x.a = me and x.b = f.dst) or (x.a = f.dst and x.b = me))
                          and (x.st = 'ask' or x.d0 + 13 >= today) order by x.id desc limit 1))
             order by (select coalesce(d.score, -1) from soc_users s left join soc_days d on d.uid = s.id and d.day = today where s.id = f.dst) desc)
      from soc_links f where f.src = me and f.st = 'ok' and soc_friends(me, f.dst)), '[]'::jsonb),
    'asks_in', coalesce((
      select jsonb_agg(jsonb_build_object('id', s.id, 'h', s.handle, 'name', s.name, 'av', s.av) order by l.at)
      from soc_links l join soc_users s on s.id = l.src
      where l.dst = me and l.st = 'ask'
        and not exists (select 1 from soc_links b where b.src = me and b.dst = l.src)), '[]'::jsonb),
    'asks_out', coalesce((
      select jsonb_agg(jsonb_build_object('id', s.id, 'h', s.handle) order by l.at)
      from soc_links l join soc_users s on s.id = l.dst
      where l.src = me and l.st = 'ask'), '[]'::jsonb),
    'got', coalesce((
      select jsonb_agg(jsonb_build_object('name', s.name, 'h', s.handle, 'e', r.e, 'day', r.day) order by r.at desc)
      from soc_reacts r join soc_users s on s.id = r.src
      where r.dst = me and r.day >= today - 1 and soc_friends(me, r.src)), '[]'::jsonb),
    'nudges', coalesce((
      select jsonb_agg(jsonb_build_object('name', s.name, 'h', s.handle) order by n.at)
      from soc_nudges n join soc_users s on s.id = n.src
      where n.dst = me and n.day = today and soc_friends(me, n.src)), '[]'::jsonb),
    'ginv', coalesce((
      select jsonb_agg(jsonb_build_object('id', g.id, 'name', g.name, 'by', coalesce(nullif(s.name, ''), '@' || s.handle)) order by i.at)
      from soc_ginv i join soc_groups g on g.id = i.gid left join soc_users s on s.id = i.by
      where i.uid = me), '[]'::jsonb),
    'groups', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', g.id, 'name', g.name, 'code', g.code, 'owner', g.owner = me,
               'boss', soc_boss(g.id, wk),
               'last', soc_boss(g.id, wk - 7),
               -- la vitrine : les boss battus depuis la création du groupe (cette semaine comprise)
               'tro', coalesce((select jsonb_agg(b->'i' order by n desc) from (
                        select n, soc_boss(g.id, wk - 7 * n) b from generate_series(0, 52) n
                        where wk - 7 * n >= (g.created_at at time zone 'Europe/Paris')::date - 6) w
                        where (b->>'dmg')::int >= (b->>'hp')::int), '[]'::jsonb),
               'members', (
                 select jsonb_agg(soc_card(m2.uid) || jsonb_build_object(
                          'week', (select count(*) from soc_days d where d.uid = m2.uid and d.day between wk and today and d.score >= 60),
                          'me', m2.uid = me)
                        order by (select count(*) from soc_days d where d.uid = m2.uid and d.day between wk and today and d.score >= 60) desc,
                                 (select coalesce(avg(d.score), 0) from soc_days d where d.uid = m2.uid and d.day between wk and today) desc)
                 from soc_members m2 where m2.gid = g.id))
             order by m.at)
      from soc_members m join soc_groups g on g.id = m.gid where m.uid = me), '[]'::jsonb)
  ) into out;
  return out;
end $$;

-- Demander quelqu'un en ami avec son pseudo. Renvoie 'ok', 'amis' (déjà amis ou accepté direct), 'introuvable', 'toi' ou 'trop'.
create or replace function public.soc_ask(k text, h text) returns text
language plpgsql security definer set search_path = public as $$
declare me uuid := soc_me(k); o uuid;
begin
  select id into o from soc_users where handle = lower(ltrim(trim(coalesce(h,'')), '@'));
  if o is null then return 'introuvable'; end if;
  if o = me then return 'toi'; end if;
  if exists (select 1 from soc_links where (src = o and dst = me or src = me and dst = o) and st = 'block') then return 'introuvable'; end if;
  if soc_friends(me, o) then return 'amis'; end if;
  if (select count(*) from soc_links where src = me and st = 'ask' and at > now() - interval '1 day') >= 20 then return 'trop'; end if;
  if (select count(*) from soc_links where src = me and st = 'ok') >= 100 then return 'trop'; end if;
  -- l'autre m'avait déjà demandé : on devient amis tout de suite
  if exists (select 1 from soc_links where src = o and dst = me and st = 'ask') then
    update soc_links set st = 'ok', at = now() where src = o and dst = me;
    insert into soc_links (src, dst, st) values (me, o, 'ok') on conflict (src, dst) do update set st = 'ok', at = now();
    perform soc_notify(o, 'Vous êtes amis 🎉', soc_nm(me) || ' a accepté ta demande sur Primus');
    return 'amis';
  end if;
  insert into soc_links (src, dst, st) values (me, o, 'ask') on conflict (src, dst) do nothing;
  if found then  -- notification seulement pour une nouvelle demande
    perform soc_notify(o, 'Nouvelle demande d''ami 👥', soc_nm(me) || ' veut être ton ami sur Primus. Ouvre l''onglet Amis pour accepter.');
  end if;
  return 'ok';
end $$;

-- Accepter (yes = true) ou refuser une demande.
create or replace function public.soc_answer(k text, o uuid, yes boolean) returns void
language plpgsql security definer set search_path = public as $$
declare me uuid := soc_me(k);
begin
  if not exists (select 1 from soc_links where src = o and dst = me and st = 'ask') then return; end if;
  if yes then
    update soc_links set st = 'ok', at = now() where src = o and dst = me;
    insert into soc_links (src, dst, st) values (me, o, 'ok') on conflict (src, dst) do update set st = 'ok', at = now();
    perform soc_notify(o, 'Vous êtes amis 🎉', soc_nm(me) || ' a accepté ta demande sur Primus');
  else
    delete from soc_links where src = o and dst = me;
  end if;
end $$;

-- Retirer un ami ou annuler une demande (block = true : il ne pourra plus te demander).
create or replace function public.soc_unfriend(k text, o uuid, block boolean) returns void
language plpgsql security definer set search_path = public as $$
declare me uuid := soc_me(k);
begin
  delete from soc_links where (src = me and dst = o) or (src = o and dst = me);
  if block then insert into soc_links (src, dst, st) values (me, o, 'block'); end if;
end $$;

-- Réaction emoji sur la journée d'un ami (on retouche pour l'enlever). Renvoie true si elle est mise.
create or replace function public.soc_react(k text, o uuid, e text) returns boolean
language plpgsql security definer set search_path = public as $$
declare me uuid := soc_me(k); d date := soc_today();
begin
  if e not in ('🔥','👏','💪','❤️') or not soc_friends(me, o) then return false; end if;
  if exists (select 1 from soc_reacts where src = me and dst = o and day = d and soc_reacts.e = soc_react.e) then
    delete from soc_reacts where src = me and dst = o and day = d and soc_reacts.e = soc_react.e;
    return false;
  end if;
  insert into soc_reacts (src, dst, day, e) values (me, o, d, e);
  return true;
end $$;

-- « Rappelle-lui » : une fois par jour et par ami. Envoie une notification si l'ami a activé les rappels
-- (au plus une notification de ce type par jour pour lui).
create or replace function public.soc_nudge(k text, o uuid) returns text
language plpgsql security definer set search_path = public as $$
declare me uuid := soc_me(k); d date := soc_today(); nm text; ep text; duo int;
begin
  if not soc_friends(me, o) then return 'non'; end if;
  if exists (select 1 from soc_days where uid = o and day = d and score >= 60) then return 'fait'; end if;
  if exists (select 1 from soc_nudges where src = me and dst = o and day = d) then return 'deja'; end if;
  insert into soc_nudges (src, dst, day) values (me, o, d);
  nm := soc_nm(me);
  select soc_users.ep into ep from soc_users where id = o;
  if ep is not null and (select count(*) from soc_nudges where dst = o and day = d) = 1 then
    duo := soc_duo(me, o);
    insert into soc_push (ep, title, body) values (ep, nm || ' pense à toi 👋',
      case when duo > 0 then 'Votre série à deux : ' || duo || ' jour' || case when duo > 1 then 's' else '' end || '. Valide ta journée pour la garder 🔥'
           else 'Valide ta journée sur Primus aujourd’hui 💪' end);
  end if;
  return 'ok';
end $$;

-- Groupes : créer (renvoie le code), rejoindre avec un code, quitter.
create or replace function public.soc_group_new(k text, nm text) returns text
language plpgsql security definer set search_path = public as $$
declare me uuid := soc_me(k); c text; g uuid; i int := 0;
begin
  nm := left(trim(coalesce(nm,'')), 30);
  if length(nm) < 2 then return 'invalide'; end if;
  if (select count(*) from soc_members where uid = me) >= 5 then return 'trop'; end if;
  loop
    c := (select string_agg(substr('ABCDEFGHJKLMNPQRSTUVWXYZ23456789', 1 + floor(random() * 32)::int, 1), '') from generate_series(1, 6));
    exit when not exists (select 1 from soc_groups where code = c);
    i := i + 1; if i > 20 then return 'erreur'; end if;
  end loop;
  insert into soc_groups (name, code, owner) values (nm, c, me) returning id into g;
  insert into soc_members (gid, uid) values (g, me);
  return c;
end $$;

create or replace function public.soc_group_join(k text, c text) returns text
language plpgsql security definer set search_path = public as $$
declare me uuid := soc_me(k); g uuid;
begin
  select id into g from soc_groups where code = upper(trim(coalesce(c,'')));
  if g is null then return 'introuvable'; end if;
  if exists (select 1 from soc_members where gid = g and uid = me) then return 'ok'; end if;
  if (select count(*) from soc_members where uid = me) >= 5 then return 'trop'; end if;
  if (select count(*) from soc_members where gid = g) >= 10 then return 'plein'; end if;
  insert into soc_members (gid, uid) values (g, me);
  return 'ok';
end $$;

create or replace function public.soc_group_leave(k text, g uuid) returns void
language plpgsql security definer set search_path = public as $$
declare me uuid := soc_me(k);
begin
  delete from soc_members where gid = g and uid = me;
  delete from soc_groups where id = g and not exists (select 1 from soc_members where gid = g);
end $$;

-- Inviter un ami dans un de ses groupes (il accepte dans Primus). Renvoie 'ok', 'deja', 'plein' ou 'non'.
create or replace function public.soc_group_invite(k text, g uuid, o uuid) returns text
language plpgsql security definer set search_path = public as $$
declare me uuid := soc_me(k);
begin
  if not exists (select 1 from soc_members where gid = g and uid = me) or not soc_friends(me, o) then return 'non'; end if;
  if exists (select 1 from soc_members where gid = g and uid = o) then return 'deja'; end if;
  if (select count(*) from soc_members where gid = g) >= 10 then return 'plein'; end if;
  insert into soc_ginv (gid, uid, by) values (g, o, me) on conflict (gid, uid) do nothing;
  if found then
    perform soc_notify(o, 'Invitation dans un groupe 🛡️', soc_nm(me) || ' t''invite dans « ' || (select name from soc_groups where id = g) || ' » pour combattre la flemme ensemble.');
  end if;
  return 'ok';
end $$;

-- Répondre à une invitation dans un groupe. Renvoie 'ok', 'non' (refusée ou disparue), 'trop' ou 'plein'.
create or replace function public.soc_ginv_answer(k text, g uuid, yes boolean) returns text
language plpgsql security definer set search_path = public as $$
declare me uuid := soc_me(k);
begin
  if not exists (select 1 from soc_ginv where gid = g and uid = me) then return 'non'; end if;
  delete from soc_ginv where gid = g and uid = me;
  if not yes then return 'non'; end if;
  if exists (select 1 from soc_members where gid = g and uid = me) then return 'ok'; end if;
  if (select count(*) from soc_members where uid = me) >= 5 then return 'trop'; end if;
  if (select count(*) from soc_members where gid = g) >= 10 then return 'plein'; end if;
  insert into soc_members (gid, uid) values (g, me);
  return 'ok';
end $$;

-- Duel d'une semaine : défier un ami. Renvoie 'ok', 'deja' (un duel est déjà en cours) ou 'non'.
create or replace function public.soc_duel(k text, o uuid) returns text
language plpgsql security definer set search_path = public as $$
declare me uuid := soc_me(k); d date := soc_today();
begin
  if not soc_friends(me, o) then return 'non'; end if;
  if exists (select 1 from soc_duels x where ((x.a = me and x.b = o) or (x.a = o and x.b = me))
             and (x.st = 'ask' or x.d0 + 6 >= d)) then return 'deja'; end if;
  insert into soc_duels (a, b) values (me, o);
  perform soc_notify(o, 'Duel lancé ⚔️', soc_nm(me) || ' te défie : qui validera le plus de jours cette semaine ?');
  return 'ok';
end $$;

-- Accepter (le duel commence aujourd'hui, pour 7 jours) ou refuser un duel.
create or replace function public.soc_duel_answer(k text, i bigint, yes boolean) returns text
language plpgsql security definer set search_path = public as $$
declare me uuid := soc_me(k); x soc_duels;
begin
  select * into x from soc_duels where id = i and b = me and st = 'ask';
  if x.id is null then return 'non'; end if;
  if not yes then delete from soc_duels where id = i; return 'non'; end if;
  update soc_duels set st = 'ok', d0 = soc_today() where id = i;
  perform soc_notify(x.a, 'Duel accepté ⚔️', soc_nm(me) || ' relève ton défi. 7 jours, que le meilleur gagne !');
  return 'ok';
end $$;

-- Changer de pseudo (amis et groupes gardés). Renvoie 'ok', 'pris' ou 'invalide'.
create or replace function public.soc_rename(k text, h text) returns text
language plpgsql security definer set search_path = public as $$
declare me uuid := soc_me(k);
begin
  h := lower(ltrim(trim(coalesce(h,'')), '@'));
  if h !~ '^[a-z0-9_.]{3,20}$' then return 'invalide'; end if;
  if exists (select 1 from soc_users where handle = h and id <> me) then return 'pris'; end if;
  update soc_users set handle = h where id = me;
  return 'ok';
exception when unique_violation then return 'pris';
end $$;

-- Pour la page admin de Darius (connecté) : la liste des profils, et supprimer un profil (pseudo choquant…).
create or replace function public.soc_admin_list() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.primus_is_admin() then raise exception 'interdit'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id', u.id, 'h', u.handle, 'name', u.name, 'seen', u.last_seen, 'created', u.created_at,
    'friends', (select count(*) from soc_links l where l.src = u.id and l.st = 'ok'),
    'groups', (select count(*) from soc_members m where m.uid = u.id)) order by u.last_seen desc) from soc_users u), '[]'::jsonb);
end $$;

create or replace function public.soc_admin_delete(id uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.primus_is_admin() then raise exception 'interdit'; end if;
  delete from soc_users where soc_users.id = soc_admin_delete.id;
  delete from soc_groups g where not exists (select 1 from soc_members m where m.gid = g.id);
end $$;

-- Supprimer son profil : tout est effacé ici, définitivement (amis, réactions, groupes, jours).
create or replace function public.soc_delete(k text) returns void
language plpgsql security definer set search_path = public as $$
declare me uuid := soc_me(k);
begin
  delete from soc_users where id = me;
  delete from soc_groups g where not exists (select 1 from soc_members m where m.gid = g.id);
end $$;

-- Droits : l'appli ne peut appeler que les fonctions ci-dessous.
revoke all on function public.soc_today(), public.soc_me(text), public.soc_friends(uuid, uuid), public.soc_duo(uuid, uuid),
  public.soc_card(uuid), public.soc_boss(uuid, date), public.soc_av(jsonb), public.soc_notify(uuid, text, text),
  public.soc_nm(uuid), public.soc_dn(uuid, date), public.soc_crown(uuid) from public, anon, authenticated;
revoke all on function public.soc_join(jsonb), public.soc_sync(text, jsonb), public.soc_ask(text, text),
  public.soc_answer(text, uuid, boolean), public.soc_unfriend(text, uuid, boolean), public.soc_react(text, uuid, text),
  public.soc_nudge(text, uuid), public.soc_group_new(text, text), public.soc_group_join(text, text),
  public.soc_group_leave(text, uuid), public.soc_delete(text), public.soc_group_invite(text, uuid, uuid),
  public.soc_ginv_answer(text, uuid, boolean), public.soc_rename(text, text), public.soc_admin_list(), public.soc_admin_delete(uuid),
  public.soc_duel(text, uuid), public.soc_duel_answer(text, bigint, boolean) from public;
grant execute on function public.soc_join(jsonb), public.soc_sync(text, jsonb), public.soc_ask(text, text),
  public.soc_answer(text, uuid, boolean), public.soc_unfriend(text, uuid, boolean), public.soc_react(text, uuid, text),
  public.soc_nudge(text, uuid), public.soc_group_new(text, text), public.soc_group_join(text, text),
  public.soc_group_leave(text, uuid), public.soc_delete(text), public.soc_group_invite(text, uuid, uuid),
  public.soc_ginv_answer(text, uuid, boolean), public.soc_rename(text, text),
  public.soc_duel(text, uuid), public.soc_duel_answer(text, bigint, boolean) to anon, authenticated;
grant execute on function public.soc_admin_list(), public.soc_admin_delete(uuid) to authenticated;
grant select, delete on public.soc_push to service_role;
grant usage, select on sequence public.soc_push_id_seq to service_role;
