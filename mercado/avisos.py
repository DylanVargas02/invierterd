"""Abre o cierra issues en GitHub según la salud de cada fuente (lo ejecuta la tarea después de cada corrida).

- Abre un issue si un documento falló 2 corridas seguidas («error») o lleva más días sin datos nuevos de lo
  esperado para su frecuencia («atrasada»). Uno por documento, con la etiqueta «mercado-fuente».
- Lo cierra con un comentario cuando la fuente se recupera.
Usa el GITHUB_TOKEN de la propia tarea (permiso issues: write). Sin token, solo imprime lo que haría.
"""
from __future__ import annotations

import json
import os
import sys
import urllib.error
import urllib.request
from pathlib import Path

AQUI = Path(__file__).resolve().parent
ETIQUETA = 'mercado-fuente'
TEXTO = {'error': 'falló dos corridas seguidas', 'atrasada': 'lleva más días sin datos nuevos de lo esperado'}


def api(metodo: str, ruta: str, cuerpo: dict | None = None):
    token, repo = os.environ['GITHUB_TOKEN'], os.environ['GITHUB_REPOSITORY']
    req = urllib.request.Request(f'https://api.github.com/repos/{repo}{ruta}', method=metodo,
                                 data=json.dumps(cuerpo).encode() if cuerpo is not None else None,
                                 headers={'Authorization': f'Bearer {token}', 'Accept': 'application/vnd.github+json',
                                          'X-GitHub-Api-Version': '2022-11-28', 'User-Agent': 'caoba-mercado'})
    try:
        with urllib.request.urlopen(req, timeout=30) as r:
            return json.loads(r.read() or b'null')
    except urllib.error.HTTPError as e:
        if e.code == 422:  # ya existe (por ejemplo, la etiqueta)
            return None
        raise


def decidir(estado: dict, abiertos: dict[str, int]) -> tuple[list, list]:
    """Devuelve (abrir, cerrar): abrir = [(documento, salud, detalle)], cerrar = [(documento, numero)]."""
    abrir, cerrar = [], []
    for doc, e in sorted(estado.items()):
        s = e.get('salud')
        if s in TEXTO and doc not in abiertos:
            abrir.append((doc, s, e))
        elif s not in TEXTO and doc in abiertos:
            cerrar.append((doc, abiertos[doc]))
    return abrir, cerrar


def main():
    estado = json.loads((AQUI / 'datos' / 'estado.json').read_text(encoding='utf-8'))
    if not os.environ.get('GITHUB_TOKEN'):
        abrir, cerrar = decidir(estado, {})
        for d, s, _ in abrir:
            print(f'(sin token) abriría: {d} · {TEXTO[s]}')
        return 0
    api('POST', '/labels', {'name': ETIQUETA, 'color': 'b60205', 'description': 'Fuente de Mercado con problemas'})
    abiertos = {}
    for i in api('GET', f'/issues?state=open&labels={ETIQUETA}&per_page=100') or []:
        t = i['title']
        if t.startswith('Mercado · ') and ':' in t:
            abiertos[t[len('Mercado · '):t.index(':')]] = i['number']
    abrir, cerrar = decidir(estado, abiertos)
    run = f"{os.environ.get('GITHUB_SERVER_URL', 'https://github.com')}/{os.environ['GITHUB_REPOSITORY']}/actions/runs/{os.environ.get('GITHUB_RUN_ID', '')}"
    for d, s, e in abrir:
        cuerpo = (f"La fuente **{d}** {TEXTO[s]}.\n\n- Último mensaje: {e.get('mensaje', '—')}\n- Fallos seguidos: {e.get('fallos_seguidos', 0)}\n"
                  f"- Último dato: {e.get('ultima_observacion') or '—'}\n- Última novedad: {e.get('ultima_novedad') or '—'}\n"
                  f"- Máximo esperado sin novedad: {e.get('dias_sin_novedad_max', '—')} días ({e.get('frecuencia', '')})\n- Corrida: {run}\n\n"
                  'Este issue se cierra solo cuando la fuente se recupere.')
        api('POST', '/issues', {'title': f'Mercado · {d}: {TEXTO[s]}', 'body': cuerpo, 'labels': [ETIQUETA]})
        print('abierto:', d)
    for d, n in cerrar:
        api('POST', f'/issues/{n}/comments', {'body': f'La fuente se recuperó en la corrida {run}. Se cierra automáticamente.'})
        api('PATCH', f'/issues/{n}', {'state': 'closed', 'state_reason': 'completed'})
        print('cerrado:', d)
    return 0


if __name__ == '__main__':
    sys.exit(main())
