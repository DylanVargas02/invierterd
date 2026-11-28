"""Conector: boletín mensual de ADOSAFI (fondos de inversión abiertos y cerrados).

ADOSAFI es la asociación de las administradoras de fondos (fuente privada, no un regulador). Su
boletín en PDF (https://adosafi.org/boletines-informativos/) trae, por fondo:
- «Datos generales fondos operando»: código SIMV, administradora, moneda y patrimonio (AUM) en RD$;
- «Rentabilidades históricas»: rendimiento de los últimos 30, 90 y 180 días, del último año y
  desde el inicio, tal como lo publica ADOSAFI.
Solo se guardan las filas que se leen completas y sin ambigüedad; el resto va a pendientes.
"""
from __future__ import annotations

import datetime as dt
import io
import re
import urllib.request
import zipfile
from decimal import Decimal
from pathlib import Path

from ..nucleo import Documento, Lote, Obs, Pendiente, Serie, fin_de_mes, mes, numero

FUENTE = 'adosafi'
PAGINA = 'https://adosafi.org/boletines-informativos/'
UA = 'Mozilla/5.0 (compatible; CaobaMercado/1.0)'
PLAZOS = [('r30', 'últimos 30 días'), ('r90', 'últimos 90 días'), ('r180', 'últimos 180 días'), ('r365', 'último año'), ('rini', 'desde el inicio')]
VAL = r'(?:-?[\d,]+\.\d+%|-|\*)'
RX_REND = re.compile(rf'(SIVFI[AC]-\d{{3}})\s+({VAL})\s+({VAL})\s+({VAL})\s+({VAL})\s+({VAL})\s*\**\s*$')
RX_DATOS = re.compile(r'^(?P<nombre>.+?)\s+(?P<cod>SIVFI[AC]-\d{3})\s+(?:(?P<afi>.+?)\s+)?(?P<mon>DOP|USD)\s+DOP\$\s*(?P<aum>[\d,]+)')
AFIS = ['BHD Fondos', 'AFI Universal', 'AFI Reservas', 'AFI Popular', 'JMMB Fondos', 'Excel', 'Altio', 'Advanced', 'Pioneer Funds', 'Interval Safi',
        'Latitude (TC Latam)', 'United Capital']


def _get(url: str) -> bytes:
    req = urllib.request.Request(url, headers={'User-Agent': UA})
    with urllib.request.urlopen(req, timeout=120) as r:
        return r.read()


def descargar(destino: Path, hoy: dt.date | None = None) -> None:
    """Baja los boletines de los últimos 12 meses publicados en la página de ADOSAFI."""
    hoy = hoy or dt.date.today()
    t = _get(PAGINA).decode('utf-8', 'ignore')
    urls = sorted(set(re.findall(r'href="(https://adosafi\.org/wp-content/uploads/\d{4}/\d{2}/Boletin-[^"]+\.pdf)"', t)))
    elegidos = []
    for u in urls:
        f = fecha_boletin(u)
        if f and (hoy - f).days <= 400:
            elegidos.append(u)
    if not elegidos:
        raise RuntimeError('No se encontraron boletines recientes de ADOSAFI')
    with zipfile.ZipFile(destino, 'w', zipfile.ZIP_STORED) as z:
        for u in elegidos:
            z.writestr(zipfile.ZipInfo(u.rsplit('/', 1)[-1], date_time=(2000, 1, 1, 0, 0, 0)), _get(u))


def fecha_boletin(nombre: str) -> dt.date | None:
    m = re.search(r'Boletin-([A-Za-zÁÉÍÓÚáéíóú]+)-(\d{4})', nombre)
    if not m or not mes(m.group(1)):
        return None
    return fin_de_mes(int(m.group(2)), mes(m.group(1)))


def _pct(s: str) -> Decimal | None:
    if s in ('-', '*'):
        return None
    v, _ = numero(s.rstrip('%').replace(',', ''))
    return v


def leer_pdf(datos: bytes) -> tuple[dict, dict, list[str]]:
    import pdfplumber
    fondos, rend, dudas = {}, {}, []
    with pdfplumber.open(io.BytesIO(datos)) as pdf:
        if not any((p.extract_text() or '').strip() for p in pdf.pages):
            return fondos, rend, ['__sin_texto__']
        for p in pdf.pages:
            t = p.extract_text() or ''
            sin = t.replace(' ', '')
            if 'Datosgeneralesfondosoperando' in sin:
                for ln in t.splitlines():
                    m = RX_DATOS.search(ln.strip())
                    if m:
                        afi = (m.group('afi') or '').strip() or None
                        if afi and afi not in AFIS:
                            afi = None
                        aum, _ = numero(m.group('aum'))
                        nom = m.group('nombre').strip()
                        fechas = list(re.finditer(r'\d{1,2}/\d{1,2}/\d{4}\s+', nom))
                        if fechas:
                            nom = nom[fechas[-1].end():]
                        nom = re.sub(r'^(?:(?:o|A|tre|ib|d|C)\s+)+', '', nom).strip()
                        fondos[m.group('cod')] = {'nombre': nom, 'afi': afi, 'moneda': m.group('mon'), 'aum': aum}
            if 'Rentabilidadeshist' in sin:
                for ln in t.splitlines():
                    m = RX_REND.search(ln.strip())
                    if m:
                        rend[m.group(1)] = [_pct(x) for x in m.groups()[1:]]
                    elif re.search(r'SIVFI[AC]-\d{3}', ln):
                        dudas.append(ln.strip()[:160])
    return fondos, rend, dudas


def leer(ruta: Path, captura: str, url_archivo: str | None = None) -> Lote:
    lote = Lote(FUENTE, Documento(FUENTE, 'boletin_fondos', ruta.name, ruta, url_archivo or PAGINA, None, captura))
    series, fondos_meta, leidos = {}, {}, []
    with zipfile.ZipFile(ruta) as z:
        for n in sorted(z.namelist(), key=lambda x: fecha_boletin(x) or dt.date.min):
            f = fecha_boletin(n)
            if not f:
                lote.pendientes.append(Pendiente(n, 'boletin_sin_fecha', 'No se pudo leer el mes del nombre del archivo.', 'Revisar.'))
                continue
            F, R, dudas = leer_pdf(z.read(n))
            if dudas == ['__sin_texto__']:
                lote.pendientes.append(Pendiente(n, 'boletin_sin_texto', 'El PDF es una imagen escaneada; sus datos no se pueden leer sin OCR.', 'Se omite ese mes.'))
                continue
            if not R:
                lote.pendientes.append(Pendiente(n, 'boletin_ilegible', 'No se encontró la tabla de rentabilidades.', 'Revisar el formato del boletín.'))
                continue
            leidos.append((n, f, F, R, dudas))
            for cod, meta in F.items():
                fondos_meta.setdefault(cod, {}).update({k: v for k, v in meta.items() if v is not None and k != 'aum'})
    meta_global = dict(fondos_meta)
    fondos_meta = {}
    for n, f, F, R, dudas in leidos:
        if True:
            for d in dudas:
                lote.pendientes.append(Pendiente(f'{f:%Y-%m} · {d[:60]}', 'fila_no_leida', f'Fila del boletín que no se pudo leer completa: «{d}».', 'Se omite.'))
            for cod, vals in R.items():
                meta = {**meta_global.get(cod, {}), **{k: v for k, v in F.get(cod, {}).items() if v is not None}}
                meta.setdefault('aum', None)
                if not meta.get('moneda') or not meta.get('nombre'):
                    lote.pendientes.append(Pendiente(f'{f:%Y-%m} · {cod}', 'fondo_sin_moneda', 'El fondo aparece en rentabilidades pero no en datos generales.', 'Se omite.'))
                    continue
                fondos_meta[cod] = meta
                c = cod.lower().replace('-', '_')
                for (suf, nom), v in zip(PLAZOS, vals):
                    if v is None:
                        continue
                    s = f'adosafi.{c}.{suf}'
                    if s not in series:
                        series[s] = Serie(codigo=s, nombre=f'{meta["nombre"]}: rendimiento {nom}', categoria='fondo_abierto' if cod.startswith('SIVFIA') else 'fondo_cerrado',
                                          variable=f'adosafi_{suf}', unidad='% anual', frecuencia='mensual', agregacion='dato', fuente=FUENTE,
                                          moneda=meta['moneda'], url=PAGINA, notas='Rendimiento publicado por ADOSAFI en su boletín mensual.')
                    lote.obs.append(Obs(s, f, v, revisar='rendimiento_atipico' if abs(v) > 60 else None))
                if F.get(cod, {}).get('aum') is not None:
                    s = f'adosafi.{c}.aum'
                    if s not in series:
                        series[s] = Serie(codigo=s, nombre=f'{meta["nombre"]}: patrimonio administrado', categoria='fondo_abierto' if cod.startswith('SIVFIA') else 'fondo_cerrado',
                                          variable='adosafi_aum', unidad='DOP (dólares convertidos por ADOSAFI)', frecuencia='mensual', agregacion='fin_de_periodo',
                                          fuente=FUENTE, moneda='DOP', url=PAGINA)
                    lote.obs.append(Obs(s, f, F[cod]['aum']))
    if not lote.obs:
        raise ValueError('No se leyó ningún fondo de ADOSAFI')
    lote.series = list(series.values())
    lote.extra['fondos'] = []
    for k, v in sorted(fondos_meta.items()):
        c = k.lower().replace('-', '_')
        ser = next((f'adosafi.{c}.{suf}' for suf in ('r365', 'r180', 'r90', 'r30', 'rini', 'aum') if f'adosafi.{c}.{suf}' in series), None)
        if ser:
            lote.extra['fondos'].append({'codigo': 'adosafi_' + c, 'nombre': v['nombre'], 'administradora': v.get('afi'),
                                         'tipo': 'abierto' if k.startswith('SIVFIA') else 'cerrado', 'moneda': v['moneda'], 'serie': ser, 'activo': True})
    lote.documento.fecha_publicacion = max(o.fecha_ref for o in lote.obs)
    lote.validar_basico()
    return lote
