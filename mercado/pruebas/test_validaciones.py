"""Lo que no pasa las validaciones no se publica: va a pendientes."""
import datetime as dt
from decimal import Decimal
from pathlib import Path

from caoba_mercado import validaciones
from caoba_mercado.nucleo import Documento, Lote, Obs, Serie

HOY = dt.date(2026, 12, 4)


def lote(obs, tmp_path):
    p = tmp_path / 'x.bin'
    p.write_bytes(b'x')
    L = Lote('prueba', Documento('prueba', 'x', 'x', p, None, None, '2026-12-04T10:00:00-04:00'))
    L.series = [Serie(codigo=s, nombre=s, categoria='otra', variable='x', unidad='%', frecuencia='diaria', agregacion='dato', fuente='prueba')
                for s in {o.serie for o in obs}]
    L.obs = obs
    return L


def O(s, f, v):
    return Obs(s, f, Decimal(v))


def test_dato_normal_pasa(tmp_path):
    L = lote([O('bcrd.usd_dop.venta.diaria', dt.date(2026, 12, 3), '61.20')], tmp_path)
    ant = {('obs', 'bcrd.usd_dop.venta.diaria|2026-12-02'): '61.10'}
    assert validaciones.validar(L, ant, HOY) == [] and len(L.obs) == 1 and not L.pendientes


def test_fuera_de_rango(tmp_path):
    L = lote([O('bcrd.tbm.pasiva_dop.ponderado.men', dt.date(2026, 11, 30), '71.2')], tmp_path)
    malos = validaciones.validar(L, {}, HOY)
    assert len(malos) == 1 and not L.obs and L.pendientes[0].regla == 'fuera_de_rango'


def test_salto_anormal_del_dolar(tmp_path):
    L = lote([O('bcrd.usd_dop.venta.diaria', dt.date(2026, 12, 3), '67.50')], tmp_path)  # +10 % en un día
    ant = {('obs', 'bcrd.usd_dop.venta.diaria|2026-12-02'): '61.10'}
    validaciones.validar(L, ant, HOY)
    assert not L.obs and L.pendientes[0].regla == 'salto_anormal'


def test_salto_de_tasa_en_puntos(tmp_path):
    L = lote([O('bcrd.tpm', dt.date(2026, 12, 31), '9.50')], tmp_path)  # +4 puntos en un mes
    validaciones.validar(L, {('obs', 'bcrd.tpm|2026-11-30'): '5.5'}, HOY)
    assert L.pendientes[0].regla == 'salto_anormal'


def test_fecha_futura(tmp_path):
    L = lote([O('bcrd.usd_dop.venta.diaria', dt.date(2026, 12, 5), '61.2'),  # diaria: mañana no vale
              O('bcrd.tpm', dt.date(2026, 12, 31), '5.5'),                    # mensual: fin del mes en curso sí vale
              O('bcrd.tpm', dt.date(2027, 1, 31), '5.5')], tmp_path)          # mes siguiente no vale
    validaciones.validar(L, {('obs', 'bcrd.tpm|2026-11-30'): '5.5'}, HOY)
    assert [(o.serie, o.fecha_ref) for o in L.obs] == [('bcrd.tpm', dt.date(2026, 12, 31))]
    assert sorted(p.regla for p in L.pendientes) == ['fecha_futura', 'fecha_futura']


def test_duplicado(tmp_path):
    L = lote([O('bcrd.tpm', dt.date(2026, 11, 30), '5.5'), O('bcrd.tpm', dt.date(2026, 11, 30), '5.75')], tmp_path)
    validaciones.validar(L, {}, HOY)
    assert len(L.obs) == 1 and L.pendientes[0].regla == 'duplicado'


def test_historia_ya_cargada_no_se_revalida(tmp_path):
    # La TPM de 2004 (45 %) está fuera del rango actual, pero ya estaba en la instantánea: no se toca
    L = lote([O('bcrd.tpm', dt.date(2004, 1, 31), '45')], tmp_path)
    validaciones.validar(L, {('obs', 'bcrd.tpm|2004-01-31'): '45'}, HOY)
    assert len(L.obs) == 1 and not L.pendientes


def test_entidades_de_microcredito_por_encima_de_40(tmp_path):
    L = lote([O('sb.act.consumo.dop.adopem.tasa', dt.date(2026, 10, 31), '52.3')], tmp_path)
    validaciones.validar(L, {}, HOY)
    assert len(L.obs) == 1
