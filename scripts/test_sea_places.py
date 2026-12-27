#!/usr/bin/env python3
"""A trail or an activity by the sea carries its shore, so its card names a surf alert there.

Why: until Dec 27 2026 only a beach did. On a day with a High Surf Warning the card of the Kalalau Trail or of Kaʻena Point
said nothing about it, "Best trails now" offered both, and 26 beaches have a second card on the Family tab ("ideal for
toddlers", "one of the calmest keiki wading spots") that never named the alert the beach's own card opened with.

A record has one of two fields. sea: the shores it lies on or its path runs along, each as [the public forecast zone, the way
the shore faces in degrees]. beach_id: the place is one of our beaches. index.html reads both in nwsPlace().

- the fields are well formed: a zone of that island, 0 to 359 degrees, a beach of that island at most a mile away,
- a path that comes within 100 m of the sea and starts, ends or dips under 60 feet has one (data/trail-lines.js against the
  land outlines in culture/ahupuaa/),
- so has a place within 150 m of the sea or 300 m of one of our beaches, and one whose words speak of waves on a shore,
- or it stands in OUT with the reason why waves do not reach it.

To find the zone: api.weather.gov/zones?type=public&point=<lat>,<lon>. The way a shore faces is read on a map, as for a beach.

Run: python3 scripts/test_sea_places.py
"""
import collections
import json
import math
import pathlib
import re
import subprocess
import sys

from test_pins import FAILS, km, ok, on_land, outlines

ROOT = pathlib.Path(__file__).resolve().parent.parent
READ = r"""
const fs=require('fs'),vm=require('vm');const stub=new Proxy({},{get:()=>()=>()=>false});const out={};
for(const k of ['maui','oahu','hawaii']){const c={window:{ISLANDS:{[k]:{}}},RULES:stub};c.window.RULES=stub;c.ISLANDS=c.window.ISLANDS;vm.createContext(c);
  vm.runInContext(fs.readFileSync(`data/${k}.js`,'utf8'),c);const d=c.ISLANDS[k].data;out[k]={beaches:d.beaches,hikes:d.hikes,acts:d.acts}}
const ix=fs.readFileSync('index.html','utf8');
const grab=n=>{const i=ix.indexOf(`let ${n}=[`),j=ix.indexOf('\n];',i)+2;return vm.runInNewContext('('+ix.slice(i+n.length+5,j)+')')};
out.kauai={beaches:grab('B'),hikes:grab('HIKES'),acts:grab('ACTS')};
const w={};new Function('window',fs.readFileSync('data/trail-lines.js','utf8'))(w);
const zones=vm.runInNewContext('('+/const BEACH_NWS_ZONE=(\{[^}]*\})/.exec(ix)[1]+')');
process.stdout.write(JSON.stringify({records:out,lines:w.OS_TRAIL_LINES.lines,zones}));
"""
WAVES = re.compile(r"\bcoastal|\bshoreline|\bblowhole|\bcrashing|\btide ?pool|\bseaside|\boceanfront|\bpeninsula|\bbeachfront|\blava shelf|\bsea cliff|\bsurf\b|\bwaves\b|\bcurrents\b", re.I)
# Near the sea or about it, and out of reach of the waves.
OUT = {
    # up on a cliff or a ridge
    "kilauea_lighthouse": "on a cliff about 180 feet up", "makapuu_lighthouse": "a paved road high above the sea", "ohai_loop": "a loop on a headland about 200 feet up",
    "lahaina_pali_west": "starts across the highway and climbs the ridge", "honomanu_jaw_view": "a garden that only looks out to the sea",
    "waipio_valley_lookout": "the lookout, on the rim of the valley", "hi_pololu_lookout": "the lookout. The path down to the beach has a card of its own, pololu_valley",
    "hi_puukohola_heiau": "the temple on its hill",
    # behind a road, a wall or a beach
    "hanapepe_salt_ponds": "seen from the road behind Salt Pond Beach", "wailua_heiau": "sites along the river road", "kalama_park": "a lawn behind a sea wall, and the card says to stay on it",
    "maui_ocean_center": "an aquarium behind the harbor", "waikiki_aquarium": "a building", "honolulu_zoo": "across the avenue from the beach", "pearl_harbor": "inside the harbor",
    "maui_nui_garden": "a garden in town", "hi_hulihee_palace": "a house behind a sea wall", "hi_mokuaikaua_church": "a church in town",
    "hi_pacific_tsunami_museum": "a museum in town", "hi_mokupapapa_center": "a museum in town",
    "paia_town": "a town", "haleiwa_town": "a town", "hanalei_town": "a town",
    "wailua_nui_luau": "a dinner on a hotel lawn", "luau_ka_hikina": "a dinner on a hotel lawn", "aulii_luau": "a dinner on a hotel lawn",
}


def coast(land):
    """The edges of the outlines that look like the shore, in cells of 0.003 degrees. sides() makes sure."""
    n = collections.Counter()
    for *_, ring in land:
        p = [(round(c[0], 5), round(c[1], 5)) for c in ring]
        n.update((min(a, b), max(a, b)) for a, b in zip(p, p[1:]) if a != b)
    cells = collections.defaultdict(list)
    for e in (e for e, c in n.items() if c == 1):
        x, y = sorted(p[0] // .003 for p in e), sorted(p[1] // .003 for p in e)
        for i in range(int(x[0]) - 1, int(x[1]) + 2):
            for j in range(int(y[0]) - 1, int(y[1]) + 2):
                cells[i, j].append(e)
    return cells


def sides(land, edge, known):
    """True when one side of an edge is water. Two land divisions that do not quite meet leave an edge too, with land on both sides."""
    if edge not in known:
        (ax, ay), (bx, by) = edge
        k = math.cos(math.radians(ay))
        dx, dy = (bx - ax) * k, by - ay
        r = 150 / 111320 / (math.hypot(dx, dy) or 1)
        mx, my = (ax + bx) / 2, (ay + by) / 2
        known[edge] = not all(on_land(land, my + s * dx * r, mx - s * dy * r / k) for s in (1, -1))
    return known[edge]


def meters(lat, lon, edge):
    k = math.cos(math.radians(lat))
    (ax, ay), (bx, by) = (((x - lon) * 111320 * k, (y - lat) * 110570) for x, y in edge)
    dx, dy = bx - ax, by - ay
    q = dx * dx + dy * dy
    t = max(0, min(1, -(ax * dx + ay * dy) / q)) if q else 0
    return math.hypot(ax + t * dx, ay + t * dy)


def main():
    data = json.loads(subprocess.run(["node", "-e", READ], capture_output=True, text=True, cwd=ROOT, check=True).stdout)
    left, count = dict(OUT), collections.Counter()
    for island, d in data["records"].items():
        land = outlines(island)
        cells, known = coast(land), {}
        beaches = {b["id"]: b for b in d["beaches"]}
        zones = {data["zones"][b] for b in beaches if b in data["zones"]}

        def shore(lat, lon, far):
            """meters to the sea, far when it is not nearer than that"""
            near = sorted((m, e) for e in cells.get((int(lon // .003), int(lat // .003)), ()) if (m := meters(lat, lon, e)) < far)
            return next((m for m, e in near if sides(land, e, known)), far)

        for kind in ("hikes", "acts"):
            for r in d[kind]:
                who, spot = f"{island} {kind} {r['id']}", (r["lat"], r["lon"])
                has = bool(r.get("sea") or r.get("beach_id"))
                ok(not (r.get("sea") and r.get("beach_id")), f"{who}: sea and beach_id, one is enough")
                for z in r.get("sea") or []:
                    ok(len(z) == 2 and z[0] in zones and isinstance(z[1], (int, float)) and 0 <= z[1] < 360, f"{who}: sea {z} is not [a zone of {island}, 0 to 359]")
                if r.get("beach_id"):
                    b = beaches.get(r["beach_id"])
                    ok(b and km(spot, (b["lat"], b["lon"])) < 1.6, f"{who}: beach_id {r['beach_id']!r} is no beach of {island} within a mile")
                why = []
                line = data["lines"].get(f"{island}/{r['id']}") if kind == "hikes" else None
                if line and min(line.get("e") or [0]) < 60:
                    pts = [(a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n) for g in line["g"] for a, b in zip(g, g[1:])
                           for n in [max(1, int(km(a, b) * 1000 / 40))] for i in range(n)]
                    near = min(shore(*p, 100) for p in pts)
                    if near < 100:
                        why.append(f"its path comes within {near:.0f} m of the sea")
                elif not line:
                    if (m := shore(*spot, 150)) < 150:
                        why.append(f"it is {m:.0f} m from the sea")
                    m, b = min((km(spot, (b["lat"], b["lon"])) * 1000, b["id"]) for b in beaches.values())
                    if m < 300:
                        why.append(f"it is {m:.0f} m from {b}")
                if (m := WAVES.search(" ".join(str(r.get(f) or "") for f in ("name", "tip", "warning")))):
                    why.append(f"its card says {m[0]!r}")
                count["by the sea" if has else "elsewhere"] += 1
                ok(has or not why or r["id"] in OUT, f"{who}: {', '.join(why)}, and the record has no sea and no beach_id. Give it one, or a reason in OUT")
                if r["id"] in left:
                    ok(why and not has, f"{who}: stands in OUT, and {'has its shore on the record' if has else 'nothing asks for it any more'}")
                    left.pop(r["id"])
    ok(not left, f"OUT names records that are gone: {', '.join(left)}")
    for f in FAILS:
        print("FAIL", f)
    print(f"{'FAIL' if FAILS else 'PASS'} {count['by the sea']} trails and activities by the sea, {count['elsewhere']} elsewhere, {len(OUT)} of them with a reason")
    return 1 if FAILS else 0


if __name__ == "__main__":
    sys.exit(main())
