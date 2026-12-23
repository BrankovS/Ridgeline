package app.ridgeline.ski;

import android.content.Context;
import android.net.Uri;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.util.Log;
import androidx.media3.common.Effect;
import androidx.media3.common.MediaItem;
import androidx.media3.common.MimeTypes;
import androidx.media3.common.util.UnstableApi;
import androidx.media3.effect.OverlayEffect;
import androidx.media3.effect.Presentation;
import androidx.media3.transformer.Composition;
import androidx.media3.transformer.EditedMediaItem;
import androidx.media3.transformer.EditedMediaItemSequence;
import androidx.media3.transformer.Effects;
import androidx.media3.transformer.ExportException;
import androidx.media3.transformer.ExportResult;
import androidx.media3.transformer.ProgressHolder;
import androidx.media3.transformer.Transformer;
import java.io.File;
import java.io.FileInputStream;
import java.io.IOException;
import java.io.OutputStream;
import java.util.ArrayList;
import java.util.Collections;
import org.json.JSONException;
import org.json.JSONObject;

@UnstableApi
final class VideoExports {
    private static final String PREFIX = "ridgeline-hud-";
    private final Handler main = new Handler(Looper.getMainLooper());
    private volatile String report = "{}";
    private Transformer transformer;
    private File temporary;
    private Uri source;
    private volatile String state = "idle";
    private final ProgressHolder progress = new ProgressHolder();
    private final Runnable ticker = new Runnable() {
        @Override public void run() {
            if (transformer == null) return;
            if (transformer.getProgress(progress) == Transformer.PROGRESS_STATE_AVAILABLE) {
                publish("working", "HUD aan het verwerken…", progress.progress);
            }
            main.postDelayed(this, 750);
        }
    };

    String report() { return report; }

    void begin(Context context, String sessionId, SessionVideos.Clip clip, VideoTimeline timeline, boolean imperial) {
        if (state.equals("working") || state.equals("saving") || state.equals("ready")) return;
        Context app = context.getApplicationContext();
        try {
            File[] stale = app.getCacheDir().listFiles((folder, name) -> name.startsWith(PREFIX) && name.endsWith(".mp4"));
            if (stale != null) for (File old : stale) old.delete();
            temporary = File.createTempFile(PREFIX, ".mp4", app.getCacheDir());
            source = clip.source();
            ArrayList<Effect> filters = new ArrayList<>();
            if (clip.displayHeight() > 1080) filters.add(Presentation.createForHeight(1080));
            filters.add(new OverlayEffect(Collections.singletonList(new SkiHud(timeline, clip.offsetMs(), imperial))));
            EditedMediaItem edit = new EditedMediaItem.Builder(MediaItem.fromUri(clip.source()))
                .setEffects(new Effects(Collections.emptyList(), filters)).build();
            Composition.Builder composition = new Composition.Builder(new EditedMediaItemSequence.Builder(edit).build());
            if (Build.VERSION.SDK_INT >= 29) composition.setHdrMode(Composition.HDR_MODE_TONE_MAP_HDR_TO_SDR_USING_OPEN_GL);
            owner = sessionId;
            publish("working", "HUD aan het verwerken…", -1);
            transformer = new Transformer.Builder(app).setVideoMimeType(MimeTypes.VIDEO_H264)
                .setAudioMimeType(MimeTypes.AUDIO_AAC)
                // Slow devices can take extra time to initialize both codecs and the GL pipeline.
                .setMaxDelayBetweenMuxerSamplesMs(90_000).addListener(new Transformer.Listener() {
                    @Override public void onCompleted(Composition rendered, ExportResult result) {
                        main.removeCallbacks(ticker);
                        transformer = null;
                        if (temporary != null && temporary.length() > 0) publish("ready", "Video met HUD is klaar.", 100);
                        else failed("De video kon niet worden gemaakt.", null);
                    }

                    @Override public void onError(Composition rendered, ExportResult partial, ExportException error) {
                        failed("Export mislukt. Probeer een kortere clip of een gangbaar MP4-bestand.", error);
                    }
                }).build();
            transformer.start(composition.build(), temporary.getAbsolutePath());
            main.post(ticker);
        } catch (IOException | RuntimeException error) {
            failed("De video-export kon niet worden gestart.", error);
        }
    }

    private String owner;

    boolean ready() { return state.equals("ready"); }

    boolean busy() { return state.equals("working") || state.equals("saving"); }

    void save(Context context, Uri target) {
        if (!ready() || temporary == null) return;
        if (target.equals(source)) {
            publish("ready", "Kies een nieuw bestand om het origineel te behouden.", 100);
            return;
        }
        Context app = context.getApplicationContext();
        File file = temporary;
        publish("saving", "MP4 wordt opgeslagen…", -1);
        new Thread(() -> {
            try (FileInputStream input = new FileInputStream(file);
                 OutputStream output = app.getContentResolver().openOutputStream(target, "wt")) {
                if (output == null) throw new IOException("Cannot open export destination");
                byte[] buffer = new byte[128 * 1024];
                int count;
                while ((count = input.read(buffer)) != -1) output.write(buffer, 0, count);
            } catch (IOException | RuntimeException error) {
                Log.w("Ridgeline", "Unable to write the HUD export", error);
                main.post(() -> publish("ready", "Opslaan mislukt. Je kunt opnieuw een locatie kiezen.", 100));
                return;
            }
            main.post(() -> {
                clearFile();
                publish("saved", "MP4 met HUD opgeslagen.", 100);
            });
        }, "Ridgeline HUD save").start();
    }

    void cancelOrDiscard() {
        if (state.equals("saving")) return;
        main.removeCallbacks(ticker);
        if (transformer != null) {
            transformer.cancel();
            transformer = null;
        }
        clearFile();
        publish("idle", "", -1);
        owner = null;
    }

    private void failed(String message, Exception error) {
        main.removeCallbacks(ticker);
        if (error != null) Log.w("Ridgeline", "HUD export failed", error);
        transformer = null;
        clearFile();
        publish("error", message, -1);
    }

    private void clearFile() {
        if (temporary != null) temporary.delete();
        temporary = null;
        source = null;
    }

    private void publish(String phase, String message, int percent) {
        state = phase;
        try {
            report = new JSONObject().put("state", phase).put("message", message)
                .put("session", owner == null ? "" : owner).put("percent", percent).toString();
        } catch (JSONException impossible) {
            throw new IllegalStateException(impossible);
        }
    }
}
