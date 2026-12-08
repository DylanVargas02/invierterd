-- Caoba · inspección de solo lectura de app_state y delete_my_account en producción.
-- Pegar en Supabase → SQL Editor → Run. No cambia nada y no muestra datos de ningún usuario (solo estructura y conteos).
-- Comparar el resultado con supabase/migrations/20261208_app_state_y_borrar_cuenta.sql.
select 'columna' as tipo, column_name as nombre,
       data_type || case when is_nullable = 'NO' then ' not null' else '' end || coalesce(' default ' || column_default, '') as detalle
from information_schema.columns where table_schema = 'public' and table_name = 'app_state'
union all
select 'restriccion', conname, pg_get_constraintdef(oid) from pg_constraint where conrelid = 'public.app_state'::regclass
union all
select 'rls', 'app_state', case when relrowsecurity then 'activada' else 'DESACTIVADA' end || case when relforcerowsecurity then ' (forzada)' else '' end
from pg_class where oid = 'public.app_state'::regclass
union all
select 'politica', policyname, cmd || ' · roles ' || array_to_string(roles, ',') || ' · using ' || coalesce(qual, '—') || ' · check ' || coalesce(with_check, '—')
from pg_policies where schemaname = 'public' and tablename = 'app_state'
union all
select 'permiso', grantee, string_agg(privilege_type, ',' order by privilege_type)
from information_schema.role_table_grants where table_schema = 'public' and table_name = 'app_state' and grantee in ('anon', 'authenticated') group by grantee
union all
select 'indice', indexname, indexdef from pg_indexes where schemaname = 'public' and tablename = 'app_state'
union all
select 'trigger', tgname, pg_get_triggerdef(oid) from pg_trigger where tgrelid = 'public.app_state'::regclass and not tgisinternal
union all
select 'filas', 'app_state', count(*)::text from public.app_state
union all
select 'funcion', p.proname || '(' || pg_get_function_identity_arguments(p.oid) || ')',
       case when p.prosecdef then 'security definer' else 'security invoker' end || ' · ' || coalesce(array_to_string(p.proconfig, ','), 'sin search_path')
from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname = 'delete_my_account'
union all
select 'funcion_cuerpo', p.proname, regexp_replace(prosrc, '\s+', ' ', 'g')
from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname = 'delete_my_account'
union all
select 'funcion_permiso', grantee, privilege_type from information_schema.routine_privileges
where routine_schema = 'public' and routine_name = 'delete_my_account' and grantee in ('anon', 'authenticated', 'PUBLIC')
order by 1, 2;
