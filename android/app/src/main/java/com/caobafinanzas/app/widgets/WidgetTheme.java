package com.caobafinanzas.app.widgets;

/**
 * Color de acento de cada identidad visual de Caoba, en modo claro y oscuro.
 * Se usa en el pie del widget y en el botón de ingreso. Todos cumplen contraste 4.5:1 sobre el fondo del widget
 * (se comprueba en WidgetThemeTest). Sin dependencias de Android.
 */
public final class WidgetTheme {
    public static final int BG_LIGHT = 0xFFFFFFFF, BG_DARK = 0xFF101D2E, IN_INK_LIGHT = 0xFFFFFFFF, IN_INK_DARK = 0xFF07150F;
    static final String[] SKINS = {"azul", "pastel", "oscuro", "natural", "editorial"};
    private static final int[][] ACCENT = {
        {0xFF13805B, 0xFF4CC38A},   // Azul financiero (por defecto)
        {0xFF2F6690, 0xFF8EC5EC},   // Pasteles
        {0xFF0B7A55, 0xFF34D399},   // Premium oscuro
        {0xFFA2482A, 0xFFE8A07E},   // Natural
        {0xFF1E3A8A, 0xFF93AEF5}};  // Editorial

    private WidgetTheme() {}

    public static int accent(String skin, boolean night) {
        int i = 0;
        for (int k = 0; k < SKINS.length; k++) if (SKINS[k].equals(skin)) i = k;
        return ACCENT[i][night ? 1 : 0];
    }

    static double lum(int c) {
        double[] v = {(c >> 16 & 255) / 255.0, (c >> 8 & 255) / 255.0, (c & 255) / 255.0};
        for (int i = 0; i < 3; i++) v[i] = v[i] <= 0.03928 ? v[i] / 12.92 : Math.pow((v[i] + 0.055) / 1.055, 2.4);
        return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2];
    }

    public static double contrast(int a, int b) {
        double x = lum(a), y = lum(b);
        return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
    }
}
