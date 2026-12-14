# Caoba · Etapa 4: rendimiento y optimización — diagnóstico

Fecha: 11 de diciembre de 2026 · Rama `etapa4-rendimiento` (creada desde `main` en `02cd19a`).
Alcance de esta entrega: **solo lectura y medición**. No se modificó ningún archivo de la app (`src/`, `android/`, `supabase/`, `tools/build.py`).
Lo único nuevo son los scripts de medición en `tools/perf/` y este documento.

Línea base de pruebas antes de medir: `tests/web/run.sh` → **508 comprobaciones, 0 fallas** (20 suites).

---

## 0. Cómo se midió (para poder repetirlo)

| Elemento | Detalle |
|---|---|
| Navegador | Chromium 158.0.8127.88 sin interfaz (Playwright 1.63), pantalla de teléfono 390×844, táctil |
| Máquina | Contenedor Linux, 4 núcleos Intel Xeon 2.1 GHz |
| CPU | Dos escenarios: **×1** (la máquina) y **×4** (ralentización de DevTools; aproximación a un Android de gama media, **no** equivale a un teléfono real) |
| Volumen | Datos de ejemplo de la app (`sample()`), y estados de carga con **1.000, 5.000 y 20.000 movimientos** (8 cuentas, 10 inversiones, 3 tarjetas, 1 préstamo; 3 años de historia; semilla fija). Son pruebas de carga, no datos de personas |
| Repeticiones | 5 corridas por tamaño (web) y 3 (copia Android `www/`); se informa la **mediana** |
| Mercado | Supabase no es alcanzable desde este entorno. Se usó la copia real de la base de prueba que ya usan las pruebas (`tests/web/datos`, datos hasta el 30/11/2026). Cuenta solicitudes y tamaño, **no** mide la latencia real de la red |
| Scripts | `tools/perf/medir.js` (inicio, reposo, pestañas, interacciones, guardado, Mercado), `tools/perf/cupo.js` (límite de almacenamiento local), `tools/perf/cobertura.js` (código usado al abrir) |
| Resultados crudos | `tools/perf/resultados/*.json` |

Repetir:
```bash
npm ci && python3 tools/build.py --native
python3 -m http.server 8775 --directory . &  python3 -m http.server 8776 --directory www &
NODE_PATH=<node_modules con playwright> node tools/perf/medir.js --cpu 4 --runs 5 --sizes 0,1000,5000,20000
NODE_PATH=... node tools/perf/medir.js --cpu 4 --runs 3 --target www
NODE_PATH=... node tools/perf/cupo.js 20000,30000,38000,45000   # y: cupo.js 20000 --lleno
NODE_PATH=... node tools/perf/cobertura.js
```
«sync» = trabajo síncrono de un toque (render + estilos + diseño forzado). Referencias usadas para juzgar: una tarea de más de 50 ms bloquea el hilo principal; una respuesta de más de 100 ms empieza a notarse.

**Qué no se pudo medir aquí:** el teléfono Android real (memoria, apertura en frío, WebView, cuadros perdidos), la red real hacia Supabase y GitHub Pages, y los planes de consulta de la base de producción. En la sección 5 está el método para que Dylan los mida.

---

## 1. Evaluación general

Con poco volumen, Caoba responde bien: con CPU ×4 cambiar de pestaña cuesta 12–35 ms y abrir la app deja el contenido pintado en ~0,25 s. Los problemas reales son cuatro, todos medidos:

1. **El usuario espera ~2,8–3,4 s para poder usar la app en cada apertura**, y casi todo es una pantalla de bienvenida con temporizador fijo (2,2 s + 0,45 s de salida), no trabajo real. El contenido ya está listo a los 0,13–0,78 s.
2. **El costo crece con la cantidad de movimientos.** A 20.000 movimientos y CPU ×4: Gastos › «Año» tarda **~250 ms** y crea **25.493 nodos** en la página; el Resumen en reposo consume **66 ms de CPU por segundo** (6,6 % de un núcleo, sin que el usuario haga nada); cada guardado cuesta ~64 ms solo en local y ~115 ms con la copia para la nube.
3. **El almacenamiento local se llena alrededor de 38.000 movimientos y el guardado falla en silencio**: la app muestra el cambio, pero no queda escrito en el teléfono ni avisa.
4. **Todo el código se carga al abrir**: un solo `index.html` de 1,05 MB (415 KB comprimido). Al abrir se usa el 33 % del JavaScript y el 9 % del CSS. La tarea más larga del arranque es de 276–351 ms con CPU ×4.

Mercado no muestra lentitud en el cálculo (~0,25 s con CPU ×4 sin red), pero cada visita tras 5 minutos vuelve a pedir **15 consultas en 19 solicitudes**, unos ~0,9 MB de datos.

---

## 2. Principales cuellos de botella (con evidencia)

### 2.1 Pantalla de bienvenida con temporizador fijo
`src/js/07-bienvenida.js` → `showSplash()`: `setTimeout(end, reduce?700:2200)` + 450 ms de salida. Se llama en cada arranque (`99-arranque.js`).

| CPU ×4 (mediana) | ejemplo | 1.000 | 5.000 | 20.000 |
|---|---|---|---|---|
| Primer pintado (FCP), ms | 228 | 244 | 252 | 320 |
| Fin del script principal (DCL), ms | 533 | 554 | 584 | 695 |
| Desaparece la bienvenida, ms | 3.112 | 3.170 | 3.188 | 3.289 |

En Android se suma a la pantalla de inicio nativa (`Theme.SplashScreen` en `android/app/src/main/res/values/styles.xml`): son **dos pantallas de bienvenida seguidas**.

### 2.2 Gastos/Ingresos por «Año» o «Período» dibujan todos los movimientos
`src/js/11-graficos-flujo.js` (vista de flujo): cada categoría lleva **todas** sus filas dentro de un `<details>` cerrado (`p.L.map(row)`), aunque nadie lo abra.

| 20.000 movimientos | Filas creadas | Nodos en la página | Tiempo CPU ×1 | Tiempo CPU ×4 |
|---|---|---|---|---|
| Mes | 147 | 1.163 | — | — |
| Año | **4.913** | **25.493** | 52 ms | **251 ms** |

Con 1.000 movimientos, «Año» crea 252 filas (40 ms con ×4).

### 2.3 Bucle «en vivo» que recalcula todo cada 100 ms
`src/js/14-ajustes-bucles.js` → `loop()` corre en cada cuadro y llama a `tickLive()` cada 100 ms. En el Resumen, `tickLive()` llama a `snapshot()` (`10-resumen.js`), que **recorre todos los gastos y crea un `Date` por cada uno** para sumar el mes, aunque eso no cambia de un instante a otro. Además provoca ~9 recálculos de diseño por segundo.

| Resumen en reposo | ejemplo | 1.000 | 5.000 | 20.000 |
|---|---|---|---|---|
| CPU ×1, ms de script por segundo | 3,9 | 5,0 | 7,1 | 16,9 |
| CPU ×4, ms de script por segundo | 12,7 | 18,4 | 27,7 | **65,6** |
| Diseños (layout) en 5 s | 44 | 44 | 44 | 44 |

En Android esto es batería: la app gasta CPU mientras el usuario solo mira el Resumen.

### 2.4 Guardado completo en cada cambio
`save()` → `persistLocal()` (`09-nube.js`) convierte **todo** el estado a texto y lo escribe en `localStorage`; si hay sesión, `pushNow()` hace otra copia completa (`cloudData()`: `JSON.parse(JSON.stringify(S))`) y la sube entera; en Android, `nativeMirror()` (`22-nativo.js`) la copia entera también a `Preferences`.

| CPU ×4, mediana | 1.000 | 5.000 | 20.000 |
|---|---|---|---|
| Tamaño del estado | 118 KB | 575 KB | 2.298 KB |
| Leer estado al abrir (`JSON.parse`) | 2,4 ms | 7,3 ms | 27 ms |
| `JSON.stringify` + `setItem` (cada cambio) | 2,8 ms | 13,7 ms | **64 ms** |
| Copia para la nube (`cloudData`) | 3,2 ms | 15,1 ms | 50 ms |

No se midió aquí la serialización interna de supabase-js ni el puente nativo de `Preferences` (requieren sesión real y teléfono).

### 2.5 Límite del almacenamiento local y fallo silencioso
Medido en Chromium: el cupo de `localStorage` es de **5.242.308 caracteres** por origen, compartido entre el estado, la caché de Mercado (~657 KB) y lo demás.

| Movimientos | Estado | Total local | Resultado |
|---|---|---|---|
| 20.000 | 2.298 KB | 2.956 KB | guarda |
| 30.000 | 3.452 KB | 4.110 KB | guarda |
| 38.000 | 4.375 KB | 5.033 KB | guarda (quedan ~90 KB, unos 750 movimientos) |
| 45.000 | 5.169 KB | — | no cabe |

Prueba de fallo (`cupo.js 20000 --lleno`): con el almacenamiento lleno, cambiar la moneda base muestra «Mostrando todo en dólares», pero lo guardado sigue en DOP (`cambioGuardado:false`) y **no hay ningún aviso**. `persistLocal()` atrapa el error y no hace nada. Supuesto: cada movimiento generado pesa ~118 bytes; los movimientos reales con notas o campos extra pesan más, así que el límite real puede llegar antes.

### 2.6 Arranque monolítico
- `index.html`: 1.049.420 bytes (414.800 comprimido con gzip 9). Contiene 566 KB de JS, 231 KB de CSS, 4 fuentes en base64 (126 KB) y 60 logos de entidades en base64 (120 KB).
- El JS no está minificado.
- Cobertura (`cobertura.js`, 1.000 movimientos): al abrir se ejecuta el **33 %** del JS y se usa el **9 %** del CSS; tras visitar las 5 pestañas, 40 % y 14 %.
- Tarea más larga al abrir (CPU ×4): 276 ms (ejemplo) a 336 ms (20.000). Tiempo de bloqueo en los primeros 5 s (TBT): 226–286 ms.
- Al cargar el script se leen también las cachés de Mercado (`04-mercado.js`, `19-mercado-real.js`) aunque no se visite Mercado (costo no aislado todavía; se mide en la fase 0).

### 2.7 Cada toque vuelve a dibujar la vista completa
`render()` (`03-credito.js`) reconstruye la pestaña con `innerHTML` y además vuelve a pintar las pestañas, aplica la identidad visual (`getComputedStyle`), ajusta textos (`fitBig`/`fitText`, que fuerzan diseño en bucle), sincroniza widgets y programa un `setTimeout(askConsent,1500)` nuevo cada vez.

| CPU ×4, sync (mediana) | ejemplo | 1.000 | 5.000 | 20.000 |
|---|---|---|---|---|
| Pestaña Resumen | 35 | 39 | 44 | **59** |
| Pestaña Movimientos | 25 | 27 | 37 | **55** |
| Pestaña Cuentas | 12 | 15 | 16 | 20 |
| Pestaña Inversión | 25 | 25 | 25 | 24 |
| Resumen › «Ver más» | 42 | 44 | 48 | **61** |
| Resumen › «1 año» | 29 | 40 | 42 | **68** |
| Gráfico «Anual» | 21 | 27 | 39 | **68** |
| Gastos › Ingresos | 28 | 31 | 32 | 39 |

Hoy está por debajo de 100 ms, pero varias acciones pasan de 50 ms (tarea larga) desde ~20.000 movimientos.

### 2.8 Mercado: muchas solicitudes y descarga completa cada 5 minutos
`loadMkt()` (`04-mercado.js`) lanza 15 consultas; las de series largas se paginan de 1.000 en 1.000 **una tras otra** (`restAll`). Con la copia de prueba: 19 solicitudes. Tamaño estimado con las columnas que pide la app: ~0,9 MB (tipo de cambio 5 años: 2.502 filas en 3 solicitudes seguidas; TBM: 1.608 filas en 2; promedios mensuales: 1.004 filas en 2; tasas por entidad: 145 KB; noticias: 91 KB). La copia vale 5 minutos (1 minuto si el dato está atrasado) y entonces se descarga todo otra vez.
(El simulador devuelve todas las columnas, por eso el script reporta 1,47 MB; la cifra útil es la estimada.)

### 2.9 Al volver a la app se descarga el estado completo para comparar una fecha
`pullIfNewer()` → `fetchRemote()` (`09-nube.js`) pide `data,updated_at` en cada `visibilitychange` y en cada regreso a la app en Android. Con 20.000 movimientos son ~2,3 MB solo para saber si hay algo nuevo. (No medido en red real; se deduce del código.)

### 2.10 Otros hallazgos menores
- `02-navegacion-graficos.js:84` usa `Math.min(...all)` sobre todos los movimientos para el rango «todo»: en V8 eso falla con `RangeError` a partir de ~125.000 elementos (probado). Hoy el cupo local llega antes, pero es frágil.
- La barra inferior usa `backdrop-filter: blur()` (`00-base.css:182`, `04-caoba.css:105`) sobre un fondo 94 % opaco. En WebView de gama baja puede costar cuadros al desplazarse. **Hipótesis**: hay que medirlo en el teléfono.
- El APK que se publica es de **depuración** (`.github/workflows/android.yml`: `assembleDebug`). Android advierte que las compilaciones depurables no representan el rendimiento real ([medir rendimiento](https://developer.android.com/topic/performance/measuring-performance), [`<profileable>`](https://developer.android.com/guide/topics/manifest/profileable-element)).
- `capacitor.config.json` tiene `webContentsDebuggingEnabled:false`: ni siquiera el APK de depuración se puede inspeccionar con `chrome://inspect`.

---

## 3. Problemas por impacto y prioridad

| # | Problema | Impacto medido | Esfuerzo | Riesgo | Prioridad |
|---|---|---|---|---|---|
| P1 | Bienvenida fija de 2,2 s | ~2,0 s de espera en cada apertura | Bajo | Bajo (decisión de marca) | **Alta** |
| P2 | Gastos «Año/Período» dibujan todas las filas | 251 ms y 25k nodos a 20k | Bajo | Bajo | **Alta** |
| P3 | `tickLive` recalcula todo cada 100 ms | 66 ms/s en reposo a 20k (×4) | Bajo | Bajo | **Alta** |
| P4 | Guardado falla en silencio sin cupo | Pérdida de cambios locales desde ~38k | Bajo | Medio (toca `09-nube.js`) | Alta, **bloqueada por la etapa 3** |
| P5 | Guardado completo y doble copia en cada cambio | 64 ms local + 50 ms nube a 20k | Medio | Medio (sincronización) | Media, **bloqueada por la etapa 3** |
| P6 | `pullIfNewer` baja todo el estado | ~2,3 MB por regreso a 20k (estimado) | Bajo | Medio | Media, **bloqueada por la etapa 3** |
| P7 | `render()` completo en cada toque | 55–68 ms en acciones frecuentes a 20k | Medio | Medio | Media |
| P8 | Arranque monolítico (1,05 MB, 33 % usado) | Tarea de 276–351 ms al abrir | Alto | Alto (build, sin conexión, SW) | Baja (solo si las fases 1–2 no alcanzan) |
| P9 | Mercado: 19 solicitudes, todo cada 5 min | ~0,9 MB por visita | Medio | Medio | Media |
| P10 | Copia nativa completa a `Preferences` | Sin medir (teléfono) | Bajo | Medio (toca `22-nativo.js`) | Por medir |
| P11 | `backdrop-filter` en la barra | Sin medir (hipótesis) | Bajo | Bajo (casi invisible) | Por medir |
| P12 | APK de depuración publicado | Sin medir | Bajo | Medio (firma y flujo) | Por medir, decisión de Dylan |
| P13 | `Math.min(...)` con listas enormes | Falla desde ~125k | Muy bajo | Muy bajo | Baja |

---

## 4. Diferencias entre Android y web

| Aspecto | Web (PWA) | Android (Capacitor) |
|---|---|---|
| Carga de la app | Service worker: `index.html` **primero de la red** (`fetch` con `no-cache`, sin tiempo límite). Con mala señal, la apertura espera a la red antes de usar la copia | Archivos locales del APK, sin red |
| supabase-js | Bajo demanda desde jsdelivr | Bajo demanda desde `vendor/` local |
| Bienvenida | Una (web, 2,2 s) | **Dos**: nativa + web |
| Copias del estado | `localStorage` | `localStorage` **y** `Preferences` (copia completa 400 ms después de cada guardado) |
| Tareas en segundo plano | Mercado solo al abrir la pestaña | `loadMarket()` a los 1,5 s, cada 30 min, y en cada regreso a la app; `pullIfNewer()` en cada regreso; widgets tras cada render (900 ms) |
| Compilación | Igual que el código fuente | APK **de depuración**, sin minificar, no inspeccionable |
| Medición en Chromium (×4) | Ver tablas | `www/` medido en el mismo Chromium da cifras iguales dentro del ruido (p. ej. Gastos «Año» a 20k: 251 web vs 249 www). **Esto solo confirma que el código es el mismo**; la diferencia real (WebView del teléfono, puente nativo, memoria) hay que medirla en el teléfono |

---

## 5. Métricas actuales y metodología

### 5.1 Línea base medida (CPU ×4, mediana de 5)
Las tablas de las secciones 2.1 a 2.7 son la línea base. Resumen de la más importante a 20.000 movimientos: bienvenida 3,29 s · TBT 286 ms · tarea máx. 336 ms · reposo 65,6 ms/s · Gastos «Año» 251 ms · guardado local 64 ms · memoria JS 11 MB.

### 5.2 Lo que Dylan debe medir en el teléfono (Android)
Usa un teléfono de gama media y anota modelo, versión de Android y versión de WebView (`adb shell dumpsys webviewupdate`). Repite cada medición 5 veces y toma la mediana. Hazlo con el APK actual y, si se aprueba, con una compilación release.

1. **Apertura en frío:** `adb shell am force-stop com.caobafinanzas.app` y luego `adb shell am start -W -n com.caobafinanzas.app/.MainActivity` → anota `TotalTime`. Mide hasta el primer cuadro nativo; para el tiempo hasta que la web es usable, cronometra en video (60 fps) desde el toque del ícono hasta que el Resumen responde.
2. **Memoria:** `adb shell dumpsys meminfo com.caobafinanzas.app` → «TOTAL PSS», «Native Heap», «Graphics». Al abrir, tras recorrer las 5 pestañas y tras abrir Mercado.
3. **Almacenamiento:** el APK actual es depurable, así que `adb shell run-as com.caobafinanzas.app du -sh app_webview shared_prefs` funciona. Anota el tamaño de `shared_prefs/CapacitorStorage.xml` (la copia nativa).
4. **Cuadros perdidos:** `adb shell dumpsys gfxinfo com.caobafinanzas.app reset`, desplázate 10 s por Movimientos y Mercado, y luego `adb shell dumpsys gfxinfo com.caobafinanzas.app` → «Janky frames».
5. **CPU en reposo:** `adb shell top -d 1 -n 30 | grep caoba` con el Resumen abierto y quieto, y luego con Cuentas abierta.
6. **Inspección de la WebView** (opcional): necesita una compilación solo de medición con `webContentsDebuggingEnabled:true`, que **no** se publica. Con ella, `chrome://inspect` → Performance da las mismas métricas que `medir.js` en el teléfono real.
7. **Con volumen:** para medir con 20.000 movimientos en el teléfono hace falta cargar un estado de prueba en una cuenta de ensayo, nunca en la tuya.

### 5.3 Web real
- [PageSpeed Insights](https://pagespeed.web.dev/) con la URL publicada, modo móvil: LCP, TBT y transferencia real (comprimida).
- Chrome DevTools en la app publicada con sesión iniciada, «Slow 4G» y CPU ×4: pestaña Network al abrir Mercado (número de solicitudes `rest/v1`, KB transferidos, tiempo hasta la última) y al volver a la pestaña (tamaño de la respuesta de `app_state`).

### 5.4 Supabase (solo lectura, en el editor SQL)
No se puede medir desde aquí. Consultas sugeridas, **solo `EXPLAIN`, sin cambiar nada**:
```sql
explain (analyze, buffers) select serie, fecha_ref, valor from public.mkt_obs
  where serie like 'simv.vc.%' and fecha_ref >= current_date - interval '14 months' order by fecha_ref;
explain (analyze, buffers) select serie, fecha_ref, valor from public.mkt_obs
  where serie in ('bcrd.usd_dop.compra.diaria','bcrd.usd_dop.venta.diaria') and fecha_ref >= current_date - interval '5 years' order by fecha_ref limit 1000;
explain (analyze, buffers) select * from public.mkt_fondos;
select pg_size_pretty(avg(pg_column_size(data))::bigint), max(pg_column_size(data)) from public.app_state;
```
Hay índice `(serie, fecha_ref desc)` en `mercado.observaciones`; falta confirmar si el `like 'simv.vc.%'` lo usa (depende de la intercalación de la base). No se propone ningún índice nuevo hasta ver estos planes.

---

## 6. Mejoras recomendadas

1. **Bienvenida que termina cuando la app está lista** (P1): mostrarla un mínimo corto (p. ej. 600–800 ms, a decidir por Dylan) en vez de 2,2 s fijos. En Android, valorar dejar solo la nativa. Cambia la sensación de inicio sin tocar datos.
2. **Filas bajo demanda en Gastos/Ingresos** (P2): crear las filas de una categoría solo cuando se abre su `<details>`. Mismos totales, mismos datos, menos nodos.
3. **Bucle en vivo barato** (P3): calcular una vez por render lo que no cambia en el tiempo (gastos del mes, préstamos, tarjetas) y en cada tic actualizar solo lo que sí crece (intereses). Detener el `requestAnimationFrame` en las vistas sin valores en vivo. Los cálculos financieros no cambian; solo se evita repetirlos.
4. **Menos trabajo por toque** (P7): no reaplicar la identidad visual ni reprogramar `askConsent` en cada render; `fitText` sin bucle de diseño forzado; «Ver más» que agregue filas en vez de redibujar la vista.
5. **Guardado y sincronización** (P4, P5, P6, P10), **coordinados con la etapa 3**: avisar cuando el guardado local falla por cupo; una sola conversión a texto por guardado compartida entre local, nube y copia nativa; `pullIfNewer` que pida primero solo `updated_at`.
6. **Mercado** (P9): no volver a pedir series históricas completas cada 5 minutos; pedir solo las filas nuevas desde la última fecha guardada. Mismos datos, menos descarga.
7. **Arranque** (P8): leer las cachés de Mercado solo cuando se necesiten. Minificación y carga por módulos solo si las fases anteriores no alcanzan las metas.
8. **Android** (P11, P12): medir antes de decidir el desenfoque de la barra y la compilación release.
9. **Robustez** (P13): calcular mínimo y máximo con un recorrido, no con `...`.

---

## 7. Archivos y componentes a modificar

| Mejora | Archivos | ¿Choca con otra etapa? |
|---|---|---|
| 1 Bienvenida | `src/js/07-bienvenida.js` (si se puede, sin tocar `99-arranque.js`); en Android, `styles.xml` | `99-arranque.js` lo toca el PR 6 y la rama `seguridad` → evitarlo |
| 2 Filas bajo demanda | `src/js/11-graficos-flujo.js` | No |
| 3 Bucle en vivo | `src/js/14-ajustes-bucles.js`, `src/js/10-resumen.js` (`snapshot`) | No |
| 4 Render | `src/js/03-credito.js` (`render`), `src/js/11-graficos-flujo.js` (`fitText`), `src/js/10-resumen.js` («Ver más») | No |
| 5 Guardado y sincronización | `src/js/09-nube.js`, `src/js/22-nativo.js`, `src/js/00-estado.js` | **Sí**: PR 6 (etapa 3) y rama `seguridad` tocan los tres. Queda como dependencia |
| 6 Mercado | `src/js/04-mercado.js`, `src/js/19-mercado-real.js`, `src/js/21-widgets.js` | PR 5 (subasta BCRD) puede tocar Mercado: revisar antes |
| 7 Arranque | `tools/build.py`, `tools/assemble.py`, `src/shell.html` | No, pero afecta al service worker y al uso sin conexión |
| 8 Android | `src/css/00-base.css`, `src/css/04-caoba.css`, `.github/workflows/android.yml`, `android/app/build.gradle` | La firma release depende de los secretos de firma |
| 9 Robustez | `src/js/02-navegacion-graficos.js` | No |
| Medición | `tools/perf/*` (ya creado) | No |

---

## 8. Riesgos de cada optimización

| Mejora | Riesgo | Cómo se controla |
|---|---|---|
| Bienvenida más corta | Cambio visible de marca; en equipos lentos puede verse un parpadeo | Mínimo configurable; decisión de Dylan; capturas antes y después |
| Filas bajo demanda | Una categoría abierta (se recuerda en `openCat`) debe mostrar sus filas al volver; pruebas que buscan filas ocultas | Crear las filas de las categorías ya abiertas; correr la suite completa |
| Bucle en vivo | Que un valor en vivo deje de actualizarse o quede desfasado tras un cambio | Invalidar el cálculo en cada `render()`; comparar cifras al centavo antes y después |
| Menos trabajo por toque | Que un cambio de identidad o tema deje de aplicarse | Aplicarlo solo cuando cambie; pruebas de identidades (`v3`, `v3b`) |
| Guardado y sincronización | Pérdida o mezcla de datos | **No se toca hasta cerrar la etapa 3**; pruebas de la etapa 3 |
| Mercado incremental | Datos corregidos en origen (`reemplaza_a`) que no se vean si solo se piden filas nuevas | Pedir también las filas con fecha de captura reciente, o recarga completa diaria; pruebas `mercado2`–`mercado9` |
| Arranque por módulos | Romper el uso sin conexión, el artefacto de un solo archivo o el service worker | Solo como última fase; prueba sin conexión obligatoria |
| `backdrop-filter` | Cambio visual mínimo | Solo si la medición en el teléfono lo justifica |
| APK release | Firma distinta impide instalar encima | Depende de los secretos de firma (ya documentado); decisión de Dylan |

Regla común: **ninguna optimización cambia una fórmula**. Se compararán al centavo los totales visibles (patrimonio, gastos del mes, intereses, saldos) antes y después en los estados de 1.000, 5.000 y 20.000 movimientos.

---

## 9. Plan por fases

Cada fase: rama propia o commits separados en `etapa4-rendimiento`, suite completa (`tests/web/run.sh`), `tools/perf/medir.js --cpu 4 --runs 5`, comparación con esta línea base y documento de resultados. Sin merge.

- **Fase 0 · Medición (sin cambios en la app).** Dejar `tools/perf/` y esta línea base en la rama. Dylan mide el teléfono (sección 5.2) y PageSpeed (5.3), y corre los `EXPLAIN` (5.4). Agregar una comprobación automática que guarde los totales visibles por pestaña para vigilar la precisión.
- **Fase 1 · Volumen (P2, P3, P13).** Filas bajo demanda, bucle en vivo barato y `Math.min`. Archivos sin choque con otras etapas.
- **Fase 2 · Inicio y toques (P1, P7, caché de Mercado al abrir).** La bienvenida, solo con la duración que apruebe Dylan.
- **Fase 3 · Guardado y sincronización (P4, P5, P6, P10).** **Después** de fusionar la etapa 3 y coordinado con ella.
- **Fase 4 · Mercado (P9).** Carga incremental, y un índice solo si los `EXPLAIN` lo piden, como migración que requiere la autorización de Dylan.
- **Fase 5 · Arranque y Android (P8, P11, P12).** Solo si las metas no se alcanzan y con los datos del teléfono.

---

## 10. Criterios cuantificables de mejora

Medidos con `tools/perf/medir.js --cpu 4 --runs 5` (mediana), salvo donde se indique.

| Métrica | Hoy | Meta | Fase |
|---|---|---|---|
| Gastos «Año», 20k movimientos | 251 ms · 25.493 nodos | ≤ 80 ms · ≤ 3.000 nodos | 1 |
| Resumen en reposo, 20k | 65,6 ms/s | ≤ 20 ms/s | 1 |
| Resumen en reposo, ejemplo | 12,7 ms/s | ≤ 8 ms/s | 1 |
| Cualquier toque medido, 20k (pestañas, «Ver más», «1 año», «Anual») | hasta 68 ms | ≤ 50 ms (ninguna tarea larga) | 1–2 |
| App usable tras abrir (fin de bienvenida), web | 3,1–3,3 s | ≤ 1,2 s (según la duración que apruebe Dylan) | 2 |
| TBT de los primeros 5 s, ejemplo | 226 ms | ≤ 150 ms | 2 |
| Guardado local por cambio, 20k | 64 ms (+50 ms de copia para la nube) | ≤ 35 ms en total | 3 |
| Guardado con almacenamiento lleno | falla sin aviso | aviso visible al usuario, 0 cambios perdidos sin aviso | 3 |
| Regreso a la app con sesión, 20k | descarga ~2,3 MB (estimado) | ≤ 1 KB si no hay cambios | 3 |
| Mercado, segunda visita después de 5 min | 19 solicitudes · ~0,9 MB | ≤ 50 KB si no hay datos nuevos | 4 |
| Android: apertura en frío, memoria PSS, cuadros perdidos | por medir (fase 0) | −20 % apertura; < 5 % cuadros perdidos; PSS sin subir | 0 → 5 |
| Pruebas existentes | 508/508 | 508/508 + nuevas | todas |
| Precisión | — | totales visibles idénticos al centavo en 1k, 5k y 20k | todas |

---

## Configuraciones externas pendientes
- Mediciones en un teléfono Android real (sección 5.2).
- PageSpeed Insights y DevTools sobre la app publicada (5.3).
- `EXPLAIN` en el editor SQL de Supabase (5.4), solo lectura.
- Si se aprueba: compilación de medición con `webContentsDebuggingEnabled:true` (no publicar) y, más adelante, compilación release firmada.

## Dependencias con otras etapas
- **Etapa 3 (PR 6, sin fusionar)** toca `00-estado.js`, `09-nube.js`, `22-nativo.js`, `27-menu-perfil.js` y `99-arranque.js`. Las mejoras de guardado y sincronización (P4, P5, P6, P10) esperan a que se fusione.
- **Seguridad (rama `seguridad`, aplazada)** toca los mismos archivos: no se tocan aquí.
- **PR 5 (subasta BCRD)** puede tocar Mercado: revisar antes de la fase 4.

---

# Fase 1 · Volumen — resultados (12 de diciembre de 2026)

Aprobada por Dylan el 11/12. Sin merge.

## Cambios
| Archivo | Cambio |
|---|---|
| `src/js/11-graficos-flujo.js` | Gastos/Ingresos («Mes», «Año», «Período», por categoría o por cuenta): las filas de cada grupo se crean **al abrirlo**. Los grupos que la persona dejó abiertos (`openCat`) se dibujan con sus filas como antes. Al abrir uno, se enlazan sus filas para editar (`bindEdit`). |
| `src/js/10-resumen.js` | `snapshot()` se separa en `totals(t)` (lo que crece en vivo) + `snapFixed()` (préstamos, tarjetas, gastos del mes). Mismas fórmulas, mismo resultado. |
| `src/js/14-ajustes-bucles.js` | El bucle en vivo del Resumen reutiliza `snapFixed()` y solo recalcula lo que crece. Se recalcula con cada `render()`, al cambiar el día y con cualquier `save()` (`S._upd`), moneda base o tasa. |
| `src/js/03-credito.js` | `render()` invalida esa parte fija (`liveFix=null`). |
| `src/js/02-navegacion-graficos.js` | Rango «todo»: mínimo y máximo con un recorrido en vez de `Math.min(...lista)`; mismo resultado en 2.000 casos aleatorios y ya no falla con 200.000 movimientos. |
| `tests/web/rendimiento.js` | Prueba nueva (7 comprobaciones) con 20.000 movimientos. |
| `tools/perf/cifras.js` | Guardia de precisión: texto visible de 68 pantallas con la hora fija. |
| `tools/perf/medir.js` | Fecha fija opcional en `estado()` y aviso si la página se recarga sola durante una corrida. |
| `index.html`, `sw.js`, `version.json` | Compilados con `tools/build.py`, como en cada cambio de `src/`. |

No se tocó ningún archivo de la etapa 3 ni de la rama `seguridad` (`00-estado`, `09-nube`, `22-nativo`, `27-menu-perfil`, `99-arranque`).

## Precisión
`tools/perf/cifras.js` antes y después: **68 de 68 pantallas idénticas, carácter por carácter** (ejemplo, 1.000, 5.000 y 20.000 movimientos; Resumen, «Ver más», «1 año», Gastos mes/año/año anterior con todos los grupos abiertos, por cuenta, gráfico anual, Ingresos con intereses en vivo, Cuentas, Inversión, y las vistas en vivo 1 s después).

## Pruebas
- `tests/web/run.sh`: **512 de 515**. Las 3 fallas (`mercado2`: «Notas vigentes con rendimiento listadas», en 390 y 1440 px; `v3`: «intereses estimados») **también fallan en `main` sin estos cambios**: empezaron al pasar la fecha al 12/12 (las pruebas calculan lo esperado con la fecha del día y la copia de datos de prueba es fija). No se corrigen aquí; quedan anotadas como pruebas que dependen de la fecha.
- `tests/web/rendimiento.js`: 7 de 7.

## Medición (CPU ×4, `main` y fase 1 alternados en la misma sesión, 6 corridas cada uno, mediana)
| Métrica | ejemplo: main → fase 1 | 1000: main → fase 1 | 5000: main → fase 1 | 20000: main → fase 1 |
|---|---|---|---|---|
| Gastos «Año» | 30.0 → 25.8 | 43.6 → 33.0 | 83.5 → 36.4 | 251.5 → 59.4 |
| Reposo Resumen ms/s | 14.6 → 13.8 | 20.0 → 15.3 | 29.9 → 16.2 | 73.5 → 17.3 |
| Pestaña Resumen | 39.8 → 37.2 | 45.9 → 44.8 | 48.2 → 52.4 | 76.2 → 73.8 |
| Pestaña Movimientos | 40.0 → 42.7 | 44.8 → 42.2 | 55.1 → 59.0 | 82.3 → 75.8 |
| Resumen «Ver más» | 43.6 → 34.2 | 45.0 → 46.8 | 58.2 → 60.1 | 69.8 → 72.7 |
| Resumen «1 año» | 29.7 → 30.6 | 41.1 → 41.8 | 48.9 → 50.0 | 77.2 → 76.9 |
| Gráfico «Anual» | 22.5 → 22.2 | 30.2 → 28.9 | 41.5 → 39.4 | 71.1 → 68.4 |
| Gastos→Ingresos | 28.4 → 29.8 | 35.6 → 33.9 | 36.0 → 36.5 | 44.5 → 43.9 |
| TBT 5 s | 236.0 → 245.0 | 238.5 → 237.0 | 255.0 → 248.0 | 313.5 → 320.0 |
| DCL | 556.2 → 561.3 | 572.7 → 592.1 | 617.9 → 605.9 | 770.7 → 795.7 |
| Memoria JS MB | 5.4 → 5.7 | 6.7 → 6.6 | 7.4 → 8.2 | 13.6 → 10.9 |
corridas {'main': 24, 'fase1': 24}

(Tiempos en ms salvo donde se indica. Datos crudos en `tools/perf/resultados/fase1/`.)

## Contra los criterios de la sección 10
| Criterio | Meta | Resultado |
|---|---|---|
| Gastos «Año», 20k | ≤ 80 ms · ≤ 3.000 nodos | **59 ms · 409 nodos** ✅ |
| Resumen en reposo, 20k | ≤ 20 ms/s | **17,3 ms/s** ✅ |
| Resumen en reposo, ejemplo | ≤ 8 ms/s | 13,8 ms/s ❌ — con pocos datos el costo restante es actualizar el texto en pantalla 10 veces por segundo, no el cálculo. Se revisa en la fase 2 junto con el render |
| Toques ≤ 50 ms a 20k | ≤ 50 ms | Sin cambio (68–77 ms): es la fase 2 (render completo en cada toque) |
| Arranque, memoria | sin empeorar | Igual dentro del ruido; memoria JS a 20k baja de 13,6 a 10,9 MB |

## Nota de método
Una primera comparación daba el arranque de `main` mucho más rápido. Era un error del banco de pruebas: la copia de `main` servía un `version.json` de otra compilación, la app detectaba «versión nueva» y se recargaba sola, y se medía la segunda carga. Ahora `medir.js` avisa si la página se recarga durante una corrida, y la tabla de arriba se tomó con cada copia y su propio `version.json`. Además, la máquina estaba más lenta el 12/12 que el 11/12 (p. ej. pestaña Movimientos a 20k: 55 ms ayer y 82 ms hoy en el mismo `main`), por eso la comparación válida es la alternada del mismo día y no contra la línea base del día anterior.

---

# Fase 2 · Inicio y toques — resultados (14 de diciembre de 2026)

Aprobada por Dylan el 14/12 («todo aprobado»). Decidió que la bienvenida dure 1 segundo.

## Cambios
| Archivo | Cambio |
|---|---|
| `src/js/07-bienvenida.js` | La bienvenida se aparta a los **1.000 ms** (antes 2.200; 700 con movimiento reducido). La app ya está dibujada debajo. |
| `src/js/03-credito.js` (`render`) | La identidad visual (`applySkin`, que fuerza un cálculo de estilos) solo se vuelve a aplicar si cambió el tema, la identidad o el modo oscuro del sistema. Hay un solo temporizador pendiente para el aviso de estadísticas, en vez de uno nuevo por cada render. `fitBig` corre una sola vez por render (antes podía correr dos). |
| `src/js/14-ajustes-bucles.js` | `fitBig` restablece todas las cifras, mide una sola vez y corrige solo las que no caben. El bucle en vivo solo escribe en pantalla si el texto cambió. Cuando termina de cargar la fuente de la app, se vuelven a ajustar los tamaños. |
| `src/js/11-graficos-flujo.js` (`fitText`) | Mide todo de una vez; el bucle que achica la letra solo corre en los textos que no caben. |
| `src/js/10-resumen.js` (`bindMov`) | «Ver más» y los filtros de «Últimos» solo vuelven a dibujar esa sección, no todo el Resumen. |
| `tests/web/rendimiento.js` | 4 comprobaciones nuevas: la bienvenida, «Ver más» parcial, el filtro y la edición tras filtrar. |
| `tools/perf/` | `cifras.js` también compara el tamaño de letra calculado de las cifras que se ajustan; `medir.js` mide cuándo se puede usar la app y fuerza la recolección de basura antes de medir la memoria; `comparar.py` arma las tablas. |

No toca ningún archivo de la etapa 3 (`00-estado`, `09-nube`, `13-formularios`, `05-categorias`, `23-respaldo`).

## Precisión
`cifras.js` (68 pantallas, ahora con tamaños de letra): **65 idénticas**. Las 3 distintas son la primera pantalla del Resumen con 1.000, 5.000 y 20.000 movimientos: el patrimonio sale a **40,95 px** en vez de 38 px. Es una corrección. El primer ajuste se hacía antes de cargar la fuente de la app, y en `main` la cifra pasaba a 40,95 px con el siguiente toque. Ahora queda bien desde el inicio. El texto y las cifras son idénticos en las 68.

## Pruebas
`tests/web/run.sh`: **550 de 552**. Las 2 fallas son `mercado2` «Notas vigentes con rendimiento listadas», que depende de la fecha y también falla en `main`. `rendimiento`: 11 de 11.

## Medición (CPU ×4, `main` y fase 2 alternados, 6 corridas cada uno, mediana)
| Métrica | ejemplo: main → fase 2 | 1000: main → fase 2 | 5000: main → fase 2 | 20000: main → fase 2 |
|---|---|---|---|---|
| App usable (bienvenida apartada), ms | 2773.6 → 1556.0 | 2815.2 → 1578.6 | 2808.8 → 1616.2 | 3100.2 → 1789.5 |
| Primer pintado (FCP), ms | 296.0 → 276.0 | 304.0 → 274.0 | 298.0 → 304.0 | 426.0 → 414.0 |
| TBT 5 s, ms | 269.0 → 274.5 | 276.5 → 256.0 | 272.5 → 270.5 | 399.0 → 341.5 |
| Gastos «Año», ms | 30.9 → 35.0 | 35.5 → 38.2 | 46.6 → 44.1 | 66.4 → 67.4 |
| Reposo Resumen, ms/s | 18.9 → 13.3 | 20.0 → 17.7 | 20.8 → 18.9 | 21.4 → 20.0 |
| Pestaña Resumen, ms | 43.6 → 41.6 | 52.1 → 58.5 | 61.4 → 57.0 | 91.8 → 83.0 |
| Pestaña Movimientos, ms | 47.8 → 46.0 | 52.8 → 50.7 | 65.7 → 60.8 | 91.4 → 83.2 |
| Pestaña Cuentas, ms | 24.2 → 20.5 | 23.6 → 23.0 | 26.9 → 26.1 | 37.4 → 39.0 |
| Pestaña Inversión, ms | 40.6 → 34.6 | 40.1 → 37.6 | 41.0 → 36.1 | 46.2 → 40.3 |
| Resumen «Ver más», ms | 42.3 → 16.4 | 55.0 → 18.9 | 65.3 → 32.0 | 84.2 → 28.6 |
| Resumen «1 año», ms | 38.4 → 15.3 | 49.6 → 16.8 | 63.0 → 19.4 | 88.7 → 40.8 |
| Gráfico «Anual», ms | 33.9 → 27.8 | 38.9 → 37.3 | 45.3 → 47.2 | 69.7 → 73.1 |
| Gastos → Ingresos, ms | 37.2 → 35.1 | 41.8 → 39.9 | 40.3 → 43.4 | 46.1 → 46.9 |
| Memoria JS, MB | 5.7 → 5.3 | 6.7 → 6.6 | 8.2 → 8.2 | 10.9 → 22.6 |

Corridas: main 24, fase 2 24 (CPU ×4)

La memoria de la última fila no es comparable: depende de cuándo corrió el recolector de basura. Medida otra vez forzando la recolección, con el mismo recorrido y 20.000 movimientos, la memoria retenida es igual: 4,7 MB en `main` y 4,6 MB en la fase 2, con 834 nodos en ambas. Desde ahora `medir.js` fuerza la recolección antes de medir.

## Contra los criterios de la sección 10
| Criterio | Meta | Resultado |
|---|---|---|
| App usable tras abrir | ≤ 1,2 s | **1,56–1,79 s** (antes 2,77–3,10 s). No llega a la meta: con la bienvenida de 1 s que decidió Dylan, el mínimo es el arranque del script (~0,55–0,8 s con CPU ×4) más 1 s |
| «Ver más» y «1 año», 20k | ≤ 50 ms | **29 y 41 ms** ✅ (antes 84 y 89) |
| Pestañas, 20k | ≤ 50 ms | Resumen 83 y Movimientos 83 ms ❌ (antes 92 y 91). La mayor parte es construir y medir la vista nueva. Bajarla más exige no reconstruir la pestaña completa, que es un cambio de arquitectura y no se hace en esta etapa |
| TBT de 5 s, ejemplo | ≤ 150 ms | 275 ms ❌, sin cambio. Es la ejecución del script principal: corresponde a la fase 5 |
| Reposo, ejemplo | ≤ 8 ms/s | 13,3 ms/s ❌ (antes 18,9 en la misma sesión) |

La máquina de medición estuvo más lenta el 14/12 que el 11/12: el mismo `main` da cifras más altas. Solo vale la comparación alternada del mismo día.

# Fase 4 · Mercado sin descargas repetidas — resultados (14 de diciembre de 2026)

Aprobada por Dylan el 14/12 («todo aprobado»).

## Cambios
| Archivo | Cambio |
|---|---|
| `src/js/04-mercado.js` (`loadMkt`) | Antes, cada visita a Mercado pasados 5 minutos volvía a bajar todo (15 consultas, 19 solicitudes). Ahora, si hay una copia de **hoy**, primero se pide solo `mkt_estado` (la fecha de la última consulta, publicación y observación de cada fuente) junto con `estado.json` y la convocatoria, que ya se pedían. Si el estado de **todas** las fuentes es idéntico al de la copia, se usa la copia y se renueva su hora. Si cambió cualquier campo de cualquier fuente, la copia es de otro día, no hay copia o la persona pide actualizar, se descarga todo como antes. |
| `src/js/04-mercado.js` (`mkGuardar`, `mkEstadoClave`) | La escritura de la copia local queda en una sola función. La comparación ordena las fuentes por código para no depender del orden de la respuesta. |
| `tests/web/mercadoligero.js` | Prueba nueva (7 comprobaciones): primera visita completa; sin cambios solo se pide `mkt_estado` y la pantalla muestra exactamente el mismo texto que con la descarga completa; con el estado cambiado o con una copia de ayer se descarga todo; sin errores. |

No hay migraciones ni cambios en Supabase.

## Por qué es seguro para la precisión
El proceso que actualiza Mercado (`mercado/actualizar.py`, cada hora de 7:00 a. m. a 7:00 p. m. hora de RD los días de semana y dos veces los sábados y domingos) escribe `ultima_consulta` cada vez que consulta una fuente, haya novedad o no. Por eso cualquier dato nuevo cambia `mkt_estado`, y la app lo detecta. No se excluyó ningún campo de la comparación. Excluir `ultima_consulta` daría más ahorro, pero dejaría pasar una corrección del mismo día con la misma fecha de observación (por ejemplo, la tasa de cambio del día ajustada). La consecuencia es que, en días hábiles, la descarga completa ocurre como mucho una vez por hora, después de cada corrida, en vez de en cada visita pasados 5 minutos.

## Medición (datos de prueba reales de `tests/web/datos`; Supabase no es alcanzable desde este entorno)
| | Antes | Fase 4, sin datos nuevos |
|---|---|---|
| Solicitudes al volver a Mercado | 19 | **3** (`mkt_estado`, `estado.json`, convocatoria) |
| Datos | ~0,9 MB (estimado en el diagnóstico) | **~13 KB** (`mkt_estado` 3,6 KB con 12 fuentes; `estado.json` 7,7 KB; convocatoria 1,7 KB) |

Cumple el criterio de la sección 10 (≤ 50 KB si no hay datos nuevos). Con datos nuevos la descarga es la misma de antes: la carga **incremental** por fecha (pedir solo filas nuevas) no se hizo. Exige comprobar tabla por tabla que nunca se corrigen filas antiguas, y el ahorro de esta fase ya cubre las visitas repetidas, que eran el caso frecuente.

## Pruebas
`tests/web/run.sh` sobre el código unido con la fase 2 y la fase 2 de sincronización: **583 de 585**. Las 2 fallas son las de `mercado2` «Notas vigentes con rendimiento listadas», que dependen de la fecha y también fallan en `main`. `mercadoligero`: 7 de 7.

# Fase 3 · Guardado — resultados (14 de diciembre de 2026)

Aprobada por Dylan el 14/12 («todo aprobado»). Se hizo después de fusionar la fase 2 de sincronización (etapa 3, PR 9) y se coordinó con ese hilo, que revisó los dos cambios en `09-nube.js`.

## Cambios
| Archivo | Cambio |
|---|---|
| `src/js/09-nube.js` (`persistLocal`, `guardarLocal`, `esCupo`) | Antes, si `localStorage` estaba lleno, el guardado fallaba **sin aviso** (con la caché de Mercado pasaba desde ~38.000 movimientos). Ahora los datos de la persona tienen prioridad: se borra la caché de Mercado, que se vuelve a descargar sola, y se reintenta. Si aun así no cabe, aparece un aviso (como mucho uno por minuto, después del aviso de la acción para que no lo tape): «No queda espacio para guardar en este dispositivo…». La copia nativa de Android (`nativeMirror`), `tabSync`, `KEY+'.v'` y `tabRaw` funcionan igual que antes. |
| `src/js/09-nube.js` (`baseSet`, `pushOnce`) | Después de cada subida a la nube, la base de la fusión guardaba otra copia completa de los datos que se acababan de subir. Esa copia ya era nueva (sale de `cloudData()`) y nadie la modifica, así que ahora se guarda sin copiarla otra vez (`baseSet(rev,data,true)`). En `applyRemote`, `mergeWith` y `pullIfNewer` se sigue copiando, porque ahí los datos pasan a ser el estado de la app. |
| `tests/web/cupolleno.js` | Prueba nueva (9 comprobaciones). Con el almacenamiento lleno y caché de Mercado, el cambio se guarda y se libera la caché, sin aviso. Sin nada que liberar, aparece el aviso y la app sigue funcionando. Sin errores de JavaScript. |

## Efecto
- **Pérdida silenciosa de datos:** ya no ocurre. Antes, al llenarse el almacenamiento, los cambios quedaban solo en memoria y se perdían al cerrar, sin aviso. Ahora se libera espacio o la persona recibe el aviso.
- **Subida a la nube:** cada subida exitosa hace una copia completa menos. Esa copia es la misma operación que `cloudData()` sobre los mismos datos, que en el diagnóstico costó **~50 ms con 20.000 movimientos y CPU ×4**. El camino completo de subida no se pudo medir aquí porque Supabase no es alcanzable desde este entorno.

## No se hizo (y por qué)
- **Reutilizar el texto de `persistLocal` en `cloudData()`.** Ahorraría otra conversión a texto por subida. Pero si algo cambia el estado entre el guardado y la subida (1,2 s) sin pasar por `save()`, se subiría una versión vieja. No hay forma barata de garantizar que no pase, y es la sincronización de datos financieros, así que no se arriesga.
- **`nativeMirror`** ya recibía el mismo texto de `persistLocal`. No hacía una conversión extra.

## Pruebas
`tests/web/run.sh`: **587 de 589**. Las 2 fallas son las de `mercado2` «Notas vigentes con rendimiento listadas», que dependen de la fecha y también fallan en `main`. `sincronizacion` 37/37, `fusion` 21/21, `acct` 49/49, `cupolleno` 9/9.

# Fase 5 · Arranque y Android — evaluación (14 de diciembre de 2026)

**No se cambió código.** El plan decía: «solo si las metas no se alcanzan y con los datos del teléfono». Las mediciones del teléfono (sección 5.2) aún no existen, y las mediciones web no muestran un cambio seguro que valga la pena.

## Qué ocupa el arranque (ejemplo, CPU ×4, traza de Chromium)
| Parte | Tiempo |
|---|---|
| Lectura del HTML (incluye ejecutar el script) | ~410–440 ms |
| Ejecución del script principal (primer dibujo, bienvenida, ajuste de cifras) | ~345 ms |
| Compilación de JavaScript | **~56 ms** |
| Maquetación (4 maquetaciones de más de 3 ms: 50, 84, 25 y 26 ms) | ~200 ms |
| Pintado | ~100 ms |

- **Minificar** (probado con esbuild, sin renombrar variables) reduce el JavaScript solo de 713 KB a 670 KB (−6 %), porque la mayor parte son plantillas de texto. Ataca la compilación, que pesa ~56 ms, así que no movería el TBT de forma apreciable. Agregaría una herramienta nueva al build. **No se hace.**
- **Cargar módulos bajo demanda** o **quitar CSS sin usar** (91 % sin usar al abrir) cambiaría la arquitectura o arriesgaría estilos que se usan en otras pantallas. Esta etapa lo prohíbe. **No se hace.**
- Las dos maquetaciones de ~25 ms son el reajuste de cifras cuando carga la fuente (fase 2), que corrige el tamaño. Quitarlas devolvería el error de tamaño.
- Con la bienvenida de 1 s que decidió Dylan, el tiempo hasta poder usar la app (1,56–1,79 s) lo marca la bienvenida.

## Pendiente para Dylan (configuración externa)
1. **Medir en un teléfono Android real** con los comandos de la sección 5.2: apertura en frío, memoria y cuadros perdidos, antes y después de las fases 1–4. Con esos datos se decide si vale la pena tocar `backdrop-filter` (efecto de vidrio, costoso en GPU de gama baja) o la WebView.
2. **APK release firmada.** El APK publicado es `assembleDebug`. La compilación release necesita la llave de firma de Dylan, que no debe estar en el repositorio.
3. **PageSpeed Insights** sobre la app publicada (sección 5.3). No lo corrí para no enviar la dirección del proyecto a un servicio externo sin su permiso.

---

# Informe final de la etapa 4

## PRs
| Fase | PR | Estado |
|---|---|---|
| Diagnóstico + fase 1 (volumen) | #7 | fusionado (`ccb1b04`) |
| Fase 2 (inicio y toques) | #10 | fusionado (`a08f515`) |
| Fase 4 (Mercado) | #11 | fusionado (`4d4c3cb`) |
| Fase 3 (guardado) + fase 5 (evaluación) + este informe | este PR | — |

## Contra los criterios de la sección 10
| Métrica | Antes | Después | Meta |
|---|---|---|---|
| Gastos «Año», 20k | 251 ms · 25.493 nodos | **59 ms · 409 nodos** | ✅ ≤ 80 ms · ≤ 3.000 |
| Resumen en reposo, 20k | 73,5 ms/s | **17,3 ms/s** | ✅ ≤ 20 |
| Resumen en reposo, ejemplo | 18,9 ms/s | 13,3 ms/s | ❌ ≤ 8 |
| «Ver más» / «1 año», 20k | 84 / 89 ms | **29 / 41 ms** | ✅ ≤ 50 |
| Pestañas Resumen / Movimientos, 20k | 92 / 91 ms | 83 / 83 ms | ❌ ≤ 50 (exigiría no reconstruir la vista completa) |
| App usable tras abrir | 2,77–3,10 s | **1,56–1,79 s** | ❌ ≤ 1,2 s; el piso es la bienvenida de 1 s |
| TBT 5 s, ejemplo | ~275 ms | ~275 ms | ❌ ≤ 150 (ver fase 5) |
| Guardado local, 20k | 64 ms + 50 ms de copia por subida | 64 ms + una copia menos por subida | ❌ ≤ 35 ms; convertir todo el estado a texto es inherente a guardar en `localStorage` |
| Guardado con almacenamiento lleno | falla sin aviso | **libera la caché de Mercado o avisa** | ✅ |
| Regreso a la app con sesión | descarga todo | **solo la versión** (hecho en la etapa 3, `fetchRev`) | ✅ |
| Mercado, segunda visita | 19 solicitudes · ~0,9 MB | **3 · ~13 KB** sin datos nuevos | ✅ ≤ 50 KB |
| Android | por medir | por medir | pendiente de Dylan |
| Precisión | — | **texto idéntico en 68 pantallas** (`cifras.js`); solo cambió el tamaño de letra inicial del patrimonio, que ahora sale bien desde el inicio | ✅ |
| Pruebas | 508/508 | 594/596 con todas las fases juntas (las 2 fallas dependen de la fecha y fallan igual en `main`) | ✅ sin regresiones |

## Pruebas que fallan en `main` por la fecha (no son de esta etapa)
- `tests/web/mercado2.js` «Notas vigentes con rendimiento listadas» (390 y 1440 px).
- `mercado/pruebas/test_bcrd_notas_resultados.py`: 2 pruebas. Corresponden al hilo de Datos/Mercado.

## Archivos modificados en toda la etapa
`src/js/02-navegacion-graficos.js`, `03-credito.js`, `04-mercado.js`, `07-bienvenida.js`, `09-nube.js`, `10-resumen.js`, `11-graficos-flujo.js`, `14-ajustes-bucles.js`. Pruebas nuevas: `tests/web/rendimiento.js`, `mercadoligero.js` y `cupolleno.js`. Herramientas: `tools/perf/` (`medir.js`, `cupo.js`, `cobertura.js`, `cifras.js`, `comparar.py`, `resultados/`). Más los archivos compilados (`index.html`, `sw.js`, `version.json`). Sin migraciones ni cambios en Supabase.
