package app.ridgeline.ski;

import android.Manifest;
import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.location.LocationManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.provider.Settings;
import android.view.Gravity;
import android.view.View;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.webkit.JavascriptInterface;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.WebResourceRequest;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.FrameLayout;
import android.window.OnBackInvokedCallback;
import android.window.OnBackInvokedDispatcher;
import androidx.media3.common.util.UnstableApi;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

@UnstableApi
public final class MainActivity extends Activity {
    private static final int LOCATION = 11;
    private static final int NOTIFICATIONS = 12;
    private static final int EXPORT = 13;
    private static final int IMPORT_MAP = 14;
    private static final int IMPORT_VIDEO = 15;
    private static final int SAVE_HUD_VIDEO = 16;
    private static final int IMPORT_COMPARISON = 17;
    private static final String DASHBOARD = "file:///android_asset/index.html";
    private static final MapJobs MAP_JOBS = new MapJobs();
    private static final VideoExports VIDEO_EXPORTS = new VideoExports();
    private static final int BACKGROUND = Color.rgb(9, 15, 44);
    private FrameLayout root;
    private WebView web;
    private Sessions sessions;
    private OfflineMaps offlineMaps;
    private ComparisonRoutes comparisonRoutes;
    private SessionVideos videos;
    private String pendingVideoSession;
    private String pendingExport;
    private boolean mapFullscreen;
    private int normalSystemUi;
    private OnBackInvokedCallback fullscreenBack;

    private final BroadcastReceiver receiver = new BroadcastReceiver() {
        @Override public void onReceive(Context context, Intent intent) {
            sendToPage(intent.getStringExtra("event"));
        }
    };

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        sessions = new Sessions(this);
        offlineMaps = new OfflineMaps(this);
        comparisonRoutes = new ComparisonRoutes(this);
        videos = new SessionVideos(this);
        if (state != null) pendingVideoSession = state.getString("videoSession");
        if (Build.VERSION.SDK_INT < 35) {
            getWindow().setStatusBarColor(BACKGROUND);
            getWindow().setNavigationBarColor(BACKGROUND);
        }
        root = new FrameLayout(this);
        root.setBackgroundColor(BACKGROUND);
        if (Build.VERSION.SDK_INT >= 35) {
            root.setOnApplyWindowInsetsListener((view, insets) -> {
                var safe = insets.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout());
                view.setPadding(safe.left, safe.top, safe.right, safe.bottom);
                return insets;
            });
        }
        setContentView(root);
        if (Build.VERSION.SDK_INT >= 33) registerReceiver(receiver, new IntentFilter(TrackingService.EVENT), Context.RECEIVER_NOT_EXPORTED);
        else registerReceiver(receiver, new IntentFilter(TrackingService.EVENT));
        showDashboard();
    }

    @Override protected void onSaveInstanceState(Bundle state) {
        super.onSaveInstanceState(state);
        state.putString("videoSession", pendingVideoSession);
    }

    private void showDashboard() {
        root.removeAllViews();
        web = new WebView(this);
        web.setBackgroundColor(BACKGROUND);
        web.getSettings().setJavaScriptEnabled(true);
        web.getSettings().setDomStorageEnabled(true);
        web.getSettings().setAllowFileAccess(false);
        web.getSettings().setAllowContentAccess(false);
        web.getSettings().setTextZoom(100);
        web.addJavascriptInterface(new Bridge(), "Ridgeline");
        web.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) { return true; }

            @Override public boolean onRenderProcessGone(WebView view, RenderProcessGoneDetail detail) {
                if (web == view) {
                    applyMapFullscreen(false);
                    root.removeView(view);
                    web = null;
                    view.destroy();
                    Button reload = new Button(MainActivity.this);
                    reload.setText("Reload dashboard");
                    reload.setOnClickListener(button -> showDashboard());
                    root.addView(reload, new FrameLayout.LayoutParams(-2, -2, Gravity.CENTER));
                }
                return true;
            }
        });
        root.addView(web, new FrameLayout.LayoutParams(-1, -1));
        web.loadUrl(DASHBOARD);
    }

    private void applyMapFullscreen(boolean enabled) {
        if (mapFullscreen == enabled) return;
        mapFullscreen = enabled;
        if (Build.VERSION.SDK_INT >= 33) {
            if (enabled) {
                fullscreenBack = this::exitMapFullscreen;
                getOnBackInvokedDispatcher().registerOnBackInvokedCallback(
                    OnBackInvokedDispatcher.PRIORITY_DEFAULT, fullscreenBack);
            } else if (fullscreenBack != null) {
                getOnBackInvokedDispatcher().unregisterOnBackInvokedCallback(fullscreenBack);
                fullscreenBack = null;
            }
        }
        if (Build.VERSION.SDK_INT >= 30) {
            WindowInsetsController controller = getWindow().getInsetsController();
            if (controller != null) {
                if (enabled) {
                    controller.setSystemBarsBehavior(WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
                    controller.hide(WindowInsets.Type.systemBars());
                } else {
                    controller.show(WindowInsets.Type.systemBars());
                    controller.setSystemBarsBehavior(WindowInsetsController.BEHAVIOR_DEFAULT);
                }
            }
        } else {
            View decor = getWindow().getDecorView();
            if (enabled) {
                normalSystemUi = decor.getSystemUiVisibility();
                decor.setSystemUiVisibility(normalSystemUi | View.SYSTEM_UI_FLAG_FULLSCREEN
                    | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY);
            } else {
                decor.setSystemUiVisibility(normalSystemUi);
            }
        }
    }

    private void exitMapFullscreen() {
        if (web != null) web.evaluateJavascript("window.exitMapFullscreen()", null);
        else applyMapFullscreen(false);
    }

    @Override public void onBackPressed() {
        if (mapFullscreen) exitMapFullscreen();
        else super.onBackPressed();
    }

    @Override protected void onPostResume() {
        super.onPostResume();
        if (!TrackingService.activeId.isEmpty() || !hasLocation()) return;
        try {
            if (sessions.draft().has("id")) startForegroundService(new Intent(this, TrackingService.class).setAction("restore"));
        } catch (IOException | JSONException | RuntimeException error) {
            android.util.Log.w("Ridgeline", "Unable to reopen a recording", error);
        }
    }

    @Override protected void onDestroy() {
        applyMapFullscreen(false);
        unregisterReceiver(receiver);
        if (web != null) {
            web.removeJavascriptInterface("Ridgeline");
            root.removeView(web);
            web.destroy();
            web = null;
        }
        super.onDestroy();
    }

    private boolean hasLocation() { return checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED; }

    private void startRecording() {
        if (!hasLocation()) {
            requestPermissions(new String[]{Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION}, LOCATION);
            return;
        }
        if (!getSystemService(LocationManager.class).isProviderEnabled(LocationManager.GPS_PROVIDER)) {
            sendToPage("gps-off");
            return;
        }
        try {
            startForegroundService(new Intent(this, TrackingService.class).setAction("start"));
            var preferences = getSharedPreferences(TrackingService.PREFS, MODE_PRIVATE);
            if (Build.VERSION.SDK_INT >= 33 && !preferences.getBoolean("askedNotifications", false)
                && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
                preferences.edit().putBoolean("askedNotifications", true).apply();
                requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS}, NOTIFICATIONS);
            }
        } catch (RuntimeException error) {
            sendToPage("unavailable");
        }
    }

    @Override public void onRequestPermissionsResult(int code, String[] permissions, int[] results) {
        super.onRequestPermissionsResult(code, permissions, results);
        if (code != LOCATION) return;
        if (hasLocation()) startRecording();
        else sendToPage("permission");
    }

    private void sendToPage(String event) {
        if (event != null && web != null && !isDestroyed()) {
            web.evaluateJavascript("window.onRidgelineEvent?.(" + JSONObject.quote(event) + ")", null);
        }
    }

    private void chooseExport(String gpx) {
        if (gpx == null || gpx.length() > 25_000_000) {
            sendToPage("export-error");
            return;
        }
        try {
            var cache = new android.util.AtomicFile(new java.io.File(getCacheDir(), "pending-route.gpx"));
            var stream = cache.startWrite();
            try {
                stream.write(gpx.getBytes(StandardCharsets.UTF_8));
                cache.finishWrite(stream);
            } catch (IOException error) {
                cache.failWrite(stream);
                throw error;
            }
            pendingExport = gpx;
            Intent picker = new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE)
                .setType("application/gpx+xml").putExtra(Intent.EXTRA_TITLE, "ridgeline-ski-session.gpx");
            startActivityForResult(picker, EXPORT);
        } catch (IOException | RuntimeException error) {
            sendToPage("export-error");
        }
    }

    private void readComparison(Uri source) {
        new Thread(() -> {
            try (var input = getContentResolver().openInputStream(source); var output = new ByteArrayOutputStream()) {
                if (input == null) throw new IOException("Unable to open GPX file");
                byte[] buffer = new byte[8192];
                int count;
                while ((count = input.read(buffer)) != -1) {
                    if (output.size() + count > ComparisonRoutes.MAX_BYTES) {
                        runOnUiThread(() -> sendToPage("comparison-file-size"));
                        return;
                    }
                    output.write(buffer, 0, count);
                }
                byte[] bytes = output.toByteArray();
                boolean utf16 = bytes.length >= 2 && ((bytes[0] == (byte) 0xff && bytes[1] == (byte) 0xfe)
                    || (bytes[0] == (byte) 0xfe && bytes[1] == (byte) 0xff));
                String contents = new String(bytes, utf16 ? StandardCharsets.UTF_16 : StandardCharsets.UTF_8);
                runOnUiThread(() -> {
                    if (web != null && !isDestroyed()) {
                        web.evaluateJavascript("window.onComparisonFile?.(" + JSONObject.quote(contents) + ")", null);
                    }
                });
            } catch (IOException | RuntimeException error) {
                runOnUiThread(() -> sendToPage("comparison-file-error"));
            }
        }, "GPX route import").start();
    }

    @Override protected void onActivityResult(int requestCode, int resultCode, Intent result) {
        super.onActivityResult(requestCode, resultCode, result);
        if (requestCode == IMPORT_COMPARISON) {
            if (resultCode == RESULT_OK && result != null && result.getData() != null) readComparison(result.getData());
            return;
        }
        if (requestCode == IMPORT_VIDEO) {
            String session = pendingVideoSession;
            pendingVideoSession = null;
            if (session == null || resultCode != RESULT_OK || result == null || result.getData() == null) return;
            Uri input = result.getData();
            new Thread(() -> {
                String event;
                try {
                    videos.add(session, input);
                    event = "video-linked:" + session;
                } catch (IOException | JSONException | RuntimeException error) {
                    android.util.Log.w("Ridgeline", "Unable to link camera video", error);
                    event = "video-link-error";
                }
                String outcome = event;
                runOnUiThread(() -> sendToPage(outcome));
            }, "Ridgeline link video").start();
            return;
        }
        if (requestCode == SAVE_HUD_VIDEO) {
            if (resultCode == RESULT_OK && result != null && result.getData() != null) VIDEO_EXPORTS.save(this, result.getData());
            return;
        }
        if (requestCode == IMPORT_MAP) {
            if (resultCode != RESULT_OK || result == null || result.getData() == null) return;
            Uri source = result.getData();
            new Thread(() -> {
                String message;
                try {
                    message = "map-imported:" + offlineMaps.importPack(source);
                } catch (IOException | JSONException | RuntimeException error) {
                    android.util.Log.w("Ridgeline", "Unable to import offline map", error);
                    message = "map-import-error";
                }
                String event = message;
                runOnUiThread(() -> sendToPage(event));
            }, "Offline map import").start();
            return;
        }
        if (requestCode != EXPORT) return;
        var cache = new android.util.AtomicFile(new java.io.File(getCacheDir(), "pending-route.gpx"));
        try {
            Uri target = result == null ? null : result.getData();
            if (resultCode != RESULT_OK || target == null) return;
            try (OutputStream output = getContentResolver().openOutputStream(target)) {
                if (output == null) throw new IOException("Cannot open export destination");
                output.write(pendingExport == null ? cache.readFully() : pendingExport.getBytes(StandardCharsets.UTF_8));
            }
            sendToPage("exported");
        } catch (IOException | RuntimeException error) {
            sendToPage("export-error");
        } finally {
            pendingExport = null;
            cache.delete();
        }
    }

    private String gpx(JSONObject item) throws JSONException {
        JSONArray path = item.getJSONArray("path");
        if (path.length() == 0) throw new JSONException("No route to export");
        StringBuilder text = new StringBuilder("<?xml version=\"1.0\" encoding=\"UTF-8\"?><gpx version=\"1.1\" creator=\"Ridgeline\" xmlns=\"http://www.topografix.com/GPX/1/1\"><trk><name>Ridgeline ski session</name><trkseg>");
        for (int i = 0; i < path.length(); i++) {
            JSONObject point = path.getJSONObject(i);
            if (i > 0 && point.optBoolean("break")) text.append("</trkseg><trkseg>");
            text.append("<trkpt lat=\"").append(point.getDouble("lat")).append("\" lon=\"")
                .append(point.getDouble("lon")).append("\">");
            if (point.has("alt")) text.append("<ele>").append(point.getDouble("alt")).append("</ele>");
            text.append("<time>").append(Instant.ofEpochMilli(point.getLong("t"))).append("</time></trkpt>");
        }
        return text.append("</trkseg></trk></gpx>").toString();
    }

    private final class Bridge {
        @JavascriptInterface public void importComparisonRoute() {
            runOnUiThread(() -> {
                try {
                    Intent picker = new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*");
                    startActivityForResult(picker, IMPORT_COMPARISON);
                } catch (ActivityNotFoundException error) {
                    sendToPage("comparison-file-error");
                }
            });
        }

        @JavascriptInterface public String comparisonRoutes() { return comparisonRoutes.list().toString(); }

        @JavascriptInterface public String comparisonRoute(String id) {
            try { return comparisonRoutes.read(id).toString(); }
            catch (IOException | JSONException | RuntimeException error) { return "{}"; }
        }

        @JavascriptInterface public boolean saveComparisonRoute(String id, String name, long start, String path) {
            try { comparisonRoutes.save(id, name, start, path); return true; }
            catch (IOException | JSONException | RuntimeException error) { return false; }
        }

        @JavascriptInterface public boolean deleteComparisonRoute(String id) {
            try { comparisonRoutes.delete(id); return true; }
            catch (IOException | RuntimeException error) { return false; }
        }

        @JavascriptInterface public void shareRecap(String text) {
            if (text == null || text.trim().isEmpty() || text.length() > 2_000) return;
            runOnUiThread(() -> {
                Intent share = new Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, text);
                startActivity(Intent.createChooser(share, null));
            });
        }

        @JavascriptInterface public void setMapFullscreen(boolean enabled) {
            runOnUiThread(() -> applyMapFullscreen(enabled));
        }

        @JavascriptInterface public String snapshot() { return TrackingService.frame; }
        @JavascriptInterface public String history() { return sessions.history().toString(); }
        @JavascriptInterface public String sessionVideos(String session) {
            try { return videos.list(session).toString(); }
            catch (JSONException error) { return "[]"; }
        }

        @JavascriptInterface public void attachVideo(String session) {
            try {
                if (!sessions.session(session).has("id")) return;
            } catch (IOException | JSONException | RuntimeException error) {
                runOnUiThread(() -> sendToPage("video-link-error"));
                return;
            }
            runOnUiThread(() -> {
                if (pendingVideoSession != null) return;
                pendingVideoSession = session;
                try {
                    startActivityForResult(new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE)
                        .setType("video/*").addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION
                            | Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION), IMPORT_VIDEO);
                } catch (ActivityNotFoundException error) {
                    pendingVideoSession = null;
                    sendToPage("video-link-error");
                }
            });
        }

        @JavascriptInterface public boolean alignVideo(String session, String clip, long offsetMs) {
            try { return videos.setOffset(session, clip, offsetMs); }
            catch (IOException | JSONException error) { return false; }
        }

        @JavascriptInterface public boolean unlinkVideo(String session, String clip) {
            if (VIDEO_EXPORTS.busy()) return false;
            try { return videos.remove(session, clip); }
            catch (IOException | JSONException error) { return false; }
        }

        @JavascriptInterface public boolean playVideo(String session, String id, boolean imperial) {
            try {
                SessionVideos.Clip clip = videos.find(session, id);
                if (clip == null) return false;
                runOnUiThread(() -> startActivity(SessionVideoActivity.create(MainActivity.this, session, clip, 0, imperial)));
                return true;
            } catch (JSONException error) { return false; }
        }

        @JavascriptInterface public boolean playVideoAt(String session, long elapsedMs, boolean imperial) {
            try {
                SessionVideos.Clip clip = videos.at(session, elapsedMs);
                if (clip == null) return false;
                long position = clip.positionAt(elapsedMs);
                runOnUiThread(() -> startActivity(SessionVideoActivity.create(MainActivity.this, session, clip, position, imperial)));
                return true;
            } catch (JSONException error) { return false; }
        }

        @JavascriptInterface public String videoExportStatus() { return VIDEO_EXPORTS.report(); }

        @JavascriptInterface public boolean startHudExport(String session, String id, boolean imperial) {
            try {
                SessionVideos.Clip clip = videos.find(session, id);
                if (clip == null || VIDEO_EXPORTS.busy() || VIDEO_EXPORTS.ready()) return false;
                VideoTimeline timeline = new VideoTimeline(sessions.session(session));
                if (!timeline.overlaps(clip.offsetMs(), clip.offsetMs() + clip.durationMs())) return false;
                runOnUiThread(() -> VIDEO_EXPORTS.begin(MainActivity.this, session, clip, timeline, imperial));
                return true;
            } catch (IOException | JSONException error) { return false; }
        }

        @JavascriptInterface public void saveHudExport() {
            runOnUiThread(() -> {
                if (!VIDEO_EXPORTS.ready()) return;
                try {
                    startActivityForResult(new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE)
                        .setType("video/mp4").putExtra(Intent.EXTRA_TITLE, "ridgeline-hud.mp4"), SAVE_HUD_VIDEO);
                } catch (ActivityNotFoundException error) {
                    sendToPage("video-save-error");
                }
            });
        }

        @JavascriptInterface public void cancelHudExport() {
            runOnUiThread(VIDEO_EXPORTS::cancelOrDiscard);
        }
        @JavascriptInterface public String mapCatalog() { return offlineMaps.list().toString(); }
        @JavascriptInterface public String mapJobs() { return MAP_JOBS.status(); }
        @JavascriptInterface public boolean searchMaps(String name) { return MAP_JOBS.search(name); }
        @JavascriptInterface public boolean downloadMap(String name, double lat, double lon, int width) {
            return MAP_JOBS.download(offlineMaps, name, lat, lon, width);
        }

        @JavascriptInterface public String mapPack(String id) {
            try { return offlineMaps.pack(id); }
            catch (IOException error) { return ""; }
        }

        @JavascriptInterface public void importMap() {
            runOnUiThread(() -> {
                try {
                    Intent picker = new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE)
                        .setType("*/*");
                    startActivityForResult(picker, IMPORT_MAP);
                } catch (ActivityNotFoundException error) {
                    sendToPage("map-import-error");
                }
            });
        }

        @JavascriptInterface public void openMapCredits(boolean openStreetMap) {
            runOnUiThread(() -> {
                String url = openStreetMap ? "https://www.openstreetmap.org/copyright"
                    : "https://registry.opendata.aws/terrain-tiles/";
                try {
                    startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(url)));
                } catch (ActivityNotFoundException error) {
                    sendToPage("map-credit-error");
                }
            });
        }

        @JavascriptInterface public String session(String id) {
            try { return sessions.session(id).toString(); }
            catch (IOException | JSONException error) { return "{}"; }
        }

        @JavascriptInterface public boolean setSessionRuns(String id, int runs) {
            try { return sessions.setRunOverride(id, runs); }
            catch (IOException | JSONException error) {
                android.util.Log.w("Ridgeline", "Unable to save run count", error);
                return false;
            }
        }

        @JavascriptInterface public void start(boolean auto) {
            runOnUiThread(() -> {
                getSharedPreferences(TrackingService.PREFS, MODE_PRIVATE).edit().putBoolean("auto", auto).apply();
                startRecording();
            });
        }

        @JavascriptInterface public void command(String action) {
            if (!action.equals("pause") && !action.equals("resume") && !action.equals("save") && !action.equals("discard")) return;
            runOnUiThread(() -> {
                if (TrackingService.activeId.isEmpty()) return;
                startService(new Intent(MainActivity.this, TrackingService.class).setAction(action));
            });
        }

        @JavascriptInterface public void setAutoPause(boolean enabled) {
            runOnUiThread(() -> {
                getSharedPreferences(TrackingService.PREFS, MODE_PRIVATE).edit().putBoolean("auto", enabled).apply();
                if (!TrackingService.activeId.isEmpty()) startService(new Intent(MainActivity.this, TrackingService.class).setAction("auto"));
            });
        }

        @JavascriptInterface public void openBatterySettings() {
            runOnUiThread(() -> {
                try {
                    startActivity(new Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS));
                } catch (ActivityNotFoundException unavailable) {
                    startActivity(new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
                        Uri.fromParts("package", getPackageName(), null)));
                }
            });
        }

        @JavascriptInterface public void exportGpx(String sample) { runOnUiThread(() -> chooseExport(sample)); }

        @JavascriptInterface public void exportSession(String id) {
            runOnUiThread(() -> {
                try {
                    TrackingService live = TrackingService.current;
                    JSONObject item = live != null && id.equals(TrackingService.activeId)
                        ? new JSONObject(live.liveExport(id)) : sessions.session(id);
                    chooseExport(gpx(item));
                } catch (IOException | JSONException error) {
                    sendToPage("export-error");
                }
            });
        }
    }
}
