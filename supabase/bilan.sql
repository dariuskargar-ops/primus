-- Primus : bilan des testeurs du lundi (lu par la tâche planifiée de Claude, chaque lundi matin).
-- À coller une seule fois dans Supabase : SQL Editor > New query > coller > Run.
--
-- Ce que renvoie primus_bilan : pour la semaine écoulée (lundi-dimanche, heure de Paris) et la précédente,
-- par testeur : prénom, piliers choisis, jours ouverts, jours validés (note >= 60), note moyenne, temps d'écran,
-- note moyenne de chaque pilier, fonctions utilisées. JAMAIS les montants Argent, la spiritualité ni le cycle
-- (l'appli ne les envoie de toute façon pas).
--
-- Sécurité : la fonction ne répond qu'avec la bonne clé. Seule son empreinte (sha256) est écrite ici,
-- la clé elle-même n'est que dans la tâche planifiée de Darius. Ce fichier peut donc rester public.

create table if not exists public.primus_bilan_key (h text primary key);
alter table public.primus_bilan_key enable row level security;
revoke all on public.primus_bilan_key from anon, authenticated;
delete from public.primus_bilan_key;
insert into public.primus_bilan_key (h) values ('d2277a4f88154483685fcc87e835c009253a1b851827347d7b9196cc6c96b428');

create or replace function public.primus_bilan(p_key text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  today date := (now() at time zone 'Europe/Paris')::date;
  w1 date;  -- lundi de la semaine écoulée
  w0 date;  -- lundi de la semaine d'avant
  r jsonb;
begin
  if p_key is null or not exists (
    select 1 from primus_bilan_key where h = encode(sha256(convert_to(p_key, 'UTF8')), 'hex')
  ) then raise exception 'interdit'; end if;

  w1 := today - ((extract(isodow from today)::int - 1) + 7);
  w0 := w1 - 7;

  with d as (
    select dy.*, case when dy.day >= w1 then 1 else 0 end as cur
    from primus_days dy where dy.day >= w0 and dy.day < w1 + 7
  ),
  pil as (
    select d.dev, d.cur, e.key as p, round(avg(e.value::numeric)) as n
    from d, jsonb_each_text(d.pil) e
    where e.key not in ('spiritualite', 'prive') and e.value ~ '^-?[0-9.]+$'
    group by d.dev, d.cur, e.key
  ),
  acts as (
    select d.dev, e.key as f, sum(e.value::numeric)::int as n
    from d, jsonb_each_text(d.acts) e
    where d.cur = 1 and e.value ~ '^[0-9]+$'
    group by d.dev, e.key
  ),
  per as (
    select u.dev, u.name, u.pillars, u.blocked, u.first_seen, u.last_seen,
      (select jsonb_build_object(
         'jours_ouverts', count(*) filter (where secs > 0 or score is not null),
         'jours_valides', count(*) filter (where score >= 60),
         'note_moyenne', round(avg(score)),
         'minutes', round(sum(secs) / 60.0),
         'notes_par_jour', coalesce(jsonb_object_agg(to_char(day, 'YYYY-MM-DD'), score order by day) filter (where score is not null), '{}'))
       from d where d.dev = u.dev and d.cur = 1) as semaine,
      (select jsonb_build_object(
         'jours_valides', count(*) filter (where score >= 60),
         'note_moyenne', round(avg(score)))
       from d where d.dev = u.dev and d.cur = 0) as semaine_avant,
      (select coalesce(jsonb_object_agg(p, n), '{}') from pil where pil.dev = u.dev and pil.cur = 1) as piliers_note,
      (select coalesce(jsonb_object_agg(f, n), '{}') from acts where acts.dev = u.dev) as fonctions
    from primus_users u
  )
  select jsonb_build_object(
    'semaine_du', w1, 'au', w1 + 6, 'genere_le', now(),
    'testeurs', coalesce(jsonb_agg(jsonb_build_object(
      'prenom', name, 'piliers', to_jsonb(array_replace(pillars, 'spiritualite', 'prive')),
      'bloque', blocked, 'arrive_le', (first_seen at time zone 'Europe/Paris')::date,
      'vu_la_derniere_fois', to_char(last_seen at time zone 'Europe/Paris', 'DD/MM HH24:MI'),
      'semaine', semaine, 'semaine_avant', semaine_avant,
      'piliers_note', piliers_note, 'fonctions', fonctions) order by name), '[]'),
    'piliers', (select coalesce(jsonb_object_agg(p, jsonb_build_object('note_moyenne', n, 'testeurs', c)), '{}')
                from (select p, round(avg(n)) n, count(distinct dev) c from pil where cur = 1 group by p) s),
    'fonctions', (select coalesce(jsonb_object_agg(f, n), '{}')
                  from (select f, sum(n) n from acts group by f) s)
  ) into r from per;
  return r;
end $$;

revoke all on function public.primus_bilan(text) from public;
grant execute on function public.primus_bilan(text) to anon, authenticated;
