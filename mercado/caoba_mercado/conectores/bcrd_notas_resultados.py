"""Resultados de la última subasta competitiva de Notas del Banco Central (BCRD), desde el PDF del mismo día.

Documento: notas_resultados.pdf («Subasta Pública Competitiva · Notas del Banco Central · dd-mm-aaaa»), que el BCRD
publica la tarde de cada subasta. El Excel histórico (conector bcrd_notas) tarda alrededor de una semana en incluirla;
este conector la adelanta con los mismos campos y la misma clave (ISIN, fecha de subasta, plazo en años), de modo que
Supabase la guarda en la misma tabla.

El PDF no trae cupón, fecha de liquidación ni plazo en años. Se toman, sin estimar nada, de:
- la convocatoria de esa misma subasta (datos/notas_convocatoria.json): cupón, fecha valor (liquidación) y emisión;
- la instantánea del Excel (datos/bcrd_notas.csv): el plazo en años que el BCRD asignó a ese ISIN en su subasta anterior.
  Para un ISIN nuevo, el plazo es el de la emisión (vencimiento menos emisión, en años, redondeado a medio año), igual
  que hace el Excel en la primera subasta de cada Nota.
Si falta cualquiera de esos datos, o los totales del PDF no cuadran con sus filas, falla con un mensaje claro y no publica.

Unidades iguales a bcrd_notas: valor nominal en RD$ (el PDF publica millones), precios por 1 de valor nominal y
rendimientos en fracción. El PDF también publica rendimientos de las ofertas y medianas; la tabla de subastas no tiene
esas columnas, así que no se guardan.
"""
from __future__ import annotations

import datetime as dt
import json
import re
from decimal import Decimal
from pathlib import Path

from ..nucleo import Documento, Lote

FUENTE = 'bcrd_notas'
URL_PAGINA = 'https://www.bancentral.gov.do/a/d/2711-notas-del-banco-central'
URL_ARCHIVO = 'https://cdn.bancentral.gov.do/documents/instrumentos-de-inversion/instrumentos-operaciones-de-mercado-abierto/documents/notas_resultados.pdf'
ISIN = re.compile(r'^DO\d{10}$')
MILLON = Decimal(1_000_000)
# Tolerancias de redondeo del PDF frente al Excel: valor nominal a 0.1 millones; rendimiento con 6 decimales en %
# (8 en fracción); precios con 8 decimales en % (10 en fracción).
TOL_VN = Decimal('50000')
TOL_REND = Decimal('0.000000005')
TOL_PRECIO = Decimal('0.00000000005')


def url_descarga(ahora: dt.datetime) -> str:
    """El CDN del BCRD puede servir una copia vieja del archivo sin parámetro (comprobado el 9 dic 2026: devolvió la
    subasta del 2 dic horas después de publicada la del 9). El parámetro ?v= hace lo mismo que el enlace de su página."""
    return f'{URL_ARCHIVO}?v={int(ahora.timestamp())}'


def _num(txt: str | None) -> Decimal | None:
    if txt is None:
        return None
    t = txt.replace(',', '').replace('%', '').strip()
    if t == '':
        return None
    if not re.fullmatch(r'-?\d+(?:\.\d+)?', t):
        raise ValueError(f'Número ilegible: {txt!r}')
    return Decimal(t)


def _pct(txt: str | None) -> Decimal | None:
    n = _num(txt)
    return None if n is None else n / 100


def _fecha(txt: str) -> dt.date:
    d, m, a = re.split(r'[/-]', txt.strip())
    return dt.date(int(a), int(m), int(d))


def _anios(desde: dt.date, hasta: dt.date) -> Decimal:
    """Años entre dos fechas, redondeados a medio año (3, 5, 1.5…)."""
    medio = round((hasta - desde).days / 365.25 * 2)
    return (Decimal(medio) / 2).normalize()


def leer_tabla(filas: list[list[str | None]], texto: str) -> dict:
    """Extrae la subasta de las filas de la tabla del PDF (pdfplumber.extract_tables) y de su texto."""
    if 'NOTAS DEL BANCO CENTRAL' not in texto.upper() or 'Ofertas Adjudicadas' not in texto:
        raise ValueError('No es un resultado de subasta de Notas del Banco Central')
    m = re.search(r'NOTAS DEL BANCO CENTRAL\s+(\d{2}[/-]\d{2}[/-]\d{4})', texto, re.I)
    if not m:
        raise ValueError('El formato cambió: no se encuentra la fecha de la subasta')
    fecha_subasta = _fecha(m.group(1))
    emisiones, totales = [], None
    for f in filas:
        celdas = [(c or '').replace('\n', ' ').strip() for c in f]
        i = next((k for k, c in enumerate(celdas) if ISIN.match(c)), None)
        if i is not None:
            v = celdas[i:i + 13] + [''] * max(0, 13 - len(celdas[i:]))
            desierta = 'desierta' in v[7].lower()
            emisiones.append({
                'isin': v[0], 'fecha_vencimiento': _fecha(v[1]), 'dias_al_vencimiento': int(_num(v[2])),
                'recibido_vn': _num(v[3]), 'recibido_precio_prom': _pct(v[4]),
                'adjudicado_vn': None if desierta else _num(v[7]),
                'precio_corte': None if desierta else _pct(v[8]),
                'adjudicado_precio_prom': None if desierta else _pct(v[9]),
                'rendimiento_prom': None if desierta else _pct(v[10]),
                'rechazado_precio_prom': _pct(v[12]) if len(v) > 12 else None,
                'desierta': desierta,
            })
        elif any(c.upper() == 'TOTALES' for c in celdas):
            nums = [c for c in celdas[celdas.index(next(c for c in celdas if c.upper() == 'TOTALES')) + 1:] if c]
            totales = nums
    if not 1 <= len(emisiones) <= 8:
        raise ValueError(f'Número de emisiones fuera de rango: {len(emisiones)}')
    if not totales or len(totales) < 2:
        raise ValueError('El formato cambió: falta la fila de TOTALES')
    tot_rec, tot_adj = _num(totales[0]), _num(totales[1])
    suma_rec = sum(e['recibido_vn'] or 0 for e in emisiones)
    suma_adj = sum(e['adjudicado_vn'] or 0 for e in emisiones)
    margen = Decimal('0.05') * len(emisiones) + Decimal('0.001')
    if abs(suma_rec - tot_rec) > margen or abs(suma_adj - tot_adj) > margen:
        raise ValueError(f'Los totales no cuadran: recibido {suma_rec} frente a {tot_rec}; adjudicado {suma_adj} frente a {tot_adj}')
    for e in emisiones:
        for k in ('recibido_precio_prom', 'precio_corte', 'adjudicado_precio_prom', 'rechazado_precio_prom'):
            if e[k] is not None and not Decimal('0.5') < e[k] < Decimal('1.5'):
                raise ValueError(f'{e["isin"]}: {k} fuera de rango ({e[k]})')
        r = e['rendimiento_prom']
        if r is not None and not Decimal('0.001') < r < Decimal('0.3'):
            raise ValueError(f'{e["isin"]}: rendimiento fuera de rango ({r})')
        if not e['desierta'] and not e['adjudicado_vn']:
            raise ValueError(f'{e["isin"]}: sin monto adjudicado ni etiqueta «Declarada Desierta»')
    return {'fecha_subasta': fecha_subasta, 'emisiones': emisiones, 'total_recibido_mm': tot_rec, 'total_adjudicado_mm': tot_adj}


def leer_pdf(ruta: Path) -> dict:
    import pdfplumber
    with pdfplumber.open(ruta) as pdf:
        filas = [f for p in pdf.pages for t in p.extract_tables() for f in t]
        texto = '\n'.join(p.extract_text() or '' for p in pdf.pages)
    return leer_tabla(filas, texto)


def contexto(dir_datos: Path) -> tuple[dict, dict]:
    """(convocatoria vigente, instantánea del Excel) desde la carpeta de datos de Mercado."""
    conv = dir_datos / 'notas_convocatoria.json'
    inst = dir_datos / 'bcrd_notas.csv'
    from ..lotes import leer_instantanea
    return (json.loads(conv.read_text(encoding='utf-8')) if conv.exists() else {}), leer_instantanea(inst)


def armar(r: dict, convocatoria: dict, previas: dict, hoy: dt.date) -> tuple[list[dict], list[dict]]:
    """Completa cada emisión con cupón, liquidación y plazo. Devuelve (subastas, notas nuevas)."""
    fs = r['fecha_subasta']
    if convocatoria.get('fecha_subasta') != fs.isoformat():
        raise ValueError(f'No hay convocatoria guardada de la subasta del {fs} (la guardada es del {convocatoria.get("fecha_subasta")}); '
                         'sin ella no se conocen el cupón ni la fecha de liquidación')
    conv = {e['isin']: e for e in convocatoria['emisiones']}
    liquidacion = dt.date.fromisoformat(convocatoria['fecha_valor'])
    ultima, notas_previas = {}, set()  # ISIN → (fecha de su subasta más reciente, plazo en años)
    for (tipo, clave) in previas:
        if tipo == 'sub':
            isin, fecha, plazo = clave.split('|')
            if fecha < fs.isoformat() and (isin not in ultima or fecha > ultima[isin][0]):
                ultima[isin] = (fecha, plazo)
        elif tipo == 'nota':
            notas_previas.add(clave)
    plazos = {k: v[1] for k, v in ultima.items()}
    subastas, notas = [], []
    for e in r['emisiones']:
        c = conv.get(e['isin'])
        if c is None:
            raise ValueError(f'{e["isin"]} no figura en la convocatoria del {fs}')
        if dt.date.fromisoformat(c['vencimiento']) != e['fecha_vencimiento']:
            raise ValueError(f'{e["isin"]}: el vencimiento del resultado no coincide con la convocatoria')
        if abs((e['fecha_vencimiento'] - liquidacion).days - e['dias_al_vencimiento']) > 3:
            raise ValueError(f'{e["isin"]}: los días al vencimiento no cuadran con la fecha valor {liquidacion}')
        cupon = (Decimal(str(c['cupon'])) / 100).normalize()
        plazo_emision = _anios(dt.date.fromisoformat(c['fecha_emision']), e['fecha_vencimiento'])
        plazo = Decimal(plazos[e['isin']]) if e['isin'] in plazos else plazo_emision
        adj = e['adjudicado_vn']
        subastas.append({
            'fila_original': None, 'isin': e['isin'], 'plazo_anios': plazo, 'cupon': cupon,
            'fecha_subasta': fs, 'fecha_liquidacion': liquidacion, 'fecha_vencimiento': e['fecha_vencimiento'],
            'dias_al_vencimiento': e['dias_al_vencimiento'],
            'recibido_vn': e['recibido_vn'] * MILLON if e['recibido_vn'] is not None else None,
            'recibido_precio_prom': e['recibido_precio_prom'],
            'adjudicado_vn': adj * MILLON if adj is not None else None,
            'precio_corte': e['precio_corte'], 'adjudicado_precio_prom': e['adjudicado_precio_prom'],
            'rendimiento_prom': e['rendimiento_prom'], 'rechazado_precio_prom': e['rechazado_precio_prom'],
            'estado': 'desierta' if e['desierta'] else 'adjudicada', 'revisar': None,
        })
        if e['isin'] not in notas_previas:
            notas.append({'isin': e['isin'], 'cupon': cupon, 'vencimiento': e['fecha_vencimiento'], 'plazo_anios_original': plazo_emision,
                          'primera_subasta': fs, 'estado': 'vigente' if e['fecha_vencimiento'] >= hoy else 'vencida'})
    return subastas, notas


def leer(ruta: Path, captura: str, url: str | None, dir_datos: Path, hoy: dt.date) -> Lote:
    r = leer_pdf(ruta)
    convocatoria, previas = contexto(dir_datos)
    subastas, notas = armar(r, convocatoria, previas, hoy)
    doc = Documento(FUENTE, 'resultados_subasta_notas', ruta.name, ruta, url or URL_ARCHIVO, r['fecha_subasta'], captura)
    lote = Lote(FUENTE, doc)
    lote.extra = {'notas': notas, 'subastas': subastas}
    return lote


def _d(v) -> Decimal | None:
    return None if v in (None, '') else Decimal(str(v))


def equivalentes(pdf: dict, excel: dict) -> bool:
    """¿La fila del Excel es la misma subasta que la del PDF, salvo el redondeo del PDF?
    Compara lo que Supabase compara (adjudicado, precio de corte, rendimiento y estado). «Desierta» en el PDF equivale a
    una fila del Excel sin adjudicación (el Excel no siempre trae la etiqueta)."""
    sin_adj = {'desierta', 'sin_adjudicacion'}
    if pdf.get('estado') in sin_adj or excel.get('estado') in sin_adj:
        return pdf.get('estado') in sin_adj and excel.get('estado') in sin_adj and not _d(excel.get('adjudicado_vn'))
    for k, tol in (('adjudicado_vn', TOL_VN), ('precio_corte', TOL_PRECIO), ('rendimiento_prom', TOL_REND)):
        a, b = _d(pdf.get(k)), _d(excel.get(k))
        if (a is None) != (b is None) or (a is not None and abs(a - b) > tol):
            return False
    return True


def conciliar(lote_excel: Lote, previas_pdf: dict) -> int:
    """Quita del lote del Excel las subastas que ya se publicaron desde el PDF y que coinciden salvo redondeo, para que
    Supabase no las marque como «subasta cambiada en la fuente» cada semana. Las que difieren de verdad siguen en el lote
    y quedan como pendiente, como siempre. Devuelve cuántas quitó."""
    from ..lotes import _json, _txt
    subs = lote_excel.extra.get('subastas', [])
    quedan = []
    for s in subs:
        k = ('sub', f'{s["isin"] or "-"}|{_txt(s["fecha_subasta"])}|{_txt(s["plazo_anios"])}')
        p = previas_pdf.get(k)
        if p is not None and equivalentes(json.loads(p), json.loads(json.dumps(s, default=_json))):
            continue
        quedan.append(s)
    lote_excel.extra['subastas'] = quedan
    return len(subs) - len(quedan)
