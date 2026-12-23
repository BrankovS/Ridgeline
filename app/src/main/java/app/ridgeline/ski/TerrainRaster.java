package app.ridgeline.ski;

import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.graphics.Path;
import android.os.Build;
import android.util.Base64;
import java.io.ByteArrayOutputStream;
import java.io.IOException;

final class TerrainRaster {
    private TerrainRaster() {}

    static String render(float[][] elevations, float metersPerPixel) throws IOException {
        int n = elevations.length;
        float[][] smooth = new float[n][n];
        float low = Float.MAX_VALUE, high = -Float.MAX_VALUE;
        for (int y = 0; y < n; y++) for (int x = 0; x < n; x++) {
            float sum = 0;
            int samples = 0;
            for (int j = Math.max(0, y - 1); j <= Math.min(n - 1, y + 1); j++) {
                for (int i = Math.max(0, x - 1); i <= Math.min(n - 1, x + 1); i++) {
                    sum += elevations[j][i];
                    samples++;
                }
            }
            float elevation = sum / samples;
            smooth[y][x] = elevation;
            low = Math.min(elevation, low);
            high = Math.max(elevation, high);
        }

        int[] pixels = new int[n * n];
        for (int y = 0; y < n; y++) for (int x = 0; x < n; x++) {
            float h = smooth[y][x];
            float dx = (smooth[y][Math.min(n - 1, x + 1)] - smooth[y][Math.max(0, x - 1)]) / (2 * metersPerPixel);
            float dy = (smooth[Math.min(n - 1, y + 1)][x] - smooth[Math.max(0, y - 1)][x]) / (2 * metersPerPixel);
            double light = (.8 + .424 * dx + .424 * dy) / Math.sqrt(1 + dx * dx + dy * dy);
            int shade = (int) Math.max(-35, Math.min(20, (light - .65) * 55));
            float height = Math.max(0, Math.min(1, (h - low) / Math.max(300, high - low)));
            int r = Math.min(255, (int) (208 + 40 * height) + shade);
            int g = Math.min(255, (int) (224 + 17 * height) + shade);
            int b = Math.min(255, (int) (189 + 35 * height) + shade);
            pixels[y * n + x] = 0xff000000 | r << 16 | g << 8 | b;
        }

        Bitmap map = Bitmap.createBitmap(n, n, Bitmap.Config.ARGB_8888);
        try {
            map.setPixels(pixels, 0, n, 0, 0, n, n);
            drawContours(new Canvas(map), smooth, low, high);
            ByteArrayOutputStream output = new ByteArrayOutputStream();
            Bitmap.CompressFormat format = Build.VERSION.SDK_INT >= 30 ? Bitmap.CompressFormat.WEBP_LOSSY : Bitmap.CompressFormat.WEBP;
            if (!map.compress(format, 88, output)) throw new IOException("Unable to encode terrain map");
            return Base64.encodeToString(output.toByteArray(), Base64.NO_WRAP);
        } finally {
            map.recycle();
        }
    }

    private static void drawContours(Canvas canvas, float[][] surface, float low, float high) {
        Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG);
        paint.setStyle(Paint.Style.STROKE);
        int interval = high - low > 2500 ? 50 : 25;
        int n = surface.length;
        float[] xs = new float[4], ys = new float[4];
        Path path = new Path();
        for (int level = ((int) Math.floor(low / interval) + 1) * interval; level < high; level += interval) {
            path.reset();
            for (int y = 0; y < n - 2; y += 2) for (int x = 0; x < n - 2; x += 2) {
                float a = surface[y][x], b = surface[y][x + 2], c = surface[y + 2][x + 2], d = surface[y + 2][x];
                int count = 0;
                if ((a < level) != (b < level)) { xs[count] = x + intersection(a, b, level); ys[count++] = y; }
                if ((b < level) != (c < level)) { xs[count] = x + 2; ys[count++] = y + intersection(b, c, level); }
                if ((c < level) != (d < level)) { xs[count] = x + 2 - intersection(c, d, level); ys[count++] = y + 2; }
                if ((d < level) != (a < level)) { xs[count] = x; ys[count++] = y + 2 - intersection(d, a, level); }
                for (int i = 0; i + 1 < count; i += 2) {
                    path.moveTo(xs[i], ys[i]);
                    path.lineTo(xs[i + 1], ys[i + 1]);
                }
            }
            paint.setColor(level % 100 == 0 ? 0x7d586f55 : 0x51586f55);
            paint.setStrokeWidth(level % 100 == 0 ? 1.05f : .65f);
            canvas.drawPath(path, paint);
        }
    }

    private static float intersection(float from, float to, int level) { return 2 * (level - from) / (to - from); }
}
