package app.ridgeline.ski;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.Context;
import android.content.Intent;
import android.graphics.Canvas;
import android.graphics.Color;
import android.media.MediaPlayer;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.Gravity;
import android.view.View;
import android.view.WindowInsets;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.MediaController;
import android.widget.TextView;
import android.widget.VideoView;
import java.io.IOException;
import org.json.JSONException;

public final class SessionVideoActivity extends Activity {
    private VideoView video;
    private HudPreview preview;
    private boolean ready;
    private boolean autoPlay;
    private boolean resumed;
    private boolean showHud;
    private long position;

    static Intent create(Context context, String session, SessionVideos.Clip clip, long positionMs, boolean imperial) {
        return new Intent(context, SessionVideoActivity.class).setData(clip.source())
            .putExtra("name", clip.name()).putExtra("position", positionMs)
            .putExtra("session", session).putExtra("offset", clip.offsetMs()).putExtra("imperial", imperial);
    }

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        position = state == null ? getIntent().getLongExtra("position", 0) : state.getLong("position");
        autoPlay = state == null || state.getBoolean("playing");
        showHud = state == null || state.getBoolean("showHud", true);
        Uri source = getIntent().getData();
        if (source == null) { finish(); return; }

        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setBackgroundColor(Color.BLACK);
        if (Build.VERSION.SDK_INT >= 35) {
            root.setOnApplyWindowInsetsListener((view, insets) -> {
                var safe = insets.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout());
                view.setPadding(safe.left, safe.top, safe.right, safe.bottom);
                return insets;
            });
        }
        LinearLayout bar = new LinearLayout(this);
        bar.setGravity(Gravity.CENTER_VERTICAL);
        Button back = new Button(this);
        back.setText("Terug");
        back.setOnClickListener(view -> finish());
        bar.addView(back, new LinearLayout.LayoutParams(-2, -2));
        TextView title = new TextView(this);
        title.setText(getIntent().getStringExtra("name"));
        title.setTextColor(Color.WHITE);
        title.setTextSize(15);
        title.setMaxLines(2);
        bar.addView(title, new LinearLayout.LayoutParams(0, -2, 1));
        Button hud = new Button(this);
        hud.setText(showHud ? R.string.video_hud_on : R.string.video_hud_off);
        hud.setEnabled(false);
        hud.setOnClickListener(view -> {
            showHud = !showHud;
            hud.setText(showHud ? R.string.video_hud_on : R.string.video_hud_off);
            preview.update();
        });
        bar.addView(hud, new LinearLayout.LayoutParams(-2, -2));
        root.addView(bar, new LinearLayout.LayoutParams(-1, -2));

        FrameLayout screen = new FrameLayout(this);
        video = new VideoView(this);
        screen.addView(video, new FrameLayout.LayoutParams(-1, -1, Gravity.CENTER));
        preview = new HudPreview(this, getIntent().getLongExtra("offset", 0));
        preview.setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_NO);
        screen.addView(preview, new FrameLayout.LayoutParams(-1, -1));
        root.addView(screen, new LinearLayout.LayoutParams(-1, 0, 1));
        setContentView(root);

        MediaController controls = new MediaController(this);
        controls.setAnchorView(screen);
        video.setMediaController(controls);
        video.setOnPreparedListener(player -> {
            ready = false;
            if (position > 0) {
                player.setOnSeekCompleteListener(seeking -> {
                    seeking.setOnSeekCompleteListener(null);
                    prepared(controls);
                });
                player.seekTo(position, MediaPlayer.SEEK_CLOSEST);
            } else {
                prepared(controls);
            }
        });
        video.setOnErrorListener((player, code, extra) -> {
            ready = false;
            preview.update();
            new AlertDialog.Builder(this).setTitle("Video kan niet worden geopend")
                .setMessage("Koppel het originele videobestand opnieuw als het is verplaatst of verwijderd.")
                .setPositiveButton("Terug", (dialog, button) -> finish()).show();
            return true;
        });
        video.setOnCompletionListener(player -> autoPlay = false);
        video.setVideoURI(source);
        loadHud(hud);
    }

    private void loadHud(Button toggle) {
        String session = getIntent().getStringExtra("session");
        if (session == null) return;
        Context context = getApplicationContext();
        boolean imperial = getIntent().getBooleanExtra("imperial", false);
        new Thread(() -> {
            try {
                var timeline = new VideoTimeline(new Sessions(context).session(session));
                if (timeline.points().isEmpty()) return;
                var drawing = new HudDrawing(timeline, imperial);
                runOnUiThread(() -> {
                    if (isDestroyed() || isFinishing()) return;
                    preview.drawing = drawing;
                    toggle.setEnabled(true);
                    preview.update();
                });
            } catch (IOException | JSONException error) {
                android.util.Log.w("Ridgeline", "Unable to load the HUD preview", error);
            }
        }, "Ridgeline HUD preview").start();
    }

    private void prepared(MediaController controls) {
        ready = true;
        if (preview != null) preview.update();
        if (resumed) {
            if (autoPlay) video.start();
            controls.show(2500);
        }
    }

    @Override protected void onResume() {
        super.onResume();
        resumed = true;
        if (ready && autoPlay) video.start();
        if (preview != null) preview.update();
    }

    @Override protected void onPause() {
        super.onPause();
        resumed = false;
        if (ready) {
            autoPlay = video.isPlaying();
            position = video.getCurrentPosition();
            video.pause();
        }
        if (preview != null) preview.update();
    }

    @Override protected void onSaveInstanceState(Bundle state) {
        super.onSaveInstanceState(state);
        state.putLong("position", ready ? video.getCurrentPosition() : position);
        state.putBoolean("playing", autoPlay);
        state.putBoolean("showHud", showHud);
    }

    @Override protected void onDestroy() {
        resumed = false;
        if (preview != null) preview.update();
        if (video != null) video.stopPlayback();
        super.onDestroy();
    }

    private final class HudPreview extends View {
        private final long offset;
        private HudDrawing drawing;
        private int lastPosition = -1;
        private final Runnable tick = new Runnable() {
            @Override public void run() {
                if (!resumed || !ready || !showHud || drawing == null) return;
                int current = video.getCurrentPosition();
                if (current != lastPosition) {
                    lastPosition = current;
                    invalidate();
                }
                postDelayed(this, 100);
            }
        };

        HudPreview(Context context, long offset) {
            super(context);
            this.offset = offset;
        }

        void update() {
            removeCallbacks(tick);
            lastPosition = -1;
            invalidate();
            if (resumed && ready && showHud && drawing != null) post(tick);
        }

        @Override protected void onDraw(Canvas canvas) {
            int width = video.getWidth(), height = video.getHeight();
            if (!ready || !showHud || drawing == null || width <= 0 || height <= 0) return;
            drawing.configure(width, height);
            canvas.save();
            canvas.clipRect(video.getLeft(), video.getTop(), video.getRight(), video.getBottom());
            canvas.translate(video.getLeft(), video.getBottom() - height * .02f - drawing.height());
            drawing.draw(canvas, offset + video.getCurrentPosition());
            canvas.restore();
        }
    }
}
