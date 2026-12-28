#!/usr/bin/env python3
"""A trail, an activity or a beach by a stream says so on its record, so its card names a flood alert there.

Why: a flash flood comes down a stream within minutes, from rain that fell up in the valley, and until Dec 27 2026 no card
named one. A flood warning or advisory is looked up by the area the Weather Service draws. But a watch has no such area and
counts only by a stream, and a flood alert anywhere on the island takes the trails by a stream off "Best trails now" and the day plan.

stream on a record: a stream or a river crosses the trail, runs by the place or reaches the sea at the beach. index.html reads
it in _floodP().

- a trail or an activity whose words name a stream, a river, a waterfall, a gulch, a valley or a pool has it, or stands in OUT
  with the reason why no stream runs by it, and so does a beach whose words name a stream, a river or a waterfall,
- the field is 1 on a trail or an activity, true or false on a beach, and on a tour the place on the stream, on that island,
- every walk and the bike path of the day plan have a place on the map (at), where the plan looks up a flood alert.

Run: python3 scripts/test_stream_places.py
"""
import collections
import json
import pathlib
import re
import subprocess
import sys

from test_pins import FAILS, ok, on_land, outlines
from test_sea_places import READ

ROOT = pathlib.Path(__file__).resolve().parent.parent
# The tours come with functions and with names of the app around them, so the field is read out of the text, and so are the walks.
FILES = {"kauai": "index.html", "maui": "data/maui.js", "oahu": "data/oahu.js", "hawaii": "data/hawaii.js"}
TOUR = re.compile(r"""\bid:\s*["'](\d+)["']|\bstream:\s*(\[[^\]]*\])""")
WALK = re.compile(r"""\bid:\s*["'](\w+)["']|\bat:\s*(\[[^\]]*\])""")
WATER = re.compile(r"\bstreams?\b|\brivers?\b|\bwaterfalls?\b|\bfalls\b|\bgulch|\bvalleys?\b|\bcreek|\bpools?\b|\bflash flood", re.I)
MOUTH = re.compile(r"\bstreams?\b|\brivers?\b|\briver ?mouth|\bwaterfalls?\b", re.I)
WORDS = ("name", "tip", "warning", "danger", "caution", "parking")
# They name water, and no stream runs by them.
OUT = {
    # up on a ridge, a rim or a road above it
    "okolehao": "climbs a ridge", "waihee_ridge": "climbs a ridge above the valley", "lahaina_pali_west": "climbs a dry ridge from the highway", "puu_pia": "a hill in the back of the valley",
    "wailua_falls": "a lookout above the falls", "opaekaa_falls": "a lookout across from the falls", "waimea_canyon_lookout": "on the rim of the canyon", "kalalau_lookout": "on the rim of the valley",
    "hanalei_lookout": "a pull off above the valley", "puu_o_kila": "on the rim of the valley", "alakoko_overlook": "a pull off above the river", "hindu_monastery": "on a hill above the river",
    "akaka_falls_loop": "a paved loop on the rim above the falls", "hi_akaka_falls": "a paved loop on the rim above the falls", "hi_rainbow_falls": "a lookout above the river", "hi_pololu_lookout": "on the rim of the valley",
    "honomanu_jaw_view": "a garden above the falls", "garden_of_eden": "a garden that looks down on the falls",
    # by the name of a place, or water that is no stream
    "wailua_heiau": "seven sites along the road, most of them up on the ridge", "alii_kula_lavender": "a farm on the slope of Haleakalā", "bailey_house_museum": "a museum in town", "byodo_in_temple": "a temple in a cemetery at the foot of the cliffs",
    "kualoa_ranch": "a ranch with guided tours", "kula_botanical_garden": "a waterfall made for the garden", "hi_kamehameha_park_kapaau": "a swimming pool", "kaena_point_waianae": "tide pools",
    "honokowai_beach_park": "a pool behind the reef", "baldwin_beach_park": "a pool behind the rocks",
    # beaches
    "secret": "a waterfall runs down the cliff onto the sand", "kiholo": "fresh water springs from the lava, and no stream",
}


def fields(text, pattern):
    """[id, the field behind it or None] for each record"""
    out = []
    for m in pattern.finditer(text):
        if m[1]:
            out.append([m[1], None])
        elif out:
            out[-1][1] = json.loads(m[2])
    return out


def main():
    run = lambda js: json.loads(subprocess.run(["node", "-e", js], capture_output=True, text=True, cwd=ROOT, check=True).stdout)
    left, count = dict(OUT), collections.Counter()
    for island, d in run(READ)["records"].items():
        for kind, words in (("hikes", WATER), ("acts", WATER), ("beaches", MOUTH)):
            for r in d[kind]:
                who, s = f"{island} {kind} {r['id']}", r.get("stream")
                ok(s in ((True, False) if kind == "beaches" else (None, 1)), f"{who}: stream is {s!r}")
                count["by a stream" if s else "elsewhere"] += 1
                m = words.search(" ".join(str(r.get(f) or "") for f in WORDS))
                ok(s or not m or r["id"] in OUT, f"{who}: its card says {m and m[0]!r} and the record has no stream. Give it one, or a reason in OUT")
                if r["id"] in left:
                    ok(m and not s, f"{who}: stands in OUT, and {'has a stream on the record' if s else 'nothing asks for it any more'}")
                    left.pop(r["id"])
    ok(not left, f"OUT names no record: {', '.join(left)}")
    for island, file in FILES.items():
        text, land = (ROOT / file).read_text(encoding="utf-8"), outlines(island)
        # a point on the sand can lie a few meters outside the outline of the land
        there = lambda p: p and len(p) == 2 and any(on_land(land, p[0] + dy * .001, p[1] + dx * .001) for dy in (-1, 0, 1) for dx in (-1, 0, 1))
        for tour, at in fields(text, TOUR):
            if at:
                ok(there(at), f"tour {tour}: stream {at} is no place on {island}")
                count["tours"] += 1
        if island == "kauai":
            for name in ("WALKS", "PLAN_BIKE"):
                a = text.index(f"const {name}=[")
                for walk, at in fields(text[a:text.index("];", a)], WALK):
                    ok(there(at), f"walk {walk} of the day plan: at {at} is no place on {island}")
                    count["walks"] += 1
    ok(count["tours"] >= 2 and count["walks"] >= 11, f"too few tours and walks were found to prove much: {dict(count)}")
    if FAILS:
        print("\n".join(FAILS))
        print(f"FAIL: {len(FAILS)}")
        sys.exit(1)
    print(f"PASS: {', '.join(f'{v} {k}' for k, v in count.items())}")


if __name__ == "__main__":
    main()
