-- Caoba · datos de cada usuario (app_state) y «Eliminar mi cuenta» (delete_my_account).
--
-- Se crearon a mano en el panel de Supabase en noviembre de 2026 y no estaban versionados. Esta migración permite
-- reconstruirlos en un proyecto nuevo y NO cambia nada en un proyecto donde ya existen:
--   · la tabla, su RLS y sus permisos solo se crean si la tabla no existe; nunca se borra, vacía ni altera nada existente;
--   · las políticas solo se crean si la tabla no tiene ninguna;
--   · la función y sus permisos solo se crean si no existe (no se reemplaza la que está en producción).
-- Antes de aplicarla en producción, correr supabase/verificacion/20261208_app_state.sql y comparar con lo de abajo.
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
      data       jsonb not null default '{}'::jsonb,
      updated_at timestamptz not null default now()
    );
    alter table public.app_state enable row level security;
    revoke all on public.app_state from anon;
    grant select, insert, update, delete on public.app_state to authenticated;
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'app_state') then
    create policy "cada quien lee lo suyo"    on public.app_state for select to authenticated using (user_id = auth.uid());
    create policy "cada quien crea lo suyo"   on public.app_state for insert to authenticated with check (user_id = auth.uid());
    create policy "cada quien cambia lo suyo" on public.app_state for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
    create policy "cada quien borra lo suyo"  on public.app_state for delete to authenticated using (user_id = auth.uid());
  end if;
end $$;

-- 2. «Eliminar mi cuenta»: borra los datos y el usuario que llama. Nunca recibe un id: solo actúa sobre auth.uid().
--    Solo se crea si no existe; en producción se conserva la función actual y sus permisos.
do $$
begin
  if not exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
                 where n.nspname = 'public' and p.proname = 'delete_my_account') then
    execute $f$
      create function public.delete_my_account() returns void
      language plpgsql security definer set search_path = public, auth as $body$
      declare uid uuid := auth.uid();
      begin
        if uid is null then raise exception 'Sin sesión' using errcode = '42501'; end if;
        delete from public.app_state where user_id = uid;
        delete from auth.users where id = uid;
      end $body$
    $f$;
    revoke all on function public.delete_my_account() from public, anon;
    grant execute on function public.delete_my_account() to authenticated;
  end if;
end $$;
