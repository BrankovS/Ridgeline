#!/usr/bin/env python3
"""Build a Ridgeline offline map from Mapzen Terrain Tiles and OpenStreetMap."""
import argparse
import base64
import io
import json
import math
from pathlib import Path
import urllib.parse
import urllib.request

import contourpy
import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter

TERRAIN = "https://s3.amazonaws.com/elevation-tiles-prod/terrarium"
OVERPASS = "https://overpass.openstreetmap.fr/api/interpreter"
ZOOM = 13
TILE = 256
PIXELS = TILE * 2 ** ZOOM


def mercator(lon, lat):
    return ((lon + 180) / 360, (1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2)


def request(url):
    headers = {"User-Agent": "Ridgeline terrain pack generator/1.0"}
    with urllib.request.urlopen(urllib.request.Request(url, headers=headers), timeout=45) as response:
        return response.read()


def elevation(world, cache):
    left, top, right, bottom = (position * PIXELS for position in world)
    first_x, first_y = math.floor(left / TILE), math.floor(top / TILE)
    last_x, last_y = math.floor(right / TILE), math.floor(bottom / TILE)
    grid = np.zeros(((last_y - first_y + 1) * TILE, (last_x - first_x + 1) * TILE))
    for x in range(first_x, last_x + 1):
        for y in range(first_y, last_y + 1):
            tile_file = cache / f"{ZOOM}-{x}-{y}.png"
            if not tile_file.exists():
                tile_file.write_bytes(request(f"{TERRAIN}/{ZOOM}/{x}/{y}.png"))
            tile = np.asarray(Image.open(tile_file).convert("RGB"), dtype=float)
            col, row = (x - first_x) * TILE, (y - first_y) * TILE
            grid[row:row + TILE, col:col + TILE] = tile[:, :, 0] * 256 + tile[:, :, 1] + tile[:, :, 2] / 256 - 32768
    extent = (left - first_x * TILE, top - first_y * TILE, right - first_x * TILE, bottom - first_y * TILE)
    return gaussian_filter(grid, .7), extent


def simplify(points, tolerance):
    points = np.asarray(points, dtype=float)
    if len(points) < 3:
        return points
    axis = points[-1] - points[0]
    deltas = points[1:-1] - points[0]
    length = float(axis @ axis)
    if length:
        deltas = deltas - np.outer(np.clip(deltas @ axis / length, 0, 1), axis)
    errors = np.einsum("ij,ij->i", deltas, deltas)
    split = int(errors.argmax()) + 1
    if errors[split - 1] <= tolerance ** 2:
        return points[[0, -1]]
    left = simplify(points[:split + 1], tolerance)
    right = simplify(points[split:], tolerance)
    return np.concatenate((left[:-1], right))


def path(points, closed=False, tolerance=.8):
    points = simplify(points, tolerance)
    coords = [(round(x), round(y)) for x, y in points]
    coords = [point for index, point in enumerate(coords) if not index or point != coords[index - 1]]
    if len(coords) < (3 if closed else 2):
        return ""
    return "M" + " ".join(f"{x},{y}" for x, y in coords) + ("Z" if closed else "")


def relief(grid, extent, width, height, latitude):
    dx_m = 40075016.686 * math.cos(math.radians(latitude)) / PIXELS
    dy, dx = np.gradient(grid, dx_m)
    normal = np.sqrt(1 + dx ** 2 + dy ** 2)
    light = (.8 + .424 * dx + .424 * dy) / normal
    h = np.clip((grid - 1150) / 900, 0, 1)
    low = np.array([215, 229, 200])
    high = np.array([248, 242, 224])
    color = low + (high - low) * h[:, :, None]
    shading = np.clip((light - .65) * 55, -34, 22)
    image = Image.fromarray(np.uint8(np.clip(color + shading[:, :, None], 0, 255)))
    image = image.transform((width, height), Image.Transform.EXTENT, extent, resample=Image.Resampling.BICUBIC)
    buffer = io.BytesIO()
    image.save(buffer, "WEBP", quality=86, method=6)
    return base64.b64encode(buffer.getvalue()).decode("ascii")


def contours(grid, extent, width, height):
    left, top, right, bottom = extent
    x = (np.arange(grid.shape[1]) + .5 - left) * width / (right - left)
    y = (np.arange(grid.shape[0]) + .5 - top) * height / (bottom - top)
    generator = contourpy.contour_generator(x=x, y=y, z=gaussian_filter(grid, 1.65))
    kinds = {"contour": [], "indexContour": []}
    for level in range(math.floor(grid.min() / 20) * 20 + 20, math.ceil(grid.max() / 20) * 20, 20):
        kind = "indexContour" if level % 100 == 0 else "contour"
        for line in generator.lines(level):
            inside = ((line[:, 0] >= -5) & (line[:, 0] <= width + 5)
                      & (line[:, 1] >= -5) & (line[:, 1] <= height + 5))
            edges = np.flatnonzero(np.diff(np.r_[False, inside, False]))
            for start, end in zip(edges[::2], edges[1::2]):
                section = line[max(0, start - 1):end + 1]
                if len(section) > 7 and max(np.ptp(section, axis=0)) > 12:
                    kinds[kind].append(path(section, tolerance=1.2))
    return kinds


def osm_data(bounds, cache, source):
    if source:
        return json.loads(source.read_text())["elements"]
    west, south, east, north = bounds
    query = f"""[out:json][timeout:25][bbox:{south},{west},{north},{east}];
    (way["aerialway"~"chair_lift|drag_lift|t-bar|platter|gondola|cable_car|magic_carpet|mixed_lift|rope_tow"];
     way["piste:type"~"(^|;)(downhill|nordic|connection)(;|$)"];
     relation["piste:type"="downhill"];relation["route"="piste"]["piste:type"!~"nordic|skitour|sled|hike"];
     way["highway"~"primary|secondary|tertiary|residential|unclassified|living_street"];
     way["natural"~"water|wood"];way["landuse"="forest"];way["waterway"~"stream|river"];
     node["natural"="peak"];node["place"~"village|hamlet|locality"];node["tourism"~"alpine_hut|hotel"];);
    out geom;"""
    key = "_".join(str(bound) for bound in bounds)
    file = cache / f"osm-{key}.json"
    if not file.exists():
        response = request(OVERPASS + "?" + urllib.parse.urlencode({"data": query}))
        json.loads(response)["elements"]
        file.write_bytes(response)
    return json.loads(file.read_text())["elements"]


def ski_features(elements, locate, width, height):
    kinds = {key: [] for key in ["forest", "water", "stream", "road", "piste", "pisteEasy", "pisteHard", "pisteExpert", "lift"]}
    labels = []
    for element in elements:
        tags = element.get("tags", {})
        name = tags.get("name")
        if element["type"] == "node" and name:
            x, y = locate(element["lon"], element["lat"])
            if not (20 < x < width - 20 and 20 < y < height - 20):
                continue
            if tags.get("natural") == "peak":
                kind = "peak"
            elif tags.get("place") in ("village", "hamlet"):
                kind = "place"
            elif tags.get("tourism") == "alpine_hut":
                kind = "hut"
            else:
                continue
            label = {"kind": kind, "x": round(x), "y": round(y), "name": name[:90]}
            if kind == "peak" and tags.get("ele"):
                label["height"] = tags["ele"][:12]
            labels.append(label)
        geometry = element.get("geometry")
        if not geometry:
            continue
        coords = [locate(point["lon"], point["lat"]) for point in geometry]
        closed = coords[0] == coords[-1]
        if tags.get("aerialway"):
            kind = "lift"
        elif tags.get("piste:type"):
            kind = {"novice": "pisteEasy", "easy": "pisteEasy", "intermediate": "pisteHard",
                    "advanced": "pisteExpert", "expert": "pisteExpert"}.get(tags.get("piste:difficulty"), "piste")
        elif closed and (tags.get("natural") == "wood" or tags.get("landuse") == "forest"):
            kind = "forest"
        elif closed and tags.get("natural") == "water":
            kind = "water"
        elif "waterway" in tags:
            kind = "stream"
        elif "highway" in tags:
            kind = "road"
        else:
            continue
        kinds[kind].append(path(coords, kind in ("forest", "water")))
    return kinds, labels


def ski_network(elements, locate):
    """Preserve mapped routes, including references recorded on OSM route relations."""
    ways = {item["id"]: item for item in elements if item["type"] == "way"}
    parents = {}
    for relation in elements:
        if relation["type"] != "relation":
            continue
        for member in relation.get("members", []):
            if (member["type"] != "way" or not member.get("geometry")
                    or member.get("role") in ("inner", "outer", "platform", "stop")):
                continue
            key = member["ref"]
            parents.setdefault(key, []).append(relation["tags"])
            ways.setdefault(key, {"geometry": member["geometry"], "tags": {"piste:type": "downhill"}})
    tracks = []
    for key, way in ways.items():
        tags = way.get("tags", {})
        types = tags.get("piste:type", "").split(";")
        relations = parents.get(key, [])
        if tags.get("area") == "yes":
            continue
        if "aerialway" in tags:
            kind = "lift"
            refs = [tags.get("aerialway:ref") or tags.get("ref", "")]
            name = tags.get("name", "")
        elif "connection" in types or "downhill" in types or (types == [""] and relations):
            kind = "connection" if "connection" in types else "piste"
            refs = [tags.get("piste:ref", "")]
            refs += [relation.get("piste:ref") or relation.get("ref", "") for relation in relations]
            if not any(refs) and "highway" not in tags:
                refs.append(tags.get("ref", ""))
            name = tags.get("piste:name", "")
            if not name and len(relations) == 1:
                name = relations[0].get("piste:name") or relations[0].get("name", "")
            if not name and "highway" not in tags:
                name = tags.get("name", "")
        else:
            continue
        geometry = way.get("geometry", [])
        if len(geometry) < 2 or not all(geometry):
            continue
        coords = [locate(point["lon"], point["lat"]) for point in geometry]
        line = "M" + " ".join(f"{x:.2f},{y:.2f}" for x, y in coords)
        if len(line) > 40000:
            continue
        difficulty = tags.get("piste:difficulty", "")
        if not difficulty and len(relations) == 1:
            difficulty = relations[0].get("piste:difficulty", "")
        tracks.append({"kind": kind, "path": line, "ref": " / ".join(dict.fromkeys(filter(None, refs)))[:60],
                       "name": name[:100], "difficulty": difficulty[:24]})
    return tracks[:2200]


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--name", required=True)
    parser.add_argument("--bounds", required=True, nargs=4, type=float, metavar=("WEST", "SOUTH", "EAST", "NORTH"))
    parser.add_argument("--cache", type=Path, default=Path("build/terrain-source"))
    parser.add_argument("--osm", type=Path, help="Reuse a matching Overpass JSON response")
    parser.add_argument("--out", type=Path, required=True)
    args = parser.parse_args()
    west, south, east, north = args.bounds
    if not (-180 <= west < east <= 180 and -80 <= south < north <= 80 and east - west <= .3 and north - south <= .2):
        parser.error("Use a local resort-sized box in longitude/latitude order.")
    args.cache.mkdir(parents=True, exist_ok=True)
    left, top = mercator(west, north)
    right, bottom = mercator(east, south)
    world = (left, top, right, bottom)
    scale = 1160 / max(right - left, bottom - top)
    width, height = round((right - left) * scale), round((bottom - top) * scale)

    def locate(lon, lat):
        px, py = mercator(lon, lat)
        return (px - left) / (right - left) * width, (py - top) / (bottom - top) * height

    grid, extent = elevation(world, args.cache)
    elements = osm_data(args.bounds, args.cache, args.osm)
    features, labels = ski_features(elements, locate, width, height)
    levels = contours(grid, extent, width, height)
    all_paths = {**features, **levels}
    pack = {
        "format": "ridgeline-terrain-1",
        "name": args.name,
        "bounds": args.bounds,
        "attribution": {
            "map": "© OpenStreetMap contributors (ODbL)",
            "mapSource": "https://www.openstreetmap.org/copyright",
            "elevation": "Mapzen Terrain Tiles",
            "elevationSource": "https://registry.opendata.aws/terrain-tiles/",
        },
        "width": width,
        "height": height,
        "relief": relief(grid, extent, width, height, (south + north) / 2),
        "paths": {kind: "".join(values) for kind, values in all_paths.items()},
        "labels": labels,
        "skiTracks": ski_network(elements, locate),
    }
    args.out.parent.mkdir(parents=True, exist_ok=True)
    args.out.write_text(json.dumps(pack, ensure_ascii=False, separators=(",", ":")) + "\n")
    print(f"{args.out}: {len(elements)} OSM elements, {len(labels)} labels, {args.out.stat().st_size:,} bytes")


if __name__ == "__main__":
    main()
