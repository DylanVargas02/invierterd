"""La corrida completa con archivos de muestra: lotes, instantáneas, salud, aislamiento entre fuentes y avisos."""
import datetime as dt
import json
import shutil
import sys
import time

import pytest

import actualizar
import avisos
from caoba_mercado import lotes

ARCHIVOS = {'bcrd_tpm.xlsx': 'bcrd_tpm.xlsx', 'bcrd_ipc_general.xls': 'bcrd_ipc.xls', 'bcrd_noticias.json': 'bcrd_noticias.json'}


@pytest.fixture
def entrada(tmp_path, muestras):
    d = tmp_path / 'in'
    d.mkdir()
    for dest, src in ARCHIVOS.items():
        shutil.copyfile(muestras / src, d / dest)
    return d


def correr(monkeypatch, entrada, salida, solo='bcrd_tpm,bcrd_ipc_general,bcrd_noticias'):
    monkeypatch.setattr(sys, 'argv', ['actualizar.py', '--solo', solo, '--archivos', str(entrada), '--salida', str(salida)])
    rc = actualizar.main()
    return rc, json.loads((salida / 'lotes' / 'indice.json').read_text()), json.loads((salida / 'datos' / 'estado.json').read_text()), \
        json.loads((salida / '_corrida.json').read_text())


def test_primera_corrida_publica_y_la_segunda_no(monkeypatch, entrada, tmp_path):
    out = tmp_path / 'out'
    rc, idx, est, c = correr(monkeypatch, entrada, out)
    assert rc == 0 and c['publicar'] and c['lotes']
    assert {r['documento']: r['estado'] for r in idx['corridas'][-1]['resultados']} == {'bcrd_tpm': 'exito', 'bcrd_ipc_general': 'exito', 'bcrd_noticias': 'exito'}
    lote_not = json.loads((out / 'lotes' / next(l['archivo'] for l in idx['lotes'] if l['documento'] == 'bcrd_noticias')).read_text())
    assert any(n.get('imagen') for n in lote_not['noticias'])
    assert est['bcrd_tpm']['salud'] == 'al_dia' and est['bcrd_tpm']['frecuencia'] == 'mensual'
    rc, idx, est, c = correr(monkeypatch, entrada, out)
    assert {r['estado'] for r in idx['corridas'][-1]['resultados']} == {'sin_novedad'}
    assert not c['publicar']  # nada nuevo, salud igual y el índice es reciente: no se hace commit


def test_una_fuente_rota_no_detiene_las_demas(monkeypatch, entrada, tmp_path):
    (entrada / 'bcrd_tpm.xlsx').write_bytes(b'no es un excel')
    rc, idx, est, c = correr(monkeypatch, entrada, tmp_path / 'out')
    R = {r['documento']: r for r in idx['corridas'][-1]['resultados']}
    assert R['bcrd_tpm']['estado'] == 'fallo' and R['bcrd_ipc_general']['estado'] == 'exito' and R['bcrd_noticias']['estado'] == 'exito'
    assert est['bcrd_tpm']['fallos_seguidos'] == 1 and est['bcrd_tpm']['salud'] == 'fallo'
    rc, idx, est, c = correr(monkeypatch, entrada, tmp_path / 'out')
    assert est['bcrd_tpm']['fallos_seguidos'] == 2 and est['bcrd_tpm']['salud'] == 'error' and c['cambio_salud']


def test_dolar_se_descarga_sin_la_copia_vieja_del_cdn(monkeypatch, tmp_path, muestras):
    pedidas = []

    def descarga(url, destino, previo):
        pedidas.append((url, previo))
        shutil.copyfile(muestras / 'bcrd_tasa_dolar_2026-12-28.xlsx', destino)
        return {}
    monkeypatch.setattr(actualizar, 'descargar', descarga)
    monkeypatch.setattr(sys, 'argv', ['actualizar.py', '--solo', 'bcrd_tipo_cambio', '--salida', str(tmp_path)])
    assert actualizar.main() == 0
    (url, previo), = pedidas
    assert '.xlsx?v=' in url and previo == {}
    est = json.loads((tmp_path / 'datos' / 'estado.json').read_text())['bcrd_tipo_cambio']
    assert est['salud'] == 'al_dia' and est['ultima_observacion'] == '2026-12-28'


def test_tiempo_maximo_por_fuente(monkeypatch, entrada, tmp_path):
    lento = actualizar.Fuente('bcrd_tpm', 'x', '.xlsx', lambda r, c, u: time.sleep(5), tiempo_max=1)
    monkeypatch.setitem(actualizar.FUENTES, 'bcrd_tpm', lento)
    t = time.time()
    rc, idx, est, c = correr(monkeypatch, entrada, tmp_path / 'out', solo='bcrd_tpm,bcrd_ipc_general')
    R = {r['documento']: r for r in idx['corridas'][-1]['resultados']}
    assert time.time() - t < 30
    assert R['bcrd_tpm']['estado'] == 'fallo' and 'tiempo máximo' in R['bcrd_tpm']['mensaje'] and R['bcrd_ipc_general']['estado'] == 'exito'


def test_lo_rechazado_no_entra_en_el_lote(monkeypatch, entrada, tmp_path):
    out = tmp_path / 'out'
    correr(monkeypatch, entrada, out, solo='bcrd_tpm')
    # Se altera la instantánea: la TPM de oct 2026 «antes» era 1.0, así que 5.5 sería un salto de 4.5 puntos
    inst = out / 'datos' / 'bcrd_tpm.csv'
    filas = lotes.leer_instantanea(inst)
    filas[('obs', 'bcrd.tpm|2026-10-31')] = '1'
    lotes.escribir_instantanea(inst, filas)
    est = json.loads((out / 'datos' / 'estado.json').read_text())
    est['bcrd_tpm'].pop('sha256')
    (out / 'datos' / 'estado.json').write_text(json.dumps(est))
    rc, idx, est, c = correr(monkeypatch, entrada, out, solo='bcrd_tpm')
    l = json.loads((out / 'lotes' / idx['lotes'][-1]['archivo']).read_text())
    assert not [o for o in l['obs'] if o[0] == 'bcrd.tpm' and o[1] == '2026-10-31']
    assert any(p['regla'] == 'salto_anormal' and 'bcrd.tpm 2026-10-31' in p['referencia'] for p in l['pendientes'])
    assert lotes.leer_instantanea(inst)[('obs', 'bcrd.tpm|2026-10-31')] == '1'  # conserva el valor anterior para volver a evaluarlo


def test_instantanea_vieja_de_noticias_sin_imagen(monkeypatch, entrada, tmp_path):
    """Las instantáneas creadas antes del campo de imagen siguen sirviendo: esas noticias se reenvían una vez con su imagen."""
    out = tmp_path / 'out'
    correr(monkeypatch, entrada, out, solo='bcrd_noticias')
    inst = out / 'datos' / 'bcrd_noticias.csv'
    filas = lotes.leer_instantanea(inst)
    viejas = {k: json.dumps({kk: vv for kk, vv in json.loads(v).items() if kk not in ('imagen', 'imagen_alt')}, sort_keys=True, ensure_ascii=False)
              for k, v in filas.items()}
    lotes.escribir_instantanea(inst, viejas)
    est = json.loads((out / 'datos' / 'estado.json').read_text())
    est['bcrd_noticias'].pop('sha256')
    (out / 'datos' / 'estado.json').write_text(json.dumps(est))
    rc, idx, est, c = correr(monkeypatch, entrada, out, solo='bcrd_noticias')
    r = idx['corridas'][-1]['resultados'][0]
    assert r['estado'] == 'exito' and r['nuevos'] == 0 and r['modificados'] == 150


def test_resumen_para_github(monkeypatch, entrada, tmp_path):
    s = tmp_path / 'resumen.md'
    monkeypatch.setenv('GITHUB_STEP_SUMMARY', str(s))
    correr(monkeypatch, entrada, tmp_path / 'out')
    t = s.read_text()
    assert '## Mercado · corrida' in t and '| bcrd_tpm |' in t and 'Salud de las fuentes' in t


def test_salud_atrasada():
    F = actualizar.Fuente('x', 'u', '.x', None, dias_sin_novedad=5)
    hoy = dt.datetime(2026, 12, 10, 10, tzinfo=actualizar.TZ)
    assert actualizar.salud({'fallos_seguidos': 0, 'ultima_novedad': '2026-12-01T10:00:00-04:00'}, F, hoy) == 'atrasada'
    assert actualizar.salud({'fallos_seguidos': 0, 'ultima_novedad': '2026-12-08T10:00:00-04:00'}, F, hoy) == 'al_dia'


def test_avisos_abre_y_cierra():
    est = {'a': {'salud': 'error'}, 'b': {'salud': 'al_dia'}, 'c': {'salud': 'atrasada'}, 'd': {'salud': 'al_dia'}}
    abrir, cerrar = avisos.decidir(est, {'c': 7, 'd': 9})
    assert [x[0] for x in abrir] == ['a'] and cerrar == [('d', 9)]


def test_convocatoria_de_notas(monkeypatch, tmp_path, muestras):
    """La convocatoria se publica como JSON para la app; una anterior no reemplaza a una más reciente."""
    ent, out = tmp_path / 'conv', tmp_path / 'out'
    ent.mkdir()
    shutil.copyfile(muestras / 'bcrd_notas_convocatoria.pdf', ent / 'bcrd_notas_convocatoria.pdf')
    rc, idx, est, c = correr(monkeypatch, ent, out, solo='bcrd_notas_convocatoria')
    conv = json.loads((out / 'datos' / 'notas_convocatoria.json').read_text())
    assert rc == 0 and c['publicar'] and conv['fecha_subasta'] == '2026-12-09' and len(conv['emisiones']) == 4
    assert conv['url_origen'].endswith('/notas_convocatoria.pdf') and conv['sha256'] and conv['fecha_captura']
    assert est['bcrd_notas_convocatoria']['salud'] == 'al_dia'
    shutil.copyfile(muestras / 'bcrd_notas_convocatoria_anterior.pdf', ent / 'bcrd_notas_convocatoria.pdf')
    rc, idx, est, c = correr(monkeypatch, ent, out, solo='bcrd_notas_convocatoria')
    assert json.loads((out / 'datos' / 'notas_convocatoria.json').read_text())['fecha_subasta'] == '2026-12-09'
    assert idx['corridas'][-1]['resultados'][0]['estado'] == 'sin_novedad'
