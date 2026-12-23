package app.ridgeline.ski;

import android.content.Context;
import android.util.AtomicFile;
import java.io.File;
import java.io.FileNotFoundException;
import java.io.FileOutputStream;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Comparator;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

final class Sessions {
    private final File directory;
    private final AtomicFile draft;

    Sessions(Context context) {
        directory = new File(context.getFilesDir(), "sessions");
        draft = new AtomicFile(new File(context.getFilesDir(), "active-session.json"));
    }

    private AtomicFile file(String id) { return new AtomicFile(new File(directory, id + ".json")); }

    JSONObject draft() throws IOException, JSONException {
        JSONObject data = read(draft);
        if (data.has("id") && file(data.optString("id")).getBaseFile().exists()) {
            discard();
            return new JSONObject();
        }
        return data;
    }

    void checkpoint(JSONObject data) throws IOException { write(draft, data); }
    void discard() { draft.delete(); }

    void save(JSONObject data) throws IOException, JSONException {
        if (!directory.isDirectory() && !directory.mkdirs()) throw new IOException("Cannot create sessions directory");
        data.put("status", "finished");
        write(file(data.getString("id")), data);
        discard();
    }

    synchronized JSONObject session(String id) throws IOException, JSONException {
        if (!id.matches("[0-9a-f-]{36}")) throw new IOException("Invalid session identifier");
        AtomicFile entry = file(id);
        JSONObject data = read(entry);
        if (data.has("id")) {
            boolean hadCurrentMetrics = Tracker.hasCurrentMetrics(data);
            if (!hadCurrentMetrics) Tracker.recalculate(data, data.optBoolean("autoPause", true));
            boolean renewedSlope = Tracker.upgradeSlope(data);
            if (renewedSlope || (!hadCurrentMetrics && Tracker.hasCurrentMetrics(data))) {
                try {
                    write(entry, data);
                } catch (IOException error) {
                    android.util.Log.w("Ridgeline", "Unable to store recalculated session", error);
                }
            }
        }
        return data;
    }

    synchronized boolean setRunOverride(String id, int runs) throws IOException, JSONException {
        if (runs < -1 || runs > 999) return false;
        JSONObject data = session(id);
        if (!data.has("id")) return false;
        if (runs < 0) data.remove("runOverride");
        else data.put("runOverride", runs);
        write(file(id), data);
        return true;
    }

    JSONArray history() {
        var entries = new ArrayList<JSONObject>();
        File[] files = directory.listFiles((dir, name) -> name.matches("[0-9a-f-]{36}\\.json"));
        if (files == null) return new JSONArray();
        for (File entry : files) {
            try {
                String name = entry.getName();
                JSONObject data = session(name.substring(0, name.length() - 5));
                data.remove("path");
                if (data.has("id")) entries.add(data);
            } catch (IOException | JSONException error) {
                android.util.Log.w("Ridgeline", "Unable to read a session", error);
            }
        }
        entries.sort(Comparator.comparingLong((JSONObject item) -> item.optLong("start")).reversed());
        return new JSONArray(entries);
    }

    private static JSONObject read(AtomicFile file) throws IOException, JSONException {
        try {
            return new JSONObject(new String(file.readFully(), StandardCharsets.UTF_8));
        } catch (FileNotFoundException error) {
            if (file.getBaseFile().exists()) throw error;
            return new JSONObject();
        }
    }

    private static void write(AtomicFile file, JSONObject data) throws IOException {
        FileOutputStream stream = file.startWrite();
        try {
            stream.write(data.toString().getBytes(StandardCharsets.UTF_8));
            file.finishWrite(stream);
        } catch (IOException error) {
            file.failWrite(stream);
            throw error;
        }
    }
}
