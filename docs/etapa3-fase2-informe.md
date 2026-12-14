# Caoba · Etapa 3 · Fase 2: combinar los cambios de varios dispositivos registro por registro

Fecha: 14 dic 2026 · Rama: `etapa3-fase2` (desde `main` en `ccb1b04`, con el PR 7 de rendimiento ya fusionado) · Aprobada por Dylan («Hazlo todo, todo aprobado», 14 dic).
Sin migraciones, sin cambios en la base de producción ni en la tabla `app_state`, sin cambios de diseño (una lista nueva dentro de «Tu cuenta» con componentes existentes).

## Qué cambia

Antes (fase 1): si dos dispositivos cambiaban datos, la app preguntaba «¿Qué datos quieres usar?» y uno de los dos conjuntos se reemplazaba completo.
Ahora: los cambios se **combinan solos**, registro por registro, y no se pierde nada.

| Caso | Resultado |
|---|---|
| Un gasto, ingreso, cuenta, pago de préstamo, meta… nuevo en cada dispositivo | Quedan los dos |
| Borrado en un dispositivo, sin cambios en el otro | Se borra |
| Borrado en uno y editado en el otro | Se conserva (prioridad: no perder información) y queda anotado |
| Mismo registro, campos distintos | Se combinan los campos |
| Mismo campo con valores distintos | Gana el cambio más reciente; el valor descartado queda anotado |
| Saldos de cuentas (`principal`) y tarjetas (`balance`) | Se combinan como diferencias: `base + (local − base) + (nube − base)`. Dos gastos de 300 en dos dispositivos restan 600 |
| Gasto fijo pagado, cobro confirmado o movimiento pendiente aceptado en los dos dispositivos | Queda uno solo y se revierte el efecto del otro en el saldo (campo `orig` en los registros nuevos) |
| Perfiles financieros guardados | Se combinan igual, dentro de cada perfil |

Las diferencias resueltas eligiendo un lado se pueden revisar en **Tu cuenta → Ver diferencias combinadas** (últimas 30, solo en ese dispositivo).

## Cómo funciona

- **Base de la fusión:** copia de la última versión que el dispositivo sincronizó (`{uid, rev, data}`), guardada en IndexedDB (base de datos `caoba`, almacén `kv`, clave `base`) para no ocupar el cupo de `localStorage`. Se actualiza en cada subida y descarga.
- **Al subir:** si la nube cambió (la escritura con versión de la fase 1 devuelve 0 filas), se baja la versión nueva, se combina con `fusionar(base, local, nube)` (`src/js/09b-fusion.js`, función pura) y se vuelve a subir. Hasta 3 intentos.
- **Sin base válida** (datos de una versión anterior de la app, otro usuario, base borrada): se pregunta como en la fase 1, sin sobrescribir nada.
- **Con un formulario abierto:** la combinación espera a que se cierre.
- **Dos pestañas del mismo navegador:** cada escritura local deja una marca (`alcancia.v1.v`). Si otra pestaña escribió, se combina antes de guardar (base = lo último que vio esa pestaña). Solo se reescribe si la pestaña aportó cambios, así no hay un ir y venir entre pestañas.
- **Descarga más liviana** (punto 3 propuesto por el hilo de rendimiento): al volver a la app primero se pide solo `updated_at`; el estado completo se baja únicamente si cambió.
- **Ids nuevos:** 12 caracteres con `crypto.getRandomValues` (antes 7 con `Math.random`). Los existentes se conservan.

## Archivos modificados

| Archivo | Cambio |
|---|---|
| `src/js/09b-fusion.js` (nuevo) | `fusionar()` de tres vías: registros, objetos, saldos por diferencia, borrados, duplicados de origen. |
| `src/js/09-nube.js` | Base en IndexedDB (`baseGet/baseSet/baseClear`), `mergeWith`, `pushOnce` combina y reintenta, `afterLogin` combina en vez de preguntar, `fetchRev` + `pullIfNewer` liviano, lista de diferencias (`openDiferencias`), sincronización entre pestañas (`tabSync`), `persistLocal` con marca de pestaña, `wipeLocal` borra base y diferencias. |
| `src/js/00-estado.js` | Guarda lo leído al arrancar (`tabRaw`, `tabV`) para la combinación entre pestañas. |
| `src/js/13-formularios.js` | `uid()` de 12 caracteres con generador criptográfico. |
| `src/js/05-categorias.js`, `src/js/10-resumen.js` | `orig` en gastos fijos pagados, cobros confirmados y pendientes aceptados. |
| `tests/web/fusion.js` (nuevo) | 21 comprobaciones unitarias de la fusión (sin navegador). |
| `tests/web/sincronizacion.js` | Reescrita para la fase 2: 37 comprobaciones con tres dispositivos y dos pestañas; verifica en cada paso que el saldo cuadra con los gastos. |
| `index.html`, `version.json`, `sw.js` | Compilados con `tools/build.py`. |

## Pruebas

- `tests/web/fusion.js`: 21/21.
- `tests/web/sincronizacion.js`: 37/37 (celular → computadora abierta, sin conexión + reconexión, cerrar sesión con pendientes, reintento automático, formulario abierto, reloj atrasado, datos sin versión, sin base → pregunta, dos pestañas, lista de diferencias, dispositivo nuevo sin duplicados y con saldo correcto).
- Suite completa (14 dic): 22 suites; todas sin fallas salvo `mercado2.js` (2 fallas de «Notas vigentes», que también fallan en `main` por depender de la fecha). `acct.js` actualizada: el caso de conflicto ahora combina sin preguntar (49/49).

## Límites y pendientes

- Un dato que cambió en los dos dispositivos se resuelve con «el más reciente» según el reloj de cada dispositivo; queda anotado para revisar.
- Si se borra una cuenta en un dispositivo mientras el otro registra un gasto con ella, la cuenta se conserva (el gasto la modificó) y queda anotado.
- Fase 3 (opcional, requiere autorización): versión e historial en el servidor. No se implementa aquí.
- Rendimiento: la combinación hace copias del estado completo; el hilo de rendimiento (su fase 3) ajustará `persistLocal`/`cloudData` sobre este código.
- Rama `seguridad` (aplazada): toca `00-estado.js`, `09-nube.js` y otros; habrá que integrar al retomarla.
