package com.caobafinanzas.app.widgets;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.res.ColorStateList;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.util.ArrayMap;
import android.util.SizeF;
import android.view.View;
import android.widget.RemoteViews;

import com.caobafinanzas.app.MainActivity;
import com.caobafinanzas.app.R;

import org.json.JSONArray;
import org.json.JSONObject;

import java.text.DecimalFormat;
import java.text.DecimalFormatSymbols;
import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Date;
import java.util.List;
import java.util.Locale;
import java.util.Map;

/** Dibuja los seis widgets a partir del resumen cifrado, con un layout por tamaño. No escribe nunca en los datos de la app. */
public final class WidgetRender {
    public static final String NET = "net", FLOW = "flow", INV = "inv", MKT = "mkt", QUICK = "quick", ACC = "acc";
    static final String[] KINDS = {NET, FLOW, INV, MKT, QUICK, ACC};
    static final String CFG = "caoba_widget_cfg";
    private static final Locale ES = new Locale("es", "DO");

    private WidgetRender() {}

    static Class<?> providerFor(String kind) {
        switch (kind) {
            case FLOW: return CashFlowWidget.class;
            case INV: return InvestmentsWidget.class;
            case MKT: return MarketWidget.class;
            case QUICK: return QuickWidget.class;
            case ACC: return AccountsWidget.class;
            default: return NetWorthWidget.class;
        }
    }

    public static void refreshAll(Context ctx) {
        AppWidgetManager m = AppWidgetManager.getInstance(ctx);
        for (String k : KINDS) {
            int[] ids = m.getAppWidgetIds(new ComponentName(ctx, providerFor(k)));
            for (int id : ids) update(ctx, m, id, k);
        }
    }

    public static int countWidgets(Context ctx) {
        AppWidgetManager m = AppWidgetManager.getInstance(ctx);
        int n = 0;
        for (String k : KINDS) n += m.getAppWidgetIds(new ComponentName(ctx, providerFor(k))).length;
        return n;
    }

    static JSONObject snapshot(Context ctx) {
        String s = SecureStore.load(ctx);
        if (s == null) return null;
        try { return new JSONObject(s); } catch (Exception e) { return null; }
    }

    /* ---------- formato ---------- */
    static String money(double v, String cur) {
        DecimalFormat f = new DecimalFormat("#,##0", DecimalFormatSymbols.getInstance(Locale.US));
        String p = "USD".equals(cur) ? "US$" : "EUR".equals(cur) ? "€" : "RD$";
        return (v < 0 ? "−" : "") + p + f.format(Math.abs(Math.round(v)));
    }
    static String pct(double r) { return new DecimalFormat("0.00", DecimalFormatSymbols.getInstance(Locale.US)).format(r) + " %"; }
    static double pick(JSONObject o, String cur) { return o == null ? 0 : o.optDouble("USD".equals(cur) ? "u" : "d", 0); }
    static String day(long ms) { return new SimpleDateFormat("d MMM", ES).format(new Date(ms)); }

    /* ---------- cifras: sin símbolo (la moneda va en el título); desde 10 millones se abrevian para no cortar ---------- */
    static String amount(double v, String cls) {
        double a = Math.abs(v);
        String s = a >= 1e7 || (WidgetSizes.S.equals(cls) && a >= 1e6)
            ? new DecimalFormat("0.00", DecimalFormatSymbols.getInstance(Locale.US)).format(a / 1e6) + " M"
            : new DecimalFormat("#,##0", DecimalFormatSymbols.getInstance(Locale.US)).format(Math.round(a));
        return (v < 0 ? "−" : "") + s;
    }
    static String moneyC(double v, String cur, String cls) { return (v < 0 ? "−" : "") + sym(cur) + amount(Math.abs(v), cls); }

    /* ---------- dibujo: un layout por tamaño; en Android 12+ el sistema elige según el tamaño real ---------- */
    static final class Data {
        JSONObject snap, fin; String cur, sel, skin; boolean hide; double secs;
    }
    private static Data data(Context ctx, int id) {
        SharedPreferences cfg = ctx.getSharedPreferences(CFG, Context.MODE_PRIVATE);
        Data d = new Data();
        d.snap = snapshot(ctx);
        d.cur = cfg.getString("w" + id + "_cur", "");
        if (d.cur.isEmpty()) d.cur = d.snap != null ? d.snap.optString("base", "DOP") : "DOP";
        d.hide = cfg.getBoolean("w" + id + "_hide", false) || (d.snap != null && d.snap.optBoolean("hideAll", false));
        d.sel = cfg.getString("w" + id + "_sel", "");
        d.skin = d.snap != null ? d.snap.optString("skin", "azul") : "azul";
        d.fin = d.snap != null ? d.snap.optJSONObject("fin") : null;
        long ts = d.snap != null ? d.snap.optLong("ts", System.currentTimeMillis()) : System.currentTimeMillis();
        d.secs = Math.max(0, (System.currentTimeMillis() - ts) / 1000.0);
        return d;
    }

    public static void update(Context ctx, AppWidgetManager m, int id, String kind) {
        Data d = data(ctx, id);
        String[] cls = WidgetSizes.classes(kind);
        if (Build.VERSION.SDK_INT >= 31) {
            int[][] min = WidgetSizes.minimums(kind);
            Map<SizeF, RemoteViews> map = new ArrayMap<>();
            for (int i = 0; i < cls.length; i++) map.put(new SizeF(min[i][0], min[i][1]), build(ctx, id, kind, cls[i], i, d));
            m.updateAppWidget(id, new RemoteViews(map));
        } else {
            Bundle o = m.getAppWidgetOptions(id);
            int w = o != null ? o.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH, 0) : 0;
            int h = o != null ? o.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_HEIGHT, 0) : 0;
            String c = w > 0 && h > 0 ? WidgetSizes.pick(kind, w, h) : WidgetSizes.defaultClass(kind);
            m.updateAppWidget(id, build(ctx, id, kind, c, Arrays.asList(cls).indexOf(c), d));
        }
    }

    /** Arma el widget de un tipo y tamaño. Público para las pruebas en el emulador. */
    public static RemoteViews build(Context ctx, int id, String kind, String cls, int ci, Data dIn) {
        Data d = dIn != null ? dIn : data(ctx, id);
        int lay = layout(kind, cls);
        RemoteViews v = new RemoteViews(ctx.getPackageName(), lay);
        int code = id * 64 + Math.max(0, ci) * 32;
        String section;
        switch (kind) {
            case QUICK: quick(ctx, v, d, cls, code); section = null; break;
            case ACC: accounts(ctx, v, d, cls, code); section = null; break;
            case FLOW: section = "movimientos"; flow(ctx, v, d, cls); break;
            case INV: section = "inversion"; inv(ctx, v, d, cls); break;
            case MKT: section = "mercado"; mkt(ctx, v, d, cls); break;
            default: section = "resumen"; net(ctx, v, d, cls);
        }
        accent(v, d.skin, kind);
        if (section != null) v.setOnClickPendingIntent(android.R.id.background, link(ctx, "seccion=" + section, code));
        return v;
    }
    public static RemoteViews build(Context ctx, int id, String kind, String cls) { return build(ctx, id, kind, cls, Arrays.asList(WidgetSizes.classes(kind)).indexOf(cls), null); }

    static int layout(String kind, String cls) {
        boolean big = !cls.equals(WidgetSizes.classes(kind)[0]);
        switch (kind) {
            case FLOW: return big ? R.layout.widget_flow_l : R.layout.widget_flow_m;
            case INV: return big ? R.layout.widget_inv_l : R.layout.widget_inv_m;
            case MKT: return big ? R.layout.widget_mkt_m : R.layout.widget_mkt_s;
            case QUICK: return big ? R.layout.widget_quick_m : R.layout.widget_quick_s;
            case ACC: return big ? R.layout.widget_acc_l : R.layout.widget_acc_m;
            default: return big ? R.layout.widget_net_m : R.layout.widget_net_s;
        }
    }

    /** Color de la identidad elegida en la app (Android 12+ lo cambia solo entre claro y oscuro). */
    private static void accent(RemoteViews v, String skin, String kind) {
        if (Build.VERSION.SDK_INT < 31) return;
        int day = WidgetTheme.accent(skin, false), night = WidgetTheme.accent(skin, true);
        if (QUICK.equals(kind) || ACC.equals(kind)) {
            v.setColorStateList(R.id.q_in, "setBackgroundTintList", ColorStateList.valueOf(day), ColorStateList.valueOf(night));
            return;
        }
        if (FLOW.equals(kind) || INV.equals(kind)) v.setColorInt(R.id.w_foot, "setTextColor", day, night);
        if (INV.equals(kind)) v.setColorInt(R.id.w_sub, "setTextColor", day, night);
    }

    private static final String MASK = "••••";

    /* ---------- piezas comunes de los formatos v2 ---------- */
    /** Barra de título: texto y dato a la derecha (si viene vacío, se oculta). */
    private static void head(RemoteViews v, String title, String meta) {
        v.setTextViewText(R.id.w_title, title);
        if (meta == null || meta.isEmpty()) v.setViewVisibility(R.id.w_meta, View.GONE);
        else { v.setViewVisibility(R.id.w_meta, View.VISIBLE); v.setTextViewText(R.id.w_meta, meta); }
    }
    /** Cifra principal. En los tamaños chicos la moneda va en el título y no hay w_cur. */
    private static void hero(RemoteViews v, String cur, String value, String desc, boolean hasCur) {
        if (hasCur) {
            if (cur == null || cur.isEmpty()) v.setViewVisibility(R.id.w_cur, View.GONE);
            else { v.setViewVisibility(R.id.w_cur, View.VISIBLE); v.setTextViewText(R.id.w_cur, cur); }
        }
        v.setTextViewText(R.id.w_value, value);
        v.setContentDescription(R.id.w_value, desc);
    }
    private static void tiles(RemoteViews v, String l1, String v1, String l2, String v2) {
        v.setViewVisibility(R.id.w_tiles, View.VISIBLE);
        v.setTextViewText(R.id.w_t1l, l1); v.setTextViewText(R.id.w_t1v, v1);
        v.setTextViewText(R.id.w_t2l, l2); v.setTextViewText(R.id.w_t2v, v2);
    }
    /** Sin datos todavía: un mensaje claro en lugar de ceros. */
    private static void empty(RemoteViews v, String title, boolean hasCur, String foot) {
        if (hasCur) head(v, title, ""); else v.setTextViewText(R.id.w_title, title);
        hero(v, "", "Abre Caoba", "Abre Caoba para ver tus datos", hasCur);
        if (foot != null) v.setTextViewText(R.id.w_foot, foot);
    }

    private static void net(Context ctx, RemoteViews v, Data d, String cls) {
        boolean m = WidgetSizes.M.equals(cls);
        if (d.fin == null) {
            empty(v, ctx.getString(R.string.w_net_title), m, null);
            if (m) v.setViewVisibility(R.id.w_tiles, View.GONE);
            return;
        }
        double net = pick(d.fin.optJSONObject("net"), d.cur) + pick(d.fin.optJSONObject("ps"), d.cur) * d.secs;
        String desc = d.hide ? "Patrimonio neto oculto" : "Patrimonio neto " + moneyC(net, d.cur, cls);
        if (!m) {
            v.setTextViewText(R.id.w_title, "DOP".equals(d.cur) ? "Patrimonio" : "Patrimonio " + sym(d.cur));
            hero(v, null, d.hide ? MASK : amount(net, cls), desc, false);
            return;
        }
        head(v, "Patrimonio neto", d.snap.optString("prof", ""));
        hero(v, sym(d.cur), d.hide ? MASK : amount(net, cls), desc, true);
        tiles(v, "Tienes", d.hide ? MASK : amount(pick(d.fin.optJSONObject("assets"), d.cur), cls),
                 "Debes", d.hide ? MASK : amount(pick(d.fin.optJSONObject("debt"), d.cur), cls));
    }

    private static void flow(Context ctx, RemoteViews v, Data d, String cls) {
        boolean l = WidgetSizes.L.equals(cls);
        JSONObject f = d.fin != null ? d.fin.optJSONObject("flow") : null;
        if (f == null) {
            empty(v, ctx.getString(R.string.w_flow_title), true, l ? "Tus datos no salen del teléfono" : null);
            v.setViewVisibility(R.id.w_bar_row, View.GONE);
            v.setViewVisibility(R.id.w_tiles, View.GONE);
            if (l) gone(v, 1, 2);
            return;
        }
        double in = pick(f.optJSONObject("inc"), d.cur), out = pick(f.optJSONObject("exp"), d.cur), left = in - out;
        long used = in > 0 ? Math.round(out / in * 100) : 0;
        head(v, left >= 0 ? "Te queda este mes" : "Gastaste de más", l ? cap(f.optString("label", "").split(" ")[0]) : "");
        hero(v, sym(d.cur), d.hide ? MASK : amount(Math.abs(left), cls), d.hide ? "Balance oculto" : (left >= 0 ? "Te queda " : "Gastaste de más ") + moneyC(Math.abs(left), d.cur, cls), true);
        v.setViewVisibility(R.id.w_bar_row, in > 0 ? View.VISIBLE : View.INVISIBLE);
        if (in > 0) {
            v.setProgressBar(R.id.w_bar, 100, (int) Math.min(100, used), false);
            v.setTextViewText(R.id.w_bar_t, d.hide ? "" : used + " %");
            v.setContentDescription(R.id.w_bar_row, "Has usado el " + used + " % de tus ingresos");
        }
        tiles(v, "Ingresos", d.hide ? MASK : amount(in, cls), "Gastos", d.hide ? MASK : amount(out, cls));
        if (!l) return;
        JSONObject pv = f.optJSONObject("prev");
        double pin = pv != null ? pick(pv.optJSONObject("inc"), d.cur) : 0, pout = pv != null ? pick(pv.optJSONObject("exp"), d.cur) : 0;
        String mes = pv != null ? pv.optString("label", "").replace("mismo día de ", "") : "";
        row(v, 1, null, "Ingresos" + (mes.isEmpty() ? "" : " vs. " + mes), d.hide ? MASK : pin > 0 ? delta(in, pin) : "Sin datos");
        row(v, 2, null, "Gastos" + (mes.isEmpty() ? "" : " vs. " + mes), d.hide ? MASK : pout > 0 ? delta(out, pout) : "Sin datos");
        v.setTextViewText(R.id.w_foot, "Comparado al mismo día del mes anterior");
    }

    private static void inv(Context ctx, RemoteViews v, Data d, String cls) {
        boolean l = WidgetSizes.L.equals(cls);
        JSONObject in = d.fin != null ? d.fin.optJSONObject("inv") : null;
        if (in == null) {
            empty(v, ctx.getString(R.string.w_inv_title), true, "Tus datos no salen del teléfono");
            if (l) { v.setViewVisibility(R.id.w_sub, View.GONE); gone(v, 1, 3); }
            else v.setViewVisibility(R.id.w_tiles, View.GONE);
            return;
        }
        JSONArray all = in.optJSONArray("items");
        int n = all != null ? all.length() : 0;
        double ps = pick(in.optJSONObject("ps"), d.cur), total = pick(in.optJSONObject("total"), d.cur) + ps * d.secs;
        double gain = pick(in.optJSONObject("gain"), d.cur) + ps * d.secs;
        head(v, "Inversiones", n == 0 ? "" : n == 1 ? "1 activo" : n + " activos");
        hero(v, sym(d.cur), d.hide ? MASK : amount(total, cls), d.hide ? "Monto oculto" : "Tus inversiones " + moneyC(total, d.cur, cls), true);
        String g = (gain >= 0 ? "+" : "") + amount(gain, cls), perDay = "+" + amount(ps * 86400, WidgetSizes.L);
        if (!l) tiles(v, "Ganancia", d.hide ? MASK : g, "Al día", d.hide ? MASK : ps > 0 ? perDay : "0");
        if (l) {
            v.setViewVisibility(R.id.w_sub, View.VISIBLE);
            v.setTextViewText(R.id.w_sub, d.hide ? "Ganancia oculta" : g + " de ganancia" + (ps > 0 ? " · " + perDay + " al día" : ""));
            List<JSONObject> items = chosen(all, d.sel, 3);
            for (int i = 0; i < 3; i++) {
                if (i >= items.size()) { v.setViewVisibility(RID[i + 1], View.GONE); continue; }
                JSONObject it = items.get(i);
                String ent = it.optString("ent", "");
                row(v, i + 1, initials(ent.isEmpty() ? it.optString("name") : ent), it.optString("name"),
                    d.hide ? MASK : amount(pick(it.optJSONObject("v"), d.cur), cls) + (it.optDouble("rate", 0) > 0 ? " · " + pct(it.optDouble("rate")) : ""));
            }
        }
        JSONObject next = in.optJSONObject("next"), cpn = in.optJSONObject("cpn");
        if (cpn != null && (next == null || cpn.optLong("date") <= next.optLong("date")))
            v.setTextViewText(R.id.w_foot, "Cupón el " + day(cpn.optLong("date")) + " · " + cpn.optString("name"));
        else v.setTextViewText(R.id.w_foot, next != null ? "Vence el " + day(next.optLong("date")) + " · " + next.optString("name") : "Sin vencimientos próximos");
    }

    private static final DecimalFormat FX = new DecimalFormat("0.00", DecimalFormatSymbols.getInstance(Locale.US));
    private static void mkt(Context ctx, RemoteViews v, Data d, String cls) {
        boolean m = WidgetSizes.M.equals(cls);
        JSONObject mk = d.snap != null ? d.snap.optJSONObject("mkt") : null;
        JSONArray rows = mk != null ? mk.optJSONArray("rows") : null;
        if (rows == null || rows.length() == 0) {
            if (m) { head(v, ctx.getString(R.string.w_mkt_title), ""); hero(v, "", "Sin datos", "Sin datos del mercado", true);
                     v.setTextViewText(R.id.w_sub, "Abre Caoba para cargar las tasas"); gone(v, 1, 2); }
            else { v.setTextViewText(R.id.w_title, "Mercado"); hero(v, null, "Sin datos", "Sin datos del mercado", false); }
            return;
        }
        // Sin selección: el dólar de venta del BCRD arriba y la compra debajo. Con selección: lo que eligió la persona.
        JSONObject venta = null, compra = null;
        for (int i = 0; i < rows.length(); i++) {
            JSONObject r = rows.optJSONObject(i);
            if (r == null || !r.optBoolean("fx") || !"USD".equals(r.optString("cur")) || !"Banco Central".equals(r.optString("inst"))) continue;
            if ("venta".equals(r.optString("rt"))) venta = r; else if ("compra".equals(r.optString("rt"))) compra = r;
        }
        List<JSONObject> L;
        JSONObject top;
        if (d.sel.isEmpty() && venta != null) { top = venta; L = new ArrayList<>(); }
        else { L = chosen(rows, d.sel, 3); top = L.remove(0); }
        boolean fx = top.optBoolean("fx");
        String val = fx ? FX.format(top.optDouble("rate")) : pct(top.optDouble("rate"));
        String name = fx ? top.optString("label") + " · " + top.optString("rt") : top.optString("label");
        String small = fx ? top.optString("label") + " " + top.optString("rt") : top.optString("label");
        String desc = top.optString("inst") + ", " + top.optString("label") + " " + top.optString("rt") + ": " + rateTxt(top);
        if (!m) {
            v.setTextViewText(R.id.w_title, small);
            hero(v, null, val, desc, false);
            return;
        }
        head(v, name, day(top.optLong("date")));
        hero(v, fx ? "RD$" : "", val, desc, true);
        String sub;
        if (top == venta && compra != null) sub = "Compra " + FX.format(compra.optDouble("rate"));
        else sub = top.optString("inst") + (fx ? "" : " · " + top.optString("rt"));
        if (top.has("prev") && top.optDouble("prev", 0) > 0) {
            double p = (top.optDouble("rate") - top.optDouble("prev")) / top.optDouble("prev") * 100;
            sub = (p > 0.005 ? "▲ " : p < -0.005 ? "▼ " : "= ") + FX.format(Math.abs(p)) + " % · " + sub;
        }
        v.setTextViewText(R.id.w_sub, sub);
        // Filas: TPM e inflación del BCRD si la persona no eligió otras tasas
        JSONObject ind = mk.optJSONObject("ind");
        List<String[]> extra = new ArrayList<>();
        if (d.sel.isEmpty() && ind != null) {
            JSONObject tpm = ind.optJSONObject("tpm"), ipc = ind.optJSONObject("ipc");
            if (tpm != null) extra.add(new String[]{"TPM del BCRD", pct(tpm.optDouble("v"))});
            if (ipc != null) extra.add(new String[]{"Inflación interanual", pct(ipc.optDouble("v"))});
        }
        if (extra.isEmpty()) for (JSONObject r : L) extra.add(new String[]{r.optString("label") + ", " + r.optString("rt"), rateTxt(r)});
        if (extra.isEmpty() && d.sel.isEmpty()) {
            for (int i = 0; i < rows.length() && extra.size() < 2; i++) {
                JSONObject r = rows.optJSONObject(i);
                if (r != null && r != top && r != compra) extra.add(new String[]{r.optString("label") + ", " + r.optString("rt"), rateTxt(r)});
            }
        }
        for (int i = 1; i <= 2; i++) {
            if (i <= extra.size()) row(v, i, null, extra.get(i - 1)[0], extra.get(i - 1)[1]);
            else v.setViewVisibility(RID[i], View.GONE);
        }
    }

    /* ---------- movimientos rápidos ---------- */
    private static PendingIntent link(Context ctx, String q, int code) {
        Intent i = new Intent(Intent.ACTION_VIEW, Uri.parse("caoba://abrir?" + q), ctx, MainActivity.class);
        i.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        return PendingIntent.getActivity(ctx, code, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }
    static String delta(double now, double before) {
        if (before <= 0) return "";
        long p = Math.round((now - before) / before * 100);
        return (p > 0 ? "+" : p < 0 ? "−" : "") + Math.abs(p) + " %";
    }
    private static void quick(Context ctx, RemoteViews v, Data d, String cls, int code) {
        if (WidgetSizes.M.equals(cls)) {
            JSONObject f = d.fin != null ? d.fin.optJSONObject("flow") : null;
            if (f != null) {
                double in = pick(f.optJSONObject("inc"), d.cur), out = pick(f.optJSONObject("exp"), d.cur);
                v.setTextViewText(R.id.q_label, cap(f.optString("label", "este mes").split(" ")[0]) + " · " + sym(d.cur));
                v.setTextViewText(R.id.q_value, d.hide ? MASK : amount(in - out, cls));
                v.setContentDescription(R.id.q_head, d.hide ? "Balance del mes oculto. Abrir movimientos" : "Balance del mes " + moneyC(in - out, d.cur, cls) + ". Abrir movimientos");
            } else {
                v.setTextViewText(R.id.q_label, "Movimientos");
                v.setTextViewText(R.id.q_value, "Caoba");
            }
            v.setOnClickPendingIntent(R.id.q_head, link(ctx, "seccion=movimientos", code));
        }
        v.setOnClickPendingIntent(R.id.q_in, link(ctx, "accion=ingreso", code + 1));
        v.setOnClickPendingIntent(R.id.q_out, link(ctx, "accion=gasto", code + 2));
    }

    /* ---------- cuentas ---------- */
    private static final int[][] AR = {
        {R.id.a_r1, R.id.a_r1i, R.id.a_r1n, R.id.a_r1v, R.id.a_r1s},
        {R.id.a_r2, R.id.a_r2i, R.id.a_r2n, R.id.a_r2v, R.id.a_r2s},
        {R.id.a_r3, R.id.a_r3i, R.id.a_r3n, R.id.a_r3v, R.id.a_r3s},
        {R.id.a_r4, R.id.a_r4i, R.id.a_r4n, R.id.a_r4v, R.id.a_r4s}};
    private static void accounts(Context ctx, RemoteViews v, Data d, String cls, int code) {
        boolean l = WidgetSizes.L.equals(cls);
        int max = WidgetSizes.rows(ACC, cls);
        JSONArray acc = d.fin != null ? d.fin.optJSONArray("acc") : null;
        v.setOnClickPendingIntent(R.id.q_in, link(ctx, "accion=ingreso", code + 1));
        v.setOnClickPendingIntent(R.id.q_out, link(ctx, "accion=gasto", code + 2));
        v.setOnClickPendingIntent(android.R.id.background, link(ctx, "seccion=cuentas", code + 3));
        if (acc == null || acc.length() == 0) {
            head(v, "Cuentas", "");
            for (int i = 0; i < max; i++) v.setViewVisibility(AR[i][0], View.GONE);
            v.setViewVisibility(R.id.a_empty, View.VISIBLE);
            v.setTextViewText(R.id.a_empty, d.fin == null ? "Abre Caoba para ver tus cuentas aquí" : "Aún no tienes cuentas. Toca para agregar una.");
            return;
        }
        v.setViewVisibility(R.id.a_empty, View.GONE);
        List<JSONObject> L = chosen(acc, d.sel, max);
        head(v, "Cuentas", L.size() < acc.length() ? L.size() + " de " + acc.length() : acc.length() == 1 ? "1 cuenta" : acc.length() + " cuentas");
        for (int i = 0; i < max; i++) {
            int[] r = AR[i];
            if (i >= L.size()) { v.setViewVisibility(r[0], View.GONE); continue; }
            JSONObject a = L.get(i);
            String ent = a.optString("ent"), name = a.optString("name");
            boolean cash = a.optBoolean("cash");
            v.setViewVisibility(r[0], View.VISIBLE);
            v.setTextViewText(r[1], initials(cash ? "Efectivo" : ent.isEmpty() ? name : ent));
            v.setTextViewText(r[2], l || ent.isEmpty() || name.contains(ent) ? name : name + " · " + ent);
            v.setTextViewText(r[3], d.hide ? MASK : moneyC(a.optDouble("bal"), a.optString("cur"), cls));
            v.setContentDescription(r[0], name + (ent.isEmpty() ? "" : ", " + ent) + ": " + (d.hide ? "saldo oculto" : moneyC(a.optDouble("bal"), a.optString("cur"), WidgetSizes.L)));
            if (l) {
                long upd = a.optLong("upd");
                v.setTextViewText(r[4], (cash ? "Efectivo" : ent.isEmpty() ? "Cuenta manual" : ent) + (upd > 0 ? " · " + day(upd) : ""));
            }
        }
    }

    private static final int[] RID = {0, R.id.w_r1, R.id.w_r2, R.id.w_r3};
    private static final int[] RIDI = {0, R.id.w_r1i, R.id.w_r2i, R.id.w_r3i};
    private static final int[] RIDL = {0, R.id.w_r1l, R.id.w_r2l, R.id.w_r3l};
    private static final int[] RIDV = {0, R.id.w_r1v, R.id.w_r2v, R.id.w_r3v};
    private static void gone(RemoteViews v, int a, int b) { for (int i = a; i <= b; i++) v.setViewVisibility(RID[i], View.GONE); }
    private static void row(RemoteViews v, int i, String ini, String l, String val) {
        v.setViewVisibility(RID[i], View.VISIBLE);
        if (ini != null) v.setTextViewText(RIDI[i], ini);
        v.setTextViewText(RIDL[i], l);
        v.setTextViewText(RIDV[i], val);
    }
    /** Iniciales de la entidad para el círculo de la fila: «Banco Popular» → «BP», «Efectivo» → «EF». */
    static String initials(String s) {
        List<String> skip = Arrays.asList("de", "del", "la", "las", "los", "el", "y", "múltiple", "multiple", "s.a.", "sa", "srl");
        StringBuilder b = new StringBuilder();
        String[] w = (s == null ? "" : s.trim()).split("\\s+");
        List<String> ws = new ArrayList<>();
        for (String x : w) if (!x.isEmpty() && Character.isLetterOrDigit(x.charAt(0))) ws.add(x);
        List<String> main = new ArrayList<>();
        for (String x : ws) if (!skip.contains(x.toLowerCase(ES))) main.add(x);
        if (main.isEmpty()) main = ws;
        if (main.isEmpty()) return "·";
        if (main.size() == 1) { String x = main.get(0); if (x.length() <= 3 && x.equals(x.toUpperCase(ES))) return x; return x.substring(0, Math.min(2, x.length())).toUpperCase(ES); }
        b.append(main.get(0).charAt(0)).append(main.get(1).charAt(0));
        return b.toString().toUpperCase(ES);
    }
    static String sym(String cur) { return "USD".equals(cur) ? "US$" : "EUR".equals(cur) ? "€" : "RD$"; }
    private static String cap(String s) { return s.isEmpty() ? s : s.substring(0, 1).toUpperCase(ES) + s.substring(1); }
    private static String rateTxt(JSONObject r) {
        return r.optBoolean("fx") ? "RD$" + FX.format(r.optDouble("rate")) : pct(r.optDouble("rate"));
    }
    static List<JSONObject> chosen(JSONArray arr, String sel, int max) {
        List<JSONObject> out = new ArrayList<>();
        if (arr == null) return out;
        List<String> want = sel.isEmpty() ? new ArrayList<>() : Arrays.asList(sel.split(","));
        for (int i = 0; i < arr.length() && out.size() < max; i++) {
            JSONObject o = arr.optJSONObject(i);
            if (o != null && (want.isEmpty() || want.contains(o.optString("id")))) out.add(o);
        }
        if (out.isEmpty()) for (int i = 0; i < arr.length() && out.size() < max; i++) out.add(arr.optJSONObject(i));
        return out;
    }
}
