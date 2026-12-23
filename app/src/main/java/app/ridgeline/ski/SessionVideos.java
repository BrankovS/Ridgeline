package app.ridgeline.ski;

import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.media.MediaMetadataRetriever;
import android.net.Uri;
import android.provider.OpenableColumns;
import java.io.IOException;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

final class SessionVideos {
    static final long MAX_OFFSET_MS = 48 * 60 * 60 * 1000L;
    private static final Object LOCK = new Object();
    private final Context context;
    private final SharedPreferences storage;

    record Clip(String id, String name, Uri source, long durationMs, long offsetMs, int displayHeight) {
        long positionAt(long sessionMs) { return sessionMs - offsetMs; }

        JSONObject json(boolean includeSource) throws JSONException {
            JSONObject data = new JSONObject().put("id", id).put("name", name).put("duration", durationMs)
                .put("offset", offsetMs).put("height", displayHeight);
            if (includeSource) data.put("uri", source.toString());
            return data;
        }
    }

    SessionVideos(Context context) {
        this.context = context.getApplicationContext();
        storage = this.context.getSharedPreferences("session-videos", Context.MODE_PRIVATE);
    }

    JSONArray list(String session) throws JSONException {
        synchronized (LOCK) {
            JSONArray result = new JSONArray();
            for (Clip clip : read(session)) result.put(clip.json(false));
            return result;
        }
    }

    Clip find(String session, String id) throws JSONException {
        synchronized (LOCK) {
            for (Clip clip : read(session)) if (clip.id.equals(id)) return clip;
            return null;
        }
    }

    Clip at(String session, long elapsed) throws JSONException {
        synchronized (LOCK) {
            List<Clip> clips = read(session);
            for (int i = clips.size() - 1; i >= 0; i--) {
                Clip clip = clips.get(i);
                long position = clip.positionAt(elapsed);
                if (position >= 0 && position < clip.durationMs) return clip;
            }
            return null;
        }
    }

    void add(String session, Uri source) throws IOException, JSONException {
        if (!validSession(session)) throw new IOException("Unknown session");
        long duration;
        int displayHeight;
        try (Metadata metadata = new Metadata(context, source)) {
            if (!"yes".equalsIgnoreCase(metadata.value(MediaMetadataRetriever.METADATA_KEY_HAS_VIDEO))) {
                throw new IOException("The document has no video track");
            }
            duration = metadata.number(MediaMetadataRetriever.METADATA_KEY_DURATION);
            int rotation = (int) metadata.number(MediaMetadataRetriever.METADATA_KEY_VIDEO_ROTATION);
            int width = (int) metadata.number(MediaMetadataRetriever.METADATA_KEY_VIDEO_WIDTH);
            int height = (int) metadata.number(MediaMetadataRetriever.METADATA_KEY_VIDEO_HEIGHT);
            displayHeight = rotation == 90 || rotation == 270 ? width : height;
        } catch (IllegalArgumentException error) {
            throw new IOException("Unreadable video", error);
        }
        if (duration <= 0 || duration > Integer.MAX_VALUE) throw new IOException("Unsupported clip duration");

        synchronized (LOCK) {
            List<Clip> clips = read(session);
            for (Clip clip : clips) if (clip.source.equals(source)) return;
            var resolver = context.getContentResolver();
            boolean alreadyGranted = resolver.getPersistedUriPermissions().stream().anyMatch(grant -> grant.getUri().equals(source) && grant.isReadPermission());
            resolver.takePersistableUriPermission(source, Intent.FLAG_GRANT_READ_URI_PERMISSION);
            try {
                clips.add(new Clip(UUID.randomUUID().toString(), name(source), source, duration, 0, displayHeight));
                save(session, clips);
            } catch (IOException | JSONException | RuntimeException error) {
                if (!alreadyGranted) release(source);
                throw error;
            }
        }
    }

    boolean setOffset(String session, String id, long offsetMs) throws IOException, JSONException {
        if (offsetMs > MAX_OFFSET_MS || offsetMs < -MAX_OFFSET_MS) return false;
        synchronized (LOCK) {
            List<Clip> clips = read(session);
            for (int i = 0; i < clips.size(); i++) {
                Clip clip = clips.get(i);
                if (!clip.id.equals(id)) continue;
                clips.set(i, new Clip(clip.id, clip.name, clip.source, clip.durationMs, offsetMs, clip.displayHeight));
                save(session, clips);
                return true;
            }
            return false;
        }
    }

    boolean remove(String session, String id) throws IOException, JSONException {
        synchronized (LOCK) {
            List<Clip> clips = read(session);
            Clip removed = null;
            for (Clip clip : clips) if (clip.id.equals(id)) { removed = clip; break; }
            if (removed == null) return false;
            clips.remove(removed);
            save(session, clips);
            for (String other : storage.getAll().keySet()) {
                for (Clip clip : read(other)) if (clip.source.equals(removed.source)) return true;
            }
            release(removed.source);
            return true;
        }
    }

    private void release(Uri source) {
        try {
            context.getContentResolver().releasePersistableUriPermission(source, Intent.FLAG_GRANT_READ_URI_PERMISSION);
        } catch (SecurityException ignored) {
            // Access may already have been revoked by the document provider.
        }
    }

    private static boolean validSession(String session) { return session != null && session.matches("[0-9a-f-]{36}"); }

    private List<Clip> read(String session) throws JSONException {
        List<Clip> clips = new ArrayList<>();
        if (!validSession(session)) return clips;
        JSONArray stored = new JSONArray(storage.getString(session, "[]"));
        for (int i = 0; i < stored.length(); i++) {
            JSONObject item = stored.getJSONObject(i);
            clips.add(new Clip(item.getString("id"), item.getString("name"), Uri.parse(item.getString("uri")),
                item.getLong("duration"), item.getLong("offset"), item.optInt("height")));
        }
        return clips;
    }

    private void save(String session, List<Clip> clips) throws JSONException, IOException {
        JSONArray array = new JSONArray();
        for (Clip clip : clips) array.put(clip.json(true));
        SharedPreferences.Editor editor = storage.edit();
        if (clips.isEmpty()) editor.remove(session);
        else editor.putString(session, array.toString());
        if (!editor.commit()) throw new IOException("Could not save video link");
    }

    private String name(Uri uri) {
        try (var cursor = context.getContentResolver().query(uri, new String[]{OpenableColumns.DISPLAY_NAME}, null, null, null)) {
            if (cursor != null && cursor.moveToFirst()) {
                String name = cursor.getString(0);
                if (name != null && !name.trim().isEmpty()) return name.substring(0, Math.min(140, name.length()));
            }
        }
        return "Cameravideo";
    }

    private static final class Metadata implements AutoCloseable {
        private final MediaMetadataRetriever reader = new MediaMetadataRetriever();

        Metadata(Context context, Uri uri) throws IOException {
            try { reader.setDataSource(context, uri); }
            catch (RuntimeException error) {
                close();
                throw error;
            }
        }

        String value(int key) { return reader.extractMetadata(key); }

        long number(int key) {
            try { return Long.parseLong(value(key)); }
            catch (NumberFormatException ignored) { return 0; }
        }

        @Override public void close() throws IOException { reader.release(); }
    }
}
