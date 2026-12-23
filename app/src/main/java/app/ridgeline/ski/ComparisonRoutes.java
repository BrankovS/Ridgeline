package app.ridgeline.ski;

import android.content.Context;
import android.util.AtomicFile;
import java.io.BufferedReader;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStreamReader;
import java.nio.charset.StandardCharsets;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

final class ComparisonRoutes {
    static final int MAX_BYTES = 6 * 1024 * 1024;
    private static final String ID = "[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}";
    private final File directory;

    ComparisonRoutes(Context context) {
        directory = new File(context.getFilesDir(), "comparison-routes");
    }

    private AtomicFile route(String id) throws IOException {
        if (id == null || !id.matches(ID)) throw new IOException("Invalid route ID");
        return new AtomicFile(new File(directory, id + ".json"));
    }

    synchronized JSONArray list() {
        JSONArray routes = new JSONArray();
        File[] files = directory.listFiles((dir, name) -> name.matches(ID + "\\.json"));
        if (files == null) return routes;
        for (File file : files) {
            try (var reader = new BufferedReader(new InputStreamReader(new AtomicFile(file).openRead(), StandardCharsets.UTF_8))) {
                String line = reader.readLine();
                if (line != null) routes.put(new JSONObject(line));
            } catch (IOException | JSONException error) {
                android.util.Log.w("Ridgeline", "Unable to read comparison route metadata", error);
            }
        }
        return routes;
    }

    synchronized JSONObject read(String id) throws IOException, JSONException {
        try (var reader = new BufferedReader(new InputStreamReader(route(id).openRead(), StandardCharsets.UTF_8))) {
            return new JSONObject(reader.readLine()).put("path", new JSONArray(reader.readLine()));
        }
    }

    synchronized void save(String id, String label, long start, String data) throws IOException, JSONException {
        String name = label == null ? "" : label.trim();
        if (name.isEmpty() || name.length() > 60 || start <= 0 || data == null || data.length() > MAX_BYTES) {
            throw new IOException("Invalid comparison route");
        }
        JSONArray path = new JSONArray(data);
        if (path.length() < 2 || path.length() > 70_000) throw new IOException("Invalid route size");
        AtomicFile entry = route(id);
        if (!directory.exists() && !directory.mkdirs()) throw new IOException("Unable to create comparison directory");
        JSONObject header = new JSONObject().put("id", id).put("name", name).put("start", start).put("count", path.length());
        FileOutputStream stream = entry.startWrite();
        try {
            stream.write((header + "\n" + path).getBytes(StandardCharsets.UTF_8));
            entry.finishWrite(stream);
        } catch (IOException error) {
            entry.failWrite(stream);
            throw error;
        }
    }

    synchronized void delete(String id) throws IOException {
        AtomicFile entry = route(id);
        entry.delete();
        if (entry.getBaseFile().exists()) throw new IOException("Unable to delete comparison route");
    }
}
