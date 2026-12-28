#!/usr/bin/env python3
"""What does the sun go down into, seen from a given beach, and on which days of the year?

The sunset moves along the horizon through the year, from about 25 degrees south of west in December to 25 degrees
north of west in June. So a beach that sees the sun drop into the water in January can see it go behind a ridge in
July, or behind the next island. This works it out from two things:
  * the outline of the beach's own island (the State's land divisions, culture/ahupuaa/): stand at the water's edge
    every 25 m along the beach, look toward the sunset, and count the spots from which no land is in the way. One spot
    alone is not enough: the curve of a beach hides the sun from one end of it. A day counts for a beach when at least
    half of the spots see the sun reach the water.
  * the height of the islands on the horizon (scripts/data/neighbor_heights.json, from the USGS elevation model):
    Niʻihau and Lehua from Kauaʻi, and Lānaʻi, Molokaʻi, Kahoʻolawe and Molokini from Maui, with the curve of the earth.
    From Oʻahu only the last few meters of Kauaʻi would show, and west of Hawaiʻi Island there is nothing. An island
    counts from .15 degrees above the sea, a third of the width of the sun.
Trees and buildings are not in it, and neither are clouds.

--write puts the days for every beach on the map in scripts/data/sunset_dates.json, with the pin they were worked out
from. scripts/build_best_pages.py (the sunset list of each island) and sun_qa in scripts/build_today_pages.py (the
question on each beach page) read that file, and scripts/test_sunset.py fails when a pin has moved since.
scripts/sunrise_months.py does the same for the sunrise. Both have the names that those two builders ask for: WORD, DOES, NEVER,
SHUT, load, clock, ends, into, about, gate, closed, shut_out, guards, elsewhere, all_dates.

Run: python3 scripts/sunset_months.py [kauai|maui|oahu|hawaii ...]    print the days
     python3 scripts/sunset_months.py --write                         write them for all four islands
"""
import datetime
import functools
import json
import math
import multiprocessing
import pathlib
import re
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
DATA = ROOT / "scripts/data/sunset_dates.json"
ISLANDS = ("kauai", "maui", "oahu", "hawaii")
MONTHS = "Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec".split()
REACH = 250       # meters along the beach on each side of its pin
STEP = 25
NEAR = 60         # meters: rocks and sand right beside you do not hide a sunset
FAR = 70_000      # meters: past the far end of any of these islands
LOOK = [240 + k / 2 for k in range(121)]      # every direction the sun can set in from Hawaiʻi, and some to spare
SIDE = math.tan(math.radians(30))             # how fast that view widens on each side of due west
HORIZON = {"kauai": ("niihau", "lehua"), "maui": ("lanai", "molokai", "kahoolawe", "molokini")}
EARTH = 6_371_000 * 7 / 6                     # meters: the radius of the earth, with the usual bend of light in air
EYE = 2           # meters above the water
OVER = .15        # degrees above the sea horizon from which an island hides the sun
SHORT = 10        # days: a shorter run is left out of the words
WORD, DOES = "sunset", "goes down over the water"
NAMES = {"lanai": "Lānaʻi", "molokai": "Molokaʻi", "kahoolawe": "Kahoʻolawe", "molokini": "Molokini", "niihau": "Niʻihau",
         "lehua": "Lehua", "land": "the land"}


def rings(island):
    """the outline of an island: [[(lon, lat), ...], ...]"""
    out = []
    for f in json.loads((ROOT / f"culture/ahupuaa/{island}.geojson").read_text(encoding="utf-8"))["features"]:
        g = f["geometry"]
        out += [[c[:2] for c in poly[0]] for poly in ([g["coordinates"]] if g["type"] == "Polygon" else g["coordinates"])]
    return out


def pins(island):
    """{beach id: (lat, lon)} from the map's own records"""
    data = json.loads((ROOT / "netlify/functions/data/beaches.json").read_text(encoding="utf-8"))
    return {b["id"]: (b["lat"], b["lon"]) for b in data["beaches"] if b["island"] == island}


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


def west_side(land):
    """the pieces of shore that can stand between a spot near (0, 0) and the sunset: [(x1, y1, x2, y2), ...]"""
    out, m = [], 1.2 * REACH
    for ring in land:
        px, py = ring[-1]
        for qx, qy in ring:
            if not ((px > m and qx > m) or (py + SIDE * px > m and qy + SIDE * qx > m) or (py - SIDE * px < -m and qy - SIDE * qx < -m)):
                out.append((px, py, qx, qy))
            px, py = qx, qy
    return out


def hidden(shore, x0, y0):
    """for each direction in LOOK: does the island itself stand between this spot and the horizon"""
    out = [False] * len(LOOK)
    for px, py, qx, qy in shore:
        px, py, qx, qy = px - x0, py - y0, qx - x0, qy - y0
        if (px > 0 and qx > 0) or (py + SIDE * px > 0 and qy + SIDE * qx > 0) or (py - SIDE * px < 0 and qy - SIDE * qx < 0):
            continue
        if px < 0 and qx < 0:            # the directions between its two ends, and one more on each side
            a, b = sorted(2 * (30 + math.degrees(math.atan2(y, -x))) for x, y in ((px, py), (qx, qy)))
            look = range(max(0, math.floor(a)), min(len(LOOK) - 1, math.ceil(b)) + 1)
        else:
            look = range(len(LOOK))
        ex, ey = qx - px, qy - py
        for k in look:
            if not out[k]:
                dx, dy = VIEW[k]
                den = dx * ey - dy * ex
                out[k] = abs(den) > 1e-9 and 0 <= (px * dy - py * dx) / den <= 1 and NEAR < (px * ey - py * ex) / den < FAR
    return out


# When the park closes, by its own agency: State Parks at dlnr.hawaii.gov (Hāʻena, Mākena, Kaʻena Point, Kekaha Kai, Kīholo, Hāpuna) and
# Hawaiʻi County (Kohanaiki), read December 26 2026 through web search. Minutes after midnight, and the season with an hour of its own
# (April 1 to Labor Day at Hāʻena, May to July at Mākena). At Kekaha Kai the gates are locked half an hour after the hour given here.
GATES = {
    ("kauai", "kee"): ("Hāʻena State Park", 18 * 60 + 45, (19 * 60 + 45, 91, 249, "from April 1 to Labor Day")),
    ("maui", "big_beach_makena"): ("Mākena State Park", 19 * 60, (19 * 60 + 45, 121, 212, "from May to July")),
    ("maui", "little_beach_puu_olai"): ("On weekdays Little Beach", 19 * 60, (19 * 60 + 45, 121, 212, "from May to July")),
    ("oahu", "yokohama_bay"): ("The park", 19 * 60, None),
    **{("hawaii", b): ("The State park", 18 * 60 + 30, None) for b in ("kua_bay", "mahaiula", "kekaha_kai", "makalawena")},
    ("hawaii", "kiholo"): ("The State park", 19 * 60, None),
    ("hawaii", "hapuna"): ("The State park", 19 * 60 + 30, None),
    ("hawaii", "kohanaiki"): ("The County park", 21 * 60, None),
}
# What a visitor has to do before the day to be let in.
BOOK = {("kauai", "kee"): "Visitors from out of state need a reservation from gohaena.com to go in at Keʻe."}
SHUT = "the park closes before sunset"
HIDDEN = "The sun sets {}, and is gone earlier here, behind the land."
# Never offered as a sunset spot, though the view is there: ledges that waves sweep people off.
NEVER = {
    "queens_bath": "Queen's Bath is left out on purpose. Waves have swept people off its lava ledge, and the way back is a steep trail in the dark.",
    "china_walls": "China Walls is left out on purpose. Large sets sweep along its ledge without warning and pull people into deep water.",
}
# Where on the island it does, for a beach that never sees it: the shores, and two or three beaches there with an answer of their own.
ELSEWHERE = {"kauai": ("on the south, west and north shores", {"poipu": "Poʻipū", "kekaha": "Kekaha", "hanalei": "Hanalei Bay"}),
             "maui": ("on the west and south shores", {"kaanapali": "Kāʻanapali", "wailea": "Wailea"}),
             "oahu": ("on the leeward and south shores", {"ko_olina_lagoon": "Ko Olina", "waikiki": "Waikīkī"}),
             "hawaii": ("on the Kohala and Kona coasts", {"hapuna": "Hāpuna", "magic_sands": "Magic Sands"})}
# The page of each island with every beach and its dates (scripts/build_best_pages.py): its name and its folder.
LISTS = {"kauai": ("Kauaʻi", "kauai"), "maui": ("Maui", "maui"), "oahu": ("Oʻahu", "oahu"), "hawaii": ("Big Island", "big-island")}
# Lifeguard hours that change with the season: Maui County's page (mauicounty.gov/463), read December 26 2026.
SUMMER_HOURS = {("maui", 18 * 60 + 15): (18 * 60 + 45, 75, 258, "from March 16 to September 15")}
VIEW = [(math.sin(math.radians(a)), math.cos(math.radians(a))) for a in LOOK]


def beach(outline, lat, lon):
    """(the outline in meters from the pin, the spots to stand on). No spots: the pin is more than REACH from any water"""
    kx, ky = 111_320 * math.cos(math.radians(lat)), 110_750
    land = [[((x - lon) * kx, (y - lat) * ky) for x, y in ring] for ring in outline]
    return land, spots(land) or ([] if on_land(land, 0, 0) else [(0, 0)])      # Magic Island is fill, and the State's outline leaves it out


def clear(outline, lat, lon):
    """for each direction in LOOK: the share of the beach, 0 to 1, from which its own island is not in the way"""
    land, here = beach(outline, lat, lon)
    if not here:
        return None
    shore = west_side(land)
    seen = [hidden(shore, x, y) for x, y in here]
    return [1 - sum(s[k] for s in seen) / len(here) for k in range(len(LOOK))]


def heights(island):
    """the islands on the sunset horizon of this one: {id: (size of a cell in degrees, [(lat, lon, meters), ...])}"""
    if island not in HORIZON:
        return {}
    data = json.loads((ROOT / "scripts/data/neighbor_heights.json").read_text(encoding="utf-8"))["islands"]
    out = {}
    for i in HORIZON[island]:
        out[i] = data[i]["cell"], cells(data[i])
    return out


def cells(d):
    """[(lat, lon, meters), ...] of an island in neighbor_heights.json"""
    points = []
    for r, row in enumerate(d["rows"]):
        first, *up = map(int, row.split()) if row else (0,)
        points += [(d["south"] + (r + .5) * d["cell"], d["west"] + (first + c + .5) * d["cell"], m) for c, m in enumerate(up) if m]
    return points


def horizon(islands, lat, lon):
    """for each direction in LOOK: the island that stands there, or ''"""
    top, out = [OVER] * len(LOOK), [""] * len(LOOK)
    kx, ky, dip = 111_320 * math.cos(math.radians(lat)), 110_750, math.sqrt(2 * EYE / EARTH)
    for i, (cell, points) in islands.items():
        for la, lo, m in points:
            x, y = (lo - lon) * kx, (la - lat) * ky
            d = math.hypot(x, y)
            up = math.degrees(math.atan((m - EYE - d * d / (2 * EARTH)) / d) + dip)
            if up <= OVER:
                continue
            middle, half = math.degrees(math.atan2(x, y)) % 360, math.degrees(cell * ky / 2 / d) + .25
            for k in range(max(0, math.ceil(2 * (middle - half - 240))), min(len(LOOK) - 1, math.floor(2 * (middle + half - 240))) + 1):
                if up > top[k]:
                    top[k], out[k] = up, i
    return out


def sun(day):
    """how far north of the equator the sun stands at sunset in Hawaiʻi on a day of 2027 (1 to 365), in degrees, and how far a sundial is
    ahead of the clock, in minutes. The method of NOAA's solar calculator. In other years a sunset differs by a minute at most"""
    t = (day + 9861.683) / 36525                         # centuries since noon of January 1, 2000 in Greenwich
    mean, orbit, bend = 280.46646 + 36000.76983 * t, math.radians(357.52911 + 35999.05029 * t), .016708634 - .000042037 * t
    moon = math.radians(125.04 - 1934.136 * t)
    long = mean - .00569 - .00478 * math.sin(moon) + (1.914602 - .004817 * t) * math.sin(orbit) + .019993 * math.sin(2 * orbit) + .000289 * math.sin(3 * orbit)
    tilt, m = math.radians(23.439291 - .0130042 * t + .00256 * math.cos(moon)), math.radians(mean)
    y = math.tan(tilt / 2) ** 2
    ahead = 4 * math.degrees(y * math.sin(2 * m) - 2 * bend * math.sin(orbit) + 4 * bend * y * math.sin(orbit) * math.cos(2 * m)
                             - y * y * math.sin(4 * m) / 2 - 1.25 * bend * bend * math.sin(2 * orbit))
    return math.degrees(math.asin(math.sin(tilt) * math.sin(math.radians(long)))), ahead


def toward(north, lat):
    """the direction of the sunset in degrees from north, with the sun's upper edge on the horizon"""
    a, b = math.radians(-0.833), math.radians(lat)
    return 360 - math.degrees(math.acos((math.sin(math.radians(north)) - math.sin(b) * math.sin(a)) / (math.cos(b) * math.cos(a))))


def clock(day, lat, lon, low=0.833):
    """the time of sunset in Hawaiʻi, in minutes after midnight. low=6 gives the time it is too dark to see your way"""
    north, ahead = sun(day)
    n, b = math.radians(north), math.radians(lat)
    half = math.degrees(math.acos((math.sin(math.radians(-low)) - math.sin(b) * math.sin(n)) / (math.cos(b) * math.cos(n))))
    return 720 + 4 * half - 4 * (lon + 150) - ahead


def days(outline, islands, lat, lon):
    """{days, part, most}. days is [[what, first day, last day], ...] around the year: 'ocean', 'land' or the id of an island. part is the
    days on which fewer than four in five spots see the sun over the water. most is the largest share of the spots that sees it on any
    day. days is None when the pin is far from water"""
    seen = clear(outline, lat, lon)
    if seen is None:
        return {"days": None, "part": [], "most": 0}
    there, at = horizon(islands, lat, lon), [round(2 * (toward(sun(d)[0], lat) - 240)) for d in range(1, 366)]
    return {"days": runs_of(["land" if seen[k] < .5 else there[k] or "ocean" for k in at]), **some(seen[k] for k in at)}


def some(shares):
    """the days on which only part of the beach sees it, and the largest share on any day"""
    shares = list(shares)
    return {"part": [r[1:] for r in runs_of([.5 <= s < .8 for s in shares]) if r[0]], "most": round(max(shares), 2)}


def runs_of(each):
    """[[value, first day, last day], ...] for 365 values, with a run over New Year in one piece"""
    out = []
    for d, value in enumerate(each, 1):
        if out and out[-1][0] == value:
            out[-1][2] = d
        else:
            out.append([value, d, d])
    if len(out) > 1 and out[0][0] == out[-1][0]:
        out[0][1] = out.pop()[1]
    return out


def share(outline, lat, lon):
    """{month: the share of the beach, 0 to 1, from which its own island does not hide the sunset in the middle of that month}"""
    seen = clear(outline, lat, lon)
    if seen is None:
        sys.exit(f"no water within {REACH} m of {lat}, {lon}")
    middle = [datetime.date(2027, m, 15).timetuple().tm_yday for m in range(1, 13)]
    return {m: seen[round(2 * (toward(sun(d)[0], lat) - 240))] for m, d in zip(MONTHS, middle)}


def length(run):
    return (run[2] - run[1]) % 365 + 1


def smooth(runs):
    """the same days without the runs under SHORT days: each of those goes to the longer of its two neighbors"""
    runs = [list(r) for r in runs]
    while len(runs) > 1 and min(map(length, runs)) < SHORT:
        k = min(range(len(runs)), key=lambda i: length(runs[i]))
        before, after = runs[k - 1], runs[(k + 1) % len(runs)]
        if length(before) >= length(after):
            before[2] = runs[k][2]
        else:
            after[1] = runs[k][1]
        del runs[k]
        for i in range(len(runs)):                        # two runs of one kind that touch now are one run
            if len(runs) > 1 and runs[i][0] == runs[i - 1][0]:
                runs[i - 1][2] = runs[i][2]
                del runs[i]
                break
    return runs


def part(day):
    d = datetime.date(2027, 1, 1) + datetime.timedelta(day - 1)
    return ("early", "mid", "late")[min((d.day - 1) // 10, 2)], f"{d:%B}"


def span(first, last):
    """'from mid September to late March', 'in October', 'in mid March'"""
    (a, m), (z, n) = part(first), part(last)
    if m == n and (last - first) % 365 < 31:
        return f"in {m}" if (a, z) == ("early", "late") else f"in {a} {m}" if a == z else f"from {a} to {z} {m}"
    return f"from {a} {m} to {z} {n}"


def first_up(words):
    return words[0].upper() + words[1:]


def listed(words):
    return ", ".join(words[:-1]) + " and " + words[-1] if len(words) > 1 else words[0]


def sentence(r, does="sets", water="into the ocean"):
    """what the sun goes down into through the year at a beach, in words. r is its entry in sunset_dates.json.
    scripts/sunrise_months.py asks for the same about a sunrise, with words of its own"""
    runs, extra = smooth(r["days"]), ""
    kinds = by_kind(runs)
    if len(kinds) > 4:                       # Big Beach, with three islands in front of it: the short visits go in a line of their own
        brief = [k for k in kinds if k not in ("ocean", "land") and max(length((k, *s)) for s in kinds[k]) < 21]
        runs = smooth(runs_of(["ocean" if w in brief else w for w in each_day(runs)]))
        kinds, extra = by_kind(runs), f" For two weeks or so at a time in between, {' or '.join(NAMES[k] for k in brief)} is in the way."
    if len(kinds) == 1:
        says = (water if "ocean" in kinds else f"behind {NAMES[next(iter(kinds))]}") + " all year"
    else:
        order = sorted(kinds, key=lambda k: (k != "ocean", k == "land", -sum(length((k, *s)) for s in kinds[k])))
        bits = [(f"{water} " if k == "ocean" else f"behind {NAMES[k]} ")
                + ("the rest of the year" if k == order[-1] else listed([span(*s) for s in kinds[k]])) for k in order]
        says = ", ".join(bits[:-1]) + ("" if len(bits) == 2 and len(kinds[order[0]]) == 1 else ",") + " and " + bits[-1]
    part = [p for p in r["part"] if length(("", *p)) >= 2 * SHORT]
    if part:
        whole = sum(length(("", *p)) for p in part) > .9 * sum(w != "land" for w in each_day(runs))
        extra += " Only part of the beach sees it." if whole else " " + first_up(listed([span(*p) for p in part])) + " only part of the beach sees it."
    return f"The sun {does} {says}.{extra}"


def by_kind(runs):
    out = {}
    for what, first, last in runs:
        out.setdefault(what, []).append((first, last))
    return out


def each_day(runs):
    """the 365 values that runs_of made the runs from"""
    out = [None] * 365
    for what, first, last in runs:
        for d in range(first, first + length((what, first, last))):
            out[(d - 1) % 365] = what
    return out


@functools.cache
def load(island=None):
    """{beach: {pin, days, part, most}} for one island, or {island: {...}} for all, from the file --write makes"""
    data = json.loads(DATA.read_text(encoding="utf-8"))
    return data[island] if island else {i: data[i] for i in ISLANDS}


def seen(r):
    """(days a year the sun goes down over the water, days it goes into the open ocean)"""
    each = each_day(smooth(r["days"])) if r and r["days"] else []
    return sum(w != "land" for w in each), each.count("ocean")


def on(holds):
    """the days of the year on which holds(day) is true, in words: 'all year', 'from mid September to late March' or ''"""
    runs = [r[1:] for r in runs_of([holds(d) for d in range(1, 366)]) if r[0] and length(r) > 3]
    return "all year" if runs and length(("", *runs[0])) == 365 else listed([span(*s) for s in runs]) if runs else ""


def into(r):
    """what the sun goes down into on each day of the year, without the short runs"""
    return each_day(smooth(r["days"]))


def about(island, beach):
    """what is said of the view from a beach"""
    return sentence(load(island)[beach])


def elsewhere(island, table=ELSEWHERE, load=load):
    """for a beach that never sees it: where on the island it does, and when"""
    (where, beaches), by = table[island], {}
    for b, name in beaches.items():
        what = into(load(island)[b])
        by.setdefault(on(lambda d: what[d - 1] != "land"), []).append(name)
    return f"{where}, {listed([f'at {listed(names)} {when}' for when, names in by.items()])}."


def all_dates(island, word=WORD):
    """the sentence that names the page of the island with every beach on it. link makes a link of it"""
    return f"All the dates: {LISTS[island][0]} {word} beaches by month."


def link(text_html):
    """an answer as HTML, with the names of those pages as links"""
    for name, key in LISTS.values():
        for word in (WORD, "sunrise"):
            page = f"{name} {word} beaches by month"
            text_html = text_html.replace(f"All the dates: {page}", f'All the dates: <a href="/{key}/best/{key}-{word}-beaches">{page}</a>')
    return text_html


# ── the clock ───────────────────────────────────────────────────────────────
def hour(minutes, full=False):
    """7pm, or 7:00pm when it stands in a column with others"""
    h, m = divmod(round(minutes), 60)
    return f"{h % 12 or 12}{f':{m:02d}' if m or full else ''}{'am' if h < 12 else 'pm'}"


def ends(pin, clock=clock):
    """((minutes, day) of the earliest sunset of the year, the same of the latest)"""
    each = [(clock(d, *pin), d) for d in range(1, 366)]
    return min(each), max(each)


def guards(island, beach, hours):
    """When the lifeguards leave, set against the sunset. '' unless the record gives one plain set of hours for every day."""
    m = re.match(r"[\d:]+am to (\d+)(?::(\d\d))?pm daily", hours)
    if not m:
        return ""
    at = (int(m[1]) + 12) * 60 + int(m[2] or 0)
    when, late = beside(at, SUMMER_HOURS.get((island, at)), load(island)[beach]["pin"])
    return (f"The lifeguards leave {when}, before sunset all year. Come out of the water when they do." if late == "all year" else
            f"The lifeguards leave {when}. Come out of the water when they do" + (f": the sun sets later than that {late}." if late else "."))


def closed(island, beach, day):
    """True when the park a beach is in closes before the sun is down on this day of the year"""
    _, base, season = GATES.get((island, beach), ("", 24 * 60, None))
    return round(clock(day, *load(island)[beach]["pin"])) > on_day(base, season, day)


def shut_out(island, beach, load=load, closed=closed):
    """True when the park is closed at that hour on more than half of the days with the view"""
    view = [d for d, what in enumerate(into(load(island)[beach]), 1) if what != "land"]
    return sum(closed(island, beach, d) for d in view) > len(view) / 2


def gate(island, beach):
    """When the park a beach is in closes, set against the sunset there, and what to book. '' where no agency gives an hour."""
    if (island, beach) not in GATES:
        return ""
    who, base, season = GATES[island, beach]
    when, late = beside(base, season, load(island)[beach]["pin"])
    return (f"{who} closes {when}" + (f", {'before' if late else 'after'} sunset all year." if late in ("", "all year") else f". {first_up(late)} the sun sets later than that.")
            + f" {BOOK.get((island, beach), '')}").strip()


def on_day(base, season, day):
    """the hour that counts on a day of the year: the season's inside the season, the usual one outside it"""
    return season[0] if season and season[1] <= day <= season[2] else base


def beside(base, season, pin):
    """An hour set against the sunset: ('at 6pm', 'from late December to early November'), the second part being the days on which
    the sun sets later than that, 'all year' or ''. season is (hour, first day, last day, words) or None"""
    also = f", and at {hour(season[0])} {season[3]}" if season else ""
    return f"at {hour(base)}{also}", on(lambda d: round(clock(d, *pin)) > on_day(base, season, d))


def one(job):
    island, beach, pin = job
    return island, beach, {"pin": list(pin), **days(rings(island), heights(island), *pin)}


def work_out(islands=ISLANDS, one=one):
    """{island: {beach: {pin, days, part, most}}} for every beach on the map"""
    jobs = [(i, b, pin) for i in islands for b, pin in pins(i).items()]
    out = {i: {} for i in islands}
    with multiprocessing.Pool() as pool:
        for i, b, r in pool.imap(one, jobs, chunksize=4):
            out[i][b] = r
    return out


def save(path, about, got):
    lines = ",\n".join(f' "{i}": {{\n' + ",\n".join(f'  "{b}": {json.dumps(r)}' for b, r in sorted(got[i].items())) + "\n }" for i in ISLANDS)
    path.write_text(f'{{\n "about": {json.dumps(about)},\n{lines}\n}}\n', encoding="utf-8")
    print(f"{path.relative_to(ROOT)}: {sum(map(len, got.values()))} beaches")


def main():
    if "--write" in sys.argv:
        about = ("What the sun goes down into at each beach, from the first to the last day of the year (1 is January 1). Written by "
                 "python3 scripts/sunset_months.py --write, never by hand. days is null for a pin with no water within 250 m. part is "
                 "the days on which only part of the beach sees the sun over the water, and most the largest share of it that does on any day.")
        save(DATA, about, work_out())
        return
    start = datetime.date(2027, 1, 1)
    for island, beaches in work_out([a for a in sys.argv[1:] if a in ISLANDS] or ISLANDS).items():
        for b, r in beaches.items():
            print(f"{island} {b:28}", ", ".join(f"{what} {start + datetime.timedelta(a - 1):%b %-d} to {start + datetime.timedelta(z - 1):%b %-d}"
                                               for what, a, z in r["days"]) if r["days"] else "no water near the pin")


if __name__ == "__main__":
    main()
