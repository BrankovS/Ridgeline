package app.ridgeline.ski;

import java.util.ArrayList;
import java.util.Collections;

final class DownhillGrade {
    static final int VERSION = 2;
    private static final double BASELINE_METERS = 50;
    private static final double MIN_SPAN_METERS = 45;
    private static final double MAX_SPAN_METERS = 85;
    private static final long MAX_GAP_MILLIS = 15_000;
    private final ArrayList<Sample> window = new ArrayList<>();
    private double current = Double.NaN;
    private double previous = Double.NaN;
    private double previousDistance = Double.NaN;
    private double best;

    private record Sample(double distance, double altitude, long time) {}

    DownhillGrade() { this(Double.NaN); }

    DownhillGrade(double priorBest) { best = priorBest; }

    void reset() {
        window.clear();
        current = previous = previousDistance = Double.NaN;
    }

    void add(double fromDistance, double fromAltitude, long fromTime, double distance, double altitude, long time) {
        if (!Double.isFinite(fromAltitude) || !Double.isFinite(altitude) || !Double.isFinite(distance)
            || !Double.isFinite(fromDistance) || distance <= fromDistance || time <= fromTime || time - fromTime > MAX_GAP_MILLIS) {
            reset();
            return;
        }
        if (window.isEmpty()) window.add(new Sample(fromDistance, fromAltitude, fromTime));
        Sample last = window.get(window.size() - 1);
        if (distance - last.distance < 3) return;
        if (time - last.time > MAX_GAP_MILLIS) {
            reset();
            window.add(new Sample(fromDistance, fromAltitude, fromTime));
        }
        window.add(new Sample(distance, altitude, time));

        // Keep enough of the same descent to measure a pitch at every skiing speed.
        while (window.size() > 4 && distance - window.get(1).distance >= BASELINE_METERS) window.remove(0);
        Sample first = window.get(0);
        if (distance - first.distance > MAX_SPAN_METERS || time - first.time > 35_000) {
            window.remove(0);
            current = previous = previousDistance = Double.NaN;
            return;
        }
        if (window.size() < 4 || distance - first.distance < MIN_SPAN_METERS || time - first.time < 4000) return;

        double estimate = estimate(window);
        ArrayList<Double> intercepts = new ArrayList<>();
        for (Sample sample : window) intercepts.add(sample.altitude + estimate * (sample.distance - first.distance));
        double intercept = median(intercepts);
        ArrayList<Sample> consistent = new ArrayList<>();
        // A pitch must still have a long enough baseline after rejecting off-trend altitude fixes.
        for (int i = 0; i < window.size(); i++) {
            Sample sample = window.get(i);
            double residual = sample.altitude + estimate * (sample.distance - first.distance) - intercept;
            if (Math.abs(residual) <= Math.max(3.5, (distance - first.distance) * .065)) consistent.add(sample);
        }
        double angle = Double.NaN;
        if (consistent.size() >= 4
            && consistent.get(consistent.size() - 1).distance - consistent.get(0).distance >= MIN_SPAN_METERS) {
            angle = Math.toDegrees(Math.atan(estimate(consistent)));
        }
        current = angle > 0 && angle <= 65 ? angle : Double.NaN;
        if (!Double.isFinite(current)) {
            previous = previousDistance = Double.NaN;
        } else if (!Double.isFinite(previous) || distance - previousDistance >= 8) {
            if (Double.isFinite(previous)) {
                double supported = Math.min(previous, current);
                best = Double.isFinite(best) ? Math.max(best, supported) : supported;
            }
            previous = current;
            previousDistance = distance;
        }
    }

    private static double estimate(ArrayList<Sample> samples) {
        ArrayList<Double> grades = new ArrayList<>();
        for (int i = 0; i < samples.size() - 1; i++) {
            Sample lowerDistance = samples.get(i);
            for (int j = i + 1; j < samples.size(); j++) {
                Sample higherDistance = samples.get(j);
                double baseline = higherDistance.distance - lowerDistance.distance;
                if (baseline >= 20) grades.add((lowerDistance.altitude - higherDistance.altitude) / baseline);
            }
        }
        return grades.isEmpty() ? Double.NaN : median(grades);
    }

    private static double median(ArrayList<Double> values) {
        Collections.sort(values);
        int middle = values.size() / 2;
        return (values.get(middle) + values.get((values.size() - 1) / 2)) / 2;
    }

    double current() { return current; }

    double best() { return best; }
}
