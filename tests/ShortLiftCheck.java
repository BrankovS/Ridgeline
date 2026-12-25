package app.ridgeline.ski;

import org.json.JSONObject;

// Run with Tracker, DownhillGrade and Android org.json on the JVM.
public final class ShortLiftCheck {
    private static final long START = 1_798_000_000_000L;
    private final Tracker tracker = new Tracker(START, 0, true);
    private long time;
    private double altitude = 2038, north;

    private void leg(int seconds, double change, double speed, String shape) {
        for (int i = 0; i < seconds; i += 2) {
            double velocity = speed + .1 * Math.sin(i);
            if ("variable".equals(shape)) velocity += i % 8 < 4 ? 1.5 : -1.5;
            if ("gap".equals(shape) && i == seconds / 2) time += 20000;
            double reported = altitude + .9 * Math.sin(i * .6);
            if ("step".equals(shape) && i >= seconds / 2) reported += 17;
            tracker.accept(new Tracker.Fix(47.25 + north / 111195, 10.1, reported, 4,
                Math.max(0, velocity), START + time, time));
            north += velocity * 2 * ("turn".equals(shape) && i >= seconds / 2 ? -1 : 1);
            altitude += change * 2 / seconds;
            time += 2000;
        }
        if ("step".equals(shape)) altitude += 17;
    }

    private JSONObject route(String shape, double rise, int seconds, double speed, boolean second) throws Exception {
        leg(410, -380, 7, "");
        leg(24, 0, 0, "");
        leg(seconds, rise, speed, shape);
        leg(14, 0, 0, "");
        leg(48, -32, 6, "");
        if (second) {
            leg(90, 68, 3, "");
            leg(60, -45, 6, "");
        }
        tracker.flush();
        return tracker.snapshot(time, false);
    }

    private static void expect(JSONObject data, int count, String name) throws Exception {
        int actual = data.getInt("runs");
        if (actual != count) throw new AssertionError(name + " expected " + count + ", saw " + actual);
    }

    private static void pauseCheck() throws Exception {
        Tracker tracker = new Tracker(START, 0, true);
        for (int i = 0; i < 60; i++) {
            long t = i * 2000L + (i >= 30 ? 18000 : 0);
            if (i == 30) {
                tracker.pause(59000);
                tracker.resume(77500);
            }
            tracker.accept(new Tracker.Fix(47 + t * .003 / 111195, 10, 1700 + t * .001, 3, 3, START + t, t));
        }
        tracker.flush();
        JSONObject saved = tracker.snapshot(140000, false);
        JSONObject restored = Tracker.restore(saved, 150000, true).snapshot(150000, false);
        JSONObject replay = Tracker.recalculate(saved.put("metricsVersion", 3), true);
        for (JSONObject data : new JSONObject[]{restored, replay}) {
            JSONObject point = data.getJSONArray("path").getJSONObject(30);
            if (!point.getBoolean("afterPause") || !point.getBoolean("break"))
                throw new AssertionError("manual pause lost");
        }
    }

    public static void main(String[] args) throws Exception {
        pauseCheck();
        ShortLiftCheck mapped = new ShortLiftCheck();
        LiftLines lines = new LiftLines();
        lines.add(new JSONObject("""
            {"bounds":[10.09,47.26,10.11,47.30],"width":560,"height":560,
             "skiTracks":[{"kind":"lift","path":"M280,560 280,0"}]}
            """));
        Tracker.Fix start = new Tracker.Fix(47.27,10.1,1700,4,3,START,0);
        if (lines.follows(start,new Tracker.Fix(47.27,10.102,1710,4,3,START+44000,44000)))
            throw new AssertionError("Crossing a lift is not riding it");
        mapped.tracker.mappedLift = lines::follows;
        expect(mapped.route("steady", 10, 44, 2.8, false), 2, "mapped gentle tow");
        ShortLiftCheck rolling = new ShortLiftCheck();
        rolling.tracker.mappedLift = lines::follows;
        expect(rolling.route("variable", 10, 44, 2.8, false), 1, "variable speed near cable");
        JSONObject day = new ShortLiftCheck().route("steady", 19, 76, 3, true);
        expect(day, 3, "short lift then ordinary lift");
        expect(new ShortLiftCheck().route("steady", 18, 44, 2.8, false), 2, "short tow");
        for (String shape : new String[]{"turn","variable","gap","step","stationary","roller"}) {
            double rise = shape.equals("step") ? 0 : shape.equals("roller") ? 9 : 18;
            expect(new ShortLiftCheck().route(shape, rise, 56, shape.equals("stationary") ? 0 : 3, false), 1, shape);
        }
        System.out.println(day);
        int samples = day.getJSONArray("path").length();
        day.put("metricsVersion", 2).put("runs", 2).put("runOverride", 4);
        Tracker.recalculate(day, true);
        expect(day, 3, "reprocessing");
        if (day.getInt("runOverride") != 4 || day.getJSONArray("path").length() != samples)
            throw new AssertionError("manual edit or samples lost");
        System.out.println(day);
    }
}
