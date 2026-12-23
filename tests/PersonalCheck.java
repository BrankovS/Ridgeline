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
    Sessions store=new Sessions(new android.content.Context());
    assert store.history().length()==0;
    JSONArray first=new JSONArray(); for(int i=0;i<100;i++)first.put(path.get(i));
    assert store.personal("","null","one","Test",first);
    store=new Sessions(new android.content.Context());
    assert !store.personal("","null","one","Renamed",first);
    assert store.history().length()==1;
    String id=store.history().getJSONObject(0).getString("id");
    JSONObject old=store.original(id);
    assert store.personal(id,old.getJSONArray("imports").toString(),"two","",path);
    assert store.history().length()==1;
    JSONObject merged=store.original(id);
    assert merged.getDouble("total")==r.getDouble("total");
    assert store.personal(id,merged.getJSONArray("imports").toString(),"","",null);
    assert store.original(id).toString().equals(old.toString());
    System.out.println("Save, reopen, duplicate, merge, undo passed");
 }
}
