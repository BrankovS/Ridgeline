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
                    search = with(message("done", result.optJSONObject(0) != null && result.optJSONObject(0).optBoolean("resort") ? "Resorts · OpenSkiMap.org" : ""), "places", result);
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
        JSONObject resort = new JSONObject();
        for (int i = 0; previousResults != null && i < previousResults.length(); i++) {
            JSONObject place = previousResults.optJSONObject(i);
            if (place != null && place.optDouble("lat") == lat && place.optDouble("lon") == lon) resort = place;
        }
        final JSONObject link = resort;
        download = message("working", "Starting map download…");
        new Thread(() -> {
            String id = null;
            java.util.concurrent.FutureTask<JSONObject> pistes = null;
            try {
                TerrainDownload.Area area = TerrainDownload.Area.around(lat, lon, width);
                pistes = TerrainDownload.startPistes(area);
                JSONObject pack = TerrainDownload.terrain(name.trim(), area, width, progress -> {
                    synchronized (this) { download = message("working", progress); }
                });
                pack.put("website", link.optString("website")).put("paperId", link.optString("paperId"));
                if (!pistes.isDone()) {
                    id = maps.savePack(pack);
                    synchronized (this) {
                        download = with(message("working", "Terrain ready · adding pistes and lifts…"), "id", id);
                    }
                }
                try {
                    JSONObject layer = pistes.get();
                    JSONObject full = new JSONObject(pack.toString());
                    for (String key : new String[]{"paths", "labels", "skiTracks"}) full.put(key, layer.get(key));
                    id = maps.savePack(full.put("mappedFeatures", true), id);
                    synchronized (this) { download = with(message("done", "Terrain and pistes saved offline."), "id", id); }
                } catch (java.util.concurrent.ExecutionException | IOException | JSONException unavailable) {
                    if (id == null) id = maps.savePack(pack);
                    synchronized (this) { download = with(message("done", "Terrain saved. Pistes unavailable."), "id", id); }
                }
            } catch (Exception error) {
                if (pistes != null) pistes.cancel(true);
                android.util.Log.w("Ridgeline", "Map download failed", error);
                synchronized (this) { download = message("error", "Could not download this map. Check your connection and try again."); }
            }
        }, "Ridgeline terrain download").start();
        return true;
    }

    synchronized boolean importPoster(OfflineMaps maps, String id, android.net.Uri uri) {
        if (id == null || "working".equals(poster.optString("state"))) return false;
        poster = with(message("working", "Preparing your offline plan…"), "id", id);
        new Thread(() -> {
            boolean ok = maps.importPlan(id, uri);
            synchronized (this) {
                poster = with(message(ok ? "done" : "error", ok ? "Piste plan saved offline." :
                    "Could not import this plan. Choose an unprotected PDF or image up to 35 MB."), "id", id);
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
