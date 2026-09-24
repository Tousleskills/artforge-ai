package com.local.elorngenerator;

import android.Manifest;
import android.content.ContentValues;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.provider.MediaStore;
import android.util.Base64;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.PermissionState;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;

import java.io.File;
import java.io.FileOutputStream;
import java.io.OutputStream;

// Enregistre une image PNG dans le vrai dossier public "Telechargements" de
// l'appareil, sans passer par une feuille de partage. Sur Android 10+ (API 29+)
// on utilise la collection MediaStore.Downloads (aucune permission requise pour
// un fichier cree par l'app elle-meme) ; en dessous, on ecrit directement dans
// le dossier public via l'API fichier classique, ce qui necessite la permission
// WRITE_EXTERNAL_STORAGE (limitee a maxSdkVersion 28 dans le manifest).
@CapacitorPlugin(
    name = "Downloads",
    permissions = {
        @Permission(strings = { Manifest.permission.WRITE_EXTERNAL_STORAGE }, alias = "storage")
    }
)
public class DownloadsPlugin extends Plugin {

    // Ne garde que le nom de fichier final (aucun separateur de chemin), pour
    // qu'un "fileName" du style "../../autre-dossier/x.png" ne puisse pas
    // faire ecrire saveLegacy() en dehors du dossier public Telechargements.
    private static String sanitizeFileName(String fileName) {
        String name = new File(fileName == null ? "artwork.png" : fileName).getName();
        return name.isEmpty() ? "artwork.png" : name;
    }

    @PluginMethod
    public void saveToDownloads(PluginCall call) {
        String data = call.getString("data");
        String fileName = sanitizeFileName(call.getString("fileName", "artwork.png"));
        if (data == null) {
            call.reject("Donnees d'image manquantes.");
            return;
        }

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            saveViaMediaStore(call, data, fileName);
        } else {
            if (getPermissionState("storage") != PermissionState.GRANTED) {
                requestPermissionForAlias("storage", call, "legacySaveCallback");
            } else {
                saveLegacy(call, data, fileName);
            }
        }
    }

    @PermissionCallback
    private void legacySaveCallback(PluginCall call) {
        String data = call.getString("data");
        String fileName = sanitizeFileName(call.getString("fileName", "artwork.png"));
        if (getPermissionState("storage") == PermissionState.GRANTED) {
            saveLegacy(call, data, fileName);
        } else {
            call.reject("Permission de stockage refusee.");
        }
    }

    private void saveViaMediaStore(PluginCall call, String base64, String fileName) {
        try {
            byte[] bytes = Base64.decode(base64, Base64.DEFAULT);

            ContentValues values = new ContentValues();
            values.put(MediaStore.Downloads.DISPLAY_NAME, fileName);
            values.put(MediaStore.Downloads.MIME_TYPE, "image/png");
            values.put(MediaStore.Downloads.IS_PENDING, 1);

            Uri item = getContext().getContentResolver().insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values);
            if (item == null) {
                call.reject("Impossible de creer le fichier dans Telechargements.");
                return;
            }

            try (OutputStream out = getContext().getContentResolver().openOutputStream(item)) {
                if (out == null) throw new java.io.IOException("Flux d'ecriture indisponible.");
                out.write(bytes);
            }

            values.clear();
            values.put(MediaStore.Downloads.IS_PENDING, 0);
            getContext().getContentResolver().update(item, values, null, null);

            JSObject ret = new JSObject();
            ret.put("uri", item.toString());
            call.resolve(ret);
        } catch (Exception e) {
            call.reject("Echec de l'enregistrement : " + e.getMessage(), e);
        }
    }

    // Comme MediaStore sur Android 10+, ne jamais ecraser un fichier existant :
    // "artwork.png" devient "artwork (1).png", "artwork (2).png"...
    private static File uniqueFile(File dir, String fileName) {
        File file = new File(dir, fileName);
        int dot = fileName.lastIndexOf('.');
        String base = dot > 0 ? fileName.substring(0, dot) : fileName;
        String ext = dot > 0 ? fileName.substring(dot) : "";
        for (int i = 1; file.exists(); i++) {
            file = new File(dir, base + " (" + i + ")" + ext);
        }
        return file;
    }

    private void saveLegacy(PluginCall call, String base64, String fileName) {
        try {
            byte[] bytes = Base64.decode(base64, Base64.DEFAULT);
            File downloadsDir = Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS);
            if (!downloadsDir.exists()) downloadsDir.mkdirs();
            File file = uniqueFile(downloadsDir, fileName);
            try (FileOutputStream out = new FileOutputStream(file)) {
                out.write(bytes);
            }
            JSObject ret = new JSObject();
            ret.put("uri", Uri.fromFile(file).toString());
            call.resolve(ret);
        } catch (Exception e) {
            call.reject("Echec de l'enregistrement : " + e.getMessage(), e);
        }
    }
}
