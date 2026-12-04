"""Genera los layouts y la información de los seis widgets de Android a partir de una sola especificación.
Formatos basados en los «canonical widget layouts» de Android (texto, lista y barra de herramientas):
barra de título con la marca, una cifra principal, tarjetas internas y listas con acciones de 48 dp.
Tamaños según la guía de Android: ancho ≈ 73n − 16 dp, alto ≈ 118m − 16 dp (n, m = celdas).
La regla de qué layout se usa en cada tamaño está en WidgetSizes.java. Los formatos están en claude/widgets-formatos.md.
Uso: python3 tools/widgets_gen.py   (escribe en android/app/src/main/res)"""
import pathlib, re
RES = pathlib.Path(__file__).resolve().parent.parent / 'android' / 'app' / 'src' / 'main' / 'res'
A = 'xmlns:android="http://schemas.android.com/apk/res/android"'
W = lambda n: 73 * n - 16
H = lambda m: 118 * m - 16

def tv(id_, sp, color='w_ink', bold=False, lines=1, num=False, extra='', w='match_parent', h='wrap_content', text=''):
    fam = 'sans-serif-medium' if bold else 'sans-serif'
    return (f'<TextView android:id="@+id/{id_}" android:layout_width="{w}" android:layout_height="{h}" android:textSize="{sp}sp" '
            f'android:textColor="@color/{color}" android:fontFamily="{fam}"{" android:textStyle=\"bold\"" if bold else ""} android:maxLines="{lines}" android:ellipsize="end" '
            f'android:includeFontPadding="false"{" android:fontFeatureSettings=\"tnum\"" if num else ""}{" android:text=\"" + text + "\"" if text else ""} {extra}/>')

def lin(body, orient='horizontal', extra='', w='match_parent', h='wrap_content', id_=None):
    return (f'<LinearLayout{f" android:id=\"@+id/{id_}\"" if id_ else ""} android:layout_width="{w}" android:layout_height="{h}" android:orientation="{orient}" {extra}>'
            + ''.join(body) + '</LinearLayout>')

SPACER = '<FrameLayout android:layout_width="match_parent" android:layout_height="0dp" android:layout_weight="1" />'

def header(hero=False, meta=True):
    ink, mute, logo = ('w_hero_ink', 'w_hero_mute', 'w_logo_w') if hero else ('w_ink', 'w_mute', 'w_logo')
    return lin([f'<ImageView android:layout_width="20dp" android:layout_height="20dp" android:src="@drawable/{logo}" android:importantForAccessibility="no" />',
                tv('w_title', 13, ink, bold=True, w='wrap_content', extra='android:layout_marginStart="8dp"'),
                tv('w_meta', 12, mute, num=True, w='0dp', extra='android:layout_weight="1" android:gravity="end" android:layout_marginStart="8dp"') if meta else ''],
               extra='android:gravity="center_vertical" android:minHeight="20dp"')

def hero(sp, hero=False, top=10, cur=True):
    """Cifra principal: moneda pequeña + monto. El monto se achica solo (autoSize, Android 8+) si no cabe:
    nunca se corta, ni con letra grande. Alto fijo porque autoSize no funciona con wrap_content."""
    ink, mute = ('w_hero_ink', 'w_hero_mute') if hero else ('w_ink', 'w_mute')
    fit = (f'android:autoSizeTextType="uniform" android:autoSizeMinTextSize="14sp" android:autoSizeMaxTextSize="{sp}sp" '
           'android:autoSizeStepGranularity="1sp" android:gravity="bottom" android:letterSpacing="-0.01"')
    return lin([tv('w_cur', 14, mute, bold=True, w='wrap_content', extra='android:layout_marginEnd="4dp"') if cur else '',
                tv('w_value', sp, ink, bold=True, num=True, w='0dp', h=f'{round(sp * 1.25)}dp', extra='android:layout_weight="1" ' + fit)],
               extra=f'android:baselineAligned="true" android:gravity="bottom" android:layout_marginTop="{top}dp"')

def tile(i, hero=False, ms=0):
    bg, ink, mute = ('w_tile_hero', 'w_hero_ink', 'w_hero_mute') if hero else ('w_tile', 'w_ink', 'w_mute')
    fit = 'android:autoSizeTextType="uniform" android:autoSizeMinTextSize="10sp" android:autoSizeMaxTextSize="16sp" android:autoSizeStepGranularity="1sp" android:gravity="center_vertical"'
    return lin([tv(f'w_t{i}l', 12, mute), tv(f'w_t{i}v', 16, ink, bold=True, num=True, h='20dp', extra='android:layout_marginTop="2dp" ' + fit)], 'vertical',
               f'android:layout_weight="1" android:background="@drawable/{bg}" android:paddingStart="10dp" android:paddingEnd="10dp" android:paddingTop="8dp" android:paddingBottom="8dp"'
               + (f' android:layout_marginStart="{ms}dp"' if ms else ''), w='0dp')

def tiles(hero=False, top=10):
    return lin([tile(1, hero), tile(2, hero, 8)], extra=f'android:layout_marginTop="{top}dp"', id_='w_tiles')

def row(i, top=6, lead=False):
    """Fila de lista: [inicial] nombre · valor a la derecha"""
    body = [tv(f'w_r{i}i', 11, 'w_accent', bold=True, w='24dp', h='24dp', extra='android:background="@drawable/w_dot" android:gravity="center" android:layout_marginEnd="8dp"')] if lead else []
    body.append(tv(f'w_r{i}l', 13, 'w_ink', w='0dp', extra='android:layout_weight="1"'))
    body.append(tv(f'w_r{i}v', 13, 'w_ink', bold=True, num=True, w='wrap_content', extra='android:layout_marginStart="8dp"'))
    return lin(body, extra=f'android:gravity="center_vertical" android:layout_marginTop="{top}dp"', id_=f'w_r{i}')

BAR = lin(['<ProgressBar android:id="@+id/w_bar" style="@android:style/Widget.ProgressBar.Horizontal" android:layout_width="0dp" android:layout_weight="1" '
           'android:layout_height="8dp" android:max="100" android:progress="0" android:progressDrawable="@drawable/w_bar" />',
           tv('w_bar_t', 12, 'w_mute', bold=True, num=True, w='wrap_content', extra='android:layout_marginStart="8dp"')],
          extra='android:gravity="center_vertical" android:layout_marginTop="10dp"', id_='w_bar_row')
FOOT = tv('w_foot', 12, 'w_accent', bold=True, extra='android:layout_marginTop="8dp"')

def pill(id_, text, desc, bg, ink, icon=None, w='0dp', weight=True, ms=0, sp=14, pad=12):
    """Botón de 48 dp. Con texto vacío queda solo el ícono (barra de herramientas)."""
    ic = (f'android:drawableLeft="@drawable/{icon}" android:drawableTint="@color/{ink}" {"android:drawablePadding=\"6dp\" " if text else ""}' if icon else '')
    return (f'<TextView android:id="@+id/{id_}" android:layout_width="{w}" android:layout_height="48dp" '
            f'{"android:layout_weight=\"1\" " if weight else ""}{f"android:layout_marginStart=\"{ms}dp\" " if ms else ""}android:background="@drawable/{bg}" android:gravity="center" '
            f'android:textColor="@color/{ink}" android:textSize="{sp}sp" android:fontFamily="sans-serif-medium" android:textStyle="bold" android:maxLines="1" android:ellipsize="end" '
            f'{ic}android:paddingStart="{pad}dp" android:paddingEnd="{pad}dp"{f" android:text=\"{text}\"" if text else ""} android:contentDescription="{desc}" />')

def actions(top=10, icons=True):
    """Ingreso y Gasto. En 3 celdas de ancho van sin ícono para que el texto quepa con letra grande."""
    sp, pad = (14, 12) if icons else (13, 6)
    return lin([pill('q_in', 'Ingreso', 'Agregar un ingreso', 'w_btn_in', 'w_in_ink', 'w_ic_plus' if icons else None, sp=sp, pad=pad),
                pill('q_out', 'Gasto', 'Agregar un gasto', 'w_btn_out', 'w_out_ink', 'w_ic_minus' if icons else None, ms=8, sp=sp, pad=pad)],
               extra=f'android:layout_marginTop="{top}dp"', id_='a_act')

def root(body, orient='vertical', extra='', bg='w_card', pad='@dimen/w_pad'):
    return (f'<?xml version="1.0" encoding="utf-8"?>\n<!-- Generado por tools/widgets_gen.py: no editar a mano -->\n'
            f'<LinearLayout {A} android:id="@android:id/background" android:layout_width="match_parent" android:layout_height="match_parent" '
            f'android:orientation="{orient}" android:background="@drawable/{bg}" android:padding="{pad}" {extra}>\n  '
            + '\n  '.join(b for b in body if b) + '\n</LinearLayout>\n')

def acc_row(i, sub, stacked=False):
    dot = tv(f'a_r{i}i', 12, 'w_accent', bold=True, w='32dp', h='32dp', extra='android:background="@drawable/w_dot" android:gravity="center" android:layout_marginEnd="10dp"')
    if stacked:  # 3 celdas: no cabe nombre y saldo en una línea
        return lin([dot, lin([tv(f'a_r{i}n', 12, 'w_mute'), tv(f'a_r{i}v', 14, 'w_ink', bold=True, num=True, extra='android:layout_marginTop="1dp"')], 'vertical', 'android:layout_weight="1"', w='0dp')],
                   extra=f'android:gravity="center_vertical" android:minHeight="44dp" android:layout_marginTop="{2 if i > 1 else 6}dp"', id_=f'a_r{i}')
    return lin([dot,
                lin([tv(f'a_r{i}n', 13, 'w_ink', bold=True), tv(f'a_r{i}s', 12, 'w_mute', extra='android:layout_marginTop="2dp"') if sub else ''], 'vertical', 'android:layout_weight="1"', w='0dp'),
                tv(f'a_r{i}v', 15, 'w_ink', bold=True, num=True, w='wrap_content', extra='android:layout_marginStart="8dp"')],
               extra=f'android:gravity="center_vertical" android:minHeight="48dp" android:layout_marginTop="{2 if i > 1 else 8}dp"', id_=f'a_r{i}')

def icon_btn(id_, desc, bg, icon, ms=8):
    """Botón de solo ícono, 48 × 48 dp (barra de herramientas). El ícono ya trae su color: los widgets no admiten app:tint."""
    return (f'<ImageView android:id="@+id/{id_}" android:layout_width="48dp" android:layout_height="48dp" android:layout_marginStart="{ms}dp" '
            f'android:background="@drawable/{bg}" android:src="@drawable/{icon}" android:scaleType="center" android:contentDescription="{desc}" />')

EMPTY = tv('a_empty', 13, 'w_mute', lines=3, extra='android:layout_marginTop="10dp" android:visibility="gone"')

LAYOUTS = {
    # Patrimonio: tarjeta de marca (azul profundo), como la tarjeta principal de la app
    'net_s': root([tv('w_title', 12, 'w_hero_mute', bold=True), hero(24, True, 6, cur=False)], extra='android:gravity="center_vertical"', bg='w_card_hero'),
    'net_m': root([header(True), hero(30, True, 14), SPACER, tiles(True)], bg='w_card_hero'),
    # Ingresos y gastos: lo que te queda, barra de uso y dos tarjetas; en grande, la comparación con el mes anterior
    'flow_m': root([header(), hero(28), BAR, SPACER, tiles()]),
    'flow_l': root([header(), hero(30), BAR, tiles(), row(1, 12), row(2), SPACER, FOOT]),
    # Inversiones: valor de la cartera, ganancia y próximo vencimiento; en grande, las tres principales
    'inv_m': root([header(), hero(28), SPACER, tiles(), FOOT]),
    'inv_l': root([header(), hero(30), tv('w_sub', 13, 'w_accent', bold=True, num=True, extra='android:layout_marginTop="6dp"'),
                   row(1, 12, True), row(2, 6, True), row(3, 6, True), SPACER, FOOT]),
    # Mercado: dólar de referencia con su variación; en mediano, TPM e inflación
    'mkt_s': root([tv('w_title', 12, 'w_mute', bold=True), hero(24, False, 6, cur=False)], extra='android:gravity="center_vertical"'),
    'mkt_m': root([header(), hero(28, False, 12), tv('w_sub', 12, 'w_mute', num=True, extra='android:layout_marginTop="4dp"'), SPACER, row(1, 8), row(2)]),
    # Movimientos rápidos: barra de herramientas
    'quick_s': root([pill('q_in', 'Ingreso', 'Agregar un ingreso', 'w_btn_in', 'w_in_ink', sp=13, pad=6),
                     pill('q_out', 'Gasto', 'Agregar un gasto', 'w_btn_out', 'w_out_ink', ms=8, sp=13, pad=6)], 'horizontal', 'android:gravity="center_vertical"', pad='8dp'),
    'quick_m': root(['<ImageView android:layout_width="28dp" android:layout_height="28dp" android:src="@drawable/w_logo" android:importantForAccessibility="no" android:layout_marginEnd="10dp" />',
                     lin([tv('q_label', 12, 'w_mute'), tv('q_value', 17, 'w_ink', bold=True, num=True, extra='android:layout_marginTop="2dp"')], 'vertical',
                         'android:layout_weight="1" android:gravity="center_vertical" android:minHeight="48dp"', w='0dp', id_='q_head'),
                     icon_btn('q_in', 'Agregar un ingreso', 'w_btn_in', 'w_ic_plus_in'),
                     icon_btn('q_out', 'Agregar un gasto', 'w_btn_out', 'w_ic_minus_out')], 'horizontal', 'android:gravity="center_vertical"', pad='12dp'),
    # Cuentas: lista con acciones
    'acc_m': root([header(), EMPTY, acc_row(1, False, True), acc_row(2, False, True), SPACER, actions(6, icons=False)]),
    'acc_l': root([header(), EMPTY, acc_row(1, True), acc_row(2, True), acc_row(3, True), acc_row(4, True), SPACER, actions(8)]),
}
# (layout chico, layout grande, celdas por defecto, mínimas, máximas, descripción)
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

SAMPLE = {
    'net_m': {'w_title': 'Patrimonio neto', 'w_meta': 'Ejemplo', 'w_cur': 'RD$', 'w_value': '1,284,560', 'w_t1l': 'Tienes', 'w_t1v': '1,902,300', 'w_t2l': 'Debes', 'w_t2v': '617,740'},
    'flow_m': {'w_title': 'Te queda este mes', 'w_meta': 'Ejemplo', 'w_cur': 'RD$', 'w_value': '18,450', 'w_t1l': 'Ingresos', 'w_t1v': '95,000', 'w_t2l': 'Gastos', 'w_t2v': '76,550', 'w_bar_t': '81 %'},
    'inv_m': {'w_title': 'Inversiones', 'w_meta': 'Ejemplo', 'w_cur': 'RD$', 'w_value': '642,180', 'w_t1l': 'Ganancia', 'w_t1v': '+27,410', 'w_t2l': 'Al día', 'w_t2v': '+138', 'w_foot': 'Vence el 13 ene · Certificado'},
    'mkt_m': {'w_title': 'Dólar · venta', 'w_meta': 'Ejemplo', 'w_cur': 'RD$', 'w_value': '61.73', 'w_sub': 'Compra 61.29', 'w_r1l': 'TPM del BCRD', 'w_r1v': '5.50 %', 'w_r2l': 'Inflación interanual', 'w_r2v': '5.14 %'},
    'quick_m': {'q_label': 'Diciembre · RD$', 'q_value': '18,450'},
    'acc_m': {'w_title': 'Cuentas', 'w_meta': 'Ejemplo', 'a_r1i': 'BP', 'a_r1n': 'Ahorro · Popular', 'a_r1v': 'RD$84,200', 'a_r2i': 'EF', 'a_r2n': 'Efectivo', 'a_r2v': 'RD$3,500'},
}

def with_sample(xml, name):
    for k, v in SAMPLE.get(name, {}).items():
        xml = re.sub(r'(android:id="@\+id/%s"[^>]*?)(\s*android:text="[^"]*")?(\s*/>)' % k, lambda m: m.group(1) + f' android:text="{v}"' + m.group(3), xml, count=1)
    return xml

SHAPE = '<?xml version="1.0" encoding="utf-8"?>\n<shape {A} android:shape="{s}">{body}</shape>\n'
DRAWABLES = {
    'w_card': SHAPE.format(A=A, s='rectangle', body='<solid android:color="@color/w_bg" /><corners android:radius="@dimen/w_radius" />'),
    'w_card_hero': SHAPE.format(A=A, s='rectangle', body='<gradient android:startColor="@color/w_hero" android:endColor="@color/w_hero2" android:angle="315" /><corners android:radius="@dimen/w_radius" />'),
    'w_tile': SHAPE.format(A=A, s='rectangle', body='<solid android:color="@color/w_tile" /><corners android:radius="12dp" />'),
    'w_tile_hero': SHAPE.format(A=A, s='rectangle', body='<solid android:color="@color/w_tile_hero" /><corners android:radius="12dp" />'),
    'w_btn_in': SHAPE.format(A=A, s='rectangle', body='<solid android:color="@color/w_in" /><corners android:radius="24dp" />'),
    'w_btn_out': SHAPE.format(A=A, s='rectangle', body='<solid android:color="@color/w_out" /><corners android:radius="24dp" />'),
    'w_dot': SHAPE.format(A=A, s='oval', body='<solid android:color="@color/w_dot" />'),
}
# Símbolo de Caoba (los mismos trazos que el logo de la app: dos anillos y un billete)
LOGO = '''<?xml version="1.0" encoding="utf-8"?>
<vector {A} android:width="20dp" android:height="20dp" android:viewportWidth="100" android:viewportHeight="100">
    <path android:pathData="M72.34,19.26 A38,38 0 1,0 86.87,59.19" android:strokeColor="{c}" android:strokeWidth="13" android:strokeLineCap="round" android:fillColor="#00000000" />
    <path android:pathData="M61.17,34.63 A19,19 0 1,0 68.44,54.6" android:strokeColor="{c}" android:strokeWidth="13" android:strokeLineCap="round" android:fillColor="#00000000" />
    <group android:rotation="-20" android:pivotX="75" android:pivotY="42">
        <path android:pathData="M58.5,30 h33 a3.5,3.5 0 0 1 3.5,3.5 v17 a3.5,3.5 0 0 1 -3.5,3.5 h-33 a3.5,3.5 0 0 1 -3.5,-3.5 v-17 a3.5,3.5 0 0 1 3.5,-3.5 z" android:fillColor="#3DBE74" />
        <path android:pathData="M75,37 a5,5 0 1,0 0.01,0" android:strokeColor="#E3F7EA" android:strokeWidth="1.8" android:fillColor="#00000000" />
    </group>
</vector>
'''

def main():
    lay = RES / 'layout'
    for old in lay.glob('widget_*.xml'): old.unlink()
    for name, xml in LAYOUTS.items():
        (lay / f'widget_{name}.xml').write_text(xml, encoding='utf-8')
    for kind in INFO:
        x = info(kind)
        (RES / 'xml' / f'widget_{kind}_info.xml').write_text(x, encoding='utf-8')
        name = x.split('android:initialLayout="@layout/widget_')[1].split('"')[0]
        (lay / f'widget_{name}_preview.xml').write_text(with_sample(LAYOUTS[name], name), encoding='utf-8')
    for n, x in DRAWABLES.items(): (RES / 'drawable' / f'{n}.xml').write_text(x, encoding='utf-8')
    (RES / 'drawable' / 'w_logo.xml').write_text(LOGO.format(A=A, c='@color/w_brand'), encoding='utf-8')
    (RES / 'drawable' / 'w_logo_w.xml').write_text(LOGO.format(A=A, c='#FFFFFFFF'), encoding='utf-8')
    for name, d, c in [('w_ic_plus', 'M12,5v14M5,12h14', '#FF000000'), ('w_ic_minus', 'M5,12h14', '#FF000000'),
                       ('w_ic_plus_in', 'M12,5v14M5,12h14', '@color/w_in_ink'), ('w_ic_minus_out', 'M5,12h14', '@color/w_out_ink')]:
        (RES / 'drawable' / f'{name}.xml').write_text(f'''<?xml version="1.0" encoding="utf-8"?>
<vector {A} android:width="18dp" android:height="18dp" android:viewportWidth="24" android:viewportHeight="24">
    <path android:pathData="{d}" android:strokeColor="{c}" android:strokeWidth="2.6" android:strokeLineCap="round" />
</vector>
''', encoding='utf-8')
    (RES / 'values' / 'dimens_widget.xml').write_text('''<?xml version="1.0" encoding="utf-8"?>
<resources>
    <dimen name="w_pad">16dp</dimen>
    <dimen name="w_radius">20dp</dimen>
</resources>
''', encoding='utf-8')
    v31 = RES / 'values-v31'; v31.mkdir(exist_ok=True)
    (v31 / 'dimens_widget.xml').write_text('''<?xml version="1.0" encoding="utf-8"?>
<!-- Android 12+: el radio de las esquinas lo define el sistema -->
<resources>
    <dimen name="w_radius">@android:dimen/system_app_widget_background_radius</dimen>
</resources>
''', encoding='utf-8')
    print('layouts:', len(LAYOUTS), '· info:', len(INFO))

if __name__ == '__main__':
    main()
