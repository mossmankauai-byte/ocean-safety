#!/usr/bin/env python3
"""The maps we draw ourselves, as SVG, from the records of the app.

danger    the picture of today/dangerous-beaches: the beaches of that page, and the two with a lifeguard
          that it names instead (assets/infographics/kauai-dangerous-beaches.png and .webp)
map       the beach map of an island, one sheet to print: every beach by shore, the lifeguard towers, the parks
          that are closed, and a code that opens the live map (<island>/beach-map.png, .webp and .pdf). In the PDF
          a tap on a name opens the page of that beach.
share     the picture that a link to that page shows (og/pages/<island>/beach-map.png)

This file says what stands on a map and where. scripts/draw_island_maps.mjs makes the picture files from it,
with the fonts of the site, and stops when two texts touch or one leaves the sheet. It notes in
scripts/data/island_maps.json which drawing each file was made from, so that scripts/test_island_maps.py can
tell when a record has changed and the file has not.

The names of a beach map stand in columns beside the island, each joined to its beach by a line. columns() says
which shore stands where. The script stops when a beach is missing, when two lines cross or when a line runs through
another beach's mark: then move a column, give a name a shorter form (SHORT) or another height (AS_IF).

After a change to a beach (its name, pin, lifeguard, closure or hazards): node scripts/draw_island_maps.mjs, then
python3 scripts/build_beach_map_pages.py for the pages around the sheets.

Usage: python3 scripts/island_maps.py    writes all drawings as JSON to standard output
"""
import hashlib
import html
import json
import math
import pathlib
import re
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
TEAL, CREAM, GOLD, INK, MUTE = "#0b485b", "#fdf2d6", "#e2a332", "#1c1c1c", "#5b6b6a"
RED, SEA, BROWN = "#a3301c", "#e3eff2", "#8a5c0a"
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


# ---- the beach map of an island: one sheet, US Letter lying down, 96 units an inch

NAME = {"kauai": "Kauaʻi", "maui": "Maui", "oahu": "Oʻahu", "hawaii": "Big Island"}
FOLDER = {"kauai": "kauai", "maui": "maui", "oahu": "oahu", "hawaii": "big-island"}
W, H = 1056, 816
PANEL = (24, 112, 1008, 636)
TOUCH = 4.6     # a line closer than this to the middle of a mark seems to end there
# names too long for a column
SHORT = {
    "ahihi_laperouse": "ʻĀhihi Kīnaʻu, La Pérouse Bay", "big_beach_makena": "Big Beach (Mākena)", "carlsmith": "Carlsmith (Four Mile)",
    "ehukai_pipeline": "ʻEhukai (Banzai Pipeline)", "haleiwa_alii": "Haleʻiwa Aliʻi", "hanakaoo": "Hanakaʻōʻō (Canoe Beach)", "honuapo": "Honuʻapo Bay",
    "kahekili_airport": "Kahekili (Airport Beach)", "kahului_harbor": "Kahului Harbor beaches", "kamakahonu": "Kamakahonu (Kailua Pier)",
    "kekaha_kai": "Kekaha Kai State Park", "kihei_cove_park": "Cove Park, Kalama Park", "kohanaiki": "Kohanaiki (Pine Trees)",
    "magic_island": "Magic Island Lagoon", "magic_sands": "Magic Sands (Laʻaloa)", "mahaiula": "Mahaiʻula Beach",
    "old_kona_airport": "Pawai Bay, Old Kona Airport", "papakolea": "Papakōlea Green Sand Beach", "pohoiki": "Pohoiki (Isaac Hale Park)",
    "slaughterhouse_mokuleia": "Mokuleʻia (Slaughterhouse)", "waialae_kahala": "Waiʻalae Beach Park", "waianapanapa": "Waiʻānapanapa black sand",
    "waikiki": "Waikīkī (Beach Center)", "whittington": "Whittington Beach Park",
}
# name, lat, lon, the side of its dot that the name stands on
TOWNS = {
    "kauai": [("Līhuʻe", 21.975, -159.368, "L"), ("Kapaʻa", 22.085, -159.33, "L"), ("Kīlauea", 22.205, -159.405, "L"),
              ("Kōloa", 21.906, -159.468, "L"), ("Waimea", 21.968, -159.668, "R")],
    "maui": [("Kahului", 20.878, -156.468, "L"), ("Lahaina", 20.8783, -156.672, "R"), ("Kīhei", 20.7644, -156.43, "R"),
             ("Hāna", 20.758, -156.0, "L")],
    "oahu": [("Honolulu", 21.315, -157.85, "R"), ("Wahiawā", 21.503, -158.024, "R"), ("Kailua", 21.392, -157.75, "L"),
             ("Kapolei", 21.335, -158.06, "R"), ("Waiʻanae", 21.445, -158.17, "R"), ("Lāʻie", 21.645, -157.935, "L")],
    "hawaii": [("Hilo", 19.70, -155.09, "L"), ("Kailua-Kona", 19.64, -155.965, "R"), ("Waimea", 20.02, -155.67, "R"),
               ("Nāʻālehu", 19.075, -155.6, "L"), ("Pāhoa", 19.495, -154.945, "L")],
}
# the summits that people know the island by
PEAKS = {"maui": [("Haleakalā", 20.7097, -156.2533)],
         "hawaii": [("Mauna Kea", 19.8207, -155.4681), ("Mauna Loa", 19.4756, -155.608), ("Kīlauea", 19.421, -155.287)]}
BOX = {"kauai": (268, 160, 520, 540), "maui": (300, 175, 520, 352), "oahu": (270, 126, 530, 470), "hawaii": (262, 128, 540, 604)}
# Magic Island is not in the outline: a man made peninsula beside Ala Moana Beach Park, drawn by eye
MAGIC_ISLAND = [(-157.8492, 21.2912), (-157.8488, 21.2868), (-157.8480, 21.2824), (-157.8457, 21.2817), (-157.8440, 21.2832),
                (-157.8430, 21.2866), (-157.8425, 21.2895)]
# A beach whose name has to stand higher in its column than its latitude says, so that its line runs past the others
AS_IF = {"dt_fleming": 21.008}
# Beaches too close together for the scale of their island stand on a closer map on the same sheet. `north`, `west`
# and `south` are its edges; the east one follows from the shape of `box`.
CLOSER = {
    "oahu": {"title": "Waikīkī, closer", "coast": "waikiki", "more": [MAGIC_ISLAND], "north": 21.2945, "west": -157.8555, "south": 21.2505,
             "box": (434, 612, 158, 126), "pitch": 21.5,
             "L": ["ala_moana", "magic_island", "duke_kahanamoku", "fort_derussy", "grays_beach"],
             "R": ["waikiki", "kuhio_beach", "queens_surf", "kaimana", "diamond_head_beach"]},
    "maui": {"title": "Kīhei to Mākena, closer", "coast": "kihei", "more": [], "north": 20.737, "west": -156.478, "south": 20.624,
             "box": (780, 508, 112, 232), "pitch": 17,
             "L": ["kihei_cove_park", "charley_young", "kamaole_i", "kamaole_ii", "kamaole_iii", "keawakapu", "mokapu_ulua", "wailea", "polo",
                   "palauea_white_rock", "makena_landing", "maluaka", "little_beach_puu_olai", "big_beach_makena"], "R": []},
}


def columns(island):
    """the columns of names: (side of the marks that the names stand on, x of the marks, top, bottom, height of a line,
    [(shore, its beaches)]). Names without a heading stand on the land beside their beach."""
    def on(side, west=-180, east=0, but=()):
        return [b for b in BEACHES.values() if b["island"] == island and b["side"] == side and west <= b["lon"] < east and b["id"] not in but]
    ids = lambda *names: [BEACHES[i] for i in names]
    if island == "kauai":
        bays = ("hanalei", "lumahai", "wainiha")
        return [("L", 420, 122, 300, 20, [("North Shore", on("North Shore", east=-159.47, but=bays))]),
                ("L", 236, 300, 738, 21, [("West Side", on("West Side")), ("South Shore", on("South Shore", east=-159.47))]),
                ("R", 588, 270, 340, 20, [("", ids(*bays))]),
                ("R", 820, 122, 738, 21, [("North Shore", on("North Shore", west=-159.47)), ("East Side", on("East Side")),
                                          ("South Shore", on("South Shore", west=-159.47))])]
    if island == "maui":
        closer = CLOSER["maui"]["L"]
        return [("L", 252, 116, 580, 18.6, [("West Maui", on("West Maui")), ("South Maui", on("South Maui", but=closer))]),
                ("R", 834, 116, 500, 20, [("North Shore", on("North Shore")), ("East Maui and Hāna", on("East/Hāna"))])]
    if island == "oahu":
        town, cove = ("haleiwa_beach_park", "haleiwa_alii"), ("kuilima_cove",)
        return [("L", 330, 116, 275, 19, [("North Shore", on("North Shore", but=town + cove))]), ("R", 560, 116, 200, 20, [("", ids(*cove))]),
                ("L", 230, 292, 738, 21, [("Leeward", on("Leeward"))]),
                ("R", 440, 240, 320, 20, [("", ids(*town))]),
                ("R", 828, 116, 738, 21, [("Windward", on("Windward")),
                                          ("South Shore", on("South Shore", but=CLOSER["oahu"]["L"] + CLOSER["oahu"]["R"]))])]
    north = ("kukio_kikaua", "kua_bay", "makalawena", "kekaha_kai", "mahaiula")
    return [("L", 236, 116, 738, 20, [("Kohala", on("Kohala", but=("pololu",))), ("Kona", on("Kona", but=north))]),
            ("R", 340, 312, 396, 18.5, [("", ids(*north))]),
            ("R", 470, 116, 220, 21, [("Kohala", ids("pololu"))]),
            ("R", 822, 220, 560, 21, [("Hilo and Puna", on("Hilo/Puna"))]),
            ("R", 640, 590, 734, 20, [("Kaʻū", on("Kaʻū"))])]


def spread(want, gaps, top, bottom):
    """places as close as possible to `want`, each at least its gap below the one before, between top and bottom"""
    off, blocks = [0.0], []
    for g in gaps[1:]:
        off.append(off[-1] + g)
    if top + off[-1] > bottom + .5:
        sys.exit(f"a column needs {off[-1]:.0f} units and has {bottom - top:.0f}")
    for w, o in zip(want, off):
        blocks.append([min(max(w - o, top), bottom - off[-1]), 1])
        while len(blocks) > 1 and blocks[-2][0] > blocks[-1][0]:
            (a, n), (b, m) = blocks.pop(), blocks.pop()
            blocks.append([(a * n + b * m) / (n + m), n + m])
    return [v + o for v, o in zip([v for v, n in blocks for _ in range(n)], off)]


def cross(a, b, c, d):
    turn = lambda p, q, r: (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0])
    return turn(a, b, c) * turn(a, b, d) < 0 and turn(c, d, a) * turn(c, d, b) < 0


def reach(a, b, r=TOUCH):
    """where the line from a to b meets the mark around b: what happens under a mark is not seen"""
    d = math.dist(a, b)
    return a if d <= r else (b[0] - (b[0] - a[0]) * r / d, b[1] - (b[1] - a[1]) * r / d)


def away(a, b, p):
    """how far the point p is from the line between a and b"""
    dx, dy = b[0] - a[0], b[1] - a[1]
    t = min(1, max(0, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy or 1)))
    return math.dist(p, (a[0] + t * dx, a[1] + t * dy))


def rough(b):
    """among the hazards of our map, or marked there as no place to swim"""
    return b["hazard_only"] or "no swimming" in (b["caution"] or "")


def some_days(b):
    """a lifeguard tower that is not always staffed: weekends, holidays or part of the year, or the sources differ"""
    return b["lifeguard"] == "seasonal_active" and not b.get("park_closed")


def mark(b, x, y, r=4.4):
    """filled: a lifeguard tower. Half filled: one that is not always staffed. A ring: none. Grey: the park is closed."""
    if b.get("park_closed"):
        return f'<circle cx="{x:.1f}" cy="{y:.1f}" r="{r - .4:g}" fill="#fff" stroke="{MUTE}" stroke-width="1.5"/>'
    if b["lifeguard"] == "full_time":
        return f'<circle cx="{x:.1f}" cy="{y:.1f}" r="{r:g}" fill="{TEAL}" stroke="#fff" stroke-width="1"/>'
    half = f'<path d="M{x:.1f} {y - r + .4:.1f}a{r - .4:g} {r - .4:g} 0 0 0 0 {2 * r - .8:g}z" fill="{TEAL}"/>' if some_days(b) else ""
    return f'<circle cx="{x:.1f}" cy="{y:.1f}" r="{r - .4:g}" fill="#fff" stroke="{TEAL}" stroke-width="1.5"/>{half}'


def column(at, side, x, top, bottom, pitch, shores, seen, lines, marks, names):
    """one column of names, north to south, each as close to the height of its beach as the others let it. `seen` holds
    the places of all marks on this map. A shore with a line that runs through a mark moves up or down until none does."""
    order, heads, shore_of = [], {}, []
    for n, (shore, beaches) in enumerate(shores):
        if shore:
            heads[len(order)] = shore
        order += sorted(((b, at(b["lat"], b["lon"])) for b in beaches), key=lambda r: -AS_IF.get(r[0]["id"], r[0]["lat"]))
        shore_of += [n] * len(beaches)
    room = pitch * 1.25
    gaps = [pitch + room * (i in heads) for i in range(len(order))]

    def placed(moved):
        rows = list(order)
        ys = spread([place[1] + moved[n] for (_, place), n in zip(rows, shore_of)], gaps, top + room * (0 in heads), bottom)
        line = lambda i: ((x, ys[i]), reach((x, ys[i]), rows[i][1]))
        for _ in range(200):    # two lines of one shore that cross: their names change places
            pair = next(((i, j) for j in range(len(rows)) for i in range(j) if shore_of[i] == shore_of[j] and cross(*line(i), *line(j))), None)
            if not pair:
                break
            rows[pair[0]], rows[pair[1]] = rows[pair[1]], rows[pair[0]]
        hit = {shore_of[i] for i, (_, place) in enumerate(rows) if any(math.dist(place, m) > 2 * TOUCH and away((x, ys[i]), place, m) < TOUCH for m in seen)}
        return rows, ys, hit

    moved = [0] * len(shores)
    rows, ys, hit = placed(moved)
    for n in sorted(hit):
        for step in sorted(range(-120, 121, 2), key=abs):
            other = placed([step if i == n else m for i, m in enumerate(moved)])
            if n not in other[2]:
                moved[n], (rows, ys, _) = step, other
                break
    tx, anchor = (x - 9, "end") if side == "L" else (x + 9, "start")
    for i, ((b, place), y) in enumerate(zip(rows, ys)):
        if i in heads:
            names.append(text(tx, round(y - pitch * 1.12 + 4, 1), 14.5, heads[i], BROWN, 600, anchor, HEAD))
        lines.append(((x, y), place, b["name"]))
        marks += [mark(b, *place), mark(b, x, y)]
        tail = ""
        if b.get("park_closed"):
            tail = f'<tspan fill="{MUTE}"> (park closed)</tspan>'
        elif rough(b):
            tail = f'<tspan fill="{RED}" font-weight="700"> !</tspan>'
        name = text(tx, round(y + 4.3, 1), 12.6, SHORT.get(b["id"], b["name"]), INK, 500, anchor, more=f' data-href="{e(b["page"])}"')
        names.append(name.replace("</text>", tail + "</text>"))


def closer(island, at, lines, marks, names):
    """the closer map of an island that has one, and the frame on the island that shows where it is"""
    c = CLOSER[island]
    x, y, w, h = c["box"]
    s = h / (c["north"] - c["south"])
    k = math.cos(math.radians((c["north"] + c["south"]) / 2))
    near = lambda lat, lon: (x + (lon - c["west"]) * k * s, y + (c["north"] - lat) * s)
    shape = "".join('<path d="M' + "L".join("%.1f %.1f" % near(lat, lon) for lon, lat in ring)
                    + f'Z" fill="{CREAM}" stroke="{TEAL}" stroke-width="1.2" stroke-linejoin="round"/>' for ring in [*c["more"], OUTLINES[c["coast"]]])
    a, b = at(c["north"], c["west"]), at(c["south"], c["west"] + w / (k * s))
    frame = lambda x, y, w, h, r: f'<rect x="{x:.1f}" y="{y:.1f}" width="{w:.1f}" height="{h:.1f}" rx="{r}" fill="none" stroke="{BROWN}" stroke-width="1.2"/>'
    names.append(text(x + w / 2, y - 7, 14.5, c["title"], BROWN, 600, "middle", HEAD))
    seen = [near(BEACHES[i]["lat"], BEACHES[i]["lon"]) for i in c["L"] + c["R"]]
    for i in c["L"] + c["R"]:
        marks.append(mark(BEACHES[i], *at(BEACHES[i]["lat"], BEACHES[i]["lon"]), 2.6))
    for side, edge in (("L", x - 14), ("R", x + w + 14)):
        if c[side]:
            column(near, side, edge, y + 6, y + h - 4, c["pitch"], [("", [BEACHES[i] for i in c[side]])], seen, lines, marks, names)
    return (f'<clipPath id="near"><rect x="{x}" y="{y}" width="{w}" height="{h}" rx="8"/></clipPath>'
            f'<g clip-path="url(#near)"><rect x="{x}" y="{y}" width="{w}" height="{h}" fill="{SEA}"/>{shape}</g>'
            + frame(x, y, w, h, 8) + frame(a[0], a[1], b[0] - a[0], b[1] - a[1], 3))


def beach_map(island, made):
    at, out = project(island, *BOX[island]), []
    mine = [b for b in BEACHES.values() if b["island"] == island]
    guarded = [b for b in mine if b["lifeguard"] != "none" and not b.get("park_closed")]
    out.append(f'<rect width="{W}" height="{H}" fill="#fff"/><rect x="{PANEL[0]}" y="{PANEL[1]}" width="{PANEL[2]}" height="{PANEL[3]}" rx="14" fill="{SEA}"/>')
    out.append(land(island, at, 1.3))
    lines, marks, names = [], [], []
    seen = [at(b["lat"], b["lon"]) for b in mine]
    for c in columns(island):
        column(at, *c, seen, lines, marks, names)
    if island in CLOSER:
        out.append(closer(island, at, lines, marks, names))
    if sorted(name for *_, name in lines) != sorted(b["name"] for b in mine):
        sys.exit(f"{island}: {len(lines)} names on the sheet, {len(mine)} beaches in the records")
    for i, (a, b, name) in enumerate(lines):
        for c, d, other in lines[:i]:
            if cross(a, reach(a, b), c, reach(c, d)):
                sys.exit(f"{island}: the lines of {name} and {other} cross")
        for c, d, other in lines:
            if math.dist(b, d) > 2 * TOUCH and away(a, b, d) < TOUCH:
                sys.exit(f"{island}: the line of {name} runs through the mark of {other}")
    out.append(f'<g stroke="{TEAL}" stroke-width=".7" stroke-opacity=".55">' + "".join(
        f'<line x1="{a[0]:.1f}" y1="{a[1]:.1f}" x2="{b[0]:.1f}" y2="{b[1]:.1f}"/>' for a, b, _ in lines) + "</g>")
    for name, lat, lon, side in TOWNS[island]:
        x, y = at(lat, lon)
        out.append(f'<rect x="{x - 2:.1f}" y="{y - 2:.1f}" width="4" height="4" fill="{INK}"/>'
                   + text(round(x + (-6 if side == "L" else 6), 1), round(y + 4, 1), 12, name, INK, 700, "end" if side == "L" else "start"))
    for name, lat, lon in PEAKS.get(island, []):
        x, y = at(lat, lon)
        out.append(f'<path d="M{x:.1f} {y - 4:.1f}l4.2 7h-8.4z" fill="{MUTE}"/>' + text(round(x + 8, 1), round(y + 4, 1), 12, name, MUTE))
    out += marks + names
    out.append(text(36, 64, 42, f"{NAME[island]} beach map", TEAL, 600, family=HEAD))
    whole = "Hawaiʻi Island: " if island == "hawaii" else ""
    out.append(text(37, 92, 15.5, f"{whole}{len(mine)} beaches by shore. {len(guarded)} have a lifeguard tower."))
    out.append(code(island, 938, 19, 82))
    out.append(text(922, 46, 15.5, "Scan for today", TEAL, 700, "end") + text(922, 66, 13, "Surf, alerts, closures and lifeguard hours", INK, 500, "end")
               + text(922, 84, 13, "change. This sheet does not.", INK, 500, "end"))
    y = 772
    out.append(mark(next(b for b in guarded if not some_days(b)), 41, y - 4.5, 5) + text(52, y, 13, "Lifeguard tower"))
    some = [b for b in guarded if some_days(b)]
    if some:
        out.append(mark(some[0], 163, y - 4.5, 5) + text(174, y, 13, "Not always staffed"))
    dx = 136 if some else 0
    out.append(f'<circle cx="{167 + dx}" cy="{y - 4.5}" r="4.6" fill="#fff" stroke="{TEAL}" stroke-width="1.5"/>' + text(178 + dx, y, 13, "No lifeguard"))
    out.append(text(272 + dx, y, 15, "!", RED, 700) + text(282 + dx, y, 13, "Strong currents, hard shorebreak or a rough way in. Any beach can turn rough."))
    out.append(scale_bar(at, island, y))
    out.append(text(36, 796, 11.5, f"Made {made}. The newest one is at oceansafety.app/{FOLDER[island]}/beach-map, free to print and share.", MUTE))
    out.append(text(1020, 796, 11.5, "Coastline: Hawaiʻi Statewide GIS Program", MUTE, anchor="end"))
    return svg(W, H, out)


def share(island):
    """the picture that a link to the page of the sheet shows: the island and its beaches, without their names"""
    at = project(island, 560, 44, 596, 542)
    mine = [b for b in BEACHES.values() if b["island"] == island]
    guarded = [b for b in mine if b["lifeguard"] != "none" and not b.get("park_closed")]
    out = [f'<rect width="1200" height="630" fill="{SEA}"/>', land(island, at, 2.5)]
    for b in sorted(mine, key=lambda b: b in guarded):
        x, y = at(b["lat"], b["lon"])
        out.append(mark({**b, "lifeguard": "full_time"} if b in guarded else b, x, y, 9))        # no legend here for a half filled mark
    out += [text(60, 178, 84, NAME[island], TEAL, 600, family=HEAD), text(60, 268, 84, "beach map", TEAL, 600, family=HEAD),
            text(62, 342, 34, f"{len(mine)} beaches by shore"), mark({**guarded[0], "lifeguard": "full_time"}, 73, 383, 11), text(94, 394, 34, f"{len(guarded)} with a lifeguard tower"),
            text(62, 446, 34, "Free to print", BROWN, 700), text(62, 570, 30, "oceansafety.app", TEAL, 700)]
    return svg(1200, 630, out)


def code(island, x, y, side):
    """The QR code of the live map on this island, `side` units wide. Nobody can scan the screen they are looking at,
    so in the PDF it is a link as well."""
    c = read("scripts/data/map_codes.json")[island]
    n = c["size"]
    path = []
    for i, row in enumerate(c["rows"]):
        for m in re.finditer("1+", format(int(row, 16), f"0{n}b")):
            wide = m.end() - m.start()
            path.append(f"M{m.start()} {i}h{wide}v1h-{wide}z")
    return (f'<g data-href="https://oceansafety.app/?island={island}" data-say="Open the live map" transform="translate({x} {y}) scale({side / n:.5f})">'
            f'<path d="{"".join(path)}" fill="#000" shape-rendering="crispEdges"/></g>')


def scale_bar(at, island, y):
    """five or ten miles, as long as they are on this sheet"""
    lat = OUTLINES[island][0][0][1]
    mile = (at(lat, -156)[0] - at(lat, -157)[0]) / (69.172 * math.cos(math.radians(lat)))
    n = 10 if mile * 10 < 130 else 5
    x = 1020 - n * mile
    return (f'<path d="M{x:.1f} {y - 9}v5h{n * mile:.1f}v-5" fill="none" stroke="{INK}" stroke-width="1.2"/>'
            + text(round(x - 6, 1), y, 12, f"{n} miles", INK, 500, "end"))


def svg(w, h, parts):
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w} {h}" width="{w}" height="{h}">' + "".join(parts) + "</svg>"


def drawings(made="{made}"):
    """every drawing: its files, how many pixels each unit of the drawing gets, and the drawing"""
    out = {"danger-kauai": {"svg": danger(), "width": 1200, "height": 630, "files": {
        "assets/infographics/kauai-dangerous-beaches.png": 1, "assets/infographics/kauai-dangerous-beaches.webp": 1}}}
    for island, folder in FOLDER.items():
        out[f"map-{island}"] = {"svg": beach_map(island, made), "width": W, "height": H, "title": f"{NAME[island]} beach map, OceanSafe", "panel": PANEL, "files": {
            f"{folder}/beach-map.png": 2, f"{folder}/beach-map.webp": 1.5, f"{folder}/beach-map.pdf": 1}}
        out[f"share-{island}"] = {"svg": share(island), "width": 1200, "height": 630, "files": {f"og/pages/{folder}/beach-map.png": 1}}
    return out


def stamp(drawing):
    return hashlib.sha256(drawing["svg"].encode("utf-8")).hexdigest()[:16]


if __name__ == "__main__":
    print(json.dumps({k: {**v, "stamp": stamp(v)} for k, v in drawings().items()}, ensure_ascii=False))
