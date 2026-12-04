package com.caobafinanzas.app.widgets;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertTrue;

import org.junit.Test;

import java.io.File;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** Qué layout se usa en cada tamaño, con ±1 dp en cada corte, y que widget_*_info.xml diga lo mismo. */
public class WidgetSizesTest {
    private static final String[] KINDS = {WidgetRender.NET, WidgetRender.FLOW, WidgetRender.INV, WidgetRender.MKT, WidgetRender.QUICK, WidgetRender.ACC};

    @Test public void formulaDeLaGuia() {
        assertEquals(130, WidgetSizes.widthDp(2)); assertEquals(102, WidgetSizes.heightDp(1));
        assertEquals(203, WidgetSizes.widthDp(3)); assertEquals(276, WidgetSizes.widthDp(4));
        assertEquals(220, WidgetSizes.heightDp(2)); assertEquals(338, WidgetSizes.heightDp(3));
    }

    @Test public void cortesConUnDpDeMasYDeMenos() {
        for (String k : KINDS) {
            String[] c = WidgetSizes.classes(k); int[][] min = WidgetSizes.minimums(k);
            for (int i = 0; i < c.length; i++) {
                int w = min[i][0], h = min[i][1];
                assertEquals(k + " justo en el corte", c[i], WidgetSizes.pick(k, w, h));
                assertEquals(k + " +1 dp", c[i], WidgetSizes.pick(k, w + 1, h + 1));
                if (i > 0) {
                    assertEquals(k + " −1 dp de ancho", c[i - 1], WidgetSizes.pick(k, w - 1, h));
                    if (min[i][1] > min[i - 1][1]) assertEquals(k + " −1 dp de alto", c[i - 1], WidgetSizes.pick(k, w, h - 1));
                }
            }
            assertEquals(k + " más chico que el mínimo usa el menor", c[0], WidgetSizes.pick(k, 40, 40));
            assertEquals(k + " más grande que el máximo usa el mayor", c[c.length - 1], WidgetSizes.pick(k, 2000, 2000));
        }
    }

    @Test public void tamanosPorWidget() {
        assertEquals("s", WidgetSizes.pick(WidgetRender.NET, 130, 102));   // 2×1
        assertEquals("m", WidgetSizes.pick(WidgetRender.NET, 203, 220));   // 3×2
        assertEquals("m", WidgetSizes.pick(WidgetRender.NET, 276, 220));   // 4×2
        assertEquals("s", WidgetSizes.pick(WidgetRender.NET, 276, 102));   // 4×1: alto de una celda
        assertEquals("m", WidgetSizes.pick(WidgetRender.FLOW, 276, 220));  // 4×2
        assertEquals("l", WidgetSizes.pick(WidgetRender.FLOW, 276, 338));  // 4×3
        assertEquals("m", WidgetSizes.pick(WidgetRender.FLOW, 203, 338));  // 3×3 no alcanza para el grande
        assertEquals("s", WidgetSizes.pick(WidgetRender.QUICK, 203, 102)); // 3×1
        assertEquals("m", WidgetSizes.pick(WidgetRender.QUICK, 276, 102)); // 4×1
        assertEquals(2, WidgetSizes.rows(WidgetRender.ACC, "m"));
        assertEquals(4, WidgetSizes.rows(WidgetRender.ACC, "l"));
    }

    private static int attr(String xml, String name) {
        Matcher m = Pattern.compile("android:" + name + "=\"(\\d+)(dp)?\"").matcher(xml);
        assertTrue("falta " + name, m.find());
        return Integer.parseInt(m.group(1));
    }

    @Test public void infoXmlCoincide() throws Exception {
        for (String k : KINDS) {
            File f = new File("src/main/res/xml/widget_" + k + "_info.xml");
            String x = new String(Files.readAllBytes(f.toPath()), StandardCharsets.UTF_8);
            int[][] min = WidgetSizes.minimums(k);
            assertEquals(k + " minResizeWidth", min[0][0], attr(x, "minResizeWidth"));
            assertEquals(k + " minResizeHeight", min[0][1], attr(x, "minResizeHeight"));
            int tw = attr(x, "targetCellWidth"), th = attr(x, "targetCellHeight");
            assertEquals(k + " minWidth = tamaño por defecto", WidgetSizes.widthDp(tw), attr(x, "minWidth"));
            assertEquals(k + " minHeight = tamaño por defecto", WidgetSizes.heightDp(th), attr(x, "minHeight"));
            assertEquals(k + " layout inicial", WidgetSizes.defaultClass(k), WidgetSizes.pick(k, WidgetSizes.widthDp(tw), WidgetSizes.heightDp(th)));
            assertTrue(k + " máximo ≥ mayor layout", attr(x, "maxResizeWidth") >= min[min.length - 1][0] && attr(x, "maxResizeHeight") >= min[min.length - 1][1]);
            assertTrue(k + " initialLayout del tamaño por defecto", x.contains("@layout/widget_" + k + "_" + WidgetSizes.defaultClass(k) + "\""));
        }
    }

    @Test public void cifrasLargasSeAbrevianSinCortar() {
        assertEquals("12.35 M", WidgetRender.amount(12345678.90, "m"));
        assertEquals("9,876,543", WidgetRender.amount(9876543.2, "m"));
        assertEquals("1.50 M", WidgetRender.amount(1500000, "s"));
        assertEquals("845,000", WidgetRender.amount(845000, "s"));
        assertEquals("−12.35 M", WidgetRender.amount(-12345678.90, "l"));
    }
}
