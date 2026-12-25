package app.ridgeline.ski;

import java.time.Instant;
import javax.xml.parsers.DocumentBuilderFactory;
import org.w3c.dom.Element;

// stdin is a local GPX export. Only aggregate values leave this process.
public final class FieldReplay {
    public static void main(String[] args) throws Exception {
        var parser = DocumentBuilderFactory.newInstance();
        parser.setFeature("http://apache.org/xml/features/disallow-doctype-decl", true);
        var points = parser.newDocumentBuilder().parse(System.in).getElementsByTagName("trkpt");
        Tracker tracker = null;
        long stamp = 0;
        for (int i=0; i<points.getLength(); i++) {
            Element p = (Element)points.item(i);
            stamp = Instant.parse(p.getElementsByTagName("time").item(0).getTextContent()).toEpochMilli();
            if (tracker == null) tracker = new Tracker(stamp,stamp,true);
            tracker.accept(new Tracker.Fix(Double.parseDouble(p.getAttribute("lat")),
                Double.parseDouble(p.getAttribute("lon")),
                Double.parseDouble(p.getElementsByTagName("ele").item(0).getTextContent()),
                3,Double.NaN,stamp,stamp));
        }
        tracker.flush();
        var result = tracker.snapshot(stamp,false);
        for (String key : new String[]{"runs","ski","up","total","descent","climb","maxSpeed","skiTime"})
            System.out.print(key+"="+Math.round(result.getDouble(key))+" ");
        System.out.println();
    }
}
