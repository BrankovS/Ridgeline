package app.ridgeline.ski;

import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.PorterDuff;
import androidx.media3.common.OverlaySettings;
import androidx.media3.common.util.Size;
import androidx.media3.common.util.UnstableApi;
import androidx.media3.effect.CanvasOverlay;
import androidx.media3.effect.StaticOverlaySettings;

@UnstableApi
final class SkiHud extends CanvasOverlay {
    private final HudDrawing drawing;
    private final long offsetMs;
    private final OverlaySettings position = new StaticOverlaySettings.Builder()
        .setBackgroundFrameAnchor(0, -.96f).setOverlayFrameAnchor(0, -1).build();
    private long lastFrame = Long.MIN_VALUE;
    private long firstPresentationTimeUs = Long.MIN_VALUE;

    SkiHud(VideoTimeline timeline, long offsetMs, boolean imperial) {
        super(false);
        drawing = new HudDrawing(timeline, imperial);
        this.offsetMs = offsetMs;
    }

    @Override public OverlaySettings getOverlaySettings(long presentationTimeUs) { return position; }

    @Override public void configure(Size input) {
        super.configure(input);
        drawing.configure(input.getWidth(), input.getHeight());
        setCanvasSize(input.getWidth(), drawing.height());
        lastFrame = Long.MIN_VALUE;
    }

    @Override public void onDraw(Canvas canvas, long presentationTimeUs) {
        if (firstPresentationTimeUs == Long.MIN_VALUE) firstPresentationTimeUs = presentationTimeUs;
        long clipTimeUs = Math.max(0, presentationTimeUs - firstPresentationTimeUs);
        long frame = clipTimeUs / 100_000;
        if (frame == lastFrame) return;
        lastFrame = frame;
        canvas.drawColor(Color.TRANSPARENT, PorterDuff.Mode.CLEAR);
        drawing.draw(canvas, offsetMs + clipTimeUs / 1000);
    }
}
