"""Genera los layouts y la información de los seis widgets de Android a partir de una sola especificación.
Tamaños según la guía de Android: ancho ≈ 73n − 16 dp, alto ≈ 118m − 16 dp (n, m = celdas).
Uso: python3 tools/widgets_gen.py   (escribe en android/app/src/main/res)
La lógica de qué layout se usa en cada tamaño está en WidgetSizes.java; aquí solo se dibujan."""
import pathlib
RES = pathlib.Path(__file__).resolve().parent.parent / 'android' / 'app' / 'src' / 'main' / 'res'
A = 'xmlns:android="http://schemas.android.com/apk/res/android"'
W = lambda n: 73 * n - 16
H = lambda m: 118 * m - 16

def tv(id_, sp, color='w_ink', bold=False, lines=1, num=False, extra='', w='match_parent', h='wrap_content', text=''):
    return (f'<TextView android:id="@+id/{id_}" android:layout_width="{w}" android:layout_height="{h}" android:textSize="{sp}sp" '
            f'android:textColor="@color/{color}"{" android:textStyle=\"bold\"" if bold else ""} android:maxLines="{lines}" android:ellipsize="end"'
            f'{" android:fontFeatureSettings=\"tnum\"" if num else ""}{" android:text=\"" + text + "\"" if text else ""} {extra}/>')

def row(i, top=4):
    return (f'<LinearLayout android:id="@+id/w_r{i}" android:layout_width="match_parent" android:layout_height="wrap_content" android:layout_marginTop="{top}dp" android:orientation="horizontal" android:gravity="center_vertical">'
            + tv(f'w_r{i}l', 13, 'w_mute', w='0dp', extra='android:layout_weight="1"')
            + tv(f'w_r{i}v', 13, 'w_ink', bold=True, num=True, w='wrap_content', extra='android:layout_marginStart="8dp"')
            + '</LinearLayout>')

SPACER = '<FrameLayout android:layout_width="match_parent" android:layout_height="0dp" android:layout_weight="1" />'
BAR = ('<ProgressBar android:id="@+id/w_bar" style="@android:style/Widget.ProgressBar.Horizontal" android:layout_width="match_parent" '
       'android:layout_height="8dp" android:layout_marginTop="8dp" android:max="100" android:progress="0" android:progressDrawable="@drawable/w_bar" />')
FOOT = tv('w_foot', 12, 'w_accent', extra='android:layout_marginTop="6dp"')

def root(body, orient='vertical', extra=''):
    return (f'<?xml version="1.0" encoding="utf-8"?>\n<!-- Generado por tools/widgets_gen.py: no editar a mano -->\n'
            f'<LinearLayout {A} android:id="@android:id/background" android:layout_width="match_parent" android:layout_height="match_parent" '
            f'android:orientation="{orient}" android:background="@drawable/w_card" android:padding="@dimen/w_pad" {extra}>\n  '
            + '\n  '.join(body) + '\n</LinearLayout>\n')

def btn(id_, text, desc, bg, ink, icon, w='0dp', weight=True, top=False, ms=0):
    pos = 'android:drawableTop' if top else 'android:drawableStart'
    return (f'<TextView android:id="@+id/{id_}" android:layout_width="{w}" android:layout_height="match_parent" android:minHeight="48dp" '
            f'{"android:layout_weight=\"1\" " if weight else ""}{f"android:layout_marginStart=\"{ms}dp\" " if ms else ""}android:background="@drawable/{bg}" android:gravity="center" '
            f'android:textColor="@color/{ink}" android:textSize="14sp" android:textStyle="bold" android:maxLines="1" android:ellipsize="end" '
            + (f'{pos}="@drawable/{icon}" android:drawableTint="@color/{ink}" android:drawablePadding="2dp" ' if icon else '')+f'android:paddingStart="6dp" android:paddingEnd="6dp" android:text="{text}" android:contentDescription="{desc}" />')

def acc_row(i, actions):
    body = ('<LinearLayout android:id="@+id/a_r%do" android:layout_width="0dp" android:layout_weight="1" android:layout_height="wrap_content" android:orientation="vertical" android:minHeight="48dp" android:gravity="center_vertical">' % i
            + tv(f'a_r{i}n', 12, 'w_mute') + tv(f'a_r{i}v', 16, 'w_ink', bold=True, num=True) + '</LinearLayout>')
    if actions:
        body += (f'<TextView android:id="@+id/a_r{i}p" android:layout_width="48dp" android:layout_height="48dp" android:layout_marginStart="6dp" android:background="@drawable/w_round" android:gravity="center" android:text="+" android:textColor="@color/w_accent" android:textSize="20sp" android:textStyle="bold" android:contentDescription="Agregar un ingreso a esta cuenta" />'
                 f'<TextView android:id="@+id/a_r{i}m" android:layout_width="48dp" android:layout_height="48dp" android:layout_marginStart="6dp" android:background="@drawable/w_round" android:gravity="center" android:text="−" android:textColor="@color/w_out_ink" android:textSize="20sp" android:textStyle="bold" android:contentDescription="Agregar un gasto de esta cuenta" />')
    return f'<LinearLayout android:id="@+id/a_r{i}" android:layout_width="match_parent" android:layout_height="wrap_content" android:orientation="horizontal" android:gravity="center_vertical" android:layout_marginTop="{6 if i > 1 else 8}dp">{body}</LinearLayout>'

HEAD_ACC = ('<LinearLayout android:layout_width="match_parent" android:layout_height="wrap_content" android:orientation="horizontal" android:gravity="center_vertical">'
            + tv('a_title', 14, 'w_ink', bold=True, w='0dp', extra='android:layout_weight="1"', text='Cuentas')
            + tv('a_upd', 12, 'w_mute', w='wrap_content', extra='android:layout_marginStart="8dp"') + '</LinearLayout>')
EMPTY_ACC = tv('a_empty', 13, 'w_mute', lines=3, extra='android:layout_marginTop="8dp" android:visibility="gone"')

LAYOUTS = {
    'net_s': root([tv('w_label', 12, 'w_mute'), tv('w_value', 20, bold=True, num=True), SPACER]),
    'net_m': root([tv('w_label', 13, 'w_mute'), tv('w_value', 26, bold=True, num=True), row(1, 8), row(2), SPACER, FOOT]),
    'flow_m': root([tv('w_label', 13, 'w_mute'), tv('w_value', 24, bold=True, num=True), BAR, row(1, 8), row(2), SPACER, FOOT]),
    'flow_l': root([tv('w_label', 13, 'w_mute'), tv('w_value', 26, bold=True, num=True), BAR, row(1, 10), row(2), row(3, 10), row(4), SPACER, FOOT]),
    'inv_m': root([tv('w_label', 13, 'w_mute'), tv('w_value', 24, bold=True, num=True), row(1, 8), row(2), SPACER, FOOT]),
    'inv_l': root([tv('w_label', 13, 'w_mute'), tv('w_value', 26, bold=True, num=True), row(1, 8), row(2), row(3, 12), row(4), row(5), SPACER, FOOT]),
    'mkt_s': root([tv('w_label', 12, 'w_mute'), tv('w_value', 20, bold=True, num=True), SPACER]),
    'mkt_m': root([tv('w_label', 13, 'w_mute'), tv('w_value', 24, bold=True, num=True), tv('w_sub', 13, 'w_ink'), row(1, 8), row(2), SPACER, FOOT]),
    'quick_s': root([btn('q_in', 'Ingreso', 'Agregar un ingreso', 'w_btn_in', 'w_in_ink', 'w_ic_plus', top=True),
                     btn('q_out', 'Gasto', 'Agregar un gasto', 'w_btn_out', 'w_out_ink', 'w_ic_minus', top=True, ms=8)], 'horizontal', 'android:gravity="center_vertical"'),
    'quick_m': root(['<LinearLayout android:id="@+id/q_head" android:layout_width="0dp" android:layout_weight="1" android:layout_height="match_parent" android:orientation="vertical" android:gravity="center_vertical" android:minHeight="48dp">'
                     + tv('q_label', 12, 'w_mute') + tv('q_value', 18, bold=True, num=True) + '</LinearLayout>',
                     btn('q_in', 'Ingreso', 'Agregar un ingreso', 'w_btn_in', 'w_in_ink', 'w_ic_plus', w='76dp', weight=False, top=True, ms=8),
                     btn('q_out', 'Gasto', 'Agregar un gasto', 'w_btn_out', 'w_out_ink', 'w_ic_minus', w='76dp', weight=False, top=True, ms=8)], 'horizontal', 'android:gravity="center_vertical"'),
    'acc_m': root([HEAD_ACC, EMPTY_ACC, acc_row(1, False), acc_row(2, False), SPACER,
                   '<LinearLayout android:id="@+id/a_act" android:layout_width="match_parent" android:layout_height="48dp" android:orientation="horizontal" android:layout_marginTop="8dp">'
                   + btn('q_in', '+ Ingreso', 'Agregar un ingreso', 'w_btn_in', 'w_in_ink', None) + btn('q_out', '− Gasto', 'Agregar un gasto', 'w_btn_out', 'w_out_ink', None, ms=8) + '</LinearLayout>']),
    'acc_l': root([HEAD_ACC, EMPTY_ACC, acc_row(1, True), acc_row(2, True), acc_row(3, True), acc_row(4, True), SPACER]),
}
# Tamaños: (clases de tamaño de menor a mayor, celdas por defecto, celdas máximas)
INFO = {
    'net': ('net_s', 'net_m', (3, 2), (2, 1), (4, 2), 'w_net_desc'),
    'flow': ('flow_m', 'flow_l', (4, 2), (3, 2), (4, 3), 'w_flow_desc'),
    'inv': ('inv_m', 'inv_l', (4, 2), (3, 2), (4, 3), 'w_inv_desc'),
    'mkt': ('mkt_s', 'mkt_m', (3, 2), (2, 1), (4, 2), 'w_mkt_desc'),
    'quick': ('quick_s', 'quick_m', (4, 1), (3, 1), (4, 1), 'w_quick_desc'),
    'acc': ('acc_m', 'acc_l', (4, 2), (3, 2), (4, 3), 'w_acc_desc'),
}
CONFIG = {'net', 'inv', 'mkt', 'acc', 'flow'}

def info(kind):
    small, big, (dw, dh), (mw, mh), (xw, xh), desc = INFO[kind]
    # El layout inicial es el del tamaño por defecto: el mayor cuyo mínimo cabe (misma regla que WidgetSizes.pick)
    big_min = {'net': (3, 2), 'mkt': (3, 2), 'quick': (4, 1)}.get(kind, (4, 3))
    lay = big if dw >= big_min[0] and dh >= big_min[1] else small
    resize = 'horizontal' if kind == 'quick' else 'horizontal|vertical'
    cfg = ('\n    android:configure="com.caobafinanzas.app.widgets.WidgetConfigActivity"\n    android:widgetFeatures="reconfigurable|configuration_optional"' if kind in CONFIG else '')
    png = RES / 'drawable-nodpi' / f'widget_preview_{kind}.png'
    img = f'@drawable/widget_preview_{kind}' if png.exists() else '@mipmap/ic_launcher'
    return f'''<?xml version="1.0" encoding="utf-8"?>
<!-- Generado por tools/widgets_gen.py. Por defecto {dw}×{dh} celdas; se puede llevar de {mw}×{mh} a {xw}×{xh}. -->
<appwidget-provider {A}
    android:minWidth="{W(dw)}dp" android:minHeight="{H(dh)}dp"
    android:minResizeWidth="{W(mw)}dp" android:minResizeHeight="{H(mh)}dp"
    android:maxResizeWidth="{W(xw)}dp" android:maxResizeHeight="{H(xh)}dp"
    android:targetCellWidth="{dw}" android:targetCellHeight="{dh}"
    android:resizeMode="{resize}"
    android:updatePeriodMillis="1800000"
    android:initialLayout="@layout/widget_{lay}"
    android:previewLayout="@layout/widget_{lay}_preview"
    android:previewImage="{img}"
    android:description="@string/{desc}"{cfg}
    android:widgetCategory="home_screen" />
'''

def preview(name):
    """El preview de Android 12+ es el mismo layout con cifras de ejemplo fijas (no hay datos reales en el selector)."""
    return LAYOUTS[name]

SAMPLE = {
    'net_m': {'w_label': 'Patrimonio neto · RD$', 'w_value': '1,284,560', 'w_r1l': 'Tienes', 'w_r1v': '1,902,300', 'w_r2l': 'Debes', 'w_r2v': '617,740', 'w_foot': 'Cifras de ejemplo'},
    'flow_m': {'w_label': 'Diciembre · RD$', 'w_value': '18,450', 'w_r1l': 'Ingresos', 'w_r1v': '95,000', 'w_r2l': 'Gastos', 'w_r2v': '76,550', 'w_foot': 'Cifras de ejemplo'},
    'inv_m': {'w_label': 'Tus inversiones · RD$', 'w_value': '642,180', 'w_r1l': 'Ganancia', 'w_r1v': '27,410', 'w_r2l': 'Al día', 'w_r2v': '+142', 'w_foot': 'Cifras de ejemplo'},
    'mkt_m': {'w_label': 'Mercado · datos reales', 'w_value': 'RD$61.10', 'w_sub': 'Banco Central · dólar, venta', 'w_r1l': 'Dólar, compra', 'w_r1v': 'RD$60.65', 'w_r2l': 'TPM', 'w_r2v': '5.50 %', 'w_foot': 'Cifras de ejemplo'},
    'quick_m': {'q_label': 'Balance del mes · RD$', 'q_value': '18,450'},
    'acc_m': {'a_upd': 'Ejemplo', 'a_r1n': 'Ahorro · Banco', 'a_r1v': 'RD$84,200', 'a_r2n': 'Efectivo', 'a_r2v': 'RD$3,500'},
}

def with_sample(xml, name):
    import re
    for k, v in SAMPLE.get(name, {}).items():
        xml = re.sub(r'(android:id="@\+id/%s"[^>]*?)(\s*android:text="[^"]*")?(\s*/>)' % k, lambda m: m.group(1) + f' android:text="{v}"' + m.group(3), xml, count=1)
    return xml

def main():
    lay = RES / 'layout'
    for old in ['widget_card.xml', 'widget_quick.xml', 'widget_accounts.xml']:
        (lay / old).unlink(missing_ok=True)
    for name, xml in LAYOUTS.items():
        (lay / f'widget_{name}.xml').write_text(xml, encoding='utf-8')
    for kind in INFO:
        (RES / 'xml' / f'widget_{kind}_info.xml').write_text(info(kind), encoding='utf-8')
        x = info(kind)
        name = x.split('android:initialLayout="@layout/widget_')[1].split('"')[0]
        (lay / f'widget_{name}_preview.xml').write_text(with_sample(LAYOUTS[name], name), encoding='utf-8')
    (RES / 'values' / 'dimens_widget.xml').write_text('''<?xml version="1.0" encoding="utf-8"?>
<resources>
    <dimen name="w_pad">16dp</dimen>
    <dimen name="w_radius">16dp</dimen>
</resources>
''', encoding='utf-8')
    v31 = RES / 'values-v31'; v31.mkdir(exist_ok=True)
    (v31 / 'dimens_widget.xml').write_text('''<?xml version="1.0" encoding="utf-8"?>
<!-- Android 12+: el radio de las esquinas lo define el sistema -->
<resources>
    <dimen name="w_radius">@android:dimen/system_app_widget_background_radius</dimen>
</resources>
''', encoding='utf-8')
    for name, d in [('w_ic_plus', 'M12,5v14M5,12h14'), ('w_ic_minus', 'M5,12h14')]:
        (RES / 'drawable' / f'{name}.xml').write_text(f'''<?xml version="1.0" encoding="utf-8"?>
<vector {A} android:width="20dp" android:height="20dp" android:viewportWidth="24" android:viewportHeight="24">
    <path android:pathData="{d}" android:strokeColor="#FF000000" android:strokeWidth="2.4" android:strokeLineCap="round" />
</vector>
''', encoding='utf-8')
    print('layouts:', len(LAYOUTS), '· info:', len(INFO))

if __name__ == '__main__':
    main()
