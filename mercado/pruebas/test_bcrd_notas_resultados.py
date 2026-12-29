"""Resultados de subasta de Notas del BCRD desde el PDF del día: lectura de los PDF reales, validaciones,
conciliación con el Excel histórico y la corrida completa."""
import datetime as dt
import json
import shutil
import sys
from decimal import Decimal
from pathlib import Path

import pytest

import actualizar
from caoba_mercado import lotes
from caoba_mercado.conectores import bcrd_notas_resultados as R
from caoba_mercado.conectores.bcrd_notas_convocatoria import leer_pdf as leer_convocatoria

MERCADO = Path(__file__).resolve().parents[1]
M = MERCADO / 'muestras'
PDF_9DIC = M / 'bcrd_notas_resultados_2026-12-09.pdf'
PDF_2DIC = M / 'bcrd_notas_resultados_2026-12-02.pdf'
EXCEL = MERCADO / 'datos' / 'bcrd_notas.csv'  # instantánea del Excel histórico (incluye la subasta del 2 dic)


def conv_9dic():
    return leer_convocatoria(M / 'bcrd_notas_convocatoria.pdf')


def conv_2dic():
    return leer_convocatoria(M / 'bcrd_notas_convocatoria_anterior.pdf')


def excel_hasta(fecha: str) -> dict:
    """Instantánea del Excel como estaba antes de la subasta indicada: sin esa subasta ni las posteriores, y sin las Notas
    que nacieron en ellas (la instantánea real sigue creciendo con cada corrida)."""
    todo = lotes.leer_instantanea(EXCEL)
    subs = [k[1].split('|')[:2] for k in todo if k[0] == 'sub']
    nuevas = {i for i, _ in subs} - {i for i, f in subs if f < fecha}
    return {k: v for k, v in todo.items()
            if not (k[0] == 'sub' and k[1].split('|')[1] >= fecha) and not (k[0] == 'nota' and k[1] in nuevas)}


def test_lee_el_resultado_del_9_dic_2026():
    """Valores comprobados contra el PDF publicado por el BCRD en bancentral.gov.do el 9 dic 2026."""
    r = R.leer_pdf(PDF_9DIC)
    assert r['fecha_subasta'] == dt.date(2026, 12, 9)
    assert r['total_recibido_mm'] == Decimal('57874.3') and r['total_adjudicado_mm'] == Decimal('18574.2')
    e = {x['isin']: x for x in r['emisiones']}
    assert list(e) == ['DO1002230824', 'DO1002261324', 'DO1002261621', 'DO1002262520']
    assert e['DO1002230824']['adjudicado_vn'] == Decimal('897.9') and e['DO1002230824']['rendimiento_prom'] == Decimal('0.09986105')
    assert e['DO1002261324']['adjudicado_vn'] == Decimal('14.5') and e['DO1002261324']['rendimiento_prom'] == Decimal('0.09968693')
    assert e['DO1002261621']['desierta'] and e['DO1002261621']['adjudicado_vn'] is None and e['DO1002261621']['recibido_vn'] == Decimal('30.0')
    assert e['DO1002262520']['adjudicado_vn'] == Decimal('17661.9') and e['DO1002262520']['rendimiento_prom'] == Decimal('0.1141514')
    assert e['DO1002262520']['precio_corte'] == Decimal('0.96280507') and e['DO1002262520']['dias_al_vencimiento'] == 1820


def test_completa_cupon_liquidacion_y_plazo_sin_estimar():
    subs, notas = R.armar(R.leer_pdf(PDF_9DIC), conv_9dic(), excel_hasta('2026-12-09'), dt.date(2026, 12, 9))
    s = {x['isin']: x for x in subs}
    assert {x['fecha_liquidacion'] for x in subs} == {dt.date(2026, 12, 11)}
    assert s['DO1002230824']['plazo_anios'] == Decimal('1.5') and s['DO1002230824']['cupon'] == Decimal('0.1')
    assert s['DO1002262520']['plazo_anios'] == Decimal('5') and s['DO1002262520']['cupon'] == Decimal('0.105')
    assert s['DO1002262520']['adjudicado_vn'] == Decimal('17661900000')
    assert s['DO1002261621']['estado'] == 'desierta'
    # Solo la Nota nueva (primera subasta el 9 dic) se declara como nota
    assert [n['isin'] for n in notas] == ['DO1002262520'] and notas[0]['primera_subasta'] == dt.date(2026, 12, 9)


def test_el_pdf_del_2_dic_cuadra_con_el_excel_salvo_redondeo():
    """El PDF del 2 dic y la fila del Excel de esa subasta dan la misma clave y los mismos valores (salvo redondeo):
    al llegar el Excel, la conciliación no los reenvía a Supabase."""
    subs, notas = R.armar(R.leer_pdf(PDF_2DIC), conv_2dic(), excel_hasta('2026-12-02'), dt.date(2026, 12, 2))
    excel = lotes.leer_instantanea(EXCEL)
    for s in subs:
        k = ('sub', f'{s["isin"]}|2026-12-02|{lotes._txt(s["plazo_anios"])}')
        assert k in excel, k
        assert R.equivalentes(json.loads(json.dumps(s, default=lotes._json)), json.loads(excel[k])), k
    assert notas == []


def test_conciliar_quita_lo_igual_y_deja_lo_distinto(tmp_path):
    subs, _ = R.armar(R.leer_pdf(PDF_2DIC), conv_2dic(), excel_hasta('2026-12-02'), dt.date(2026, 12, 2))
    previas = {('sub', f'{s["isin"]}|2026-12-02|{lotes._txt(s["plazo_anios"])}'): json.dumps(s, default=lotes._json) for s in subs}
    excel = lotes.leer_instantanea(EXCEL)
    filas = [json.loads(v) for (t, k), v in excel.items() if t == 'sub' and '|2026-12-02|' in k]
    filas[0]['rendimiento_prom'] = '0.12'  # un dato que de verdad cambió
    lote = type('L', (), {})()
    lote.extra = {'subastas': [dict(f, fecha_subasta=dt.date.fromisoformat(f['fecha_subasta']), plazo_anios=Decimal(f['plazo_anios'])) for f in filas]}
    assert R.conciliar(lote, previas) == 3
    assert len(lote.extra['subastas']) == 1 and lote.extra['subastas'][0]['rendimiento_prom'] == '0.12'


def test_desierta_equivale_a_sin_adjudicacion_del_excel():
    assert R.equivalentes({'estado': 'desierta'}, {'estado': 'sin_adjudicacion', 'adjudicado_vn': None})
    assert not R.equivalentes({'estado': 'desierta'}, {'estado': 'adjudicada', 'adjudicado_vn': '1000000'})
    base = {'estado': 'adjudicada', 'adjudicado_vn': '897900000', 'precio_corte': '0.99970886', 'rendimiento_prom': '0.09986105'}
    assert R.equivalentes(base, dict(base, adjudicado_vn='897920000', rendimiento_prom='0.0998610512'))
    assert not R.equivalentes(base, dict(base, adjudicado_vn='898000000'))


def test_falla_sin_la_convocatoria_de_esa_subasta():
    with pytest.raises(ValueError, match='No hay convocatoria guardada'):
        R.armar(R.leer_pdf(PDF_9DIC), conv_2dic(), excel_hasta('2026-12-09'), dt.date(2026, 12, 9))


def _filas_y_texto(pdf):
    import pdfplumber
    with pdfplumber.open(pdf) as p:
        return [f for t in p.pages[0].extract_tables() for f in t], p.pages[0].extract_text()


def test_falla_si_los_totales_no_cuadran():
    filas, texto = _filas_y_texto(PDF_9DIC)
    filas = [[('17,000.0' if c == '17,661.9' else c) for c in f] for f in filas]
    with pytest.raises(ValueError, match='no cuadran'):
        R.leer_tabla(filas, texto)


def test_falla_si_un_rendimiento_sale_de_rango():
    filas, texto = _filas_y_texto(PDF_9DIC)
    filas = [[('99.986105%' if c == '9.986105%' else c) for c in f] for f in filas]
    with pytest.raises(ValueError, match='rendimiento fuera de rango'):
        R.leer_tabla(filas, texto)


def test_no_acepta_otro_documento():
    with pytest.raises(ValueError, match='No es un resultado'):
        R.leer_tabla([], 'Convocatoria · Subasta Competitiva de Letras')


def test_url_con_parametro_anticache():
    u = R.url_descarga(dt.datetime(2026, 12, 9, 17, 0, tzinfo=dt.timezone.utc))
    assert u.startswith(R.URL_ARCHIVO + '?v=') and u.endswith(str(int(dt.datetime(2026, 12, 9, 17, 0, tzinfo=dt.timezone.utc).timestamp())))


def correr(monkeypatch, entrada, salida):
    monkeypatch.setattr(sys, 'argv', ['actualizar.py', '--solo', 'bcrd_notas_resultados', '--archivos', str(entrada), '--salida', str(salida)])
    actualizar.main()
    return json.loads((salida / 'lotes' / 'indice.json').read_text())


def test_corrida_publica_la_subasta_y_acumula_la_instantanea(monkeypatch, tmp_path):
    entrada, out = tmp_path / 'in', tmp_path / 'out'
    entrada.mkdir()
    (out / 'datos').mkdir(parents=True)
    lotes.escribir_instantanea(out / 'datos' / 'bcrd_notas.csv', excel_hasta('2026-12-02'))
    # Subasta del 2 dic, con su convocatoria
    (out / 'datos' / 'notas_convocatoria.json').write_text(json.dumps(conv_2dic()), encoding='utf-8')
    shutil.copyfile(PDF_2DIC, entrada / 'bcrd_notas_resultados.pdf')
    idx = correr(monkeypatch, entrada, out)
    res = idx['corridas'][-1]['resultados'][0]
    assert res['documento'] == 'bcrd_notas_resultados' and res['estado'] == 'exito', res
    lote = json.loads((out / 'lotes' / idx['lotes'][-1]['archivo']).read_text())
    assert lote['fuente'] == 'bcrd_notas' and lote['documento']['variable'] == 'resultados_subasta_notas'
    assert len(lote['subastas']) == 4 and lote['documento']['fecha_publicacion'] == '2026-12-02'
    # Mismo archivo: sin novedad
    idx = correr(monkeypatch, entrada, out)
    assert idx['corridas'][-1]['resultados'][0]['estado'] == 'sin_novedad'
    # Subasta del 9 dic: entra solo lo nuevo y la instantánea conserva la del 2 dic
    lotes.escribir_instantanea(out / 'datos' / 'bcrd_notas.csv', excel_hasta('2026-12-09'))
    (out / 'datos' / 'notas_convocatoria.json').write_text(json.dumps(conv_9dic()), encoding='utf-8')
    shutil.copyfile(PDF_9DIC, entrada / 'bcrd_notas_resultados.pdf')
    idx = correr(monkeypatch, entrada, out)
    lote = json.loads((out / 'lotes' / idx['lotes'][-1]['archivo']).read_text())
    assert {s['fecha_subasta'] for s in lote['subastas']} == {'2026-12-09'} and len(lote['subastas']) == 4
    assert [n['isin'] for n in lote['notas']] == ['DO1002262520']
    inst = lotes.leer_instantanea(out / 'datos' / 'bcrd_notas_resultados.csv')
    assert sum(1 for t, k in inst if t == 'sub') == 8


def test_corrida_falla_sin_convocatoria_y_no_publica(monkeypatch, tmp_path):
    entrada, out = tmp_path / 'in', tmp_path / 'out'
    entrada.mkdir()
    shutil.copyfile(PDF_9DIC, entrada / 'bcrd_notas_resultados.pdf')
    idx = correr(monkeypatch, entrada, out)
    res = idx['corridas'][-1]['resultados'][0]
    assert res['estado'] == 'fallo' and 'convocatoria' in res['mensaje'] and not idx['lotes']
