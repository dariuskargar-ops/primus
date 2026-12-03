-- Primus : limites des photos de repas (2 par jour et par téléphone, 8 par jour pour toute l'appli).
-- À coller une seule fois dans Supabase : SQL Editor > New query > coller > Run.

create table if not exists public.meal_scans (
  day date not null,
  dev text not null,      -- identifiant au hasard du téléphone (aucune donnée personnelle)
  n   int  not null default 0,
  primary key (day, dev)
);
alter table public.meal_scans enable row level security;
revoke all on public.meal_scans from anon, authenticated;

-- Réserve une photo. Renvoie 'ok', 'dev' (limite du téléphone atteinte) ou 'all' (plafond de l'appli atteint).
create or replace function public.primus_scan_take(dev text) returns text
language plpgsql security definer set search_path = public as $$
#variable_conflict use_column
declare d date := (now() at time zone 'Europe/Paris')::date; mine int; total int;
begin
  perform pg_advisory_xact_lock(hashtext('primus_scan'));
  select coalesce(sum(n),0) into total from meal_scans where day = d;
  select coalesce(n,0) into mine from meal_scans where day = d and meal_scans.dev = primus_scan_take.dev;
  if coalesce(mine,0) >= 2 then return 'dev'; end if;
  if total >= 8 then return 'all'; end if;
  insert into meal_scans (day, dev, n) values (d, primus_scan_take.dev, 1)
  on conflict (day, dev) do update set n = meal_scans.n + 1;
  delete from meal_scans where day < d - 7;
  return 'ok';
end $$;

-- Rend la photo si l'analyse a échoué (elle ne compte pas).
create or replace function public.primus_scan_give(dev text) returns void
language sql security definer set search_path = public as $$
  update meal_scans set n = greatest(n - 1, 0)
  where day = (now() at time zone 'Europe/Paris')::date and meal_scans.dev = primus_scan_give.dev;
$$;

-- Seule la fonction « repas » (clé serveur) peut appeler ces deux fonctions, pas l'appli.
revoke all on function public.primus_scan_take(text) from public, anon, authenticated;
revoke all on function public.primus_scan_give(text) from public, anon, authenticated;
grant execute on function public.primus_scan_take(text) to service_role;
grant execute on function public.primus_scan_give(text) to service_role;
