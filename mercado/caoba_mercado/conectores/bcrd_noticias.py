"""Conector: noticias y comunicados de política monetaria del BCRD.

La web del BCRD arma sus listados con una consulta POST a /Home/GetContentForRender (la misma que
hace la página en el navegador). Se leen las páginas «Noticias» (2686) y «Comunicados de política
monetaria» (2576). Cada noticia guarda título, fecha, el primer párrafo que publica el BCRD y el
enlace; los temas se asignan con reglas de texto, sin inteligencia artificial.
"""
from __future__ import annotations

import datetime as dt
import html
import json
import re
import urllib.parse
import urllib.request
from pathlib import Path

from ..nucleo import Documento, Lote

FUENTE = 'bcrd_noticias'
SITIO = 'https://www.bancentral.gov.do'
PAGINAS = {2686: 'noticia', 2576: 'politica_monetaria'}
UA = 'Mozilla/5.0 (compatible; CaobaMercado/1.0)'

TEMAS = [  # tema: expresión (sobre título + resumen, sin acentos y en minúsculas)
    ('tasa_politica', r'tasa de politica monetaria|\btpm\b|politica monetaria'),
    ('inflacion', r'inflacion|indice de precios|\bipc\b'),
    ('tipo_cambio', r'tipo de cambio|tasa de cambio|mercado cambiario|\bdolar'),
    ('crecimiento', r'imae|actividad economica|crecimiento|\bpib\b|economia dominicana crec'),
    ('remesas', r'remesa'),
    ('reservas', r'reservas internacionales'),
    ('turismo', r'turis'),
    ('sistema_financiero', r'sistema financiero|banca|bancos|credito|liquidez|encaje'),
    ('fmi', r'\bfmi\b|fondo monetario'),
    ('notas_bcrd', r'notas del banco central|subasta|letras'),
]


def _sin_acentos(s: str) -> str:
    import unicodedata
    return unicodedata.normalize('NFKD', s).encode('ascii', 'ignore').decode().lower()


def descargar(destino: Path, hoy: dt.date | None = None) -> None:
    out = {}
    for pid in PAGINAS:
        req = urllib.request.Request(SITIO + '/Home/GetContentForRender', method='POST',
                                     data=urllib.parse.urlencode({'id': pid, 'languageName': 'es'}).encode(),
                                     headers={'Content-Type': 'application/x-www-form-urlencoded', 'User-Agent': UA})
        with urllib.request.urlopen(req, timeout=90) as r:
            j = json.loads(r.read().decode('utf-8'))
        items = j['result']['dynamicContent']['articleList']['articleList']['items']
        out[str(pid)] = [{'id': x['id'], 'titulo': x.get('title'), 'creado': x.get('creationTime'),
                          'publicado_desde': x.get('publicationDateFrom'), 'resumen_html': x.get('previewContent'),
                          'url_propia': x.get('customUrl') if x.get('hasCustomUrl') else None, 'activo': x.get('isActive'),
                          'borrado': x.get('isDeleted'), 'miniatura': x.get('thumbnailPath'),
                          'archivos': [{'url': f.get('fileName'), 'miniatura': f.get('thumbUrl'), 'tipo': f.get('fileType'), 'ext': f.get('fileExt'),
                                        'alt': f.get('captionTitle')}
                                       for f in (x.get('articleFiles') or [])]} for x in items]
    destino.write_text(json.dumps({'formato': 1, 'paginas': out}, ensure_ascii=False, sort_keys=True), encoding='utf-8')


# Las imágenes solo se aceptan si las publica el propio BCRD (su sitio o su almacenamiento de archivos)
IMG_ORIGENES = re.compile(r'^https://(bcrdgdcprod\.blob\.core\.windows\.net|cdn\.bancentral\.gov\.do|www\.bancentral\.gov\.do)/')


def imagen(x: dict) -> tuple[str | None, str | None]:
    """Primera imagen publicada con la noticia (miniatura si existe). Devuelve (url, texto alternativo)."""
    for f in x.get('archivos') or []:
        u = f.get('miniatura') or f.get('url')
        if u and IMG_ORIGENES.match(u) and str(f.get('ext') or '').lower() in ('.jpg', '.jpeg', '.png', '.webp'):
            return u, limpiar(f.get('alt'))[:200] or None
    m = x.get('miniatura')
    if m and IMG_ORIGENES.match(m):
        return m, None
    return None, None


def limpiar(h: str | None) -> str:
    t = html.unescape(re.sub(r'<[^>]+>', ' ', h or ''))
    return re.sub(r'\s+', ' ', t).strip()


def temas(texto: str) -> list[str]:
    t = _sin_acentos(texto)
    return [k for k, rx in TEMAS if re.search(rx, t)]


def leer(ruta: Path, captura: str, url_archivo: str | None = None) -> Lote:
    j = json.loads(ruta.read_text(encoding='utf-8'))
    if j.get('formato') != 1:
        raise ValueError('Formato de noticias desconocido')
    lote = Lote(FUENTE, Documento(FUENTE, 'noticias', ruta.name, ruta, url_archivo or SITIO + '/a/d/2686-noticias', None, captura))
    vistas, noticias = set(), []
    for pid, cat in PAGINAS.items():
        for x in j['paginas'].get(str(pid), []):
            if not x.get('titulo') or x.get('borrado') or x.get('activo') is False:
                continue
            nid = f'bcrd:{x["id"]}'
            if nid in vistas:
                continue
            vistas.add(nid)
            f = x.get('creado') or ''
            if f.startswith('0001'):
                f = x.get('publicado_desde') or ''
            if not f or f.startswith('0001'):
                continue
            fecha = dt.datetime.fromisoformat(f.replace('Z', '+00:00')).astimezone(dt.timezone(dt.timedelta(hours=-4)))
            titulo = limpiar(x['titulo'])
            resumen = limpiar(x.get('resumen_html'))[:600]
            url = x.get('url_propia') if (x.get('url_propia') or '').startswith('http') else f'{SITIO}/a/d/{x["id"]}'
            img, alt = imagen(x)
            noticias.append({'id': nid, 'fuente': FUENTE, 'categoria': cat, 'titulo': titulo, 'resumen': resumen or None, 'url': url,
                             'fecha': fecha.isoformat(timespec='seconds'), 'temas': temas(titulo + ' ' + resumen),
                             'imagen': img, 'imagen_alt': alt})
    if not noticias:
        raise ValueError('No se leyó ninguna noticia')
    lote.extra['noticias'] = sorted(noticias, key=lambda n: n['fecha'], reverse=True)
    lote.documento.fecha_publicacion = dt.date.fromisoformat(lote.extra['noticias'][0]['fecha'][:10])
    return lote
