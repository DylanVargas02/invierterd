"""Cada conector lee bien su muestra real y, si el archivo cambia de formato, falla con un error claro (nunca con datos basura).

Los valores esperados se tomaron a mano de los archivos oficiales guardados en mercado/muestras.
"""
import datetime as dt
import json
import shutil
import zipfile
from decimal import Decimal

import pytest

from caoba_mercado.conectores import (adosafi, bcrd_ipc, bcrd_notas, bcrd_noticias, bcrd_tasas_bm, bcrd_tipo_cambio, bcrd_tpm, sb_simbad,
                                      simv_fondos_cerrados, sipen)
from conftest import CAPTURA

D = dt.date


def por_serie(lote):
    return {(o.serie, o.fecha_ref): o.valor for o in lote.obs}


# ---------- Banco Central ----------
def test_tipo_cambio(muestras):
    L = bcrd_tipo_cambio.leer(muestras / 'bcrd_tasa_dolar_2026-11-27.xlsx', CAPTURA)
    v = por_serie(L)
    assert len(L.series) == 14
    assert v[('bcrd.usd_dop.venta.diaria', D(2026, 11, 27))] == Decimal('61.1019')
    assert v[('bcrd.usd_dop.compra.diaria', D(2026, 11, 27))] == Decimal('60.646')
    assert len(L.obs) == 20664


def test_tipo_cambio_con_dimension_mal_declarada(muestras):
    """Excel real del BCRD con datos al 28 dic 2026: todas sus hojas declaran dimension ref="A1"."""
    ruta = muestras / 'bcrd_tasa_dolar_2026-12-28.xlsx'
    with zipfile.ZipFile(ruta) as z:
        assert b'<dimension ref="A1"/>' in z.read('xl/worksheets/sheet1.xml')
    L = bcrd_tipo_cambio.leer(ruta, CAPTURA)
    v = por_serie(L)
    assert len(L.series) == 14
    assert L.documento.fecha_publicacion == D(2026, 12, 28)
    assert v[('bcrd.usd_dop.compra.diaria', D(2026, 12, 28))] == Decimal('61.0298')
    assert v[('bcrd.usd_dop.venta.diaria', D(2026, 12, 28))] == Decimal('61.514')
    assert v[('bcrd.usd_dop.venta.prom_mensual', D(2026, 11, 30))] == Decimal('60.7188')
    assert v[('bcrd.usd_dop.venta.fin_anual', D(2025, 12, 31))] == Decimal('63.3035')


def test_tipo_cambio_formato_cambiado(muestras):
    with pytest.raises(ValueError, match='cambió de formato'):
        bcrd_tipo_cambio.leer(muestras / 'bcrd_tpm.xlsx', CAPTURA)


def test_notas(muestras):
    L = bcrd_notas.leer(muestras / 'bcrd_notas_subastas.xlsx', CAPTURA, D(2026, 11, 28))
    assert len(L.extra['subastas']) == 224
    assert len({s['isin'] for s in L.extra['subastas'] if s['isin']}) == len(L.extra['notas'])


def test_notas_formato_cambiado(muestras):
    with pytest.raises(ValueError, match='cambió de formato'):
        bcrd_notas.leer(muestras / 'bcrd_tpm.xlsx', CAPTURA, D(2026, 11, 28))


def test_tpm(muestras):
    L = bcrd_tpm.leer(muestras / 'bcrd_tpm.xlsx', CAPTURA)
    v = por_serie(L)
    assert v[('bcrd.tpm', D(2026, 9, 30))] == Decimal('5.25')
    assert v[('bcrd.tpm', D(2026, 10, 31))] == Decimal('5.5')
    assert len([o for o in L.obs if o.serie == 'bcrd.tpm']) == 275  # ene 2004 a nov 2026


def test_tpm_formato_cambiado(muestras):
    with pytest.raises(ValueError, match='cambió de formato'):
        bcrd_tpm.leer(muestras / 'bcrd_ipc_subyacente.xlsx', CAPTURA)


def test_ipc(muestras):
    g = por_serie(bcrd_ipc.leer(muestras / 'bcrd_ipc.xls', CAPTURA, 'general'))
    s = por_serie(bcrd_ipc.leer(muestras / 'bcrd_ipc_subyacente.xlsx', CAPTURA, 'subyacente'))
    assert round(g[('bcrd.ipc.var_interanual', D(2026, 10, 31))], 2) == Decimal('5.14')
    assert round(s[('bcrd.ipc_sub.var_interanual', D(2026, 10, 31))], 2) == Decimal('4.54')


def test_ipc_formato_cambiado(muestras):
    with pytest.raises(ValueError, match='cambió de formato|base'):
        bcrd_ipc.leer(muestras / 'bcrd_ipc_subyacente.xlsx', CAPTURA, 'general')


def test_tasas_banca(muestras):
    v = por_serie(bcrd_tasas_bm.leer(muestras / 'bcrd_tbm_pasivad.xlsx', CAPTURA, 'pasiva_dop'))
    assert round(v[('bcrd.tbm.pasiva_dop.ponderado.men', D(2026, 10, 31))], 2) == Decimal('7.09')
    assert round(v[('bcrd.tbm.pasiva_dop.ponderado.men', D(2025, 10, 31))], 2) == Decimal('6.38')
    assert not any(f.month == 11 and f.year == 2026 and s.endswith('.men') for s, f in v)  # mes en curso (parcial) no se guarda


def test_tasas_banca_formato_cambiado(muestras):
    with pytest.raises(ValueError, match='cambió de formato'):
        bcrd_tasas_bm.leer(muestras / 'bcrd_tbm_activad.xlsx', CAPTURA, 'pasiva_dop')


def test_noticias(muestras):
    L = bcrd_noticias.leer(muestras / 'bcrd_noticias.json', CAPTURA)
    N = L.extra['noticias']
    assert len(N) == 150
    assert len({n['id'] for n in N}) == 150
    con_img = [n for n in N if n['imagen']]
    assert len(con_img) >= 90
    assert all(bcrd_noticias.IMG_ORIGENES.match(n['imagen']) for n in con_img)
    assert all(n['url'].startswith('https://www.bancentral.gov.do/') for n in N)


def test_noticias_rechaza_imagen_de_otro_sitio():
    x = {'archivos': [{'miniatura': 'https://ejemplo.com/foto.jpg', 'ext': '.jpg'}], 'miniatura': 'https://otro.com/a.png'}
    assert bcrd_noticias.imagen(x) == (None, None)


def test_noticias_formato_cambiado(tmp_path):
    p = tmp_path / 'n.json'
    p.write_text(json.dumps({'formato': 2}))
    with pytest.raises(ValueError, match='Formato de noticias desconocido'):
        bcrd_noticias.leer(p, CAPTURA)


# ---------- Superintendencia de Bancos ----------
def test_simbad_reproduce_promedio_de_la_sb(muestras):
    L = sb_simbad.leer(muestras / 'sb_simbad.json', CAPTURA)
    assert not [p for p in L.pendientes if p.regla == 'suma_no_cuadra']
    v = por_serie(L)
    tasas = {s[:-5]: x for (s, f), x in v.items() if f == D(2026, 10, 31) and s.startswith('sb.act.consumo.dop.') and s.endswith('.tasa')}
    montos = {s[:-6]: x for (s, f), x in v.items() if f == D(2026, 10, 31) and s.startswith('sb.act.consumo.dop.') and s.endswith('.monto')}
    prom = sum(tasas[k] * montos[k] for k in tasas) / sum(montos[k] for k in tasas)
    assert round(prom, 2) == Decimal('18.22')  # la portada de SIMBAD publica 18.22 % para octubre de 2026


def test_simbad_formato_cambiado(tmp_path):
    p = tmp_path / 's.json'
    p.write_text(json.dumps({'formato': 1, 'datos': {'cartera': []}}))
    with pytest.raises(ValueError, match='formato esperado'):
        sb_simbad.leer(p, CAPTURA)


# ---------- SIPEN ----------
def test_sipen(zip_sipen):
    v = por_serie(sipen.leer(zip_sipen, CAPTURA))
    assert round(v[('sipen.rentabilidad.sistema', D(2026, 10, 31))], 2) == Decimal('6.42')
    assert round(v[('sipen.rentabilidad.reservas', D(2026, 10, 31))], 2) == Decimal('7.10')
    assert round(v[('sipen.rentabilidad.popular', D(2026, 10, 31))], 2) == Decimal('5.49')


def test_sipen_archivo_ajeno(tmp_path, muestras):
    import zipfile
    z = tmp_path / 's.zip'
    with zipfile.ZipFile(z, 'w') as f:
        f.write(muestras / 'bcrd_tpm.xlsx', 'resumenes-estadisticos-2026_2026_11_1.xlsx')
    with pytest.raises(ValueError, match='No se leyó ningún dato'):
        sipen.leer(z, CAPTURA)


# ---------- ADOSAFI ----------
def test_adosafi(zip_adosafi):
    L = adosafi.leer(zip_adosafi, CAPTURA)
    v = por_serie(L)
    assert v[('adosafi.sivfia_061.r365', D(2026, 9, 30))] == Decimal('9.77')
    assert v[('adosafi.sivfia_003.r30', D(2026, 1, 31))] == Decimal('8.01')
    assert any(p.regla == 'boletin_sin_texto' for p in L.pendientes)  # agosto es una imagen escaneada
    assert not any(f == D(2026, 8, 31) for _, f in v)
    assert {f['moneda'] for f in L.extra['fondos']} == {'DOP', 'USD'}


# ---------- SIMV ----------
def test_simv(muestras):
    L = simv_fondos_cerrados.leer(muestras / 'simv_fondos_cerrados.xlsx', CAPTURA)
    assert L.obs and len({o.serie for o in L.obs}) == len(L.series)
    assert len({f['codigo'] for f in L.extra['fondos']}) == len(L.extra['fondos'])


def test_simv_pagina_web_en_vez_de_excel(tmp_path):
    p = tmp_path / 'x.xlsx'
    p.write_text('<!DOCTYPE html><title>Just a moment...</title>')
    with pytest.raises(Exception):
        simv_fondos_cerrados.leer(p, CAPTURA)
