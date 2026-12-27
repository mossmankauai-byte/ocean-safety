#!/usr/bin/env python3
"""In which months does the sun go down into the ocean, seen from a given beach?

The sunset moves along the horizon through the year, from about 25 degrees south of west in December to 25 degrees
north of west in June. So a beach that sees the sun drop into the water in January can see it go behind a ridge in
July. This works it out from the outline of the island (the State's land divisions, culture/ahupuaa/): stand at the
water's edge every 25 m along the beach, look toward the sunset in the middle of each month, and count the spots
from which no land is in the way. One spot alone is not enough: the curve of a beach hides the sun from one end of it.

It reads one island at a time. A neighbor island on the horizon (Niʻihau from the west side of Kauaʻi, Lānaʻi and Molokaʻi
from West Maui) is not in it, so say so in words where it matters. Neither are trees.

scripts/test_kauai_lists.py holds the months on best/best-beach-for-sunset-kauai to this.

Run: python3 scripts/sunset_months.py [kauai|maui|oahu|hawaii ...]
"""
import json
import math
import pathlib
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
MONTHS = "Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec".split()
# How far north of the equator the sun stands in the middle of each month, in degrees.
SUN = [-21.3, -12.8, -2.2, 9.7, 18.8, 23.3, 21.5, 14.1, 3.1, -8.4, -18.4, -23.3]
REACH = 250       # meters along the beach on each side of its pin
STEP = 25
NEAR = 60         # meters: rocks and sand right beside you do not hide a sunset
FAR = 70_000      # meters: past the far end of any of these islands


def rings(island):
    """the outline of an island: [[(lon, lat), ...], ...]"""
    out = []
    for f in json.loads((ROOT / f"culture/ahupuaa/{island}.geojson").read_text(encoding="utf-8"))["features"]:
        g = f["geometry"]
        out += [[c[:2] for c in poly[0]] for poly in ([g["coordinates"]] if g["type"] == "Polygon" else g["coordinates"])]
    return out


def on_land(land, x, y):
    for ring in land:
        hit, (px, py) = False, ring[-1]
        for qx, qy in ring:
            if (qy > y) != (py > y) and x < (px - qx) * (y - qy) / (py - qy) + qx:
                hit = not hit
            px, py = qx, qy
        if hit:
            return True
    return False


def spots(land):
    """the places to stand: in the water, a step from the sand, within reach of the pin at (0, 0)"""
    close = [r for r in land if min(p[0] for p in r) < 2 * REACH and max(p[0] for p in r) > -2 * REACH
             and min(p[1] for p in r) < 2 * REACH and max(p[1] for p in r) > -2 * REACH]
    ring = [(1.2 * STEP * math.sin(k * math.pi / 6), 1.2 * STEP * math.cos(k * math.pi / 6)) for k in range(12)]
    grid = range(-REACH, REACH + 1, STEP)
    return [(x, y) for x in grid for y in grid if math.hypot(x, y) <= REACH and not on_land(close, x, y)
            and any(on_land(close, x + dx, y + dy) for dx, dy in ring)]


def toward(sun, lat):
    """the direction of the sunset in degrees from north, with the sun's upper edge on the horizon"""
    a, b = math.radians(-0.833), math.radians(lat)
    return 360 - math.degrees(math.acos((math.sin(math.radians(sun)) - math.sin(b) * math.sin(a)) / (math.cos(b) * math.cos(a))))


def open_sea(land, x0, y0, deg):
    dx, dy = math.sin(math.radians(deg)), math.cos(math.radians(deg))
    for ring in land:
        px, py = ring[-1][0] - x0, ring[-1][1] - y0
        for qx, qy in ring:
            qx, qy = qx - x0, qy - y0
            ex, ey = qx - px, qy - py
            den = dx * ey - dy * ex
            if abs(den) > 1e-9 and 0 <= (px * dy - py * dx) / den <= 1 and NEAR < (px * ey - py * ex) / den < FAR:
                return False
            px, py = qx, qy
    return True


def share(outline, lat, lon):
    """{month: the share of the beach, 0 to 1, from which the sun goes down into the ocean}"""
    kx, ky = 111_320 * math.cos(math.radians(lat)), 110_750
    land = [[((x - lon) * kx, (y - lat) * ky) for x, y in ring] for ring in outline]
    here = spots(land)
    if not here:
        sys.exit(f"no water within {REACH} m of {lat}, {lon}")
    return {m: sum(open_sea(land, x, y, toward(s, lat)) for x, y in here) / len(here) for m, s in zip(MONTHS, SUN)}


def pins(island):
    """{beach id: (lat, lon)} from the map's own records"""
    data = json.loads((ROOT / "netlify/functions/data/beaches.json").read_text(encoding="utf-8"))
    return {b["id"]: (b["lat"], b["lon"]) for b in data["beaches"] if b["island"] == island}


def main():
    for island in sys.argv[1:] or ["kauai", "maui", "oahu", "hawaii"]:
        outline = rings(island)
        for i, pin in pins(island).items():
            print(f"{island} {i:28}", " ".join(f"{m} {round(100 * v):3}%" for m, v in share(outline, *pin).items()))


if __name__ == "__main__":
    main()
