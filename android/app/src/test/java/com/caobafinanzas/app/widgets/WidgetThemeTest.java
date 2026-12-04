package com.caobafinanzas.app.widgets;

import static org.junit.Assert.assertTrue;

import org.junit.Test;

/** El color de cada identidad se lee bien sobre el fondo del widget y con el texto del botón (4.5:1 o más). */
public class WidgetThemeTest {
    @Test public void contrasteDeCadaIdentidad() {
        for (String s : WidgetTheme.SKINS) {
            int d = WidgetTheme.accent(s, false), n = WidgetTheme.accent(s, true);
            assertTrue(s + " claro sobre blanco", WidgetTheme.contrast(d, WidgetTheme.BG_LIGHT) >= 4.5);
            assertTrue(s + " oscuro sobre el fondo oscuro", WidgetTheme.contrast(n, WidgetTheme.BG_DARK) >= 4.5);
            assertTrue(s + " texto del botón (claro)", WidgetTheme.contrast(d, WidgetTheme.IN_INK_LIGHT) >= 4.5);
            assertTrue(s + " texto del botón (oscuro)", WidgetTheme.contrast(n, WidgetTheme.IN_INK_DARK) >= 4.5);
        }
    }
}
