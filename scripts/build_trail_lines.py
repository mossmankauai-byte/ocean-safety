#!/usr/bin/env python3
"""Trail lines: writes data/trail-lines.js, the path and climb of each trail the app can draw.

Why: the app had one pin per trail. The open trail data format OpenTrails (Code for America)
keeps the path itself, so a person can see where a trail goes. These lines do that.

Sources, both public domain:
  * Path: USGS National Transportation Dataset, Hawaii, table Trans_TrailSegment.
    https://prd-tnm.s3.amazonaws.com/StagedProducts/Tran/GPKG/TRAN_Hawaii_State_GPKG.zip
  * Height along the path: USGS elevation, read from the open Terrain Tiles on AWS.

LINES below says which USGS names belong to which of our trail ids. A trail with no USGS
line stays a pin. Nothing is drawn by hand.

Usage (needs shapely, numpy, pillow):
    python3 scripts/build_trail_lines.py path/to/TRAN_Hawaii_State_GPKG.gpkg
"""
import http.client
import io
import json
import math
import pathlib
import sqlite3
import sys
import time
import urllib.request

import numpy as np
from PIL import Image
from shapely import wkb
from shapely.geometry import LineString, Point
from shapely.ops import linemerge, substring, unary_union

ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT = ROOT / "data/trail-lines.js"
RECORDS = ROOT / "netlify/functions/data/beaches.json"
TILE = "https://elevation-tiles-prod.s3.amazonaws.com/terrarium/{z}/{x}/{y}.png"
Z = 14

# "island/id": (USGS names, {"clip": miles from the trailhead, "toward": the far end, when the
# USGS line runs past the trailhead both ways})
LINES = {
    "kauai/awaawapuhi": (["Awaawapuhi Trail"], {}),
    "kauai/sleeping_giant": (["Nounou Trail (East)"], {}),
    "kauai/pihea": (["Pihea Trail"], {}),
    "kauai/kuilau": (["Kuilau Trail"], {}),
    "kauai/okolehao": (["Okolehao Trail"], {}),
    "kauai/alakai_swamp": (["Alakai Swamp Trail"], {}),
    "kauai/nualolo": (["Nualolo Trail"], {}),
    "kauai/iliau_loop": (["Iliau Nature Loop"], {}),
    "kauai/kukui": (["Kukui Trail"], {}),
    "kauai/moalepe": (["Moalepe Trail"], {}),
    "maui/waihee_ridge": (["Waihee Ridge Trail"], {}),
    "maui/lahaina_pali_west": (["Lahaina Pali Trail"], {}),
    "maui/hoapili_kings_hwy": (["Hoapili Trail"], {}),
    "maui/sliding_sands": (["SLIDING SANDS TRAIL", "Sliding Sands Trail"], {}),
    "maui/pipiwai_trail": (["Pipiwai Trail"], {}),
    "maui/halemauu_viewpoint": (["HALEMAUU TRAIL"], {"clip": 1.1}),
    "maui/hosmer_grove": (["Hosmer Nature Trail"], {}),
    "maui/pa_kaoao": (["Pa Ka'oao Trail"], {}),
    "maui/kuloa_point": (["KULOA PT LOOP TRAIL"], {}),
    "maui/piilani_trail": (["Ke Alaloa O Maui (Piilani Trail)"], {}),
    "maui/ohai_loop": (["Ohai Loop Trail and Overlook"], {}),
    "maui/waikamoi_ridge": (["Waikamoi Ridge Trail"], {}),
    "maui/keanae_arboretum": (["Keanae Arboretum Walk"], {"toward": (-156.15042, 20.84973)}),
    "maui/kealia_boardwalk": (["Kealia Pond Coastal Boardwalk"], {}),
    "oahu/manoa_falls": (["Manoa Falls Trail"], {}),
    "oahu/wiliwilinui_ridge": (["Wiliwilinui Access Road and Trail"], {}),
    "oahu/lanikai_pillbox": (["Kaiwa Ridge Trail"], {}),
    "oahu/kuliouou_ridge": (["Kuliouou Ridge Trail (Koko Head)"], {}),
    "oahu/kuliouou_valley": (["Kuliouou Valley Trail"], {}),
    "oahu/maunawili": (["Maunawili Trail"], {}),
    "oahu/judd_trail": (["Judd Trail"], {}),
    "oahu/kanealole": (["Kanealole Trail"], {}),
    "oahu/maunalaha": (["Maunalaha Trail"], {}),
    "oahu/puu_pia": (["Puu Pia Trail"], {}),
    "oahu/puu_ohia": (["Puu Ohia Trail"], {}),
    "oahu/ualakaa": (["Ualakaa Trail"], {}),
    "oahu/waahila_ridge": (["Waahila Ridge Trail"], {}),
    "oahu/manana_ridge": (["Manana Trail Access", "Manana Trail"], {}),
    "oahu/hauula_loop": (["Hauula Loop Trail"], {}),
    "oahu/maakua_ridge": (["Maakua Ridge Trail"], {}),
    "oahu/kaunala": (["Kaunala Trail (West)"], {}),
    "oahu/aihualama": (["Aihualama Trail"], {}),
    "oahu/kalawahine": (["Kalawahine Trail"], {}),
    "hawaii/kilauea_iki": (["Kilauea Iki Trail"], {}),
    "hawaii/pololu_valley": (["Pololu Trail"], {}),
    "hawaii/puu_loa_petroglyphs": (["Pu'u Loa Petroglyphs Trail"], {}),
    "hawaii/crater_rim_devastation": (["Devastation Trail"], {}),
    "hawaii/place_of_refuge": (["1871 Trail"], {}),
    "hawaii/kaulana_manu": (["Kaulana Manu Nature Trail"], {}),
    "hawaii/puu_huluhulu_saddle": (["Puu Huluhulu Trail"], {}),
    "hawaii/puu_oo_trail": (["Puu Oo Trail"], {}),
    "hawaii/kaumana_trail": (["Kaumana Trail"], {}),
    "hawaii/puu_waawaa": (["Puuwaawaa Cone Trail"], {}),
    "hawaii/ohia_trail": (["Ohia Trail"], {}),
    "hawaii/makaula_ooma": (["Makaula-Ooma Trail"], {}),
    "hawaii/palila_forest": (["Palila Forest Discovery Trail"], {}),
    "hawaii/manuka_loop": (["Manuka Loop Trail"], {}),
    "hawaii/onomea_donkey": (["Onomea Old Government Road", "Onomea Donkey Trail"], {}),
    "hawaii/puna_trail": (["Puna Trail (North End Section)"], {}),
    "hawaii/ala_kahakai": (["Ala Kahakai Trail (Kawaihae-Waiulaula Sector)"], {}),
}
LOOPS = {"loop", "network"}   # these shapes are drawn whole


def geometry(blob):
    """GeoPackage geometry to shapely: skip the GeoPackage header, then plain WKB."""
    envelope = {0: 0, 1: 32, 2: 48, 3: 48, 4: 64}[(blob[3] >> 1) & 7]
    return wkb.loads(blob[8 + envelope:])


def miles(a, b):
    x = math.radians(b[0] - a[0]) * math.cos(math.radians((a[1] + b[1]) / 2))
    return 3958.8 * math.hypot(x, math.radians(b[1] - a[1]))


def length(coords):
    return sum(miles(p, q) for p, q in zip(coords, coords[1:]))


_tiles = {}


def fetch(url, tries=5):
    for left in range(tries - 1, -1, -1):
        try:
            with urllib.request.urlopen(url, timeout=60) as r:
                return r.read()
        except (OSError, http.client.IncompleteRead):
            if not left:
                raise
            time.sleep(2)


def feet(lon, lat):
    n = 2 ** Z
    x = (lon + 180) / 360 * n
    y = (1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2 * n
    key = (int(x), int(y))
    if key not in _tiles:
        a = np.asarray(Image.open(io.BytesIO(fetch(TILE.format(z=Z, x=key[0], y=key[1])))).convert("RGB"), dtype=float)
        _tiles[key] = a[:, :, 0] * 256 + a[:, :, 1] + a[:, :, 2] / 256 - 32768
    px, py = min(255, int((x % 1) * 256)), min(255, int((y % 1) * 256))
    return _tiles[key][py, px] * 3.28084


def at(coords, mi):
    """The point a given number of miles along the path."""
    for p, q in zip(coords, coords[1:]):
        d = miles(p, q)
        if mi <= d and d:
            f = mi / d
            return p[0] + (q[0] - p[0]) * f, p[1] + (q[1] - p[1]) * f
        mi -= d
    return coords[-1]


def clip(coords, mi):
    out, run = [coords[0]], 0
    for p, q in zip(coords, coords[1:]):
        d = miles(p, q)
        if run + d >= mi:
            return out + [at(coords, mi)]
        out.append(q)
        run += d
    return out


def main():
    con = sqlite3.connect(sys.argv[1])
    records = {f"{t['island']}/{t['id']}": t for t in json.loads(RECORDS.read_text())["trails"]}
    out = {}
    for key, (names, opt) in LINES.items():
        t = records[key]
        pin = (float(t["lon"]), float(t["lat"]))
        parts = []
        for name in names:
            for (blob,) in con.execute("select SHAPE from Trans_TrailSegment where name = ?", (name,)):
                g = geometry(blob)
                parts += [LineString([c[:2] for c in p.coords]) for p in getattr(g, "geoms", [g])]
        parts = [p for p in parts if p.distance(Point(pin)) * 66 < 8]
        if not parts:
            sys.exit(f"no USGS line for {key}: {names}")
        merged = unary_union(parts)
        merged = linemerge(merged) if merged.geom_type == "MultiLineString" else merged
        lines = [list(p.coords) for p in getattr(merged, "geoms", [merged])]
        lines = [c if miles(c[0], pin) <= miles(c[-1], pin) else c[::-1] for c in lines]
        if "toward" in opt:
            line = LineString(lines[0])
            start, end = line.project(Point(pin)), line.project(Point(opt["toward"]))
            lines = [list(substring(line, start, end).coords)]
        if "clip" in opt:
            lines = [clip(min(lines, key=lambda c: miles(c[0], pin)), opt["clip"])]
        one_way = t["length_miles"] / (2 if t.get("shape") in (None, "", "round trip") else 1)
        # Our record can describe the first part of a longer path. Draw the part it describes.
        if len(lines) == 1 and t.get("shape") not in LOOPS and length(lines[0]) > 1.2 * one_way:
            lines = [clip(lines[0], one_way)]
        total = sum(length(c) for c in lines)
        rec = {"g": [[[round(y, 5), round(x, 5)] for x, y in LineString(c).simplify(0.00004).coords] for c in lines]}
        # A climb chart only when the path is one piece and covers most of the trail we describe.
        if len(lines) == 1 and total >= 0.75 * one_way and total >= 0.25:
            n = 40
            raw = [feet(*at(lines[0], total * i / n)) for i in range(n + 1)]
            raw = [sum(raw[max(0, i - 1):i + 2]) / len(raw[max(0, i - 1):i + 2]) for i in range(n + 1)]
            rec["e"] = [round(v) for v in raw]
            rec["mi"] = round(total, 2)
        out[key] = rec
        gap = min(miles(c[0], pin) for c in lines)
        print(f"{key:34} parts {len(lines):2}  line {total:5.2f} mi  record {one_way:5.2f}  pin gap {gap:4.2f}"
              + (f"  {min(rec['e'])} to {max(rec['e'])} ft" if "e" in rec else "  no chart"))
    OUT.write_text("// Built by scripts/build_trail_lines.py. Do not edit by hand.\nwindow.OS_TRAIL_LINES=" + json.dumps({"source": "Trail lines and heights: U.S. Geological Survey", "lines": out},
                              separators=(",", ":")) + ";\n")
    print(f"{len(out)} trails, {OUT.stat().st_size // 1024} KB")


if __name__ == "__main__":
    main()
