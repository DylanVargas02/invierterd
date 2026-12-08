-- Caoba · dólar del Banco Central todos los días a las 7:00 p. m. (hora de Santo Domingo).
-- GitHub no garantiza su horario, así que lo dispara Supabase (pg_cron sí cumple la hora):
--   7:00 p. m. → pide a GitHub que corra «Mercado · actualizar fuentes» solo para el dólar (bcrd_tipo_cambio, forzado);
--   7:10 p. m. → Supabase carga el lote nuevo, sin esperar a la sincronización de cada hora (minuto 40).
-- Necesita el token de GitHub guardado en Vault como «github_token_mercado» (Actions: Read and write, solo invierterd).
-- Sin token no hace nada y lo deja anotado en mercado.ejecuciones. Idempotente; no toca datos.
create or replace function mercado.disparar_dolar() returns text
language plpgsql security definer set search_path = mercado, public, extensions as $$
declare
  tok text; resp extensions.http_response;
begin
  select decrypted_secret into tok from vault.decrypted_secrets where name = 'github_token_mercado' limit 1;
  if tok is null then
    insert into mercado.ejecuciones (fuente, inicio, fin, estado, origen, mensaje)
    values ('bcrd_tipo_cambio', now(), now(), 'fallo', 'programada', 'Dólar de las 7 p. m.: falta el token github_token_mercado en Vault');
    return 'sin token: no se dispara';
  end if;
  resp := extensions.http((
    'POST', 'https://api.github.com/repos/DylanVargas02/invierterd/actions/workflows/mercado-actualizar.yml/dispatches',
    array[extensions.http_header('Authorization', 'Bearer ' || tok), extensions.http_header('Accept', 'application/vnd.github+json'),
          extensions.http_header('User-Agent', 'caoba-supabase')],
    'application/json', '{"ref":"main","inputs":{"solo":"bcrd_tipo_cambio","forzar":"true"}}')::extensions.http_request);
  insert into mercado.ejecuciones (fuente, inicio, fin, estado, origen, mensaje)
  values ('bcrd_tipo_cambio', now(), now(), case when resp.status = 204 then 'exito' else 'fallo' end, 'programada',
          'Supabase disparó la actualización del dólar de las 7 p. m. (HTTP ' || resp.status || ')');
  return 'disparada (HTTP ' || resp.status || ')';
end $$;
revoke all on function mercado.disparar_dolar() from public, anon, authenticated;

-- pg_cron usa hora UTC: 23:00 UTC = 7:00 p. m. en Santo Domingo (UTC-4 todo el año)
select cron.unschedule(jobid) from cron.job where jobname in ('caoba-dolar-7pm', 'caoba-dolar-7pm-carga');
select cron.schedule('caoba-dolar-7pm', '0 23 * * *', $$select mercado.disparar_dolar()$$);
select cron.schedule('caoba-dolar-7pm-carga', '10 23 * * *', $$select mercado.sincronizar()$$);
