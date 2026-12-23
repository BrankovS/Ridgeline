package app.ridgeline.ski;
import org.json.*;
public class PersonalCheck {
 public static void main(String[] args)throws Exception{
    JSONArray path=new JSONArray();
    for(int i=0;i<200;i++)path.put(new JSONObject().put("lat",45+i*.00005+(i>=100?1:0)).put("lon",8).put("alt",2000-i).put("t",1700000000000L+i*1000).put("break",i==100));
    JSONObject r=Personal.calculate(path);
    System.out.println(r.getDouble("total")+" "+r.getInt("runs"));
    assert r.getDouble("total")>1000&&r.getDouble("total")<1200;
    assert r.getJSONArray("path").getJSONObject(100).optBoolean("break");
 }
}
