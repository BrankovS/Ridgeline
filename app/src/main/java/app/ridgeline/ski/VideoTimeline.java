package app.ridgeline.ski;

import java.util.ArrayList;
import java.util.List;
import org.json.JSONArray;
import org.json.JSONObject;

final class VideoTimeline {
    private static final long MAX_GAP_MS = 15_000;
    private final List<Point> points = new ArrayList<>();

    record Point(long time, double distance, double x, double y, boolean split) {}
    record Reading(double metersPerSecond, double x, double y) {}

    VideoTimeline(JSONObject session) {
        long start = session.optLong("start");
        JSONArray path = session.optJSONArray("path");
        if (path == null) return;
        double lon0 = 0, lat0 = 0, longitudeScale = 1;
        for (int i = 0; i < path.length(); i++) {
            JSONObject item = path.optJSONObject(i);
            if (item == null) continue;
            double lat = item.optDouble("lat"), lon = item.optDouble("lon"), distance = item.optDouble("d");
            long wall = item.optLong("t");
            if (!Double.isFinite(lat) || Math.abs(lat) > 90 || !Double.isFinite(lon) || Math.abs(lon) > 180
                || !Double.isFinite(distance) || wall <= 0 || start <= 0) continue;
            long time = wall - start;
            if (points.isEmpty()) {
                lon0 = lon;
                lat0 = lat;
                longitudeScale = Math.cos(Math.toRadians(lat));
            }
            Point previous = points.isEmpty() ? null : points.get(points.size() - 1);
            if (previous != null && time <= previous.time) continue;
            boolean split = previous == null || item.optBoolean("break") || time - previous.time > MAX_GAP_MS
                || distance < previous.distance;
            double dx = (lon - lon0 + 540) % 360 - 180;
            points.add(new Point(time, distance, dx * longitudeScale, lat0 - lat, split));
        }
    }

    List<Point> points() { return points; }

    boolean overlaps(long beginning, long end) {
        for (int i = 1; i < points.size(); i++) {
            Point point = points.get(i);
            if (!point.split && point.time > beginning && points.get(i - 1).time < end) return true;
        }
        return false;
    }

    Reading at(long time) {
        int low = 0, high = points.size() - 1;
        while (low <= high) {
            int middle = (low + high) >>> 1;
            if (points.get(middle).time < time) low = middle + 1;
            else high = middle - 1;
        }
        if (low >= points.size()) return null;
        Point right = points.get(low);
        if (right.time == time && (low == 0 || right.split)) {
            return new Reading(Double.NaN, right.x, right.y);
        }
        if (low == 0 || right.split) return null;
        Point left = points.get(low - 1);
        double fraction = (time - left.time) / (double) (right.time - left.time);
        int start = low - 1, end = low;
        while (start > 0 && !points.get(start).split && time - points.get(start - 1).time <= 2600) start--;
        while (end + 1 < points.size() && !points.get(end + 1).split && points.get(end + 1).time - time <= 2600) end++;
        Point a = points.get(start), b = points.get(end);
        double speed = (b.distance - a.distance) * 1000 / (b.time - a.time);
        if (speed < 0 || speed > 60) speed = Double.NaN;
        return new Reading(speed, left.x + fraction * (right.x - left.x), left.y + fraction * (right.y - left.y));
    }
}
