package app.ridgeline.ski;

import org.json.*;

public class SessionToolsCheck {
    public static void main(String[] args) throws Exception {
        JSONArray path=new JSONArray();
        for(int i=0;i<32;i++) path.put(new JSONObject().put("lat",47+i*.00009).put("lon",i==3?11:10)
            .put("t",1000+i*2000).put("speed",i==3?40:5).put("alt",2000-i*3+(i==3?200:0))
            .put("d",i*10+(i>=3?100:0)).put("mode","ski"));
        JSONObject original=new JSONObject().put("id","test").put("path",path).put("elapsed",120).put("start",1000);
        JSONArray ops=new JSONArray().put(new JSONArray().put("repair").put(5000).put(9000))
            .put(new JSONArray().put("lift").put(25000).put(35000));
        original.put("corrections",ops);
        JSONObject edited=Corrections.view(new JSONObject(original.toString()));
        assert edited.getInt("runs")==2;
        assert edited.getLong("elapsed")==120;
        assert edited.getJSONArray("path").getJSONObject(14).getBoolean("liftConfirmed");
        assert edited.getDouble("total")<311 && edited.getDouble("maxAlt")==2000;
        assert path.getJSONObject(3).getDouble("lon")==11;
        JSONObject trimmed=Corrections.view(new JSONObject(original.toString()).put("trim",new JSONArray().put(3000).put(59000)));
        assert trimmed.getJSONArray("path").length()==29;
        ops.remove(1);
        assert Corrections.view(new JSONObject(original.toString())).getInt("runs")==1;
        path.getJSONObject(3).put("break",true);
        try { Corrections.view(original); throw new AssertionError(); } catch(JSONException expected) {}
        JSONObject weather=MountainWeather.hour(new JSONObject("{\"time\":[0,3600],\"temperature_2m\":[-1,-3],\"snow_depth\":[0,null]}"),3000);
        assert weather.getInt("temperature_2m")==-3 && !weather.has("snow_depth");
        System.out.println("Session edits, trim, undo, gaps and weather passed");
    }
}
