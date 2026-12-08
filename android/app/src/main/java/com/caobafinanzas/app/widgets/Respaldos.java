package com.caobafinanzas.app.widgets;

import android.content.Context;

import java.io.File;

/**
 * Archivos temporales de respaldo y Excel (cache/respaldos). Existen solo para entregarlos a la hoja de compartir de
 * Android: el intent no avisa cuándo la otra app terminó de leerlos, así que se borran los que tienen más de
 * EDAD_MAX al abrir o volver a la app y antes de crear uno nuevo.
 */
public final class Respaldos {
    public static final long EDAD_MAX = 10 * 60 * 1000L;

    private Respaldos() {}

    public static File carpeta(Context ctx) {
        return new File(ctx.getCacheDir(), "respaldos");
    }

    /** Borra los archivos con más de edadMax; devuelve cuántos borró. */
    public static int limpiar(Context ctx, long ahora, long edadMax) {
        File[] fs = carpeta(ctx).listFiles();
        if (fs == null) return 0;
        int n = 0;
        for (File f : fs) {
            if (f.isFile() && ahora - f.lastModified() > edadMax && f.delete()) n++;
        }
        return n;
    }

    public static int limpiar(Context ctx) {
        return limpiar(ctx, System.currentTimeMillis(), EDAD_MAX);
    }
}
