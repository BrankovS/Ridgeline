#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
json=${1:?Pass org.json jar}
src=app/src/main/java/app/ridgeline/ski
mkdir -p build/tools-test
javac -cp "$json" -d build/tools-test "$src"/{Tracker,DownhillGrade,MountainWeather,Corrections}.java tests/SessionToolsCheck.java
java -ea -cp "build/tools-test:$json" app.ridgeline.ski.SessionToolsCheck
