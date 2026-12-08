package com.caobafinanzas.app.boveda;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertNotNull;
import static org.junit.Assert.assertTrue;

import android.content.Context;
import android.util.Log;
import android.webkit.WebView;

import androidx.test.core.app.ActivityScenario;
import androidx.test.ext.junit.runners.AndroidJUnit4;
import androidx.test.platform.app.InstrumentationRegistry;

import com.caobafinanzas.app.MainActivity;

import org.json.JSONArray;
import org.json.JSONObject;
import org.junit.Test;
import org.junit.runner.RunWith;

import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.atomic.AtomicReference;

/**
 * Migración real en el emulador (la corre android/scripts/seguridad.sh, una fase por proceso):
 * antes se instaló la versión anterior (bf51336, sin bóveda) con datos ficticios en texto plano y encima esta versión.
 *  fase1 · primer arranque: migra, verifica y borra el texto plano; programa la purga.
 *  fase2 · arranque en frío: purga física de localStorage; ni un byte de los datos ficticios en texto plano.
 *  fase3 · después de reinstalar encima (actualización): los datos siguen.
 */
@RunWith(AndroidJUnit4.class)
public class MigracionTest {
    static final String MARCA = "Cuenta Ficticia Z9";

    private static Context ctx() {
        return InstrumentationRegistry.getInstrumentation().getTargetContext();
    }

    private static WebView abrir(ActivityScenario<MainActivity> s) throws Exception {
        AtomicReference<WebView> w = new AtomicReference<>();
        s.onActivity(a -> w.set(a.getBridge().getWebView()));
        assertTrue("la app no cargó", Web.esperar(w.get(), "typeof window.CAOBA_BOVEDA==='function'", 30000));
        return w.get();
    }

    private static void verificarEstado() throws Exception {
        CaobaVault.Lectura l = CaobaVault.defecto(ctx()).leer("alcancia.v1");
        assertFalse(l.corrupto);
        assertNotNull("sin estado en la bóveda", l.valor);
        JSONObject s = new JSONObject(l.valor);
        assertEquals("Migrada", s.getString("name"));
        JSONArray sv = s.getJSONArray("savings");
        boolean hay = false;
        for (int i = 0; i < sv.length(); i++) {
            JSONObject o = sv.getJSONObject(i);
            if (MARCA.equals(o.optString("name")) && o.optDouble("principal") == 777777) hay = true;
        }
        assertTrue("la cuenta ficticia no está en la bóveda", hay);
    }

    private static File archivo(String n) {
        return new File(ctx().getNoBackupFilesDir(), "boveda/" + n);
    }

    /** WebView sin las funciones necesarias: la bóveda no se activa y todo queda como antes (sin pérdida de datos). */
    private static void verificarSinBoveda(WebView wv) throws Exception {
        assertEquals("local", Web.js(wv, "window.CAOBA_BOVEDA()"));
        assertFalse("no debe haber marca de migración", CaobaVault.defecto(ctx()).migrado());
        String raw = Web.js(wv, "localStorage.getItem('alcancia.v1')");
        assertNotNull("se perdió el estado", raw);
        assertTrue("se perdieron los datos", raw.contains(MARCA));
        try (FileOutputStream o = new FileOutputStream(new File(ctx().getFilesDir(), "prueba-soporte.txt"))) {
            o.write("no".getBytes(StandardCharsets.UTF_8));
        }
    }

    @Test
    public void fase1Migracion() throws Exception {
        try (ActivityScenario<MainActivity> s = ActivityScenario.launch(MainActivity.class)) {
            WebView wv = abrir(s);
            if (!Web.bovedaSoportada()) {
                verificarSinBoveda(wv);
                return;
            }
            try (FileOutputStream o = new FileOutputStream(new File(ctx().getFilesDir(), "prueba-soporte.txt"))) {
                o.write("si".getBytes(StandardCharsets.UTF_8));
            }
            assertTrue("no migró", Web.esperar(wv, "window.CAOBA_BOVEDA()==='boveda'&&localStorage.getItem('alcancia.v1')===null", 30000));
            long fin = System.currentTimeMillis() + 15000;
            while (!archivo("purgar").exists() && System.currentTimeMillis() < fin) Thread.sleep(300);
            assertTrue("marca de migración", CaobaVault.defecto(ctx()).migrado());
            assertTrue("purga programada", archivo("purgar").exists());
            verificarEstado();
            File prefs = new File(ctx().getApplicationInfo().dataDir, "shared_prefs/CapacitorStorage.xml");
            if (prefs.exists()) {
                byte[] b = new byte[(int) prefs.length()];
                try (FileInputStream in = new FileInputStream(prefs)) {
                    int n = 0;
                    while (n < b.length) n += in.read(b, n, b.length - n);
                }
                assertFalse("Preferences sigue con el texto plano", new String(b, StandardCharsets.UTF_8).contains(MARCA));
            }
            String claves = Web.js(wv, "JSON.stringify(Object.keys(localStorage).sort())");
            Log.i("CaobaPrueba", "localStorage después de migrar: " + claves);
            assertFalse(claves.contains("\"alcancia.v1\"") || claves.contains("alcancia.v1.auth"));
            try (FileOutputStream o = new FileOutputStream(new File(ctx().getFilesDir(), "prueba-claves.json"))) {
                o.write(claves.getBytes(StandardCharsets.UTF_8));
            }
        }
    }

    @Test
    public void fase2Purga() throws Exception {
        try (ActivityScenario<MainActivity> s = ActivityScenario.launch(MainActivity.class)) {
            WebView wv = abrir(s);
            if (!Web.bovedaSoportada()) {
                verificarSinBoveda(wv);
                return;
            }
            assertEquals("boveda", Web.js(wv, "window.CAOBA_BOVEDA()"));
            long fin = System.currentTimeMillis() + 15000;
            while (archivo("purgar").exists() && System.currentTimeMillis() < fin) Thread.sleep(300);
            assertFalse("la purga no terminó", archivo("purgar").exists());
            verificarEstado();
            // Preferencias no sensibles restauradas
            File f = new File(ctx().getFilesDir(), "prueba-claves.json");
            byte[] b = new byte[(int) f.length()];
            try (FileInputStream in = new FileInputStream(f)) {
                int n = 0;
                while (n < b.length) n += in.read(b, n, b.length - n);
            }
            JSONArray antes = new JSONArray(new String(b, StandardCharsets.UTF_8));
            assertTrue(Web.esperar(wv, "localStorage.length>0", 10000));
            String ahora = Web.js(wv, "JSON.stringify(Object.keys(localStorage).sort())");
            Log.i("CaobaPrueba", "localStorage después de la purga: " + ahora);
            for (int i = 0; i < antes.length(); i++) {
                String k = antes.getString(i);
                if (k.equals("alcancia.v1.updApk") || k.equals("alcancia.v1.bovPendiente")) continue;
                assertTrue("no se restauró " + k, ahora.contains("\"" + k + "\""));
            }
            // Ningún archivo de la app tiene los datos ficticios en texto plano (UTF-8, UTF-16 o Latin-1)
            List<String> hallados = new ArrayList<>();
            buscar(new File(ctx().getApplicationInfo().dataDir), hallados);
            assertTrue("texto plano encontrado en: " + hallados, hallados.isEmpty());
        }
    }

    @Test
    public void fase3Actualizacion() throws Exception {
        try (ActivityScenario<MainActivity> s = ActivityScenario.launch(MainActivity.class)) {
            WebView wv = abrir(s);
            if (!Web.bovedaSoportada()) {
                verificarSinBoveda(wv);
                return;
            }
            assertEquals("boveda", Web.js(wv, "window.CAOBA_BOVEDA()"));
            verificarEstado();
            assertTrue(Web.esperar(wv, "document.body.innerText.length>0", 10000));
            List<String> hallados = new ArrayList<>();
            buscar(new File(ctx().getApplicationInfo().dataDir), hallados);
            assertTrue("texto plano encontrado en: " + hallados, hallados.isEmpty());
        }
    }

    static void buscar(File f, List<String> hallados) {
        if (f.isDirectory()) {
            File[] h = f.listFiles();
            if (h != null) for (File x : h) buscar(x, hallados);
            return;
        }
        if (!f.isFile() || f.length() > 64L * 1024 * 1024) return;
        try {
            byte[] b = new byte[(int) f.length()];
            try (FileInputStream in = new FileInputStream(f)) {
                int n = 0;
                while (n < b.length) {
                    int k = in.read(b, n, b.length - n);
                    if (k < 0) break;
                    n += k;
                }
            }
            for (java.nio.charset.Charset cs : new java.nio.charset.Charset[]{StandardCharsets.UTF_8, StandardCharsets.UTF_16LE, StandardCharsets.UTF_16BE}) {
                if (contiene(b, MARCA.getBytes(cs))) {
                    hallados.add(f.getPath() + " (" + cs.name() + ")");
                    break;
                }
            }
        } catch (Exception ignored) {
        }
    }

    private static boolean contiene(byte[] h, byte[] n) {
        outer:
        for (int i = 0; i <= h.length - n.length; i++) {
            for (int j = 0; j < n.length; j++) if (h[i + j] != n[j]) continue outer;
            return true;
        }
        return false;
    }
}
