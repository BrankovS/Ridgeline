# Ridgeline 1.40 verification

Synthetic data only. Browser tests use the bundled UI with a simulated Android bridge or preview mode. JVM tests use org.json and a disposable file adapter. They do not prove Android picker, lifecycle, signing or launcher behavior.

| Journey | Expected and observed | Evidence / status |
|---|---|---|
| Track → Edit dashboard → Classic | Dial persists across reload | ui40, passed |
| Custom layout | Variant, width, reset, down, remove, add, save and reopen named layout, delete | ui40, passed |
| Navigation | Five tabs, open and close available fold rows | ui40, passed |
| Settings | Change units, lift pause, weather, themes, scale, animations and reduced motion | Chromium settings sweep, passed |
| Viewports | Check content overflow and bottom nav on five tabs at 320, 360, 412, 820 CSS px | Chromium settings sweep, passed |
| Sessions → Holidays | Create, save, reopen, Wrapped and combined map | Chromium journey, passed |
| Holiday → Passport | Open seal then toggle controls across tabs | Chromium journey, passed |
| Sessions → Compare | Build group report with two companions | Chromium journey, passed |
| Map → Tracks | Browse and inspect profile and personal visits | Chromium journey, passed |
| Personal import from empty state | Preview, save, reject renamed duplicate, open | personal-ui, passed |
| Add GPX | Merge, undo, reload and verify point counts | personal-ui, passed |
| Session charts | Advance ten seconds and check elapsed text | personal-ui, passed |
| Session tools | Open timeline, personal bests and editor, dismiss each | personal-ui, passed for navigation only |
| Trim | Step one fix and inspect selected start, end and removed duration | personal-ui and visual check, passed |
| Stats → Season map | Play synthetic season and dismiss | personal-ui, passed |
| Ghost racing | Two synthetic runs, direct player invocation, play and close | personal-ui, passed for playback only |
| Track parsing | Multi-track, segments, midnight, missing time, unordered and duplicate points, invalid coordinates, malformed XML and spikes | gpx-cases, passed |
| Large GPX | 5,000 fixes including partial overlap check | gpx-cases, passed in 613 ms in one run |
| Session storage | Save, reopen, duplicate avoidance, merge, compare totals and undo to original JSON | personal-storage, passed |
| Distance | 198 legs across two disconnected segments expected 1.1 km | PersonalCheck, fixed zero distance, retest 1100.83 m |
| Offline lift check | Detect only a 30-second climb between descents sharing the same mapped line and confirm the correction request | check-lift, fixed and passed |
| Elevation and runs | Two short lifts, three runs and lift gaps | short-lift, passed |
| Corrections | Edits, trimming, undo and weather | session-tools, passed |
| Maps | Check 9,999 segments on native and comparison routes | map-lines, passed |
| Repeated runs | Reject divergent, reverse and interrupted traces | repeat-runs, passed |
| Journal and Passport | Turns, timeline, DNA, stamp matching and badge goals | journal and collection, passed |

## Pending device and manual coverage

These are not counted as passed. Each row represents a group of checks, not a single interaction.

- Install over a populated 1.39, cold launch, preserve preferences, records, holiday links and existing routes.
- Android file picker, real GPX variations, backup round trip, sharing, external video, photos, export and file-provider errors.
- Start, pause, lock, background, resume, GPS loss, permission denial, process death, low storage, finish and discard. Compare battery use on actual hardware.
- Launcher configuration, resizing, stale actions, multiple instances, screen rotation and interrupted recordings.
- Physical foldable and sunlight checks, system font scaling, cutouts, accessibility services and translations.
- Every map download, planner, flight, camera, media export, weather and online error path.
- Exhaustive layout permutations, all nested actions, edit conflicts, long-season stress and historical time-zone verification.
