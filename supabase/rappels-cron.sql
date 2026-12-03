-- Primus : lance la fonction « rappels » toutes les 5 minutes (au lieu de GitHub, qui ne passait que toutes les 2 heures environ).
-- À coller une seule fois dans Supabase : SQL Editor > New query > coller > Run.
create extension if not exists pg_cron;
create extension if not exists pg_net;

select cron.unschedule('primus-rappels') where exists (select 1 from cron.job where jobname = 'primus-rappels');
select cron.schedule(
  'primus-rappels',
  '*/5 * * * *',
  $$ select net.http_post(
       url := 'https://bbspgzjaijtcburwbjeo.supabase.co/functions/v1/rappels',
       headers := '{"Content-Type": "application/json"}'::jsonb,
       body := '{}'::jsonb
     ) $$
);

-- Pour tout arrêter un jour : select cron.unschedule('primus-rappels');
