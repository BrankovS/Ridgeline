# Ridgeline

A ski tracker for Android 8 and up. I made it to record my ski days and see which runs and lifts I took.

Sessions stay on your phone. You can replay a route, check speed and elevation, or export a GPX file. Download the area map before heading out if you want to use it offline. Piste names and lift waits are estimates.

## Install

Download the APK from [Releases](https://github.com/BrankovS/Ridgeline/releases/latest) and open it on your phone. Allow precise location when you start recording.

Session tools include repeat-run comparisons and reversible route corrections. Optional weather history sends one rounded coordinate and date per recording to [Open-Meteo](https://open-meteo.com/) (CC BY 4.0). Values are hourly estimates.

## Build

With JDK 17, Android SDK 35 and Gradle 8.9 installed, run `gradle :app:assembleDebug`.

Map data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright) (ODbL). Elevation from [Mapzen Terrain Tiles](https://registry.opendata.aws/terrain-tiles/). [GeoNames credits](app/src/main/assets/names/NOTICE.txt) · [Lucide licence](app/src/main/assets/lucide-license.txt)
