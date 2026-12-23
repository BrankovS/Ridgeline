package app.ridgeline.ski;

import java.io.*;
import java.net.*;
import java.nio.charset.StandardCharsets;
import java.text.Normalizer;
import java.util.Locale;
import java.util.regex.*;

// SkiMap.org publishes resort search results and year-grouped map figures as HTML.
final class TrailArchive {
    static final String SITE = "https://skimap.org/";
    static final class Match {
        final String id, label;
        Match(String id, String label) { this.id = id; this.label = label; }
    }

    private static String words(String s) {
        return Normalizer.normalize(s, Normalizer.Form.NFD).toLowerCase(Locale.ROOT)
            .replaceAll("\\p{M}+", "").replaceAll("[^\\p{L}\\p{N}]+", " ").trim();
    }
    static Match resort(String html, String query, String region) {
        String key = words(query);
        if (key.isEmpty()) return null;
        Match best = null;
        int high = 0;
        Matcher links = Pattern.compile("href=\"/skiareas/view/(\\d+)\"[^>]*>(.*?)</a>", Pattern.DOTALL).matcher(html);
        while (links.find()) {
            String block = links.group(2);
            Matcher title = Pattern.compile("class=\"fw-bold\">([^<]+)").matcher(block);
            if (!title.find() || !block.contains("Downhill")) continue;
            String name = title.group(1).replace("&amp;", "&").trim();
            String full = words(name);
            if (!(" " + full + " ").contains(" " + key + " ")) continue;
            int score = full.equals(key) ? 4 : full.startsWith(key + " ") ? 3 : 1;
            for (String part : region.split(",")) {
                String token = words(part);
                if (token.length() > 2 && !token.equals(key) && words(block).contains(token)) score += 4;
            }
            if (score > high) {
                best = new Match(links.group(1), name.split("\\s*\\(")[0]);
                high = score;
            } else if (score == high) best = null;
        }
        return best;
    }

    static Match edition(String html, Match resort, String query) {
        Matcher figures = Pattern.compile("id=\"ski-map-(\\d+)\"[^>]*>(.*?)</figure>", Pattern.DOTALL).matcher(html);
        Match best = null;
        int high = 0;
        while (figures.find()) {
            String body = figures.group(2);
            if (!body.contains(">downhill<")) continue;
            Matcher year = Pattern.compile("Published in (\\d{4})").matcher(body);
            if (!year.find()) continue;
            int score = Integer.parseInt(year.group(1)) * 10;
            if (body.contains(">village / base<") || body.contains(">night skiing<")) score -= 45;
            if (words(body).contains(words(query))) score += 6;
            if (score > high) {
                best = new Match(figures.group(1), resort.label + " · " + year.group(1));
                high = score;
            }
        }
        return best;
    }

    static Match find(String query, String region) throws IOException {
        if (query.matches("#[0-9]{1,8}")) return new Match(query.substring(1), "Map " + query);
        Match area = resort(page("search/results?query=" + URLEncoder.encode(query, "UTF-8")), query, region);
        return area == null ? null : edition(page("skiareas/view/" + area.id), area, query);
    }

    private static String page(String path) throws IOException {
        ByteArrayOutputStream data = new ByteArrayOutputStream();
        fetch(path, data, 2_000_000);
        return data.toString(StandardCharsets.UTF_8.name());
    }

    static void fetch(String path, OutputStream out, int limit) throws IOException {
        URL url = new URL(SITE + path);
        for (int hop = 0; hop < 4; hop++) {
            if (!url.getProtocol().equals("https") || !(url.getHost().equals("skimap.org") ||
                    url.getHost().equals("files.skimap.org"))) throw new IOException("Unexpected map host");
            HttpURLConnection c = (HttpURLConnection) url.openConnection();
            c.setInstanceFollowRedirects(false);
            c.setConnectTimeout(6000);
            c.setReadTimeout(12000);
            c.setRequestProperty("User-Agent", "Ridgeline-Ski-Tracker/1.21 (Android offline maps)");
            try {
                int status = c.getResponseCode();
                if (status >= 301 && status <= 308 && c.getHeaderField("Location") != null) {
                    url = new URL(url, c.getHeaderField("Location"));
                    continue;
                }
                if (status != 200 || c.getContentLengthLong() > limit) throw new IOException("Map unavailable");
                try (InputStream input = c.getInputStream()) {
                    byte[] buf = new byte[16384];
                    int n;
                    while ((n = input.read(buf)) != -1) {
                        if ((limit -= n) < 0) throw new IOException("Map too large");
                        out.write(buf, 0, n);
                    }
                }
                return;
            } finally { c.disconnect(); }
        }
        throw new IOException("Too many redirects");
    }
}
