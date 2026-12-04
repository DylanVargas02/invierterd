-- Caoba Mercado · imágenes de noticias y disparo de respaldo de la corrida.
-- Requiere las fases 3 a 7. Idempotente.

-- 1. Imagen que publica el BCRD con cada noticia (solo de sus propios dominios; lo valida el conector y esta restricción)
alter table mercado.noticias add column if not exists imagen text;
alter table mercado.noticias add column if not exists imagen_alt text;
alter table mercado.noticias drop constraint if exists noticias_imagen_check;
alter table mercado.noticias add constraint noticias_imagen_check
  check (imagen is null or imagen ~ '^https://(bcrdgdcprod\.blob\.core\.windows\.net|cdn\.bancentral\.gov\.do|www\.bancentral\.gov\.do)/');

-- Aplica un lote. Devuelve lo que realmente entró.
create or replace function mercado.aplicar_lote(p jsonb) returns jsonb
language plpgsql security definer set search_path = mercado, public set client_min_messages = warning as $$
declare
  v_fuente text := p->>'fuente';
  d jsonb := p->'documento';
  v_cap timestamptz := (d->>'fecha_captura')::timestamptz;
  v_doc bigint;
  n_nuevas int := 0; n_versiones int := 0; n_notas int := 0; n_sub int := 0; n_sub_dif int := 0; n_pend int := 0; n_inst int := 0; n_not int := 0; n_fon int := 0;
  r record;
begin
  if p->>'formato' is distinct from '1' then raise exception 'Formato de lote desconocido: %', p->>'formato'; end if;
  insert into documentos (fuente, variable, nombre, url_origen, fecha_publicacion, fecha_captura, sha256, bytes)
  values (v_fuente, d->>'variable', d->>'nombre', d->>'url_origen', (d->>'fecha_publicacion')::date, v_cap, d->>'sha256', (d->>'bytes')::bigint)
  on conflict (fuente, sha256) do nothing;
  select id into v_doc from documentos where fuente = v_fuente and sha256 = d->>'sha256';

  -- Instituciones: nuevas o con nombre o tipo corregido por el conector (son metadatos, no datos históricos)
  insert into instituciones (codigo, nombre, tipo, regulador, subtipo, nombre_fuente)
  select i.codigo, i.nombre, i.tipo, i.regulador, i.subtipo, i.nombre_fuente
  from jsonb_to_recordset(coalesce(p->'instituciones', '[]')) as i(codigo text, nombre text, tipo text, regulador text, subtipo text, nombre_fuente text)
  on conflict (codigo) do update set nombre = excluded.nombre, tipo = excluded.tipo, subtipo = excluded.subtipo, nombre_fuente = excluded.nombre_fuente;
  get diagnostics n_inst = row_count;

  insert into series (codigo, nombre, categoria, variable, institucion, moneda, unidad, tipo_tasa, plazo_dias, frecuencia, agregacion, fuente, url, notas)
  select s.codigo, s.nombre, s.categoria, s.variable, s.institucion, s.moneda, s.unidad, s.tipo_tasa, s.plazo_dias, s.frecuencia, s.agregacion, s.fuente, s.url, s.notas
  from jsonb_to_recordset(coalesce(p->'series', '[]')) as s(codigo text, nombre text, categoria text, variable text, institucion text, moneda text, unidad text,
       tipo_tasa text, plazo_dias int, frecuencia text, agregacion text, fuente text, url text, notas text)
  on conflict (codigo) do nothing;

  -- Observaciones: [serie, fecha, valor, texto, estado, revisar]
  drop table if exists _lote_obs;
  create temp table _lote_obs as
    select x->>0 as serie, (x->>1)::date as f, (x->>2)::numeric as v, x->>3 as txt, coalesce(x->>4, 'oficial') as est, x->>5 as rev
    from jsonb_array_elements(coalesce(p->'obs', '[]')) x;
  drop table if exists _lote_ult;
  create temp table _lote_ult as
    select distinct on (o.serie, o.fecha_ref) o.id, o.serie, o.fecha_ref, o.version, o.valor
    from observaciones o join _lote_obs l on l.serie = o.serie and l.f = o.fecha_ref
    order by o.serie, o.fecha_ref, o.version desc;

  -- Valores que cambiaron en la fuente: versión nueva, marcada para revisar
  insert into observaciones (serie, fecha_ref, fecha_captura, valor, valor_texto, estado, documento, version, reemplaza_a, revisar)
  select l.serie, l.f, v_cap, l.v, l.txt, l.est, v_doc, u.version + 1, u.id,
         concat_ws('; ', l.rev, 'la fuente cambió el valor (antes ' || u.valor || ')')
  from _lote_obs l join _lote_ult u on u.serie = l.serie and u.fecha_ref = l.f
  where u.valor <> l.v;
  get diagnostics n_versiones = row_count;
  for r in select l.serie, count(*) n, min(l.f) desde, max(l.f) hasta from _lote_obs l join _lote_ult u on u.serie = l.serie and u.fecha_ref = l.f
           where u.valor <> l.v group by l.serie loop
    insert into pendientes (fuente, documento, referencia, regla, detalle, propuesta)
    values (v_fuente, v_doc, r.serie || ' ' || r.desde || '…' || r.hasta, 'valor_cambiado_en_fuente',
            r.n || ' valores de ' || r.serie || ' cambiaron en la fuente entre ' || r.desde || ' y ' || r.hasta || '. Se guardó la versión nueva y se conserva la anterior.',
            'Confirmar la revisión con la fuente; la app muestra la versión nueva.');
    n_pend := n_pend + 1;
  end loop;

  insert into observaciones (serie, fecha_ref, fecha_captura, valor, valor_texto, estado, documento, revisar)
  select l.serie, l.f, v_cap, l.v, l.txt, l.est, v_doc, l.rev
  from _lote_obs l where not exists (select 1 from _lote_ult u where u.serie = l.serie and u.fecha_ref = l.f);
  get diagnostics n_nuevas = row_count;

  -- Notas y subastas del BCRD
  insert into notas_bcrd (isin, cupon, vencimiento, plazo_anios_original, primera_subasta, estado)
  select n.isin, n.cupon, n.vencimiento, n.plazo_anios_original, n.primera_subasta, n.estado
  from jsonb_to_recordset(coalesce(p->'notas', '[]')) as n(isin text, cupon numeric, vencimiento date, plazo_anios_original numeric, primera_subasta date, estado text)
  on conflict (isin) do update set estado = excluded.estado;
  get diagnostics n_notas = row_count;

  drop table if exists _lote_sub;
  create temp table _lote_sub as
    select * from jsonb_to_recordset(coalesce(p->'subastas', '[]')) as s(isin text, fila_original int, plazo_anios numeric, cupon numeric, fecha_subasta date,
      fecha_liquidacion date, fecha_vencimiento date, dias_al_vencimiento int, recibido_vn numeric, recibido_precio_prom numeric, adjudicado_vn numeric,
      precio_corte numeric, adjudicado_precio_prom numeric, rendimiento_prom numeric, rechazado_precio_prom numeric, estado text, revisar text);
  -- Una subasta ya guardada que llega distinta no se toca: queda como pendiente
  for r in select s.* from _lote_sub s join subastas_notas x on x.isin is not distinct from s.isin and x.fecha_subasta = s.fecha_subasta
             and x.plazo_anios is not distinct from s.plazo_anios
           where (x.adjudicado_vn, x.precio_corte, x.rendimiento_prom, x.estado) is distinct from (s.adjudicado_vn, s.precio_corte, s.rendimiento_prom, s.estado) loop
    insert into pendientes (fuente, documento, referencia, regla, detalle, propuesta)
    select v_fuente, v_doc, coalesce(r.isin, 'sin ISIN') || ' · subasta ' || r.fecha_subasta, 'subasta_cambiada_en_fuente',
           'El archivo nuevo trae datos distintos para esta subasta.', 'Comparar con el resultado publicado y corregir a mano si procede.'
    where not exists (select 1 from pendientes x where x.fuente = v_fuente and x.referencia = coalesce(r.isin, 'sin ISIN') || ' · subasta ' || r.fecha_subasta
                      and x.regla = 'subasta_cambiada_en_fuente' and x.decision is null);
    n_sub_dif := n_sub_dif + 1;
  end loop;
  insert into subastas_notas (isin, fila_original, plazo_anios, cupon, fecha_subasta, fecha_liquidacion, fecha_vencimiento, dias_al_vencimiento, recibido_vn,
         recibido_precio_prom, adjudicado_vn, precio_corte, adjudicado_precio_prom, rendimiento_prom, rechazado_precio_prom, estado, revisar, documento, fecha_captura)
  select s.isin, s.fila_original, s.plazo_anios, s.cupon, s.fecha_subasta, s.fecha_liquidacion, s.fecha_vencimiento, s.dias_al_vencimiento, s.recibido_vn,
         s.recibido_precio_prom, s.adjudicado_vn, s.precio_corte, s.adjudicado_precio_prom, s.rendimiento_prom, s.rechazado_precio_prom, s.estado, s.revisar, v_doc, v_cap
  from _lote_sub s
  where not exists (select 1 from subastas_notas x where x.isin is not distinct from s.isin and x.fecha_subasta = s.fecha_subasta and x.plazo_anios is not distinct from s.plazo_anios);
  get diagnostics n_sub = row_count;

  -- Fondos (metadatos): nuevos o con nombre, administradora o serie corregidos
  insert into fondos (codigo, nombre, administradora, tipo, moneda, serie, activo)
  select f.codigo, f.nombre, f.administradora, f.tipo, f.moneda, f.serie, coalesce(f.activo, true)
  from jsonb_to_recordset(coalesce(p->'fondos', '[]')) as f(codigo text, nombre text, administradora text, tipo text, moneda text, serie text, activo boolean)
  on conflict (codigo) do update set nombre = excluded.nombre, administradora = coalesce(excluded.administradora, fondos.administradora),
    serie = excluded.serie, activo = excluded.activo;
  get diagnostics n_fon = row_count;

  -- Noticias: se guardan una vez; si el título cambia en la fuente, se conserva el primero
  insert into noticias (id, fuente, categoria, titulo, resumen, url, fecha, temas, documento, fecha_captura, imagen, imagen_alt)
  select n.id, n.fuente, n.categoria, n.titulo, n.resumen, n.url, n.fecha, n.temas, v_doc, v_cap, n.imagen, n.imagen_alt
  from jsonb_to_recordset(coalesce(p->'noticias', '[]')) as n(id text, fuente text, categoria text, titulo text, resumen text, url text, fecha timestamptz,
       temas text[], imagen text, imagen_alt text)
  on conflict (id) do update set imagen = coalesce(noticias.imagen, excluded.imagen), imagen_alt = coalesce(noticias.imagen_alt, excluded.imagen_alt)
    where noticias.imagen is null and excluded.imagen is not null;
  get diagnostics n_not = row_count;

  -- Pendientes del conector (sin repetir los que siguen abiertos o ya se decidieron)
  for r in select * from jsonb_to_recordset(coalesce(p->'pendientes', '[]')) as x(referencia text, regla text, detalle text, propuesta text) loop
    insert into pendientes (fuente, documento, referencia, regla, detalle, propuesta)
    select v_fuente, v_doc, r.referencia, r.regla, r.detalle, r.propuesta
    where not exists (select 1 from pendientes x where x.fuente = v_fuente and x.referencia = r.referencia and x.regla = r.regla);
    if found then n_pend := n_pend + 1; end if;
  end loop;

  insert into estado_fuente (fuente, ultima_consulta, ultima_publicacion, ultima_observacion, ultimo_sha256, estado)
  values (v_fuente, v_cap, (d->>'fecha_publicacion')::date, (p->'resumen'->>'ultima_observacion')::date, d->>'sha256', 'al_dia')
  on conflict (fuente) do update set
    ultima_consulta = greatest(estado_fuente.ultima_consulta, excluded.ultima_consulta),
    ultima_publicacion = greatest(estado_fuente.ultima_publicacion, excluded.ultima_publicacion),
    ultima_observacion = greatest(estado_fuente.ultima_observacion, excluded.ultima_observacion),
    ultimo_sha256 = excluded.ultimo_sha256, estado = 'al_dia', fallos_seguidos = 0;

  drop table if exists _lote_obs; drop table if exists _lote_ult; drop table if exists _lote_sub;
  return jsonb_build_object('documento', v_doc, 'nuevas', n_nuevas, 'versiones', n_versiones, 'notas', n_notas, 'subastas', n_sub,
                            'subastas_distintas', n_sub_dif, 'pendientes', n_pend,
                            'instituciones', n_inst, 'noticias', n_not, 'fondos', n_fon);
end $$;




revoke all on function mercado.aplicar_lote(jsonb) from public, anon, authenticated;

create or replace view public.mkt_noticias with (security_invoker = on) as
  select id, fuente, categoria, titulo, resumen, url, fecha, temas, imagen, imagen_alt from mercado.noticias;
grant select on public.mkt_noticias to anon, authenticated;

-- 2. Respaldo del horario: si el índice de GitHub lleva más de 3 horas sin actualizarse en horario laborable,
--    Supabase dispara la tarea «Mercado · actualizar fuentes». Necesita un token de GitHub guardado en Vault con el
--    nombre «github_token_mercado» (permiso: Actions read and write, solo para este repositorio). Sin token no hace nada.
create or replace function mercado.disparar_corrida() returns text
language plpgsql security definer set search_path = mercado, public, extensions as $$
declare
  tok text; idx jsonb; resp extensions.http_response; edad interval;
begin
  select decrypted_secret into tok from vault.decrypted_secrets where name = 'github_token_mercado' limit 1;
  if tok is null then return 'sin token: no se dispara'; end if;
  resp := extensions.http_get('https://raw.githubusercontent.com/DylanVargas02/invierterd/main/mercado/lotes/indice.json');
  if resp.status = 200 then
    idx := resp.content::jsonb;
    edad := now() - (idx->>'actualizado')::timestamptz;
    if edad < interval '3 hours' then return 'índice reciente (' || to_char(edad, 'HH24:MI') || '): no hace falta'; end if;
  end if;
  resp := extensions.http((
    'POST', 'https://api.github.com/repos/DylanVargas02/invierterd/actions/workflows/mercado-actualizar.yml/dispatches',
    array[extensions.http_header('Authorization', 'Bearer ' || tok), extensions.http_header('Accept', 'application/vnd.github+json'),
          extensions.http_header('User-Agent', 'caoba-supabase')],
    'application/json', '{"ref":"main"}')::extensions.http_request);
  insert into mercado.ejecuciones (fuente, inicio, fin, estado, origen, mensaje)
  values ('manual', now(), now(), case when resp.status = 204 then 'exito' else 'fallo' end, 'programada',
          'Supabase disparó la corrida de respaldo (HTTP ' || resp.status || ')');
  return 'disparada (HTTP ' || resp.status || ')';
end $$;
revoke all on function mercado.disparar_corrida() from public, anon, authenticated;

-- De lunes a viernes, de 8:50 a. m. a 6:50 p. m. (12:50 a 22:50 UTC), cada dos horas
select cron.unschedule(jobid) from cron.job where jobname = 'caoba-mercado-respaldo';
select cron.schedule('caoba-mercado-respaldo', '50 12-22/2 * * 1-5', $$select mercado.disparar_corrida()$$);
