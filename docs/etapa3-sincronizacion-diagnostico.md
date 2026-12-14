# Caoba · Etapa 3 · Sincronización entre dispositivos · Diagnóstico

Fecha: 11 dic 2026 · Rama: `etapa3-sincronizacion` (desde `main` en `02cd19a`) · Tipo: auditoría de solo lectura, sin cambios de código, base de datos ni web publicada.

Archivos revisados: `src/js/09-nube.js`, `00-estado.js`, `02-navegacion-graficos.js` (`applyVia`), `05-categorias.js`, `10-resumen.js`, `12-ahorros.js`, `18-perfiles.js`, `22-nativo.js`, `23-respaldo.js`, `27-menu-perfil.js`, `29-novedades.js`, `04-mercado.js`, `99-arranque.js`, `supabase/migrations/20261208_app_state_y_borrar_cuenta.sql`, `tests/web/*`.

---

## 1. Arquitectura actual de sincronización

| Pieza | Cómo funciona hoy |
|---|---|
| Estado | Un solo objeto `S` en memoria con todo: cuentas (`savings`), tarjetas (`cards`), préstamos (`loans` con `pays` anidados), gastos, ingresos, transferencias, fijos (`recurring`), cobros fijos (`paydays`), metas, recordatorios, alertas de mercado, perfiles (`profiles.store` guarda los perfiles inactivos completos), preferencias de interfaz. |
| Local | `localStorage['alcancia.v1']` = `JSON.stringify(S)` completo en cada `save()`. En Android, copia adicional en Capacitor Preferences con 400 ms de retraso (`nativeMirror`). |
| Nube | Tabla `public.app_state`: `user_id uuid PK`, `data jsonb`, `updated_at timestamptz`. Una fila por usuario con **todo** `S` (menos `onbDraft`). RLS: cada quien lee y escribe lo suyo. Sin columna de versión, sin trigger, sin historial. |
| Marcas de tiempo | `S._upd` = `Date.now()` del dispositivo en cada `save()`. `S._synced` = `_upd` que se subió o bajó por última vez. `S._owner` = id del usuario dueño de los datos locales. `updated_at` en la nube lo escribe **el cliente** con su reloj. |
| «Cambios pendientes» | Un único booleano implícito: `_upd > _synced`. No hay cola ni lista de qué cambió. |
| Saldos | **Guardados, no calculados.** `applyVia()` suma o resta en `cuenta.principal` y `tarjeta.balance` al crear, editar o borrar movimientos (con la tasa de cambio del momento). |
| Identificadores | `uid()` = 7 caracteres base 36 con `Math.random()`. Relaciones por texto: `via:'a:<id>'` (cuenta) o `'c:<id>'` (tarjeta); transferencias con `from`/`to`. |
| Borrados | Físicos (`filter`/`splice`), sin marca de borrado. |

Funciones clave (`09-nube.js`):

- `save()` → `_upd=now`, guarda local, `schedulePush()` (1,2 s de espera).
- `pushNow()` → `upsert({user_id, data:S, updated_at:_upd})` **sin condición**: reemplaza lo que haya en la nube. Si falla, solo marca `syncState='error'`.
- `pullIfNewer()` → si **no** hay cambios pendientes y `remote.updated_at > _synced`, reemplaza `S` completo (`applyRemote`). Si hay pendientes, no hace nada.
- `afterLogin()` (al iniciar sesión o al abrir la app con sesión guardada) → compara y: aplica lo remoto, sube lo local, o abre `openConflict()` («usar los de mi cuenta» o «usar los de este teléfono»; la otra opción se reemplaza completa).
- Disparadores: `visibilitychange` visible y `appStateChange` activo → `pullIfNewer`; evento `online` → `pushNow` si hay pendientes; botón «Sincronizar ahora»; cerrar sesión (`signOutHere`) → `pushNow` y luego borra local.

## 2. Flujo completo de datos

```
Usuario toca Guardar
  └─ código del formulario muta S (y applyVia muta saldos) ─ save()
       ├─ S._upd = reloj del dispositivo
       ├─ localStorage ← JSON(S)        (inmediato)
       ├─ Preferences  ← JSON(S)        (Android, +400 ms)
       └─ schedulePush (+1,2 s) ─ pushNow()
              └─ app_state.upsert(user_id, S completo, updated_at=_upd)   ← sobrescribe sin mirar
                    ├─ ok    → _synced=_upd
                    └─ error → syncState='error' (sin reintento programado)

Otro dispositivo
  ├─ al abrir con sesión  → afterLogin(): aplica / sube / pregunta (todo o nada)
  ├─ al volver a primer plano → pullIfNewer(): solo si NO tiene pendientes y remoto.updated_at > _synced
  └─ applyRemote(): S = remoto (reemplazo completo), conserva solo el tema
```

No hay sondeo periódico ni tiempo real: una pestaña de computadora que se queda abierta y visible nunca vuelve a leer la nube.

## 3. Problemas identificados

| # | Problema | Dónde | Gravedad |
|---|---|---|---|
| P1 | `pushNow()` sobrescribe la nube sin comprobar si otro dispositivo la cambió desde la última sincronización (no hay control de concurrencia). | `09-nube.js` `pushNow` | **Crítica** |
| P2 | Con cambios pendientes, `pullIfNewer()` no baja nada; el siguiente `pushNow()` borra lo del otro dispositivo. | `pullIfNewer` + `schedulePush` | **Crítica** |
| P3 | Al recuperar conexión, el evento `online` sube a ciegas lo acumulado sin conexión. | `99-arranque.js` | **Crítica** |
| P4 | Cerrar sesión sin conexión: `pushNow` falla en silencio y `wipeLocal()` borra igual los cambios no subidos. El botón «Cerrar sesión» de `openAccount()` ni siquiera intenta subir. | `27-menu-perfil.js` `signOutHere`, `09-nube.js` `#aOut` | **Crítica** |
| P5 | Resolución todo-o-nada: `openConflict` obliga a descartar un conjunto completo de datos. | `openConflict` | Alta |
| P6 | Se decide «qué es más nuevo» con relojes de dispositivos distintos (`updated_at` lo pone el cliente). Un reloj atrasado hace que el otro dispositivo nunca vea el cambio como nuevo. | `pushNow`, `pullIfNewer` | Alta |
| P7 | Guardados automáticos que no hizo la persona (evaluación de alertas de mercado `mkAlertEval`, `markNovSeen`, borrador de bienvenida) marcan el dispositivo como «con pendientes»: bloquean la descarga y provocan sobrescrituras. | `04-mercado.js:326`, `29-novedades.js:14` | Alta |
| P8 | Saldos almacenados (no derivados): cualquier fusión por registros que no trate los saldos como diferencias dejaría saldos incorrectos. | `applyVia` | Alta (condiciona el diseño) |
| P9 | Borrados físicos sin marca: una fusión ingenua «resucitaría» lo borrado. | 28 puntos con `filter`/`splice` | Alta (condiciona el diseño) |
| P10 | Duplicados semánticos posibles al fusionar: el mismo gasto fijo pagado o el mismo cobro confirmado en dos dispositivos crea dos registros con ids distintos (no guardan de qué fijo/cobro y mes vienen). | `05-categorias.js:145`, `10-resumen.js:200` | Media |
| P11 | Sin reintentos: un error de red o servidor estando en línea no se reintenta hasta el próximo guardado, el regreso a primer plano o el evento `online`. | `pushNow` | Media |
| P12 | Dos pestañas en la misma computadora: cada una tiene su `S` y la última que guarda pisa `localStorage` de la otra (no se escucha el evento `storage`). | `00-estado.js` | Media |
| P13 | `applyRemote` reemplaza `S` mientras puede haber un formulario abierto; ese formulario sigue editando objetos viejos y el cambio se pierde al guardar. | `applyRemote` | Media |
| P14 | Ids de 7 caracteres con `Math.random()`: colisión improbable por usuario, pero no garantizada al fusionar registros de varios dispositivos. | `13-formularios.js:27` | Baja |
| P15 | Cada cambio sube el estado completo (crece con el historial de movimientos). | `pushNow` | Baja hoy |
| P16 | No hay pruebas automáticas de sincronización entre dispositivos (las de `acct.js` solo cubren el inicio de sesión). | `tests/web` | Media |

Lo que sí funciona bien: el guardado local es inmediato y sobrevive al cierre de la app; `upsert` por `user_id` es idempotente (reintentos no crean filas duplicadas); RLS correcta; el caso «inicio de sesión con datos locales y remotos distintos» al menos pregunta.

## 4. Escenarios simulados

| Escenario | Qué pasa hoy | Resultado |
|---|---|---|
| 1. Cambio en el celular y luego en la computadora | Si la computadora tenía la app abierta y visible desde antes, no se enteró del cambio del celular. Al guardar en la computadora, `pushNow` sube su estado viejo + su cambio. El celular, al volver a primer plano, baja eso y el cambio del celular desaparece. Si la computadora se abrió de nuevo (o cambió de pestaña) antes de editar, sí baja primero y no hay pérdida. | **Pérdida silenciosa** (depende de la visibilidad) |
| 2. Los dos dispositivos editan a la vez el mismo registro | Ambos suben el estado completo; gana el último `upsert`. Se pierde no solo ese registro sino **todo** lo que el perdedor hizo desde su última sincronización. Con relojes desfasados, el perdedor puede no bajar nunca la versión ganadora y volver a pisarla. | **Pérdida silenciosa + divergencia** |
| 3. Un dispositivo desconectado registra varios movimientos | Se guardan localmente (bien). `pushNow` falla, queda «No se pudo guardar». No hay cola: solo `_upd > _synced`. | Correcto mientras no se cierre sesión |
| 4. Otro dispositivo modifica mientras el primero sigue desconectado | Sube sin problema. | Correcto |
| 5. Ambos recuperan conexión | El desconectado recibe el evento `online` y hace `pushNow` a ciegas: borra en la nube lo del escenario 4. El otro dispositivo, al volver a primer plano, baja eso y pierde sus propios cambios. Si en vez de reconectarse con la app abierta se reabre la app, `afterLogin` muestra el diálogo todo-o-nada: la persona igual pierde uno de los dos conjuntos. Si vuelve a escribir a mano lo perdido, pueden aparecer duplicados. | **Pérdida (silenciosa o forzada) + riesgo de duplicados** |
| 6. Inicio de sesión desde un dispositivo nuevo | Sin datos locales o con datos de ejemplo: baja todo, correcto. Si la persona ya había registrado algo en ese dispositivo sin cuenta: diálogo todo-o-nada. | Correcto / pérdida forzada |
| Extra: cerrar sesión sin conexión | `pushNow` falla en silencio y `wipeLocal` borra los pendientes. | **Pérdida definitiva** |
| Extra: dos pestañas abiertas | La última pestaña que guarda pisa a la otra en `localStorage` y luego en la nube. | Pérdida |

Sobre integridad (sección D): cuentas, saldos, gastos, ingresos, transferencias, tarjetas, préstamos con sus pagos, inversiones, metas, fijos, recordatorios y perfiles viajan **juntos** dentro del mismo JSON, así que hoy nunca quedan relaciones rotas ni ids cambiados: cuando hay pérdida, se pierde un bloque completo y coherente. El riesgo de romper relaciones (gasto que apunta a una cuenta borrada en otro dispositivo, saldo que no cuadra con los movimientos) aparece justamente al pasar a fusión por registros, y el diseño de abajo lo cubre.

## 5. ¿Es suficiente el modelo basado en `app_state`?

Como **transporte**, sí: una fila por usuario con RLS es simple, barata, compatible con el cifrado de extremo a extremo que vendrá después (el servidor no necesita leer los registros) y había 2 filas en producción al 8 dic. Lo que no alcanza es la **lógica** a su alrededor: subir sin control de versión y reemplazar el estado completo.

Recomendación: conservar `app_state` y cambiar la forma de escribir y de combinar, no pasar todavía a una tabla por registro. Una tabla por registro (`app_records`) multiplicaría migraciones, políticas, consultas y casos borde, y chocaría con el cifrado futuro (o se cifra registro por registro o el servidor ve la estructura). Se deja como fase opcional si algún día el tamaño del JSON o la cantidad de dispositivos lo justifica.

## 6. Arquitectura recomendada

Tres piezas, todas en el cliente y compatibles con la infraestructura actual:

**a) Escritura con control de versión (compare-and-swap).**
Guardar en local el `updated_at` exacto que devolvió la nube en la última sincronización (`S._rev`). Subir con `update(...).eq('user_id',id).eq('updated_at',S._rev).select('updated_at')`: si devuelve 0 filas, otro dispositivo escribió antes → no se sobrescribe; se baja, se fusiona y se reintenta. Funciona **sin migración**. Con la migración opcional (punto 8) se suma una columna `version` que la base incrementa, y `updated_at` pasa a ser la hora del servidor, eliminando el problema de relojes.

**b) Fusión de tres vías por registros (base / local / remoto).**
Guardar una copia del último estado sincronizado (`alcancia.v1.base` en `localStorage`). Al haber conflicto, para cada colección con `id` (cuentas, tarjetas, préstamos y sus pagos, gastos, ingresos, transferencias, fijos, cobros fijos, metas, recordatorios, alertas, y lo mismo dentro de cada perfil guardado):

- nuevo en un lado → se agrega;
- borrado en un lado y sin cambios en el otro → se borra (la base permite saberlo sin marcas de borrado);
- borrado en un lado y editado en el otro → **se conserva** y se avisa (prioridad a no perder información);
- editado en los dos lados, campos distintos → se combinan los campos;
- editado en los dos lados, mismo campo → gana el más reciente y el valor perdido queda en un registro de conflictos que la persona puede revisar.

Saldos (`principal` de cuentas, `balance` de tarjetas): se combinan como diferencias, `base + (local − base) + (remoto − base)`, que es exactamente lo que hace `applyVia` sumando y restando. Así un gasto en el celular y otro en la computadora descuentan los dos.

Valores sueltos (nombre, presupuesto, tasas, preferencias): el lado que cambió respecto a la base; si cambiaron los dos, el más reciente.

**c) Ciclo de sincronización seguro.**
- Subir solo con CAS; si hay conflicto: bajar → fusionar → subir.
- Bajar también cuando hay pendientes (para fusionar), además de al volver a primer plano y cada pocos minutos mientras la app está visible.
- Reintentos con espera creciente (5 s, 15 s, 1 min, 5 min) mientras haya pendientes; idempotentes porque la escritura es por versión.
- Cerrar sesión: si hay pendientes y no se pueden subir, **no borrar**; avisar y ofrecer reintentar o descargar respaldo.
- No aplicar lo remoto con un formulario abierto: se aplica al cerrarlo.
- Guardados automáticos (alertas, novedades vistas) no marcan pendientes financieros por sí solos.
- Escuchar el evento `storage` para que dos pestañas no se pisen.
- Ids nuevos con `crypto.randomUUID()` (los existentes se conservan).
- Gastos de fijos y cobros confirmados guardan su origen (`rec:<id>:<mes>`, `pd:<id>:<fecha>`) para que la fusión detecte el duplicado.
- El diálogo «¿Qué datos quieres usar?» se reemplaza por fusión automática; se mantiene como respaldo solo si la fusión falla.

## 7. Archivos y tablas a modificar

| Archivo | Cambio |
|---|---|
| `src/js/09-nube.js` | `pushNow` con CAS, `pullIfNewer` con fusión, `afterLogin` sin todo-o-nada, reintentos, `#aOut` seguro, aplicar remoto diferido. |
| `src/js/09b-fusion.js` (nuevo) | Función pura `fusionar(base, local, remoto)` + registro de conflictos. |
| `src/js/00-estado.js` | `save()` distingue cambios financieros de preferencias; copia base; evento `storage`. |
| `src/js/13-formularios.js` | `uid()` con `crypto.randomUUID()` (con respaldo). |
| `src/js/05-categorias.js`, `10-resumen.js` | Guardar origen del gasto fijo / cobro confirmado. |
| `src/js/27-menu-perfil.js` | `signOutHere` no borra si quedan pendientes. |
| `src/js/99-arranque.js`, `22-nativo.js` | `online` y regreso a primer plano usan el ciclo nuevo; sondeo suave. |
| `src/js/04-mercado.js`, `29-novedades.js` | Guardados automáticos sin marcar pendientes financieros. |
| `src/js/23-respaldo.js` | Excluir `_rev`/base del respaldo exportado. |
| `tests/web/sincronizacion.js`, `tests/web/fusion.js` (nuevos), `tests/web/run.sh` | Pruebas (punto 9). |
| Tabla `app_state` | Solo con migración opcional (punto 8). Sin ella, no cambia. |

Sin cambios de diseño visual salvo textos del estado de sincronización y el aviso de conflictos revisables (con los componentes existentes).

## 8. Migraciones

La fase 1 y 2 **no necesitan migración**. Se propone una migración opcional y no destructiva, para aplicar solo con tu autorización y tras copia de seguridad:

`supabase/migrations/2026MMDD_app_state_version_historial.sql`
1. `alter table app_state add column if not exists version bigint not null default 0;`
2. Trigger `before update`: `version = old.version + 1`, `updated_at = now()` (hora del servidor).
3. Tabla `app_state_historial (user_id, version, data, guardado)` con RLS de solo lectura propia y trigger que copia la versión anterior antes de cada actualización, conservando las últimas 20 por usuario. Permite recuperar cualquier dato pisado.

Prueba en `supabase/pruebas/probar_migraciones.sh` (Postgres local): idempotencia, RLS, que no altera filas existentes y que un `update` con versión vieja no afecta filas.

## 9. Pruebas automatizadas y validación

- **Unitarias de fusión** (`tests/web/fusion.js`, Node): alta en un lado, borrado en un lado, borrado contra edición, edición de campos distintos y del mismo campo, saldos por diferencia, pagos de préstamos anidados, perfiles guardados, duplicado de fijo pagado en dos lados, ids que no existen en la base.
- **Integración con dos dispositivos** (`tests/web/sincronizacion.js`, Playwright): dos contextos de navegador contra un `app_state` simulado **solo en la prueba** (ruta interceptada con semántica de CAS), que reproducen los 6 escenarios y los extras (cerrar sesión sin conexión, dos pestañas, formulario abierto). Cada caso verifica: ningún movimiento perdido, ninguno duplicado, saldos = saldo inicial + movimientos, relaciones `via` válidas.
- **Regresión**: correr la suite completa (`tests/web/run.sh`), en especial `acct.js`, `etapa46.js` y `registro.js`.
- **Validación manual** antes de aprobar: cuenta de ensayo en producción (no tus datos), celular + computadora, modo avión, los 6 escenarios con una lista de verificación.

## 10. Plan por fases

| Fase | Contenido | Migración | Riesgo |
|---|---|---|---|
| **1. Frenar pérdidas** | CAS en `pushNow`; no subir a ciegas en `online`; cerrar sesión no borra pendientes; reintentos con espera; guardados automáticos sin marcar pendientes; no aplicar remoto con formulario abierto; pruebas de los escenarios de pérdida. Mientras no exista fusión, un conflicto detectado abre el diálogo actual (sin sobrescribir en silencio). | No | Bajo |
| **2. Fusión por registros** | `09b-fusion.js` con base de tres vías, saldos por diferencia, registro de conflictos revisable, origen de fijos/cobros, `randomUUID`, evento `storage`, pruebas unitarias y de dos dispositivos. Reemplaza el todo-o-nada. | No | Medio |
| **3. Endurecer en servidor** (opcional) | Migración de versión, hora del servidor e historial de 20 versiones; recuperar una versión anterior desde Ajustes. | Sí, con autorización | Bajo |
| 4. Tabla por registro (solo si hace falta) | Reevaluar si el JSON supera ~1 MB o hay muchos dispositivos por usuario. | Sí | Alto |

Cada fase en su propio PR, con pruebas y punto de control, sin pasar a la siguiente sin tu verificación.

## Dependencias y configuraciones pendientes

- **Rama `seguridad` (etapa aplazada, no fusionada):** modifica `00-estado.js`, `09-nube.js`, `22-nativo.js`, `27-menu-perfil.js` y `99-arranque.js` (bóveda local). La etapa 3 tocará los mismos archivos; si la seguridad se retoma después, habrá que integrar con cuidado (la fusión trabaja sobre `S` en memoria y no depende de cómo se guarda localmente). No se implementa nada de seguridad aquí.
- **Cifrado de extremo a extremo (aplazado):** el diseño propuesto fusiona en el cliente, así que sigue funcionando si después la nube solo guarda un bloque cifrado.
- **Fase 3:** requiere tu autorización para aplicar la migración en producción y una copia previa de `app_state`.
- **Validación manual:** requiere una cuenta de ensayo y dos dispositivos.
- **PR 5** (subasta BCRD) sigue abierto e independiente de esta etapa.
