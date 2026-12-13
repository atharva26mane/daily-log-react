package com.atharva.dailylog.next;

import android.content.ContentResolver;
import android.content.ContentUris;
import android.content.ContentValues;
import android.database.Cursor;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.provider.MediaStore;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;

/**
 * Weekly backups on the phone (ask E #9, the owner chose the phone over Google Drive).
 * Android 10+: Downloads/Daily Log Next (kept if the app is removed; no permission needed for the app's own files).
 * Older Android: the app's own Downloads folder. Only files named daily-log-weekly-*.json are listed, read or removed.
 * Which ones to keep (the last 4) is decided on the web side (src/lib/backup/weekly.ts).
 */
@CapacitorPlugin(name = "PhoneBackup")
public class PhoneBackupPlugin extends Plugin {
    static final String FOLDER = "Daily Log Next";
    static final String PREFIX = "daily-log-weekly-";

    static boolean okName(String n) {
        return n != null && n.startsWith(PREFIX) && n.endsWith(".json") && !n.contains("/") && !n.contains("..");
    }

    private boolean modern() {
        return Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q;
    }

    private String relPath() {
        return Environment.DIRECTORY_DOWNLOADS + "/" + FOLDER + "/";
    }

    private File oldDir() {
        File d = new File(getContext().getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS), "backups");
        if (!d.exists()) d.mkdirs();
        return d;
    }

    /** MediaStore id of the app's file with this name, or -1. */
    private long findId(String name) {
        ContentResolver r = getContext().getContentResolver();
        Uri u = MediaStore.Downloads.EXTERNAL_CONTENT_URI;
        String sel = MediaStore.MediaColumns.RELATIVE_PATH + "=? AND " + MediaStore.MediaColumns.DISPLAY_NAME + "=?";
        try (Cursor c = r.query(u, new String[] { MediaStore.MediaColumns._ID }, sel, new String[] { relPath(), name }, null)) {
            if (c != null && c.moveToFirst()) return c.getLong(0);
        }
        return -1;
    }

    @PluginMethod
    public void save(PluginCall call) {
        String name = call.getString("name", "");
        String text = call.getString("text", "");
        if (!okName(name)) {
            call.reject("bad name");
            return;
        }
        byte[] bytes = text.getBytes(StandardCharsets.UTF_8);
        try {
            if (modern()) {
                ContentResolver r = getContext().getContentResolver();
                long old = findId(name);
                if (old >= 0) r.delete(ContentUris.withAppendedId(MediaStore.Downloads.EXTERNAL_CONTENT_URI, old), null, null);
                ContentValues v = new ContentValues();
                v.put(MediaStore.MediaColumns.DISPLAY_NAME, name);
                v.put(MediaStore.MediaColumns.MIME_TYPE, "application/json");
                v.put(MediaStore.MediaColumns.RELATIVE_PATH, relPath());
                v.put(MediaStore.MediaColumns.IS_PENDING, 1);
                Uri u = r.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, v);
                if (u == null) throw new Exception("no file");
                try (OutputStream o = r.openOutputStream(u)) {
                    if (o == null) throw new Exception("no stream");
                    o.write(bytes);
                }
                ContentValues done = new ContentValues();
                done.put(MediaStore.MediaColumns.IS_PENDING, 0);
                r.update(u, done, null, null);
            } else {
                try (FileOutputStream o = new FileOutputStream(new File(oldDir(), name))) {
                    o.write(bytes);
                }
            }
            call.resolve();
        } catch (Exception e) {
            call.reject("save failed: " + e.getMessage());
        }
    }

    @PluginMethod
    public void list(PluginCall call) {
        JSArray out = new JSArray();
        try {
            if (modern()) {
                ContentResolver r = getContext().getContentResolver();
                String sel = MediaStore.MediaColumns.RELATIVE_PATH + "=?";
                String[] cols = { MediaStore.MediaColumns.DISPLAY_NAME, MediaStore.MediaColumns.DATE_MODIFIED, MediaStore.MediaColumns.SIZE };
                try (Cursor c = r.query(MediaStore.Downloads.EXTERNAL_CONTENT_URI, cols, sel, new String[] { relPath() }, null)) {
                    while (c != null && c.moveToNext()) {
                        String n = c.getString(0);
                        if (!okName(n)) continue;
                        JSObject o = new JSObject();
                        o.put("name", n);
                        o.put("at", c.getLong(1) * 1000L);
                        o.put("size", c.getLong(2));
                        out.put(o);
                    }
                }
            } else {
                File[] fs = oldDir().listFiles();
                if (fs != null) for (File f : fs) {
                    if (!okName(f.getName())) continue;
                    JSObject o = new JSObject();
                    o.put("name", f.getName());
                    o.put("at", f.lastModified());
                    o.put("size", f.length());
                    out.put(o);
                }
            }
            JSObject res = new JSObject();
            res.put("files", out);
            call.resolve(res);
        } catch (Exception e) {
            call.reject("list failed: " + e.getMessage());
        }
    }

    @PluginMethod
    public void read(PluginCall call) {
        String name = call.getString("name", "");
        if (!okName(name)) {
            call.reject("bad name");
            return;
        }
        try {
            InputStream in;
            if (modern()) {
                long id = findId(name);
                if (id < 0) throw new Exception("not found");
                in = getContext().getContentResolver().openInputStream(ContentUris.withAppendedId(MediaStore.Downloads.EXTERNAL_CONTENT_URI, id));
            } else {
                in = new FileInputStream(new File(oldDir(), name));
            }
            if (in == null) throw new Exception("no stream");
            ByteArrayOutputStream b = new ByteArrayOutputStream();
            try (InputStream i = in) {
                byte[] buf = new byte[8192];
                int n;
                while ((n = i.read(buf)) > 0) b.write(buf, 0, n);
            }
            JSObject res = new JSObject();
            res.put("text", new String(b.toByteArray(), StandardCharsets.UTF_8));
            call.resolve(res);
        } catch (Exception e) {
            call.reject("read failed: " + e.getMessage());
        }
    }

    @PluginMethod
    public void remove(PluginCall call) {
        String name = call.getString("name", "");
        if (!okName(name)) {
            call.reject("bad name");
            return;
        }
        try {
            if (modern()) {
                long id = findId(name);
                if (id >= 0) getContext().getContentResolver().delete(ContentUris.withAppendedId(MediaStore.Downloads.EXTERNAL_CONTENT_URI, id), null, null);
            } else {
                new File(oldDir(), name).delete();
            }
            call.resolve();
        } catch (Exception e) {
            call.reject("remove failed: " + e.getMessage());
        }
    }
}
