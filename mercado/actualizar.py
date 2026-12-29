"""Corrida de Caoba Mercado (la ejecuta GitHub Actions; también sirve a mano).

Uso: python3 -I actualizar.py [--solo fuente,fuente] [--archivos carpeta] [--salida carpeta]
  --archivos: usa archivos ya descargados (nombre = clave del documento + extensión) en vez de descargarlos.

Por cada documento de FUENTES, aislado de los demás y con su propio tiempo máximo:
1. descarga con reintentos y espera creciente; si la fuente lo permite, pregunta primero si el archivo
   cambió (ETag / If-Modified-Since) y no lo baja si no cambió;
2. calcula la huella; si no cambió, termina «sin novedad»;
3. si cambió, lo lee con su conector, valida lo nuevo (rangos, saltos, fechas futuras, duplicados:
   lo que no pase va a pendientes y no se publica), arma el lote y lo deja en mercado/lotes/.
Al final reescribe mercado/lotes/indice.json (Supabase lo lee cada hora), mercado/datos/estado.json
(salud de cada fuente) y, en GitHub, el resumen de la corrida. Escribe mercado/_corrida.json con
«publicar»: si no hubo nada nuevo ni cambió la salud de ninguna fuente, la tarea no hace commit.
"""
from __future__ import annotations

import argparse
import datetime as dt
import json
import os
import shutil
import signal
import sys
import time
import traceback
import urllib.error
import urllib.request
from pathlib import Path
from zoneinfo import ZoneInfo

AQUI = Path(__file__).resolve().parent
sys.path.insert(0, str(AQUI))

from caoba_mercado import lotes, validaciones  # noqa: E402
from caoba_mercado.conectores import (adosafi, bcrd_ipc, bcrd_notas, bcrd_notas_convocatoria, bcrd_notas_resultados, bcrd_noticias,  # noqa: E402
                                      bcrd_tasas_bm, bcrd_tipo_cambio, bcrd_tpm, sb_simbad, sipen)
from caoba_mercado.nucleo import ZONA, sha256  # noqa: E402

TZ = ZoneInfo(ZONA)
UA = 'Mozilla/5.0 (compatible; CaobaMercado/1.0)'
GUARDAR_LOTES = 60          # cuántos lotes recientes lista el índice
PUBLICAR_ESTADO_CADA_H = 6  # aunque no haya novedades, se publica la salud al menos cada tantas horas
ESPERAS = (5, 15, 45)       # segundos entre reintentos (espera creciente)
DIR_DATOS = AQUI / 'datos'  # main() la cambia si se usa --salida; la leen los conectores que dependen de otros datos


class SinCambios(Exception):
    """La fuente respondió 304: el archivo no cambió desde la última consulta."""


class Fuente:
    def __init__(self, fuente, url, ext, leer, propia=None, frecuencia='diaria', dias_sin_novedad=5, tiempo_max=300, cada_h=0, acumula=False):
        self.fuente, self.url, self.ext, self.leer, self.propia = fuente, url, ext, leer, propia
        # acumula: la instantánea conserva lo de corridas anteriores (el archivo solo trae lo último, p. ej. una subasta)
        self.acumula = acumula
        self.frecuencia, self.dias_sin_novedad, self.tiempo_max = frecuencia, dias_sin_novedad, tiempo_max
        self.cada_h = cada_h  # horas mínimas entre consultas (las fuentes mensuales no se consultan cada hora)


# dias_sin_novedad: a partir de cuántos días sin datos nuevos se considera que la fuente está atrasada
FUENTES = {
    'bcrd_tipo_cambio': Fuente('bcrd_tipo_cambio', bcrd_tipo_cambio.URL_ARCHIVO, '.xlsx', lambda r, c, u: bcrd_tipo_cambio.leer(r, c, u),
                               lambda ruta, _hoy: _descargar_sin_cache(bcrd_tipo_cambio.url_descarga(dt.datetime.now(TZ)), ruta),
                               frecuencia='diaria (días laborables)', dias_sin_novedad=5),
    'bcrd_notas': Fuente('bcrd_notas', bcrd_notas.URL_ARCHIVO, '.xlsx', lambda r, c, u: bcrd_notas.leer(r, c, dt.datetime.now(TZ).date()),
                         frecuencia='según calendario de subastas', dias_sin_novedad=35, cada_h=3),
    # Resultados de la última subasta de Notas, el mismo día (el Excel de arriba la trae una semana después).
    'bcrd_notas_resultados': Fuente('bcrd_notas', bcrd_notas_resultados.URL_ARCHIVO, '.pdf',
                                    lambda r, c, u: bcrd_notas_resultados.leer(r, c, u, DIR_DATOS, dt.datetime.now(TZ).date()),
                                    lambda ruta, _hoy: _descargar_sin_cache(bcrd_notas_resultados.url_descarga(dt.datetime.now(TZ)), ruta),
                                    frecuencia='según calendario de subastas (semanal)', dias_sin_novedad=21, acumula=True),
    'bcrd_tpm': Fuente('bcrd_tpm', bcrd_tpm.URL_ARCHIVO, '.xlsx', lambda r, c, u: bcrd_tpm.leer(r, c, u), frecuencia='mensual', dias_sin_novedad=40, cada_h=6),
    'bcrd_ipc_general': Fuente('bcrd_ipc', bcrd_ipc.URL_GENERAL, '.xls', lambda r, c, u: bcrd_ipc.leer(r, c, 'general', u), frecuencia='mensual', dias_sin_novedad=40, cada_h=6),
    'bcrd_ipc_subyacente': Fuente('bcrd_ipc', bcrd_ipc.URL_SUBYACENTE, '.xlsx', lambda r, c, u: bcrd_ipc.leer(r, c, 'subyacente', u), frecuencia='mensual',
                                  dias_sin_novedad=40, cada_h=6),
    **{f'bcrd_tbm_{k}': Fuente('bcrd_tasas_bm', bcrd_tasas_bm.url_de(k), Path(bcrd_tasas_bm.ARCHIVOS[k][0]).suffix,
                               (lambda k: lambda r, c, u: bcrd_tasas_bm.leer(r, c, k, u))(k), frecuencia='diaria (días laborables)', dias_sin_novedad=7)
       for k in bcrd_tasas_bm.ARCHIVOS},
    'bcrd_noticias': Fuente('bcrd_noticias', bcrd_noticias.SITIO + '/a/d/2686-noticias', '.json', lambda r, c, u: bcrd_noticias.leer(r, c, u),
                            bcrd_noticias.descargar, frecuencia='varias por semana', dias_sin_novedad=10, tiempo_max=180),
    'sb_simbad': Fuente('sb_simbad', sb_simbad.URL, '.json', lambda r, c, u: sb_simbad.leer(r, c, u), sb_simbad.descargar, frecuencia='mensual',
                        dias_sin_novedad=45, tiempo_max=600, cada_h=12),
    'sipen': Fuente('sipen', sipen.RAIZ, '.zip', lambda r, c, u: sipen.leer(r, c, u), sipen.descargar, frecuencia='mensual', dias_sin_novedad=45, tiempo_max=600, cada_h=12),
    'adosafi': Fuente('adosafi', adosafi.PAGINA, '.zip', lambda r, c, u: adosafi.leer(r, c, u), adosafi.descargar, frecuencia='mensual', dias_sin_novedad=50,
                      tiempo_max=900, cada_h=24),
}


def ahora() -> str:
    return dt.datetime.now(TZ).isoformat(timespec='seconds')


def _alarma(_s, _f):
    raise TimeoutError('se pasó del tiempo máximo de la fuente')


def descargar(url: str, destino: Path, previo: dict) -> dict:
    """Baja el archivo con reintentos. Envía ETag / If-Modified-Since si se conocen. Devuelve las cabeceras de caché nuevas."""
    ultimo = None
    for n, espera in enumerate((0,) + ESPERAS):
        if espera:
            time.sleep(espera)
        try:
            h = {'User-Agent': UA}
            if previo.get('etag'):
                h['If-None-Match'] = previo['etag']
            if previo.get('last_modified'):
                h['If-Modified-Since'] = previo['last_modified']
            with urllib.request.urlopen(urllib.request.Request(url, headers=h), timeout=90) as r:
                tipo = r.headers.get('Content-Type', '')
                datos = r.read()
                cache = {'etag': r.headers.get('ETag'), 'last_modified': r.headers.get('Last-Modified')}
            if 'text/html' in tipo or datos[:15].lower().startswith(b'<!doctype html'):
                raise RuntimeError('la fuente devolvió una página web en vez del archivo (posible verificación anti-bots o enlace cambiado)')
            if len(datos) < 1000:
                raise RuntimeError(f'archivo demasiado pequeño ({len(datos)} bytes)')
            destino.write_bytes(datos)
            return cache
        except urllib.error.HTTPError as e:
            if e.code == 304:
                raise SinCambios() from None
            ultimo = e
        except TimeoutError:
            raise
        except Exception as e:  # noqa: BLE001
            ultimo = e
    raise RuntimeError(f'no se pudo descargar tras {len(ESPERAS) + 1} intentos: {ultimo}')


def _descargar_sin_cache(url: str, destino: Path) -> None:
    """Descarga sin ETag: la URL lleva un parámetro anti-caché distinto cada vez. La huella decide si hay novedad."""
    descargar(url, destino, {})


def con_reintentos(f, *args):
    ultimo = None
    for espera in (0,) + ESPERAS:
        if espera:
            time.sleep(espera)
        try:
            return f(*args)
        except TimeoutError:
            raise
        except Exception as e:  # noqa: BLE001
            ultimo = e
    raise RuntimeError(f'no se pudo consultar tras {len(ESPERAS) + 1} intentos: {ultimo}')


def salud(e: dict, F: Fuente, hoy: dt.datetime) -> str:
    """al_dia · atrasada (más días sin datos nuevos de lo esperado) · error (2 o más fallos seguidos) · fallo (1 fallo)."""
    if e.get('fallos_seguidos', 0) >= 2:
        return 'error'
    if e.get('fallos_seguidos', 0) == 1:
        return 'fallo'
    n = e.get('ultima_novedad')
    if n and (hoy - dt.datetime.fromisoformat(n)).days > F.dias_sin_novedad:
        return 'atrasada'
    return 'al_dia'


def resumen_md(resultados: list, estado: dict, corrida: str) -> str:
    icono = {'exito': '🟢 Nuevo', 'sin_novedad': '⚪ Sin novedad', 'fallo': '🔴 Falló'}
    filas = [f'| {r["documento"]} | {icono.get(r["estado"], r["estado"])} | {r.get("nuevos", "")} | {r.get("rechazados", "")} | {r["mensaje"][:140]} |'
             for r in resultados]
    sal = [f'| {k} | {v.get("salud", "")} | {v.get("ultima_observacion") or "—"} | {(v.get("ultima_novedad") or "—")[:16]} | {v.get("fallos_seguidos", 0)} |'
           for k, v in estado.items()]
    return '\n'.join([f'## Mercado · corrida {corrida}', '', '| Documento | Resultado | Nuevos | No publicados | Detalle |', '|---|---|---|---|---|', *filas, '',
                      '### Salud de las fuentes', '', '| Documento | Salud | Último dato | Última novedad | Fallos seguidos |', '|---|---|---|---|---|', *sal, ''])


def convocatoria(dir_datos: Path, dir_orig: Path, estado: dict, archivos: str) -> dict:
    """Convocatoria de la próxima subasta de Notas: no es un lote para Supabase sino un JSON que la app lee directo
    (datos/notas_convocatoria.json). Solo se reemplaza por una convocatoria igual o más reciente; validada antes de escribir."""
    C = bcrd_notas_convocatoria
    e = estado.setdefault(C.FUENTE, {'fuente': C.FUENTE, 'fallos_seguidos': 0})
    e['frecuencia'] = 'según calendario de subastas'
    res = {'fuente': C.FUENTE, 'documento': C.FUENTE, 'inicio': ahora()}
    salida = dir_datos / 'notas_convocatoria.json'
    try:
        ruta = dir_orig / f'{C.FUENTE}.pdf'
        try:
            if archivos:
                shutil.copyfile(Path(archivos) / f'{C.FUENTE}.pdf', ruta)
            else:
                cache = descargar(C.URL_ARCHIVO, ruta, e.get('cache') or {})
                e['cache'] = {k: v for k, v in cache.items() if v}
            huella = sha256(ruta)
        except SinCambios:
            huella = e.get('sha256')
        e['ultima_consulta'] = res['inicio']
        if huella == e.get('sha256'):
            res.update(estado='sin_novedad', mensaje='La convocatoria no cambió.')
        else:
            c = C.leer_pdf(ruta)
            actual = json.loads(salida.read_text(encoding='utf-8')) if salida.exists() else {}
            if actual.get('fecha_subasta', '') > c['fecha_subasta']:
                res.update(estado='sin_novedad', mensaje=f'El archivo publicado es de una subasta anterior ({c["fecha_subasta"]}); se conserva la del {actual["fecha_subasta"]}.')
            else:
                C.guardar(c, C.URL_ARCHIVO, res['inicio'], huella, salida)
                e['ultima_novedad'] = res['inicio']
                res.update(estado='exito', nuevos=1, mensaje=f'Subasta del {c["fecha_subasta"]}: {len(c["emisiones"])} Notas.')
            e['sha256'] = huella
            e['ultima_observacion'] = c['fecha_subasta']
        e['fallos_seguidos'], e['estado'] = 0, 'al_dia'
    except Exception as ex:  # noqa: BLE001
        e['fallos_seguidos'] = e.get('fallos_seguidos', 0) + 1
        e['estado'] = 'error'
        res.update(estado='fallo', mensaje=f'{type(ex).__name__}: {ex}'[:500])
        traceback.print_exc()
    e.setdefault('ultima_novedad', e.get('ultima_consulta'))
    f = e.get('fallos_seguidos', 0)
    e['salud'] = 'error' if f >= 2 else 'fallo' if f == 1 else 'al_dia'
    e['dias_sin_novedad_max'] = 21
    e['mensaje'] = res['mensaje']
    res['fin'] = ahora()
    print(f'{C.FUENTE}: {res["estado"]} · {res["mensaje"]}')
    return res


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--solo', default='')
    ap.add_argument('--archivos', default='')
    ap.add_argument('--salida', default=str(AQUI))
    ap.add_argument('--forzar', action='store_true', help='consulta todas las fuentes aunque se hayan consultado hace poco')
    a = ap.parse_args()
    base = Path(a.salida)
    dir_lotes, dir_datos, dir_orig = base / 'lotes', base / 'datos', base / '_originales'
    global DIR_DATOS
    DIR_DATOS = dir_datos
    for d in (dir_lotes, dir_datos, dir_orig):
        d.mkdir(parents=True, exist_ok=True)
    ruta_estado = dir_datos / 'estado.json'
    estado = json.loads(ruta_estado.read_text(encoding='utf-8')) if ruta_estado.exists() else {}
    salud_antes = {k: (v.get('salud'), v.get('fallos_seguidos', 0)) for k, v in estado.items()}
    ruta_indice = dir_lotes / 'indice.json'
    indice = json.loads(ruta_indice.read_text(encoding='utf-8')) if ruta_indice.exists() else {'formato': 1, 'lotes': [], 'corridas': []}
    inicio = ahora()
    hoy_dt = dt.datetime.now(TZ)
    corrida = hoy_dt.strftime('%Y%m%dT%H%M%S')
    solo = {s for s in a.solo.split(',') if s}
    resultados, hay_lotes = [], False
    signal.signal(signal.SIGALRM, _alarma)
    for clave, F in FUENTES.items():
        if solo and clave not in solo and F.fuente not in solo:
            continue
        e = estado.setdefault(clave, {'fuente': F.fuente, 'fallos_seguidos': 0})
        e['frecuencia'] = F.frecuencia
        if F.cada_h and not (a.forzar or a.archivos or solo) and e.get('ultima_consulta') and not e.get('fallos_seguidos') and \
                (hoy_dt - dt.datetime.fromisoformat(e['ultima_consulta'])).total_seconds() < F.cada_h * 3600:
            continue  # consultada hace poco; su frecuencia no justifica volver a bajarla
        res = {'fuente': F.fuente, 'documento': clave, 'inicio': ahora()}
        signal.alarm(F.tiempo_max)
        try:
            ruta = dir_orig / f'{clave}{F.ext}'
            try:
                if a.archivos:
                    shutil.copyfile(Path(a.archivos) / f'{clave}{F.ext}', ruta)
                elif F.propia:
                    con_reintentos(F.propia, ruta, hoy_dt.date())
                else:
                    cache = descargar(F.url, ruta, e.get('cache') or {})
                    e['cache'] = {k: v for k, v in cache.items() if v}
                huella = sha256(ruta)
            except SinCambios:
                huella = e.get('sha256')
            e['ultima_consulta'] = res['inicio']
            if huella == e.get('sha256'):
                res.update(estado='sin_novedad', mensaje='El archivo no cambió desde la última consulta.')
            else:
                lote = F.leer(ruta, res['inicio'], F.url)
                inst = dir_datos / f'{clave}.csv'
                conciliadas = 0
                if clave == 'bcrd_notas':  # lo ya publicado desde el PDF del día no se reenvía si solo difiere por redondeo
                    conciliadas = bcrd_notas_resultados.conciliar(lote, lotes.leer_instantanea(dir_datos / 'bcrd_notas_resultados.csv'))
                anterior = lotes.leer_instantanea(inst)
                rechazadas = validaciones.validar(lote, anterior, hoy_dt.date())
                lj, filas = lotes.armar(lote, anterior, corrida)
                for o in rechazadas:  # lo rechazado conserva en la instantánea su valor anterior, si lo había
                    k = ('obs', f'{o.serie}|{o.fecha_ref.isoformat()}')
                    if k in anterior:
                        filas[k] = anterior[k]
                r = lj['resumen']
                res['rechazados'] = len(rechazadas)
                if not any(lj[k] for k in ('obs', 'subastas', 'notas', 'noticias', 'instituciones', 'fondos')) and not rechazadas:
                    res.update(estado='sin_novedad', mensaje=f'El archivo cambió pero sin datos nuevos ({r["desaparecidas"]} filas ya no aparecen).')
                else:
                    nombre = f'{corrida}_{clave}_{huella[:8]}'
                    ruta_lote, h = lotes.guardar(lj, dir_lotes, nombre)
                    indice['lotes'].append({'id': nombre, 'archivo': ruta_lote.name, 'sha256': h, 'fuente': F.fuente, 'documento': clave,
                                            'nuevas': r['nuevas'], 'cambiadas': r['cambiadas']})
                    hay_lotes = True
                    nuevos = r['nuevas'] + r['cambiadas']
                    res.update(estado='exito', lote=nombre, nuevos=r['nuevas'], modificados=r['cambiadas'],
                               mensaje=f'{r["nuevas"]} nuevos, {r["cambiadas"]} cambiados, {len(rechazadas)} no publicados por validación, '
                                       f'{len(lj["pendientes"])} pendientes'
                                       + (f', {conciliadas} subastas ya publicadas desde el PDF del día.' if conciliadas else '.'))
                    if nuevos:
                        e['ultima_novedad'] = res['inicio']
                if F.acumula:
                    filas = {**anterior, **filas}
                lotes.escribir_instantanea(inst, filas)
                e.update(sha256=huella, bytes=ruta.stat().st_size, ultima_observacion=r['ultima_observacion'] or e.get('ultima_observacion'))
            e['fallos_seguidos'] = 0
            e['estado'] = 'al_dia'
        except Exception as ex:  # noqa: BLE001
            e['fallos_seguidos'] = e.get('fallos_seguidos', 0) + 1
            e['estado'] = 'error'
            res.update(estado='fallo', mensaje=f'{type(ex).__name__}: {ex}'[:500])
            traceback.print_exc()
        finally:
            signal.alarm(0)
        e.setdefault('ultima_novedad', e.get('ultima_consulta'))
        e['salud'] = salud(e, F, hoy_dt)
        e['dias_sin_novedad_max'] = F.dias_sin_novedad
        e['mensaje'] = res['mensaje']
        res['fin'] = ahora()
        resultados.append(res)
        print(f'{clave}: {res["estado"]} · {res["mensaje"]}')
    conv_nueva = False
    if not solo or 'bcrd_notas_convocatoria' in solo:
        rc = convocatoria(dir_datos, dir_orig, estado, a.archivos)
        resultados.append(rc)
        conv_nueva = rc['estado'] == 'exito'
    # Índice: últimos lotes y últimas corridas. Supabase aplica lo que no tenga registrado.
    vigentes = indice['lotes'][-GUARDAR_LOTES:]
    for viejo in indice['lotes'][:-GUARDAR_LOTES]:
        (dir_lotes / viejo['archivo']).unlink(missing_ok=True)
    indice['lotes'] = vigentes
    indice['corridas'] = (indice.get('corridas', []) + [{'id': corrida, 'inicio': inicio, 'fin': ahora(), 'resultados': resultados}])[-30:]
    indice['estado'] = {k: v for k, v in estado.items()}
    previo = indice.get('actualizado')
    indice['actualizado'] = ahora()
    ruta_indice.write_text(json.dumps(indice, ensure_ascii=False, indent=1), encoding='utf-8')
    ruta_estado.write_text(json.dumps(estado, ensure_ascii=False, indent=1), encoding='utf-8')
    cambio_salud = salud_antes != {k: (v.get('salud'), v.get('fallos_seguidos', 0)) for k, v in estado.items()}
    vencido = not previo or (hoy_dt - dt.datetime.fromisoformat(previo)).total_seconds() > PUBLICAR_ESTADO_CADA_H * 3600
    publicar = hay_lotes or cambio_salud or vencido or conv_nueva
    (base / '_corrida.json').write_text(json.dumps({'corrida': corrida, 'publicar': publicar, 'lotes': hay_lotes, 'cambio_salud': cambio_salud},
                                                  ensure_ascii=False), encoding='utf-8')
    if os.environ.get('GITHUB_STEP_SUMMARY'):
        with open(os.environ['GITHUB_STEP_SUMMARY'], 'a', encoding='utf-8') as f:
            f.write(resumen_md(resultados, estado, corrida))
    fallos = [r for r in resultados if r['estado'] == 'fallo']
    print(f'Corrida {corrida}: {len(resultados)} documentos, {len(fallos)} con fallo. Publicar: {publicar}.')
    return 1 if fallos and len(fallos) == len(resultados) else 0


if __name__ == '__main__':
    sys.exit(main())
