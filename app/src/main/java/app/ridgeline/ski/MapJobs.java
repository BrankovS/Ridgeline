package app.ridgeline.ski;

import android.os.SystemClock;
import java.io.IOException;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

final class MapJobs {
    private JSONObject names = message("idle","");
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
                    if (id == null) id = maps.savePack(full.put("mappedFeatures", true));
                    else maps.updateFields(id,layer.put("mappedFeatures",true));
                    synchronized (this) { download = with(message("done", "Terrain and pistes saved offline."), "id", id); }
                    if (layer.getJSONArray("labels").length()==0) refreshNames(maps,id);
                } catch (java.util.concurrent.ExecutionException | IOException | JSONException unavailable) {
                    if (id == null) id = maps.savePack(pack);
                    synchronized (this) { download = with(message("done", "Terrain saved. Pistes unavailable."), "id", id); }
                    refreshNames(maps,id);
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

    synchronized boolean refreshNames(OfflineMaps maps, String id) {
        if(id==null || !id.matches("[0-9a-f-]{36}") || "working".equals(names.optString("state"))
            || ("working".equals(download.optString("state")) && id.equals(download.optString("id")))) return false;
        names=with(message("working","Refreshing place names…"),"id",id);
        new Thread(() -> {
            try {
                JSONObject pack=new JSONObject(maps.pack(id));
                JSONArray fresh=TerrainDownload.placeNames(pack);
                JSONArray saved=pack.getJSONArray("labels");
                java.util.Set<String> seen=new java.util.HashSet<>();
                for(int i=0;i<saved.length();i++) seen.add(saved.getJSONObject(i).optString("name"));
                for(int i=0;i<fresh.length() && saved.length()<500;i++) {
                    JSONObject label=fresh.getJSONObject(i);
                    if(seen.add(label.getString("name"))) saved.put(label);
                }
                maps.updateFields(id,new JSONObject().put("labels",saved));
                synchronized(this) { names=with(message("done","Place names saved offline."),"id",id); }
            } catch(Exception error) {
                synchronized(this) { names=with(message("error","Could not refresh names. Existing labels kept."),"id",id); }
            }
        },"Ridgeline place names").start();
        return true;
    }

    private JSONObject updateState = message("idle","");
    private JSONObject offered;

    synchronized boolean update(OfflineMaps maps, String id, boolean apply) {
        if (id==null || !id.matches("[0-9a-f-]{36}") || "working".equals(updateState.optString("state"))
                || "working".equals(download.optString("state")) || "working".equals(names.optString("state"))) return false;
        if (apply && (offered==null || !id.equals(updateState.optString("id")))) return false;
        JSONObject candidate = offered;
        offered = null;
        updateState = with(message("working",apply?"Installing…":"Checking piste data…"),"id",id);
        new Thread(() -> {
            try {
                JSONObject pack = new JSONObject(maps.pack(id));
                if (pack.getInt("width")!=560 || pack.getInt("height")!=560) throw new IOException();
                if (apply) {
                    maps.updateFields(id,candidate);
                    synchronized(this) { updateState=with(message("installed","Pistes and lifts updated."),"id",id); }
                    return;
                }
                JSONArray b = pack.getJSONArray("bounds");
                var area = new TerrainDownload.Area(b.getDouble(0),b.getDouble(1),b.getDouble(2),b.getDouble(3));
                JSONObject fresh = TerrainDownload.startPistes(area).get();
                JSONArray tracks = fresh.getJSONArray("skiTracks");
                if (tracks.length()==0) throw new IOException();
                boolean changed = !tracks.toString().equals(pack.optString("skiTracks"))
                    || !fresh.getJSONObject("paths").toString().equals(pack.optString("paths"));
                // Keep old local place names missing from the new layer.
                JSONArray labels = fresh.getJSONArray("labels"), old = pack.getJSONArray("labels");
                java.util.Set<String> seen = new java.util.HashSet<>();
                for(int i=0;i<labels.length();i++) seen.add(labels.getJSONObject(i).optString("name"));
                for(int i=0;i<old.length() && labels.length()<500;i++) {
                    var label = old.getJSONObject(i);
                    if(seen.add(label.optString("name"))) labels.put(label);
                }
                fresh.put("mappedFeatures",true);
                synchronized(this) {
                    if (changed) offered=fresh;
                    updateState=with(message(changed?"available":"current",changed?
                        "Map changes available · "+tracks.length()+" mapped sections":"Pistes and lifts are current."),"id",id);
                }
            } catch(Exception error) {
                synchronized(this) { updateState=with(message("error","Update failed. Saved map kept."),"id",id); }
            }
        },"Check ski map").start();
        return true;
    }

    synchronized String status() {
        return with(with(with(with(with(new JSONObject(),"update",updateState), "names", names), "poster", poster), "search", search), "download", download).toString();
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
