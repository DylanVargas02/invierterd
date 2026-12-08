package com.caobafinanzas.app.boveda;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertTrue;

import android.util.Log;
import android.webkit.WebView;

import androidx.test.core.app.ActivityScenario;
import androidx.test.ext.junit.runners.AndroidJUnit4;

import com.caobafinanzas.app.MainActivity;

import org.junit.Test;
import org.junit.runner.RunWith;

import java.util.concurrent.atomic.AtomicReference;

/**
 * Controles de acceso de la lectura inicial: la WebView solo ejecuta el script de datos en documentos del origen de la
 * app (https://localhost). Un iframe con otro origen (data:, opaco) no lo recibe, y navegar a un sitio externo no sale
 * de la app (Capacitor lo manda al navegador del sistema).
 */
@RunWith(AndroidJUnit4.class)
public class InyeccionTest {

    private static WebView abrir(ActivityScenario<MainActivity> s) throws Exception {
        AtomicReference<WebView> w = new AtomicReference<>();
        s.onActivity(a -> w.set(a.getBridge().getWebView()));
        WebView wv = w.get();
        assertTrue("la app no cargó", Web.esperar(wv, "typeof window.CAOBA_BOVEDA==='function'", 30000));
        return wv;
    }

    @Test
    public void soloElOrigenDeLaAppRecibeLosDatos() throws Exception {
        try (ActivityScenario<MainActivity> s = ActivityScenario.launch(MainActivity.class)) {
            WebView wv = abrir(s);
            assertTrue(Web.url(wv).startsWith("https://localhost"));
            String modo = Web.js(wv, "window.CAOBA_BOVEDA()");
            Log.i("CaobaPrueba", "modo de la bóveda: " + modo);
            if (!Web.bovedaSoportada()) {
                // WebView antigua: no se inyecta nada y la app sigue como antes
                assertEquals("local", modo);
                assertEquals("undefined", Web.js(wv, "typeof window.__caobaBoveda"));
                return;
            }
            assertTrue("la página principal no recibió la bóveda (modo " + modo + ")", "boveda".equals(modo) || "migrar".equals(modo) || "migrando".equals(modo));
            assertEquals("la variable global debe borrarse al arrancar", "undefined", Web.js(wv, "typeof window.__caobaBoveda"));
        }
    }

    @Test
    public void iframeDeOtroOrigenNoRecibeLosDatos() throws Exception {
        try (ActivityScenario<MainActivity> s = ActivityScenario.launch(MainActivity.class)) {
            WebView wv = abrir(s);
            if (!Web.bovedaSoportada()) return;
            // data: tiene origen opaco: la WebView no debe ejecutar ahí el script de datos
            Web.js(wv, "window.__r=null;addEventListener('message',e=>{if(e.data&&e.data.k==='data')window.__r=e.data.t});"
                    + "var f1=document.createElement('iframe');f1.src='data:text/html,<script>parent.postMessage({k:\"data\",t:typeof window.__caobaBoveda},\"*\")<\\/script>';document.body.appendChild(f1);'ok'");
            assertTrue("el iframe no respondió", Web.esperar(wv, "window.__r!==null", 15000));
            String data = Web.js(wv, "window.__r");
            Log.i("CaobaPrueba", "iframe data: " + data);
            assertEquals("un iframe de otro origen no debe recibir los datos", "undefined", data);
        }
    }

    @Test
    public void navegarAfueraNoSaleDeLaApp() throws Exception {
        try (ActivityScenario<MainActivity> s = ActivityScenario.launch(MainActivity.class)) {
            WebView wv = abrir(s);
            Web.js(wv, "location.href='https://example.org/';'ok'");
            Thread.sleep(4000);
            String u = Web.url(wv);
            Log.i("CaobaPrueba", "URL después de navegar afuera: " + u);
            assertTrue("la WebView salió del origen de la app: " + u, u != null && u.startsWith("https://localhost"));
        }
    }
}
