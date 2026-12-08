-- Caoba · estado del respaldo del actualizador del Mercado. Solo lectura: no dispara nada ni muestra el token.
-- Pegar en Supabase → SQL Editor → Run, antes y después de guardar el token «github_token_mercado» en Vault.
select 'extension' as tipo, e.name as nombre, coalesce(x.extversion, 'NO INSTALADA') as detalle
from (values ('pg_cron'), ('http'), ('supabase_vault')) e(name) left join pg_extension x on x.extname = e.name
union all
select 'tarea', jobname, schedule || ' · ' || case when active then 'activa' else 'INACTIVA' end from cron.job where jobname like 'caoba-mercado-%'
union all
select 'ultima_corrida_tarea', j.jobname, coalesce(to_char(d.start_time at time zone 'America/Santo_Domingo', 'YYYY-MM-DD HH24:MI') || ' · ' || d.status || ' · ' || left(coalesce(d.return_message, ''), 80), 'nunca')
from cron.job j left join lateral (select * from cron.job_run_details r where r.jobid = j.jobid order by start_time desc limit 1) d on true
where j.jobname like 'caoba-mercado-%'
union all
select 'token_en_vault', 'github_token_mercado', case when exists (select 1 from vault.secrets where name = 'github_token_mercado') then 'guardado' else 'FALTA' end
union all
select 'funcion', 'mercado.disparar_corrida', case when to_regprocedure('mercado.disparar_corrida()') is null then 'FALTA' else 'existe' end
union all
select 'disparos_de_respaldo', to_char(inicio at time zone 'America/Santo_Domingo', 'YYYY-MM-DD HH24:MI'), estado || ' · ' || mensaje
from (select * from mercado.ejecuciones where mensaje like 'Supabase disparó%' order by inicio desc limit 5) x
order by 1, 2;
