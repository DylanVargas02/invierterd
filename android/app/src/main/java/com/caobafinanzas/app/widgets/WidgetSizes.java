package com.caobafinanzas.app.widgets;

/**
 * Tamaños de los widgets según la guía de Android: ancho ≈ 73n − 16 dp y alto ≈ 118m − 16 dp (n, m = celdas).
 * Cada widget tiene dos layouts con una cantidad fija de información; nunca se achica la letra.
 * Sin dependencias de Android, para probarlo con JUnit (WidgetSizesTest).
 */
public final class WidgetSizes {
    public static final String S = "s", M = "m", L = "l";

    private WidgetSizes() {}

    public static int widthDp(int cells) { return 73 * cells - 16; }
    public static int heightDp(int cells) { return 118 * cells - 16; }

    /** Clases de tamaño de cada widget, de menor a mayor. */
    public static String[] classes(String kind) {
        switch (kind) {
            case WidgetRender.NET: case WidgetRender.MKT: case WidgetRender.QUICK: return new String[]{S, M};
            default: return new String[]{M, L};
        }
    }

    /** Tamaño mínimo (ancho, alto en dp) de cada clase, en el mismo orden que classes(). */
    public static int[][] minimums(String kind) {
        switch (kind) {
            case WidgetRender.NET: case WidgetRender.MKT:
                return new int[][]{{widthDp(2), heightDp(1)}, {widthDp(3), heightDp(2)}};
            case WidgetRender.QUICK:
                return new int[][]{{widthDp(3), heightDp(1)}, {widthDp(4), heightDp(1)}};
            default: // ingresos y gastos, inversiones y cuentas: 3×2 o 4×2, y 4×3
                return new int[][]{{widthDp(3), heightDp(2)}, {widthDp(4), heightDp(3)}};
        }
    }

    /** Layout para un tamaño: el mayor cuyo mínimo cabe; si ninguno cabe, el menor. */
    public static String pick(String kind, int wDp, int hDp) {
        String[] c = classes(kind);
        int[][] min = minimums(kind);
        String out = c[0];
        for (int i = 0; i < c.length; i++) if (wDp >= min[i][0] && hDp >= min[i][1]) out = c[i];
        return out;
    }

    /** Tamaño con que se agrega cada widget (targetCell en widget_*_info.xml). */
    public static String defaultClass(String kind) {
        return WidgetRender.NET.equals(kind) || WidgetRender.MKT.equals(kind) || WidgetRender.QUICK.equals(kind) ? classes(kind)[1] : classes(kind)[0];
    }

    /** Cuántas filas de detalle caben en cada layout (fijo por tamaño). */
    public static int rows(String kind, String cls) {
        if (WidgetRender.ACC.equals(kind)) return L.equals(cls) ? 4 : 2;
        if (WidgetRender.INV.equals(kind)) return L.equals(cls) ? 3 : 0;
        if (WidgetRender.MKT.equals(kind)) return M.equals(cls) ? 2 : 0;
        return 0;
    }
}
