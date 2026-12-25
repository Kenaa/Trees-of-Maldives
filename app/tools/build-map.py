#!/usr/bin/env python3
"""Cut the offline street map of Malé City out of Overture Maps.

Writes the files in app/public/map/. Run it by hand when the map needs
refreshing; nothing runs it automatically.

    pip install pyarrow shapely
    python3 app/tools/build-map.py 2026-12-16.0

The data is OpenStreetMap, published by Overture under the ODbL, and has to be
credited wherever it is shown.
"""
import json
import os
import sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from urllib.parse import urlparse

import pyarrow.compute as pc
import pyarrow.dataset as ds
import pyarrow.fs as fs
from shapely import set_precision, wkb
from shapely.geometry import MultiPolygon, box, mapping
from shapely.ops import linemerge

RELEASE = sys.argv[1] if len(sys.argv) > 1 else "2026-12-16.0"
OUT = Path(__file__).resolve().parent.parent / "public" / "map"
# Malé, Villimalé, Hulhulé and Hulhumalé
AREA = (73.476, 4.160, 73.560, 4.248)
WINDOW = box(*AREA)
GRID = 0.000001  # about 11 cm


def connect():
    proxy = urlparse(os.environ.get("HTTPS_PROXY") or os.environ.get("https_proxy") or "")
    options = {}
    if proxy.hostname:
        options["proxy_options"] = {"scheme": proxy.scheme or "http", "host": proxy.hostname, "port": proxy.port}
        if proxy.username:
            options["proxy_options"].update(username=proxy.username, password=proxy.password)
    return fs.S3FileSystem(anonymous=True, region="us-west-2", **options)


def load(theme, kind):
    source = ds.dataset(f"overturemaps-us-west-2/release/{RELEASE}/theme={theme}/type={kind}/",
                        filesystem=connect(), format="parquet")
    x0, y0, x1, y1 = AREA
    near = ((pc.field("bbox", "xmin") < x1) & (pc.field("bbox", "xmax") > x0)
            & (pc.field("bbox", "ymin") < y1) & (pc.field("bbox", "ymax") > y0))
    columns = [c for c in ("id", "geometry", "subtype", "class", "names", "sources") if c in source.schema.names]
    rows = []
    for row in source.to_table(filter=near, columns=columns).to_pylist():
        shape = wkb.loads(row.pop("geometry"))
        names = row.pop("names", None) or {}
        common = names.get("common") or {}
        common = dict(common) if not isinstance(common, dict) else common
        row["name"] = names.get("primary")
        row["names"] = common
        rows.append((shape, row))
    return rows


def collection(items):
    features = []
    for shape, properties in items:
        shape = set_precision(shape, GRID, mode="pointwise")
        if shape.is_empty:
            continue
        geometry = json.loads(json.dumps(mapping(shape)), parse_float=lambda s: round(float(s), 6))
        features.append({"type": "Feature", "properties": properties, "geometry": geometry})
    return {"type": "FeatureCollection", "features": features}


def join(streets):
    """One line for each street instead of one for each block, so its name is written once and not at every corner."""
    dhivehi = {p["en"]: p["dv"] for _, p in streets if "en" in p and "dv" in p}
    groups = {}
    for shape, p in streets:
        if p.get("en") in dhivehi:
            p["dv"] = dhivehi[p["en"]]
        lines = [g for g in getattr(shape, "geoms", [shape]) if g.geom_type == "LineString"]
        groups.setdefault(json.dumps(p, ensure_ascii=False, sort_keys=True), []).extend(lines)
    joined = []
    for key, lines in groups.items():
        if lines:
            merged = linemerge(lines)
            joined += [(line, json.loads(key)) for line in getattr(merged, "geoms", [merged])]
    return joined


def write(name, data):
    path = OUT / name
    path.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(f"{name}: {len(data.get('features', data.get('trees', [])))} items, {path.stat().st_size // 1024} KB")


def thaana(text):
    return bool(text) and any("\u0780" <= c <= "\u07bf" for c in text)


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    wanted = {"building": "buildings", "segment": "transportation", "land": "base", "land_use": "base"}
    with ThreadPoolExecutor(4) as pool:
        got = dict(zip(wanted, pool.map(lambda k: load(wanted[k], k), wanted)))

    polygon = ("Polygon", "MultiPolygon")

    # One shape for the whole city: nothing on the map asks about a single
    # building, and it halves the file.
    buildings = [part for s, _ in got["building"] if s.geom_type in polygon
                 for part in getattr(s.simplify(0.000006), "geoms", [s.simplify(0.000006)])]
    write("buildings.json", collection([(MultiPolygon(buildings), {})]))

    islands = [(s.intersection(WINDOW), {}) for s, p in got["land"]
               if s.geom_type in polygon and p["class"] in ("island", "islet")]
    write("land.json", collection(islands))

    green = [(s.intersection(WINDOW), {"kind": "green"}) for s, p in got["land_use"]
             if s.geom_type in polygon and s.area < 0.0001
             and p["class"] in ("park", "garden", "grass", "cemetery", "pitch", "playground")]
    green += [(s, {"kind": "green"}) for s, p in got["land"]
              if s.geom_type in polygon and p["class"] in ("wood", "heath", "scrub", "forest", "grass")]
    write("green.json", collection(green))

    streets, seen = [], {}
    main_roads = {"primary", "secondary", "tertiary", "trunk", "motorway"}
    for s, p in got["segment"]:
        if p["subtype"] != "road" or not s.intersects(WINDOW):
            continue
        name, common = p["name"], p["names"]
        en = common.get("en") or (name if name and not thaana(name) else None)
        dv = common.get("dv") or (name if thaana(name) else None)
        if name:
            seen[name] = (en, dv)
        properties = {"w": 2 if p["class"] in main_roads else 1}
        if p["class"] in ("footway", "path", "steps", "pedestrian"):
            properties["w"] = 0
        if en:
            properties["en"] = en
        if dv:
            properties["dv"] = dv
        streets.append((s.intersection(WINDOW), properties))
    write("streets.json", collection(join(streets)))

    trees = []
    for s, p in got["land"]:
        if p["class"] == "tree" and s.geom_type == "Point" and s.within(WINDOW):
            source = next((x.get("record_id") for x in (p.get("sources") or []) if x.get("record_id")), None)
            trees.append({"id": (source or p["id"]).split("@")[0], "lat": round(s.y, 6), "lng": round(s.x, 6)})
    trees.sort(key=lambda t: t["id"])
    write("mapped-trees.json", {"release": RELEASE, "trees": trees})
    both = sum(1 for en, dv in seen.values() if en and dv)
    print(f"{len(seen)} street names, {both} in both scripts")


if __name__ == "__main__":
    main()
