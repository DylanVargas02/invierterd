package com.caobafinanzas.app.boveda;

import android.content.Context;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.util.AtomicFile;

import java.io.ByteArrayOutputStream;
import java.io.DataInputStream;
import java.io.DataOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.security.KeyStore;
import java.security.MessageDigest;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.regex.Pattern;

import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;

/**
 * Bóveda local cifrada de Caoba (solo Android).
 *
 * - Llave AES-256-GCM generada dentro del Android Keystore: no se puede exportar ni llega a JavaScript.
 * - Los datos cifrados viven en noBackupFilesDir/boveda, separados de la llave.
 * - Dos ranuras por clave (.a / .b) escritas con AtomicFile: se escribe la ranura que NO tiene la versión vigente,
 *   se relee y se compara el SHA-256; la otra ranura conserva la versión anterior.
 * - AAD = "CBV1" | secuencia | clave: una ranura copiada a otra clave, o con la secuencia alterada, no descifra.
 * - Si ninguna ranura descifra, se copian a cuarentena (nunca se sobrescriben) y se informa «corrupto».
 * - Solo se aceptan las claves de la lista cerrada CLAVES.
 */
public final class CaobaVault {
    public static final String ALIAS = "caoba_boveda_v1";
    /** Estado financiero, sesión de Supabase (y sus variantes de supabase-js) y correos recordados. */
    public static final Pattern CLAVES = Pattern.compile("^alcancia\\.v1(\\.auth(-[a-z-]{1,40})?|\\.correos)?$");
    public static final int MAX_BYTES = 16 * 1024 * 1024;
    private static final byte[] MAGIA = {'C', 'B', 'V', '1'};
    private static final int IV = 12, TAG_BITS = 128;

    private static CaobaVault defecto;

    private final File dir;
    private final String alias;

    public CaobaVault(File dir, String alias) {
        this.dir = dir;
        this.alias = alias;
    }

    public static synchronized CaobaVault defecto(Context ctx) {
        if (defecto == null) defecto = new CaobaVault(new File(ctx.getNoBackupFilesDir(), "boveda"), ALIAS);
        return defecto;
    }

    /** Resultado de una lectura. valor == null y corrupto == false: la clave no existe. */
    public static final class Lectura {
        public final String valor;
        public final long seq;
        public final boolean anterior;
        public final boolean corrupto;

        Lectura(String valor, long seq, boolean anterior, boolean corrupto) {
            this.valor = valor;
            this.seq = seq;
            this.anterior = anterior;
            this.corrupto = corrupto;
        }
    }

    public static boolean permitida(String clave) {
        return clave != null && CLAVES.matcher(clave).matches();
    }

    public static String sha256(String s) {
        try {
            byte[] h = MessageDigest.getInstance("SHA-256").digest(s.getBytes(StandardCharsets.UTF_8));
            StringBuilder b = new StringBuilder(64);
            for (byte x : h) b.append(String.format(Locale.US, "%02x", x));
            return b.toString();
        } catch (Exception e) {
            throw new IllegalStateException(e);
        }
    }

    // ---------- Llave ----------

    private SecretKey llave() throws Exception {
        KeyStore ks = KeyStore.getInstance("AndroidKeyStore");
        ks.load(null);
        if (ks.containsAlias(alias)) {
            return ((KeyStore.SecretKeyEntry) ks.getEntry(alias, null)).getSecretKey();
        }
        KeyGenerator kg = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore");
        kg.init(new KeyGenParameterSpec.Builder(alias, KeyProperties.PURPOSE_ENCRYPT | KeyProperties.PURPOSE_DECRYPT)
                .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
                .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
                .setKeySize(256)
                .build());
        return kg.generateKey();
    }

    /** Solo para pruebas: borra la llave de este alias. */
    public void borrarLlave() throws Exception {
        KeyStore ks = KeyStore.getInstance("AndroidKeyStore");
        ks.load(null);
        if (ks.containsAlias(alias)) ks.deleteEntry(alias);
    }

    // ---------- Archivos ----------

    private File ranura(String clave, boolean b) {
        return new File(dir, sha256(clave).substring(0, 24) + (b ? ".b" : ".a"));
    }

    private File marca() {
        return new File(dir, "migrado");
    }

    private static byte[] aad(long seq, String clave) throws IOException {
        ByteArrayOutputStream o = new ByteArrayOutputStream();
        DataOutputStream d = new DataOutputStream(o);
        d.write(MAGIA);
        d.writeLong(seq);
        d.write(clave.getBytes(StandardCharsets.UTF_8));
        return o.toByteArray();
    }

    private byte[] cifrar(String clave, long seq, String valor) throws Exception {
        Cipher c = Cipher.getInstance("AES/GCM/NoPadding");
        c.init(Cipher.ENCRYPT_MODE, llave());
        c.updateAAD(aad(seq, clave));
        byte[] iv = c.getIV();
        byte[] enc = c.doFinal(valor.getBytes(StandardCharsets.UTF_8));
        byte[] nombre = clave.getBytes(StandardCharsets.UTF_8);
        ByteArrayOutputStream o = new ByteArrayOutputStream(enc.length + 64);
        DataOutputStream d = new DataOutputStream(o);
        d.write(MAGIA);
        d.writeLong(seq);
        d.writeShort(nombre.length);
        d.write(nombre);
        d.write(iv);
        d.write(enc);
        return o.toByteArray();
    }

    /** Descifra una ranura; null si no existe o no descifra. Devuelve {seq, valor}. */
    private Object[] descifrar(String clave, File f) {
        if (!f.exists()) return null;
        try {
            byte[] todo = new AtomicFile(f).readFully();
            DataInputStream d = new DataInputStream(new java.io.ByteArrayInputStream(todo));
            byte[] m = new byte[4];
            d.readFully(m);
            if (!java.util.Arrays.equals(m, MAGIA)) return null;
            long seq = d.readLong();
            int n = d.readUnsignedShort();
            byte[] nombre = new byte[n];
            d.readFully(nombre);
            if (!clave.equals(new String(nombre, StandardCharsets.UTF_8))) return null;
            byte[] iv = new byte[IV];
            d.readFully(iv);
            int resto = todo.length - (4 + 8 + 2 + n + IV);
            byte[] enc = new byte[resto];
            d.readFully(enc);
            Cipher c = Cipher.getInstance("AES/GCM/NoPadding");
            c.init(Cipher.DECRYPT_MODE, llave(), new GCMParameterSpec(TAG_BITS, iv));
            c.updateAAD(aad(seq, clave));
            String v = new String(c.doFinal(enc), StandardCharsets.UTF_8);
            return new Object[]{seq, v};
        } catch (Exception e) {
            return null;
        }
    }

    private static void escribirAtomico(File f, byte[] datos) throws IOException {
        AtomicFile af = new AtomicFile(f);
        FileOutputStream out = af.startWrite();
        try {
            out.write(datos);
            af.finishWrite(out);
        } catch (IOException e) {
            af.failWrite(out);
            throw e;
        }
    }

    // ---------- Operaciones ----------

    /** Secuencia escrita en la cabecera (sin verificar). -1 si no se puede leer. */
    private static long seqCabecera(File f) {
        try (DataInputStream d = new DataInputStream(new FileInputStream(f))) {
            byte[] m = new byte[4];
            d.readFully(m);
            return java.util.Arrays.equals(m, MAGIA) ? d.readLong() : -1;
        } catch (Exception e) {
            return -1;
        }
    }

    public synchronized Lectura leer(String clave) {
        File a = ranura(clave, false), b = ranura(clave, true);
        boolean hayA = a.exists(), hayB = b.exists();
        if (!hayA && !hayB) return new Lectura(null, 0, false, false);
        Object[] ra = descifrar(clave, a), rb = descifrar(clave, b);
        boolean fallaA = hayA && ra == null, fallaB = hayB && rb == null;
        if (fallaA || fallaB) cuarentena(clave);
        Object[] mejor = ra == null ? rb : rb == null ? ra : ((long) ra[0] >= (long) rb[0] ? ra : rb);
        if (mejor == null) return new Lectura(null, 0, false, true);
        // Se usó la copia anterior si la ranura que falló decía ser más nueva que la que sí descifró
        long s = (long) mejor[0];
        boolean anterior = (fallaA && seqCabecera(a) > s) || (fallaB && seqCabecera(b) > s);
        return new Lectura((String) mejor[1], s, anterior, false);
    }

    /** Cifra y guarda; relee y compara el hash. Devuelve la secuencia nueva. */
    public synchronized long guardar(String clave, String valor) throws Exception {
        if (!permitida(clave)) throw new IllegalArgumentException("Clave no permitida");
        if (valor == null) throw new IllegalArgumentException("Valor vacío");
        if (valor.length() > MAX_BYTES) throw new IllegalArgumentException("Valor demasiado grande");
        if (!dir.exists() && !dir.mkdirs()) throw new IOException("Sin carpeta de bóveda");
        File a = ranura(clave, false), b = ranura(clave, true);
        Object[] ra = descifrar(clave, a), rb = descifrar(clave, b);
        long sa = ra == null ? -1 : (long) ra[0], sb = rb == null ? -1 : (long) rb[0];
        long seq = Math.max(sa, sb) + 1;
        // Se escribe la ranura que no tiene la versión vigente (si una no descifra, esa es la que se reemplaza)
        File destino = sa >= sb ? b : a;
        // Antes de reemplazar algo ilegible se guarda una copia en cuarentena (si ya estaba, no se duplica)
        if ((a.exists() && ra == null) || (b.exists() && rb == null)) cuarentena(clave);
        escribirAtomico(destino, cifrar(clave, seq, valor));
        // La otra ranura, si es ilegible, se retira para que no vuelva a confundirse con la vigente
        File otra = destino == a ? b : a;
        if (otra.exists() && (destino == a ? rb : ra) == null) new AtomicFile(otra).delete();
        Object[] check = descifrar(clave, destino);
        if (check == null || (long) check[0] != seq || !sha256((String) check[1]).equals(sha256(valor))) {
            throw new IOException("La verificación de la copia cifrada falló");
        }
        return seq;
    }

    public synchronized void borrar(String clave) {
        if (!permitida(clave)) return;
        new AtomicFile(ranura(clave, false)).delete();
        new AtomicFile(ranura(clave, true)).delete();
    }

    /** Lee todas las claves permitidas presentes. Las ilegibles quedan en corruptas (y en cuarentena). */
    public synchronized Map<String, Lectura> leerTodo() {
        Map<String, Lectura> r = new LinkedHashMap<>();
        for (String c : clavesPresentes()) r.put(c, leer(c));
        return r;
    }

    /** Nombres de clave guardados en las cabeceras (no cifradas) de las ranuras. */
    public synchronized List<String> clavesPresentes() {
        List<String> r = new ArrayList<>();
        File[] fs = dir.listFiles();
        if (fs == null) return r;
        for (File f : fs) {
            String n = f.getName();
            if (!(n.endsWith(".a") || n.endsWith(".b"))) continue;
            try (DataInputStream d = new DataInputStream(new FileInputStream(f))) {
                byte[] m = new byte[4];
                d.readFully(m);
                if (!java.util.Arrays.equals(m, MAGIA)) continue;
                d.readLong();
                byte[] nombre = new byte[d.readUnsignedShort()];
                d.readFully(nombre);
                String c = new String(nombre, StandardCharsets.UTF_8);
                if (permitida(c) && !r.contains(c) && ranura(c, n.endsWith(".b")).getName().equals(n)) r.add(c);
            } catch (Exception ignored) {
                // Cabecera ilegible: la ranura hermana (si existe) dirá la clave; si no, queda fuera
            }
        }
        return r;
    }

    public synchronized boolean migrado() {
        return marca().exists();
    }

    public synchronized void marcarMigrado() throws IOException {
        if (!dir.exists() && !dir.mkdirs()) throw new IOException("Sin carpeta de bóveda");
        escribirAtomico(marca(), "1".getBytes(StandardCharsets.UTF_8));
    }

    /** Copia las ranuras de una clave a cuarentena. El nombre lleva el hash del contenido: la misma copia no se duplica
     *  y nunca se sobrescribe una distinta. */
    public synchronized int cuarentena(String clave) {
        File q = new File(dir, "cuarentena");
        if (!q.exists() && !q.mkdirs()) return 0;
        int n = 0;
        for (boolean b : new boolean[]{false, true}) {
            File f = ranura(clave, b);
            if (!f.exists()) continue;
            try {
                byte[] datos = new AtomicFile(f).readFully();
                MessageDigest md = MessageDigest.getInstance("SHA-256");
                byte[] h = md.digest(datos);
                StringBuilder hx = new StringBuilder();
                for (int i = 0; i < 8; i++) hx.append(String.format(Locale.US, "%02x", h[i]));
                File dst = new File(q, hx + "-" + f.getName());
                if (dst.exists()) continue;
                try (FileOutputStream out = new FileOutputStream(dst)) {
                    out.write(datos);
                }
                n++;
            } catch (Exception ignored) {
            }
        }
        return n;
    }

    public synchronized int enCuarentena() {
        File[] fs = new File(dir, "cuarentena").listFiles();
        return fs == null ? 0 : fs.length;
    }

    public File carpeta() {
        return dir;
    }
}
