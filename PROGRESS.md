# Ridgeline 1.40
Started at 2e64179 on main, clean. Resume here — implement personal imports and dashboard.
5 Lift confirmation using offline maps — cross-check recorded lifts.
11 Ghost racing — compare matching descents with time splits.
14 Animated season map — reveal routes and totals in date order.
Dashboard, GPX import and merge, trim and replay changes compiled in Java. Emulator boot and build interrupted by environment reset. Resume here — verify import, add 5/11/14 and widgets.

Integrated map-assisted lift review, ghost racing, season map, Quick widget and guarded stop. Offline release assembled. Fixed GPX distance loss detected by PersonalCheck. Browser personal flow and dashboard checks passed. Resume here — verify upgrade on software Android, refine import and navigation, publish verified APK.

## 1.40 candidate

All numbered features have entry points. Tests and device gaps are in TESTING.md. The sensor pipeline is unchanged for live recording. Offline lift review is opt-in. Time uses device zone with explicit abbreviation. Untimed GPX tracks need re-export. Existing edits must be restored before merging. Holiday and dashboard layouts remain on-device. Advanced is a reconstruction from the earlier dashboard, using the current visual system.

The first short-lift fixture exposed a continuous map match that included both downhill legs. Split candidates on downhill steps and retested the exact 30-second interval. Added replay steps, navigation back to holiday and handling for disconnected imported segments. The UI checks used synthetic data. Chrome is not a substitute for launcher tests.

Resume here — verify the Android 35 upgrade, real file selection, GPS and widget lifecycle on accelerated hardware. Software Android restarted its system process during startup. Finish remaining manual checks in TESTING.md before promoting the prerelease.
