-- Primus : la sauvegarde en ligne (retrouver ses données si on change de téléphone).
-- À coller une seule fois dans Supabase : SQL Editor > New query > coller > Run.
-- On peut le recoller sans risque : rien n'est effacé.
--
-- Comment ça marche : le téléphone fabrique un code personnel au hasard. Ce code sert à verrouiller (chiffrer)
-- les données AVANT l'envoi. Ici, on ne reçoit ni le code ni les données lisibles : personne, même Darius,
-- ne peut les ouvrir. La clé k est calculée à partir du code, et on n'en garde que l'empreinte.
-- L'appli ne lit jamais la table directement : elle passe par les fonctions sauv_… ci-dessous.

create extension if not exists pgcrypto with schema extensions;

create table if not exists public.sauv (
  kh         text primary key,                   -- empreinte de la clé (la clé n'est jamais gardée)
  rev        bigint not null default 1,          -- numéro de version, +1 à chaque enregistrement
  d          text not null,                      -- les données verrouillées
  nom        text not null default '',           -- type d'appareil : iPhone, Ordinateur…
  qui        text not null default '',           -- identifiant au hasard de l'appareil qui a écrit en dernier
  at         timestamptz not null default now(),
  prev       text,                               -- la version d'avant (la veille, ou celle d'un autre appareil)
  prev_at    timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists sauv_at on public.sauv (at);
alter table public.sauv enable row level security;
revoke all on public.sauv from anon, authenticated;

create or replace function public.sauv_kh(k text) returns text
language plpgsql immutable set search_path = public, extensions as $$
begin
  if coalesce(k, '') !~ '^[0-9a-f]{64}$' then raise exception 'sauv:cle'; end if;
  return encode(digest(k, 'sha256'), 'hex');
end $$;

-- Enregistrer. base = la version que ce téléphone connaît (0 = première fois).
-- Réponses : {ok, rev, at} · {conflit, nom, at} (un autre appareil a écrit depuis : rien n'est remplacé)
--            {absente} (sauvegarde supprimée) · {pleine} (plus de place pour de nouvelles sauvegardes)
create or replace function public.sauv_put(k text, base bigint, d text, nom text, qui text, force boolean default false)
returns jsonb language plpgsql security definer set search_path = public as $$
declare h text := sauv_kh(k); s sauv%rowtype;
begin
  if length(coalesce(sauv_put.d, '')) not between 20 and 1500000 then raise exception 'sauv:taille'; end if;
  if length(coalesce(sauv_put.qui, '')) < 8 then raise exception 'sauv:qui'; end if;
  select * into s from sauv where kh = h for update;
  if not found then
    if coalesce(base, 0) > 0 then return jsonb_build_object('absente', true); end if;
    -- la base gratuite fait 500 Mo pour tout Primus : on s'arrête avant de gêner le reste
    if pg_total_relation_size('public.sauv') > 300000000 then return jsonb_build_object('pleine', true); end if;
    -- sauvegardes sans aucune mise à jour depuis 12 mois : effacées
    delete from sauv where sauv.at < now() - interval '12 months';
    insert into sauv (kh, d, nom, qui) values (h, sauv_put.d, left(coalesce(sauv_put.nom, ''), 20), left(sauv_put.qui, 40))
      returning * into s;
    return jsonb_build_object('ok', true, 'rev', s.rev, 'at', s.at);
  end if;
  -- même appareil que la dernière fois : jamais un conflit (la réponse précédente a pu se perdre en route)
  if s.rev is distinct from base and s.qui <> left(sauv_put.qui, 40) and not coalesce(force, false) then
    return jsonb_build_object('conflit', true, 'nom', s.nom, 'at', s.at);
  end if;
  update sauv set
    prev    = case when s.qui <> left(sauv_put.qui, 40) or s.at::date < now()::date then s.d  else sauv.prev end,
    prev_at = case when s.qui <> left(sauv_put.qui, 40) or s.at::date < now()::date then s.at else sauv.prev_at end,
    d = sauv_put.d, nom = left(coalesce(sauv_put.nom, ''), 20), qui = left(sauv_put.qui, 40), at = now(), rev = s.rev + 1
    where kh = h returning * into s;
  return jsonb_build_object('ok', true, 'rev', s.rev, 'at', s.at);
end $$;

-- Lire sa sauvegarde (ancienne = la version d'avant). Renvoie null s'il n'y en a pas.
create or replace function public.sauv_get(k text, ancienne boolean default false) returns jsonb
language sql stable security definer set search_path = public as $$
  select case when ancienne then jsonb_build_object('rev', rev, 'at', prev_at, 'nom', '', 'd', prev)
              else jsonb_build_object('rev', rev, 'at', at, 'nom', nom, 'd', d) end
  from sauv where kh = sauv_kh(k) and (not ancienne or prev is not null)
$$;

-- Supprimer sa sauvegarde en ligne, définitivement (bouton dans Réglages).
create or replace function public.sauv_del(k text) returns void
language sql security definer set search_path = public as $$ delete from sauv where kh = sauv_kh(k) $$;

revoke all on function public.sauv_kh(text) from public, anon, authenticated;
revoke all on function public.sauv_put(text, bigint, text, text, text, boolean), public.sauv_get(text, boolean), public.sauv_del(text) from public;
grant execute on function public.sauv_put(text, bigint, text, text, text, boolean), public.sauv_get(text, boolean), public.sauv_del(text) to anon, authenticated;
