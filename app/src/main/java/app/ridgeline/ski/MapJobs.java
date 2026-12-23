package app.ridgeline.ski;

import android.os.SystemClock;
import java.io.IOException;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

final class MapJobs {
    private JSONObject search = message("idle", "");
    private JSONObject download = message("idle", "");
    private JSONObject poster = message("idle", "");
    private String previousQuery;
    private JSONArray previousResults;
    private long lastSearch;

    synchronized boolean search(String query) {
        if (query == null || query.trim().length() < 2 || query.length() > 120 || "working".equals(search.optString("state"))) return false;
        String cleaned = query.trim();
        if (cleaned.equalsIgnoreCase(previousQuery) && previousResults != null) {
            search = with(message("done", ""), "places", previousResults);
            return true;
        }
        long now = SystemClock.elapsedRealtime();
        if (now - lastSearch < 1100) return false;
        lastSearch = now;
        search = message("working", "Searching for places…");
        new Thread(() -> {
            try {
                JSONArray result = TerrainDownload.search(cleaned);
                synchronized (this) {
                    previousQuery = cleaned;
                    previousResults = result;
                    search = with(message("done", ""), "places", result);
                }
            } catch (IOException | JSONException | RuntimeException error) {
                android.util.Log.w("Ridgeline", "Map search failed", error);
                synchronized (this) { search = message("error", "Place search is unavailable. Try again or enter coordinates."); }
            }
        }, "Ridgeline place search").start();
        return true;
    }

    synchronized boolean download(OfflineMaps maps, String name, double lat, double lon, int width) {
        if ("working".equals(download.optString("state")) || name == null || name.trim().isEmpty() || name.length() > 120) return false;
        try {
            TerrainDownload.Area.around(lat, lon, width);
        } catch (IOException invalid) {
            return false;
        }
        download = message("working", "Starting map download…");
        new Thread(() -> {
            try {
                JSONObject pack = TerrainDownload.build(name.trim(), lat, lon, width, progress -> {
                    synchronized (this) { download = message("working", progress); }
                });
                String id = maps.savePack(pack);
                synchronized (this) { download = message("working", "Looking for an illustrated piste map…"); }
                boolean illustrated = maps.posters.download(id, TrailPoster.nearby(pack), name);
                String description = pack.optBoolean("mappedFeatures") ? "Offline map downloaded."
                    : "Terrain downloaded. Pistes and lifts were unavailable.";
                description += illustrated ? " Piste plan saved." : " No matching plan. Try Map → Plan.";
                synchronized (this) { download = with(message("done", description), "id", id); }
            } catch (IOException | JSONException | RuntimeException error) {
                android.util.Log.w("Ridgeline", "Map download failed", error);
                synchronized (this) { download = message("error", "Could not download this map. Check your connection and try again."); }
            }
        }, "Ridgeline terrain download").start();
        return true;
    }

    synchronized boolean fetchPoster(OfflineMaps maps, String id, String query) {
        if (id == null || !id.matches("faschina|[0-9a-f-]{36}") || query == null || query.trim().length() < 2 ||
            query.length() > 120 || "working".equals(poster.optString("state"))) return false;
        poster = with(message("working", "Downloading piste plan…"), "id", id);
        new Thread(() -> {
            boolean ok = maps.posters.download(id, query.trim(), "");
            synchronized (this) {
                poster = with(message(ok ? "done" : "error", ok ? "Piste plan saved offline." :
                    "Could not load a plan. Check your connection or try another resort name or map number."), "id", id);
            }
        }, "Ridgeline piste plan").start();
        return true;
    }

    synchronized String status() {
        return with(with(with(new JSONObject(), "poster", poster), "search", search), "download", download).toString();
    }

    private static JSONObject message(String state, String detail) {
        return with(with(new JSONObject(), "state", state), "message", detail);
    }

    private static JSONObject with(JSONObject object, String key, Object value) {
        try {
            return object.put(key, value);
        } catch (JSONException impossible) {
            throw new IllegalStateException(impossible);
        }
    }
}
