package app.ridgeline.ski;

import org.json.*;

// Operations refer to recorded timestamps, even when the visible range is trimmed.
final class Corrections {
    static JSONObject view(JSONObject data) throws JSONException {
        JSONArray ops = data.optJSONArray("corrections"), trim = data.optJSONArray("trim");
        if (ops != null) {
            if (ops.length() > 100) throw new JSONException("Too many corrections");
            for (int i=0; i<ops.length(); i++) apply(data.getJSONArray("path"), ops.getJSONArray(i));
        }
        if (trim == null && (ops == null || ops.length()==0)) return data;
        JSONObject result = Tracker.trimmed(data, trim == null ? 0 : trim.getLong(0),
            trim == null ? Long.MAX_VALUE : trim.getLong(1));
        for(String k:new String[]{"imports","activityName"})if(data.has(k))result.put(k,data.get(k));
        if(data.has("priorSession"))result.put("canRestore",true);
        result.put("weather", data.optJSONObject("weather"));
        result.put("editCount", ops == null ? 0 : ops.length());
        return result;
    }

    private static void apply(JSONArray path, JSONArray op) throws JSONException {
        String mode = op.getString(0);
        long from=op.getLong(1), to=op.getLong(2);
        int a=-1,b=-1;
        for (int i=0;i<path.length();i++) {
            long t=path.getJSONObject(i).getLong("t");
            if (t==from) a=i;
            if (t==to) { b=i; break; }
        }
        if (a<0 || b<=a || to<=from) throw new JSONException("Invalid interval");
        for (int i=a+1;i<=b;i++) {
            JSONObject p=path.getJSONObject(i);
            if (p.optBoolean("break") || p.getLong("t")-path.getJSONObject(i-1).getLong("t")>15000)
                throw new JSONException("Recording break");
        }
        if ("repair".equals(mode)) {
            if (b-a<2 || to-from>60000) throw new JSONException("Choose nearby anchors");
            JSONObject l=path.getJSONObject(a), r=path.getJSONObject(b);
            double x=(r.getDouble("lon")-l.getDouble("lon"))*Math.cos(Math.toRadians(l.getDouble("lat")));
            double length=111195*Math.hypot(x,r.getDouble("lat")-l.getDouble("lat"));
            double speed=length*1000/(to-from), start=l.getDouble("d"), change=start+length-r.getDouble("d");
            if (speed>58) throw new JSONException("Invalid anchors");
            for (int i=a+1;i<path.length();i++) {
                JSONObject p=path.getJSONObject(i);
                if (i>=b) p.put("d",p.getDouble("d")+change);
                else {
                    double fraction=(double)(p.getLong("t")-from)/(to-from);
                    for (String key:new String[]{"lat","lon","alt","rawAlt"}) {
                        if (Double.isFinite(l.optDouble(key)) && Double.isFinite(r.optDouble(key)))
                            p.put(key,l.getDouble(key)+(r.getDouble(key)-l.getDouble(key))*fraction);
                    }
                    p.put("d",start+length*fraction);
                }
                if (i<=b) p.put("speed",speed);
            }
        } else {
            if (!mode.equals("lift") && !mode.equals("ski") && !mode.equals("flat")) throw new JSONException("Unknown mode");
            for (int i=a+1;i<=b;i++) path.getJSONObject(i).put("mode",mode).put("manual",true);
        }
    }
}
