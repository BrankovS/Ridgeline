package app.ridgeline.ski;

import java.io.*;
import java.net.*;
import java.time.*;
import java.util.Locale;
import org.json.*;

final class MountainWeather {
    static JSONObject fetch(JSONObject data) throws Exception {
        JSONArray path=data.getJSONArray("path");
        JSONObject p=path.getJSONObject(path.length()/2);
        long time=p.getLong("t")/1000;
        LocalDate day=Instant.ofEpochSecond(time).atZone(ZoneOffset.UTC).toLocalDate();
        LocalDate today=LocalDate.now(ZoneOffset.UTC);
        if (day.isAfter(today)) throw new IOException("Future recording");
        String host=day.isBefore(today.minusDays(7)) ? "archive-api.open-meteo.com/v1/archive" :
            "api.open-meteo.com/v1/forecast";
        String url=String.format(Locale.ROOT,"https://%s?latitude=%.2f&longitude=%.2f&start_date=%s&end_date=%s&timeformat=unixtime&hourly=temperature_2m,wind_speed_10m,snowfall,snow_depth,weather_code",
            host,p.getDouble("lat"),p.getDouble("lon"),day,day);
        HttpURLConnection c=(HttpURLConnection)URI.create(url).toURL().openConnection();
        c.setConnectTimeout(8000);
        c.setReadTimeout(10000);
        c.setInstanceFollowRedirects(false);
        try (InputStream in=c.getInputStream(); ByteArrayOutputStream bytes=new ByteArrayOutputStream()) {
            byte[] buf=new byte[4096];
            for(int n;(n=in.read(buf))!=-1;) {
                if (bytes.size()+n>100000) throw new IOException("Oversized response");
                bytes.write(buf,0,n);
            }
            return hour(new JSONObject(bytes.toString("UTF-8")).getJSONObject("hourly"),time);
        } finally { c.disconnect(); }
    }

    static JSONObject hour(JSONObject hourly,long time) throws JSONException {
        JSONArray times=hourly.getJSONArray("time");
        int idx=0;
        for(int i=1;i<times.length();i++)
            if(Math.abs(times.getLong(i)-time)<Math.abs(times.getLong(idx)-time)) idx=i;
        long stamp=times.getLong(idx);
        if(Math.abs(stamp-time)>3600) throw new JSONException("No data");
        JSONObject result=new JSONObject().put("time",stamp*1000).put("temperature_2m",hourly.getJSONArray("temperature_2m").getDouble(idx));
        for(String key:new String[]{"snowfall","wind_speed_10m","snow_depth","weather_code"}) {
            JSONArray a=hourly.optJSONArray(key);
            if(a!=null && Double.isFinite(a.optDouble(idx))) result.put(key,a.getDouble(idx));
        }
        return result;
    }
}
