"""Arma hojas de contactos con las capturas de los widgets (una por versión de Android y pantalla).
Uso: python3 tools/hoja_contactos.py <carpeta con capturas*/> <salida>"""
import sys, pathlib, re
from PIL import Image, ImageDraw, ImageFont

ORDEN = ['net_s', 'net_m', 'mkt_s', 'mkt_m', 'quick_s', 'quick_m', 'flow_m', 'flow_l', 'inv_m', 'inv_l', 'acc_m', 'acc_l']
NOMBRE = {'net': 'Patrimonio', 'flow': 'Ingresos y gastos', 'inv': 'Inversiones', 'mkt': 'Mercado', 'quick': 'Movimientos', 'acc': 'Cuentas'}
RX = re.compile(r'api(\d+)_(normal|pequena)_(claro|oscuro)_(100|130)_(normal|oculto|largo)_(\w+?)_([sml])\.png$')

def fuente(n):
    for f in ['/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf', '/usr/share/fonts/dejavu/DejaVuSans.ttf']:
        if pathlib.Path(f).exists(): return ImageFont.truetype(f, n)
    return ImageFont.load_default()

def main(src, out):
    src, out = pathlib.Path(src), pathlib.Path(out); out.mkdir(parents=True, exist_ok=True)
    caps = {}
    for f in src.rglob('*.png'):
        m = RX.search(f.name)
        if m: caps.setdefault((m[1], m[2]), {})[(m[3], m[4], m[5], m[6] + '_' + m[7])] = f
    F, Fs = fuente(26), fuente(18)
    CW, CH, PAD = 300, 330, 16
    filas = [(t, l, c) for t in ('claro', 'oscuro') for l in ('100', '130') for c in ('normal', 'oculto', 'largo')]
    for (api, pant), d in sorted(caps.items()):
        W, H = 260 + len(ORDEN) * (CW + PAD), 120 + len(filas) * (CH + PAD)
        im = Image.new('RGB', (W, H), '#E9EDF2'); dr = ImageDraw.Draw(im)
        dr.text((PAD, 20), f'Caoba · widgets · Android API {api} · pantalla {"pequeña (320 dp)" if pant == "pequena" else "normal"}', fill='#0B2545', font=F)
        for j, k in enumerate(ORDEN):
            kind, cls = k.split('_')
            dr.text((260 + j * (CW + PAD), 70), f'{NOMBRE[kind]} · {cls.upper()}', fill='#0B2545', font=Fs)
        for i, (t, l, c) in enumerate(filas):
            y = 110 + i * (CH + PAD)
            dr.text((PAD, y + 10), f'{t}\nletra {l} %\n{c}', fill='#334155', font=Fs)
            for j, k in enumerate(ORDEN):
                f = d.get((t, l, c, k))
                if not f: continue
                c_im = Image.open(f).convert('RGBA'); c_im.thumbnail((CW, CH))
                x = 260 + j * (CW + PAD)
                im.paste(c_im, (x, y), c_im)
        dst = out / f'hoja_api{api}_{pant}.png'
        im.save(dst, optimize=True); print('hoja', dst, len(d), 'capturas')

if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2])
