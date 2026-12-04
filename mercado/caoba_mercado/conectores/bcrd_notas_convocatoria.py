"""Convocatoria de la próxima subasta competitiva de Notas del Banco Central (BCRD).

Documento: PDF de una página «Convocatoria · Subasta Competitiva de Notas del Banco Central».
Se lee el texto por etiquetas (Código ISIN, Fecha vencimiento, Tasa de interés cupón, etc.) y se valida antes de publicar:
si falta una etiqueta, cambia el número de columnas o un valor sale de rango, falla con un mensaje claro y no publica.
Salida: mercado/datos/notas_convocatoria.json, que la app lee para mostrar «Próxima subasta».
Montos en millones de RD$ tal como los publica el BCRD; tasas en % anual. Ningún valor se completa ni se estima.
"""
from __future__ import annotations

import datetime as dt
import json
import re
from pathlib import Path

FUENTE = 'bcrd_notas_convocatoria'
URL_PAGINA = 'https://www.bancentral.gov.do/a/d/2711-notas-del-banco-central'
URL_ARCHIVO = 'https://cdn.bancentral.gov.do/documents/instrumentos-de-inversion/instrumentos-operaciones-de-mercado-abierto/documents/notas_convocatoria.pdf'
MESES = {m: i + 1 for i, m in enumerate(['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto',
                                          'septiembre', 'octubre', 'noviembre', 'diciembre'])}
ISIN = re.compile(r'\bDO\d{10}\b')


def _fecha_larga(txt: str) -> str:
    """«Miércoles 09 de diciembre del 2026» → 2026-12-09"""
    m = re.search(r'(\d{1,2})\s+de\s+([a-záéíóú]+)\s+del?\s+(\d{4})', txt, re.I)
    if not m or m.group(2).lower() not in MESES:
        raise ValueError(f'Fecha ilegible: {txt!r}')
    return dt.date(int(m.group(3)), MESES[m.group(2).lower()], int(m.group(1))).isoformat()


def _fecha_corta(txt: str) -> str:
    d, m, a = txt.split('/')
    return dt.date(int(a), int(m), int(d)).isoformat()


def _num(txt: str) -> float:
    return float(re.sub(r'[^\d.\-]', '', txt))


def _fila(lineas: list[str], etiqueta: str, n: int, patron: str) -> list[str]:
    """Valores de una fila de la tabla de emisiones. La etiqueta puede venir partida en dos líneas («Monto emisión (en RD$» / «millones)»)."""
    for i, l in enumerate(lineas):
        if l.startswith(etiqueta):
            for cand in (l[len(etiqueta):], lineas[i + 1] if i + 1 < len(lineas) else ''):
                vals = re.findall(patron, cand)
                if len(vals) == n:
                    return vals
            raise ValueError(f'«{etiqueta}»: se esperaban {n} valores')
    raise ValueError(f'El formato cambió: falta «{etiqueta}»')


def _campo(lineas: list[str], etiqueta: str) -> str:
    for l in lineas:
        if l.startswith(etiqueta):
            return l[len(etiqueta):].strip()
    raise ValueError(f'El formato cambió: falta «{etiqueta}»')


def leer_texto(texto: str) -> dict:
    lineas = [l.strip() for l in texto.splitlines() if l.strip()]
    if not any('Subasta Competitiva de Notas del Banco Central' in l for l in lineas):
        raise ValueError('No es una convocatoria de subasta de Notas del Banco Central')
    isins = ISIN.findall(_campo(lineas, 'Código ISIN'))
    n = len(isins)
    if not 1 <= n <= 8:
        raise ValueError(f'Número de emisiones fuera de rango: {n}')
    fecha = r'\d{2}/\d{2}/\d{4}'
    monto = r'RD\$[\d,]+(?:\.\d+)?'
    emis = _fila(lineas, 'Fecha emisión', n, fecha)
    venc = _fila(lineas, 'Fecha vencimiento', n, fecha)
    dias = _fila(lineas, 'Días al vencimiento', n, r'[\d,]+')
    m_emi = _fila(lineas, 'Monto emisión (en RD$', n, monto)
    m_sub = _fila(lineas, 'Monto a Subastar', n, monto)
    saldo = _fila(lineas, 'Saldo disponible (en RD$', n, monto)
    cupon = _fila(lineas, 'Tasa de interés cupón', n, r'\d+(?:\.\d+)?%')
    valor_txt = _campo(lineas, 'Fecha valor')
    total = re.search(r'RD\$([\d,]+(?:\.\d+)?)\s*millones', _campo(lineas, 'Monto total a subastar'))
    c = {
        'fuente': FUENTE,
        'fecha_subasta': _fecha_larga(_campo(lineas, 'Fecha subasta')),
        'fecha_valor': _fecha_larga(valor_txt),
        'horario': _campo(lineas, 'Hora de aceptación de oferta'),
        'metodologia': _campo(lineas, 'Metodología de adjudicación'),
        'monto_total_millones': _num(total.group(1)) if total else None,
        'denominacion': _num(_campo(lineas, 'Denominación')),
        'monto_minimo': _num(_campo(lineas, 'Monto Mínimo')),
        'pago_capital': _campo(lineas, 'Forma de pago capital'),
        'periodicidad_cupon': 'semestral' if any(l == 'Semestral' or l.startswith('Periodicidad de pago Semestral') for l in lineas) else None,
        'emisiones': [{
            'isin': isins[i], 'fecha_emision': _fecha_corta(emis[i]), 'vencimiento': _fecha_corta(venc[i]),
            'dias_al_vencimiento': int(_num(dias[i])), 'monto_emision_millones': _num(m_emi[i]),
            'monto_subastar_millones': _num(m_sub[i]), 'saldo_disponible_millones': _num(saldo[i]), 'cupon': _num(cupon[i]),
        } for i in range(n)],
    }
    validar(c)
    return c


def validar(c: dict) -> None:
    fs, fv = dt.date.fromisoformat(c['fecha_subasta']), dt.date.fromisoformat(c['fecha_valor'])
    if not 0 <= (fv - fs).days <= 7:
        raise ValueError(f'Fecha valor {fv} no corresponde a la subasta del {fs}')
    for e in c['emisiones']:
        if not 0 < e['cupon'] < 30:
            raise ValueError(f'{e["isin"]}: cupón fuera de rango ({e["cupon"]})')
        if dt.date.fromisoformat(e['vencimiento']) <= fv:
            raise ValueError(f'{e["isin"]}: vence antes de la fecha valor')
        if (dt.date.fromisoformat(e['vencimiento']) - fv).days not in range(e['dias_al_vencimiento'] - 3, e['dias_al_vencimiento'] + 4):
            raise ValueError(f'{e["isin"]}: los días al vencimiento no cuadran con las fechas')
        if e['saldo_disponible_millones'] > e['monto_emision_millones'] + 0.05:
            raise ValueError(f'{e["isin"]}: saldo disponible mayor que la emisión')
    suma = sum(e['monto_subastar_millones'] for e in c['emisiones'])
    if c['monto_total_millones'] is not None and abs(suma - c['monto_total_millones']) > 0.5:
        raise ValueError(f'La suma por emisión ({suma}) no cuadra con el total ({c["monto_total_millones"]})')


def leer_pdf(ruta: Path) -> dict:
    import pdfplumber
    with pdfplumber.open(ruta) as pdf:
        return leer_texto('\n'.join(p.extract_text() or '' for p in pdf.pages))


def guardar(c: dict, url: str | None, captura: str, sha256: str, salida: Path) -> None:
    c = dict(c, url_origen=url or URL_PAGINA, fecha_captura=captura, sha256=sha256)
    salida.write_text(json.dumps(c, ensure_ascii=False, indent=1) + '\n', encoding='utf-8')
