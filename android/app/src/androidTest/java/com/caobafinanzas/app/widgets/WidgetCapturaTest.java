package com.caobafinanzas.app.widgets;

import static org.junit.Assert.assertTrue;

import android.content.Context;
import android.content.res.Configuration;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Rect;
import android.os.Build;
import android.text.Layout;
import android.util.DisplayMetrics;
import android.view.View;
import android.view.ViewGroup;
import android.widget.FrameLayout;
import android.widget.RemoteViews;
import android.widget.TextView;

import androidx.test.ext.junit.runners.AndroidJUnit4;
import androidx.test.platform.app.InstrumentationRegistry;

import org.json.JSONArray;
import org.json.JSONObject;
import org.junit.Test;
import org.junit.runner.RunWith;

import java.io.File;
import java.io.FileOutputStream;
import java.io.FileWriter;
import java.util.ArrayList;
import java.util.List;

/**
 * Dibuja cada widget en cada tamaño, en claro y oscuro, con letra al 100 % y al 130 %, con montos normales, ocultos y muy largos.
 * Guarda una captura PNG de cada caso y falla si algún texto se corta sin puntos suspensivos o algo se sale del widget.
 * Las capturas quedan en los archivos internos de la app (files/capturas); el flujo de GitHub las saca con run-as.
 */
@RunWith(AndroidJUnit4.class)
public class WidgetCapturaTest {
    private static final String[] KINDS = {WidgetRender.NET, WidgetRender.FLOW, WidgetRender.INV, WidgetRender.MKT, WidgetRender.QUICK, WidgetRender.ACC};
    private final List<String> fallas = new ArrayList<>();

    private static JSONObject both(double v) throws Exception { return new JSONObject().put("d", v).put("u", v / 60.5); }

    /** Resumen con el mismo formato que arma la app (21-widgets.js). Cifras de prueba, no datos de nadie. */
    static String snapshot(String caso) throws Exception {
        boolean largo = "largo".equals(caso);
        double big = 12345678.90;
        JSONObject o = new JSONObject().put("v", 2).put("ts", System.currentTimeMillis()).put("base", "DOP").put("skin", "azul").put("hideAll", "oculto".equals(caso)).put("prof", "");
        JSONObject fin = new JSONObject();
        fin.put("net", both(largo ? big : 1284560)).put("assets", both(largo ? big : 1902300)).put("debt", both(largo ? big : 617740)).put("ps", both(0));
        fin.put("flow", new JSONObject().put("label", "diciembre 2026").put("inc", both(largo ? big : 95000)).put("exp", both(largo ? big - 1000 : 76550))
            .put("prev", new JSONObject().put("label", "mismo día de noviembre").put("inc", both(largo ? big : 92000)).put("exp", both(largo ? big : 81200))));
        JSONArray acc = new JSONArray();
        String[][] A = largo ? new String[][]{{"Cuenta de ahorro en dólares para emergencias", "Banco Múltiple de Ahorro y Crédito Ademi", "USD"}, {"Cuenta corriente de la empresa familiar", "Asociación Popular de Ahorros y Préstamos", "DOP"}, {"Efectivo", "Efectivo", "DOP"}, {"Nómina", "Banco de Reservas de la República Dominicana", "DOP"}}
            : new String[][]{{"Ahorro", "Banco Popular", "DOP"}, {"Corriente", "BHD", "DOP"}, {"Efectivo", "Efectivo", "DOP"}, {"Dólares", "Banreservas", "USD"}};
        for (int i = 0; i < 4; i++) acc.put(new JSONObject().put("id", "a" + i).put("name", A[i][0]).put("ent", A[i][1]).put("cur", A[i][2]).put("bal", largo ? big : 84200 - i * 20000).put("cash", i == 2).put("upd", System.currentTimeMillis()));
        fin.put("acc", acc);
        JSONArray items = new JSONArray();
        for (int i = 0; i < 3; i++) items.put(new JSONObject().put("id", "i" + i).put("name", largo ? "Certificado financiero a 360 días con renovación automática " + i : "Certificado " + (i + 1)).put("ent", i == 0 ? "Banco Popular" : i == 1 ? "Banreservas" : "Asociación Cibao de Ahorros y Préstamos").put("v", both(largo ? big : 214060 - i * 30000)).put("rate", 9.25 - i));
        fin.put("inv", new JSONObject().put("total", both(largo ? big : 642180)).put("gain", both(largo ? big : 27410)).put("ps", both(0.0016))
            .put("next", new JSONObject().put("name", largo ? "Certificado financiero a 360 días con renovación automática" : "Certificado 1").put("date", System.currentTimeMillis() + 40L * 86400000)).put("items", items));
        o.put("fin", fin);
        JSONArray rows = new JSONArray();
        rows.put(new JSONObject().put("id", "c").put("inst", "Banco Central").put("label", "Dólar").put("cur", "USD").put("rate", largo ? 61.10195 : 61.2851).put("prev", 61.2210).put("rt", "compra").put("st", "real").put("date", System.currentTimeMillis()).put("fx", true));
        rows.put(new JSONObject().put("id", "v").put("inst", "Banco Central").put("label", "Dólar").put("cur", "USD").put("rate", 61.7282).put("prev", 61.6520).put("rt", "venta").put("st", "real").put("date", System.currentTimeMillis()).put("fx", true));
        rows.put(new JSONObject().put("id", "p").put("inst", largo ? "Asociación Popular de Ahorros y Préstamos" : "Banco Popular").put("label", largo ? "Certificado financiero DOP 360 días" : "Certificado DOP 180 días").put("cur", "DOP").put("rate", 9.75).put("rt", "nominal").put("st", "real").put("date", System.currentTimeMillis()).put("fx", false));
        JSONObject ind = new JSONObject().put("tpm", new JSONObject().put("v", 5.5).put("d", "2026-12-31")).put("ipc", new JSONObject().put("v", 5.143097).put("d", "2026-10-31"));
        o.put("mkt", new JSONObject().put("at", System.currentTimeMillis()).put("rows", rows).put("ind", ind));
        return o.toString();
    }

    @Test
    public void capturasYRevision() throws Exception {
        Context app = InstrumentationRegistry.getInstrumentation().getTargetContext();
        File dir = new File(app.getFilesDir(), "capturas");
        dir.mkdirs();
        String pant = app.getResources().getConfiguration().screenWidthDp <= 340 ? "pequena" : "normal";
        FileWriter log = new FileWriter(new File(dir, "resultado_api" + Build.VERSION.SDK_INT + "_" + pant + ".txt"));
        int n = 0;
        for (String caso : new String[]{"normal", "oculto", "largo"}) {
            SecureStore.save(app, snapshot(caso));
            for (boolean noche : new boolean[]{false, true}) {
                for (float letra : new float[]{1f, 1.3f}) {
                    Configuration c = new Configuration(app.getResources().getConfiguration());
                    c.uiMode = (c.uiMode & ~Configuration.UI_MODE_NIGHT_MASK) | (noche ? Configuration.UI_MODE_NIGHT_YES : Configuration.UI_MODE_NIGHT_NO);
                    c.fontScale = letra;
                    Context ctx = app.createConfigurationContext(c);
                    for (String k : KINDS) {
                        String[] cls = WidgetSizes.classes(k);
                        int[][] min = WidgetSizes.minimums(k);
                        for (int i = 0; i < cls.length; i++) {
                            RemoteViews rv = WidgetRender.build(app, 1000 + i, k, cls[i]);
                            String nombre = "api" + Build.VERSION.SDK_INT + "_" + pant + "_" + (noche ? "oscuro" : "claro") + "_" + Math.round(letra * 100) + "_" + caso + "_" + k + "_" + cls[i];
                            revisar(ctx, rv, min[i][0], min[i][1], nombre, dir);
                            n++;
                        }
                    }
                }
            }
        }
        // Vistas previas para el selector de widgets (Android 11 o anterior): tamaño por defecto, claro, cifras de ejemplo
        if (Build.VERSION.SDK_INT >= 33 && "normal".equals(pant)) {
            SecureStore.save(app, snapshot("normal"));
            for (String k : KINDS) {
                String cls = WidgetSizes.defaultClass(k);
                int idx = java.util.Arrays.asList(WidgetSizes.classes(k)).indexOf(cls);
                int[] m = WidgetSizes.minimums(k)[idx];
                View v = render(app, WidgetRender.build(app, 2000, k, cls), m[0], m[1]);
                guardar(v, new File(dir, "preview_" + k + ".png"));
            }
        }
        SecureStore.clear(app);
        log.write(n + " capturas\n");
        for (String f : fallas) log.write(f + "\n");
        log.close();
        assertTrue(fallas.size() + " problemas:\n" + android.text.TextUtils.join("\n", fallas), fallas.isEmpty());
    }

    private static int px(Context ctx, int dp) { return Math.round(dp * ctx.getResources().getDisplayMetrics().density); }

    private static View render(Context ctx, RemoteViews rv, int wDp, int hDp) {
        FrameLayout parent = new FrameLayout(ctx);
        View v = rv.apply(ctx, parent);
        parent.addView(v, new FrameLayout.LayoutParams(px(ctx, wDp), px(ctx, hDp)));
        parent.measure(View.MeasureSpec.makeMeasureSpec(px(ctx, wDp), View.MeasureSpec.EXACTLY), View.MeasureSpec.makeMeasureSpec(px(ctx, hDp), View.MeasureSpec.EXACTLY));
        parent.layout(0, 0, px(ctx, wDp), px(ctx, hDp));
        return parent;
    }

    private static void guardar(View v, File f) throws Exception {
        Bitmap b = Bitmap.createBitmap(v.getWidth(), v.getHeight(), Bitmap.Config.ARGB_8888);
        v.draw(new Canvas(b));
        try (FileOutputStream o = new FileOutputStream(f)) { b.compress(Bitmap.CompressFormat.PNG, 100, o); }
        b.recycle();
    }

    private void revisar(Context ctx, RemoteViews rv, int wDp, int hDp, String nombre, File dir) throws Exception {
        View root = render(ctx, rv, wDp, hDp);
        guardar(root, new File(dir, nombre + ".png"));
        revisarVista(root, root, nombre);
    }

    private void revisarVista(View root, View v, String nombre) {
        if (v.getVisibility() != View.VISIBLE) return;
        if (v == root) { ViewGroup g = (ViewGroup) v; for (int i = 0; i < g.getChildCount(); i++) revisarVista(root, g.getChildAt(i), nombre); return; }
        Rect r = new Rect();
        v.getDrawingRect(r);
        ((ViewGroup) root).offsetDescendantRectToMyCoords(v, r);
        if (r.width() > 0 && r.height() > 0 && (r.left < -1 || r.top < -1 || r.right > root.getWidth() + 1 || r.bottom > root.getHeight() + 1))
            fallas.add(nombre + ": " + id(v) + " se sale del widget " + r.toShortString());
        if (v instanceof TextView) {
            TextView t = (TextView) v;
            Layout l = t.getLayout();
            if (l != null && t.getText().length() > 0) {
                int lines = l.getLineCount(), last = lines - 1;
                boolean puntos = false;
                for (int i = 0; i < lines; i++) if (l.getEllipsisCount(i) > 0) puntos = true;
                int ancho = t.getWidth() - t.getCompoundPaddingLeft() - t.getCompoundPaddingRight();
                if (!puntos) for (int i = 0; i < lines; i++) if (l.getLineWidth(i) > ancho + 1) fallas.add(nombre + ": " + id(v) + " se corta a lo ancho sin puntos suspensivos («" + t.getText() + "»)");
                if (lines > t.getMaxLines()) fallas.add(nombre + ": " + id(v) + " tiene más líneas de las permitidas");
                int alto = t.getHeight() - t.getCompoundPaddingTop() - t.getCompoundPaddingBottom();
                if (l.getLineBottom(last) > alto + 2) fallas.add(nombre + ": " + id(v) + " se corta a lo alto («" + t.getText() + "»)");
            }
            if (t.isClickable() || t.hasOnClickListeners()) {
                float d = t.getResources().getDisplayMetrics().density;
                if (t.getHeight() / d < 47.5f || t.getWidth() / d < 47.5f) fallas.add(nombre + ": " + id(v) + " mide menos de 48 dp para tocar");
            }
        }
        if (v instanceof ViewGroup) { ViewGroup g = (ViewGroup) v; for (int i = 0; i < g.getChildCount(); i++) revisarVista(root, g.getChildAt(i), nombre); }
    }

    private static String id(View v) {
        try { return v.getId() > 0 ? v.getResources().getResourceEntryName(v.getId()) : v.getClass().getSimpleName(); } catch (Exception e) { return v.getClass().getSimpleName(); }
    }
}
