package com.caobafinanzas.app.boveda;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertNotNull;
import static org.junit.Assert.assertNull;
import static org.junit.Assert.assertTrue;
import static org.junit.Assert.fail;

import android.content.Context;

import androidx.test.ext.junit.runners.AndroidJUnit4;
import androidx.test.platform.app.InstrumentationRegistry;

import org.junit.After;
import org.junit.Before;
import org.junit.Test;
import org.junit.runner.RunWith;

import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.RandomAccessFile;
import java.nio.charset.StandardCharsets;
import java.util.Arrays;

/** Cifrado de la bóveda con el Android Keystore real del emulador (carpeta y llave de prueba, separadas de las de la app). */
@RunWith(AndroidJUnit4.class)
public class BovedaTest {
    private static final String K = "alcancia.v1", A = "alcancia.v1.auth";
    private static final String MARCA = "MarcadorSecretoCaoba-Z9-777777";
    private File dir;
    private CaobaVault v;

    @Before
    public void antes() throws Exception {
        Context ctx = InstrumentationRegistry.getInstrumentation().getTargetContext();
        dir = new File(ctx.getCacheDir(), "boveda-prueba-" + System.nanoTime());
        v = new CaobaVault(dir, "caoba_boveda_prueba");
        v.borrarLlave();
    }

    @After
    public void despues() throws Exception {
        borrar(dir);
        v.borrarLlave();
    }

    private static void borrar(File f) {
        File[] h = f.listFiles();
        if (h != null) for (File x : h) borrar(x);
        f.delete();
    }

    private static byte[] leer(File f) throws Exception {
        byte[] b = new byte[(int) f.length()];
        try (FileInputStream in = new FileInputStream(f)) {
            int n = 0;
            while (n < b.length) n += in.read(b, n, b.length - n);
        }
        return b;
    }

    private static boolean contiene(byte[] h, byte[] n) {
        outer:
        for (int i = 0; i <= h.length - n.length; i++) {
            for (int j = 0; j < n.length; j++) if (h[i + j] != n[j]) continue outer;
            return true;
        }
        return false;
    }

    private File ranura(String clave, boolean b) {
        return new File(dir, CaobaVault.sha256(clave).substring(0, 24) + (b ? ".b" : ".a"));
    }

    private static void danar(File f) throws Exception {
        try (RandomAccessFile r = new RandomAccessFile(f, "rw")) {
            long p = r.length() - 5;
            r.seek(p);
            int x = r.read();
            r.seek(p);
            r.write(x ^ 0x5A);
        }
    }

    @Test
    public void idaYVueltaConSecuencia() throws Exception {
        assertEquals(0, v.guardar(K, "{\"a\":1}"));
        assertEquals(1, v.guardar(K, "{\"a\":2}"));
        CaobaVault.Lectura l = v.leer(K);
        assertEquals("{\"a\":2}", l.valor);
        assertEquals(1, l.seq);
        assertFalse(l.anterior);
        assertFalse(l.corrupto);
        assertTrue(ranura(K, false).exists() && ranura(K, true).exists());
    }

    @Test
    public void sinTextoPlanoEnLosArchivos() throws Exception {
        v.guardar(K, "{\"cuenta\":\"" + MARCA + "\"}");
        v.guardar(A, "{\"refresh_token\":\"" + MARCA + "\"}");
        for (File f : dir.listFiles()) {
            if (f.isFile()) {
                byte[] b = leer(f);
                assertFalse("texto plano en " + f.getName(), contiene(b, MARCA.getBytes(StandardCharsets.UTF_8)));
                assertFalse("texto plano UTF-16 en " + f.getName(), contiene(b, MARCA.getBytes(StandardCharsets.UTF_16LE)));
            }
        }
    }

    @Test
    public void ivDistintoEnCadaEscritura() throws Exception {
        v.guardar(K, "igual");
        v.guardar(K, "igual");
        byte[] a = leer(ranura(K, false)), b = leer(ranura(K, true));
        int cab = 4 + 8 + 2 + K.length();
        assertFalse("IV repetido", Arrays.equals(Arrays.copyOfRange(a, cab, cab + 12), Arrays.copyOfRange(b, cab, cab + 12)));
    }

    @Test
    public void ranuraDeOtraClaveNoDescifra() throws Exception {
        v.guardar(K, "estado");
        v.guardar(A, "sesion");
        // Se copia la ranura del estado encima de la de la sesión: el nombre y el AAD no coinciden
        try (FileInputStream in = new FileInputStream(ranura(K, true)); FileOutputStream out = new FileOutputStream(ranura(A, true))) {
            byte[] buf = new byte[4096];
            int n;
            while ((n = in.read(buf)) > 0) out.write(buf, 0, n);
        }
        CaobaVault.Lectura l = v.leer(A);
        assertTrue(l.corrupto);
        assertNull(l.valor);
    }

    @Test
    public void secuenciaAlteradaNoDescifra() throws Exception {
        v.guardar(K, "estado");
        try (RandomAccessFile r = new RandomAccessFile(ranura(K, true), "rw")) {
            r.seek(4 + 7);
            r.write(9);
        }
        assertTrue(v.leer(K).corrupto);
    }

    @Test
    public void ranuraNuevaDanadaUsaLaAnterior() throws Exception {
        v.guardar(K, "version-1");
        v.guardar(K, "version-2");          // la más nueva quedó en .a
        danar(ranura(K, false));
        CaobaVault.Lectura l = v.leer(K);
        assertEquals("version-1", l.valor);
        assertTrue(l.anterior);
        assertTrue("copia en cuarentena", v.enCuarentena() >= 1);
        // La siguiente escritura reemplaza la ranura dañada y todo vuelve a la normalidad
        v.guardar(K, "version-3");
        CaobaVault.Lectura l2 = v.leer(K);
        assertEquals("version-3", l2.valor);
        assertFalse(l2.anterior);
    }

    @Test
    public void ambasRanurasDanadasVanACuarentena() throws Exception {
        v.guardar(K, "version-1");
        v.guardar(K, "version-2");
        danar(ranura(K, false));
        danar(ranura(K, true));
        CaobaVault.Lectura l = v.leer(K);
        assertTrue(l.corrupto);
        assertNull(l.valor);
        int q = v.enCuarentena();
        assertEquals(2, q);
        v.leer(K);
        assertEquals("la misma copia no se duplica", q, v.enCuarentena());
        // Las ranuras dañadas no se borran al leer: siguen ahí hasta que la persona guarde datos nuevos
        assertTrue(ranura(K, false).exists() && ranura(K, true).exists());
        v.guardar(K, "nuevo");
        assertEquals("nuevo", v.leer(K).valor);
        assertFalse(v.leer(K).corrupto);
        assertEquals(2, v.enCuarentena());
    }

    @Test
    public void llavePerdidaNoDevuelveDatosFalsos() throws Exception {
        v.guardar(K, "estado");
        v.borrarLlave();
        CaobaVault.Lectura l = v.leer(K);
        assertTrue(l.corrupto);
        assertNull(l.valor);
        assertTrue(v.enCuarentena() >= 1);
    }

    @Test
    public void soloClavesPermitidas() throws Exception {
        assertTrue(CaobaVault.permitida("alcancia.v1"));
        assertTrue(CaobaVault.permitida("alcancia.v1.auth"));
        assertTrue(CaobaVault.permitida("alcancia.v1.auth-code-verifier"));
        assertTrue(CaobaVault.permitida("alcancia.v1.correos"));
        assertFalse(CaobaVault.permitida("alcancia.v1.ced"));
        assertFalse(CaobaVault.permitida("alcancia.v1.view"));
        assertFalse(CaobaVault.permitida("otra"));
        assertFalse(CaobaVault.permitida(null));
        try {
            v.guardar("alcancia.v1.ced", "00112345678");
            fail("debió rechazar la cédula");
        } catch (IllegalArgumentException esperado) {
            // bien
        }
        assertTrue(v.clavesPresentes().isEmpty());
    }

    @Test
    public void marcaYClavesPresentes() throws Exception {
        assertFalse(v.migrado());
        v.guardar(K, "x");
        v.guardar(A, "y");
        v.marcarMigrado();
        assertTrue(v.migrado());
        assertTrue(v.clavesPresentes().contains(K) && v.clavesPresentes().contains(A));
        v.borrar(A);
        assertNull(v.leer(A).valor);
        assertFalse(v.leer(A).corrupto);
        assertNotNull(v.leer(K).valor);
    }
}
