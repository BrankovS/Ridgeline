# Ridgeline

A ski tracker for Android 8 and up. I made it to record my ski days and see which runs and lifts I took.

Sessions stay on your phone. You can replay a route, check speed and elevation, or export a GPX file. Download the area map before heading out if you want to use it offline. Piste names and lift waits are estimates.

## Install

Download the APK from [Releases](https://github.com/BrankovS/Ridgeline/releases/latest) and open it on your phone. Allow precise location when you start recording.

Session tools include repeat-run comparisons and reversible route corrections. Optional weather history sends one rounded coordinate and date per recording to [Open-Meteo](https://open-meteo.com/) (CC BY 4.0). Values are hourly estimates.

## Build

With JDK 17, Android SDK 35 and Gradle 8.9 installed, run `gradle :app:assembleDebug`.

Map data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright) (ODbL). Elevation from [Mapzen Terrain Tiles](https://registry.opendata.aws/terrain-tiles/). [GeoNames credits](app/src/main/assets/names/NOTICE.txt) · [Lucide licence](app/src/main/assets/lucide-license.txt)

## 1.40 test build

- On Track, choose **Edit dashboard**. Minimal keeps the original cards. Advanced shows secondary readings. Classic adds an analogue speedometer. Name a layout to save your own version. Detailed stats stays available even on an empty layout.
- Use **Sessions → Import GPX** for personal recordings. Choose one or more files, review each track, name the session and optionally select an existing holiday. Each track needs timestamps with a time zone. Clock readings are in the phone's current time zone. Compare routes remains separate.
- To extend a session use **Add GPX data**. Review the destination, then confirm. Original intervals take priority. Undo merge restores the previous version, discarding subsequent edits. Back up before editing. Edited or trimmed destinations may require restoring first.
- **Check lifts** in session details suggests sustained climbs aligned with downloaded lift lines. Review before changing a section. Use Session editor to undo.
- Open **Session tools & sharing → Personal bests → Ghost racing** for matched runs. The split compares equal fractions of distance. Under Stats choose **Season map** to play a season in order.
- Use the replay step buttons for seconds and the trim controls for individual fixes. The route preview highlights the retained section.
- Add **Ridgeline Quick** from the Android launcher. Pick one or two controls or readings and a period. Resize for longer labels. Launcher support varies. Starting uses the activity for permission checks. Stop asks before saving.

For local tests, serve app/src/main/assets on localhost port 3132 and run node tests/ui40.js and node tests/personal-ui.js with Playwright and Chromium installed. Set CHROMIUM for another binary. Run bash tests/personal-storage.sh with the path to an org.json JVM jar. See [testing notes](TESTING.md).
