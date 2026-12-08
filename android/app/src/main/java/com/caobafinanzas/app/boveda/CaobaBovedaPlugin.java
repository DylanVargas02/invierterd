package com.caobafinanzas.app.boveda;

import android.content.Context;
import android.webkit.WebView;

import androidx.webkit.ScriptHandler;
import androidx.webkit.WebViewCompat;
import androidx.webkit.WebViewFeature;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.File;
import java.io.FileOutputStream;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Iterator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * Puente entre la app web y la bóveda cifrada.
 *
 * Lectura: NO hay método de lectura. Al registrarse (antes de que la WebView cargue la página), el plugin inyecta los
 * datos descifrados con WebViewCompat.addDocumentStartJavaScript, limitado al origen de la app (https://localhost):
 * la WebView solo ejecuta ese script en documentos de ese origen, antes de cualquier script de la página. La app toma
 * los datos y borra la variable global. Tras cada escritura confirmada se vuelve a registrar el script con los datos
 * vigentes, así una recarga en el mismo proceso nunca recibe una versión vieja.
 *
 * Escritura: migrar / guardar / borrar por el puente de Capacitor, que solo acepta mensajes del origen de la app
 * (addWebMessageListener con allowedOriginRules). No se expone la llave ni nada que permita cifrar o descifrar valores
 * arbitrarios, listar la cuarentena o exportar datos.
 *
 * Si la WebView no soporta DOCUMENT_START_SCRIPT y WEB_MESSAGE_LISTENER, la bóveda no se activa (la app sigue como antes).
 */
@CapacitorPlugin(name = "CaobaBoveda")
public class CaobaBovedaPlugin extends Plugin {
    private CaobaVault bov;
    private boolean soportado;
    private String origen;
    private ScriptHandler script;
    private final Map<String, String> datos = new LinkedHashMap<>();
    private final Map<String, Long> seqs = new LinkedHashMap<>();
    private final List<String> corruptos = new ArrayList<>();
    private final List<String> anteriores = new ArrayList<>();
    private JSONObject conservar;

    /** La bóveda solo se activa si la WebView puede limitar por origen tanto la lectura como el puente. */
    public static boolean webViewCompatible(Plugin p) {
        return WebViewFeature.isFeatureSupported(WebViewFeature.DOCUMENT_START_SCRIPT)
                && WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER)
                && !p.getBridge().getConfig().isUsingLegacyBridge();
    }

    @Override
    public void load() {
        soportado = webViewCompatible(this);
        if (!soportado) return;
        Context ctx = getContext();
        bov = CaobaVault.defecto(ctx);
        origen = getBridge().getScheme() + "://" + getBridge().getHost();
        // Purga física programada: se borra el almacenamiento local de la WebView ANTES de que la página lo abra
        if (Purga.pendiente(bov)) {
            Purga.borrarAlmacenamientoWeb(ctx);
            conservar = Purga.conservar(bov);
        }
        for (Map.Entry<String, CaobaVault.Lectura> e : bov.leerTodo().entrySet()) {
            CaobaVault.Lectura l = e.getValue();
            if (l.corrupto) {
                corruptos.add(e.getKey());
                continue;
            }
            datos.put(e.getKey(), l.valor);
            seqs.put(e.getKey(), l.seq);
            if (l.anterior) anteriores.add(e.getKey());
        }
        registrar();
    }

    /** Arma el script inyectado. Se llama en el hilo principal. */
    private void registrar() {
        WebView wv = getBridge().getWebView();
        if (wv == null || !WebViewFeature.isFeatureSupported(WebViewFeature.DOCUMENT_START_SCRIPT)) return;
        try {
            JSONObject p = new JSONObject();
            p.put("v", 1);
            p.put("migrado", bov.migrado());
            JSONObject d = new JSONObject(), s = new JSONObject();
            for (Map.Entry<String, String> e : datos.entrySet()) d.put(e.getKey(), e.getValue());
            for (Map.Entry<String, Long> e : seqs.entrySet()) s.put(e.getKey(), e.getValue());
            p.put("datos", d);
            p.put("seq", s);
            p.put("corrupto", new JSONArray(corruptos));
            p.put("anterior", new JSONArray(anteriores));
            if (conservar != null) p.put("conservar", conservar);
            String js = "window.__caobaBoveda=" + p + ";";
            if (script != null) script.remove();
            script = WebViewCompat.addDocumentStartJavaScript(wv, js, Collections.singleton(origen));
        } catch (Exception e) {
            // Sin script la app arranca en modo local con lo que haya: no se pierde nada
            script = null;
        }
    }

    private void listo(PluginCall call, JSObject r) {
        getBridge().executeOnMainThread(() -> {
            registrar();
            call.resolve(r);
        });
    }

    private boolean activo(PluginCall call) {
        if (!soportado) {
            call.reject("Bóveda no disponible en este teléfono", "NO_SOPORTADA");
            return false;
        }
        return true;
    }

    @PluginMethod
    public void estado(PluginCall call) {
        JSObject r = new JSObject();
        r.put("soportado", soportado);
        if (soportado) {
            r.put("migrado", bov.migrado());
            r.put("claves", new JSONArray(bov.clavesPresentes()));
            r.put("cuarentena", bov.enCuarentena());
            r.put("purgaPendiente", Purga.pendiente(bov));
        }
        call.resolve(r);
    }

    /** Copia las entradas en texto plano a la bóveda, verifica cada una por hash y solo entonces pone la marca. */
    @PluginMethod
    public void migrar(PluginCall call) {
        if (!activo(call)) return;
        JSObject ent = call.getObject("entradas", new JSObject()), hs = call.getObject("hashes", new JSObject());
        try {
            JSObject out = new JSObject();
            Map<String, String> nuevos = new LinkedHashMap<>();
            Map<String, Long> nseq = new LinkedHashMap<>();
            for (Iterator<String> it = ent.keys(); it.hasNext(); ) {
                String k = it.next();
                if (!CaobaVault.permitida(k)) throw new IllegalArgumentException("Clave no permitida: " + k);
                String v = ent.getString(k), h = hs.optString(k, "");
                if (!CaobaVault.sha256(v).equals(h)) throw new IllegalStateException("El hash recibido no coincide: " + k);
                long seq = bov.guardar(k, v);
                CaobaVault.Lectura l = bov.leer(k);
                if (l.valor == null || l.seq != seq) throw new IllegalStateException("No se pudo releer: " + k);
                String hl = CaobaVault.sha256(l.valor);
                if (!hl.equals(h)) throw new IllegalStateException("La copia cifrada no coincide: " + k);
                out.put(k, hl);
                nuevos.put(k, l.valor);
                nseq.put(k, seq);
            }
            bov.marcarMigrado();
            datos.putAll(nuevos);
            seqs.putAll(nseq);
            for (String k : nuevos.keySet()) {
                corruptos.remove(k);
                anteriores.remove(k);
            }
            JSObject r = new JSObject();
            r.put("ok", true);
            r.put("hashes", out);
            listo(call, r);
        } catch (Exception e) {
            call.reject("La migración no se completó: " + e.getMessage(), "MIGRACION");
        }
    }

    @PluginMethod
    public void guardar(PluginCall call) {
        if (!activo(call)) return;
        String k = call.getString("clave"), v = call.getString("valor"), h = call.getString("hash", "");
        try {
            if (!CaobaVault.permitida(k) || v == null) throw new IllegalArgumentException("Entrada inválida");
            if (!CaobaVault.sha256(v).equals(h)) throw new IllegalStateException("El hash recibido no coincide");
            long seq = bov.guardar(k, v);
            datos.put(k, v);
            seqs.put(k, seq);
            corruptos.remove(k);
            anteriores.remove(k);
            JSObject r = new JSObject();
            r.put("seq", seq);
            r.put("hash", h);
            listo(call, r);
        } catch (Exception e) {
            call.reject("No se pudo guardar de forma segura: " + e.getMessage(), "GUARDAR");
        }
    }

    @PluginMethod
    public void borrar(PluginCall call) {
        if (!activo(call)) return;
        String k = call.getString("clave");
        if (!CaobaVault.permitida(k)) {
            call.reject("Clave no permitida");
            return;
        }
        bov.borrar(k);
        datos.remove(k);
        seqs.remove(k);
        corruptos.remove(k);
        anteriores.remove(k);
        listo(call, new JSObject());
    }

    /**
     * Programa la purga física del almacenamiento local de la WebView para el siguiente arranque en frío.
     * conservar: solo claves NO sensibles (preferencias de pantalla, caché pública de mercado), que se restauran después.
     */
    @PluginMethod
    public void programarPurga(PluginCall call) {
        if (!activo(call)) return;
        JSObject c = call.getObject("conservar", new JSObject());
        try {
            JSONObject limpio = new JSONObject();
            for (Iterator<String> it = c.keys(); it.hasNext(); ) {
                String k = it.next();
                if (!k.startsWith("alcancia.v1.") || CaobaVault.permitida(k) || k.equals("alcancia.v1.ced")) continue;
                limpio.put(k, c.getString(k));
            }
            Purga.programar(bov, limpio);
            call.resolve();
        } catch (Exception e) {
            call.reject("No se pudo programar la purga", e);
        }
    }

    @PluginMethod
    public void purgaHecha(PluginCall call) {
        if (!activo(call)) return;
        Purga.terminar(bov);
        conservar = null;
        listo(call, new JSObject());
    }

    /** Purga física del almacenamiento local de la WebView (LevelDB deja valores borrados en sus archivos). */
    static final class Purga {
        static boolean pendiente(CaobaVault b) {
            return new File(b.carpeta(), "purgar").exists();
        }

        static void programar(CaobaVault b, JSONObject conservar) throws Exception {
            File d = b.carpeta();
            if (!d.exists() && !d.mkdirs()) throw new Exception("sin carpeta");
            try (FileOutputStream o = new FileOutputStream(new File(d, "conservar.json"))) {
                o.write(conservar.toString().getBytes(StandardCharsets.UTF_8));
            }
            try (FileOutputStream o = new FileOutputStream(new File(d, "purgar"))) {
                o.write('1');
            }
        }

        static JSONObject conservar(CaobaVault b) {
            File f = new File(b.carpeta(), "conservar.json");
            try {
                byte[] x = new byte[(int) f.length()];
                try (java.io.FileInputStream in = new java.io.FileInputStream(f)) {
                    int n = 0;
                    while (n < x.length) {
                        int k = in.read(x, n, x.length - n);
                        if (k < 0) break;
                        n += k;
                    }
                }
                return new JSONObject(new String(x, StandardCharsets.UTF_8));
            } catch (Exception e) {
                return new JSONObject();
            }
        }

        static void terminar(CaobaVault b) {
            new File(b.carpeta(), "purgar").delete();
            new File(b.carpeta(), "conservar.json").delete();
        }

        static void borrarAlmacenamientoWeb(Context ctx) {
            File w = new File(ctx.getApplicationInfo().dataDir, "app_webview");
            borrar(new File(w, "Default/Local Storage"));
            borrar(new File(w, "Local Storage"));
        }

        private static void borrar(File f) {
            if (!f.exists()) return;
            File[] hijos = f.listFiles();
            if (hijos != null) for (File h : hijos) borrar(h);
            f.delete();
        }
    }
}
