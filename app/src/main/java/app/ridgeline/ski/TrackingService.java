package app.ridgeline.ski;

import android.Manifest;
import android.annotation.SuppressLint;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.hardware.Sensor;
import android.hardware.SensorEvent;
import android.hardware.SensorEventListener;
import android.hardware.SensorManager;
import android.location.Location;
import android.location.LocationListener;
import android.location.LocationManager;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.PowerManager;
import android.os.SystemClock;
import android.util.Log;
import java.io.IOException;
import org.json.JSONException;

public final class TrackingService extends Service implements LocationListener, SensorEventListener {
    static final String EVENT = "app.ridgeline.ski.EVENT";
    static final String PREFS = "ridgeline";
    private static final String CHANNEL = "ski-recording";
    private static final int NOTICE = 18;
    static volatile String frame = "{}";
    static volatile String activeId = "";
    private final Handler handler = new Handler(Looper.getMainLooper());
    private final Elevation elevation = new Elevation();
    private Tracker tracker;
    private LocationManager locations;
    private SensorManager sensors;
    private double accelerationG = Double.NaN;
    private long accelerationTick;
    private PowerManager.WakeLock recordingLock;
    private Sessions sessions;
    private long lastCheckpoint;
    private String previousStatus = "";
    private boolean listening;

    private final Runnable clock = new Runnable() {
        @Override public void run() {
            if (tracker == null) return;
            long time = SystemClock.elapsedRealtime();
            update(time);
            if (time - lastCheckpoint >= 15_000) checkpoint(time);
            handler.postDelayed(this, 1000);
        }
    };

    @Override public void onCreate() {
        super.onCreate();
        sessions = new Sessions(this);
        locations = getSystemService(LocationManager.class);
        sensors = getSystemService(SensorManager.class);
        recordingLock = getSystemService(PowerManager.class)
            .newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "Ridgeline:ActiveSkiRecording");
        getSystemService(NotificationManager.class).createNotificationChannel(
            new NotificationChannel(CHANNEL, "Ski recording", NotificationManager.IMPORTANCE_LOW));
    }

    private void loadLiftLines(Tracker target) {
        var maps = new OfflineMaps(this);
        new Thread(() -> {
            LiftLines lines = new LiftLines();
            var areas = maps.list();
            for (int i=-1; i<areas.length(); i++) {
                try {
                    String id = i<0 ? "faschina" : areas.getJSONObject(i).getString("id");
                    lines.add(new org.json.JSONObject(maps.pack(id)));
                } catch (Exception ignored) { /* GPS detection still works without this area. */ }
            }
            handler.post(() -> { if (tracker == target) target.mappedLift = lines::follows; });
        }, "Offline lift lines").start();
    }

    @Override public int onStartCommand(Intent intent, int flags, int startId) {
        String action = intent == null ? "restore" : intent.getAction();
        if (action == null) action = "restore";
        long tick = SystemClock.elapsedRealtime();
        if (tracker == null && (action.equals("start") || action.equals("restore"))) {
            if (checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION) != android.content.pm.PackageManager.PERMISSION_GRANTED) {
                event("permission");
                stopSelf(startId);
                return START_NOT_STICKY;
            }
            boolean auto = autoPause();
            try {
                tracker = Tracker.restore(sessions.draft(), tick, auto);
                if (tracker == null && action.equals("start")) tracker = new Tracker(System.currentTimeMillis(), tick, auto);
                if (tracker == null) {
                    stopSelf(startId);
                    return START_NOT_STICKY;
                }
                if (Build.VERSION.SDK_INT >= 29) startForeground(NOTICE, notification("waiting"), ServiceInfo.FOREGROUND_SERVICE_TYPE_LOCATION);
                else startForeground(NOTICE, notification("waiting"));
                loadLiftLines(tracker);
                if (!tracker.isPaused()) subscribe();
                update(tick);
                checkpoint(tick);
                handler.postDelayed(clock, 1000);
            } catch (IOException | JSONException | RuntimeException error) {
                Log.e("Ridgeline", "Unable to start tracking", error);
                unsubscribe();
                event("unavailable");
                tracker = null;
                stopSelf(startId);
                return START_NOT_STICKY;
            }
        } else if (tracker != null) {
            switch (action) {
                case "pause":
                    tracker.pause(tick);
                    unsubscribe();
                    checkpoint(tick);
                    break;
                case "resume":
                    try {
                        subscribe();
                        tracker.resume(tick);
                        checkpoint(tick);
                    } catch (RuntimeException error) {
                        event("unavailable");
                    }
                    break;
                case "auto":
                    tracker.setAuto(autoPause());
                    previousStatus = "";
                    break;
                case "save":
                    return finish(tick, true);
                case "discard":
                    return finish(tick, false);
                default:
                    break;
            }
            update(tick);
        } else {
            stopSelf(startId);
            return START_NOT_STICKY;
        }
        return START_STICKY;
    }

    private int finish(long tick, boolean save) {
        try {
            tracker.flush();
            if (save && tracker.hasRoute()) sessions.save(tracker.snapshot(tick, false));
            else sessions.discard();
        } catch (IOException | JSONException error) {
            Log.e("Ridgeline", "Unable to finish recording", error);
            event("storage");
            return START_STICKY;
        }
        boolean hasRoute = tracker.hasRoute();
        tracker = null;
        frame = "{}";
        activeId = "";
        handler.removeCallbacks(clock);
        unsubscribe();
        stopForeground(STOP_FOREGROUND_REMOVE);
        stopSelf();
        SkiWidgets.refresh(this, true);
        event(save ? hasRoute ? "saved" : "empty" : "discarded");
        return START_NOT_STICKY;
    }

    String liveExport(String id) {
        if (tracker == null || !id.equals(activeId)) return "{}";
        try {
            return tracker.snapshot(SystemClock.elapsedRealtime(), false).toString();
        } catch (JSONException error) {
            return "{}";
        }
    }

    static TrackingService current;

    private void update(long tick) {
        try {
            var snapshot = tracker.snapshot(tick, true);
            activeId = snapshot.optString("id");
            current = this;
            frame = snapshot.toString();
            String status = snapshot.optString("status");
            if (!status.equals(previousStatus)) {
                previousStatus = status;
                SkiWidgets.refresh(this, false);
                getSystemService(NotificationManager.class).notify(NOTICE, notification(status));
            }
        } catch (JSONException error) {
            Log.w("Ridgeline", "Unable to update live statistics", error);
        }
    }

    private void checkpoint(long tick) {
        lastCheckpoint = tick;
        SkiWidgets.refresh(this, false);
        try {
            sessions.checkpoint(tracker.snapshot(tick, false));
        } catch (IOException | JSONException error) {
            Log.w("Ridgeline", "Unable to checkpoint recording", error);
        }
    }

    @SuppressLint("WakelockTimeout") // Recording, pause, and service teardown control the lock lifetime.
    private void subscribe() {
        if (listening) return;
        // The pressure sensor may be non-wake-up hardware. Keep the CPU available while recording.
        recordingLock.acquire();
        try {
            locations.requestLocationUpdates(LocationManager.GPS_PROVIDER, 1600, 0, this, Looper.getMainLooper());
            Sensor pressure = sensors.getDefaultSensor(Sensor.TYPE_PRESSURE);
            if (pressure != null) sensors.registerListener(this, pressure, SensorManager.SENSOR_DELAY_NORMAL);
            Sensor accelerometer = sensors.getDefaultSensor(Sensor.TYPE_ACCELEROMETER);
            accelerationG = Double.NaN;
            if (accelerometer != null) sensors.registerListener(this, accelerometer, SensorManager.SENSOR_DELAY_GAME);
            listening = true;
        } catch (RuntimeException error) {
            unsubscribe();
            throw error;
        }
    }

    private void unsubscribe() {
        if (!listening && !recordingLock.isHeld()) return;
        listening = false;
        try {
            sensors.unregisterListener(this);
            locations.removeUpdates(this);
        } finally {
            if (recordingLock.isHeld()) recordingLock.release();
        }
    }

    @Override public void onTaskRemoved(Intent rootIntent) {
        if (tracker != null) checkpoint(SystemClock.elapsedRealtime());
        super.onTaskRemoved(rootIntent);
    }

    @Override public void onLocationChanged(Location location) {
        if (tracker == null || tracker.isPaused() || !location.hasAccuracy() || location.getAccuracy() > 35) return;
        long tick = SystemClock.elapsedRealtime();
        long fixTick = location.getElapsedRealtimeNanos() / 1_000_000;
        if (fixTick <= tracker.lastFixTick() || tick - fixTick > 8000 || fixTick > tick + 1000) return;
        boolean reliableSpeed = location.hasSpeed()
            && (!location.hasSpeedAccuracy() || location.getSpeedAccuracyMetersPerSecond() <= 2.5);
        double altitude = elevation.altitude(location, tick);
        tracker.accept(new Tracker.Fix(location.getLatitude(), location.getLongitude(), altitude,
            location.getAccuracy(), reliableSpeed ? location.getSpeed() : Double.NaN, location.getTime(), fixTick,
            altitude, Math.abs(fixTick - accelerationTick) <= 1500 ? accelerationG : Double.NaN));
    }

    @Override public void onSensorChanged(SensorEvent event) {
        if (event.sensor.getType() == Sensor.TYPE_PRESSURE) elevation.pressure(event.values[0], SystemClock.elapsedRealtime());
        if (event.sensor.getType() == Sensor.TYPE_ACCELEROMETER) {
            double x = event.values[0], y = event.values[1], z = event.values[2];
            double g = Math.sqrt(x * x + y * y + z * z) / SensorManager.GRAVITY_EARTH;
            accelerationG = Double.isFinite(accelerationG) ? .85 * accelerationG + .15 * g : g;
            accelerationTick = event.timestamp / 1_000_000;
        }
    }
    @Override public void onAccuracyChanged(Sensor sensor, int accuracy) {}

    private boolean autoPause() {
        return getSharedPreferences(PREFS, MODE_PRIVATE).getBoolean("auto", true);
    }

    private Notification notification(String status) {
        PendingIntent open = PendingIntent.getActivity(this, 0, new Intent(this, MainActivity.class), PendingIntent.FLAG_IMMUTABLE);
        boolean paused = status.equals("paused");
        Intent toggle = new Intent(this, TrackingService.class).setAction(paused ? "resume" : "pause");
        PendingIntent toggleIntent = PendingIntent.getService(this, paused ? 2 : 1, toggle, PendingIntent.FLAG_IMMUTABLE);
        String message = switch (status) {
            case "lift" -> autoPause() ? "Lift detected · downhill stats paused" : "Recording uphill movement";
            case "paused" -> "Recording paused";
            case "waiting" -> "Waiting for GPS";
            case "ski" -> "Recording descent";
            default -> "Recording your route";
        };
        return new Notification.Builder(this, CHANNEL).setSmallIcon(R.drawable.ic_recording)
            .setContentTitle("Ridgeline Ski Tracker").setContentText(message).setContentIntent(open)
            .setOngoing(true).setOnlyAlertOnce(true).setCategory(Notification.CATEGORY_SERVICE)
            .addAction(new Notification.Action.Builder(null, paused ? "Resume" : "Pause", toggleIntent).build()).build();
    }

    private void event(String name) { sendBroadcast(new Intent(EVENT).setPackage(getPackageName()).putExtra("event", name)); }

    @Override public void onDestroy() {
        handler.removeCallbacksAndMessages(null);
        if (tracker != null) {
            tracker.flush();
            checkpoint(SystemClock.elapsedRealtime());
        }
        unsubscribe();
        if (current == this) {
            current = null;
            frame = "{}";
            activeId = "";
        }
        super.onDestroy();
    }
    @Override public IBinder onBind(Intent intent) { return null; }
}
