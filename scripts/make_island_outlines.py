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

from shapely.geometry import MultiPolygon, Polygon, shape
from shapely.ops import unary_union

ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT = ROOT / "scripts/data/island_outlines.json"
CLOSE = 0.0006     # degrees: neighbors that miss each other by less than this are joined
KEEP = 0.00012     # islets smaller than this share of the island are left out
STEP = 0.0007      # degrees: how far the drawn line may be from the real one


def outline(island):
    layer = json.loads((ROOT / f"culture/ahupuaa/{island}.geojson").read_text(encoding="utf-8"))
    parts = [shape(f["geometry"]).buffer(0).buffer(CLOSE, join_style=2) for f in layer["features"]]
    whole = unary_union(parts).buffer(-CLOSE, join_style=2)
    shapes = sorted(whole.geoms if isinstance(whole, MultiPolygon) else [whole], key=lambda p: -p.area)
    kept = [Polygon(p.exterior).simplify(STEP) for p in shapes if p.area > shapes[0].area * KEEP]
    return [[[round(x, 4), round(y, 4)] for x, y in p.exterior.coords] for p in kept]


if __name__ == "__main__":
    rings = {k: outline(k) for k in ("kauai", "maui", "oahu", "hawaii")}
    OUT.write_text(json.dumps(rings, separators=(",", ":")) + "\n", encoding="utf-8")
    print({k: [len(r) for r in v] for k, v in rings.items()}, OUT.stat().st_size, "bytes")
