# Caoba Mercado · recolección de datos

Conectores en Python que leen fuentes oficiales (y una privada identificada) de la República Dominicana y
publican lotes que Supabase aplica solo. Informes por fase en el proyecto: `claude/mercado-fase1…5-informe.md`.

## Cómo se actualiza
1. **GitHub Actions** (`.github/workflows/mercado-actualizar.yml`) corre `actualizar.py` cada hora de 7:07 a. m. a 7:07 p. m.
   de lunes a viernes y dos veces los sábados y domingos (hora de Santo Domingo). GitHub retrasa o salta corridas programadas
   cuando tiene carga; por eso hay muchas oportunidades y, además, un respaldo desde Supabase (abajo).
2. Cada fuente decide si toca consultarla (`cada_h`: las mensuales no se bajan cada hora) y corre **aislada**: con su propio
   tiempo máximo, reintentos con espera creciente (5, 15 y 45 s) y, si la fuente lo permite, `ETag` / `If-Modified-Since`
   para no bajar un archivo que no cambió. Si una falla, las demás siguen.
3. Si el archivo cambió, el conector lo lee y `caoba_mercado/validaciones.py` revisa **solo lo nuevo**: rango plausible por
   serie, salto anormal frente al dato anterior, fecha futura y duplicados. Lo que no pasa **no se publica**: va a pendientes
   y se vuelve a evaluar en la próxima corrida.
4. Lo nuevo o cambiado se publica como lote JSON en `lotes/`, con un índice (`lotes/indice.json`). Si no hubo nada nuevo ni
   cambió la salud de ninguna fuente, no se hace commit (como máximo, la salud se publica cada 6 horas).
5. **Supabase** (pg_cron, minuto 40 de cada hora) ejecuta `mercado.sincronizar()`: lee el índice, comprueba la huella de cada
   lote y lo aplica con `mercado.aplicar_lote()`. Nada se duplica ni se sobrescribe: un valor distinto entra como versión
   nueva, enlazada a la anterior, y queda como pendiente.
6. Los originales se guardan 90 días como artefacto de cada corrida.

## Salud y avisos
- `datos/estado.json`: por documento, último dato, última consulta, última novedad, fallos seguidos, frecuencia y **salud**
  (`al_dia`, `fallo` = falló la última corrida, `error` = 2 o más fallos seguidos, `atrasada` = más días sin datos nuevos de lo
  esperado para su frecuencia). Lo usan el panel «Fuentes» y las Historias.
- Cada corrida escribe un resumen en la página de la ejecución (GITHUB_STEP_SUMMARY).
- `avisos.py` abre un issue (etiqueta `mercado-fuente`) cuando un documento queda en `error` o `atrasada`, y lo cierra solo
  cuando se recupera.

## Respaldo del horario (requiere a Dylan)
GitHub no garantiza las corridas programadas: con carga las retrasa o las salta (en dic 2026 corría una al día). Por eso
`supabase/migrations/20261204_mercado_imagenes_respaldo.sql` crea `mercado.disparar_corrida()` y la programa con pg_cron de
lunes a viernes cada dos horas (8:50 a. m. a 6:50 p. m.). Si `lotes/indice.json` lleva más de 3 horas sin actualizarse,
dispara esta tarea por la API de GitHub y deja constancia en `mercado.ejecuciones`. **No hace nada hasta que exista el token.**

Activarlo (una vez; el token nunca se comparte por chat ni se guarda en el repositorio):
1. GitHub → Settings → Developer settings → Personal access tokens → Fine-grained tokens → Generate new token.
   Nombre `caoba-mercado-respaldo`; vencimiento 1 año (anotar la fecha para renovarlo); Repository access: *Only select
   repositories* → `invierterd`; Permissions → Repository → **Actions: Read and write** (nada más). Copiar el token.
2. Supabase → Integrations (o Database) → Vault → Add new secret: nombre `github_token_mercado`, valor: el token. Guardar.
3. Comprobar con `supabase/verificacion/20261208_respaldo_mercado.sql` (SQL Editor): `token_en_vault` = guardado, las tareas
   `caoba-mercado-respaldo` y `caoba-mercado-sincronizar` activas y las extensiones instaladas.
4. Prueba real: en el SQL Editor, `select mercado.disparar_corrida();`. Debe responder `disparada (HTTP 204)` (y aparecer una
   corrida «workflow_dispatch» en Actions) o `índice reciente…` si hubo corrida en las últimas 3 horas. `HTTP 401/403` = token
   vencido o sin el permiso de Actions.

La app avisa «Datos posiblemente atrasados» si la última revisión de las fuentes supera 4 horas en horario laboral
(10 a. m. a 7 p. m., lunes a viernes) o 26 horas fuera de él, en vez de presentar los datos como del día.

## Pruebas
`python -m pytest -q mercado/pruebas` (dependencias: `pip install -r mercado/requirements-pruebas.txt`). Cada conector se prueba
con sus muestras reales en `muestras/` (valores comprobados a mano) y con un archivo de otro formato, que debe fallar con un
mensaje claro. También se prueban las validaciones, el aislamiento entre fuentes, el tiempo máximo, las instantáneas antiguas
y los avisos. La tarea «Pruebas» las corre en cada push junto con las de la app web.

## Fuentes
| Documento | Fuente | Qué trae |
|---|---|---|
| `bcrd_tipo_cambio` | BCRD | Dólar de referencia, compra y venta (diario, promedios, fin de período) |
| `bcrd_notas` | BCRD | Subastas de Notas del Banco Central |
| `bcrd_notas_resultados` | BCRD | Resultados de la última subasta de Notas el mismo día (PDF `notas_resultados.pdf`). Se publica como fuente `bcrd_notas`, con la misma clave que el Excel histórico, que la trae una semana después. Ver «Resultados de Notas el mismo día». |
| `bcrd_notas_convocatoria` | BCRD | Convocatoria de la próxima subasta de Notas (PDF). No es un lote: se escribe en `datos/notas_convocatoria.json`, que la app lee directo. Solo la reemplaza una convocatoria igual o más reciente. |
| `bcrd_tpm` | BCRD | Tasa de política monetaria y facilidades permanentes |
| `bcrd_ipc_general`, `bcrd_ipc_subyacente` | BCRD | IPC e inflación |
| `bcrd_tbm_*` | BCRD | Tasas activas y pasivas promedio de los bancos múltiples |
| `bcrd_noticias` | BCRD | Noticias y comunicados de política monetaria, con la imagen que publica el BCRD |
| `sb_simbad` | Superintendencia de Bancos (SIMBAD) | Tasas por entidad: préstamos nuevos y depósitos |
| `sipen` | SIPEN | Rentabilidad, patrimonio y afiliados de los fondos de pensiones |
| `adosafi` | ADOSAFI (privada) | Rendimientos y patrimonio de fondos de inversión |
| `simv_fondos_cerrados` | SIMV | Valor cuota de fondos cerrados (carga manual: la SIMV bloquea descargas automáticas) |

## Excel del dólar
- El Excel del dólar (`bcrd_tipo_cambio`) se descarga con `?v=`: el 29 dic 2026 el CDN alternaba sin parámetro entre
  datos al 28 y al 24 dic. Sus hojas pueden declarar mal su tamaño (`dimension ref="A1"`); el conector lo ignora.

## Resultados de Notas el mismo día
- El BCRD publica `notas_resultados.pdf` la tarde de cada subasta; el Excel histórico la incluye alrededor de una semana
  después. `bcrd_notas_resultados.py` lee el PDF y publica las filas en la misma tabla (`subastas_notas`).
- El PDF no trae cupón, liquidación ni plazo en años: salen de la convocatoria de esa subasta (`datos/notas_convocatoria.json`)
  y del plazo que el Excel dio a ese ISIN en su subasta anterior (para un ISIN nuevo, el plazo de la emisión). Si la
  convocatoria guardada no es la de esa subasta, falla y no publica.
- Se descarga con `?v=` (anti-caché): el 9 dic 2026 el CDN devolvía sin parámetro la subasta del 2 dic.
- Su instantánea (`datos/bcrd_notas_resultados.csv`) acumula las subastas: el PDF solo trae la última.
- Cuando llega el Excel, `conciliar` quita del lote las subastas ya publicadas desde el PDF que coinciden salvo redondeo
  (valor nominal ±0.05 millones, rendimiento ±0.0000005 %, precio de corte ±0.000000005 %; «Desierta» = sin adjudicación),
  para no abrir cada semana un pendiente «subasta cambiada en la fuente». Lo que difiere de verdad sigue entrando y queda
  como pendiente. Comprobado con la subasta del 2 dic 2026: PDF y Excel dan la misma clave y los mismos valores.

## Estructura
- `caoba_mercado/nucleo.py`: modelo común (series, observaciones, pendientes) y validaciones.
- `caoba_mercado/conectores/`: un módulo por fuente.
- `caoba_mercado/lotes.py`: instantáneas y lotes.
- `actualizar.py`: la corrida. `carga_inicial.py`: la carga histórica del 27 nov 2026.
- `sondeo.txt` + `.github/workflows/mercado-sondeo.yml`: probar una URL nueva desde GitHub antes de escribir un conector;
  `herramientas/muestras_api.py` guarda muestras de las fuentes que se consultan por API (SB, noticias).
- `caoba_mercado/validaciones.py`: reglas antes de publicar. `avisos.py`: issues automáticos.
- `requirements.txt`: dependencias fijadas, incluidas las indirectas.
- Migraciones: `supabase/migrations/20261128_mercado_fase2.sql` a `…_fase7.sql`.

## Reglas
Nunca se sobrescribe un dato (versiones nuevas), nada se corrige solo (va a `pendientes`), la app solo lee vistas
públicas, y las funciones de escritura y de administración no son accesibles con la clave pública.

## Lo que requiere a Dylan
- Claves oficiales: API del BCRD (apibcrd.bancentral.gov.do, «Solicitar acceso») y API v2 de la SB (desarrollador.sb.gob.do).
- Carga manual mensual del valor cuota de la SIMV (su servidor bloquea descargas automáticas).
- Credencial de Google Drive como secreto del repositorio, para subir los originales solos.
- Token para el respaldo del horario (arriba).
