package app.ridgeline.ski;

import android.graphics.*;
import android.graphics.pdf.PdfRenderer;
import android.os.ParcelFileDescriptor;
import android.util.AtomicFile;
import java.io.*;
import java.util.zip.*;
import org.json.*;

final class TrailPoster {
    private static final int PIXELS = 12000000;
    final File directory;
    TrailPoster(File directory) { this.directory = directory; }

    private AtomicFile file(String id) throws IOException {
        if (id == null || !id.matches("faschina|[0-9a-f-]{36}")) throw new IOException("Unknown area");
        return new AtomicFile(new File(directory, id + ".poster"));
    }
    synchronized void delete(String id) {
        try { file(id).delete(); } catch (IOException ignored) {}
    }
    synchronized String label(String id) {
        try (ZipFile zip = new ZipFile(file(id).getBaseFile())) {
            return new JSONObject().put("title", zip.getComment()).put("pages", zip.size()).toString();
        } catch (IOException | JSONException unavailable) { return ""; }
    }

    synchronized InputStream image(String id, int index) throws IOException {
        ZipFile zip = new ZipFile(file(id).getBaseFile());
        try {
            ZipEntry entry = zip.getEntry(index + ".jpg");
            if (entry == null) throw new IOException("Unknown plan page");
            return new FilterInputStream(zip.getInputStream(entry)) {
                @Override public void close() throws IOException {
                    try { super.close(); } finally { zip.close(); }
                }
            };
        } catch (IOException invalid) { zip.close(); throw invalid; }
    }

    static String nearby(JSONObject pack) {
        String name = pack.optString("name").split(",")[0].trim();
        if (!name.matches("[+0-9. -]+")) return name;
        JSONArray labels = pack.optJSONArray("labels");
        String nearest = "";
        double best = Double.MAX_VALUE;
        for (int i = 0; labels != null && i < labels.length(); i++) {
            JSONObject label = labels.optJSONObject(i);
            if (label == null || !"place".equals(label.optString("kind"))) continue;
            double distance = Math.hypot(label.optDouble("x") - pack.optInt("width") / 2.,
                label.optDouble("y") - pack.optInt("height") / 2.);
            if (distance < best) { best = distance; nearest = label.optString("name"); }
        }
        return nearest;
    }

    boolean download(String id, String query, String region) {
        if (query.isEmpty()) return false;
        File tmp = null;

        try {
            TrailArchive.Match match = TrailArchive.find(query, region);
            if (match == null) return false;
            if (!directory.exists() && !directory.mkdirs()) return false;
            tmp = File.createTempFile("poster", ".tmp", directory);
            try (FileOutputStream stream = new FileOutputStream(tmp)) {
                TrailArchive.fetch("skimaps/view/" + match.id, stream, 35000000);
            }
            return store(id, match.label + " · SkiMap.org / " + match.id, tmp);
        } catch (IOException | RuntimeException | OutOfMemoryError unavailable) {
            return false;
        } finally {

            if (tmp != null) tmp.delete();
        }
    }

    private boolean store(String id, String label, File source) throws IOException {
        File archive = File.createTempFile("plan", ".zip", directory);
        try {
            try (ZipOutputStream zip = new ZipOutputStream(new BufferedOutputStream(new FileOutputStream(archive)))) {
                zip.setLevel(0);
                zip.setComment(label);
                decode(source, zip);
            }
            synchronized (this) {
                if (!id.equals("faschina") && !new File(directory, id + ".json").isFile()) return false;
                AtomicFile target = file(id);
                FileOutputStream out = target.startWrite();
                try (FileInputStream in = new FileInputStream(archive)) {
                    byte[] buffer = new byte[16384];
                    int n;
                    while ((n = in.read(buffer)) != -1) out.write(buffer, 0, n);
                    target.finishWrite(out);
                    return true;
                } catch (IOException | RuntimeException error) {
                    target.failWrite(out);
                    throw error;
                }
            }
        } finally { archive.delete(); }
    }

    private static void write(ZipOutputStream zip, Bitmap image, int index) throws IOException {
        if (image == null) throw new IOException("Invalid poster");
        try {
            zip.putNextEntry(new ZipEntry(index + ".jpg"));
            if (!image.compress(Bitmap.CompressFormat.JPEG, 95, zip)) throw new IOException("Cannot encode poster");
            zip.closeEntry();
        } finally { image.recycle(); }
    }

    private static void decode(File file, ZipOutputStream zip) throws IOException {
        BitmapFactory.Options opts = new BitmapFactory.Options();
        opts.inJustDecodeBounds = true;
        BitmapFactory.decodeFile(file.getPath(), opts);
        if (opts.outWidth > 0 && opts.outHeight > 0) {
            opts.inJustDecodeBounds = false;
            opts.inSampleSize = 1;
            while ((long)(opts.outWidth / opts.inSampleSize) * (opts.outHeight / opts.inSampleSize) > PIXELS ||
                    Math.max(opts.outWidth, opts.outHeight) / opts.inSampleSize > 6000) opts.inSampleSize *= 2;
            write(zip, BitmapFactory.decodeFile(file.getPath(), opts), 0);
            return;
        }
        try (ParcelFileDescriptor descriptor = ParcelFileDescriptor.open(file, ParcelFileDescriptor.MODE_READ_ONLY);
             PdfRenderer pdf = new PdfRenderer(descriptor)) {
            int count = Math.min(4, pdf.getPageCount());
            if (count < 1) throw new IOException("Empty plan");
            // Folded resort brochures often put the illustrated panorama on the reverse.
            int first = 0, best = -1;
            for (int i = 0; i < count && count > 1; i++) {
                try (PdfRenderer.Page page = pdf.openPage(i)) {
                    Bitmap preview = Bitmap.createBitmap(160, 120, Bitmap.Config.ARGB_8888);
                    preview.eraseColor(Color.WHITE);
                    page.render(preview, null, null, PdfRenderer.Page.RENDER_MODE_FOR_DISPLAY);
                    int ink = 0;
                    for (int y = 0; y < 120; y++) for (int x = 0; x < 160; x++) {
                        int c = preview.getPixel(x,y);
                        if (Math.min(Color.red(c), Math.min(Color.green(c), Color.blue(c))) < 225) ink++;
                    }
                    preview.recycle();
                    if (ink > best) { best = ink; first = i; }
                }
            }
            for (int i = 0; i < count; i++) {
                try (PdfRenderer.Page page = pdf.openPage((first + i) % count)) {
                    int w = page.getWidth(), h = page.getHeight();
                    double scale = Math.min(6000. / Math.max(w,h), Math.sqrt(PIXELS / ((double) w*h)));
                    Bitmap bitmap = Bitmap.createBitmap((int)(w*scale), (int)(h*scale), Bitmap.Config.ARGB_8888);
                    bitmap.eraseColor(Color.WHITE);
                    page.render(bitmap, null, null, PdfRenderer.Page.RENDER_MODE_FOR_DISPLAY);
                    write(zip, bitmap, i);
                }
            }
        }
    }
}
