#!/usr/bin/env python3
"""The maps we draw ourselves, as SVG, from the records of the app.

danger    the picture of today/dangerous-beaches: the beaches of that page, and the two with a lifeguard
          that it names instead (assets/infographics/kauai-dangerous-beaches.png and .webp)

This file says what stands on a map and where. scripts/draw_island_maps.mjs makes the picture files from it,
with the fonts of the site, and stops when two texts touch or one leaves the sheet. It notes in
scripts/data/island_maps.json which drawing each file was made from, so that scripts/test_island_maps.py can
tell when a record has changed and the file has not.

After a change to a beach that stands on a map: node scripts/draw_island_maps.mjs

Usage: python3 scripts/island_maps.py    writes all drawings as JSON to standard output
"""
import hashlib
import html
import json
import math
import pathlib
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
TEAL, CREAM, GOLD, INK, MUTE = "#0b485b", "#fdf2d6", "#e2a332", "#1c1c1c", "#5b6b6a"
RED, SEA = "#a3301c", "#e3eff2"
HEAD, TEXT = "Fraunces, Georgia, serif", "DM Sans, Arial, sans-serif"
e = html.escape


def read(name):
    return json.loads((ROOT / name).read_text(encoding="utf-8"))


OUTLINES = read("scripts/data/island_outlines.json")
BEACHES = {b["id"]: b for b in read("netlify/functions/data/beaches.json")["beaches"]}


def project(island, x, y, w, h):
    """a function from lat, lon to a place on the sheet, with the island as large as the box x, y, w, h allows"""
    pts = [p for ring in OUTLINES[island] for p in ring]
    west, east = min(p[0] for p in pts), max(p[0] for p in pts)
    south, north = min(p[1] for p in pts), max(p[1] for p in pts)
    k = math.cos(math.radians((south + north) / 2))
    s = min(w / ((east - west) * k), h / (north - south))
    left, top = x + (w - (east - west) * k * s) / 2, y + (h - (north - south) * s) / 2
    return lambda lat, lon: (left + (lon - west) * k * s, top + (north - lat) * s)


def land(island, at, width):
    return "".join(
        '<path d="M' + "L".join("%.1f %.1f" % at(lat, lon) for lon, lat in ring)
        + f'Z" fill="{CREAM}" stroke="{TEAL}" stroke-width="{width}" stroke-linejoin="round"/>'
        for ring in OUTLINES[island])


def text(x, y, size, words, color=INK, weight=500, anchor="start", family=TEXT, more=""):
    return (f'<text x="{x:g}" y="{y:g}" font-family="{family}" font-size="{size:g}" font-weight="{weight}" '
            f'fill="{color}" text-anchor="{anchor}"{more}>{e(words, quote=False)}</text>')


# ---- the picture of the dangerous beaches page

# Kōloa Landing is a boat ramp for divers and has no record of its own on the map
RAMP = read("scripts/data/embed-kauai.json")["koloa_landing"]
# (record, name on the picture, side of the sheet, height of the name)
DANGER = [
    ("lumahai", "Lumahaʻi", "L", 214), ("polihale", "Polihale", "L", 318), ("pakala", "Pakalā", "L", 432),
    ("koloa_landing", "Kōloa Landing", "L", 516),
    ("queens_bath", "Queen's Bath", "R", 58), ("secret", "Secret Beach", "R", 166),
    ("kalihiwai", "Kalihiwai Bay", "R", 220), ("brennecke", "Brennecke", "R", 462),
]
INSTEAD = [("anini", "ʻAnini Beach", "R", 112), ("poipu", "Poʻipū Beach", "R", 516)]


def danger():
    for i, *_ in INSTEAD:
        b = BEACHES[i]
        if b.get("park_closed") or b["hazard_only"] or not b["lifeguard_hours"].startswith("8am to 6pm daily"):
            sys.exit(f"{b['name']} can not stand on the picture as a place to swim instead: read its record")
    for i, *_ in DANGER:
        if i in BEACHES and BEACHES[i]["lifeguard"] != "none":
            sys.exit(f"{BEACHES[i]['name']} has a lifeguard now: the line under the picture says that none of them has")
    at, out = project("kauai", 344, 164, 512, 392), []
    out.append(f'<rect width="1200" height="630" fill="{SEA}"/>')
    out.append(land("kauai", at, 2.5))
    lines, marks, names = [], [], []
    for i, name, side, y, good in [(*r, False) for r in DANGER] + [(*r, True) for r in INSTEAD]:
        b = BEACHES.get(i, RAMP)
        px, py = at(b["lat"], b["lon"])
        x = 318 if side == "L" else 882
        color = TEAL if good else RED
        lines.append(f'<line x1="{px:.1f}" y1="{py:.1f}" x2="{x}" y2="{y}" stroke="{color}" stroke-width="2"/>')
        marks.append(f'<circle cx="{px:.1f}" cy="{py:.1f}" r="6" fill="{color}" stroke="#fff" stroke-width="1.5"/>')
        names.append(text(x + (-10 if side == "L" else 10), y + 11.5, 34, name, color, 700, "end" if side == "L" else "start"))
    out += lines + marks + names
    out.append(text(48, 74, 50, "Kauaʻi's most dangerous beaches", TEAL, 600, family=HEAD))
    out.append(text(48, 116, 28, "and two with a lifeguard to swim at instead"))
    out.append(f'<circle cx="60" cy="589" r="9" fill="{RED}"/>' + text(78, 598, 25, "No lifeguard. Surf, currents or rocks"))
    out.append(f'<circle cx="566" cy="589" r="9" fill="{TEAL}"/>' + text(584, 598, 25, "Lifeguard, 8am to 6pm daily"))
    out.append(text(1152, 598, 25, "oceansafety.app", TEAL, 700, "end"))
    return svg(1200, 630, out)


def svg(w, h, parts):
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w} {h}" width="{w}" height="{h}">' + "".join(parts) + "</svg>"


def drawings():
    """every drawing: its files, how many pixels each unit of the drawing gets, and the drawing"""
    return {"danger-kauai": {"svg": danger(), "width": 1200, "height": 630, "files": {
        "assets/infographics/kauai-dangerous-beaches.png": 1, "assets/infographics/kauai-dangerous-beaches.webp": 1}}}


def stamp(drawing):
    return hashlib.sha256(drawing["svg"].encode("utf-8")).hexdigest()[:16]


if __name__ == "__main__":
    print(json.dumps({k: {**v, "stamp": stamp(v)} for k, v in drawings().items()}, ensure_ascii=False))
