# Field replay

Run from the repository root with JDK 17+, Python 3 and an org.json jar.

    python3 tests/field-replay.py /path/to/private/exports /path/to/json.jar
    bash tests/short-lift.sh /path/to/json.jar

The first command requires the four original private exports from Days 2 and 3. It identifies them by file hash and feeds position, elevation and time to Tracker. It assumes 3 m horizontal accuracy, derives speed from positions and runs without an offline lift layer. The checked values are rounded metres, metres per second, seconds and run counts. A changed value calls for review before accepting a new baseline. Exports can be filtered or sampled differently, even for the same trip. Their results cannot reproduce all live sensor inputs or establish true lift counts.

The second command uses synthetic routes including a gentle tow aligned with an offline lift, a crossing and variable-speed movement. It runs without private files.
