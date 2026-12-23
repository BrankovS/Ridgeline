#!/bin/bash
# Real Sessions and Tracker with a disposable JVM file adapter.
set -eu
tmp=$(mktemp -d)
cat > "$tmp/Context.java" <<'JAVA'
package android.content;
public class Context {
 public java.io.File getFilesDir(){return new java.io.File(System.getProperty("testroot"));}
}
JAVA
cat > "$tmp/AtomicFile.java" <<'JAVA'
package android.util;
import java.io.*;
public class AtomicFile {
 private File f;
 public AtomicFile(File file){f=file;}
 public File getBaseFile(){return f;}
 public byte[] readFully() throws IOException{try(var input=new FileInputStream(f)){return input.readAllBytes();}}
 public FileOutputStream startWrite() throws IOException{return new FileOutputStream(f);}
 public void finishWrite(FileOutputStream s)throws IOException{s.close();}
 public void failWrite(FileOutputStream s)throws IOException{s.close();}
 public void delete(){f.delete();}
}
JAVA
cat > "$tmp/Log.java" <<'JAVA'
package android.util;
public class Log{public static void w(String tag,String s,Throwable e){throw new AssertionError(e);}}
JAVA
echo "package app.ridgeline.ski;class TrackingService { static String activeId; }" > "$tmp/TrackingService.java"
src=app/src/main/java/app/ridgeline/ski
javac -cp "$1" -d "$tmp" "$tmp"/*.java "$src"/{Tracker,Personal,SkiTime,DownhillGrade,Corrections,Sessions}.java tests/PersonalCheck.java
java -Dtestroot="$tmp" -ea -cp "$tmp:$1" app.ridgeline.ski.PersonalCheck
