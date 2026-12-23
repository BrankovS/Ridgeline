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
    private static final Object SAVED_FILES = new Object();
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
        synchronized (SAVED_FILES) { write(file(data.getString("id")), data); }
        discard();
    }

    JSONObject session(String id) throws IOException, JSONException {
        return Corrections.view(original(id));
    }

    boolean correct(String id, String kind, long from, long to) throws IOException, JSONException {
        synchronized (SAVED_FILES) {
            JSONObject data=original(id);
            if (!data.has("id")) return false;
            JSONArray ops=data.optJSONArray("corrections");
            if (ops==null) ops=new JSONArray();
            if ("reset".equals(kind)) ops=new JSONArray();
            else if ("undo".equals(kind)) ops.remove(ops.length()-1);
            else ops.put(new JSONArray().put(kind).put(from).put(to));
            data.put("corrections",ops);
            JSONObject check=original(id);
            Corrections.view(check.put("corrections",ops));
            write(file(id),data);
            return true;
        }
    }

    void weather(String id, JSONObject weather) throws IOException, JSONException {
        synchronized (SAVED_FILES) {
            JSONObject data=original(id);
            if (data.has("id")) write(file(id),data.put("weather",weather));
        }
    }

    JSONObject original(String id) throws IOException, JSONException {
        if (id == null || !id.matches("[0-9a-f-]{36}")) throw new IOException("Invalid session identifier");
        synchronized (SAVED_FILES) {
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
    }

    boolean trim(String id, long from, long to) throws IOException, JSONException {
        synchronized (SAVED_FILES) {
            JSONObject data = original(id);
            if (!data.has("id")) return false;
            if (from == 0 && to == 0) {
                data.remove("trim");
                data.remove("trimRunOverride");
                data.remove("trimRunRanges");
            } else {
                validateTrim(data, from, to);
                data.put("trim", new JSONArray().put(from).put(to));
                data.remove("trimRunOverride");
            }
            write(file(id), data);
            return true;
        }
    }

    static void validateTrim(JSONObject data, long from, long to) throws IOException, JSONException {
        validateRanges(data, new JSONArray().put(new JSONArray().put(from).put(to)));
        JSONArray path = data.getJSONArray("path");
        long prior = 0;
        for (int i = 0; i < path.length(); i++) {
            JSONObject point = path.getJSONObject(i);
            long time = point.getLong("t");
            if (time < from || time > to) continue;
            if (prior > 0 && time > prior && time - prior <= 15000 && !point.optBoolean("break")) return;
            prior = time;
        }
        throw new IOException("Keep at least one continuous recorded segment");
    }

    JSONArray memories(String id) throws JSONException, IOException {
        JSONArray memories = original(id).optJSONArray("runMemories");
        return memories == null ? new JSONArray() : memories;
    }

    boolean updateMemory(String id, long anchor, String note, String photo, String remove) throws JSONException, IOException {
        synchronized (SAVED_FILES) {
            JSONObject data = original(id);
            if (!data.has("id") || (note != null && note.length() > 2000)) return false;
            JSONArray path = data.getJSONArray("path");
            boolean found = false;
            for (int i = 0; i < path.length(); i++) found |= path.getJSONObject(i).getLong("t") == anchor;
            if (!found) return false;
            JSONArray all = data.optJSONArray("runMemories");
            if (all == null) all = new JSONArray();
            int index = 0, count = 0;
            JSONObject memory = null;
            for (int i = 0; i < all.length(); i++) {
                JSONObject current = all.getJSONObject(i);
                count += current.getJSONArray("photos").length();
                if (current.getLong("anchor") == anchor) { memory = current; index = i; }
            }
            if (memory == null) {
                if (all.length() >= 200 || remove != null) return false;
                memory = new JSONObject().put("anchor", anchor).put("note", "").put("photos", new JSONArray());
                index = all.length();
                all.put(memory);
            }
            JSONArray photos = memory.getJSONArray("photos");
            if (photo != null) {
                if (count >= 12 || !photo.startsWith("/9j/") || photo.length() > 320_000) return false;
                photos.put(new JSONObject().put("id", java.util.UUID.randomUUID().toString()).put("jpeg", photo));
            }
            if (remove != null) {
                for (int i = photos.length() - 1; i >= 0; i--) {
                    if (remove.equals(photos.getJSONObject(i).optString("id"))) photos.remove(i);
                }
            }
            if (note != null) memory.put("note", note);
            if (memory.getString("note").isEmpty() && photos.length() == 0) all.remove(index);
            data.put("runMemories", all);
            write(file(id), data);
            return true;
        }
    }

    boolean delete(String id) {
        if (id == null || !id.matches("[0-9a-f-]{36}")) return false;
        synchronized (SAVED_FILES) {
            AtomicFile entry = file(id);
            if (!entry.getBaseFile().isFile()) return false;
            entry.delete();
            return !entry.getBaseFile().exists();
        }
    }

    int[] merge(JSONArray entries) throws JSONException, IOException {
        synchronized (SAVED_FILES) {
            if (!directory.isDirectory() && !directory.mkdirs()) throw new IOException("Cannot create sessions directory");
            var added = new ArrayList<AtomicFile>();
            int skipped = 0;
            try {
                for (int i = 0; i < entries.length(); i++) {
                    JSONObject session = entries.getJSONObject(i);
                    String id = session.getString("id");
                    AtomicFile target = file(id);
                    if (target.getBaseFile().exists() || id.equals(TrackingService.activeId)) { skipped++; continue; }
                    added.add(target);
                    write(target, session);
                }
            } catch (IOException | JSONException error) {
                for (AtomicFile entry : added) entry.delete();
                throw error;
            }
            return new int[]{added.size(), skipped};
        }
    }

    boolean editRuns(String id, JSONArray ranges) throws IOException, JSONException {
        synchronized (SAVED_FILES) {
            JSONObject data = original(id);
            if (!data.has("id")) return false;
            validateRanges(data, ranges);
            boolean trimmed = data.has("trim");
            String key = trimmed ? "trimRunRanges" : "runRanges";
            if (!trimmed && ranges.length() == 0) data.remove(key);
            else data.put(key, ranges);
            data.remove(trimmed ? "trimRunOverride" : "runOverride");
            write(file(id), data);
            return true;
        }
    }

    static void validateRanges(JSONObject data, JSONArray ranges) throws IOException, JSONException {
        if (ranges.length() > 2000) throw new IOException("Too many runs");
        JSONArray path = data.getJSONArray("path");
        var times = new java.util.HashSet<Long>();
        for (int i = 0; i < path.length(); i++) times.add(path.getJSONObject(i).getLong("t"));
        long after = 0;
        for (int i = 0; i < ranges.length(); i++) {
            JSONArray range = ranges.getJSONArray(i);
            long start = range.getLong(0), end = range.getLong(1);
            if (range.length() != 2 || start < after || end <= start || !times.contains(start) || !times.contains(end)) {
                throw new IOException("Invalid run boundaries");
            }
            after = end;
        }
    }

    boolean setRunOverride(String id, int runs) throws IOException, JSONException {
        if (runs < -1 || runs > 999) return false;
        synchronized (SAVED_FILES) {
            JSONObject data = original(id);
            if (!data.has("id")) return false;
            String key = data.has("trim") ? "trimRunOverride" : "runOverride";
            if (runs < 0) data.remove(key);
            else data.put(key, runs);
            write(file(id), data);
            return true;
        }
    }

    boolean personal(String id,String expected,String hash,String label,JSONArray points) throws Exception {
        synchronized(SAVED_FILES) {
            JSONObject old=id.isEmpty()?null:original(id);
            if(old!=null && (!old.has("id") || !expected.equals(old.optJSONArray("imports")+"")))return false;
            if(points==null) {
                if(old==null||!old.has("priorSession"))return false;
                write(file(id),old.getJSONObject("priorSession"));
                return true;
            }
            if(old!=null && (old.has("trim")||old.has("runRanges")||old.has("runOverride")||old.has("corrections")))return false;
            if(!directory.isDirectory()&&!directory.mkdirs())return false;
            JSONArray all=history();
            for(int i=0;i<all.length();i++)if(all.getJSONObject(i).optString("imports").contains(hash))return false;
            JSONObject result=Personal.calculate(points);
            JSONArray imports=new JSONArray();
            if(old!=null){
                result.put("id",id).put("priorSession",old);
                if(old.has("imports"))imports=new JSONArray(old.getJSONArray("imports").toString());
                for(String k:new String[]{"weather","runMemories","activityName"})if(old.has(k))result.put(k,old.get(k));
            }else result.put("activityName",label);
            result.put("imports",imports.put(hash));
            write(file(result.getString("id")),result);
            return true;
        }
    }

    JSONArray history() {
        var entries = new ArrayList<JSONObject>();
        File[] files = directory.listFiles((dir, name) -> name.matches("[0-9a-f-]{36}\\.json"));
        if (files == null) return new JSONArray();
        for (File entry : files) {
            try {
                String name = entry.getName();
                JSONObject data = session(name.substring(0, name.length() - 5));
                SkiTime.addSummary(data);
                data.remove("path");
                data.remove("runMemories");data.remove("priorSession");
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
