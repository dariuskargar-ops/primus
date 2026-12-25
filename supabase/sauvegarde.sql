-- Primus : la sauvegarde en ligne (un compte par personne : on retrouve ses données sur un autre appareil).
-- À coller une seule fois dans Supabase : SQL Editor > New query > coller > Run.
-- On peut le recoller sans risque : rien n'est effacé.
--
-- Le compte (e-mail et mot de passe) est géré par Supabase Auth, qui ne garde jamais le mot de passe lisible.
-- d    = les données de l'appli, lisibles ici : lecture, organisation, notes du jour…
--        Santé (sport, sommeil, cuisine, cycle) et Spiritualité : chacune seulement avec son accord, donné à part. d.accords garde ces choix et leur date.
-- priv = Argent, Spiritualité et cycle, verrouillés sur l'appareil AVANT l'envoi : illisibles ici, même pour Darius.
-- cle  = la clé qui ouvre priv, elle-même verrouillée avec le mot de passe de la personne. kid = son empreinte.
-- L'appli ne lit jamais la table directement : elle passe par les fonctions ci-dessous, chacun ne voit que sa ligne.

create table if not exists public.sauv (
  uid        uuid primary key references auth.users(id) on delete cascade,
  rev        bigint not null default 1,          -- numéro de version, +1 à chaque enregistrement
  d          text not null,
  priv       text,
  kid        text,
  cle        text,
  nom        text not null default '',           -- type d'appareil : iPhone, Ordinateur…
  qui        text not null default '',           -- identifiant au hasard de l'appareil qui a écrit en dernier
  at         timestamptz not null default now(),
  prev_d     text,                               -- la version d'avant (la veille, ou celle d'un autre appareil)
  prev_priv  text,
  prev_kid   text,
  prev_at    timestamptz
);
create index if not exists sauv_at on public.sauv (at);
alter table public.sauv enable row level security;
revoke all on public.sauv from anon, authenticated;

create or replace function public.sauv_moi() returns uuid
language plpgsql stable set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'sauv:connexion'; end if;
  return auth.uid();
end $$;

-- Enregistrer. base = la version que cet appareil connaît (0 = première fois).
-- priv null = cet appareil n'a pas la clé : on garde ce qui est déjà là. cle non null = nouvelle clé choisie par la personne.
-- oubli = un accord vient d'être retiré : la version d'avant est effacée aussi.
-- Réponses : {ok, rev, at} · {conflit, nom, at} (un autre appareil a écrit depuis : rien n'est remplacé)
--            {verrou} (la clé a changé sur un autre appareil) · {pleine} (plus de place)
create or replace function public.sauv_put(base bigint, d text, priv text, kid text, cle text, nom text, qui text, force boolean default false, oubli boolean default false)
returns jsonb language plpgsql security definer set search_path = public as $$
declare me uuid := sauv_moi(); s sauv%rowtype; q text := left(coalesce(sauv_put.qui, ''), 40); garde boolean;
begin
  if length(coalesce(sauv_put.d, '')) not between 20 and 1500000 or length(coalesce(sauv_put.priv, '')) > 1500000
     or length(coalesce(sauv_put.cle, '')) > 400 or length(coalesce(sauv_put.kid, '')) > 64 then raise exception 'sauv:taille'; end if;
  if length(q) < 8 then raise exception 'sauv:qui'; end if;
  if (sauv_put.priv is null) <> (sauv_put.kid is null) then raise exception 'sauv:kid'; end if;
  select * into s from sauv where uid = me for update;
  if not found then
    if sauv_put.kid is not null and sauv_put.cle is null then return jsonb_build_object('verrou', true); end if;
    -- la base gratuite fait 500 Mo pour tout Primus : on s'arrête avant de gêner le reste
    if pg_total_relation_size('public.sauv') > 300000000 then return jsonb_build_object('pleine', true); end if;
    insert into sauv (uid, d, priv, kid, cle, nom, qui)
      values (me, sauv_put.d, sauv_put.priv, sauv_put.kid, sauv_put.cle, left(coalesce(sauv_put.nom, ''), 20), q) returning * into s;
    return jsonb_build_object('ok', true, 'rev', s.rev, 'at', s.at);
  end if;
  -- même appareil que la dernière fois : jamais un conflit (la réponse précédente a pu se perdre en route)
  if s.rev is distinct from base and s.qui <> q and not coalesce(force, false) then
    return jsonb_build_object('conflit', true, 'nom', s.nom, 'at', s.at);
  end if;
  if sauv_put.kid is not null and s.kid is not null and s.kid <> sauv_put.kid and sauv_put.cle is null then
    return jsonb_build_object('verrou', true);
  end if;
  garde := s.qui <> q or s.at::date < now()::date or s.kid is distinct from coalesce(sauv_put.kid, s.kid);
  update sauv set
    prev_d    = case when garde then s.d    else sauv.prev_d end,
    prev_priv = case when garde then s.priv else sauv.prev_priv end,
    prev_kid  = case when garde then s.kid  else sauv.prev_kid end,
    prev_at   = case when garde then s.at   else sauv.prev_at end,
    d = sauv_put.d, priv = coalesce(sauv_put.priv, s.priv), kid = coalesce(sauv_put.kid, s.kid), cle = coalesce(sauv_put.cle, s.cle),
    nom = left(coalesce(sauv_put.nom, ''), 20), qui = q, at = now(), rev = s.rev + 1
    where uid = me returning * into s;
  if coalesce(sauv_put.oubli, false) then
    update sauv set prev_d = null, prev_priv = null, prev_kid = null, prev_at = null where uid = me;
  end if;
  return jsonb_build_object('ok', true, 'rev', s.rev, 'at', s.at);
end $$;

-- Lire sa sauvegarde (ancienne = la version d'avant). Renvoie null s'il n'y en a pas.
create or replace function public.sauv_get(ancienne boolean default false) returns jsonb
language sql stable security definer set search_path = public as $$
  select case when ancienne then jsonb_build_object('rev', rev, 'at', prev_at, 'nom', '', 'd', prev_d, 'priv', prev_priv, 'kid', prev_kid, 'cle', null)
              else jsonb_build_object('rev', rev, 'at', at, 'nom', nom, 'd', d, 'priv', priv, 'kid', kid, 'cle', cle) end
  from sauv where uid = sauv_moi() and (not ancienne or prev_d is not null)
$$;

-- Après un changement de mot de passe : la même clé, verrouillée avec le nouveau.
create or replace function public.sauv_cle(kid text, cle text) returns boolean
language plpgsql security definer set search_path = public as $$
begin
  if length(coalesce(sauv_cle.cle, '')) not between 40 and 400 then raise exception 'sauv:taille'; end if;
  update sauv s set cle = sauv_cle.cle where s.uid = sauv_moi() and s.kid = sauv_cle.kid;
  return found;
end $$;

-- Supprimer son compte et sa sauvegarde, définitivement (bouton dans Réglages, exigé par Apple).
-- Le compte admin de Darius n'est jamais supprimé ici : seulement sa sauvegarde.
create or replace function public.compte_suppr() returns void
language plpgsql security definer set search_path = public as $$
declare me uuid := sauv_moi();
begin
  delete from sauv where uid = me;
  if not public.primus_is_admin() then delete from auth.users where id = me; end if;
end $$;

-- Ménage, une fois par nuit : comptes sans aucune sauvegarde depuis 12 mois.
create or replace function public.sauv_menage() returns void
language sql security definer set search_path = public as $$
  delete from auth.users u using sauv s where s.uid = u.id and s.at < now() - interval '12 months'
    and not exists (select 1 from primus_admins a where lower(a.email) = lower(u.email));
$$;
do $$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule('primus-sauv-menage', '20 3 * * *', 'select public.sauv_menage()');
  end if;
end $$;

revoke all on function public.sauv_moi(), public.sauv_menage(),
  public.sauv_put(bigint, text, text, text, text, text, text, boolean, boolean), public.sauv_get(boolean),
  public.sauv_cle(text, text), public.compte_suppr() from public, anon, authenticated;
grant execute on function public.sauv_put(bigint, text, text, text, text, text, text, boolean, boolean), public.sauv_get(boolean),
  public.sauv_cle(text, text), public.compte_suppr() to authenticated;
