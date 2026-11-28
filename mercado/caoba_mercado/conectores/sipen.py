"""Conector: resumen estadístico previsional mensual de la Superintendencia de Pensiones (SIPEN).

La SIPEN publica cada mes un Excel («Resumen estadístico previsional al …») en
https://sipen.gob.do/estadisticas/resumenes-estadisticos (una página por año). De cada archivo se
toma la columna del mes del corte (la otra columna es de comparación) para cada AFP y fondo:
- rentabilidad nominal de los últimos 12 meses (según las notas del archivo; el promedio está
  ponderado por patrimonio y excluye al Ministerio de Hacienda),
- patrimonio del fondo (RD$), afiliados y cotizantes.
Si un mes se publica dos veces, se toma el archivo más reciente; si los valores cambian, la base
guarda una versión nueva.
"""
from __future__ import annotations

import datetime as dt
import io
import re
import urllib.request
import zipfile
from pathlib import Path

import openpyxl

from ..nucleo import Documento, Lote, Obs, Pendiente, Serie, fin_de_mes, mes, numero, slug

FUENTE = 'sipen'
RAIZ = 'https://sipen.gob.do/estadisticas/resumenes-estadisticos'
UA = 'Mozilla/5.0 (compatible; CaobaMercado/1.0)'
SECCIONES = {'Afiliados': 'afiliados', 'Cotizantes': 'cotizantes', 'Patrimonio de los Fondos de Pensiones': 'patrimonio',
             'Rentabilidad de los fondos de pensiones': 'rentabilidad'}
UNIDAD = {'afiliados': 'personas', 'cotizantes': 'personas', 'patrimonio': 'DOP', 'rentabilidad': '% nominal, últimos 12 meses'}
OMITIR = {'Subtotal AFP', 'Subtotal reparto individualizado', 'Capitalización Individual (CCI)', 'Planes Complementarios', 'Sin individualizar'}
AFP = {'APS', 'Atlántico', 'Crecer', 'JMMB-BDI', 'Popular', 'Reservas', 'Romana', 'Siembra'}


def _get(url: str) -> bytes:
    req = urllib.request.Request(url, headers={'User-Agent': UA})
    with urllib.request.urlopen(req, timeout=90) as r:
        return r.read()


def descargar(destino: Path, hoy: dt.date | None = None) -> None:
    """Baja los Excel del año en curso y del anterior y los guarda juntos en un zip (orden fijo, fechas fijas)."""
    hoy = hoy or dt.date.today()
    raiz = _get(RAIZ).decode('utf-8', 'ignore')
    paginas = sorted(set(re.findall(r'href="(https://sipen\.gob\.do/estadisticas/resumenes-estadisticos/[^"]*resumenes-estadisticos-(\d{4}))"', raiz)))
    elegidas = [u for u, y in paginas if int(y) >= hoy.year - 1]
    if not elegidas:
        raise RuntimeError('No se encontró la página de resúmenes del año en curso')
    urls = []
    for p in elegidas:
        t = _get(p).decode('utf-8', 'ignore')
        urls += re.findall(r'href="(https://sipen\.gob\.do/descarga/resumenes-estadisticos-\d{4}_\d{4}_\d{2}_\d+\.xlsx)"', t)
    urls = sorted(set(urls))
    if not urls:
        raise RuntimeError('No se encontraron archivos Excel en la SIPEN')
    with zipfile.ZipFile(destino, 'w', zipfile.ZIP_DEFLATED) as z:
        for u in urls:
            zi = zipfile.ZipInfo(u.rsplit('/', 1)[-1], date_time=(2000, 1, 1, 0, 0, 0))
            z.writestr(zi, _get(u))


def _limpia(s) -> str:
    s = re.sub(r'[\d*]+$', '', str(s or '').strip()).strip()
    return re.sub(r'\s+', ' ', s)


def leer_excel(datos: bytes) -> tuple[dt.date, dict]:
    ws = openpyxl.load_workbook(io.BytesIO(datos), data_only=True, read_only=True).worksheets[0]
    filas = [list(r) for r in ws.iter_rows(values_only=True)]
    titulo = ' '.join(str(c) for r in filas[:8] for c in r if c)
    m = re.search(r'Resumen estad[ií]stico previsional al (\d{1,2}) de (\w+) de (\d{4})', titulo)
    if not m:
        raise ValueError(f'Formato desconocido: «{titulo[:120]}»')
    corte = fin_de_mes(int(m.group(3)), mes(m.group(2)))
    col = None
    for r in filas[:10]:
        for j, c in enumerate(r):
            if isinstance(c, str) and mes(c.split(' ')[0]) == corte.month and c.strip().endswith(str(corte.year)):
                col = j
                break
        if col is not None:
            break
    if col is None:
        raise ValueError('No se encontró la columna del mes del corte')
    out, sec = {}, None
    for r in filas:
        et = next((c for c in r[:col] if isinstance(c, str) and c.strip()), None)
        if not et:
            continue
        base = _limpia(et)
        nueva = next((v for k, v in SECCIONES.items() if base.startswith(k)), None)
        if nueva:
            sec = nueva
            if sec in ('afiliados', 'cotizantes', 'patrimonio'):
                v, _ = numero(r[col])
                if v is not None:
                    out[(sec, 'sistema')] = v
            continue
        if base in ('Pensiones por discapacidad', 'Notas:') or base.startswith('Recaudación') or base.startswith('Aportes') or base.startswith('Densidad'):
            sec = None
            continue
        if sec is None or base in OMITIR:
            continue
        v, _ = numero(r[col])
        if v is None:
            continue
        nombre = 'Promedio del sistema' if base == 'Promedio' else base
        out[(sec, nombre)] = v * 100 if sec == 'rentabilidad' else v
    return corte, out


def leer(ruta: Path, captura: str, url_archivo: str | None = None) -> Lote:
    lote = Lote(FUENTE, Documento(FUENTE, 'resumen_previsional', ruta.name, ruta, url_archivo or RAIZ, None, captura))
    por_mes = {}
    with zipfile.ZipFile(ruta) as z:
        for n in sorted(z.namelist(), key=lambda x: int(re.search(r'_(\d+)\.xlsx$', x).group(1))):
            try:
                corte, datos = leer_excel(z.read(n))
            except ValueError as e:
                lote.pendientes.append(Pendiente(n, 'archivo_ilegible', str(e), 'Revisar el archivo en la SIPEN.'))
                continue
            if corte in por_mes:
                lote.pendientes.append(Pendiente(f'{corte:%Y-%m}', 'mes_publicado_dos_veces',
                    f'La SIPEN publicó dos archivos para {corte:%m/%Y}; se usa el más reciente ({n}).', 'Ninguna.'))
            por_mes[corte] = datos
    series, inst = {}, {}
    for corte, datos in sorted(por_mes.items()):
        for (sec, nombre), v in datos.items():
            ent = 'sistema' if nombre in ('sistema', 'Promedio del sistema') else slug(nombre, 40)
            cod = f'sipen.{sec}.{ent}'
            if ent != 'sistema' and nombre in AFP:
                inst.setdefault(ent, {'codigo': f'afp_{ent}', 'nombre': f'AFP {nombre}', 'tipo': 'afp', 'regulador': 'sipen', 'subtipo': 'AFP', 'nombre_fuente': nombre})
            if cod not in series:
                quien = 'el sistema' if ent == 'sistema' else (f'AFP {nombre}' if nombre in AFP else nombre)
                series[cod] = Serie(codigo=cod, nombre=f'{quien}: {sec} de los fondos de pensiones', categoria='fondo_pension',
                                    variable=f'sipen_{sec}', unidad=UNIDAD[sec], frecuencia='mensual',
                                    agregacion='promedio' if sec == 'rentabilidad' else 'fin_de_periodo', fuente=FUENTE,
                                    institucion=f'afp_{ent}' if nombre in AFP else 'sipen', moneda='DOP' if sec == 'patrimonio' else None, url=RAIZ,
                                    notas=('Rentabilidad nominal de los últimos 12 meses (notas del resumen de la SIPEN).' if sec == 'rentabilidad' else None))
            if sec == 'rentabilidad' and v == 0 and (('patrimonio', nombre) not in datos):
                lote.pendientes.append(Pendiente(f'{cod} {corte}', 'rentabilidad_cero_sin_patrimonio',
                    f'{nombre} aparece con rentabilidad 0 y sin patrimonio en {corte:%m/%Y}; no se guarda.', 'Ninguna.'))
                continue
            rev = 'fuera_de_rango' if sec == 'rentabilidad' and not (-50 <= v <= 60) else None
            lote.obs.append(Obs(cod, corte, v.quantize(v.__class__('0.0001')) if sec == 'rentabilidad' else v, revisar=rev))
    if not lote.obs:
        raise ValueError('No se leyó ningún dato de la SIPEN')
    lote.series = list(series.values())
    lote.extra['instituciones'] = list(inst.values())
    lote.documento.fecha_publicacion = max(o.fecha_ref for o in lote.obs)
    lote.validar_basico()
    return lote
