package com.atharva.dailylog.next;

import android.content.ContentResolver;
import android.content.ContentValues;
import android.content.Intent;
import android.media.MediaScannerConnection;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.provider.MediaStore;
import android.util.Base64;
import androidx.core.content.FileProvider;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;
import java.io.FileOutputStream;
import java.io.OutputStream;

/**
 * "Share today" picture (ask "Simpler screens and More tab", part 7). The page draws the PNG and sends it here as
 * base64. share(): a file in the app's cache, offered to other apps (WhatsApp, Instagram story, ...) through
 * Android's share sheet. save(): into the phone's gallery, Pictures/Daily Log Next (no permission needed on
 * Android 10+; older phones use the app's own Pictures folder and the media scanner). Only names
 * daily-log-today-*.png are accepted.
 */
@CapacitorPlugin(name = "SharePicture")
public class SharePicturePlugin extends Plugin {
    static final String FOLDER = "Daily Log Next";

    static boolean okName(String n) {
        return n != null && n.startsWith("daily-log-today-") && n.endsWith(".png") && !n.contains("/") && !n.contains("..");
    }

    private byte[] bytes(PluginCall call) {
        String b64 = call.getString("base64", "");
        int comma = b64.indexOf(',');
        if (b64.startsWith("data:") && comma > 0) b64 = b64.substring(comma + 1);
        return Base64.decode(b64, Base64.DEFAULT);
    }

    @PluginMethod
    public void share(PluginCall call) {
        String name = call.getString("name", "");
        if (!okName(name)) {
            call.reject("bad name");
            return;
        }
        try {
            byte[] png = bytes(call);
            Uri uri;
            try {
                File dir = new File(getContext().getCacheDir(), "share");
                if (!dir.exists()) dir.mkdirs();
                File f = new File(dir, name);
                try (FileOutputStream o = new FileOutputStream(f)) {
                    o.write(png);
                }
                uri = FileProvider.getUriForFile(getContext(), getContext().getPackageName() + ".fileprovider", f);
            } catch (Exception noProvider) {
                // no file provider for the cache folder: share the copy saved in the gallery instead
                uri = saveImage(name, png);
            }
            Intent send = new Intent(Intent.ACTION_SEND);
            send.setType("image/png");
            send.putExtra(Intent.EXTRA_STREAM, uri);
            String text = call.getString("text", "");
            if (text != null && !text.isEmpty()) send.putExtra(Intent.EXTRA_TEXT, text);
            send.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            Intent chooser = Intent.createChooser(send, call.getString("title", "Share today"));
            chooser.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            getActivity().startActivity(chooser);
            call.resolve();
        } catch (Exception e) {
            call.reject("share failed: " + e.getMessage());
        }
    }

    @PluginMethod
    public void save(PluginCall call) {
        String name = call.getString("name", "");
        if (!okName(name)) {
            call.reject("bad name");
            return;
        }
        try {
            Uri u = saveImage(name, bytes(call));
            JSObject r = new JSObject();
            r.put("uri", u == null ? "" : u.toString());
            call.resolve(r);
        } catch (Exception e) {
            call.reject("save failed: " + e.getMessage());
        }
    }

    private Uri saveImage(String name, byte[] png) throws Exception {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            ContentResolver r = getContext().getContentResolver();
            ContentValues v = new ContentValues();
            v.put(MediaStore.MediaColumns.DISPLAY_NAME, name);
            v.put(MediaStore.MediaColumns.MIME_TYPE, "image/png");
            v.put(MediaStore.MediaColumns.RELATIVE_PATH, Environment.DIRECTORY_PICTURES + "/" + FOLDER);
            v.put(MediaStore.MediaColumns.IS_PENDING, 1);
            Uri u = r.insert(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, v);
            if (u == null) throw new Exception("no gallery");
            try (OutputStream o = r.openOutputStream(u)) {
                if (o == null) throw new Exception("cannot write");
                o.write(png);
            }
            v.clear();
            v.put(MediaStore.MediaColumns.IS_PENDING, 0);
            r.update(u, v, null, null);
            return u;
        }
        File dir = new File(getContext().getExternalFilesDir(Environment.DIRECTORY_PICTURES), FOLDER);
        if (!dir.exists()) dir.mkdirs();
        File f = new File(dir, name);
        try (FileOutputStream o = new FileOutputStream(f)) {
            o.write(png);
        }
        MediaScannerConnection.scanFile(getContext(), new String[] { f.getAbsolutePath() }, new String[] { "image/png" }, null);
        return Uri.fromFile(f);
    }
}
