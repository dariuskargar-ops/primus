-- © Darius Kargar, tous droits réservés.
-- Primus · Suivi des amis et des groupes dans la page admin (à coller UNE fois dans Supabase > SQL Editor > Run).
-- Ne change rien aux données : ajoute seulement une fonction de lecture réservée à l'admin connecté.
-- Jamais envoyé : montants Argent, Spiritualité, cycle (la note de chaque pilier n'est pas lue, seulement la note du jour).

create or replace function public.soc_admin_graph() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare t date := soc_today(); w date := date_trunc('week', soc_today())::date;
begin
  if not public.primus_is_admin() then raise exception 'interdit'; end if;
  return jsonb_build_object(
    -- profils : pseudo, prénom, série, note du jour, journée validée (>= 60)
    'users', coalesce((select jsonb_agg(jsonb_build_object('id', u.id, 'h', u.handle, 'name', u.name, 'seen', u.last_seen,
        'streak', u.streak, 'score', d.score, 'ok', coalesce(d.score, 0) >= 60)) from soc_users u
        left join soc_days d on d.uid = u.id and d.day = t), '[]'::jsonb),
    -- amitiés (une ligne par paire)
    'links', coalesce((select jsonb_agg(jsonb_build_object('a', l.src, 'b', l.dst, 'at', least(l.at, r.at)))
        from soc_links l join soc_links r on r.src = l.dst and r.dst = l.src and r.st = 'ok'
        where l.st = 'ok' and l.src < l.dst), '[]'::jsonb),
    -- demandes d'ami pas encore acceptées
    'asks', coalesce((select jsonb_agg(jsonb_build_object('a', l.src, 'b', l.dst, 'at', l.at)) from soc_links l
        where l.st = 'ask'), '[]'::jsonb),
    -- groupes, membres, journées validées cette semaine
    'groups', coalesce((select jsonb_agg(jsonb_build_object('id', g.id, 'name', g.name, 'code', g.code, 'owner', g.owner, 'at', g.created_at,
        'members', (select coalesce(jsonb_agg(jsonb_build_object('id', m.uid, 'at', m.at) order by m.at), '[]'::jsonb) from soc_members m where m.gid = g.id),
        'wk', (select count(*) from soc_members m join soc_days d on d.uid = m.uid and d.day >= w and d.score >= 60 where m.gid = g.id),
        'inv', (select coalesce(jsonb_agg(i.uid), '[]'::jsonb) from soc_ginv i where i.gid = g.id))
        order by g.created_at desc) from soc_groups g), '[]'::jsonb),
    -- duels
    'duels', coalesce((select jsonb_agg(jsonb_build_object('a', x.a, 'b', x.b, 'st', x.st, 'd0', x.d0, 'at', x.at)) from soc_duels x
        where x.st = 'ask' or x.d0 > t - 7), '[]'::jsonb)
  );
end $$;

revoke all on function public.soc_admin_graph() from public, anon;
grant execute on function public.soc_admin_graph() to authenticated;
