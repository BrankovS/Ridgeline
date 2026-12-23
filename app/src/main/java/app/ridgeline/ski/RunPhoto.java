package app.ridgeline.ski;

import android.content.ContentResolver;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Matrix;
import android.media.ExifInterface;
import android.net.Uri;
import android.util.Base64;
import java.io.ByteArrayOutputStream;
import java.io.IOException;

final class RunPhoto {
    private static final int MAX_SIDE = 1280;
    private RunPhoto() {}

    static String read(ContentResolver resolver, Uri source) throws IOException {
        var options = new BitmapFactory.Options();
        options.inJustDecodeBounds = true;
        try (var input = resolver.openInputStream(source)) {
            if (input == null) throw new IOException("Cannot open photo");
            BitmapFactory.decodeStream(input, null, options);
        }
        int side = Math.max(options.outWidth, options.outHeight);
        if (side <= 0 || side > 50000) throw new IOException("Unsupported photo");
        options.inSampleSize = 1;
        while (side / options.inSampleSize > MAX_SIDE * 2) options.inSampleSize *= 2;
        options.inJustDecodeBounds = false;
        Bitmap image;
        try (var input = resolver.openInputStream(source)) { image = BitmapFactory.decodeStream(input, null, options); }
        if (image == null) throw new IOException("Cannot decode photo");
        int orientation = ExifInterface.ORIENTATION_NORMAL;
        try (var input = resolver.openInputStream(source)) {
            if (input != null) orientation = new ExifInterface(input).getAttributeInt(
                ExifInterface.TAG_ORIENTATION, ExifInterface.ORIENTATION_NORMAL);
        } catch (IOException ignored) {
            // Some supported image formats have no EXIF metadata.
        }
        var matrix = new Matrix();
        switch (orientation) {
            case ExifInterface.ORIENTATION_FLIP_HORIZONTAL -> matrix.setScale(-1, 1);
            case ExifInterface.ORIENTATION_ROTATE_180 -> matrix.setRotate(180);
            case ExifInterface.ORIENTATION_FLIP_VERTICAL -> matrix.setScale(1, -1);
            case ExifInterface.ORIENTATION_TRANSPOSE -> { matrix.setRotate(90); matrix.postScale(-1, 1); }
            case ExifInterface.ORIENTATION_ROTATE_90 -> matrix.setRotate(90);
            case ExifInterface.ORIENTATION_TRANSVERSE -> { matrix.setRotate(-90); matrix.postScale(-1, 1); }
            case ExifInterface.ORIENTATION_ROTATE_270 -> matrix.setRotate(-90);
            default -> { }
        }
        float scale = Math.min(1f, (float) MAX_SIDE / Math.max(image.getWidth(), image.getHeight()));
        matrix.postScale(scale, scale);
        Bitmap scaled = Bitmap.createBitmap(image, 0, 0, image.getWidth(), image.getHeight(), matrix, true);
        try {
            var output = new ByteArrayOutputStream();
            for (int quality = 86; quality >= 32; quality -= 9) {
                output.reset();
                if (scaled.compress(Bitmap.CompressFormat.JPEG, quality, output) && output.size() <= 240000)
                    return Base64.encodeToString(output.toByteArray(), Base64.NO_WRAP);
            }
            throw new IOException("Photo cannot fit within the storage limit");
        } finally {
            if (scaled != image) scaled.recycle();
            image.recycle();
        }
    }
}
