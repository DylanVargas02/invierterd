"""Guarda muestras de las fuentes que se consultan por API (no por archivo) para revisar su formato y para las pruebas.

Lo ejecuta la tarea «Mercado · sondeo de fuentes». Escribe en mercado/muestras/.
"""
import json
import sys
import urllib.parse
import urllib.request
from pathlib import Path

AQUI = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(AQUI))
from caoba_mercado.conectores import bcrd_noticias, sb_simbad  # noqa: E402

M = AQUI / 'muestras'
M.mkdir(exist_ok=True)
for nombre, f in (('bcrd_noticias.json', bcrd_noticias.descargar), ('sb_simbad.json', sb_simbad.descargar)):
    try:
        f(M / nombre)
        print(nombre, 'ok', (M / nombre).stat().st_size)
    except Exception as e:  # noqa: BLE001
        print(nombre, 'error', e)
# Tres artículos del listado del BCRD tal como llegan, para ver todos sus campos (imágenes incluidas)
req = urllib.request.Request(bcrd_noticias.SITIO + '/Home/GetContentForRender', method='POST',
                             data=urllib.parse.urlencode({'id': 2686, 'languageName': 'es'}).encode(),
                             headers={'Content-Type': 'application/x-www-form-urlencoded', 'User-Agent': bcrd_noticias.UA})
with urllib.request.urlopen(req, timeout=90) as r:
    j = json.loads(r.read().decode('utf-8'))
items = j['result']['dynamicContent']['articleList']['articleList']['items'][:3]
(M / 'bcrd_noticias_crudo.json').write_text(json.dumps(items, ensure_ascii=False, indent=1), encoding='utf-8')
print('bcrd_noticias_crudo.json ok')
