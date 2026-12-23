package app.ridgeline.ski;

import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Locale;
import java.util.concurrent.*;
import java.util.function.Consumer;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

final class TerrainDownload {
    private static final String TERRAIN = "https://s3.amazonaws.com/elevation-tiles-prod/terrarium/";
    private static final String OVERPASS = "https://overpass.openstreetmap.fr/api/interpreter?data=";
    private static final double EARTH = 40_075_016.686;
    private static final int GRID = 560;

    record Area(double west, double south, double east, double north) {
        static Area around(double lat, double lon, int widthKm) throws IOException {
            if (!Double.isFinite(lat) || Math.abs(lat) > 79 || !Double.isFinite(lon) || Math.abs(lon) > 180
                || (widthKm != 8 && widthKm != 12 && widthKm != 16)) {
                throw new IOException("Choose valid latitude and longitude and a map size.");
            }
            double offset = widthKm * 500.0 / (EARTH * Math.cos(Math.toRadians(lat)));
            double west = Math.max(-180, lon - offset * 360), east = Math.min(180, lon + offset * 360);
            double center = y(lat);
            return new Area(west, latitude(center + offset), east, latitude(center - offset));
        }

        double left() { return x(west); }
        double top() { return y(north); }
        double right() { return x(east); }
        double bottom() { return y(south); }
        int px(double lon) { return (int) Math.round((x(lon) - left()) * GRID / (right() - left())); }
        int py(double lat) { return (int) Math.round((y(lat) - top()) * GRID / (bottom() - top())); }
    }

    private record TileRange(int zoom, int x0, int y0, int x1, int y1) {
        int count() { return (x1 - x0 + 1) * (y1 - y0 + 1); }
    }

    static JSONArray resorts(JSONArray features) throws JSONException {
        JSONArray result = new JSONArray();
        for (int i = 0; i < features.length() && result.length() < 8; i++) {
            JSONObject feature = features.optJSONObject(i);
            if (feature == null) continue;
            JSONObject p = feature.optJSONObject("properties"), geometry = feature.optJSONObject("geometry");
            if (p == null || geometry == null || !"skiArea".equals(p.optString("type")) || p.isNull("name")) continue;
            JSONArray coords = geometry.optJSONArray("coordinates");
            if (coords == null) continue;
            double[] bounds = {180, 90, -180, -90};
            extend(coords, bounds, 0);
            if (bounds[0] > bounds[2]) continue;
            String name = p.optString("name");
            JSONArray places = p.optJSONArray("places");
            JSONObject first = places == null ? null : places.optJSONObject(0);
            String country = first == null ? "" : first.optString("iso3166_1Alpha2");
            int before = result.length();
            addPlace(result, country.isEmpty() ? name : name + ", " + country,
                (bounds[1]+bounds[3])/2, (bounds[0]+bounds[2])/2);
            if (result.length() == before) continue;
            JSONObject place = result.getJSONObject(before).put("resort", true);
            JSONArray sources = p.optJSONArray("sources"), websites = p.optJSONArray("websites");
            if (websites != null && websites.optString(0).startsWith("https://"))
                place.put("website", websites.optString(0));
            for (int k = 0; sources != null && k < sources.length(); k++) {
                JSONObject src = sources.optJSONObject(k);
                if (src != null && "skimap.org".equals(src.optString("type")) && src.optString("id").matches("[0-9]{1,9}"))
                    place.put("paperId", src.optString("id"));
            }
        }
        return result;
    }

    private static void extend(JSONArray coordinates, double[] b, int depth) {
        if (depth > 4) return;
        if (coordinates.optJSONArray(0) != null) {
            for (int i = 0; i < coordinates.length(); i++) {
                JSONArray child = coordinates.optJSONArray(i);
                if (child != null) extend(child, b, depth+1);
            }
            return;
        }
        double x = coordinates.optDouble(0), y = coordinates.optDouble(1);
        if (!(Math.abs(x) <= 180 && Math.abs(y) <= 90)) return;
        b[0] = Math.min(x,b[0]); b[1] = Math.min(y,b[1]);
        b[2] = Math.max(x,b[2]); b[3] = Math.max(y,b[3]);
    }

    static JSONArray search(String query) throws IOException, JSONException {
        try {
            JSONArray found = resorts(new JSONArray(text("https://api.openskimap.org/search?query=" + encode(query), 3000000)));
            if (found.length() > 0) return found;
        } catch (IOException | JSONException unavailable) {
            android.util.Log.w("Ridgeline", "Resort search unavailable", unavailable);
        }
        try {
            JSONArray found = new JSONArray(text("https://nominatim.openstreetmap.org/search?format=jsonv2&limit=6&q="
                + encode(query), 300_000));
            JSONArray result = new JSONArray();
            for (int i = 0; i < found.length(); i++) {
                JSONObject place = found.getJSONObject(i);
                addPlace(result, place.optString("display_name"), place.optDouble("lat"), place.optDouble("lon"));
            }
            if (result.length() > 0) return result;
        } catch (IOException | JSONException error) {
            android.util.Log.w("Ridgeline", "Primary place search unavailable", error);
        }
        JSONArray result = new JSONArray();
        JSONArray features = new JSONObject(text("https://photon.komoot.io/api/?limit=6&q=" + encode(query), 300_000))
            .getJSONArray("features");
        for (int i = 0; i < features.length(); i++) {
            JSONObject feature = features.getJSONObject(i);
            JSONArray coordinates = feature.getJSONObject("geometry").getJSONArray("coordinates");
            JSONObject properties = feature.getJSONObject("properties");
            StringBuilder name = new StringBuilder(properties.optString("name", query));
            for (String part : new String[]{"city", "state", "country"}) {
                String value = properties.optString(part);
                if (!value.isEmpty() && name.indexOf(value) < 0) name.append(", ").append(value);
            }
            addPlace(result, name.toString(), coordinates.getDouble(1), coordinates.getDouble(0));
        }
        return result;
    }

    private static void addPlace(JSONArray list, String name, double lat, double lon) throws JSONException {
        if (name.trim().isEmpty() || !Double.isFinite(lat) || Math.abs(lat) > 79 || !Double.isFinite(lon) || Math.abs(lon) > 180) return;
        for (int i = 0; i < list.length(); i++) {
            JSONObject place = list.getJSONObject(i);
            if (Math.abs(lat - place.getDouble("lat")) < .004 && Math.abs(lon - place.getDouble("lon")) < .006) return;
        }
        list.put(new JSONObject().put("name", name.substring(0, Math.min(120, name.length()))).put("lat", lat).put("lon", lon));
    }

    static FutureTask<JSONObject> startPistes(Area area) {
        FutureTask<JSONObject> task = new FutureTask<>(() -> {
            JSONObject paths = new JSONObject();
            JSONArray labels = new JSONArray(), tracks = new JSONArray();
            features(area, paths, labels, tracks);
            return new JSONObject().put("paths", paths).put("labels", labels).put("skiTracks", tracks);
        });
        new Thread(task, "Ridgeline pistes").start();
        return task;
    }

    private static JSONArray grid(float[][] elevations) {
        JSONArray values = new JSONArray();
        for (int y = 0; y <= GRID; y += 4) for (int x = 0; x <= GRID; x += 4)
            values.put(Math.round(elevations[Math.min(y, GRID-1)][Math.min(x, GRID-1)]));
        return values;
    }

    static JSONArray elevationGrid(JSONArray bounds) throws IOException, JSONException {
        Area area = new Area(bounds.getDouble(0), bounds.getDouble(1), bounds.getDouble(2), bounds.getDouble(3));
        if (area.east-area.west > 1.5 || area.north-area.south > 0.4) throw new IOException("Area too large");
        return grid(heights(area, tiles(area), ignored -> {}));
    }

    static JSONObject terrain(String name, Area area, int widthKm, Consumer<String> progress)
        throws IOException, JSONException {
        TileRange tiles = tiles(area);
        float[][] elevations = heights(area, tiles, progress);
        float metersPerPixel = widthKm * 1000f / GRID;
        String relief = TerrainRaster.render(elevations, metersPerPixel);

        return new JSONObject().put("format", "ridgeline-terrain-1").put("name", name)
            .put("bounds", new JSONArray().put(area.west).put(area.south).put(area.east).put(area.north))
            .put("width", GRID).put("height", GRID).put("dem", grid(elevations)).put("relief", relief).put("paths", new JSONObject())
            .put("labels", new JSONArray()).put("skiTracks", new JSONArray()).put("mappedFeatures", false)
            .put("attribution", new JSONObject().put("map", "© OpenStreetMap contributors (ODbL)")
                .put("mapSource", "https://www.openstreetmap.org/copyright").put("elevation", "Mapzen Terrain Tiles")
                .put("elevationSource", "https://registry.opendata.aws/terrain-tiles/"));
    }

    private static TileRange tiles(Area area) {
        for (int zoom = 13; ; zoom--) {
            int dim = 1 << zoom;
            TileRange range = new TileRange(zoom, (int) (area.left() * dim), (int) (area.top() * dim),
                Math.min(dim - 1, (int) (area.right() * dim)), (int) (area.bottom() * dim));
            if (range.count() <= 20) return range;
        }
    }

    private static float[][] heights(Area area, TileRange tiles, Consumer<String> progress) throws IOException {
        int sourceWidth = (tiles.x1 - tiles.x0 + 1) * 256, sourceHeight = (tiles.y1 - tiles.y0 + 1) * 256;
        float[] source = new float[sourceWidth * sourceHeight];
        int[] pixels = new int[256 * 256];
        ExecutorService pool = Executors.newFixedThreadPool(4);
        try {
            ArrayList<Future<byte[]>> requests = new ArrayList<>();
            for (int ty = tiles.y0; ty <= tiles.y1; ty++) for (int tx = tiles.x0; tx <= tiles.x1; tx++) {
                String url = TERRAIN + tiles.zoom + "/" + tx + "/" + ty + ".png";
                requests.add(pool.submit(() -> bytes(url, 500_000)));
            }
            int complete = 0;
            for (int ty = tiles.y0; ty <= tiles.y1; ty++) {
                for (int tx = tiles.x0; tx <= tiles.x1; tx++) {
                progress.accept("Downloading terrain " + (complete + 1) + " of " + tiles.count() + "…");
                byte[] bytes = requests.get(complete++).get();
                Bitmap image = BitmapFactory.decodeByteArray(bytes, 0, bytes.length);
                if (image == null || image.getWidth() != 256 || image.getHeight() != 256) throw new IOException("Invalid elevation tile");
                image.getPixels(pixels, 0, 256, 0, 0, 256, 256);
                image.recycle();
                int col = (tx - tiles.x0) * 256, row = (ty - tiles.y0) * 256;
                for (int j = 0; j < 256; j++) for (int i = 0; i < 256; i++) {
                    int color = pixels[j * 256 + i];
                    source[(row + j) * sourceWidth + col + i] = ((color >> 8) & 65535) + (color & 255) / 256f - 32768;
                }
            }
        }
        } catch (InterruptedException error) {
            Thread.currentThread().interrupt();
            throw new IOException(error);
        } catch (ExecutionException error) {
            throw new IOException(error.getCause());
        } finally { pool.shutdownNow(); }
        progress.accept("Drawing shaded relief and contours…");
        int global = 256 << tiles.zoom;
        float[][] result = new float[GRID][GRID];
        for (int j = 0; j < GRID; j++) for (int i = 0; i < GRID; i++) {
            double sx = (area.left() + (area.right() - area.left()) * i / (GRID - 1)) * global - tiles.x0 * 256 - .5;
            double sy = (area.top() + (area.bottom() - area.top()) * j / (GRID - 1)) * global - tiles.y0 * 256 - .5;
            sx = Math.max(0, Math.min(sourceWidth - 1.001, sx));
            sy = Math.max(0, Math.min(sourceHeight - 1.001, sy));
            int x = (int) sx, y = (int) sy;
            double fx = sx - x, fy = sy - y;
            int k = y * sourceWidth + x;
            double top = source[k] + (source[k + 1] - source[k]) * fx;
            double bottom = source[k + sourceWidth] + (source[k + sourceWidth + 1] - source[k + sourceWidth]) * fx;
            result[j][i] = (float) (top + (bottom - top) * fy);
        }
        return result;
    }

    private static void features(Area area, JSONObject output, JSONArray labels, JSONArray skiTracks) throws IOException, JSONException {
        String query = String.format(Locale.ROOT, """
            [out:json][timeout:16][bbox:%.6f,%.6f,%.6f,%.6f];
            (way["aerialway"~"chair_lift|drag_lift|t-bar|platter|gondola|cable_car|magic_carpet|mixed_lift|rope_tow"];
            way["piste:type"~"(^|;)(downhill|nordic|connection)(;|$)"];
            relation["piste:type"="downhill"];relation["route"="piste"]["piste:type"!~"nordic|skitour|sled|hike"];way["highway"~"primary|secondary|tertiary"];way["natural"="water"];
            node["natural"="peak"];node["place"~"^(city|town|village|hamlet|locality|isolated_dwelling|suburb)$"]["name"];node["tourism"~"^(alpine_hut|wilderness_hut)$"];);out geom;
            """, area.south, area.west, area.north, area.east);
        JSONObject response = new JSONObject(text(OVERPASS + encode(query), 6_000_000));
        if (response.has("remark")) throw new IOException("Incomplete piste download");
        JSONArray elements = response.getJSONArray("elements");
        java.util.Map<Long, ArrayList<JSONObject>> pisteRelations = new java.util.HashMap<>();
        java.util.Map<Long, JSONObject> relationWays = new java.util.LinkedHashMap<>();
        for (int i = 0; i < elements.length(); i++) {
            JSONObject relation = elements.getJSONObject(i);
            JSONArray members = relation.optJSONArray("members");
            JSONObject tags = relation.optJSONObject("tags");
            if (members == null || tags == null) continue;
            for (int j = 0; j < members.length(); j++) {
                JSONObject member = members.getJSONObject(j);
                if (!member.optString("type").equals("way") || member.optJSONArray("geometry") == null) continue;
                if (member.optString("role").matches("outer|inner|platform|stop")) continue;
                long id = member.getLong("ref");
                pisteRelations.computeIfAbsent(id, ignored -> new ArrayList<>()).add(tags);
                relationWays.putIfAbsent(id, member);
            }
        }
        for (int i = 0; i < elements.length(); i++) {
            JSONObject element = elements.getJSONObject(i);
            if ("way".equals(element.optString("type"))) relationWays.remove(element.optLong("id"));
        }
        for (var entry : relationWays.entrySet()) {
            elements.put(new JSONObject().put("type", "way").put("id", entry.getKey())
                .put("geometry", entry.getValue().getJSONArray("geometry"))
                .put("tags", new JSONObject().put("piste:type", "downhill")));
        }
        ArrayList<String> styles = new ArrayList<>();
        ArrayList<StringBuilder> paths = new ArrayList<>();
        for (int i = 0; i < elements.length(); i++) {
            JSONObject element = elements.optJSONObject(i);
            if (element == null) continue;
            JSONObject tags = element.optJSONObject("tags");
            if (tags == null) continue;
            JSONArray geometry = element.optJSONArray("geometry");
            if (geometry == null) {
                addLabel(area, labels, element, tags);
                continue;
            }
            String style = lineStyle(tags);
            String pisteType = tags.optString("piste:type");
            boolean lift = "lift".equals(style);
            boolean connection = java.util.Arrays.asList(pisteType.split(";")).contains("connection");
            boolean downhill = java.util.Arrays.asList(pisteType.split(";")).contains("downhill");
            var parents = pisteRelations.get(element.optLong("id"));
            boolean ski = !("yes".equals(tags.optString("area"))) && (lift || connection || downhill || (parents != null && pisteType.isEmpty()));
            if (style == null || geometry.length() < 2) continue;
            int index = styles.indexOf(style);
            if (index < 0) {
                index = styles.size();
                styles.add(style);
                paths.add(new StringBuilder());
            }
            StringBuilder path = paths.get(index);
            if (path.length() > 380_000) continue;
            int priorX = Integer.MIN_VALUE, priorY = Integer.MIN_VALUE, count = 0;
            StringBuilder line = new StringBuilder();
            StringBuilder precise = new StringBuilder();
            for (int j = 0; j < geometry.length(); j++) {
                JSONObject point = geometry.optJSONObject(j);
                if (point == null) { count = 0; break; }
                double lon = point.getDouble("lon"), lat = point.getDouble("lat");
                int x = area.px(lon), y = area.py(lat);
                if (ski) {
                    double px = (x(lon) - area.left()) * GRID / (area.right() - area.left());
                    double py = (y(lat) - area.top()) * GRID / (area.bottom() - area.top());
                    precise.append(j == 0 ? 'M' : ' ')
                        .append(Math.round(px * 100) / 100.0).append(',')
                        .append(Math.round(py * 100) / 100.0);
                }
                if (x != priorX || y != priorY) {
                    line.append(count++ == 0 ? 'M' : ' ').append(x).append(',').append(y);
                    priorX = x;
                    priorY = y;
                }
            }
            if (count >= 2) {
                path.append(line);
                if (style.equals("water")) path.append('Z');
            }
            if (count > 0 && ski && skiTracks.length() < 2200 && precise.length() <= 40000) {
                addSkiTrack(skiTracks, precise.toString(), tags, lift, connection, parents);
            }
        }
        for (int i = 0; i < styles.size(); i++) output.put(styles.get(i), paths.get(i).toString());
    }

    private static void addSkiTrack(JSONArray tracks, String path, JSONObject tags, boolean lift,
                                    boolean connection, ArrayList<JSONObject> parents) throws JSONException {
        String kind = lift ? "lift" : connection ? "connection" : "piste";
        // A shared way can carry several route references. Keep the explicit way reference first.
        java.util.Set<String> refs = new java.util.LinkedHashSet<>();
        if (lift) refs.add(firstTag(tags, "aerialway:ref", "ref"));
        else {
            String direct = tags.optString("piste:ref").trim();
            if (!direct.isEmpty()) refs.add(direct);
            if (parents != null) for (JSONObject relation : parents) {
                String ref = firstTag(relation, "piste:ref", "ref");
                if (!ref.isEmpty()) refs.add(ref);
            }
            if (refs.isEmpty() && !tags.has("highway")) refs.add(tags.optString("ref").trim());
        }
        String ref = String.join(" / ", refs);
        String name = lift ? tags.optString("name").trim() : tags.optString("piste:name").trim();
        if (name.isEmpty() && parents != null && parents.size() == 1) name = firstTag(parents.get(0), "piste:name", "name");
        if (name.isEmpty() && !tags.has("highway")) name = tags.optString("name").trim();
        String difficulty = tags.optString("piste:difficulty");
        if (difficulty.isEmpty() && parents != null && parents.size() == 1) difficulty = parents.get(0).optString("piste:difficulty");
        tracks.put(new JSONObject().put("kind", kind).put("path", path)
            .put("ref", ref.substring(0, Math.min(60, ref.length())))
            .put("name", name.substring(0, Math.min(100, name.length())))
            .put("difficulty", difficulty.substring(0, Math.min(24, difficulty.length()))));
    }

    private static String firstTag(JSONObject tags, String preferred, String alternate) {
        String value = tags.optString(preferred).trim();
        return value.isEmpty() ? tags.optString(alternate).trim() : value;
    }

    private static String lineStyle(JSONObject tags) {
        if (tags.has("aerialway")) return "lift";
        if (tags.has("piste:type")) return switch (tags.optString("piste:difficulty")) {
            case "novice", "easy" -> "pisteEasy";
            case "intermediate" -> "pisteHard";
            case "advanced", "expert" -> "pisteExpert";
            default -> "piste";
        };
        if (tags.has("highway")) return "road";
        if ("water".equals(tags.optString("natural"))) return "water";
        return null;
    }

    static JSONArray placeNames(JSONObject pack) throws IOException, JSONException {
        JSONArray bounds = pack.getJSONArray("bounds");
        Area area = new Area(bounds.getDouble(0),bounds.getDouble(1),bounds.getDouble(2),bounds.getDouble(3));
        if (area.east-area.west>1.5 || area.north-area.south>.4) throw new IOException("Area too large");
        String query = String.format(Locale.ROOT, """
            [out:json][timeout:15][bbox:%.6f,%.6f,%.6f,%.6f];
            (node["place"~"^(city|town|village|hamlet|locality|isolated_dwelling|suburb|neighbourhood)$"]["name"];
             node["natural"="peak"]["name"];
             nwr["tourism"~"^(alpine_hut|wilderness_hut)$"]["name"];
             nwr["building"]["name"~"(alm|alp|alpe|hütte)$",i];);out center;
            """, area.south,area.west,area.north,area.east);
        for(String endpoint : new String[]{OVERPASS, "https://overpass-api.de/api/interpreter?data="}) {
            try {
                JSONObject response = new JSONObject(text(endpoint+encode(query), 1500000));
                if (response.has("remark")) continue;
                JSONArray result = parseNames(area, response.getJSONArray("elements"), pack.getInt("width"),pack.getInt("height"));
                if (result.length()>0) return result;
            } catch (IOException | JSONException unavailable) {
                android.util.Log.w("Ridgeline", "Map name source unavailable", unavailable);
            }
        }
        throw new IOException("No map names returned");
    }

    static JSONArray parseNames(Area area, JSONArray elements, int width, int height) throws JSONException {
        JSONArray labels=new JSONArray();
        for(int i=0;i<elements.length();i++) {
            JSONObject element=elements.getJSONObject(i), tags=element.optJSONObject("tags");
            if(tags==null) continue;
            JSONObject center=element.optJSONObject("center");
            addLabel(area,labels,center==null?element:center,tags);
        }
        for(int i=0;i<labels.length();i++) {
            JSONObject label=labels.getJSONObject(i);
            label.put("x",label.getDouble("x")*width/GRID).put("y",label.getDouble("y")*height/GRID);
        }
        return labels;
    }

    private static void addLabel(Area area, JSONArray labels, JSONObject node, JSONObject tags) throws JSONException {
        String name = tags.optString("name");
        if (name.trim().isEmpty() || labels.length() >= 350 || !node.has("lat") || !node.has("lon")) return;
        int x = area.px(node.getDouble("lon")), y = area.py(node.getDouble("lat"));
        if (x < 0 || y < 0 || x > GRID || y > GRID) return;
        String kind = tags.has("place") ? "place" : tags.has("natural") ? "peak" : "hut";
        JSONObject label = new JSONObject().put("kind", kind).put("name", name.substring(0, Math.min(90, name.length())))
            .put("x", x).put("y", y);
        if (kind.equals("peak") && tags.optString("ele").matches("[0-9., ]{1,10}")) label.put("height", tags.getString("ele"));
        if (tags.optString("place").matches("city|town|village")) label.put("major",true);
        labels.put(label);
    }

    private static String text(String source, int max) throws IOException { return new String(bytes(source, max), StandardCharsets.UTF_8); }
    private static String encode(String text) throws IOException { return URLEncoder.encode(text, "UTF-8"); }

    private static byte[] bytes(String source, int max) throws IOException {
        HttpURLConnection request = (HttpURLConnection) new URL(source).openConnection();
        boolean search = source.startsWith("https://api.openskimap.org/");
        request.setConnectTimeout(search ? 3500 : 12000);
        request.setReadTimeout(search ? 5000 : 24000);
        request.setInstanceFollowRedirects(false);
        request.setRequestProperty("User-Agent", "Ridgeline-Ski-Tracker/1.4 (Android offline ski maps)");
        try {
            if (request.getResponseCode() != 200) throw new IOException("Map source HTTP " + request.getResponseCode());
            try (InputStream input = request.getInputStream(); ByteArrayOutputStream output = new ByteArrayOutputStream()) {
                byte[] buffer = new byte[8192];
                int count;
                while ((count = input.read(buffer)) != -1) {
                    if (output.size() + count > max) throw new IOException("Map source response is too large");
                    output.write(buffer, 0, count);
                }
                return output.toByteArray();
            }
        } finally {
            request.disconnect();
        }
    }

    private static double x(double lon) { return (lon + 180) / 360; }
    private static double y(double lat) {
        double angle = Math.toRadians(lat);
        return (1 - Math.log(Math.tan(angle) + 1 / Math.cos(angle)) / Math.PI) / 2;
    }
    private static double latitude(double y) { return Math.toDegrees(Math.atan(Math.sinh(Math.PI * (1 - 2 * y)))); }
}
