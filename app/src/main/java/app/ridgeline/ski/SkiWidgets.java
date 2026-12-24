package app.ridgeline.ski;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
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
        if(historyChanged)QuickWidget.saved=null;
        QuickWidget.refreshAll(context);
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
            case "twilight" -> new int[] {R.drawable.widget_twilight, R.drawable.widget_twilight_action, 0xffc4b5ff, R.drawable.widget_twilight_mark, R.drawable.widget_twilight_ridge};
            case "midnight" -> new int[] {R.drawable.widget_midnight, R.drawable.widget_midnight_action, 0xffe1e5f4, R.drawable.widget_midnight_mark, R.drawable.widget_midnight_ridge};
            case "aurora" -> new int[] {R.drawable.widget_aurora, R.drawable.widget_aurora_action, 0xff78f3da, R.drawable.widget_aurora_mark, R.drawable.widget_aurora_ridge};
            case "polar" -> new int[] {R.drawable.widget_polar, R.drawable.widget_polar_action, 0xff95d0ff, R.drawable.widget_polar_mark, R.drawable.widget_polar_ridge};
            case "alpenglow" -> new int[] {R.drawable.widget_alpenglow, R.drawable.widget_alpenglow_action, 0xffffabb7, R.drawable.widget_alpenglow_mark, R.drawable.widget_alpenglow_ridge};
            case "pine" -> new int[] {R.drawable.widget_pine, R.drawable.widget_pine_action, 0xffa5ed9b, R.drawable.widget_pine_mark, R.drawable.widget_pine_ridge};
            case "ember" -> new int[] {R.drawable.widget_ember, R.drawable.widget_ember_action, 0xffffc184, R.drawable.widget_ember_mark, R.drawable.widget_ember_ridge};
            case "contrast" -> new int[] {R.drawable.widget_contrast, R.drawable.widget_contrast_action, 0xffffe95b, R.drawable.widget_contrast_mark, R.drawable.widget_contrast_ridge};
            default -> new int[] {R.drawable.widget_glacier, R.drawable.widget_glacier_action, 0xff71e2ce, R.drawable.widget_glacier_mark, R.drawable.widget_glacier_ridge};
        };
        var views = new RemoteViews(context.getPackageName(), R.layout.ski_widget);
        boolean light = prefs.optBoolean("light");
        if (light) colors[2] = 0xff19394b;
        views.setInt(R.id.widget_root, "setBackgroundResource", light ? R.drawable.widget_light : colors[0]);
        for (int id : new int[]{R.id.widget_vertical, R.id.widget_distance, R.id.widget_speed,
                R.id.widget_vertical_label, R.id.widget_distance_label, R.id.widget_speed_label, R.id.widget_stats}) {
            views.setTextColor(id, light ? 0xff122638 : android.graphics.Color.WHITE);
        }
        views.setInt(R.id.widget_action, "setBackgroundResource", colors[1]);
        views.setTextColor(R.id.widget_brand, colors[2]);
        views.setImageViewResource(R.id.widget_mark, light ? R.drawable.widget_light_mark : colors[3]);
        views.setImageViewResource(R.id.widget_ridge, colors[4]);
        views.setTextColor(R.id.widget_title, colors[2]);
        String status = switch (state) {
            case "paused" -> "Paused";
            case "lift" -> prefs.optBoolean("auto", true) ? "Lift paused" : "Tracking";
            default -> recording ? "Tracking" : "Ready";
        };
        views.setTextViewText(R.id.widget_title, track ? "●  " + status : "Season " + since.getYear() + "/" + (since.getYear()+1)%100);
        var locale = Locale.getDefault();
        views.setTextViewText(R.id.widget_vertical, String.format(locale, "%,.0f", vertical * (imperial ? 3.28084 : 1)));
        views.setTextViewText(R.id.widget_distance, String.format(locale, "%,.1f", distance / (imperial ? 1609.344 : 1000)));
        views.setTextViewText(R.id.widget_speed, String.format(locale, "%.1f", speed * (imperial ? 2.23694 : 3.6)));
        views.setTextViewText(R.id.widget_vertical_label, imperial ? "Vertical · ft" : "Vertical · m");
        views.setTextViewText(R.id.widget_distance_label, imperial ? "Distance · mi" : "Distance · km");
        views.setTextViewText(R.id.widget_speed_label, imperial ? "Top · mph" : "Top · km/h");
        String period = track ? "Today" : sessions + (sessions == 1 ? " session" : " sessions");
        views.setTextViewText(R.id.widget_stats, period + "  ·  " + runs + (runs == 1 ? " run" : " runs"));
        int flags = PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT;
        var open = new Intent(context, MainActivity.class).putExtra("showStats", !track);
        views.setOnClickPendingIntent(R.id.widget_root, PendingIntent.getActivity(context, track ? 41 : 42, open, flags));
        views.setTextViewText(R.id.widget_action, !track ? "View stats  ›" : recording ? "Stop & save" : "Start");
        PendingIntent action = !track ? PendingIntent.getActivity(context, 42, open, flags)
            : recording ? PendingIntent.getActivity(context, 43, new Intent(context, QuickWidget.Stop.class), flags)
            : PendingIntent.getActivity(context, 44, new Intent(context, StartActivity.class), flags);
        views.setOnClickPendingIntent(R.id.widget_action, action);
        return views;
    }
}
