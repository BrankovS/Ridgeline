# Ridgeline Ski Tracker

Ridgeline is a free Android ski tracker for Android 8.0 and newer. It records on-device GPS routes, uses a barometer when available, and saves sessions and lifetime statistics locally.

## Use the app

Start a session in Ridgeline and grant **Precise location → While using the app** when Android asks. The recording continues as a location foreground service when you lock the screen or switch apps. Allow notifications to see recording status and pause or resume from the notification. If your phone interrupts background recording, open **Settings → Battery settings** in Ridgeline to review Android’s battery restrictions. A full shutdown or force stop interrupts tracking. Reopening Ridgeline after an interruption can recover the last saved checkpoint.

Automatic lift pause uses sustained elevation gain and movement to exclude uphill travel from downhill totals while keeping the route and ascent visible. A new run requires a meaningful descent after the first run or a sustained ascent. Short rollers, stops, and GPS gaps can occur within the same run. Manual pause stops logging until resumed.

Finish and save to add the ski day to Sessions and Lifetime stats. Slope is the downhill angle in degrees over roughly 50 m of horizontal travel. Saved sessions show the steepest supported stretch. The app skips gaps and short segments when estimating slope, and recalculates it for older sessions with usable route data. Trip average includes the time spent on lifts and at stops while recording. Older sessions with usable recorded elevations are recalculated from their stored route. Their measured peak speed is preserved. To correct a known count, open the session and choose **Edit run count**. This updates Lifetime stats and can be reverted to the detected count.

The Map tab includes the Fontanella–Faschina offline terrain map with relief shading, contour lines, mapped pistes and lifts, and the recorded GPS route. Choose **Download map**, search for any resort or enter latitude and longitude, select the coverage, then tap **Download area**. Use **Offline area** to switch between downloaded areas, **Tracks** to browse the offline piste and lift network, **GPS route** to view the recorded route alone, or **Import map** to install a Ridgeline terrain JSON file.

In **Tracks**, select a mapped line or use **Browse** to find a piste or lift by number or name. Piste references come from OpenStreetMap ways and route relations. Older packs can show their original lines and can be downloaded again to add available piste details.

Search and download require internet access. Ridgeline sends the place query to OpenStreetMap's Nominatim service, with Photon as a fallback, and requests public elevation tiles and OpenStreetMap data for the selected area. It keeps your recorded routes on the phone. If piste data is temporarily unavailable, Ridgeline saves the terrain and marks the map accordingly. Saved maps open offline. Export GPX saves the full recorded route through Android’s file picker.

## Review and replay

Open a saved session or your current route and choose **Runs & lifts** to see a timeline of confirmed downhill runs and ascents. Open a trip to see its start and end times, duration, distance, vertical change, and speed. **Replay on map** focuses the map on that trip. **Full route** returns to the entire session.

The blue marker follows recorded positions during replay at 30×, 60×, 120×, or 300×. Use the slider to jump to a time. The map shows elevation, speed, distance, and duration at that point. On routes with a linked camera clip, tapping the route still starts the video when GPS replay is paused. Use the slider to seek the GPS replay.

**Altitude & speed** shows time-based charts. Tap either chart to inspect both readings at the same timestamp. The dashboard profile plots altitude against distance and skips stationary samples and recording gaps. Older sessions without recorded per-fix speed estimate it from their stored distance and time.

Use **Labels** on the map to switch between distance, local clock time, elapsed time, and altitude. Elapsed labels refer to the open route or trip and include stops. Labels never interpolate across recording gaps. Tap a numbered run or lift badge to open its details. Recorded lifts use a dashed purple line and downhill speed ranges run from green to red, with red starting at 40 km/h. Uncheck **Speed colors** for one color across all downhill segments. Routes, labels, and playback work on Terrain, Pistes, and the Track grid offline.

Use the expand icon above the zoom buttons for a fullscreen map. Replay, labels, and map layers stay available. Tap the icon again or press Back on Android to return to the session map with the same view. Pinch or use + and − to zoom in or out. At maximum zoom the map spans about 12 m horizontally. **Fit map** brings the full route or terrain area back into view.

## Ski recaps

Open **Stats → Season Recap** to see a swipeable overview of your season, including ski days, runs, downhill distance, vertical, speed, and your longest ski day. Choose a season when recordings from several seasons are available. **Ski Day Recap** appears after saving and in saved sessions. It combines the recordings that started on the same local calendar day. **Share recap** opens the Android share sheet with the summary as text.

## Compare routes

Open **Sessions → Compare routes** or choose **Compare with GPX** from a saved session. Use **Import GPX** to choose a file and give the route a name. Imported routes stay on the device and are available to rename or remove. Choose your own saved session or an imported route as the first route, then select an imported route as the second. Play both together, scrub, and compare speed, elevation, distance, and separation on one map.

**From each start** uses the first recorded point of each route as zero. **Same clock time** is available for overlapping recordings and uses their shared time window. Distance differences compare how far each recording has traveled from its own start. Speeds for imported tracks are estimated from timed GPS points. GPX segment breaks and gaps that are long relative to the sampling interval are excluded from interpolation and imported distance. Imports require timed points and support files up to 6 MB.

## Camera footage

Open a saved session, choose **Video’s → Video koppelen**, and select a video using Android’s file picker. You can link multiple clips. Set the time of each clip’s first frame in seconds from the start of the session, or choose **Kies startpunt op kaart** and tap the recorded route. Use a negative offset when the camera started before the session.

On the session map, tap the route to open a matching clip at that moment. When clips overlap, the most recently linked matching clip plays. GPS gaps are left out of playback interpolation. The original video needs to remain accessible at the linked location.

Choose **Bekijk clip met HUD** to check synchronization in the player. Use **HUD aan/uit** to compare the preview with the original video. The player and export share the same HUD, including a transparent route mini-map and the compact speed panel at 75% opacity.

Choose **Exporteer met HUD** to process a new video on the phone, then **Bewaar MP4** to save it. The HUD uses the route’s GPS samples to estimate speed and draw a moving marker on a route mini-map. The speed readout is blank outside usable GPS data. The export uses H.264 video and AAC audio when the source has audio. Playback and export support depend on the Android device’s codecs.

## Build another offline map

The generator takes a resort-sized bounding box in west, south, east, north order. It uses Python with NumPy, SciPy, Pillow, and contourpy. The app imports the resulting JSON file. The downloads are needed when you build the pack. Viewing it in Ridgeline works offline.

```sh
python3 tools/make_terrain_pack.py --name "Fontanella–Faschina" \
  --bounds 9.811 47.23 9.949 47.307 --out Fontanella-Faschina.json
```

Piste, lift, and place data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), available under the ODbL. Elevation is from [Mapzen Terrain Tiles](https://registry.opendata.aws/terrain-tiles/). Map geometry and piste coverage reflect these data sources.

## Build from source

Open this directory in Android Studio with JDK 17 or newer and Android SDK 35. Use **Build → Build APK(s)**, or run `gradle :app:assembleDebug` with Gradle 8.9. The debug APK appears in `app/build/outputs/apk/debug/`.

The same bundled dashboard can be viewed in a browser by serving `app/src/main/assets` over HTTP. The browser uses sample data. Real recording and the system file picker are available in the Android app.
