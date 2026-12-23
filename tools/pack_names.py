"""Pack GeoNames country dumps into degree tiles for offline Alpine label repair.
Run from the project root after downloading the country ZIPs to build/ from
https://download.geonames.org/export/dump/ (GeoNames CC BY 4.0).
"""
from collections import defaultdict
from pathlib import Path
import json
import re
from zipfile import ZipFile

tiles = defaultdict(list)
for country in "AT CH DE FR IT LI SI".split():
    with ZipFile(f"build/{country}.zip") as data, data.open(country+".txt") as rows:
        for raw in rows:
            row = raw.decode("utf8").split("\t")
            lat, lon = map(float, row[4:6])
            if not (43.5 <= lat < 49 and 5 <= lon < 17.5):
                continue
            name, code = row[1], row[7]
            if not name or "duplicate of" in name:
                continue
            if code in ("PPL", "PPLL", "PPLX", "PPLC", "PPLA", "PPLA2", "PPLA3", "PPLA4"):
                kind = "town" if code.startswith("PPLA") or code=="PPLC" or int(row[14] or 0)>1000 else "place"
            elif code in ("PK", "MT"):
                kind = "peak"
            elif code in ("HUT", "HUTS") or re.search(r"(alp[e]?|alm|hütte|rifugio|refuge)\b",name,re.I):
                kind = "hut"
            else:
                continue
            tiles[int(lat),int(lon)].append([round(lat,5),round(lon,5),kind,name,row[15]])
root = Path("app/src/main/assets/names")
root.mkdir(exist_ok=True)
for (lat, lon), rows in tiles.items():
    (root/f"{lat}-{lon}.json").write_text(json.dumps(rows,ensure_ascii=False,separators=(",",":")),encoding="utf8")
print(len(tiles),sum(map(len,tiles.values())))
