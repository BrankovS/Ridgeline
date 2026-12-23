package app.ridgeline.ski;

import org.json.*;

// Analyse absolute GPX times through the same filter as a live recording.
final class Personal {
    static JSONObject calculate(JSONArray path) throws JSONException {
        long start=path.getJSONObject(0).getLong("t"), last=0;
        Tracker tracker=new Tracker(start,0,true);
        int legs=0;
        for(int i=0;i<path.length();i++){
            JSONObject p=path.getJSONObject(i);
            long t=p.getLong("t");
            double x=p.getDouble("lon"),y=p.getDouble("lat"),alt=p.optDouble("rawAlt",p.optDouble("alt"));
            if(Math.abs(x)>180||Math.abs(y)>90||t<=last)throw new JSONException("Invalid fix");
            if(i>0 && (p.optBoolean("break")||t-last>15000))tracker.segment();
            else if(i>0)legs++;
            tracker.accept(new Tracker.Fix(y,x,alt,1,p.optDouble("speed"),t,t,alt,p.optDouble("g")));
            last=t;
        }
        tracker.flush();
        JSONObject out=tracker.snapshot(last-start,false);
        if(legs==0||out.getJSONArray("path").length()!=path.length())throw new JSONException("Invalid or isolated fixes");
        return out.put("status","finished");
    }
}
