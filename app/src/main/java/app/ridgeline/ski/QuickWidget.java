package app.ridgeline.ski;

import android.app.*;
import android.appwidget.*;
import android.content.*;
import android.os.Bundle;
import android.view.View;
import android.widget.*;
import java.util.Locale;
import java.time.*;
import org.json.*;

public final class QuickWidget extends AppWidgetProvider {
    static final String[] choices={"Adaptive","Start","Pause","Resume","Stop","Status","Speed","Top speed","Average","Distance","Descent","Ascent","Altitude","Highest","Runs","Duration","Ski time","None"};
    static final String[] periods={"Active","Today","Latest","Season","Lifetime"};
    static final int FLAGS=PendingIntent.FLAG_IMMUTABLE|PendingIntent.FLAG_UPDATE_CURRENT;
    static SharedPreferences prefs(Context c){return c.getSharedPreferences("quick",0);}
    static JSONArray saved;
    public static final class Setup extends Activity {
        protected void onCreate(Bundle b){
            super.onCreate(b);
            setResult(RESULT_CANCELED);
            int id=getIntent().getIntExtra(AppWidgetManager.EXTRA_APPWIDGET_ID,-1);
            var info=AppWidgetManager.getInstance(this).getAppWidgetInfo(id);
            if(info==null||!info.provider.equals(new ComponentName(this,QuickWidget.class))){finish();return;}
            var panel=new LinearLayout(this);panel.setOrientation(LinearLayout.VERTICAL);panel.setPadding(32,64,32,32);
            Spinner[] options=new Spinner[3];
            for(int i=0;i<3;i++){
                TextView label=new TextView(this);label.setText(new String[]{"Primary button or metric","Second row · resize for more room","Period for statistics"}[i]);panel.addView(label);
                Spinner s=options[i]=new Spinner(this);
                s.setAdapter(new ArrayAdapter<>(this,android.R.layout.simple_spinner_dropdown_item,i==2?periods:i==0?java.util.Arrays.copyOf(choices,17):choices));
                s.setSelection(prefs(this).getInt(id+":"+i,i==1?17:0));
                panel.addView(s,-1,(int)(60*getResources().getDisplayMetrics().density));
            }
            Button save=new Button(this);save.setText("Save widget");panel.addView(save);
            save.setOnClickListener(v->{
                var e=prefs(this).edit();
                for(int i=0;i<3;i++)e.putInt(id+":"+i,options[i].getSelectedItemPosition());
                e.apply();refreshAll(this);
                setResult(RESULT_OK,new Intent().putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID,id));finish();
            });
            ScrollView sc=new ScrollView(this);sc.addView(panel);setContentView(sc);
        }
    }
    public static final class Stop extends Activity {
        protected void onCreate(Bundle state){
            super.onCreate(state);
            new AlertDialog.Builder(this).setTitle("Finish recording?").setMessage("Save the current session on this device.")
                .setPositiveButton("Save & finish",(d,i)->{startService(new Intent(this,TrackingService.class).setAction("save"));finish();})
                .setNegativeButton("Keep recording",(d,i)->finish()).setOnCancelListener(d->finish()).show();
        }
    }
    public void onDeleted(Context c,int[] ids){
        var e=prefs(c).edit();for(int id:ids)for(int i=0;i<3;i++)e.remove(id+":"+i);e.apply();
    }
    static void refreshAll(Context c){
        var m=AppWidgetManager.getInstance(c);
        new QuickWidget().onUpdate(c,m,m.getAppWidgetIds(new ComponentName(c,QuickWidget.class)));
    }
    public void onUpdate(Context c,AppWidgetManager m,int[] ids){
        for(int id:ids)try{
            JSONObject live=new JSONObject(TrackingService.frame);
            boolean imperial=SkiBackup.settings(c).optBoolean("imperial");
            RemoteViews view=new RemoteViews(c.getPackageName(),R.layout.quick_widget);
            for(int row=0;row<2;row++){
                int k=prefs(c).getInt(id+":"+row,row==0?0:17),field=row==0?R.id.quick_first:R.id.quick_second;
                if(k==17)continue;
                boolean running=live.has("id"),paused="paused".equals(live.optString("status"));
                if(k==0)k=!running?1:paused?3:2;
                boolean valid=switch(k){case 1->!running;case 2->running&&!paused;case 3->paused;case 4->running;default->true;};
                String text=k==5?live.optString("status","Ready"):choices[k];
                if(k>5)text=metric(c,k,prefs(c).getInt(id+":2",0),live,imperial);
                PendingIntent tap=PendingIntent.getActivity(c,45,new Intent(c,MainActivity.class),FLAGS);
                if(!valid)text+=" —";
                else if(k==1||k==4)tap=PendingIntent.getActivity(c,60+k,new Intent(c,k==1?SkiWidgets.StartActivity.class:Stop.class),FLAGS);
                else if(k==2||k==3)tap=PendingIntent.getService(c,60+k,new Intent(c,TrackingService.class).setAction(k==2?"pause":"resume"),FLAGS);
                view.setViewVisibility(field,View.VISIBLE);
                view.setTextViewText(field,text);view.setOnClickPendingIntent(field,tap);
            }
            m.updateAppWidget(id,view);
        }catch(JSONException ignored){}
    }
    static String metric(Context c,int k,int period,JSONObject live,boolean us){
        if(k==6||k==12)period=0;
        if(period>0&&saved==null)saved=new Sessions(c).history();
        double result=0,time=0;boolean any=false;
        LocalDate today=LocalDate.now(),season=LocalDate.of(today.getYear()-(today.getMonthValue()<7?1:0),7,1);
        for(int i=0;i<(period==0?1:saved.length());i++){
            JSONObject o=period==0?live:saved.optJSONObject(i);
            if(o==null||!o.has("start"))continue;
            LocalDate day=Instant.ofEpochMilli(o.optLong("start")).atZone(ZoneId.systemDefault()).toLocalDate();
            if(period==1&&!today.equals(day)||period==3&&day.isBefore(season))continue;
            JSONArray path=o.optJSONArray("path");
            double n=k==6?(path==null||path.length()==0?Double.NaN:path.optJSONObject(path.length()-1).optDouble("speed")):
                o.optDouble(new String[]{"","maxSpeed","ski","ski","descent","climb","altitude","maxAlt","runs","elapsed","movingSkiTime"}[k-6],k==16?o.optDouble("skiTime"):Double.NaN);
            if(Double.isFinite(n)){
                result=(k==7||k==13)&&any?Math.max(result,n):result+n;
                time+=o.optDouble("skiTime",0);any=true;
            }
            if(period==2)break;
        }
        if(k==8)result/=time;
        String unit="";
        if(k<=8){result*=us?2.23694:3.6;unit=us?" mph":" km/h";}
        if(k==9){result/=us?1609.344:1000;unit=us?" mi":" km";}
        if(k>=10&&k<=13){result*=us?3.28084:1;unit=us?" ft":" m";}
        return choices[k]+"\n"+(!any||!Double.isFinite(result)?"—":k>=15?String.format(Locale.ROOT,"%d:%02d",(long)result/3600,(long)result/60%60):String.format(Locale.getDefault(),k<=9?"%.1f":"%.0f",result)+unit);
    }
}
