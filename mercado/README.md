# Caoba Mercado · recolección de datos

Conectores en Python que leen fuentes oficiales (y una privada identificada) de la República Dominicana y
publican lotes que Supabase aplica solo. Informes por fase en el proyecto: `claude/mercado-fase1…5-informe.md`.

## Cómo se actualiza
1. **GitHub Actions** (`.github/workflows/mercado-actualizar.yml`) corre `actualizar.py` de lunes a viernes a las
   9:15, 13:15 y 18:15, y sábados y domingos a las 10:15 (hora de Santo Domingo). Descarga cada fuente con reintentos,
   calcula su huella SHA-256 y, si cambió, la lee con su conector y compara con la instantánea anterior (`datos/`).
2. Lo nuevo o cambiado se publica como lote JSON en `lotes/`, con un índice (`lotes/indice.json`).
3. **Supabase** (pg_cron, minuto 40 de cada hora) ejecuta `mercado.sincronizar()`: lee el índice, comprueba la huella
   de cada lote y lo aplica con `mercado.aplicar_lote()`. Nada se duplica ni se sobrescribe: un valor distinto entra
   como versión nueva, enlazada a la anterior, y queda como pendiente. Cada corrida queda en `mercado.ejecuciones`.
4. Los originales se guardan 90 días como artefacto de cada corrida. No se usan claves ni secretos.

Correr a mano: `python3 -I mercado/actualizar.py --solo bcrd_tpm` (o desde GitHub: «Run workflow» con el campo *solo*).

## Fuentes
| Documento | Fuente | Qué trae |
|---|---|---|
| `bcrd_tipo_cambio` | BCRD | Dólar de referencia, compra y venta (diario, promedios, fin de período) |
| `bcrd_notas` | BCRD | Subastas de Notas del Banco Central |
| `bcrd_tpm` | BCRD | Tasa de política monetaria y facilidades permanentes |
| `bcrd_ipc_general`, `bcrd_ipc_subyacente` | BCRD | IPC e inflación |
| `bcrd_tbm_*` | BCRD | Tasas activas y pasivas promedio de los bancos múltiples |
| `bcrd_noticias` | BCRD | Noticias y comunicados de política monetaria |
| `sb_simbad` | Superintendencia de Bancos (SIMBAD) | Tasas por entidad: préstamos nuevos y depósitos |
| `sipen` | SIPEN | Rentabilidad, patrimonio y afiliados de los fondos de pensiones |
| `adosafi` | ADOSAFI (privada) | Rendimientos y patrimonio de fondos de inversión |
| `simv_fondos_cerrados` | SIMV | Valor cuota de fondos cerrados (carga manual: la SIMV bloquea descargas automáticas) |

## Estructura
- `caoba_mercado/nucleo.py`: modelo común (series, observaciones, pendientes) y validaciones.
- `caoba_mercado/conectores/`: un módulo por fuente.
- `caoba_mercado/lotes.py`: instantáneas y lotes.
- `actualizar.py`: la corrida. `carga_inicial.py`: la carga histórica del 27 nov 2026.
- `sondeo.txt` + `.github/workflows/mercado-sondeo.yml`: probar una URL nueva desde GitHub antes de escribir un conector.
- Migraciones: `supabase/migrations/20261128_mercado_fase2.sql` a `…_fase7.sql`.

## Reglas
Nunca se sobrescribe un dato (versiones nuevas), nada se corrige solo (va a `pendientes`), la app solo lee vistas
públicas, y las funciones de escritura y de administración no son accesibles con la clave pública.
