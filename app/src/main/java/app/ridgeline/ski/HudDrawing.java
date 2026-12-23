package app.ridgeline.ski;

import android.graphics.Canvas;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.Typeface;

final class HudDrawing {
    private static final int LIGHT = 0xfff0f8ff;
    private static final int CYAN = 0xff73d6ff;
    private static final int SPEED_ALPHA = Math.round(255 * .75f);
    private final VideoTimeline timeline;
    private final boolean imperial;
    private final Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Path route = new Path();
    private float base, margin, mapWidth, mapLeft;
    private int width, height, videoHeight;
    private double minX, minY, mapScale, horizontalInset, verticalInset;

    HudDrawing(VideoTimeline timeline, boolean imperial) {
        this.timeline = timeline;
        this.imperial = imperial;
    }

    void configure(int width, int videoHeight) {
        if (this.width == width && this.videoHeight == videoHeight) return;
        this.width = width;
        this.videoHeight = videoHeight;
        base = Math.min(width, videoHeight);
        margin = width * .035f;
        mapWidth = Math.min(width * .41f, base * .32f);
        mapLeft = width - margin - mapWidth;
        height = Math.max(2, Math.round(base * .22f));
        buildRoute();
    }

    int height() { return height; }

    void draw(Canvas canvas, long sessionTimeMs) {
        VideoTimeline.Reading reading = timeline.at(sessionTimeMs);
        drawSpeed(canvas, reading);
        drawMap(canvas, reading);
    }

    private void buildRoute() {
        route.reset();
        double maxX = -Double.MAX_VALUE, maxY = -Double.MAX_VALUE;
        minX = Double.MAX_VALUE;
        minY = Double.MAX_VALUE;
        for (VideoTimeline.Point point : timeline.points()) {
            minX = Math.min(point.x(), minX);
            minY = Math.min(point.y(), minY);
            maxX = Math.max(point.x(), maxX);
            maxY = Math.max(point.y(), maxY);
        }
        if (timeline.points().isEmpty()) return;
        double width = mapWidth - base * .055f, height = base * .17f;
        double spanX = Math.max(.00005, maxX - minX), spanY = Math.max(.00005, maxY - minY);
        mapScale = Math.min(width / spanX, height / spanY);
        horizontalInset = (mapWidth - (maxX - minX) * mapScale) / 2;
        verticalInset = (height - (maxY - minY) * mapScale) / 2 + base * .02f;
        boolean first = true;
        for (VideoTimeline.Point point : timeline.points()) {
            if (first) route.moveTo(mapX(point.x()), mapY(point.y()));
            else route.lineTo(mapX(point.x()), mapY(point.y()));
            first = false;
        }
    }

    private void drawSpeed(Canvas canvas, VideoTimeline.Reading reading) {
        float bottom = height - base * .007f;
        float top = bottom - base * .125f;
        float right = margin + base * .23f;
        float inset = base * .019f;
        float corner = base * .016f;
        int layer = canvas.saveLayerAlpha(margin, top, right, bottom, SPEED_ALPHA);
        paint.setStyle(Paint.Style.FILL);
        paint.setColor(0xff102031);
        canvas.drawRoundRect(margin, top, right, bottom, corner, corner, paint);
        text(canvas, "SNELHEID", margin + inset, top + base * .034f, base * .022f, CYAN, true);
        String speed = reading == null || !Double.isFinite(reading.metersPerSecond()) ? "—"
            : String.valueOf(Math.round(reading.metersPerSecond() * (imperial ? 2.236936 : 3.6)));
        float baseline = top + base * .098f;
        text(canvas, speed, margin + inset, baseline, base * .063f, LIGHT, true);
        paint.setTextAlign(Paint.Align.RIGHT);
        text(canvas, imperial ? "mph" : "km/u", right - inset, baseline, base * .022f, LIGHT, false);
        paint.setTextAlign(Paint.Align.LEFT);
        canvas.restoreToCount(layer);
    }

    private void drawMap(Canvas canvas, VideoTimeline.Reading reading) {
        float line = Math.max(1.5f, base * .0045f);
        paint.setStyle(Paint.Style.STROKE);
        paint.setStrokeCap(Paint.Cap.ROUND);
        paint.setStrokeJoin(Paint.Join.ROUND);
        paint.setStrokeWidth(line * 2);
        paint.setColor(0x95102031);
        canvas.drawPath(route, paint);
        paint.setStrokeWidth(line);
        paint.setColor(0xd0f0f8ff);
        canvas.drawPath(route, paint);
        paint.setStyle(Paint.Style.FILL);
        if (reading != null) {
            float x = mapX(reading.x()), y = mapY(reading.y());
            paint.setColor(0xee102031);
            canvas.drawCircle(x, y, base * .012f, paint);
            paint.setColor(CYAN);
            canvas.drawCircle(x, y, base * .008f, paint);
        }
    }

    private float mapX(double coordinate) { return (float) (mapLeft + horizontalInset + (coordinate - minX) * mapScale); }
    private float mapY(double coordinate) { return (float) (verticalInset + (coordinate - minY) * mapScale); }

    private void text(Canvas canvas, String text, float x, float y, float size, int color, boolean bold) {
        paint.setStyle(Paint.Style.FILL);
        paint.setTypeface(bold ? Typeface.DEFAULT_BOLD : Typeface.DEFAULT);
        paint.setTextSize(size);
        paint.setColor(color);
        canvas.drawText(text, x, y, paint);
    }
}
