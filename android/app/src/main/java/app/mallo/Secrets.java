package app.mallo;

import android.content.Context;
import android.content.SharedPreferences;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.util.Base64;

import java.nio.charset.StandardCharsets;
import java.security.KeyStore;

import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;

/** 연결 열쇠 보관함. 잠그는 열쇠는 기기의 보안 저장소에만 있다. */
final class Secrets {
    private static final String NAME = "mallo.v1";
    private final SharedPreferences p;
    Secrets(Context c) { p = c.getSharedPreferences("secret", Context.MODE_PRIVATE); }

    private static synchronized SecretKey key() throws Exception {
        KeyStore ks = KeyStore.getInstance("AndroidKeyStore"); ks.load(null);
        if (ks.getKey(NAME, null) instanceof SecretKey k) return k;
        KeyGenerator g = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore");
        g.init(new KeyGenParameterSpec.Builder(NAME, KeyProperties.PURPOSE_ENCRYPT | KeyProperties.PURPOSE_DECRYPT).setBlockModes(KeyProperties.BLOCK_MODE_GCM).setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE).setKeySize(256).build());
        return g.generateKey();
    }
    void set(String k, String v) throws Exception {
        if (v == null) { p.edit().remove(k).commit(); return; }
        Cipher c = Cipher.getInstance("AES/GCM/NoPadding"); c.init(Cipher.ENCRYPT_MODE, key());
        c.updateAAD(k.getBytes(StandardCharsets.UTF_8));
        byte[] out = c.doFinal(v.getBytes(StandardCharsets.UTF_8));
        p.edit().putString(k, Base64.encodeToString(c.getIV(), Base64.NO_WRAP) + "." + Base64.encodeToString(out, Base64.NO_WRAP)).commit();
    }
    String get(String k) {
        String s = p.getString(k, null); if (s == null) return null;
        try {
            String[] x = s.split("\\.");
            Cipher c = Cipher.getInstance("AES/GCM/NoPadding"); c.init(Cipher.DECRYPT_MODE, key(), new GCMParameterSpec(128, Base64.decode(x[0], 0)));
            c.updateAAD(k.getBytes(StandardCharsets.UTF_8));
            return new String(c.doFinal(Base64.decode(x[1], 0)), StandardCharsets.UTF_8);
        } catch (Exception e) { return null; }
    }
}
