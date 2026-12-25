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
public class MainActivity extends Activity {
    private static final int LOCATION = 11;
    private static final int NOTIFICATIONS = 12;
    private static final int EXPORT = 13;
    private static final int IMPORT_PLAN = 21;
    private static final int EXPORT_MOVIE = 22;
    private volatile String pendingMovie;
    private String pendingPlan;
    private static final int IMPORT_MAP = 14;
    private static final int IMPORT_VIDEO = 15;
    private static final int SAVE_HUD_VIDEO = 16;
    private static final int IMPORT_COMPARISON = 17;
    private static final int EXPORT_BACKUP = 18;
    private static final int IMPORT_BACKUP = 19;
    private static final int IMPORT_RUN_PHOTO = 20;
    private static final String DASHBOARD = "file:///android_asset/index.html";
    private static final MapJobs MAP_JOBS = new MapJobs();
    private static final VideoExports VIDEO_EXPORTS = new VideoExports();
    private static final int BACKGROUND = Color.rgb(8, 20, 32);
    private FrameLayout root;
    private android.webkit.ValueCallback<Uri[]> personalFiles;
    private WebView web;
    private Sessions sessions;
    private OfflineMaps offlineMaps;
    private ComparisonRoutes comparisonRoutes;
    private SessionVideos videos;
    private String pendingVideoSession;
    private String pendingPhotoSession;
    private long pendingPhotoAnchor;
    private String pendingExport;
    private boolean mapFullscreen;
    private int normalSystemUi;
    private Boolean daylight;

    private void updateDaylight(boolean light) {
        if (isDestroyed() || (daylight != null && daylight == light)) return;
        daylight = light;
        int color = light ? Color.rgb(237, 243, 247) : BACKGROUND;
        root.setBackgroundColor(color);
        if (web != null) web.setBackgroundColor(color);
        if (Build.VERSION.SDK_INT < 35) {
            getWindow().setStatusBarColor(color);
            getWindow().setNavigationBarColor(color);
        }
        if (Build.VERSION.SDK_INT >= 30) {
            WindowInsetsController bars = getWindow().getInsetsController();
            int flags = WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS |
                    WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS;
            if (bars != null) bars.setSystemBarsAppearance(light ? flags : 0, flags);
        } else {
            View decor = getWindow().getDecorView();
            int flags = View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR | View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR;
            int current = decor.getSystemUiVisibility();
            decor.setSystemUiVisibility(light ? current | flags : current & ~flags);
        }
    }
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
        if (state != null) {
            pendingMovie = state.getString("movieFile");
            pendingPlan = state.getString("planArea");
            pendingVideoSession = state.getString("videoSession");
            pendingPhotoSession = state.getString("photoSession");
            pendingPhotoAnchor = state.getLong("photoAnchor");
        }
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
        if (state == null && startFromWidget()) root.post(this::startRecording);
    }

    protected boolean startFromWidget() { return false; }

    @Override protected void onSaveInstanceState(Bundle state) {
        super.onSaveInstanceState(state);
        state.putString("movieFile", pendingMovie);
        state.putString("planArea", pendingPlan);
        state.putString("videoSession", pendingVideoSession);
        state.putString("photoSession", pendingPhotoSession);
        state.putLong("photoAnchor", pendingPhotoAnchor);
    }

    private void showDashboard() {
        root.removeAllViews();
        web = new WebView(this);
        web.setWebChromeClient(new android.webkit.WebChromeClient(){
            @Override public boolean onShowFileChooser(WebView v, android.webkit.ValueCallback<Uri[]> callback, FileChooserParams params){
                if(personalFiles!=null)return false;
                personalFiles=callback;
                try { startActivityForResult(new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE)
                    .setType("*/*").putExtra(Intent.EXTRA_ALLOW_MULTIPLE,true), 401); }
                catch(Exception e){personalFiles=null;return false;}
                return true;
            }
        });
        web.setBackgroundColor(BACKGROUND);
        web.getSettings().setJavaScriptEnabled(true);
        web.getSettings().setDomStorageEnabled(true);
        web.getSettings().setAllowFileAccess(false);
        web.getSettings().setAllowContentAccess(false);
        web.getSettings().setTextZoom(100);
        web.addJavascriptInterface(new Bridge(), "Ridgeline");
        web.setWebViewClient(new WebViewClient() {
            @Override public android.webkit.WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                Uri uri = request.getUrl();
                if (!"plans.invalid".equals(uri.getHost())) return null;
                try {
                    return new android.webkit.WebResourceResponse("image/jpeg", null, offlineMaps.posters.image(uri.getLastPathSegment(), Integer.parseInt(uri.getQueryParameter("page"))));
                } catch (IOException | NumberFormatException missing) {
                    return new android.webkit.WebResourceResponse("image/jpeg", null, null);
                }
            }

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
        else if(web!=null)web.evaluateJavascript("window.ridgeBack?.()", handled -> {
            if(!"true".equals(handled))moveTaskToBack(true);
        });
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
        mapReader.shutdownNow();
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
        if(requestCode==401){
            if(personalFiles!=null){
                var files=android.webkit.WebChromeClient.FileChooserParams.parseResult(resultCode,result);
                if(resultCode==RESULT_OK&&result!=null&&result.getClipData()!=null){
                    var data=result.getClipData();
                    files=new Uri[data.getItemCount()];
                    for(int i=0;i<files.length;i++)files[i]=data.getItemAt(i).getUri();
                }
                personalFiles.onReceiveValue(files);personalFiles=null;
            }
            return;
        }
        if (requestCode == EXPORT_MOVIE) {
            String name = pendingMovie;
            pendingMovie = null;
            if (name == null || !name.matches("ski-recap--?[0-9]+[.](mp4|webm)")) return;
            var file = new java.io.File(getCacheDir(), name);
            if (resultCode != RESULT_OK || result == null || result.getData() == null) {
                file.delete();
                sendToPage("movie-cancel");
                return;
            }
            Uri destination = result.getData();
            new Thread(() -> {
                try (var input = new java.io.FileInputStream(file);
                     var output = getContentResolver().openOutputStream(destination, "w")) {
                    if (output == null) throw new IOException("No video destination");
                    byte[] buffer = new byte[65536];
                    for (int n; (n = input.read(buffer)) != -1;) output.write(buffer, 0, n);
                } catch (IOException | RuntimeException error) {
                    runOnUiThread(() -> sendToPage("movie-error"));
                    return;
                } finally {
                    file.delete();
                }
                runOnUiThread(() -> sendToPage("movie-saved"));
            }, "Save ski recap").start();
            return;
        }
        if (requestCode == IMPORT_RUN_PHOTO) {
            String id = pendingPhotoSession;
            long anchor = pendingPhotoAnchor;
            pendingPhotoSession = null;
            if (id == null || resultCode != RESULT_OK || result == null || result.getData() == null) return;
            Uri source = result.getData();
            new Thread(() -> {
                boolean saved = false;
                try {
                    saved = sessions.updateMemory(id, anchor, null, RunPhoto.read(getContentResolver(), source), null);
                } catch (IOException | JSONException | RuntimeException error) {
                    android.util.Log.w("Ridgeline", "Unable to save run photo", error);
                }
                String event = saved ? "run-photo-added:" + id : "run-photo-error";
                runOnUiThread(() -> sendToPage(event));
            }, "Ridgeline run photo").start();
            return;
        }
        if (requestCode == EXPORT_BACKUP || requestCode == IMPORT_BACKUP) {
            if (resultCode != RESULT_OK || result == null || result.getData() == null) return;
            Uri uri = result.getData();
            new Thread(() -> {
                String outcome;
                try {
                    if (requestCode == IMPORT_BACKUP) {
                        int[] counts = SkiBackup.importFrom(this, uri, sessions);
                        if (!TrackingService.activeId.isEmpty()) startService(new Intent(this, TrackingService.class).setAction("auto"));
                        SkiWidgets.refresh(this, true);
                        outcome = "backup-imported:" + counts[0] + ":" + counts[1];
                    } else {
                        SkiBackup.exportTo(this, uri, sessions);
                        outcome = "backup-exported";
                    }
                } catch (IOException | JSONException | RuntimeException error) {
                    android.util.Log.w("Ridgeline", "Backup operation failed", error);
                    outcome = requestCode == IMPORT_BACKUP ? "backup-import-error" : "backup-export-error";
                }
                String message = outcome;
                runOnUiThread(() -> sendToPage(message));
            }, "Ridgeline backup").start();
            return;
        }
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
        if (requestCode == IMPORT_PLAN) {
            String id = pendingPlan;
            pendingPlan = null;
            if (resultCode == RESULT_OK && result != null && result.getData() != null &&
                !MAP_JOBS.importPoster(offlineMaps, id, result.getData())) sendToPage("plan-error");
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

    private final java.util.concurrent.ExecutorService mapReader =
            java.util.concurrent.Executors.newSingleThreadExecutor();

    private final class Bridge {
        // Keep large JSON strings out of evaluateJavascript and off the UI thread.
        private final java.util.concurrent.ConcurrentMap<Integer, String> readyMaps =
                new java.util.concurrent.ConcurrentHashMap<>();

        @JavascriptInterface public void readMapData(int token, String kind, String id) {
            mapReader.execute(() -> {
                String result = "";
                try {
                    if ("catalog".equals(kind)) result = mapCatalog();
                    else if ("session".equals(kind)) result = session(id);
                    else if ("terrain".equals(kind)) result = mapPack(id);
                } catch (RuntimeException ignored) {
                    // Resolve failed reads too, so the page can leave the loading state.
                }
                readyMaps.put(token, result == null ? "" : result);
                runOnUiThread(() -> sendToPage("map-ready:" + token));
            });
        }

        @JavascriptInterface public String takeMapData(int token) {
            return readyMaps.remove(token);
        }

        @JavascriptInterface public boolean openStats() { return getIntent().getBooleanExtra("showStats", false); }

        @JavascriptInterface public boolean deleteSession(String id) {
            if (!sessions.delete(id)) return false;
            try {
                var clips = videos.list(id);
                for (int i = clips.length() - 1; i >= 0; i--) {
                    videos.remove(id, clips.getJSONObject(i).getString("id"));
                }
            } catch (IOException | JSONException error) {
                android.util.Log.w("Ridgeline", "Could not unlink deleted session videos", error);
            }
            SkiWidgets.refresh(MainActivity.this, true);
            return true;
        }

        @JavascriptInterface public boolean deleteMap(String id) { return offlineMaps.delete(id); }

        @JavascriptInterface public String backupSettings() {
            try {
                var store = getSharedPreferences(TrackingService.PREFS, MODE_PRIVATE);
                return store.contains("displaySettings") ? SkiBackup.settings(MainActivity.this).toString() : "{}";
            }
            catch (JSONException error) { return "{}"; }
        }

        @JavascriptInterface public void syncDisplaySettings(String payload) {
            try {
                JSONObject display = new JSONObject(payload);
                SkiBackup.saveSettings(MainActivity.this, display);
                runOnUiThread(() -> updateDaylight(display.optBoolean("light")));
                SkiWidgets.refresh(MainActivity.this, true);
            } catch (JSONException error) {
                android.util.Log.w("Ridgeline", "Could not store display settings", error);
            }
        }

        @JavascriptInterface public void backup(boolean importing) {
            runOnUiThread(() -> {
                Intent picker = new Intent(importing ? Intent.ACTION_OPEN_DOCUMENT : Intent.ACTION_CREATE_DOCUMENT)
                    .addCategory(Intent.CATEGORY_OPENABLE).setType(importing ? "*/*" : "application/zip");
                if (!importing) picker.putExtra(Intent.EXTRA_TITLE, "ridgeline-backup-" +
                    java.time.LocalDateTime.now().format(java.time.format.DateTimeFormatter.ofPattern("yyyyMMdd-HHmmss")) + ".zip");
                try { startActivityForResult(picker, importing ? IMPORT_BACKUP : EXPORT_BACKUP); }
                catch (ActivityNotFoundException error) { sendToPage("backup-picker-error"); }
            });
        }

        private java.io.File movie;
        @JavascriptInterface public boolean beginMovie(String extension) {
            if (pendingMovie != null || !("mp4".equals(extension) || "webm".equals(extension))) return false;
            abortMovie();
            try {
                movie = java.io.File.createTempFile("ski-recap-", "." + extension, getCacheDir());
                return true;
            } catch (IOException error) { return false; }
        }

        @JavascriptInterface public void abortMovie() {
            if (movie != null) movie.delete();
            movie = null;
        }

        @JavascriptInterface public boolean movieChunk(String data) {
            if (movie == null || data == null || data.length() > 262144 || movie.length() > 32000000) return false;
            try (var output = new java.io.FileOutputStream(movie, true)) {
                output.write(android.util.Base64.decode(data, android.util.Base64.DEFAULT));
                return true;
            } catch (IOException | RuntimeException error) { return false; }
        }

        @JavascriptInterface public void finishMovie() {
            if (movie == null) return;
            var file = movie;
            movie = null;
            pendingMovie = file.getName();
            String ext = file.getName().endsWith(".mp4") ? "mp4" : "webm";
            runOnUiThread(() -> {
                try {
                    startActivityForResult(new Intent(Intent.ACTION_CREATE_DOCUMENT)
                        .addCategory(Intent.CATEGORY_OPENABLE).setType("video/" + ext)
                        .putExtra(Intent.EXTRA_TITLE, "Ridgeline-recap." + ext), EXPORT_MOVIE);
                } catch (RuntimeException error) {
                    pendingMovie = null;
                    file.delete();
                    sendToPage("movie-error");
                }
            });
        }

        @JavascriptInterface public void shareSummary(String encoded) {
            if (encoded == null || encoded.length() > 5_000_000) return;
            try {
                byte[] png = android.util.Base64.decode(encoded, android.util.Base64.DEFAULT);
                if (png.length < 8 || png[0] != (byte) 137 || png[1] != 'P' || png[2] != 'N' || png[3] != 'G') return;
                var directory = new java.io.File(getCacheDir(), "summaries");
                if (!directory.isDirectory() && !directory.mkdirs()) throw new IOException("Cannot create summary folder");
                var older = directory.listFiles();
                if (older != null) for (var file : older) {
                    if (System.currentTimeMillis() - file.lastModified() > 86_400_000) file.delete();
                }
                var file = java.io.File.createTempFile("ridgeline-", ".png", directory);
                try (var output = new java.io.FileOutputStream(file)) { output.write(png); }
                Uri uri = androidx.core.content.FileProvider.getUriForFile(MainActivity.this, getPackageName() + ".summaries", file);
                runOnUiThread(() -> {
                    var share = new Intent(Intent.ACTION_SEND).setType("image/png")
                        .putExtra(Intent.EXTRA_STREAM, uri).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                    share.setClipData(android.content.ClipData.newRawUri("Ridgeline summary", uri));
                    startActivity(Intent.createChooser(share, "Share image"));
                });
            } catch (IOException | RuntimeException error) {
                runOnUiThread(() -> sendToPage("summary-share-error"));
            }
        }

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
        @JavascriptInterface public String forecast(String path){
            try {JSONObject data=Personal.calculate(new org.json.JSONArray(path));data.remove("path");return data.toString();}
            catch(Exception e){return "null";}
        }
        @JavascriptInterface public boolean personal(String id,String previous,String hash,String label,String path){
            try {
                boolean ok=sessions.personal(id,previous,hash,label,path.isEmpty()?null:new org.json.JSONArray(path));
                if(ok)SkiWidgets.refresh(MainActivity.this,true);
                return ok;
            }catch(Exception e){return false;}
        }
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
        @JavascriptInterface public void addElevation(String id) {
            if (id == null || !id.matches("[0-9a-f-]{36}")) return;
            new Thread(() -> {
                try {
                    JSONObject pack = new JSONObject(offlineMaps.pack(id));
                    offlineMaps.updateFields(id, new JSONObject().put("dem", TerrainDownload.elevationGrid(pack.getJSONArray("bounds"))));
                    runOnUiThread(() -> sendToPage("elevation-ready:" + id));
                } catch (IOException | org.json.JSONException | RuntimeException error) {
                    runOnUiThread(() -> sendToPage("elevation-error"));
                }
            }, "Ridgeline terrain upgrade").start();
        }
        @JavascriptInterface public String planLabel(String id) { return offlineMaps.posters.label(id); }
        @JavascriptInterface public void importPlan(String id) {
            runOnUiThread(() -> {
                if (id == null || !id.matches("faschina|[0-9a-f-]{36}")) return;
                pendingPlan = id;
                try {
                    Intent picker = new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE)
                        .setType("*/*").putExtra(Intent.EXTRA_MIME_TYPES, new String[]{"application/pdf", "image/*"});
                    startActivityForResult(picker, IMPORT_PLAN);
                } catch (ActivityNotFoundException error) { pendingPlan = null; sendToPage("plan-error"); }
            });
        }
        @JavascriptInterface public void planWebsite(String url) {
            runOnUiThread(() -> {
                try {
                    java.net.URI address = java.net.URI.create(url);
                    if (!"https".equals(address.getScheme()) || address.getHost() == null || address.getUserInfo() != null)
                        throw new IllegalArgumentException();
                    startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(address.toASCIIString()))
                        .addCategory(Intent.CATEGORY_BROWSABLE));
                } catch (RuntimeException error) { sendToPage("plan-error"); }
            });
        }
        @JavascriptInterface public String mapCatalog() { return offlineMaps.list().toString(); }
        @JavascriptInterface public String mapJobs() { return MAP_JOBS.status(); }
        @JavascriptInterface public boolean searchMaps(String name) { return MAP_JOBS.search(name); }
        @JavascriptInterface public boolean downloadMap(String name, double lat, double lon, int width) {
            return MAP_JOBS.download(offlineMaps, name, lat, lon, width);
        }

        @JavascriptInterface public boolean mapUpdate(String id, boolean apply) {
            return MAP_JOBS.update(offlineMaps,id,apply);
        }

        @JavascriptInterface public boolean refreshNames(String id) { return MAP_JOBS.refreshNames(offlineMaps, id); }

        @JavascriptInterface public String mapPack(String id) {
            try { return MapNames.display(offlineMaps.pack(id), getAssets()); }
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
            try {
                JSONObject saved = sessions.session(id);
                SkiTime.addSummary(saved);
                Tracker.addChartSlopes(saved);
                saved.remove("runMemories");
                if(saved.remove("priorSession")!=null)saved.put("canRestore",true);
                return saved.toString();
            }
            catch (IOException | JSONException error) { return "{}"; }
        }

        @JavascriptInterface public String trimSource(String id) {
            try {
                JSONObject source = sessions.original(id);
                return new JSONObject().put("path", source.optJSONArray("path")).toString();
            } catch (IOException | JSONException error) { return "{}"; }
        }

        @JavascriptInterface public boolean trimSession(String id, long from, long to) {
            try {
                if (!sessions.trim(id, from, to)) return false;
                SkiWidgets.refresh(MainActivity.this, true);
                return true;
            } catch (IOException | JSONException error) { return false; }
        }

        @JavascriptInterface public String runMemories(String id, long from, long to) {
            try {
                JSONArray entries = sessions.memories(id), result = new JSONArray();
                for (int i = 0; i < entries.length(); i++) {
                    JSONObject entry = entries.getJSONObject(i);
                    long anchor = entry.getLong("anchor");
                    if (anchor >= from && anchor < to) result.put(entry);
                }
                return result.toString();
            } catch (IOException | JSONException error) { return "[]"; }
        }

        @JavascriptInterface public boolean saveRunNote(String id, long anchor, String note) {
            try { return sessions.updateMemory(id, anchor, note, null, null); }
            catch (IOException | JSONException error) { return false; }
        }

        @JavascriptInterface public boolean removeRunPhoto(String id, long anchor, String photo) {
            try { return sessions.updateMemory(id, anchor, null, null, photo); }
            catch (IOException | JSONException error) { return false; }
        }

        @JavascriptInterface public void pickRunPhoto(String id, long anchor) {
            runOnUiThread(() -> {
                if (pendingPhotoSession != null) return;
                pendingPhotoSession = id;
                pendingPhotoAnchor = anchor;
                try {
                    startActivityForResult(new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE)
                        .setType("image/*"), IMPORT_RUN_PHOTO);
                } catch (ActivityNotFoundException error) {
                    pendingPhotoSession = null;
                    sendToPage("run-photo-error");
                }
            });
        }

        @JavascriptInterface public boolean correctSection(String id,String kind,long from,long to) {
            try {
                if (!sessions.correct(id,kind,from,to)) return false;
                SkiWidgets.refresh(MainActivity.this,true);
                return true;
            } catch (IOException | JSONException error) { return false; }
        }

        @JavascriptInterface public void mountainWeather(String id) {
            if (id==null || !id.matches("[0-9a-f-]{36}")) return;
            new Thread(() -> {
                try {
                    JSONObject weather=MountainWeather.fetch(sessions.original(id));
                    sessions.weather(id,weather);
                    runOnUiThread(() -> sendToPage("weather-ready:"+id+":"+weather));
                } catch (Exception error) {
                    runOnUiThread(() -> sendToPage("weather-failed:"+id));
                }
            },"mountain-weather").start();
        }

        @JavascriptInterface public boolean editRuns(String id, String json) {
            if (json == null || json.length() > 100_000) return false;
            try {
                if (!sessions.editRuns(id, new JSONArray(json))) return false;
                SkiWidgets.refresh(MainActivity.this, true);
                return true;
            } catch (IOException | JSONException error) {
                android.util.Log.w("Ridgeline", "Unable to update run boundaries", error);
                return false;
            }
        }

        @JavascriptInterface public boolean setSessionRuns(String id, int runs) {
            try {
                if (!sessions.setRunOverride(id, runs)) return false;
                SkiWidgets.refresh(MainActivity.this, true);
                return true;
            }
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
