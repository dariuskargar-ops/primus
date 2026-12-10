-- Primus · les Gardiens visibles par les amis (10/12/2026).
-- À coller une fois dans Supabase > SQL Editor > Run. Ne touche à aucune donnée : la fonction garde en plus le Gardien choisi (onyx, nacre ou prisme).
-- Avatar envoyé par l'appli : forme, couleur, aura (récompense) et Gardien choisi, rien d'autre.
create or replace function public.soc_av(j jsonb) returns jsonb
language sql immutable as $$
  select case when jsonb_typeof(j) = 'object' then jsonb_strip_nulls(jsonb_build_object('f', left(j->>'f', 20),
    'c', case when j->>'c' ~ '^[0-9]{1,2}$' then (j->>'c')::int end, 'a', left(j->>'a', 12),
    'g', case when j->>'g' in ('onyx', 'nacre', 'prisme') then j->>'g' end)) else '{}'::jsonb end
$$;
