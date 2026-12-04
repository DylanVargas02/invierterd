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
        int day = WidgetTheme.accent(skin, false), night = WidgetTheme.accent(skin, true);
        if (Build.VERSION.SDK_INT >= 31) {
            if (!QUICK.equals(kind) && !ACC.equals(kind)) v.setColorInt(R.id.w_foot, "setTextColor", day, night);
            if (QUICK.equals(kind) || ACC.equals(kind)) v.setColorStateList(R.id.q_in, "setBackgroundTintList", ColorStateList.valueOf(day), ColorStateList.valueOf(night));
        }
    }

    private static final String MASK = "••••";
    private static void net(Context ctx, RemoteViews v, Data d, String cls) {
        boolean m = WidgetSizes.M.equals(cls);
        if (d.fin == null) { empty(ctx, v, ctx.getString(R.string.w_net_title), m); return; }
        double net = pick(d.fin.optJSONObject("net"), d.cur) + pick(d.fin.optJSONObject("ps"), d.cur) * d.secs;
        v.setTextViewText(R.id.w_label, (m ? "Patrimonio neto · " : "Patrimonio · ") + sym(d.cur));
        v.setTextViewText(R.id.w_value, d.hide ? MASK : amount(net, cls));
        v.setContentDescription(R.id.w_value, d.hide ? "Monto oculto" : "Patrimonio neto " + moneyC(net, d.cur, cls));
        if (!m) return;
        row(v, 1, "Tienes", d.hide ? MASK : amount(pick(d.fin.optJSONObject("assets"), d.cur), cls));
        row(v, 2, "Debes", d.hide ? MASK : amount(pick(d.fin.optJSONObject("debt"), d.cur), cls));
        String prof = d.snap.optString("prof", "");
        v.setTextViewText(R.id.w_foot, (prof.isEmpty() ? "" : prof + " · ") + "Actualizado " + new SimpleDateFormat("h:mm a", ES).format(new Date()));
    }
    private static void flow(Context ctx, RemoteViews v, Data d, String cls) {
        boolean l = WidgetSizes.L.equals(cls);
        if (d.fin == null) { empty(ctx, v, ctx.getString(R.string.w_flow_title), true); v.setViewVisibility(R.id.w_bar, View.GONE); gone(v, 3, 4); return; }
        JSONObject f = d.fin.optJSONObject("flow");
        double in = pick(f.optJSONObject("inc"), d.cur), out = pick(f.optJSONObject("exp"), d.cur);
        v.setTextViewText(R.id.w_label, cap(f.optString("label", "Este mes")) + " · " + sym(d.cur));
        v.setTextViewText(R.id.w_value, d.hide ? MASK : amount(in - out, cls));
        v.setContentDescription(R.id.w_value, d.hide ? "Balance oculto" : "Balance del mes " + moneyC(in - out, d.cur, cls));
        v.setViewVisibility(R.id.w_bar, in > 0 ? View.VISIBLE : View.INVISIBLE);
        if (in > 0) v.setProgressBar(R.id.w_bar, 100, (int) Math.min(100, Math.round(out / in * 100)), false);
        row(v, 1, "Ingresos", d.hide ? MASK : amount(in, cls));
        row(v, 2, "Gastos", d.hide ? MASK : amount(out, cls));
        JSONObject pv = f.optJSONObject("prev");
        double pin = pv != null ? pick(pv.optJSONObject("inc"), d.cur) : 0, pout = pv != null ? pick(pv.optJSONObject("exp"), d.cur) : 0;
        if (l) {
            String pl = pv != null ? pv.optString("label", "mes anterior") : "mes anterior";
            row(v, 3, "Ingresos al " + pl, d.hide ? MASK : amount(pin, cls) + (pin > 0 && in > 0 ? "  " + delta(in, pin) : ""));
            row(v, 4, "Gastos al " + pl, d.hide ? MASK : amount(pout, cls) + (pout > 0 && out > 0 ? "  " + delta(out, pout) : ""));
        }
        v.setTextViewText(R.id.w_foot, d.hide ? "Toca para ver tus movimientos" : in > 0 ? "Has usado el " + Math.round(out / Math.max(in, 1) * 100) + " % de tus ingresos" : "Toca para registrar un ingreso");
    }
    private static void inv(Context ctx, RemoteViews v, Data d, String cls) {
        boolean l = WidgetSizes.L.equals(cls);
        if (d.fin == null) { empty(ctx, v, ctx.getString(R.string.w_inv_title), true); if (l) gone(v, 3, 5); return; }
        JSONObject in = d.fin.optJSONObject("inv");
        double ps = pick(in.optJSONObject("ps"), d.cur), total = pick(in.optJSONObject("total"), d.cur) + ps * d.secs;
        v.setTextViewText(R.id.w_label, "Tus inversiones · " + sym(d.cur));
        v.setTextViewText(R.id.w_value, d.hide ? MASK : amount(total, cls));
        v.setContentDescription(R.id.w_value, d.hide ? "Monto oculto" : "Tus inversiones " + moneyC(total, d.cur, cls));
        row(v, 1, "Ganancia", d.hide ? MASK : amount(pick(in.optJSONObject("gain"), d.cur) + ps * d.secs, cls));
        row(v, 2, "Ganas al día", d.hide ? MASK : "+" + amount(ps * 86400, cls));
        if (l) {
            List<JSONObject> items = chosen(in.optJSONArray("items"), d.sel, 3);
            for (int i = 0; i < 3; i++) {
                if (i < items.size()) { JSONObject it = items.get(i); row(v, 3 + i, it.optString("name"), d.hide ? MASK : amount(pick(it.optJSONObject("v"), d.cur), cls) + (it.optDouble("rate", 0) > 0 ? " · " + pct(it.optDouble("rate")) : "")); }
                else v.setViewVisibility(id3(3 + i), View.GONE);
            }
        }
        JSONObject next = in.optJSONObject("next"), cpn = in.optJSONObject("cpn");
        if (cpn != null && (next == null || cpn.optLong("date") <= next.optLong("date")))
            v.setTextViewText(R.id.w_foot, "Próximo cupón · " + day(cpn.optLong("date")) + " · " + cpn.optString("name"));
        else v.setTextViewText(R.id.w_foot, next != null ? "Vence · " + day(next.optLong("date")) + " · " + next.optString("name") : "Sin vencimientos próximos");
    }
    private static void mkt(Context ctx, RemoteViews v, Data d, String cls) {
        boolean m = WidgetSizes.M.equals(cls);
        JSONObject mk = d.snap != null ? d.snap.optJSONObject("mkt") : null;
        JSONArray rows = mk != null ? mk.optJSONArray("rows") : null;
        if (rows == null || rows.length() == 0) {
            v.setTextViewText(R.id.w_label, m ? ctx.getString(R.string.w_mkt_title) : "Mercado");
            v.setTextViewText(R.id.w_value, "Sin datos");
            if (m) { v.setTextViewText(R.id.w_sub, "Abre Caoba para cargar las tasas"); gone(v, 1, 2); v.setTextViewText(R.id.w_foot, "Toca para abrir Mercado"); }
            return;
        }
        List<JSONObject> L = chosen(rows, d.sel, m ? 3 : 1);
        JSONObject first = L.get(0);
        if (!m) {
            boolean fx = first.optBoolean("fx");
            v.setTextViewText(R.id.w_label, first.optString("label") + " " + first.optString("rt") + (fx ? " · RD$" : ""));
            v.setTextViewText(R.id.w_value, fx ? new DecimalFormat("0.00", DecimalFormatSymbols.getInstance(Locale.US)).format(first.optDouble("rate")) : pct(first.optDouble("rate")));
            v.setContentDescription(R.id.w_value, first.optString("inst") + ", " + first.optString("label") + " " + first.optString("rt") + ": " + rateTxt(first));
            return;
        }
        v.setTextViewText(R.id.w_label, "Mercado · " + sym(first.optString("cur")));
        v.setTextViewText(R.id.w_value, rateTxt(first));
        v.setTextViewText(R.id.w_sub, first.optString("inst") + " · " + first.optString("label") + ", " + first.optString("rt"));
        for (int i = 1; i <= 2; i++) {
            if (i < L.size()) { JSONObject r = L.get(i); row(v, i, r.optString("label") + ", " + r.optString("rt"), rateTxt(r)); }
            else v.setViewVisibility(id3(i), View.GONE);
        }
        long newest = 0; boolean allReal = true;
        for (JSONObject r : L) { newest = Math.max(newest, r.optLong("date")); if (!"real".equals(r.optString("st"))) allReal = false; }
        v.setTextViewText(R.id.w_foot, (allReal ? "Dato real" : "Incluye datos por verificar") + " · " + day(newest));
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
                v.setTextViewText(R.id.q_label, "Balance de " + f.optString("label", "este mes").split(" ")[0].toLowerCase(ES) + " · " + sym(d.cur));
                v.setTextViewText(R.id.q_value, d.hide ? MASK : amount(in - out, cls));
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
        {R.id.a_r1, R.id.a_r1o, R.id.a_r1n, R.id.a_r1v, R.id.a_r1p, R.id.a_r1m},
        {R.id.a_r2, R.id.a_r2o, R.id.a_r2n, R.id.a_r2v, R.id.a_r2p, R.id.a_r2m},
        {R.id.a_r3, R.id.a_r3o, R.id.a_r3n, R.id.a_r3v, R.id.a_r3p, R.id.a_r3m},
        {R.id.a_r4, R.id.a_r4o, R.id.a_r4n, R.id.a_r4v, R.id.a_r4p, R.id.a_r4m}};
    private static void accounts(Context ctx, RemoteViews v, Data d, String cls, int code) {
        boolean l = WidgetSizes.L.equals(cls);
        int max = WidgetSizes.rows(ACC, cls);
        JSONArray acc = d.fin != null ? d.fin.optJSONArray("acc") : null;
        if (!l) { v.setOnClickPendingIntent(R.id.q_in, link(ctx, "accion=ingreso", code + 1)); v.setOnClickPendingIntent(R.id.q_out, link(ctx, "accion=gasto", code + 2)); }
        if (acc == null || acc.length() == 0) {
            for (int i = 0; i < max; i++) v.setViewVisibility(AR[i][0], View.GONE);
            v.setViewVisibility(R.id.a_empty, View.VISIBLE);
            v.setTextViewText(R.id.a_empty, d.fin == null ? "Abre Caoba para ver tus cuentas aquí" : "Aún no tienes cuentas. Toca para agregar una.");
            v.setOnClickPendingIntent(android.R.id.background, link(ctx, "seccion=cuentas", code + 3));
            v.setTextViewText(R.id.a_upd, "");
            return;
        }
        List<JSONObject> L = chosen(acc, d.sel, max);
        long newest = 0;
        for (int i = 0; i < max; i++) {
            int[] r = AR[i];
            if (i >= L.size()) { v.setViewVisibility(r[0], View.GONE); continue; }
            JSONObject a = L.get(i);
            String aid = Uri.encode(a.optString("id")), ent = a.optString("ent"), name = a.optString("name");
            newest = Math.max(newest, a.optLong("upd"));
            v.setTextViewText(r[2], name + (ent.isEmpty() || name.contains(ent) ? "" : " · " + ent));
            v.setTextViewText(r[3], d.hide ? MASK : moneyC(a.optDouble("bal"), a.optString("cur"), cls));
            v.setOnClickPendingIntent(r[1], link(ctx, "seccion=cuentas", code + 4 + i * 3));
            if (l) {
                v.setOnClickPendingIntent(r[4], link(ctx, "accion=ingreso&cuenta=" + aid, code + 5 + i * 3));
                v.setOnClickPendingIntent(r[5], link(ctx, "accion=gasto&cuenta=" + aid, code + 6 + i * 3));
            }
        }
        v.setTextViewText(R.id.a_title, "Cuentas");
        v.setTextViewText(R.id.a_upd, (L.size() < acc.length() ? L.size() + " de " + acc.length() : "Manual") + (newest > 0 ? " · " + day(newest) : ""));
    }

    private static void empty(Context ctx, RemoteViews v, String title, boolean m) {
        v.setTextViewText(R.id.w_label, title);
        v.setTextViewText(R.id.w_value, "Abre Caoba");
        if (!m) return;
        gone(v, 1, 2);
        v.setTextViewText(R.id.w_foot, "Tus datos no salen del teléfono");
    }
    private static final int[] RID = {0, R.id.w_r1, R.id.w_r2, R.id.w_r3, R.id.w_r4, R.id.w_r5};
    private static final int[] RIDL = {0, R.id.w_r1l, R.id.w_r2l, R.id.w_r3l, R.id.w_r4l, R.id.w_r5l};
    private static final int[] RIDV = {0, R.id.w_r1v, R.id.w_r2v, R.id.w_r3v, R.id.w_r4v, R.id.w_r5v};
    private static int id3(int i) { return RID[i]; }
    private static void gone(RemoteViews v, int a, int b) { for (int i = a; i <= b; i++) v.setViewVisibility(RID[i], View.GONE); }
    private static void row(RemoteViews v, int i, String l, String val) {
        v.setViewVisibility(RID[i], View.VISIBLE);
        v.setTextViewText(RIDL[i], l);
        v.setTextViewText(RIDV[i], val);
    }
    static String sym(String cur) { return "USD".equals(cur) ? "US$" : "EUR".equals(cur) ? "€" : "RD$"; }
    private static String cap(String s) { return s.isEmpty() ? s : s.substring(0, 1).toUpperCase(ES) + s.substring(1); }
    private static String rateTxt(JSONObject r) {
        return r.optBoolean("fx") ? "RD$" + new DecimalFormat("0.00", DecimalFormatSymbols.getInstance(Locale.US)).format(r.optDouble("rate")) : pct(r.optDouble("rate"));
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
