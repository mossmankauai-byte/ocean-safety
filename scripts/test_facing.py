#!/usr/bin/env python3
"""A beach faces the way its coast does, and its waves come from where the sea is.

Why: facing decides nearly everything the map says about a beach. The wave height on its card, its color, which surf alert
covers it, on which side of the season pages it stands, and the sentence "This beach faces south". Until Dec 27 2026 four
beaches of Oʻahu's Waiʻanae coast stood as south facing, so our winter page put them under the State's line for south shores,
"Flat-to-small waves". Kapalua and Nāpili had a south swell in their warning, and the drowning and the rescues of October 10,
2022 came with a north swell.

A record has:
  facing        the way the shore looks, in degrees from north. Alerts, wind and the words on the pages go by it alone.
  swell_facing  the other ways its waves come in, one direction or a list, where the way it faces misses them. The largest
                reading counts (effShore in index.html), so one more way in can only raise the height.
  swell_side    the side whose offshore point it reads, where the point of its own side lies off another coast (Pololū).

How the directions were chosen (Dec 27 2026): the app's height for each beach, on 181 days of a year, against the height that
the University of Hawaiʻi's nearshore wave model (PacIOOS, SWAN) gives at the same beach. A further direction was taken when it
cut the mean error by 15 percent or more, or raised the correlation by .25 without a larger error. Leave the reef factor out on
both sides of that comparison: the model's height is the one in front of the reef. The tables and the tools are in the
project's files (seo-research/swell-directions-dec-27-2026.md and site-tools/face/).

What this holds:
- the fields are well formed, and a further direction is not one the record has already,
- one of a beach's directions is within 25 degrees of the way the coast runs at its pin or of the middle of the open water in
  front of it (land outlines in culture/ahupuaa/), or it stands in KEPT with the reason,
- the word the app and the pages use for its shore (north, east, south, west) is the one of that measure,
- each further direction points at the open sea, or passes a point that waves bend around,
- the side it reads has a point off its shore in netlify/functions/wx.mjs.

Another island in the way is not seen here: the outlines are those of the beach's own island.

Run: python3 scripts/test_facing.py            three seconds
     python3 scripts/test_facing.py <id> ...   print the measure of a beach, for a new record
"""
import json
import math
import pathlib
import re
import sys

from test_pins import FAILS, NODE, ON_FILL, node, ok, on_land, outlines

ROOT = pathlib.Path(__file__).resolve().parent.parent
NEAR = 25         # degrees between the record and the measure
WORD = 20         # degrees around the measure in which the word may lie
BEND = 30         # degrees that waves bend around a point
FAR = 25          # kilometers of open water that make it the open sea
# The record stands, for the reason given. A line that is no longer needed fails.
KEPT = {
    "lanikai": "45 to 60 by the coast. The reef and the Mokulua islands stand in front, and with that direction it reads far too high",
    "waimanalo_bay": "55 to 60 by the coast. 100 reads closer to the wave model",
    "makapuu": "35 to 55 by the coast. 100 reads closer to the wave model",
    "hanauma_bay": "inside a crater that opens to the southeast. No direction gives the water behind its reef",
    "kamakahonu": "a cove beside the pier of Kailua-Kona. 210 reads no closer",
    "kukio_kikaua": "310 by the coast. 270 reads as close to the wave model",
}
KEPT_WORD = {"leleiwi": "Keaukaha looks north, and the Weather Service counts Hilo to its east facing shores. With 80 it has the alerts of both"}
SIDES = r"""
const t=require('fs').readFileSync('netlify/functions/wx.mjs','utf8'),from=(n)=>{const m=new RegExp('^const '+n+' = ([\\s\\S]*?);$','m').exec(t);return m&&m[1]};
const p=new Function('NORTH_MAUI','return '+from('SHORE_PTS'))(new Function('return '+from('NORTH_MAUI'))());
process.stdout.write(JSON.stringify(Object.fromEntries(Object.entries(p).map(([k,v])=>[k,Object.keys(v)]))));
"""


def apart(a, b):
    return abs((a - b + 540) % 360 - 180)


def word(f):
    """as _qaShore in index.html"""
    return "north" if f >= 315 or f < 45 else "east" if f <= 135 else "south" if f < 225 else "west"


def toward(lat, lon, deg, km):
    return lat + km * math.cos(math.radians(deg)) / 111.32, lon + km * math.sin(math.radians(deg)) / (111.32 * math.cos(math.radians(lat)))


def seaward(land, lat, lon, m, n=8):
    """the way from the land to the water in a circle of m meters around the pin, in degrees. None in open water or far inland"""
    x = y = wet = 0
    kx, step = 111320 * math.cos(math.radians(lat)), m / n
    for i in range(-n, n + 1):
        for j in range(-n, n + 1):
            if i * i + j * j <= n * n:
                w = not on_land(land, lat + j * step / 111320, lon + i * step / kx)
                wet, x, y = wet + w, x + (i if w else -i), y + (j if w else -j)
    return math.degrees(math.atan2(x, y)) % 360 if 0 < wet < 3 * n * n else None


def open_sea(land, spot, deg):
    """no land for FAR kilometers that way"""
    steps = [.2 * k for k in range(1, 16)] + [3 + .5 * k for k in range(1, int(2 * (FAR - 3)) + 1)]
    return not any(on_land(land, *toward(*spot, deg, km)) for km in steps)


def measure(land, b):
    """the way the coast looks, close and wide, and the middle of the open water: [degrees, ...], and where it was looked at from"""
    m = max(300, min(900, (b.get("len") or 400) * .6))
    ways = [w for w in (seaward(land, b["lat"], b["lon"], r) for r in (m, 2 * m)) if w is not None]
    if not ways:
        return [], None
    spot = next((s for s in (toward(b["lat"], b["lon"], ways[0], km) for km in (.25, .5, .8, 1.2)) if not on_land(land, *s)), None)
    clear = [d for d in range(0, 360, 10) if spot and open_sea(land, spot, d)]
    if clear:
        ways.append(math.degrees(math.atan2(sum(math.sin(math.radians(d)) for d in clear), sum(math.cos(math.radians(d)) for d in clear))) % 360)
    return ways, spot


def further(b):
    s = b.get("swell_facing")
    return [] if s is None else s if isinstance(s, list) else [s]


def main():
    data = json.loads(node("-e", NODE % json.dumps({"beaches": "B"})).stdout)
    got = node("-e", SIDES)
    sides = json.loads(got.stdout) if got.returncode == 0 else {}
    ok(sides, "netlify/functions/wx.mjs: SHORE_PTS cannot be read. Did it move?")
    show, kept, kept_word, count = set(sys.argv[1:]), dict(KEPT), dict(KEPT_WORD), 0
    for island, d in data.items():
        land = outlines(island)
        for b in d["beaches"]:
            who, face, more = f"{island} {b['id']}", b.get("facing"), further(b)
            if show and b["id"] not in show:
                continue
            whole = all(isinstance(x, (int, float)) and 0 <= x < 360 for x in [face, *more])
            ok(whole, f"{who}: facing {face!r} and swell_facing {more} are not all 0 to 359 degrees")
            if not whole:
                continue
            dirs, count = [face, *more], count + 1
            for i, x in enumerate(more):
                ok(all(apart(x, y) >= 10 for y in dirs[:i + 1]), f"{who}: swell_facing {x} is a direction it has already ({dirs})")
            side = b.get("swell_side") or b["r"]
            ok(not sides or side in sides.get(island, []), f"{who}: no point off the shore of {side!r} in SHORE_PTS (netlify/functions/wx.mjs)")
            ok(b.get("swell_side") != b["r"], f"{who}: swell_side says the same side as r")
            ways, spot = ([], None) if b["id"] in ON_FILL else measure(land, b)
            ok(ways or b["id"] in ON_FILL, f"{who}: no shore at its pin")
            if not ways:
                continue
            off = min(apart(x, w) for x in dirs for w in ways)
            words = {word((w + s) % 360) for w in ways for s in range(-WORD, WORD + 1, 5)}
            say = "/".join(f"{w:.0f}" for w in ways)
            if show:
                print(f"{who}: facing {face}, further {more or 'none'}, side {side}. Measured {say} degrees (the coast close, the coast wide, the middle of the open sea)")
            if off > NEAR:
                ok(b["id"] in kept, f"{who}: faces {face} by its record and {say} by the coast. Correct it, or give the reason in KEPT")
                kept.pop(b["id"], None)
            if word(face) not in words:
                ok(b["id"] in kept_word or b["id"] in KEPT, f"{who}: a {word(face)} facing shore by its record ({face}), {' or '.join(sorted(words))} by the coast ({say})")
                kept_word.pop(b["id"], None)
            for x in more:
                ok(spot and any(open_sea(land, spot, (x + s) % 360) for s in range(-BEND, BEND + 1, 10)), f"{who}: swell_facing {x} points at land")
    if not show:
        ok(not kept, f"KEPT names beaches that need no reason any more, or are gone: {', '.join(kept)}")
        ok(not kept_word, f"KEPT_WORD names beaches that need no reason any more, or are gone: {', '.join(kept_word)}")
    for f in FAILS:
        print("FAIL", f)
    print(f"{'FAIL' if FAILS else 'PASS'} {count} beaches against the coast, {len(KEPT) + len(KEPT_WORD)} of them kept with a reason")
    return 1 if FAILS else 0


if __name__ == "__main__":
    sys.exit(main())
