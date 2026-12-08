package com.caobafinanzas.app.boveda;

import android.webkit.WebView;

import android.content.pm.PackageInfo;
import android.util.Log;

import androidx.test.platform.app.InstrumentationRegistry;
import androidx.webkit.WebViewCompat;
import androidx.webkit.WebViewFeature;

import org.json.JSONArray;

import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicReference;

/** Ejecuta JavaScript en la WebView de la app (hilo principal) y devuelve el resultado ya decodificado. */
final class Web {
    private Web() {}

    /** La bóveda solo se activa si la WebView del teléfono puede limitar por origen la lectura y el puente. */
    static boolean bovedaSoportada() {
        boolean ok = WebViewFeature.isFeatureSupported(WebViewFeature.DOCUMENT_START_SCRIPT)
                && WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER);
        PackageInfo pi = WebViewCompat.getCurrentWebViewPackage(InstrumentationRegistry.getInstrumentation().getTargetContext());
        Log.i("CaobaPrueba", "WebView " + (pi == null ? "?" : pi.packageName + " " + pi.versionName) + " · bóveda soportada: " + ok);
        return ok;
    }

    static String js(WebView wv, String code) throws Exception {
        CountDownLatch l = new CountDownLatch(1);
        AtomicReference<String> r = new AtomicReference<>();
        InstrumentationRegistry.getInstrumentation().runOnMainSync(() -> wv.evaluateJavascript(code, v -> {
            r.set(v);
            l.countDown();
        }));
        if (!l.await(20, TimeUnit.SECONDS)) throw new AssertionError("La WebView no respondió: " + code);
        String v = r.get();
        if (v == null || "null".equals(v)) return null;
        if (v.startsWith("\"")) return new JSONArray("[" + v + "]").getString(0);
        return v;
    }

    static String url(WebView wv) {
        AtomicReference<String> r = new AtomicReference<>();
        InstrumentationRegistry.getInstrumentation().runOnMainSync(() -> r.set(wv.getUrl()));
        return r.get();
    }

    /** Espera hasta que la condición (JavaScript) sea "true". */
    static boolean esperar(WebView wv, String cond, long ms) throws Exception {
        long fin = System.currentTimeMillis() + ms;
        while (System.currentTimeMillis() < fin) {
            String v = js(wv, "(function(){try{return String(!!(" + cond + "))}catch(e){return 'false'}})()");
            if ("true".equals(v)) return true;
            Thread.sleep(400);
        }
        return false;
    }
}
