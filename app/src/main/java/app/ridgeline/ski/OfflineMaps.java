package app.ridgeline.ski;

import android.content.Context;
import android.net.Uri;
import android.util.AtomicFile;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.util.UUID;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

final class OfflineMaps {
    private static final String FORMAT = "ridgeline-terrain-1";
    private static final int SIZE_LIMIT = 6_000_000;
    private final Context context;
    private final File directory;

    final TrailPoster posters;

    OfflineMaps(Context context) {
        this.context = context.getApplicationContext();
        directory = new File(context.getFilesDir(), "terrain-maps");
        posters = new TrailPoster(directory);
    }

    synchronized String pack(String id) throws IOException {
        if ("faschina".equals(id)) {
            try (InputStream input = context.getAssets().open("maps/faschina.json")) {
                return new String(read(input), StandardCharsets.UTF_8);
            }
        }
        if (id == null || !id.matches("[0-9a-f-]{36}")) throw new IOException("Invalid map identifier");
        return new String(new AtomicFile(new File(directory, id + ".json")).readFully(), StandardCharsets.UTF_8);
    }

    // Only the picker metadata belongs in this cache. The pack remains authoritative.
    private android.content.SharedPreferences index() {
        return context.getSharedPreferences("terrain-index", Context.MODE_PRIVATE);
    }

    private synchronized JSONObject describe(String id, File entry) throws JSONException, IOException {
        String stamp = "2:" + entry.lastModified() + ":" + entry.length();
        String cached = index().getString(id, null);
        if (cached != null) {
            try {
                JSONObject row = new JSONObject(cached);
                if (stamp.equals(row.optString("stamp")) && id.equals(row.optString("id"))
                        && row.has("name") && row.has("bounds")) return row;
            } catch (JSONException ignored) { /* Rebuild from the offline pack. */ }
        }
        JSONObject map = new JSONObject(pack(id));
        JSONObject row = new JSONObject().put("id", id).put("name", map.getString("name"))
                .put("bounds", map.getJSONArray("bounds")).put("website", map.optString("website"))
                .put("paperId", map.optString("paperId")).put("stamp", stamp)
                .put("bytes",entry.length()).put("modified",entry.lastModified())
                .put("refreshable",map.optInt("width")==560 && map.optInt("height")==560);
        index().edit().putString(id, row.toString()).apply();
        return row;
    }

    JSONArray list() {
        JSONArray catalog = new JSONArray();
        File[] entries = directory.listFiles((dir, name) -> name.matches("[0-9a-f-]{36}\\.json"));
        if (entries == null) return catalog;
        for (File entry : entries) {
            String id = entry.getName().substring(0, 36);
            try {
                catalog.put(describe(id, entry));
            } catch (IOException | JSONException error) {
                android.util.Log.w("Ridgeline", "Unable to list offline map", error);
            }
        }
        return catalog;
    }

    synchronized boolean delete(String id) {
        if (id == null || !id.matches("[0-9a-f-]{36}")) return false;
        AtomicFile entry = new AtomicFile(new File(directory, id + ".json"));
        if (!entry.getBaseFile().isFile()) return false;
        entry.delete();
        if (entry.getBaseFile().exists()) return false;
        index().edit().remove(id).apply();
        posters.delete(id);
        return true;
    }

    boolean importPlan(String id, Uri uri) {
        try {
            String name = new JSONObject(pack(id)).getString("name");
            return posters.importFile(id, context.getContentResolver(), uri, name);
        } catch (IOException | JSONException | RuntimeException error) { return false; }
    }

    String importPack(Uri source) throws IOException, JSONException {
        byte[] bytes;
        try (InputStream input = context.getContentResolver().openInputStream(source)) {
            if (input == null) throw new IOException("Cannot open offline map");
            bytes = read(input);
        }
        JSONObject map = new JSONObject(new String(bytes, StandardCharsets.UTF_8));
        return savePack(map);
    }

    synchronized void updateFields(String id, JSONObject fields) throws JSONException, IOException {
        JSONObject current = new JSONObject(pack(id));
        for (var keys = fields.keys(); keys.hasNext();) {
            String key = keys.next();
            current.put(key, fields.get(key));
        }
        savePack(current, id);
    }

    String savePack(JSONObject map) throws IOException, JSONException {
        return savePack(map, null);
    }

    synchronized String savePack(JSONObject map, String existing) throws IOException, JSONException {
        if (existing != null && (!existing.matches("[0-9a-f-]{36}") || !new File(directory, existing + ".json").isFile()))
            throw new IOException("Region removed");
        validate(map);
        byte[] bytes = map.toString().getBytes(StandardCharsets.UTF_8);
        if (bytes.length > SIZE_LIMIT) throw new IOException("Offline map is too large");
        if (!directory.isDirectory() && !directory.mkdirs()) throw new IOException("Cannot create map directory");
        String id = existing == null ? UUID.randomUUID().toString() : existing;
        AtomicFile target = new AtomicFile(new File(directory, id + ".json"));
        FileOutputStream output = target.startWrite();
        try {
            output.write(bytes);
            target.finishWrite(output);
            index().edit().remove(id).apply();
        } catch (IOException error) {
            target.failWrite(output);
            throw error;
        }
        return id;
    }

    private static void validate(JSONObject map) throws JSONException, IOException {
        String name = map.getString("name").trim();
        if (!FORMAT.equals(map.getString("format")) || name.isEmpty() || name.length() > 120) {
            throw new IOException("Invalid Ridgeline map header");
        }
        JSONArray bounds = map.getJSONArray("bounds");
        if (bounds.length() != 4) throw new IOException("Invalid map bounds");
        double west = bounds.getDouble(0), south = bounds.getDouble(1);
        double east = bounds.getDouble(2), north = bounds.getDouble(3);
        if (!(west >= -180 && east <= 180 && south >= -80 && north <= 80 && west < east && south < north)) {
            throw new IOException("Invalid map bounds");
        }
        int width = map.getInt("width"), height = map.getInt("height");
        if (width < 10 || width > 4096 || height < 10 || height > 4096) throw new IOException("Invalid map dimensions");
        if (!map.getString("relief").startsWith("UklGR") || map.getJSONObject("paths").length() > 16
            || map.getJSONArray("labels").length() > 500) throw new IOException("Invalid map data");
    }

    private static byte[] read(InputStream input) throws IOException {
        ByteArrayOutputStream output = new ByteArrayOutputStream();
        byte[] buffer = new byte[8192];
        int count;
        while ((count = input.read(buffer)) != -1) {
            if (output.size() + count > SIZE_LIMIT) throw new IOException("Offline map is too large");
            output.write(buffer, 0, count);
        }
        return output.toByteArray();
    }
}
