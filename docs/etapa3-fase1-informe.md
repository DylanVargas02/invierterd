# Caoba · Etapa 3 · Fase 1: frenar pérdidas de datos entre dispositivos

Fecha: 11 dic 2026 · Rama: `etapa3-sincronizacion` · Diagnóstico previo: `docs/etapa3-sincronizacion-diagnostico.md`.
Sin migraciones, sin cambios en la base de producción, sin cambios de diseño (solo textos nuevos con los componentes existentes).

## Qué cambia

| Problema del diagnóstico | Solución |
|---|---|
| P1, P2 · `pushNow` sobrescribía la nube a ciegas | La subida lleva la versión de la nube que este dispositivo vio (`S._rev`, el `updated_at` exacto que devolvió Supabase). Se escribe con `update … eq('updated_at', S._rev)`: si otro dispositivo escribió antes, la fila no cambia y se muestra el aviso de conflicto. Si no hay fila, `insert` (que falla si otro la creó). Ya no se usa `upsert`. |
| P3 · al reconectarse se subía todo a ciegas | El evento `online` usa la misma subida con versión. |
| P4 · cerrar sesión sin conexión borraba lo pendiente | `signOutHere` (y el botón de «Tu cuenta») no borra si quedan cambios sin subir: avisa y ofrece reintentar, descargar una copia, no cerrar sesión o cerrar y borrar (explícito). |
| P6 · relojes de dispositivos distintos | Para descargar se compara si la versión de la nube **cambió** (no si es «más nueva»). La hora que se envía es siempre posterior a la versión anterior. |
| P7 · guardados automáticos marcaban pendientes | La evaluación de alertas de Mercado y «novedades vistas» guardan solo en local; viajan con la próxima subida. |
| P11 · sin reintentos | Reintentos a los 5 s, 15 s, 1 min y 5 min mientras haya pendientes; además, al volver a la app y al reconectarse. Una sola subida a la vez (evita conflictos falsos). |
| P13 · datos remotos con un formulario abierto | Si hay una ventana abierta, lo que llega de la nube se aplica al cerrarla. |
| Pantalla fija | Con la app a la vista se revisa la nube cada 2 minutos. |
| Diálogo de conflicto | Mismas dos opciones, texto más claro y botón para descargar una copia de este dispositivo antes de elegir. |

Compatibilidad: los datos guardados por la versión anterior (sin `_rev`) se reconocen comparando `_synced` con la nube; si coinciden, se adopta la versión sin conflicto.

Límite conocido (se resuelve en la fase 2): ante un conflicto real, la persona todavía elige un conjunto completo y el otro se reemplaza; la diferencia es que ahora siempre se pregunta, nunca se pierde en silencio, y puede descargar una copia antes.

## Archivos modificados

| Archivo | Cambio |
|---|---|
| `src/js/09-nube.js` | Subida con versión (`pushNow`/`pushOnce`), reintentos (`scheduleRetry`), conflicto (`onConflict`, `openConflict`), descarga segura (`pullIfNewer`, `syncOnClose`), `afterLogin` con versión, estado `conflict`, «Sincronizar ahora» y «Cerrar sesión» seguros. |
| `src/js/27-menu-perfil.js` | `signOutHere` no borra pendientes; nueva hoja `openUnsaved`; cambiar de correo se detiene si no se pudo cerrar sesión. |
| `src/js/99-arranque.js` | `online` con subida segura; revisión cada 2 minutos con la app a la vista. |
| `src/js/13-formularios.js` | `close()` llama a `syncOnClose()`. |
| `src/js/00-estado.js` | `blank()` conserva la versión de la nube del dispositivo (guía y «borrar todo»). |
| `src/js/23-respaldo.js` | El respaldo no incluye `_rev`; restaurar conserva la versión del dispositivo. |
| `src/js/04-mercado.js`, `src/js/29-novedades.js` | Guardados automáticos sin marcar pendientes. |
| `tests/web/sincronizacion.js` (nuevo) | 33 comprobaciones con tres dispositivos y nube simulada solo en la prueba (con la misma regla de PostgREST). |
| `tests/web/acct.js` | El simulador de la nube ahora entiende `insert` y `update` con filtro (antes solo `upsert`). |
| `index.html`, `version.json`, `sw.js` | Compilados con `tools/build.py`. |

## Pruebas

- `tests/web/sincronizacion.js`: celular → computadora abierta; varios gastos sin conexión + cambio en el otro + reconexión; cerrar sesión con pendientes; reintento automático; formulario abierto; reloj atrasado; datos de la versión anterior; dispositivo nuevo; cerrar sesión normal; nunca `upsert`.
- Suite completa `tests/web/run.sh` (11 dic 2026): 20 suites, 541 comprobaciones, 0 fallas.
- 14 dic 2026: rama actualizada con `main` (incluye el PR 5 de Notas BCRD), sin conflictos; suite completa repetida: 539 de 541. Las 2 fallas son de `mercado2.js` («Notas vigentes con rendimiento listadas»), fallan igual en `main` al 14 dic (la prueba depende de la fecha de hoy frente a datos fijos) y no tocan la sincronización; quedan para el hilo de Datos/Mercado.

## Validación manual

- 14 dic 2026: Dylan probó la sincronización entre dispositivos y la dio por buena («ya probé la sincronización»).

## Pendiente y dependencias

- Fusionar el PR 6 publica la web (GitHub Pages) y la base de la app Android: solo con la aprobación de Dylan.
- Fase 2 (fusión por registros) cuando apruebes; fase 3 (migración opcional) requiere autorización.
- Rama `seguridad` (aplazada): toca `00-estado.js`, `09-nube.js`, `22-nativo.js`, `27-menu-perfil.js`, `99-arranque.js`; habrá que integrar al retomarla.
