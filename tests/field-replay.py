"""Run from the repository root with a local directory containing the four original exports."""
import hashlib
from pathlib import Path
import subprocess
import sys

# No GPX files, coordinates or timestamps are stored here.
expected = {
    "6eb47b7f34ef95c4d660bf9b49d2a64e44b20a6fd24e54d69364f05a95125411": "runs=7 ski=12132 up=5738 total=18306 descent=2250 climb=1919 maxSpeed=15 skiTime=2594",
    "72f433becaee58f2be5157426577eb55db316036ded52c25b139910c7f07391d": "runs=7 ski=7909 up=2961 total=11163 descent=1926 climb=1809 maxSpeed=15 skiTime=1410",
    "b72f091057e9989586211db58d7583c7b40beeee0e6b05d35bb7784d856105cc": "runs=10 ski=10324 up=2727 total=13669 descent=1570 climb=1113 maxSpeed=11 skiTime=2218",
    "c35d9230e3b265fc1b4d9e16405c7c51606df3397b3089c21001a1815d9dce57": "runs=10 ski=6569 up=1254 total=8034 descent=1405 climb=1109 maxSpeed=12 skiTime=1210",
}
classes = Path("build/field")
classes.mkdir(exist_ok=True,parents=True)
java = Path("app/src/main/java/app/ridgeline/ski")
jar = sys.argv[2] if len(sys.argv)>2 else ".toolchain/json.jar"
subprocess.run(["javac","-cp",jar,"-d",classes,java/"Tracker.java",java/"DownhillGrade.java","tests/FieldReplay.java"],check=True)
seen = set()
for file in Path(sys.argv[1]).rglob("*"):
    if not file.is_file() or ".gpx" not in file.name.lower():
        continue
    data = file.read_bytes()
    key = hashlib.sha256(data).hexdigest()
    if key not in expected or key in seen:
        continue
    actual = subprocess.check_output(["java","-cp",f"{classes}:{jar}","app.ridgeline.ski.FieldReplay"],input=data).decode().strip()
    if actual != expected[key]:
        raise SystemExit(f"Review changed results for {file.name}: {expected[key]} -> {actual}")
    seen.add(key)
    print(file.name,actual)
if len(seen)!=len(expected):
    raise SystemExit(f"Missing {len(expected)-len(seen)} original exports")
