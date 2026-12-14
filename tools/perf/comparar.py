"""Etapa 4 · Tabla de comparación (mediana) entre dos conjuntos de corridas de medir.js.
Uso: python3 tools/perf/comparar.py 'dirA/*/medicion-web-cpu4.json' 'dirB/*/medicion-web-cpu4.json' [nombreA] [nombreB]"""
import json,glob,statistics as st,sys
def carga(p):
    R=[]
    for f in glob.glob(p):R+=json.load(open(f))['res']
    return R
A,B=carga(sys.argv[1]),carga(sys.argv[2]);na=sys.argv[3] if len(sys.argv)>3 else 'A';nb=sys.argv[4] if len(sys.argv)>4 else 'B'
md=lambda a:round(st.median(a),1) if a else None
s=lambda x:x['s'] if isinstance(x,dict) else x
M=[('App usable (bienvenida apartada), ms',lambda r:r['ini'].get('splashOut') or r['ini']['splash']),('Primer pintado (FCP), ms',lambda r:r['ini']['fcp']),('TBT 5 s, ms',lambda r:r['ini']['tbt']),
('Gastos «Año», ms',lambda r:s(r['acc']['gAno'])),('Reposo Resumen, ms/s',lambda r:r['idle']['scriptMsPorSeg']),('Pestaña Resumen, ms',lambda r:md([s(x) for x in r['tabs']['resumen']])),
('Pestaña Movimientos, ms',lambda r:md([s(x) for x in r['tabs']['movimientos']])),('Pestaña Cuentas, ms',lambda r:md([s(x) for x in r['tabs']['cuentas']])),('Pestaña Inversión, ms',lambda r:md([s(x) for x in r['tabs']['inversion']])),
('Resumen «Ver más», ms',lambda r:md([s(x) for x in r['mas']]) if r['mas'] else None),('Resumen «1 año», ms',lambda r:s(r['anio'])),('Gráfico «Anual», ms',lambda r:s(r['acc']['chAnual'])),('Gastos → Ingresos, ms',lambda r:s(r['acc']['ingresos'])),
('Memoria JS, MB',lambda r:r['heapFinal']/1048576)]
ns=sorted({r['n'] for r in A})
print(f'| Métrica | '+' | '.join(f'{n or "ejemplo"}: {na} → {nb}' for n in ns)+' |');print('|---'*(len(ns)+1)+'|')
for nom,f in M:
    fila=[]
    for n in ns:
        a=md([v for v in (f(r) for r in A if r['n']==n) if v is not None]);b=md([v for v in (f(r) for r in B if r['n']==n) if v is not None]);fila.append(f'{a} → {b}')
    print(f'| {nom} | '+' | '.join(fila)+' |')
print(f'\nCorridas: {na} {len(A)}, {nb} {len(B)} (CPU ×{json.load(open(glob.glob(sys.argv[1])[0]))["cpu"]})')
