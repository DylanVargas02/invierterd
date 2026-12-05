"""Convocatoria de subasta de Notas del BCRD: lectura del PDF real y validaciones."""
from pathlib import Path

import pytest

from caoba_mercado.conectores.bcrd_notas_convocatoria import leer_pdf, leer_texto

PDF = Path(__file__).resolve().parent.parent / 'muestras' / 'bcrd_notas_convocatoria.pdf'


def texto():
    import pdfplumber
    with pdfplumber.open(PDF) as pdf:
        return pdf.pages[0].extract_text()


def test_lee_la_convocatoria_del_9_dic_2026():
    c = leer_pdf(PDF)
    assert c['fecha_subasta'] == '2026-12-09' and c['fecha_valor'] == '2026-12-11'
    assert c['monto_total_millones'] == 10000.0 and c['monto_minimo'] == 1000000.0 and c['metodologia'] == 'Precios múltiples'
    assert [e['isin'] for e in c['emisiones']] == ['DO1002230824', 'DO1002261324', 'DO1002261621', 'DO1002262520']
    assert [e['cupon'] for e in c['emisiones']] == [10.0, 9.25, 9.5, 10.5]
    assert [e['vencimiento'] for e in c['emisiones']] == ['2028-03-31', '2028-11-24', '2030-02-01', '2031-12-05']
    assert [e['saldo_disponible_millones'] for e in c['emisiones']] == [34957.5, 29281.1, 26810.3, 60000.0]
    assert all(e['monto_subastar_millones'] == 2500.0 for e in c['emisiones'])


def test_falla_si_cambia_el_formato():
    with pytest.raises(ValueError, match='Tasa de interés cupón'):
        leer_texto(texto().replace('Tasa de interés cupón', 'Tasa cupón'))


def test_falla_si_los_montos_no_cuadran():
    with pytest.raises(ValueError, match='no cuadra'):
        leer_texto(texto().replace('RD$10,000.0 millones', 'RD$12,000.0 millones'))


def test_falla_si_un_cupon_sale_de_rango():
    with pytest.raises(ValueError, match='cupón fuera de rango'):
        leer_texto(texto().replace('10.50% anual', '105.0% anual'))


def test_no_acepta_otro_documento():
    with pytest.raises(ValueError, match='No es una convocatoria'):
        leer_texto('Resultados de la subasta de Letras')
