#!/usr/bin/env python3
"""A pin stands at the place it names, and everything that reads the pin has followed it.

Why: a pin is more than a dot on the map. State water advisories and the State's bacteria tests are matched
to a beach by its pin, the wind and wave reading on a partner's widget is asked for at the pin, and every page
that lists what is close by measures from it. On Dec 26 2026 some 320 of 750 pins were found too far from the
place they name, 68 of them beaches. ʻAnini, Kekaha and 16 more beaches had no State test because of it, and
Kamaole III showed the test of the next beach.

What it holds together:
- a beach pin has land and sea within 250 m of it, a rip current card within 400 m, and no other pin is out at
  sea (the outlines of the State's land divisions in culture/ahupuaa/),
- a place that stands in two lists of one island has one spot,
- the State's testing stations, the widget with its wind and wave points, and the Dashboard's copies were built
  from the pins as they are now, and every beach page stands on its pin, in its script and in its structured data,
- a gas station's name, short name and brand say the same company,
- no card prints a review score or a note to ourselves.

Run: python3 scripts/test_pins.py
"""
import json
import math
import pathlib
import re
import subprocess
import sys
import unicodedata

ROOT = pathlib.Path(__file__).resolve().parent.parent
FAILS = []
RAN = 0
# Built out into the sea after the outlines were drawn.
ON_FILL = {"magic_island"}
# Says that it was once America's first restaurant on Yelp. That is the place's own claim to fame, not our score.
SAID = {"da_poke_shack"}
SPOT = r'"lat(?:itude)?": (-?[\d.]+), "lon(?:gitude)?": (-?[\d.]+)'
OIL = {"chevron", "texaco", "shell", "76", "hele", "costco", "safeway", "aloha", "tesoro"}
LISTS = {"beaches": "B", "hikes": "HIKES", "acts": "ACTS", "foods": "FOODS", "food_trucks": "FOOD_TRUCKS", "drinks": "DRINKS",
         "gas_stations": "GAS_STATIONS", "local_crafts": "LOCAL_CRAFTS", "groceries": "GROCERIES", "fmarkets": "FMARKETS", "channels": "CHANNELS"}
PRINTED = ("name", "n", "tip", "desc", "rule", "danger", "caution", "warning", "hours", "lg_hours", "parking", "price", "address", "story")
NOT_COPY = re.compile(r"yelp|tripadvisor|alltrails|google (?:rating|reviews?)|★|\b\d\.\d\s*(?:stars?|/\s*5)|[\d,]+\+? reviews?|\bcoordinates?\b|\[|\bverify\b(?! conditions)|placeholder|\btodo\b|\btbd\b|(?-i:\bNOTE:)|NEEDS-HUMAN", re.I)
NODE = r"""
const fs = require('fs'), vm = require('vm'), L = %s, out = {};
const stub = new Proxy({}, { get: () => () => () => false });
for (const k of ['maui', 'oahu', 'hawaii']) {
  const c = { window: { ISLANDS: { [k]: {} } }, RULES: stub, console };
  vm.runInNewContext(fs.readFileSync('data/' + k + '.js', 'utf8'), c);
  const d = c.window.ISLANDS[k].data; out[k] = Object.fromEntries(Object.keys(L).map((n) => [n, d[n] || []]));
}
const ix = fs.readFileSync('index.html', 'utf8');
out.kauai = Object.fromEntries(Object.entries(L).map(([n, v]) => {
  const m = ix.match(new RegExp('^(?:let|const) ' + v + '\\s*=\\s*\\[', 'm')), i = m.index + m[0].length - 1;
  return [n, vm.runInNewContext('(' + ix.slice(i, ix.indexOf('\n];', i) + 2) + ')', { RULES: stub })];
}));
process.stdout.write(JSON.stringify(out));
"""


def ok(cond, msg):
    global RAN
    RAN += 1
    if not cond:
        FAILS.append(msg)


def node(*args):
    return subprocess.run(["node", *args], capture_output=True, text=True, cwd=ROOT)


def km(a, b):
    return 111.32 * math.hypot(a[0] - b[0], (a[1] - b[1]) * math.cos(math.radians(a[0])))


def plain(s):
    s = unicodedata.normalize("NFD", s.lower().replace("ʻ", ""))
    return re.sub(r"[^a-z0-9]+", " ", "".join(c for c in s if not unicodedata.combining(c))).strip()


def outlines(island):
    """[(west, east, south, north, ring)] of the land"""
    out = []
    for f in json.loads((ROOT / f"culture/ahupuaa/{island}.geojson").read_text(encoding="utf-8"))["features"]:
        g = f["geometry"]
        for poly in [g["coordinates"]] if g["type"] == "Polygon" else g["coordinates"]:
            x, y = [c[0] for c in poly[0]], [c[1] for c in poly[0]]
            out.append((min(x), max(x), min(y), max(y), poly[0]))
    return out


def on_land(land, lat, lon):
    for w, e, s, n, ring in land:
        if not (w <= lon <= e and s <= lat <= n):
            continue
        hit, (px, py) = False, ring[-1][:2]
        for x, y in (c[:2] for c in ring):
            if (y > lat) != (py > lat) and lon < (px - x) * (lat - y) / (py - y) + x:
                hit = not hit
            px, py = x, y
        if hit:
            return True
    return False


def around(land, lat, lon, m):
    """how many of 16 points on a circle of m meters are on land"""
    return sum(on_land(land, lat + m * math.cos(t) / 111320, lon + m * math.sin(t) / (111320 * math.cos(math.radians(lat))))
               for t in (i * math.pi / 8 for i in range(16)))


def main():
    data = json.loads(node("-e", NODE % json.dumps(LISTS)).stdout)
    pins = {}
    for island, lists in data.items():
        land, seen = outlines(island), {}
        for name, rows in lists.items():
            for r in rows:
                who = f"{island} {name} {r['id']}"
                if name == "channels" and r.get("lat") is None:
                    continue
                spot = (r["lat"], r["lon"])
                if name == "beaches":
                    pins[r["id"]] = list(spot)
                    n = around(land, *spot, 250)
                    ok(0 < n < 16 or r["id"] in ON_FILL, f"{who}: the pin {spot} is more than 250 m {'out at sea' if n == 0 else 'inland'}")
                elif name == "channels":
                    ok(0 < around(land, *spot, 400) < 16, f"{who}: the pin {spot} is more than 400 m from the shore")
                else:
                    ok(on_land(land, *spot) or around(land, *spot, 300) > 0, f"{who}: the pin {spot} is out at sea")
                if name not in ("channels", "hikes", "beaches"):
                    seen.setdefault((plain(r["name"]), r.get("r")), []).append((who, spot))        # branches stand on different sides
                for f in PRINTED:
                    hit = isinstance(r.get(f), str) and NOT_COPY.search(r[f])
                    ok(not hit or r["id"] in SAID, f"{who}: {f} prints {hit[0]!r}: {str(r.get(f))[max(0, hit.start() - 30):hit.end() + 30]!r}" if hit else "")
                if name == "gas_stations":
                    named = OIL & set(plain(r["name"] + " " + r["n"]).split())
                    ok(named <= set(plain(r.get("brand") or "").split()), f"{who}: brand {r.get('brand')!r}, name {r['name']!r}, short name {r['n']!r}")
        for rows in seen.values():
            for who, spot in rows[1:]:
                ok(km(rows[0][1], spot) < 0.2, f"{rows[0][0]} and {who} are one place {km(rows[0][1], spot):.1f} km apart")

    # what was built from the pins
    water = json.loads((ROOT / "netlify/functions/data/water-stations.json").read_text(encoding="utf-8"))
    moved = sorted(b for b in set(pins) | set(water["pins"]) if pins.get(b) != water["pins"].get(b))
    ok(not moved, f"State testing stations were matched to other pins of {', '.join(moved[:6])}. Run node scripts/build_assistant_data.mjs and python3 scripts/build_water_stations.py")
    for b, ids in water["beaches"].items():
        ok(b in pins and all(str(i) in water["stations"] for i in ids), f"water-stations.json: {b} is no beach on the map, or a station of it is missing")
    text = (ROOT / "netlify/functions/data/card_points.mjs").read_text(encoding="utf-8")
    for island, v in json.loads(text[text.index("export default ") + 15:].rstrip().rstrip(";")).items():
        for b, (_, _, lat, lon) in v["b"].items():
            if b in pins:
                ok([lat, lon] == [round(x, 4) for x in pins[b]], f"the widget asks for wind and waves at an old pin of {b}. Run node scripts/build_embed_data.mjs and node scripts/build_card_points.mjs")
    pages = [p for t in ("today", "maui/today", "oahu/today", "big-island/today") for p in sorted((ROOT / t).glob("*.html")) if p.stem in pins]
    ok(len(pages) == 154, f"{len(pages)} beach pages, expected 154")
    for p in pages:
        # Three times its own: for search engines, for the reading and for the flood alerts. Once that of the beach it suggests instead.
        t = p.read_text(encoding="utf-8")
        near, link = re.search(r'"alt": \{[^}]*\}', t), re.search(r'<a class="alt"[^>]* href="[^"]*/([\w-]+)"', t)
        held = [(p.stem, *x) for x in re.findall(SPOT, t.replace(near[0], "") if near else t)]
        ok(len(held) == 3, f"{p.relative_to(ROOT)} holds its position {len(held)} times, expected 3")
        ok(not near or link, f"{p.relative_to(ROOT)} holds the position of another beach and has no link to one")
        held += [(link[1].replace("-", "_"), *x) for x in re.findall(SPOT, near[0])] if near and link else []
        ok(all([float(a), float(o)] == pins.get(b) for b, a, o in held),
           f"{p.relative_to(ROOT)} asks for its reading or tells search engines its position at an old pin. Run python3 scripts/sync_nws_copies.py")
    desk = node("scripts/build_dashboard_places.mjs", "--check")
    ok(desk.returncode == 0, (desk.stdout + desk.stderr).strip()[:300])

    for f in FAILS:
        print("FAIL", f)
    print(f"{'FAIL' if FAILS else 'PASS'} {RAN - len(FAILS)} of {RAN} checks")
    return 1 if FAILS else 0


if __name__ == "__main__":
    sys.exit(main())
