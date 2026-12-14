-- Programa jobs de mantenimiento. Si pg_cron no está habilitado en el proyecto,
-- esta migración debe ejecutarse después de activarlo en Database > Extensions.
create extension if not exists pg_cron;

select cron.schedule('bjresto-expire-demos','15 * * * *',$$select public.pos_expire_demo_restaurants();$$)
where not exists (select 1 from cron.job where jobname='bjresto-expire-demos');

select cron.schedule('bjresto-cleanup-outbox','25 3 * * *',$$select public.pos_cleanup_outbox(30);$$)
where not exists (select 1 from cron.job where jobname='bjresto-cleanup-outbox');
