package app.ridgeline.ski;

import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

final class Tracker {
    private static final int METRICS_VERSION = 4;
    private static final long MAX_GAP = 15_000;
    private static final long FOLLOWING_WINDOW = 10_000;
    private static final long PRECEDING_WINDOW = 10_000;
    private static final double VERTICAL_REVERSAL = 11;
    private static final double MIN_LIFT_GAIN = 25;
    private static final long MIN_LIFT_TIME = 20_000;
    private static final String SKI = "ski";
    private static final String LIFT = "lift";
    private final String id;
    private final long start;
    private final List<Recorded> route = new ArrayList<>();
    private final ArrayDeque<Fix> window = new ArrayDeque<>();
    private final ArrayDeque<Leg> pending = new ArrayDeque<>();
    private Fix previous;
    private double ski, up, total, descent, climb, maxSpeed, skiTime;
    private double maxAlt = Double.NaN, minAlt = Double.NaN;
    private double altitude = Double.NaN;
    private final DownhillGrade grade;
    private double lastAltitude = Double.NaN, secondLastAltitude = Double.NaN;
    private double verticalPivot = Double.NaN, verticalExtreme = Double.NaN;
    private int verticalDirection;
    private boolean verticalSki;
    private double runHigh = Double.NaN, runDistance, runSeconds;
    private double liftBase = Double.NaN, liftTop = Double.NaN;
    private long liftStart;
    private boolean liftConfirmed;
    java.util.function.BiPredicate<Fix,Fix> mappedLift = (a,b) -> false;
    private final ArrayDeque<Leg> ascent = new ArrayDeque<>();
    private double lastSkiSpeed = Double.NaN;
    private int runs;
    private boolean countedRun;
    private boolean breakNext, afterPause;
    private final java.util.Set<Long> pauseEnds = new java.util.HashSet<>();
    private boolean paused;
    private boolean auto;
    private String mode = "ready";
    private long elapsedBefore;
    private long resumedAt;
    private double latitude = Double.NaN, longitude = Double.NaN;

    record Fix(double lat, double lon, double alt, double accuracy, double speed, long time, long tick, double rawAlt, double g) {
        Fix(double lat, double lon, double alt, double accuracy, double speed, long time, long tick) {
            this(lat, lon, alt, accuracy, speed, time, tick, alt, Double.NaN);
        }
    }
    private record Leg(Fix from, Fix to, double distance, double speed) {
        double seconds() { return (to.tick - from.tick) / 1000.0; }
    }
    private record Recorded(double lat, double lon, double altitude, double rawAltitude, double distance,
                            long time, String mode, boolean split, double speed, double g, boolean confirmed) {
        Recorded asLift() {
            return new Recorded(lat, lon, altitude, rawAltitude, distance, time, LIFT, split, speed, g, true);
        }
    }

    Tracker(long time, long tick, boolean auto) {
        id = UUID.randomUUID().toString();
        start = time;
        resumedAt = tick;
        this.auto = auto;
        grade = new DownhillGrade();
    }

    private Tracker(JSONObject saved, long tick, boolean auto) {
        id = saved.optString("id");
        start = saved.optLong("start");
        this.auto = auto;
        elapsedBefore = saved.optLong("elapsedMillis", saved.optLong("elapsed") * 1000);
        resumedAt = tick;
        paused = "paused".equals(saved.optString("status"));
        ski = saved.optDouble("ski", 0);
        up = saved.optDouble("up", 0);
        total = saved.optDouble("total", 0);
        descent = saved.optDouble("descent", 0);
        climb = saved.optDouble("climb", 0);
        maxSpeed = saved.optDouble("maxSpeed", 0);
        skiTime = saved.optDouble("skiTime", 0);
        maxAlt = saved.optDouble("maxAlt");
        minAlt = saved.optDouble("minAlt");
        altitude = saved.optDouble("altitude");
        grade = new DownhillGrade(saved.optDouble("maxSlope"));
        latitude = saved.optDouble("lat");
        longitude = saved.optDouble("lon");
        runs = saved.optInt("runs");
        countedRun = saved.optBoolean("countedRun");
        runHigh = saved.optDouble("runHigh");
        runDistance = saved.optDouble("runDistance", 0);
        runSeconds = saved.optDouble("runSeconds", 0);
        JSONArray points = saved.optJSONArray("path");
        if (points != null) {
            for (int i = 0; i < points.length(); i++) {
                JSONObject point = points.optJSONObject(i);
                if (point == null) continue;
                if (point.optBoolean("afterPause")) pauseEnds.add(point.optLong("t"));
                route.add(new Recorded(point.optDouble("lat"), point.optDouble("lon"), point.optDouble("alt"),
                    point.optDouble("rawAlt", point.optDouble("alt")),
                    point.optDouble("d", 0), point.optLong("t"), point.optString("mode"), point.optBoolean("break"), point.optDouble("speed"), point.optDouble("g"), point.optBoolean("liftConfirmed")));
            }
        }
        breakNext = !route.isEmpty();
        afterPause = true;
    }

    static Tracker restore(JSONObject saved, long tick, boolean auto) throws JSONException {
        if (saved.optString("id").isEmpty()) return null;
        recalculate(saved, auto);
        upgradeSlope(saved);
        return new Tracker(saved, tick, auto);
    }

    static boolean hasCurrentMetrics(JSONObject session) {
        return session.optInt("metricsVersion") >= METRICS_VERSION;
    }

    /** Older recordings contain coordinates and elevations but no per-fix GNSS speed. */
    static JSONObject recalculate(JSONObject saved, boolean auto) throws JSONException {
        JSONArray points = saved.optJSONArray("path");
        if (hasCurrentMetrics(saved) || points == null || points.length() < 2) return saved;
        Tracker replay = new Tracker(saved.optLong("start"), 0, auto);
        boolean hasElevation = false;
        long last = Long.MIN_VALUE;
        double lastDistance = Double.NaN;
        for (int i = 0; i < points.length(); i++) {
            JSONObject point = points.optJSONObject(i);
            if (point == null) continue;
            double lat = point.optDouble("lat"), lon = point.optDouble("lon");
            long time = point.optLong("t");
            if (!Double.isFinite(lat) || !Double.isFinite(lon) || time <= last || time <= 0) continue;
            if (point.optBoolean("break")) {
                replay.flush();
                replay.resetSignal();
                replay.afterPause = point.optBoolean("afterPause");
            }
            double alt = point.optDouble("rawAlt", point.optDouble("alt"));
            hasElevation |= Double.isFinite(alt);
            double routeDistance = point.optDouble("d");
            replay.accept(new Fix(lat, lon, alt, 5, point.optDouble("speed"), time, time, alt, point.optDouble("g")), routeDistance - lastDistance);
            lastDistance = routeDistance;
            last = time;
        }
        if (!hasElevation || (replay.route.size() < 2 && replay.pending.isEmpty())) return saved;
        replay.flush();
        // Never replace a stored route with a partial reconstruction.
        if (replay.route.size() != points.length()) return saved;
        JSONObject computed = replay.snapshot(last, false);
        for (String key : new String[]{"metricsVersion", "autoPause", "runs", "countedRun", "runHigh",
            "runDistance", "runSeconds", "ski", "up", "total", "climb", "descent", "skiTime",
            "skiAvg", "altitude", "minAlt", "maxAlt", "slope", "maxSlope", "slopeVersion", "path"}) {
            if (computed.has(key)) saved.put(key, computed.get(key));
            else saved.remove(key);
        }
        double duration = saved.optDouble("elapsedMillis", saved.optLong("elapsed") * 1000.0) / 1000.0;
        saved.put("avg", duration > 0 ? replay.total / duration : 0);
        return saved;
    }

    static JSONObject trimmed(JSONObject original, long from, long to) throws JSONException {
        Tracker trim = new Tracker(original.getLong("start"), 0, original.optBoolean("autoPause", true));
        JSONArray path = original.getJSONArray("path");
        Fix previous = null;
        double previousDistance = 0;
        long elapsed = 0;
        for (int i = 0; i < path.length(); i++) {
            JSONObject point = path.getJSONObject(i);
            long time = point.getLong("t");
            if (time < from || time > to || (previous != null && time <= previous.time)) continue;
            double alt = point.optDouble("alt");
            double distance = point.optDouble("d", previousDistance);
            var fix = new Fix(point.getDouble("lat"), point.getDouble("lon"), alt, 0,
                point.optDouble("speed"), time, time, point.optDouble("rawAlt", alt), point.optDouble("g"));
            if (previous == null || point.optBoolean("break") || time - previous.time > MAX_GAP) {
                trim.resetSignal();
                trim.afterPause = point.optBoolean("afterPause");
                trim.record(fix, "ready", Double.NaN);
            } else {
                long millis = time - previous.time;
                double length = Math.max(0, distance - previousDistance);
                double speed = point.optDouble("speed", length * 1000 / millis);
                trim.mode = point.optString("mode", "flat");
                if (point.optBoolean("manual") && LIFT.equals(trim.mode)) trim.confirmLift();
                trim.commitRecordedLeg(new Leg(previous, fix, length, Math.max(0, speed)), point.optBoolean("manual"));
                elapsed += millis;
            }
            trim.latitude = fix.lat;
            trim.longitude = fix.lon;
            trim.altitude = alt;
            trim.maxAlt = greater(trim.maxAlt, alt);
            if (Double.isFinite(alt)) trim.minAlt = Double.isFinite(trim.minAlt) ? Math.min(trim.minAlt, alt) : alt;
            previous = fix;
            previousDistance = distance;
        }
        boolean whole = !original.has("trim");
        if (whole) elapsed = original.optLong("elapsedMillis",original.optLong("elapsed")*1000);
        JSONObject view = trim.snapshot(elapsed, false).put("id", original.getString("id"))
            .put("status", "finished").put("trim", original.optJSONArray("trim"));
        if (whole && original.has("runOverride")) view.put("runOverride", original.get("runOverride"));
        if (!whole && original.has("trimRunOverride")) view.put("runOverride", original.get("trimRunOverride"));
        JSONArray stored = original.optJSONArray("trimRunRanges");
        if (stored == null) stored = original.optJSONArray("runRanges");
        if (stored != null) {
            JSONArray retained = new JSONArray();
            JSONArray keptPath = view.getJSONArray("path");
            int leg = 1;
            for (int i = 0; i < stored.length(); i++) {
                JSONArray range = stored.getJSONArray(i);
                long first = Math.max(from, range.getLong(0)), last = Math.min(to, range.getLong(1));
                if (first >= last) continue;
                while (leg < keptPath.length()) {
                    JSONObject point = keptPath.getJSONObject(leg);
                    long time = point.getLong("t");
                    if (time > last) break;
                    JSONObject before = keptPath.getJSONObject(leg++ - 1);
                    if (before.getLong("t") >= first && !point.optBoolean("break")
                        && SKI.equals(point.optString("mode")) && point.getDouble("d") > before.getDouble("d")) {
                        retained.put(new JSONArray().put(first).put(last));
                        break;
                    }
                }
            }
            if (retained.length() > 0) view.put("runRanges", retained);
        }
        return view;
    }

    static void addChartSlopes(JSONObject saved) throws JSONException {
        JSONArray points = saved.optJSONArray("path");
        if (points == null) return;
        DownhillGrade grade = new DownhillGrade();
        JSONObject before = null;
        for (int i = 0; i < points.length(); i++) {
            JSONObject point = points.optJSONObject(i);
            if (point != null && before != null && SKI.equals(point.optString("mode")) && !point.optBoolean("break")) {
                grade.add(before.optDouble("d"), before.optDouble("alt"), before.optLong("t"),
                    point.optDouble("d"), point.optDouble("alt"), point.optLong("t"));
                finite(point, "slope", grade.current());
            } else grade.reset();
            before = point;
        }
        saved.put("chartSlope", true);
    }

    static boolean upgradeSlope(JSONObject saved) throws JSONException {
        JSONArray points = saved.optJSONArray("path");
        if (saved.optInt("slopeVersion") >= DownhillGrade.VERSION || points == null) return false;
        DownhillGrade grade = new DownhillGrade();
        JSONObject previous = null;
        for (int i = 0; i < points.length(); i++) {
            JSONObject point = points.optJSONObject(i);
            if (previous != null && point != null && SKI.equals(point.optString("mode")) && !point.optBoolean("break")) {
                grade.add(previous.optDouble("d"), previous.optDouble("alt"), previous.optLong("t"),
                    point.optDouble("d"), point.optDouble("alt"), point.optLong("t"));
            } else {
                grade.reset();
            }
            previous = point;
        }
        saved.remove("slope");
        saved.remove("maxSlope");
        finite(saved, "maxSlope", rounded(grade.best()));
        saved.put("slopeVersion", DownhillGrade.VERSION);
        return true;
    }

    void setAuto(boolean enabled) {
        if (auto == enabled) return;
        flush();
        auto = enabled;
    }

    boolean isPaused() { return paused; }
    boolean hasRoute() { return !route.isEmpty(); }
    long lastFixTick() { return previous == null ? 0 : previous.tick; }

    void pause(long tick) {
        if (paused) return;
        flush();
        elapsedBefore = elapsedMillis(tick);
        paused = true;
        resetSignal();
        afterPause = true;
    }

    void resume(long tick) {
        if (!paused) return;
        resumedAt = tick;
        paused = false;
    }

    private long elapsedMillis(long tick) {
        return elapsedBefore + (paused ? 0 : Math.max(0, tick - resumedAt));
    }

    private void resetSignal() {
        finishVertical();
        previous = null;
        window.clear();
        ascent.clear();
        lastAltitude = secondLastAltitude = Double.NaN;
        verticalPivot = verticalExtreme = Double.NaN;
        verticalDirection = 0;
        verticalSki = false;
        liftBase = liftTop = Double.NaN;
        liftConfirmed = false;
        // A stop or loss of signal cannot by itself start a new run.
        if (!countedRun) clearRunCandidate();
        lastSkiSpeed = Double.NaN;
        grade.reset();
        altitude = Double.NaN;
        breakNext = !route.isEmpty();
        mode = "ready";
    }

    void accept(Fix point) {
        accept(point, Double.NaN);
    }

    private void accept(Fix point, double recordedDistance) {
        if (paused) return;
        if (previous != null) {
            long gap = point.tick - previous.tick;
            if (gap < 1000) return;
            if (gap > MAX_GAP) {
                flush();
                resetSignal();
            }
        }
        double distance = 0, speed = 0;
        if (previous != null) {
            double seconds = (point.tick - previous.tick) / 1000.0;
            boolean replayingDistance = Double.isFinite(recordedDistance) && recordedDistance >= 0;
            distance = replayingDistance ? recordedDistance : distance(previous, point);
            speed = point.speed;
            double uncertainty = Math.min(18, Math.max(4, (point.accuracy + previous.accuracy) * .75));
            if (!Double.isFinite(speed) || speed * seconds > 4 * distance + 12) {
                speed = !replayingDistance && distance <= uncertainty ? 0 : distance / seconds;
            }
            if (distance > seconds * 58 || (distance > 14 && speed < 1 && distance / seconds > 5)) {
                return;
            }
            if (!replayingDistance) {
                if (speed < .85 && distance <= Math.max(uncertainty, seconds * 1.15)) {
                    distance = 0;
                } else if (speed == point.speed && previous.speed >= .85 && speed >= .85) {
                    // Doppler speed limits the effect of sideways position jitter and short chords at turns.
                    double integrated = (speed + previous.speed) * .5 * seconds;
                    if (Math.abs(speed - previous.speed) <= Math.max(3, speed * .45)
                        && Math.abs(integrated - distance) <= uncertainty) {
                        distance = .3 * distance + .7 * integrated;
                    }
                }
            }
        }
        double filtered = filterAltitude(point.alt);
        Fix fix = new Fix(point.lat, point.lon, filtered, point.accuracy, point.speed, point.time, point.tick, point.rawAlt, point.g);
        if (previous == null) record(fix, "ready", Double.NaN);
        else pending.addLast(new Leg(previous, fix, distance, Math.max(0, Math.min(speed, 58))));
        latitude = point.lat;
        longitude = point.lon;
        altitude = filtered;
        if (Double.isFinite(altitude)) {
            maxAlt = Double.isFinite(maxAlt) ? Math.max(maxAlt, altitude) : altitude;
            minAlt = Double.isFinite(minAlt) ? Math.min(minAlt, altitude) : altitude;
        }
        window.addLast(fix);
        previous = fix;
        while (!pending.isEmpty() && point.tick - pending.peekFirst().to.tick >= FOLLOWING_WINDOW) {
            commit(pending.removeFirst());
        }
    }

    void segment() { flush(); resetSignal(); }

    void flush() {
        while (!pending.isEmpty()) commit(pending.removeFirst());
    }

    private double filterAltitude(double measured) {
        if (!Double.isFinite(measured)) return Double.NaN;
        double middle = measured;
        if (Double.isFinite(secondLastAltitude)) {
            middle = Math.max(Math.min(lastAltitude, secondLastAltitude),
                Math.min(Math.max(lastAltitude, secondLastAltitude), measured));
        } else if (Double.isFinite(lastAltitude)) {
            middle = (lastAltitude + measured) / 2;
        }
        secondLastAltitude = lastAltitude;
        lastAltitude = measured;
        return Double.isFinite(altitude) ? altitude + .55 * (middle - altitude) : middle;
    }

    private void commit(Leg leg) {
        long beginning = leg.to.tick - PRECEDING_WINDOW;
        while (window.size() > 2 && window.peekFirst().tick < beginning) window.removeFirst();
        Fix first = null;
        Fix nearStart = null, nearEnd = null;
        Fix last = leg.to;
        double horizontal = 0;
        Fix prior = null;
        for (Fix candidate : window) {
            if (!Double.isFinite(candidate.alt)) continue;
            if (first == null) first = candidate;
            if (candidate.tick >= leg.from.tick - 4000 && candidate.tick <= leg.to.tick + 4000) {
                if (nearStart == null) nearStart = candidate;
                nearEnd = candidate;
            }
            if (prior != null) horizontal += distance(prior, candidate);
            prior = candidate;
            last = candidate;
            if (candidate.tick >= leg.to.tick + FOLLOWING_WINDOW) break;
        }
        double rise = first == null ? Double.NaN : last.alt - first.alt;
        double observed = first == null ? 0 : (last.tick - first.tick) / 1000.0;
        double localRise = nearStart == null ? Double.NaN : nearEnd.alt - nearStart.alt;
        mode = classify(leg, rise, localRise, observed, horizontal);
        commitRecordedLeg(leg, false);
    }

    private void commitRecordedLeg(Leg leg, boolean manual) {
        if (!liftConfirmed && !manual) checkShortLift(leg);
        else ascent.clear();
        total += leg.distance;
        boolean uphill = mode.equals(LIFT);
        boolean downhill = mode.equals(SKI);
        if (uphill) up += leg.distance;
        if (leg.distance > 0 && (downhill || (!auto && leg.speed >= .9))) {
            ski += leg.distance;
            skiTime += leg.seconds();
            if (Double.isFinite(lastSkiSpeed)) maxSpeed = Math.max(maxSpeed, Math.min(lastSkiSpeed, leg.speed));
            lastSkiSpeed = leg.speed;
        } else {
            lastSkiSpeed = Double.NaN;
        }
        if (downhill) grade.add(total - leg.distance, leg.from.alt, leg.from.tick, total, leg.to.alt, leg.to.tick);
        else grade.reset();
        updateRun(leg, uphill, downhill);
        if (leg.distance > 0 || uphill) measureVertical(leg.from.alt, leg.to.alt, downhill || !auto);
        record(leg.to, mode, leg.distance == 0 ? 0 : leg.speed);
    }

    // A small rise alone is usually a roller. Look for a cable-like trajectory
    // over a continuous stretch, including shallow legs classified as flat.
    private void checkShortLift(Leg leg) {
        if (SKI.equals(mode) || leg.seconds() > 6 ||
            !Double.isFinite(leg.from.alt) || !Double.isFinite(leg.to.alt)) {
            ascent.clear();
            return;
        }
        ascent.addLast(leg);
        while (leg.to.tick - ascent.getFirst().from.tick > 75_000) ascent.removeFirst();
        if (ascent.size() < 9) return;
        // A slow tow can travel less than GPS uncertainty between fixes.
        // Measure motion over longer chords so a missing Doppler reading or
        // a single zero-distance fix does not reset the entire ascent.
        Fix base = null;
        double high = leg.to.alt;
        int count = 0, blocks = 0;
        double length = 0, slowest = Double.POSITIVE_INFINITY, fastest = 0;
        double reported = 0, sumSquares = 0, duration = 0;
        Fix end = leg.to;
        var samples = ascent.descendingIterator();
        while (samples.hasNext()) {
            Leg sample = samples.next();
            count++;
            if (sample.from.alt > high + 3) return;
            high = Math.max(high, sample.from.alt);
            if (sample.speed > 0) {
                duration += sample.seconds();
                reported += sample.speed * sample.seconds();
                sumSquares += sample.speed * sample.speed * sample.seconds();
            }
            double span = (end.tick - sample.from.tick) / 1000.0;
            if (span < 10) continue;
            double chord = distance(sample.from, end);
            double speed = chord / span;
            if (speed < 1.05 || speed > 7.5 || end.alt < sample.from.alt - 1.5) return;
            slowest = Math.min(slowest, speed);
            fastest = Math.max(fastest, speed);
            if (fastest > slowest * 1.75) return;
            length += chord;
            blocks++;
            end = sample.from;
            double seconds = (leg.to.tick - end.tick) / 1000.0;
            double gain = leg.to.alt - end.alt;
            if (blocks < 3 || count < 9 || seconds < 30 || length < 55 || gain < 8) continue;
            // Accept smaller gains only along a mapped cable. Keep the same
            // speed stability, straightness and sustained climb checks below.
            if ((seconds < 32 || length < 75 || gain < 12) &&
                !mappedLift.test(end, leg.to)) continue;
            if (distance(end, leg.to) < .95 * length || gain < .045 * length ||
                length / seconds < 1.5) return;
            if (duration >= seconds * .7) {
                double mean = reported / duration;
                if (sumSquares / duration - mean * mean > .055 * mean * mean) return;
            }
            long mid = end.tick + (leg.to.tick - end.tick) / 2;
            double middle = end.alt;
            for (Leg part : ascent) if (part.to.tick <= mid) middle = part.to.alt;
            if (middle - end.alt >= gain * .20 && leg.to.alt - middle >= gain * .20) {
                base = end;
                break;
            }
        }
        if (base == null) return;

        // Only flat and uphill legs are eligible, so ski distance is unchanged.
        // Backfill the approach to confirmation for replay and lift distance.
        for (int i = route.size() - count + 1; i < route.size(); i++) {
            Recorded point = route.get(i);
            if (!LIFT.equals(point.mode)) up += point.distance - route.get(i - 1).distance;
            route.set(i, point.asLift());
        }
        liftBase = base.alt;
        liftStart = base.tick;
        liftTop = high;
        mode = LIFT;
        confirmLift();
    }

    private void confirmLift() {
        liftConfirmed = true;
        countedRun = false;
        clearRunCandidate();
        ascent.clear();
    }

    private String classify(Leg leg, double rise, double localRise, double seconds, double horizontal) {
        if (seconds >= 7) {
            // Keep shallow stretches of an already confirmed ride together.
            if (liftConfirmed && leg.speed >= 1.15 && leg.speed <= 7.5 &&
                rise >= 2 && localRise >= 0 && leg.to.alt >= liftTop - 2) return LIFT;
            if (horizontal >= 12 && localRise >= 1 && rise >= Math.max(7, seconds * .38)
                && rise / horizontal >= .06) return LIFT;
            if (leg.speed >= 1.05 && (localRise <= -4 || localRise <= 1 && rise <= -Math.max(4, seconds * .15))) return SKI;
            if (mode.equals(LIFT) && localRise >= 1 && rise >= 2) return LIFT;
        }
        if (leg.speed >= 2.8 && (!Double.isFinite(rise) || (countedRun || mode.equals(SKI)) && rise <= 2)) return SKI;
        return "flat";
    }

    private void updateRun(Leg leg, boolean uphill, boolean downhill) {
        if (uphill && Double.isFinite(leg.from.alt) && Double.isFinite(leg.to.alt)) {
            if (!Double.isFinite(liftBase)) {
                liftBase = liftTop = leg.from.alt;
                liftStart = leg.from.tick;
            }
            liftTop = Math.max(liftTop, leg.to.alt);
            if (!liftConfirmed && liftTop - liftBase >= MIN_LIFT_GAIN && leg.to.tick - liftStart >= MIN_LIFT_TIME) {
                confirmLift();
            }
        } else if (downhill) {
            if (Double.isFinite(liftTop) && (!Double.isFinite(leg.to.alt) || leg.to.alt <= liftTop - 5)) {
                liftBase = liftTop = Double.NaN;
                liftConfirmed = false;
            }
            if (countedRun) return;
            runDistance += leg.distance;
            runSeconds += leg.seconds();
            runHigh = greater(runHigh, leg.from.alt);
            double drop = runHigh - leg.to.alt;
            if (runSeconds >= 7 && (drop >= 10 && runDistance >= 35 || drop >= 6 && runDistance >= 110
                || !Double.isFinite(runHigh) && runDistance >= 160 && runSeconds >= 18)) {
                runs++;
                countedRun = true;
            }
        } else if (!liftConfirmed && leg.to.alt < liftTop - VERTICAL_REVERSAL) {
            liftBase = liftTop = Double.NaN;
        }
    }

    private void clearRunCandidate() {
        runHigh = Double.NaN;
        runDistance = runSeconds = 0;
    }

    private void measureVertical(double from, double to, boolean skiLeg) {
        if (!Double.isFinite(to)) return;
        if (!Double.isFinite(verticalPivot)) verticalPivot = Double.isFinite(from) ? from : to;
        if (verticalDirection == 0) {
            if (Math.abs(to - verticalPivot) < VERTICAL_REVERSAL) {
                verticalSki |= skiLeg;
                return;
            }
            verticalDirection = to > verticalPivot ? 1 : -1;
            verticalExtreme = to;
            verticalSki |= skiLeg;
            return;
        }
        if (verticalDirection * (to - verticalExtreme) >= 0) {
            verticalExtreme = to;
            verticalSki |= skiLeg;
        } else if (Math.abs(to - verticalExtreme) >= VERTICAL_REVERSAL) {
            finishVertical();
            verticalPivot = verticalExtreme;
            verticalExtreme = to;
            verticalDirection = -verticalDirection;
            verticalSki = skiLeg;
        } else if (verticalDirection < 0) {
            verticalSki |= skiLeg;
        }
    }

    private void finishVertical() {
        if (verticalDirection > 0) climb += verticalExtreme - verticalPivot;
        if (verticalDirection < 0 && verticalSki) descent += verticalPivot - verticalExtreme;
    }

    private static double greater(double left, double right) {
        if (!Double.isFinite(left)) return right;
        return Double.isFinite(right) ? Math.max(left, right) : left;
    }

    private void record(Fix fix, String kind, double speed) {
        if (afterPause && breakNext) pauseEnds.add(fix.time);
        afterPause = false;
        route.add(new Recorded(fix.lat, fix.lon, fix.alt, fix.rawAlt, total, fix.time, kind, breakNext, speed, fix.g, LIFT.equals(kind) && liftConfirmed));
        breakNext = false;
    }

    JSONObject snapshot(long tick, boolean compact) throws JSONException {
        JSONObject output = new JSONObject();
        double elapsed = elapsedMillis(tick) / 1000.0;
        output.put("id", id).put("start", start).put("metricsVersion", METRICS_VERSION)
            .put("slopeVersion", DownhillGrade.VERSION).put("autoPause", auto)
            .put("status", paused ? "paused" : previous == null || tick - previous.tick > MAX_GAP ? "waiting" : mode)
            .put("elapsed", elapsedMillis(tick) / 1000).put("elapsedMillis", elapsedMillis(tick))
            .put("ski", ski).put("up", up).put("total", total)
            .put("climb", climb + (verticalDirection > 0 ? verticalExtreme - verticalPivot : 0))
            .put("descent", descent + (verticalDirection < 0 && verticalSki ? verticalPivot - verticalExtreme : 0))
            .put("maxSpeed", maxSpeed).put("skiTime", skiTime)
            .put("skiAvg", skiTime == 0 ? 0 : ski / skiTime).put("avg", elapsed == 0 ? 0 : total / elapsed)
            .put("runs", runs).put("countedRun", countedRun).put("runDistance", runDistance).put("runSeconds", runSeconds);
        finite(output, "runHigh", runHigh);
        finite(output, "lat", latitude);
        finite(output, "lon", longitude);
        finite(output, "altitude", altitude);
        finite(output, "maxAlt", maxAlt);
        finite(output, "minAlt", minAlt);
        finite(output, "slope", rounded(grade.current()));
        finite(output, "maxSlope", rounded(grade.best()));
        JSONArray points = new JSONArray();
        int stride = compact ? Math.max(1, (route.size() + 699) / 700) : 1;
        if (stride > 1) output.put("compactRoute", true);
        for (int i = 0; i < route.size(); i++) {
            Recorded point = route.get(i);
            boolean boundary = i > 0 && !point.mode.equals(route.get(i - 1).mode)
                || i + 1 < route.size() && (route.get(i + 1).split || !point.mode.equals(route.get(i + 1).mode));
            if (i % stride != 0 && !point.split && !boundary && i != route.size() - 1) continue;
            JSONObject entry = new JSONObject().put("lat", point.lat).put("lon", point.lon)
                .put("d", point.distance).put("t", point.time).put("mode", point.mode);
            finite(entry, "alt", point.altitude);
            finite(entry, "speed", point.speed);
            finite(entry, "g", point.g);
            if (!compact && point.rawAltitude != point.altitude) finite(entry, "rawAlt", point.rawAltitude);
            if (point.confirmed) entry.put("liftConfirmed", true);
            if (point.split && pauseEnds.contains(point.time)) entry.put("afterPause", true);
            if (point.split) entry.put("break", true);
            points.put(entry);
        }
        return output.put("path", points);
    }

    private static void finite(JSONObject item, String key, double value) throws JSONException {
        if (Double.isFinite(value)) item.put(key, value);
    }

    private static double rounded(double value) {
        return Double.isFinite(value) ? Math.round(value) : Double.NaN;
    }

    static double distance(Fix from, Fix to) {
        double start = Math.toRadians(from.lat);
        double end = Math.toRadians(to.lat);
        double lat = Math.sin((end - start) / 2);
        double lon = Math.sin(Math.toRadians(to.lon - from.lon) / 2);
        double arc = lat * lat + Math.cos(start) * Math.cos(end) * lon * lon;
        return 12_742_000 * Math.asin(Math.sqrt(Math.min(1, arc)));
    }
}
