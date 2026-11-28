-- Caoba Mercado · Fase 7: panel de administrador (fuentes, corridas, lotes y pendientes).
-- Solo administradores (public.is_admin()). Idempotente.

-- Resumen ampliado: estado por fuente, últimas ejecuciones, lotes con error y pendientes abiertos
create or replace function public.mkt_admin_resumen() returns jsonb
language sql stable security definer set search_path = public, mercado as $$
  select case when public.is_admin() then jsonb_build_object(
    'fuentes', (select coalesce(jsonb_agg(x order by x.codigo), '[]') from (
        select f.codigo, f.nombre, f.tipo, f.activa, f.url, f.notas, e.ultima_consulta, e.ultima_observacion, e.estado, e.fallos_seguidos,
               (select count(*) from mercado.observaciones o join mercado.series s on s.codigo = o.serie where s.fuente = f.codigo) as observaciones,
               (select count(*) from mercado.pendientes p where p.fuente = f.codigo and p.decision is null) as pendientes,
               (select jsonb_build_object('estado', j.estado, 'inicio', j.inicio, 'mensaje', j.mensaje) from mercado.ejecuciones j where j.fuente = f.codigo order by j.inicio desc limit 1) as ultima_ejecucion
        from mercado.fuentes f left join mercado.estado_fuente e on e.fuente = f.codigo) x),
    'ejecuciones', (select coalesce(jsonb_agg(e order by e.inicio desc), '[]') from (select * from mercado.ejecuciones order by inicio desc limit 60) e),
    'lotes_con_error', (select coalesce(jsonb_agg(l order by l.id desc), '[]') from (select id, fuente, intentos, resultado from mercado.lotes_aplicados where aplicado is null) l),
    'pendientes', (select coalesce(jsonb_agg(p order by p.id), '[]') from mercado.pendientes p where p.decision is null),
    'documentos', (select coalesce(jsonb_agg(d order by d.id desc), '[]') from (select id, fuente, variable, nombre, url_origen, fecha_captura, sha256, bytes, drive_id, drive_ruta from mercado.documentos order by id desc limit 50) d),
    'sincronizacion', (select coalesce(jsonb_agg(x order by x.start_time desc), '[]') from (
        select d.status, d.start_time, left(d.return_message, 200) as mensaje from cron.job_run_details d join cron.job j using (jobid)
        where j.jobname = 'caoba-mercado-sincronizar' order by d.start_time desc limit 12) x)
  ) else null end $$;
revoke all on function public.mkt_admin_resumen() from public, anon;
grant execute on function public.mkt_admin_resumen() to authenticated;

-- Decidir un pendiente. No cambia datos: solo registra la decisión (los datos se corrigen con versiones nuevas).
alter table mercado.pendientes add column if not exists nota_decision text;
create or replace function public.mkt_admin_decidir(p_id bigint, p_decision text, p_nota text default null) returns boolean
language plpgsql security definer set search_path = public, mercado as $$
begin
  if not public.is_admin() then raise exception 'Solo administradores'; end if;
  if p_decision not in ('aceptado', 'corregido', 'descartado') then raise exception 'Decisión no válida'; end if;
  update mercado.pendientes set decision = p_decision, decidido_en = now(), nota_decision = left(p_nota, 500) where id = p_id and decision is null;
  return found;
end $$;
revoke all on function public.mkt_admin_decidir(bigint, text, text) from public, anon;
grant execute on function public.mkt_admin_decidir(bigint, text, text) to authenticated;

-- Reintentar un lote que falló tres veces (vuelve a la cola de la próxima sincronización)
create or replace function public.mkt_admin_reintentar(p_id text) returns boolean
language plpgsql security definer set search_path = public, mercado as $$
begin
  if not public.is_admin() then raise exception 'Solo administradores'; end if;
  delete from mercado.lotes_aplicados where id = p_id and aplicado is null;
  return found;
end $$;
revoke all on function public.mkt_admin_reintentar(text) from public, anon;
grant execute on function public.mkt_admin_reintentar(text) to authenticated;
