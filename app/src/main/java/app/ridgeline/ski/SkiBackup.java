package app.ridgeline.ski;

import android.content.Context;
import android.net.Uri;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.zip.ZipEntry;
import java.util.zip.ZipInputStream;
import java.util.zip.ZipOutputStream;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

final class SkiBackup {
    private static final String ENTRY = "ridgeline.json";
    private static final int LIMIT = 80 * 1024 * 1024;
    private SkiBackup() {}

    static void exportTo(Context context, Uri uri, Sessions sessions) throws IOException, JSONException {
        JSONArray entries = new JSONArray();
        JSONArray history = sessions.history();
        for (int i = 0; i < history.length(); i++) {
            JSONObject item = sessions.original(history.getJSONObject(i).getString("id"));
            if (item.has("id")) entries.put(item);
        }
        byte[] payload = new JSONObject().put("format", "ridgeline-backup-1")
            .put("settings", settings(context)).put("sessions", entries).toString().getBytes(StandardCharsets.UTF_8);
        if (payload.length > LIMIT) throw new IOException("Backup too large");
        try (var stream = context.getContentResolver().openOutputStream(uri, "wt")) {
            if (stream == null) throw new IOException("Cannot open destination");
            try (var zip = new ZipOutputStream(stream)) {
                zip.putNextEntry(new ZipEntry(ENTRY));
                zip.write(payload);
                zip.closeEntry();
            }
        }
    }

    static int[] importFrom(Context context, Uri uri, Sessions sessions) throws IOException, JSONException {
        JSONObject archive;
        try (var stream = context.getContentResolver().openInputStream(uri)) {
            if (stream == null) throw new IOException("Cannot open backup");
            try (var zip = new ZipInputStream(stream)) {
                ZipEntry entry = zip.getNextEntry();
                if (entry == null || entry.isDirectory() || !ENTRY.equals(entry.getName())) throw new IOException("Invalid archive");
                var bytes = new ByteArrayOutputStream();
                byte[] buffer = new byte[16384];
                for (int count; (count = zip.read(buffer)) != -1;) {
                    if (bytes.size() + count > LIMIT) throw new IOException("Backup too large");
                    bytes.write(buffer, 0, count);
                }
                if (zip.getNextEntry() != null) throw new IOException("Unexpected backup entry");
                archive = new JSONObject(bytes.toString("UTF-8"));
            }
        }
        if (!"ridgeline-backup-1".equals(archive.getString("format"))) throw new IOException("Unknown backup format");
        JSONArray entries = archive.getJSONArray("sessions");
        JSONObject preferences = normalize(archive.getJSONObject("settings"));
        for (int i = 0; i < entries.length(); i++) validateSession(entries.getJSONObject(i));
        int[] counts = sessions.merge(entries);
        saveSettings(context, preferences);
        return counts;
    }

    private static void validateSession(JSONObject entry) throws JSONException, IOException {
        JSONArray path = entry.getJSONArray("path");
        if (!entry.getString("id").matches("[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}")
            || entry.getLong("start") <= 0 || !entry.getString("status").equals("finished") || path.length() < 1)
            throw new IOException("Invalid session");
        for (String key : new String[]{"runs", "runOverride", "elapsed", "elapsedMillis", "skiTime", "ski",
            "descent", "maxSpeed", "maxSlope", "maxAlt", "total", "movingSkiTime"}) {
            if (entry.has(key) && !entry.isNull(key) && (!(entry.opt(key) instanceof Number number)
                || !Double.isFinite(number.doubleValue()))) throw new IOException("Invalid session metric");
        }
        if (entry.has("corrections")) Corrections.view(new JSONObject(entry.toString()));
        JSONArray edited = entry.optJSONArray("runRanges");
        if (entry.has("runRanges") && edited == null) throw new IOException("Invalid run edits");
        if (edited != null) Sessions.validateRanges(entry, edited);
        JSONArray trim = entry.optJSONArray("trim");
        if (entry.has("trim") && (trim == null || trim.length() != 2)) throw new IOException("Invalid trim");
        if (trim != null) Sessions.validateTrim(entry, trim.getLong(0), trim.getLong(1));
        JSONArray trimRuns = entry.optJSONArray("trimRunRanges");
        if (trimRuns != null) Sessions.validateRanges(entry, trimRuns);
        if (entry.has("trimRunOverride") && !(entry.opt("trimRunOverride") instanceof Number))
            throw new IOException("Invalid trimmed run count");
        JSONArray memories = entry.optJSONArray("runMemories");
        if (entry.has("runMemories") && (memories == null || memories.length() > 200)) throw new IOException("Invalid notes");
        int photoCount = 0;
        if (memories != null) for (int i = 0; i < memories.length(); i++) {
            JSONObject memory = memories.getJSONObject(i);
            if (memory.getLong("anchor") <= 0 || memory.getString("note").length() > 2000) throw new IOException("Invalid note");
            JSONArray photos = memory.getJSONArray("photos");
            photoCount += photos.length();
            if (photoCount > 12) throw new IOException("Too many photos");
            for (int j = 0; j < photos.length(); j++) {
                JSONObject photo = photos.getJSONObject(j);
                String jpeg = photo.getString("jpeg");
                if (!photo.getString("id").matches("[0-9a-f-]{36}") || jpeg.length() > 320_000 || !jpeg.startsWith("/9j/"))
                    throw new IOException("Invalid photo");
            }
        }
        entry.remove("sample");
        long last = 0;
        for (int i = 0; i < path.length(); i++) {
            JSONObject point = path.getJSONObject(i);
            long time = point.getLong("t");
            if (!(Math.abs(point.getDouble("lat")) <= 90 && Math.abs(point.getDouble("lon")) <= 180
                && time >= last && time > 0 && point.getDouble("d") >= 0)) throw new IOException("Invalid track point");
            last = time;
        }
    }

    private static JSONObject normalize(JSONObject prefs) throws JSONException {
        String theme = prefs.optString("theme");
        String scale = prefs.optString("scale");
        return new JSONObject().put("imperial", prefs.optBoolean("imperial")).put("auto", prefs.optBoolean("auto", true))
            .put("smartReplay", prefs.optBoolean("smartReplay"))
            .put("light", prefs.optBoolean("light"))
            .put("animations", prefs.optBoolean("animations", true))
            .put("theme", theme.matches("glacier|twilight|ember|contrast|pine|alpenglow|polar|aurora|midnight") ? theme : "glacier")
            .put("scale", scale.matches("90|100|110|120") ? scale : "100");
    }

    static JSONObject settings(Context context) throws JSONException {
        return normalize(new JSONObject(context.getSharedPreferences(TrackingService.PREFS, Context.MODE_PRIVATE)
            .getString("displaySettings", "{}")));
    }

    static void saveSettings(Context context, JSONObject settings) throws JSONException {
        JSONObject clean = normalize(settings);
        context.getSharedPreferences(TrackingService.PREFS, Context.MODE_PRIVATE).edit()
            .putString("displaySettings", clean.toString()).putBoolean("auto", clean.optBoolean("auto", true)).apply();
    }
}
