package app.ridgeline.ski;

import java.util.ArrayList;
import org.json.JSONObject;

// Convert offline Web Mercator lines once, off the recording thread.
final class LiftLines {
    private final ArrayList<double[]> lines = new ArrayList<>();
    private static double merc(double latitude) {
        return Math.log(Math.tan(Math.PI/4 + Math.toRadians(latitude)/2));
    }

    void add(JSONObject pack) throws Exception {
        var tracks = pack.optJSONArray("skiTracks");
        if (tracks == null) return;
        var bounds = pack.getJSONArray("bounds");
        double west = bounds.getDouble(0), top = merc(bounds.getDouble(3));
        double dx = (bounds.getDouble(2)-west)/pack.getDouble("width");
        double dy = (top-merc(bounds.getDouble(1)))/pack.getDouble("height");
        for (int i=0; i<tracks.length(); i++) {
            var track = tracks.getJSONObject(i);
            if (!"lift".equals(track.optString("kind"))) continue;
            String path = track.optString("path");
            if (!path.startsWith("M") || path.length()>40000) continue;
            String[] pairs = path.substring(1).split(" ");
            double[] line = new double[pairs.length*2];
            int k=0;
            for (String pair : pairs) {
                String[] xy = pair.split(",");
                line[k++] = west + Double.parseDouble(xy[0])*dx;
                line[k++] = Math.toDegrees(Math.atan(Math.sinh(top-Double.parseDouble(xy[1])*dy)));
            }
            lines.add(line);
        }
    }

    boolean follows(Tracker.Fix a, Tracker.Fix b) {
        double scale = 111195*Math.cos(Math.toRadians(a.lat()));
        double vx=(b.lon()-a.lon())*scale, vy=(b.lat()-a.lat())*111195;
        double span=Math.hypot(vx,vy);
        if (span<50) return false;
        for (double[] line:lines) {
            boolean start=false, middle=false, finish=false;
            for (int i=2;i<line.length;i+=2) {
                double x=(line[i-2]-a.lon())*scale, y=(line[i-1]-a.lat())*111195;
                double dx=(line[i]-line[i-2])*scale, dy=(line[i+1]-line[i-1])*111195;
                double size=dx*dx+dy*dy;
                if (size<.01 || Math.abs(vx*dx+vy*dy)<.94*span*Math.sqrt(size)) continue;
                start |= near(x,y,dx,dy,size);
                middle |= near(x-vx/2,y-vy/2,dx,dy,size);
                finish |= near(x-vx,y-vy,dx,dy,size);
                if (start && middle && finish) return true;
            }
        }
        return false;
    }

    private static boolean near(double x,double y,double dx,double dy,double size) {
        double t=Math.min(1,Math.max(0,-(x*dx+y*dy)/size));
        return Math.hypot(x+t*dx,y+t*dy)<=16;
    }
}
