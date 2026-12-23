package app.ridgeline.ski;

import android.hardware.SensorManager;
import android.location.Location;
import android.os.Build;

final class Elevation {
    private double pressureHeight = Double.NaN;
    private double offset = Double.NaN;
    private double gpsHeight = Double.NaN;
    private Boolean seaLevel;
    private long pressureTick;
    private long gpsTick;
    private double lastAbsolute = Double.NaN;
    private double earlierAbsolute = Double.NaN;

    void pressure(float hectopascals, long tick) {
        if (hectopascals < 300 || hectopascals > 1150) return;
        double height = SensorManager.getAltitude(SensorManager.PRESSURE_STANDARD_ATMOSPHERE, hectopascals);
        pressureHeight = Double.isFinite(pressureHeight) && tick - pressureTick < 10_000
            ? pressureHeight * .74 + height * .26 : height;
        pressureTick = tick;
    }

    double altitude(Location fix, long tick) {
        boolean hasSeaLevel = Build.VERSION.SDK_INT >= 34 && fix.hasMslAltitude();
        boolean reasonable = !fix.hasVerticalAccuracy() || fix.getVerticalAccuracyMeters() <= 25;
        if (hasSeaLevel && (seaLevel == null || seaLevel) && fix.hasMslAltitudeAccuracy()) {
            reasonable = fix.getMslAltitudeAccuracyMeters() <= 25;
        }
        double absolute = Double.NaN;
        // Stick with one altitude reference throughout the recording.
        if (seaLevel == null && reasonable && (hasSeaLevel || fix.hasAltitude())) seaLevel = hasSeaLevel;
        if (reasonable && Boolean.TRUE.equals(seaLevel) && hasSeaLevel) absolute = fix.getMslAltitudeMeters();
        else if (reasonable && Boolean.FALSE.equals(seaLevel) && fix.hasAltitude()) absolute = fix.getAltitude();

        if (Double.isFinite(absolute)) {
            boolean continuous = Double.isFinite(gpsHeight) && tick - gpsTick < 15_000;
            if (!continuous) lastAbsolute = earlierAbsolute = Double.NaN;
            double supported = Double.isFinite(earlierAbsolute)
                ? Math.max(Math.min(lastAbsolute, earlierAbsolute), Math.min(Math.max(lastAbsolute, earlierAbsolute), absolute))
                : absolute;
            earlierAbsolute = lastAbsolute;
            lastAbsolute = absolute;
            gpsHeight = continuous ? gpsHeight * .42 + supported * .58 : supported;
            gpsTick = tick;
        }
        double recentGps = tick - gpsTick < 15_000 ? gpsHeight : Double.NaN;
        if (!Double.isFinite(pressureHeight) || tick - pressureTick > 8_000) {
            offset = Double.NaN;
            return recentGps;
        }
        if (!Double.isFinite(offset) && Double.isFinite(recentGps)) offset = recentGps - pressureHeight;
        if (!Double.isFinite(offset)) return recentGps;

        if (Double.isFinite(absolute) && fix.hasVerticalAccuracy() && fix.getVerticalAccuracyMeters() <= 10) {
            double correction = Math.max(-.15, Math.min(.15, (absolute - pressureHeight - offset) * .004));
            offset += correction;
        }
        return pressureHeight + offset;
    }
}
