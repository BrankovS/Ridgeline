package app.ridgeline.ski;

import android.content.res.AssetManager;
import java.io.*;
import java.util.*;
import java.nio.charset.StandardCharsets;
import org.json.*;

// Supplemental GeoNames CC BY 4.0 data. Merge only for display, so refreshed
// OpenStreetMap labels always take precedence and saved files stay unchanged.
final class MapNames {
    interface Source { InputStream open(String path) throws IOException; }

    static String display(String original, AssetManager assets) {
        try {
            JSONObject pack = new JSONObject(original);
            return merge(pack, assets::open) ? pack.toString() : original;
        } catch (IOException | JSONException | RuntimeException ignored) { return original; }
    }

    static boolean merge(JSONObject pack, Source source) throws JSONException, IOException {
        JSONArray b = pack.getJSONArray("bounds"), names = pack.getJSONArray("labels");
        double west=b.getDouble(0), south=b.getDouble(1), east=b.getDouble(2), north=b.getDouble(3);
        if (east < 5 || west >= 17.5 || north < 43.5 || south >= 49 || east-west>2 || north-south>1) return false;
        int w=pack.getInt("width"), h=pack.getInt("height");
        double top=mercator(north), range=top-mercator(south);
        int start=names.length();
        Map<String,JSONObject> existing=new HashMap<>();
        for(int i=0;i<start;i++) {
            JSONObject label=names.optJSONObject(i);
            if(label!=null) existing.put(key(label.optString("name")),label);
        }
        boolean changed=false;
        for(int lat=(int)south;lat<=north;lat++) for(int lon=(int)west;lon<=east;lon++) {
            try(InputStream input=source.open("names/"+lat+"-"+lon+".json");
                BufferedReader reader=new BufferedReader(new InputStreamReader(input, StandardCharsets.UTF_8))) {
                JSONArray rows=new JSONArray(reader.readLine());
                for(int i=0;i<rows.length();i++) {
                    JSONArray row=rows.getJSONArray(i);
                    double y=row.getDouble(0), x=row.getDouble(1);
                    if(x<west || x>east || y<south || y>north) continue;
                    String kind=row.getString(2),name=row.getString(3),height=row.optString(4);
                    boolean town=kind.equals("town");
                    JSONObject prior=existing.get(key(name));
                    if(prior!=null) {
                        if(town) { prior.put("major",true); changed=true; }
                        continue;
                    }
                    if(names.length()>=500 || name.length()>90) continue;
                    JSONObject label=new JSONObject().put("kind",town?"place":kind).put("name",name)
                        .put("x",(x-west)/(east-west)*w).put("y",(top-mercator(y))/range*h);
                    if(town) label.put("major",true);
                    if(kind.equals("peak") && height.matches("[0-9]{1,5}")) label.put("height",height);
                    existing.put(key(name),label);
                    names.put(label);
                    changed=true;
                }
            } catch(FileNotFoundException missing) { /* Outside included tiles. */ }
        }
        if(changed) pack.put("geoNames",true);
        return changed;
    }

    private static double mercator(double lat) { return Math.log(Math.tan(Math.PI/4+Math.toRadians(lat)/2)); }
    private static String key(String name) { return name.toLowerCase(Locale.ROOT).replaceAll("[ -]",""); }
}
