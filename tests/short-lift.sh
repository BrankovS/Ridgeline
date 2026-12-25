#!/usr/bin/env bash
# Requires JDK 17+, Node.js and a JVM implementation of org.json.
set -euo pipefail
cd "$(dirname "$0")/.."
json=${1:?Pass the path to the org.json jar}
src=app/src/main/java/app/ridgeline/ski
classes=build/short-lift
mkdir -p "$classes"
javac -cp "$json" -d "$classes" "$src"/{Tracker,DownhillGrade,LiftLines}.java tests/ShortLiftCheck.java
java -cp "$classes:$json" app.ridgeline.ski.ShortLiftCheck | node tests/replay-short-lift.cjs
node tests/lift-gaps.cjs
