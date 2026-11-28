"""Conector: tasas por entidad de la Superintendencia de Bancos (SIMBAD).

SIMBAD (https://simbad.sb.gob.do) es el portal público de estadísticas de la SB. Sus tableros
se sirven con Apache Superset y su API de consultas responde sin usuario, igual que los tableros.
Se usan dos conjuntos de datos que la SB publica:

- TASA_ACTIVA_FLUJO (id 1194): préstamos nuevos desembolsados en el mes, por entidad, tipo de
  cartera, moneda y facilidad. Tasa = suma(tasa × capital) / suma(capital), la misma fórmula de
  los indicadores de SIMBAD (comprobado: consumo en pesos de octubre 2026 = 18.22 %, igual que
  la portada de SIMBAD).
- PUB_CAPTACIONES_PUBLICACION (id 1189): saldos de depósitos al cierre de mes, por entidad,
  instrumento y moneda. Tasa = suma(tasa × saldo) / suma(saldo), solo filas de detalle
  (IS_TOTAL = 0), como los tableros de la SB. Es la tasa promedio de los depósitos vigentes,
  no la tasa que una entidad ofrece hoy a un cliente nuevo.

La alternativa estable es el API v2 de la SB (apis.sb.gob.do/estadisticas/v2), que exige una
clave que debe solicitar Dylan. Si SIMBAD cambia, este conector falla con un mensaje claro.
"""
from __future__ import annotations

import datetime as dt
import json
import re
import urllib.request
from decimal import Decimal
from pathlib import Path

from ..nucleo import Documento, Lote, Obs, Pendiente, Serie, fin_de_mes, slug

FUENTE = 'sb_simbad'
URL = 'https://simbad.sb.gob.do/superset/dashboard/tasas/'
API = 'https://simbad.sb.gob.do/api/v1/chart/data'
UA = 'Mozilla/5.0 (compatible; CaobaMercado/1.0)'
MESES_HISTORIA = 24

CARTERA = {'Créditos de consumo': 'consumo', 'Créditos comerciales': 'comercial', 'Créditos hipotecarios': 'hipotecario'}
FACILIDAD = [('gastos', r'PERSONALES PARA GASTOS'), ('veh_nuevo', r'VEH[IÍ]CULOS NUEVOS'), ('veh_usado', r'VEH[IÍ]CULOS USADOS'),
             ('vivienda', r'ADQUISICI[OÓ]N DE LA VIVIENDA DEL DEUDOR')]
INSTRUMENTO = {'Depósitos a Plazo': 'plazo', 'Cuentas de Ahorro': 'ahorro'}
MONEDA = {'moneda nacional': 'DOP', 'moneda extranjera': 'USD'}
PRODUCTOS = {  # código: (lado, nombre)
    'consumo': ('activa', 'préstamos de consumo'), 'comercial': ('activa', 'préstamos comerciales'),
    'hipotecario': ('activa', 'préstamos hipotecarios'), 'gastos': ('activa', 'préstamos personales para gastos'),
    'veh_nuevo': ('activa', 'préstamos para vehículos nuevos'), 'veh_usado': ('activa', 'préstamos para vehículos usados'),
    'vivienda': ('activa', 'préstamos para la vivienda del deudor'),
    'plazo': ('pasiva', 'depósitos a plazo (saldo)'), 'ahorro': ('pasiva', 'cuentas de ahorro (saldo)'),
}
TIPO_INST = {'Bancos Múltiples': 'banco', 'Bancos de Ahorro y Crédito': 'banco', 'Asociaciones de Ahorros y Préstamos': 'asociacion',
             'Corporaciones de Crédito': 'otro', 'Entidades Públicas de Intermediación Financiera': 'banco'}
SIGLAS = {'BHD', 'BDI', 'BACC', 'BLH', 'APAP', 'ACAP', 'ALNAP', 'JMMB', 'LAFISE', 'QIK', 'CMS', 'GBC', 'ABONAP', 'AAPLM'}
# Nombres con su ortografía habitual (la SB los publica en mayúsculas y sin tildes)
NOMBRES = {'LA NACIONAL': 'La Nacional', 'ATLANTICO': 'Atlántico', 'UNION': 'Unión', 'MOTOR CREDITO': 'Motor Crédito', 'ADEMI': 'Ademi',
           'ADOPEM': 'Adopem', 'BANESCO': 'Banesco', 'FIHOGAR': 'Fihogar', 'BONAO': 'Bonao', 'ALAVER': 'Alaver', 'BANDEX': 'Bandex',
           'OPTIMA': 'Óptima', 'PROMERICA': 'Promerica', 'BANCOTUI': 'Bancotui', 'BANFONDESA': 'Banfondesa', 'MOCANA': 'Mocana',
           'BANCO BACC': 'Banco BACC', 'QIK BANCO DIGITAL': 'Qik Banco Digital', 'COFACI': 'Cofaci', 'GRUFICORP': 'Gruficorp'}


def _m(sql: str, label: str) -> dict:
    return {'expressionType': 'SQL', 'sqlExpression': sql, 'label': label}


def _consulta(ds: int, columnas: list[str], filtros: list[dict], metricas: list[dict]) -> list[dict]:
    cuerpo = {'datasource': {'id': ds, 'type': 'table'}, 'force': False,
              'queries': [{'columns': columnas, 'metrics': metricas, 'filters': filtros, 'row_limit': 50000, 'orderby': []}],
              'result_format': 'json', 'result_type': 'full'}
    req = urllib.request.Request(API, data=json.dumps(cuerpo).encode(), method='POST',
                                 headers={'Content-Type': 'application/json', 'User-Agent': UA, 'Accept': 'application/json'})
    with urllib.request.urlopen(req, timeout=120) as r:
        j = json.loads(r.read().decode('utf-8'))
    res = j.get('result', [{}])[0]
    if res.get('status') != 'success':
        raise RuntimeError(f'SIMBAD respondió {res.get("status")}: {res.get("error")}')
    if res.get('rowcount', 0) >= 50000:
        raise RuntimeError('SIMBAD devolvió el máximo de filas; la consulta quedó incompleta')
    return res['data']


def descargar(destino: Path, hoy: dt.date | None = None) -> None:
    """Hace las consultas y guarda las respuestas en un JSON (el «original» de esta fuente)."""
    hoy = hoy or dt.date.today()
    desde = dt.date(hoy.year - MESES_HISTORIA // 12, hoy.month, 1).isoformat()
    tasa_a, monto_a = _m('sum(TASAX_DEUDACAPITAL)/nullif(sum(DEUDACAPITAL),0)', 'tasa'), _m('sum(DEUDACAPITAL)', 'monto')
    tasa_p, monto_p = _m('sum(TASAPPXBALANCE)/nullif(sum(BALANCE),0)', 'tasa'), _m('sum(BALANCE)', 'monto')
    f = [{'col': 'FECHA', 'op': '>=', 'val': desde}]
    datos = {
        'cartera': _consulta(1194, ['FECHA', 'ENTIDAD', 'TIPOCARTERA', 'TIPOMONEDA'], f, [tasa_a, monto_a]),
        'facilidad': _consulta(1194, ['FECHA', 'ENTIDAD', 'FACILIDAD', 'TIPOMONEDA'], f, [tasa_a, monto_a]),
        'sistema': _consulta(1194, ['FECHA', 'TIPOCARTERA', 'TIPOMONEDA'], f, [tasa_a, monto_a]),
        'captaciones': _consulta(1189, ['FECHA', 'ENTIDAD', 'TIPOENTIDAD', 'INSTRUMENTO_MEDIO', 'MONEDA'],
                                 f + [{'col': 'IS_TOTAL', 'op': '==', 'val': '0'},
                                      {'col': 'INSTRUMENTO_MEDIO', 'op': 'IN', 'val': list(INSTRUMENTO)}], [tasa_p, monto_p]),
    }
    destino.write_text(json.dumps({'formato': 1, 'desde': desde, 'datos': datos}, ensure_ascii=False, sort_keys=True), encoding='utf-8')


def nombre_bonito(n: str) -> str:
    n = re.sub(r'\s+', ' ', n.strip())
    if n.upper() in NOMBRES:
        return NOMBRES[n.upper()]
    out = ' '.join(w if w.upper() in SIGLAS else w.capitalize() for w in n.split())
    return re.sub(r'(?<=\s)(De|Del|Y|La|Los|Las)\b', lambda m: m.group().lower(), out)


def _fecha(ms) -> dt.date:
    d = dt.datetime.fromtimestamp(ms / 1000, tz=dt.timezone.utc).date()
    return fin_de_mes(d.year, d.month)


def leer(ruta: Path, captura: str, url_archivo: str | None = None) -> Lote:
    j = json.loads(ruta.read_text(encoding='utf-8'))
    if j.get('formato') != 1 or not all(k in j.get('datos', {}) for k in ('cartera', 'facilidad', 'sistema', 'captaciones')):
        raise ValueError('El archivo de SIMBAD no tiene el formato esperado')
    D = j['datos']
    lote = Lote(FUENTE, Documento(FUENTE, 'tasas_por_entidad', ruta.name, ruta, url_archivo or URL, None, captura))
    tipos = {}
    for r in D['captaciones']:
        tipos.setdefault(r['ENTIDAD'], r['TIPOENTIDAD'])
    inst, series, obs = {}, {}, {}

    def agrega(prod: str, mon: str, ent: str, f: dt.date, tasa, monto):
        if tasa is None or monto in (None, 0):
            return
        e = 'sb_' + slug(ent, 50)
        inst.setdefault(e, {'codigo': e, 'nombre': nombre_bonito(ent), 'tipo': TIPO_INST.get(tipos.get(ent), 'otro'),
                            'regulador': 'sb', 'subtipo': tipos.get(ent), 'nombre_fuente': ent})
        lado, nom = PRODUCTOS[prod]
        base = f'sb.{lado[:3]}.{prod}.{mon.lower()}.{e[3:]}'
        for suf, val, uni in (('tasa', tasa, '% anual'), ('monto', monto, 'monto del período (unidad de la SB)')):
            cod = f'{base}.{suf}'
            if cod not in series:
                series[cod] = Serie(codigo=cod, nombre=f'{nombre_bonito(ent)}: {nom} en {mon} ({"tasa" if suf == "tasa" else "monto"})',
                                    categoria='tasa_mercado', variable=f'sb_{lado}_{prod}' + ('' if suf == 'tasa' else '_monto'), unidad=uni,
                                    frecuencia='mensual', agregacion='promedio' if suf == 'tasa' else 'dato', fuente=FUENTE, institucion=e,
                                    moneda=mon, tipo_tasa=lado, url=URL,
                                    notas=('Préstamos nuevos del mes, tasa ponderada por capital desembolsado.' if lado == 'activa'
                                           else 'Saldos de depósitos al cierre del mes, tasa ponderada por saldo; no es la tasa ofrecida hoy.'))
            v = Decimal(repr(float(val))).quantize(Decimal('0.0001') if suf == 'tasa' else Decimal('0.01'))
            k = (cod, f)
            if k in obs:
                raise ValueError(f'Dato repetido en SIMBAD: {k}')
            rev = 'fuera_de_rango' if suf == 'tasa' and not (0 <= v <= 80) else None
            obs[k] = Obs(cod, f, v, revisar=rev)

    for r in D['cartera']:
        p, m = CARTERA.get(r['TIPOCARTERA']), MONEDA.get(str(r['TIPOMONEDA']).lower())
        if p and m:
            agrega(p, m, r['ENTIDAD'], _fecha(r['FECHA']), r['tasa'], r['monto'])
    acum = {}
    for r in D['facilidad']:
        m = MONEDA.get(str(r['TIPOMONEDA']).lower())
        p = next((c for c, rx in FACILIDAD if re.search(rx, str(r['FACILIDAD']))), None)
        if p and m and r['tasa'] is not None and r['monto']:
            a = acum.setdefault((p, m, r['ENTIDAD'], _fecha(r['FECHA'])), [0.0, 0.0])
            a[0] += r['tasa'] * r['monto']; a[1] += r['monto']
    for (p, m, e, f), (tx, mo) in acum.items():
        agrega(p, m, e, f, tx / mo, mo)
    for r in D['captaciones']:
        p, m = INSTRUMENTO.get(r['INSTRUMENTO_MEDIO']), MONEDA.get(str(r['MONEDA']).lower())
        if p and m and r['ENTIDAD'] != 'TODOS':
            agrega(p, m, r['ENTIDAD'], _fecha(r['FECHA']), r['tasa'], r['monto'])
    # Comprobación: la suma por entidad debe reproducir el total del sistema que publica la SB
    sis = {(CARTERA.get(r['TIPOCARTERA']), MONEDA.get(str(r['TIPOMONEDA']).lower()), _fecha(r['FECHA'])): r for r in D['sistema']}
    for (p, m, f), r in sis.items():
        if not p or not m or not r['monto']:
            continue
        pref = f'sb.act.{p}.{m.lower()}.'
        tx = mo = 0.0
        for (cod, ff), o in obs.items():
            if ff == f and cod.startswith(pref) and cod.endswith('.tasa'):
                mo_o = obs[(cod[:-5] + '.monto', ff)].valor
                tx += float(o.valor) * float(mo_o); mo += float(mo_o)
        if mo and abs(tx / mo - r['tasa']) > 0.01:
            lote.pendientes.append(Pendiente(f'{p} {m} {f}', 'suma_no_cuadra',
                f'El promedio de las entidades ({tx / mo:.4f} %) no coincide con el total del sistema de la SB ({r["tasa"]:.4f} %).',
                'Revisar si la SB cambió la forma de publicar los datos.'))
    lote.series = list(series.values())
    lote.obs = list(obs.values())
    lote.extra['instituciones'] = list(inst.values())
    lote.documento.fecha_publicacion = max(o.fecha_ref for o in lote.obs) if lote.obs else None
    if not lote.obs:
        raise ValueError('SIMBAD no devolvió datos')
    lote.validar_basico()
    return lote
