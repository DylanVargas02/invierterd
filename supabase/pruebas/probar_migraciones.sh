#!/usr/bin/env bash
# Prueba la migración de app_state y delete_my_account en un Postgres 16 local vacío, con los roles y el esquema auth de Supabase simulados.
# Comprueba: que crea todo en un proyecto nuevo, que es idempotente, que no altera una instalación existente distinta,
# que la seguridad por fila aísla a cada usuario y que «Eliminar mi cuenta» borra solo al que llama.
set -euo pipefail
cd "$(dirname "$0")/../.."
BIN=${PG_BIN:-/usr/lib/postgresql/16/bin}
D=$(mktemp -d); PORT=${PG_PORT:-5499}; USR=$(id -un)
if [ "$USR" = root ]; then chown postgres "$D"; RUN="su postgres -c"; else RUN="bash -c"; fi
$RUN "$BIN/initdb -D $D -A trust -U postgres >/dev/null && $BIN/pg_ctl -D $D -o '-p $PORT -k /tmp' -l $D/log start >/dev/null"
trap '$RUN "$BIN/pg_ctl -D $D stop -m fast >/dev/null" || true; rm -rf "$D"' EXIT
sleep 2
P="psql -h /tmp -p $PORT -U postgres -v ON_ERROR_STOP=1 -q -X"
M=supabase/migrations/20261208_app_state_y_borrar_cuenta.sql
base() {  # base de datos con lo mínimo de Supabase: roles, auth.users y auth.uid() leído de la sesión
  $P -c "create database $1" >/dev/null
  $P -d "$1" <<'SQL'
do $$ begin
  if not exists (select 1 from pg_roles where rolname='anon') then create role anon nologin; end if;
  if not exists (select 1 from pg_roles where rolname='authenticated') then create role authenticated nologin; end if;
end $$;
create schema auth;
create table auth.users (id uuid primary key, email text);
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
grant usage on schema auth to anon, authenticated; grant usage on schema public to anon, authenticated;
grant execute on function auth.uid() to anon, authenticated;
SQL
}
ok(){ echo "PASS $1"; }
falla(){ echo "FAIL $1"; FALLO=1; }
FALLO=0
A=11111111-1111-1111-1111-111111111111; B=22222222-2222-2222-2222-222222222222
como(){ printf "set role %s; set request.jwt.claim.sub = '%s';\n%s\n" "$2" "$3" "$4" | $P -d "$1" -t -A 2>&1 || true; }

# 1. Proyecto nuevo: crea tabla, RLS, políticas y función; aplicarla dos veces no cambia nada
base nuevo
$P -d nuevo -f $M; $P -d nuevo -f $M
[ "$($P -d nuevo -t -A -c "select count(*) from pg_policies where tablename='app_state'")" = 4 ] && ok "proyecto nuevo: 4 políticas, idempotente" || falla "políticas"
[ "$($P -d nuevo -t -A -c "select relrowsecurity from pg_class where oid='public.app_state'::regclass")" = t ] && ok "seguridad por fila activada" || falla "RLS"
$P -d nuevo -c "insert into auth.users values ('$A','a@x.com'),('$B','b@x.com')"
como nuevo authenticated $A "insert into app_state(user_id,data) values ('$A','{\"saldo\":1}');" >/dev/null
como nuevo authenticated $B "insert into app_state(user_id,data) values ('$B','{\"saldo\":2}');" >/dev/null
[ "$(como nuevo authenticated $A "select count(*) from app_state;")" = 1 ] && ok "A solo ve su fila" || falla "aislamiento lectura"
como nuevo authenticated $A "update app_state set data='{}' where user_id='$B';" >/dev/null
[ "$($P -d nuevo -t -A -c "select data->>'saldo' from app_state where user_id='$B'")" = 2 ] && ok "A no puede cambiar la fila de B" || falla "aislamiento escritura"
como nuevo authenticated $A "insert into app_state(user_id,data) values ('$B','{}') on conflict (user_id) do update set data=excluded.data;" | grep -q "row-level security" && ok "A no puede escribir con el id de B" || falla "insert ajeno"
como nuevo anon "" "select count(*) from app_state;" | grep -q "permission denied" && ok "sin sesión no se lee nada" || falla "anon"
como nuevo anon "" "select delete_my_account();" | grep -q "permission denied" && ok "sin sesión no se puede eliminar cuentas" || falla "anon rpc"
como nuevo authenticated $A "select delete_my_account();" >/dev/null
[ "$($P -d nuevo -t -A -c "select count(*) from auth.users where id='$A'")$($P -d nuevo -t -A -c "select count(*) from app_state where user_id='$A'")" = 00 ] && ok "«Eliminar mi cuenta» borra el usuario y sus datos" || falla "borrar"
[ "$($P -d nuevo -t -A -c "select count(*) from app_state where user_id='$B'")" = 1 ] && ok "los datos de otros usuarios quedan intactos" || falla "borrado ajeno"

# 2. Proyecto existente con otra definición (como producción): la migración no toca nada
base existente
$P -d existente <<SQL
create table public.app_state (user_id uuid primary key references auth.users(id) on delete cascade, data jsonb, updated_at timestamptz default now(), extra text);
alter table public.app_state enable row level security;
create policy "propia" on public.app_state for all to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
grant all on public.app_state to anon, authenticated;
insert into auth.users values ('$A','a@x.com');
insert into public.app_state values ('$A','{"movimientos":[1,2,3]}', '2026-11-30', 'x');
create function public.delete_my_account() returns void language sql security definer as \$\$ select 1 \$\$;
SQL
antes=$($P -d existente -t -A -c "select md5(string_agg(x,'|' order by x)) from (select column_name||data_type from information_schema.columns where table_name='app_state' union all select policyname from pg_policies where tablename='app_state' union all select grantee||privilege_type from information_schema.role_table_grants where table_name='app_state' union all select prosrc from pg_proc where proname='delete_my_account' union all select data::text||coalesce(extra,'') from public.app_state) t(x)")
$P -d existente -f $M
despues=$($P -d existente -t -A -c "select md5(string_agg(x,'|' order by x)) from (select column_name||data_type from information_schema.columns where table_name='app_state' union all select policyname from pg_policies where tablename='app_state' union all select grantee||privilege_type from information_schema.role_table_grants where table_name='app_state' union all select prosrc from pg_proc where proname='delete_my_account' union all select data::text||coalesce(extra,'') from public.app_state) t(x)")
[ "$antes" = "$despues" ] && ok "instalación existente: columnas, políticas, permisos, función y datos sin cambios" || falla "la migración alteró una instalación existente"

# 3. La consulta de verificación corre sin errores y no expone datos de usuarios
salida=$($P -d existente -t -A -f supabase/verificacion/20261208_app_state.sql)
echo "$salida" | grep -q "^filas|app_state|1$" && ! echo "$salida" | grep -q "movimientos" && ok "verificación: solo estructura y conteos, sin datos" || falla "verificación"
[ $FALLO = 0 ] && echo "Migraciones: todo bien" || { echo "Migraciones: con fallas"; exit 1; }
