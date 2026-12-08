package com.caobafinanzas.app.widgets;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;

import android.content.Context;

import androidx.test.ext.junit.runners.AndroidJUnit4;
import androidx.test.platform.app.InstrumentationRegistry;

import org.junit.Test;
import org.junit.runner.RunWith;

import java.io.File;
import java.io.FileOutputStream;

/** Los respaldos temporales (cache/respaldos) se borran pasados 10 minutos; los recientes se dejan para la otra app. */
@RunWith(AndroidJUnit4.class)
public class RespaldosTest {
    @Test
    public void borraLosViejosYDejaLosRecientes() throws Exception {
        Context ctx = InstrumentationRegistry.getInstrumentation().getTargetContext();
        File d = Respaldos.carpeta(ctx);
        d.mkdirs();
        File viejo = new File(d, "caoba-respaldo-viejo.json"), nuevo = new File(d, "caoba-respaldo-nuevo.json");
        for (File f : new File[]{viejo, nuevo}) try (FileOutputStream o = new FileOutputStream(f)) {
            o.write("{\"prueba\":true}".getBytes());
        }
        long ahora = System.currentTimeMillis();
        assertTrue(viejo.setLastModified(ahora - 11 * 60 * 1000L));
        assertEquals(1, Respaldos.limpiar(ctx, ahora, Respaldos.EDAD_MAX));
        assertFalse(viejo.exists());
        assertTrue(nuevo.exists());
        assertEquals(1, Respaldos.limpiar(ctx, ahora + 11 * 60 * 1000L, Respaldos.EDAD_MAX));
        assertFalse(nuevo.exists());
    }
}
