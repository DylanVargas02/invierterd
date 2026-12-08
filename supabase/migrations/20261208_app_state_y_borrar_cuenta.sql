-- Caoba · datos de cada usuario (app_state) y «Eliminar mi cuenta» (delete_my_account).
--
-- Se crearon a mano en el panel de Supabase en noviembre de 2026 y no estaban versionados. Esta migración permite
-- reconstruirlos en un proyecto nuevo y NO cambia nada en un proyecto donde ya existen:
--   · la tabla, su RLS y sus permisos solo se crean si la tabla no existe; nunca se borra, vacía ni altera nada existente;
--   · las políticas solo se crean si la tabla no tiene ninguna;
--   · la función y sus permisos solo se crean si no existe (no se reemplaza la que está en producción).
-- Comparada el 8 dic 2026 con producción (supabase/verificacion/20261208_app_state.sql): columnas, llaves, RLS, las 4 políticas,
-- permisos y la función coinciden con lo de abajo (2 filas en app_state; no se aplicó ni hace falta aplicarla allí).
--
-- Estructura esperada por la app (src/js/09-nube.js):
--   upsert({user_id, data, updated_at}) · select('data,updated_at').eq('user_id', …) · rpc('delete_my_account')

-- 1. Tabla: una fila por usuario con todo su estado (JSON). Se borra sola si se borra el usuario.
--    Seguridad por fila: cada quien lee y escribe solo lo suyo; sin sesión, nada.
--    Todo dentro del «si no existe»: en producción (donde ya existe) no se toca la tabla, sus permisos ni su RLS.
do $$
begin
  if to_regclass('public.app_state') is null then
    create table public.app_state (
      user_id    uuid primary key references auth.users (id) on delete cascade,
      data       jsonb not null,
      updated_at timestamptz not null default now()
    );
    alter table public.app_state enable row level security;
    revoke all on public.app_state from anon;
    grant select, insert, update, delete on public.app_state to authenticated;
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'app_state') then
    create policy "leer lo propio"   on public.app_state for select to authenticated using ((select auth.uid()) = user_id);
    create policy "crear lo propio"  on public.app_state for insert to authenticated with check ((select auth.uid()) = user_id);
    create policy "editar lo propio" on public.app_state for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
    create policy "borrar lo propio" on public.app_state for delete to authenticated using ((select auth.uid()) = user_id);
  end if;
end $$;

-- 2. «Eliminar mi cuenta»: borra al usuario que llama y, en cascada, sus datos. Nunca recibe un id: solo actúa sobre auth.uid().
--    Solo se crea si no existe; en producción se conserva la función actual y sus permisos.
do $$
begin
  if not exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
                 where n.nspname = 'public' and p.proname = 'delete_my_account') then
    -- Igual a producción: borra el usuario de auth.users; su fila de app_state se borra en cascada (on delete cascade).
    execute $f$
      create function public.delete_my_account() returns void
      language sql security definer set search_path = '' as $body$
        delete from auth.users where id = (select auth.uid());
      $body$
    $f$;
    revoke all on function public.delete_my_account() from public, anon;
    grant execute on function public.delete_my_account() to authenticated;
  end if;
end $$;
