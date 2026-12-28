#!/usr/bin/env python3
"""The outline of each island, for the maps we draw ourselves (scripts/island_maps.py).

It joins the ahupuaʻa of the Hawaiʻi Statewide GIS Program (culture/ahupuaa/<island>.geojson, the layer our
culture pages use) into one shape an island and leaves out points that move the line by less than 75 meters.
Coastlines do not change: run it only when that layer does.

Needs shapely (pip install shapely).
Usage: python3 scripts/make_island_outlines.py
"""
import json
import pathlib

from shapely.geometry import MultiPolygon, Polygon, box, shape
from shapely.ops import unary_union

ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT = ROOT / "scripts/data/island_outlines.json"
CLOSE = 0.0006     # degrees: neighbors that miss each other by less than this are joined
KEEP = 0.00012     # islets smaller than this share of the island are left out
STEP = 0.0007      # degrees: how far the drawn line may be from the real one


def whole(island):
    layer = json.loads((ROOT / f"culture/ahupuaa/{island}.geojson").read_text(encoding="utf-8"))
    parts = [shape(f["geometry"]).buffer(0).buffer(CLOSE, join_style=2) for f in layer["features"]]
    return unary_union(parts).buffer(-CLOSE, join_style=2)


def points(shape_, places=4):
    return [[round(x, places), round(y, places)] for x, y in shape_.exterior.coords]


def outline(island):
    all_ = whole(island)
    shapes = sorted(all_.geoms if isinstance(all_, MultiPolygon) else [all_], key=lambda p: -p.area)
    kept = [Polygon(p.exterior).simplify(STEP) for p in shapes if p.area > shapes[0].area * KEEP]
    return [points(p) for p in kept]


if __name__ == "__main__":
    rings = {k: outline(k) for k in ("kauai", "maui", "oahu", "hawaii")}
    # two pieces as fine as the layer has them, for the closer maps: Ala Moana to Diamond Head, and Kīhei to Mākena
    rings["waikiki"] = points(whole("oahu").intersection(box(-157.87, 21.24, -157.79, 21.31)), 5)
    rings["kihei"] = points(whole("maui").intersection(box(-156.49, 20.605, -156.39, 20.745)), 5)
    OUT.write_text(json.dumps(rings, separators=(",", ":")) + "\n", encoding="utf-8")
    print({k: len(v) for k, v in rings.items()}, OUT.stat().st_size, "bytes")
