package app.ridgeline.ski;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.graphics.Color;
import android.widget.RemoteViews;
import java.time.LocalDate;
import java.time.Instant;
import java.time.ZoneId;
import java.util.Locale;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

public final class SkiWidgets {
    private static volatile JSONArray history;
    private SkiWidgets() {}

    public static final class Track extends AppWidgetProvider {
        @Override public void onUpdate(Context context, AppWidgetManager manager, int[] ids) {
            for (int id : ids) manager.updateAppWidget(id, build(context, true));
        }
    }

    public static final class Season extends AppWidgetProvider {
        @Override public void onUpdate(Context context, AppWidgetManager manager, int[] ids) {
            for (int id : ids) manager.updateAppWidget(id, build(context, false));
        }
    }

    @androidx.media3.common.util.UnstableApi
    public static final class StartActivity extends MainActivity {
        @Override protected boolean startFromWidget() { return true; }
    }

    static void refresh(Context context, boolean historyChanged) {
        if (historyChanged) history = null;
        AppWidgetManager manager = AppWidgetManager.getInstance(context);
        var track = new ComponentName(context, Track.class);
        var season = new ComponentName(context, Season.class);
        if (manager.getAppWidgetIds(track).length > 0) manager.updateAppWidget(track, build(context, true));
        if (historyChanged && manager.getAppWidgetIds(season).length > 0) manager.updateAppWidget(season, build(context, false));
    }

    @androidx.media3.common.util.UnstableApi
    private static RemoteViews build(Context context, boolean track) {
        JSONObject prefs;
        JSONObject current;
        try { prefs = SkiBackup.settings(context); current = new JSONObject(TrackingService.frame); }
        catch (JSONException error) { prefs = new JSONObject(); current = new JSONObject(); }
        boolean imperial = prefs.optBoolean("imperial");
        String state = current.optString("status", "idle");
        boolean recording = current.has("id");
        var today = LocalDate.now();
        var since = LocalDate.of(today.getYear() - (today.getMonthValue() < 7 ? 1 : 0), 7, 1);
        JSONArray entries = history;
        if (entries == null) {
            entries = new Sessions(context).history();
            history = entries;
        }
        double vertical = 0, distance = 0, speed = 0;
        int runs = 0, sessions = 0;
        for (int i = 0; i <= entries.length(); i++) {
            JSONObject item = i == entries.length() ? track ? current : null : entries.optJSONObject(i);
            if (item == null || !item.has("start")) continue;
            var day = Instant.ofEpochMilli(item.optLong("start")).atZone(ZoneId.systemDefault()).toLocalDate();
            if (track ? !day.equals(today) : day.isBefore(since) || day.isAfter(today)) continue;
            sessions++;
            vertical += item.optDouble("descent", 0);
            distance += item.optDouble("ski", 0);
            speed = Math.max(speed, item.optDouble("maxSpeed", 0));
            JSONArray edited = item.optJSONArray("runRanges");
            runs += item.optInt("runOverride", edited == null ? item.optInt("runs") : edited.length());
        }
        int[] colors = switch (prefs.optString("theme")) {
            case "twilight" -> new int[]{0xff201f3c, 0xffc4b5ff};
            case "ember" -> new int[]{0xff29211e, 0xffffc184};
            case "contrast" -> new int[]{Color.BLACK, 0xffffe95b};
            default -> new int[]{0xff112333, 0xff71e2ce};
        };
        var views = new RemoteViews(context.getPackageName(), R.layout.ski_widget);
        views.setInt(R.id.widget_root, "setBackgroundColor", colors[0]);
        views.setTextColor(R.id.widget_title, colors[1]);
        views.setTextColor(R.id.widget_action, colors[1]);
        String status = switch (state) {
            case "paused" -> "Paused";
            case "lift" -> prefs.optBoolean("auto", true) ? "Lift paused" : "Tracking";
            default -> recording ? "Tracking" : "Ready";
        };
        views.setTextViewText(R.id.widget_title, track ? "Ridgeline · " + status : "Ridgeline · Season Recap");
        String stats = String.format(Locale.getDefault(), "%.0f %s  ·  %.1f %s  ·  %.1f %s",
            vertical * (imperial ? 3.28084 : 1), imperial ? "ft" : "m",
            distance / (imperial ? 1609.344 : 1000), imperial ? "mi" : "km",
            speed * (imperial ? 2.23694 : 3.6), imperial ? "mph" : "km/h");
        views.setTextViewText(R.id.widget_stats, track ? "Today\n" + stats : sessions + " sessions  ·  " + runs + " runs\n" + stats);
        int flags = PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT;
        var open = new Intent(context, MainActivity.class).putExtra("showStats", !track);
        views.setOnClickPendingIntent(R.id.widget_root, PendingIntent.getActivity(context, track ? 41 : 42, open, flags));
        views.setTextViewText(R.id.widget_action, !track ? "View stats" : recording ? "Stop & save" : "Start");
        PendingIntent action = !track ? PendingIntent.getActivity(context, 42, open, flags)
            : recording ? PendingIntent.getService(context, 43, new Intent(context, TrackingService.class).setAction("save"), flags)
            : PendingIntent.getActivity(context, 44, new Intent(context, StartActivity.class), flags);
        views.setOnClickPendingIntent(R.id.widget_action, action);
        return views;
    }
}
