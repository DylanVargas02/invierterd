"""Validaciones antes de publicar un lote.

Se aplican solo a lo que entraría como nuevo o cambiado (no a la historia ya cargada). Lo que no
pase no se publica: queda como pendiente para revisión, y como no entra en la instantánea, se
vuelve a evaluar en la próxima corrida (si la fuente lo corrige, entra solo).

Reglas:
- rango plausible por serie (dólar, tasas, inflación, índices, rendimientos);
- salto anormal respecto al dato anterior de la misma serie;
- fecha futura (para series mensuales vale hasta el último día del mes en curso, que es la
  convención de fechas de Caoba);
- duplicados (misma serie y fecha dos veces en el lote).
"""
from __future__ import annotations

import datetime as dt
import re
from decimal import Decimal

from .nucleo import Lote, Obs, Pendiente, fin_de_mes

# (expresión sobre el código de la serie, mínimo, máximo, salto máximo frente al dato anterior, tipo de salto)
# tipo de salto: 'rel' = proporción (0.05 = 5 %); 'pp' = puntos porcentuales
REGLAS = [
    (r'^bcrd\.usd_dop\.', Decimal('20'), Decimal('200'), Decimal('0.05'), 'rel'),
    (r'^bcrd\.tpm', Decimal('0'), Decimal('40'), Decimal('3'), 'pp'),
    (r'^bcrd\.tbm\.', Decimal('0'), Decimal('40'), Decimal('5'), 'pp'),
    (r'^bcrd\.ipc(_sub)?\.indice$', Decimal('1'), Decimal('1000'), Decimal('0.10'), 'rel'),
    (r'^bcrd\.ipc(_sub)?\.var_mensual$', Decimal('-10'), Decimal('15'), None, None),
    (r'^bcrd\.ipc(_sub)?\.var_(interanual|acumulada)$', Decimal('-15'), Decimal('60'), Decimal('5'), 'pp'),
    # Tasas por entidad de la SB: hay entidades de microcrédito que prestan por encima del 40 %; el tope es 80 %
    (r'^sb\.act\..*\.tasa$', Decimal('0'), Decimal('80'), Decimal('15'), 'pp'),
    (r'^sb\.pas\..*\.tasa$', Decimal('0'), Decimal('40'), Decimal('5'), 'pp'),
    (r'\.monto$', Decimal('0'), None, None, None),
    (r'^sipen\.rentabilidad\.', Decimal('-30'), Decimal('60'), Decimal('10'), 'pp'),
    (r'^sipen\.(patrimonio|afiliados|cotizantes)\.', Decimal('0'), None, Decimal('0.25'), 'rel'),
    (r'^adosafi\..*\.r(30|90|180|365|ini)$', Decimal('-50'), Decimal('60'), None, None),
    (r'^adosafi\..*\.aum$', Decimal('0'), None, None, None),
    (r'^simv\.', Decimal('0'), None, Decimal('0.25'), 'rel'),
]
DIARIAS = re.compile(r'(\.diaria$|\.dia$)')


def regla_de(serie: str):
    for rx, lo, hi, salto, tipo in REGLAS:
        if re.search(rx, serie):
            return lo, hi, salto, tipo
    return None


def validar(lote: Lote, anterior: dict[tuple[str, str], str], hoy: dt.date) -> list[Obs]:
    """Quita del lote las observaciones que no pasan y las convierte en pendientes. Devuelve las rechazadas."""
    previos: dict[str, list[tuple[dt.date, Decimal]]] = {}
    for (t, k), v in anterior.items():
        if t == 'obs' and v:
            s, f = k.rsplit('|', 1)
            try:
                previos.setdefault(s, []).append((dt.date.fromisoformat(f), Decimal(v)))
            except Exception:  # noqa: BLE001
                continue
    for v in previos.values():
        v.sort()
    tope_mes = fin_de_mes(hoy.year, hoy.month)
    vistos, buenos, malos = set(), [], []
    nuevos = [o for o in lote.obs if anterior.get(('obs', f'{o.serie}|{o.fecha_ref.isoformat()}')) != _txt(o.valor)]
    clave_nuevos = {id(o) for o in nuevos}
    for o in sorted(lote.obs, key=lambda x: (x.serie, x.fecha_ref)):
        if id(o) not in clave_nuevos:
            buenos.append(o)
            continue
        motivo = None
        k = (o.serie, o.fecha_ref)
        if k in vistos:
            motivo = ('duplicado', 'La misma serie y fecha aparece dos veces en el lote.')
        vistos.add(k)
        tope = hoy if DIARIAS.search(o.serie) else tope_mes
        if not motivo and o.fecha_ref > tope:
            motivo = ('fecha_futura', f'La fecha {o.fecha_ref} es posterior a {tope}.')
        r = regla_de(o.serie)
        if not motivo and r:
            lo, hi, salto, tipo = r
            if (lo is not None and o.valor < lo) or (hi is not None and o.valor > hi):
                motivo = ('fuera_de_rango', f'El valor {o.valor} está fuera del rango plausible ({lo} a {hi if hi is not None else "sin tope"}).')
            elif salto is not None:
                prev = [p for p in previos.get(o.serie, []) if p[0] < o.fecha_ref]
                if prev:
                    pv = prev[-1][1]
                    dif = abs(o.valor - pv) if tipo == 'pp' else (abs(o.valor - pv) / abs(pv) if pv else Decimal(0))
                    if dif > salto:
                        unidad = ' puntos' if tipo == 'pp' else ' (proporción)'
                        motivo = ('salto_anormal', f'Pasa de {pv} ({prev[-1][0]}) a {o.valor}: cambio de {dif:.4f}{unidad}, mayor que el máximo {salto}.')
        if motivo:
            malos.append(o)
            lote.pendientes.append(Pendiente(f'{o.serie} {o.fecha_ref}', motivo[0], motivo[1] + ' No se publicó.',
                                             'Confirmar con la fuente; si es correcto, aceptar el pendiente y cargarlo a mano.'))
        else:
            buenos.append(o)
            previos.setdefault(o.serie, []).append((o.fecha_ref, o.valor))
            previos[o.serie].sort()
    lote.obs = buenos
    return malos


def _txt(v) -> str:
    return format(v.normalize(), 'f') if isinstance(v, Decimal) else str(v)
