package app.ridgeline.ski;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

final class SkiTime {
    private SkiTime() {}

    // Count moving traverses between downhill stretches, with no lift, stop or GPS break in between.
    static void addSummary(JSONObject session) throws JSONException {
        JSONArray path = session.optJSONArray("path");
        if (path == null || path.length() < 2) return;
        long downhill = 0, traverse = 0, pending = 0;
        boolean onRun = false, classified = false;
        for (int i = 1; i < path.length(); i++) {
            JSONObject previous = path.optJSONObject(i - 1), point = path.optJSONObject(i);
            if (previous == null || point == null) { pending = 0; onRun = false; continue; }
            long dt = point.optLong("t") - previous.optLong("t");
            double distance = point.optDouble("d") - previous.optDouble("d");
            String mode = point.optString("mode");
            classified |= "ski".equals(mode) || "flat".equals(mode) || "lift".equals(mode);
            if (dt <= 0 || dt > 15000 || point.optBoolean("break") || !(distance > 0) || "lift".equals(mode)) {
                pending = 0; onRun = false;
            } else if ("ski".equals(mode)) {
                downhill += dt;
                if (onRun && pending <= 45000) traverse += pending;
                pending = 0;
                onRun = true;
            } else if ("flat".equals(mode) && onRun && point.optDouble("speed", distance * 1000 / dt) >= 1.2) {
                pending += dt;
            } else {
                pending = 0; onRun = false;
            }
        }
        if (classified) {
            double elapsed = session.optDouble("elapsedMillis", session.optDouble("elapsed", 0) * 1000) / 1000;
            double moving = session.optBoolean("autoPause", true) ? (downhill + traverse) / 1000.0
                : Math.max(downhill / 1000.0, session.optDouble("skiTime", 0));
            session.put("movingSkiTime", elapsed > 0 ? Math.min(elapsed, moving) : moving);
        }
    }
}
