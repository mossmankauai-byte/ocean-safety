#!/usr/bin/env python3
"""The words for the wave calendar: in which months the sea off a beach is smallest, in which it is biggest, and how high.

The numbers are scripts/data/wave_months.json. scripts/fetch_wave_months.py says where they come from and which water
belongs to a beach. This file holds how they are said, once, for every page that says it:

  scripts/add_wave_faq.py and scripts/build_today_pages.py   "When are the waves smallest and biggest at <beach>?"
  scripts/build_month_weather.py                             "How big are the waves on <island> in <month>?" on the 48 month
                                                             pages, and the table of the year on the four surf season guides
  scripts/build_hawaii_pages.py                              /hawaii/waves-by-month, its table file, and the answers on January
                                                             of /hawaii/calm-beaches-in-winter
  scripts/build_shore_pages.py                               the two halves of the year and "When is <side> calm?" on the 16 pages
                                                             of one side of an island
  scripts/build_season_pages.py                              the height at each beach on the eight pages of beaches by season
  scripts/add_wave_app.py                                    "Best time of year?" on the cards of the app, which has words of its
                                                             own (waveYear in index.html), and the facts ChatGPT and Claude get

What the words keep to:
- A height is always given with the place it stands for: open water about half a mile out. At the sand it can be more or less.
- Small is never called calm, and no month is called a good one to get in. The answer sends the reader to today's waves.
- Heights are rounded to half a foot, from 4 feet to whole feet. The model is no better than that.
- A beach has a season when its biggest month has 1.6 times the height of its smallest and at least 0.8 feet more. Under that no
  month is named, and the half of the year with the bigger days is, when the two halves differ. A side of an island has one when two
  in three of its beaches do. When only some do, the words say that it goes by the beach.
- Two heights for a side ("2 to 3.5 feet") are a typical day at its beach with the smallest waves and at the one with the biggest.
- A beach that the app flags as a hazard beach is one in every month, and the answer says so. A park that is closed gets none.

After a change here or in the numbers: scripts/add_wave_faq.py, scripts/build_month_weather.py,
scripts/build_hawaii_pages.py --only=waves-by-month --only=calm-beaches, scripts/build_shore_pages.py and scripts/build_season_pages.py
with the scripts that go after them (CLAUDE.md), then scripts/live_map.py, scripts/add_wave_app.py and scripts/test_wave_months.py.
"""
import functools
import json
import math
import pathlib
import statistics

ROOT = pathlib.Path(__file__).resolve().parent.parent
FILE = ROOT / "scripts/data/wave_months.json"
MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"]
PAGE, PAGE_NAME = "/hawaii/waves-by-month", "Hawaiʻi waves by month"
HALVES = {"winter": "from November to April", "summer": "from May to October"}

# How a sentence names each side of an island (r on a beach record), in the order they are said. The first is the one whose
# season is the clearest.
SIDES = {
    "kauai": {"North Shore": "on the north shore", "East Side": "on the east side", "South Shore": "on the south shore", "West Side": "on the west side"},
    "maui": {"North Shore": "on the north shore", "East/Hāna": "on the Hāna coast", "West Maui": "in West Maui", "South Maui": "in South Maui"},
    "oahu": {"North Shore": "on the North Shore", "Windward": "on the windward side", "South Shore": "on the south shore", "Leeward": "on the leeward coast"},
    "hawaii": {"Kona": "on the Kona coast", "Kohala": "on the Kohala Coast", "Hilo/Puna": "on the Hilo and Puna side", "Kaʻū": "on the Kaʻū coast"},
}
# The five beaches of an island's table of the year, with a head and a side short enough for a phone. \u00ad is where a long name may break.
SHOWN = {
    "kauai": {"hanalei": ("Hanalei", "north"), "kee": ("Keʻe", "north"), "lydgate": ("Lydgate", "east"), "poipu": ("Poʻipū", "south"),
              "kekaha": ("Kekaha", "west")},
    "maui": {"hookipa": ("Hoʻokipa", "north"), "hamoa": ("Hāmoa", "Hāna"), "napili_bay": ("Nāpili", "west"), "kaanapali": ("Kāʻana\u00adpali", "west"),
             "kamaole_i": ("Kīhei", "south")},
    "oahu": {"waimea_bay": ("Waimea", "north"), "kailua_beach_park": ("Kailua", "windward"), "sandy_beach": ("Sandy", "southeast"),
             "waikiki": ("Waikīkī", "south"), "makaha": ("Mākaha", "leeward")},
    "hawaii": {"kahaluu": ("Kahaluʻu", "Kona"), "kua_bay": ("Kua Bay", "Kona"), "hapuna": ("Hāpuna", "Kohala"), "richardson": ("Richard\u00adson", "Hilo"),
               "punaluu": ("Punaluʻu", "Kaʻū")},
}
# A beach of an island whose year is unlike that of the shown beach on the same side, and how a sentence places it.
ALSO = {"kauai": ("polihale", "Polihale, past Kekaha at the end of the west side, is open to the winter swell:")}
OPEN_WATER = ("These are heights in the open water about half a mile out, not at the sand. A long swell can break higher at the beach, and a reef, "
              "a bay or a breakwater can make the waves smaller. They come from past days and are no forecast: big swells can come in any month.")
EVERY = f" Every beach: {PAGE_NAME}."


@functools.cache
def data():
    return json.loads(FILE.read_text(encoding="utf-8"))


def at(island, bid):
    """the record of a beach, or None. island is the app's name for it: kauai, maui, oahu, hawaii"""
    return data()["beaches"][island].get(bid)


def years():
    """'August 2019 to December 2026'"""
    return " to ".join(f"{MONTHS[int(d[5:7]) - 1]} {d[:4]}" for d in (data()["from"], data()["to"]))


def step(v):
    """the height as it is said: half feet under 4, whole feet from 4"""
    half = math.floor(2 * v + .5) / 2
    return half if half < 4 else float(math.floor(v + .5))


def num(v):
    return f"{step(v):g}"


def feet(v):
    s = step(v)
    return "under half a foot" if s < .5 else "half a foot" if s == .5 else "1 foot" if s == 1 else f"{s:g} feet"


def about(v):
    return feet(v) if step(v) < .5 else f"about {feet(v)}"


def spread(values):
    """'2 to 3.5 feet' for the lowest and the highest of some heights, or 'about 2 feet' where both round to one height"""
    low, high = min(values), max(values)
    return about(low) if step(low) == step(high) else f"{num(low)} to {feet(high)}"


def span(run):
    """[4, 8] as 'from May to September', [0, 1] as 'in January and February', [5, 5] as 'in June'"""
    a, b = run
    return f"in {MONTHS[a]}" if a == b else f"in {MONTHS[a]} and {MONTHS[b]}" if (a + 1) % 12 == b else f"from {MONTHS[a]} to {MONTHS[b]}"


def short(run):
    a, b = run
    return MONTHS[a][:3] if a == b else f"{MONTHS[a][:3]} to {MONTHS[b][:3]}"


def has_season(r):
    low, high = min(r["typical"]), max(r["typical"])
    return high >= 1.6 * low and high - low >= .8


def bigger_half(r):
    """'winter' or 'summer' when the big days are clearly bigger in that half of the year, else None"""
    w, s = r["winter"][1], r["summer"][1]
    return None if step(w) == step(s) or max(w, s) < 1.15 * min(w, s) else "winter" if w > s else "summer"


def when(r):
    """the answer itself: the months and the heights"""
    if has_season(r):
        (small, s1, s2), (big, b1, b2) = r["small"], r["big"]
        return (f"Smallest {span(small)}, biggest {span(big)}. In the open water about half a mile out, a typical day {span(small)} has "
                f"{about(s1)}, and one day in ten goes over {feet(s2)}. {cap(span(big))} a typical day has {about(b1)}, and one day in ten "
                f"goes over {feet(b2)}.")
    half = bigger_half(r)
    first = f"No month stands out. In the open water about half a mile out, a typical day has {spread(r['typical'])} in every month"
    if not half:
        return f"{first}, and one day in ten goes over {feet(max(r['winter'][1], r['summer'][1]))}."
    other = "summer" if half == "winter" else "winter"
    return (f"{first}. The biggest days come {HALVES[half]}: one day in ten goes over {feet(r[half][1])} then, against "
            f"{feet(r[other][1])} {HALVES[other]}.")


def cap(s):
    return s[0].upper() + s[1:]


def source():
    return f"The heights are from the University of Hawaiʻi's wave model, {years()}"


def about_model(island):
    """(address, label) of the University's own page on the model of an island, for a list of sources"""
    url = data()["source_url"][island]
    return url, url.removeprefix("https://")


def flagged(b, island):
    """the app flags it as a hazard beach, or its record says no swimming (black, which says black sand on the other islands)"""
    return bool(b.get("warning_only") or (island == "kauai" and b.get("black")))


def answer(b, name, island):
    """(question, answer) for the page of a beach, or None: a closed park, or a beach the model has no water for. The answer ends with
    the name of the page for all beaches, which the page builders turn into a link."""
    r = at(island, b["id"])
    if not r or b.get("park_closed"):
        return None
    return (f"When are the waves smallest and biggest at {name}?", " ".join(x for x in (
        when(r), "OceanSafe flags it as a hazard beach in every month." if flagged(b, island) else "",
        f"{source()}. At the beach itself a long swell can break higher than that, and a reef, a bay or a breakwater can make the waves "
        f"smaller. Big swells can come in any month, so read today's waves at the top of this page.{EVERY}") if x))


def months_in(run):
    """[10, 2] as [10, 11, 0, 1, 2]"""
    a, b = run
    return [m % 12 for m in range(a, b + (13 if b < a else 1))]


def on_side(island, side, months):
    """how high the sea stands off the beaches of one side on a typical day of these months, from the beach with the smallest waves to
    the one with the biggest: '4.5 to 8 feet'"""
    return spread([statistics.median(r["typical"][m] for m in months) for r in data()["beaches"][island].values() if r["side"] == side])


def day(height):
    """'2 to 3.5 feet on a typical day depending on the beach'"""
    return f"{height} on a typical day" + (" depending on the beach" if " to " in height else "")


def with_season(island, side):
    """the beaches of a side that have a season, by id, and whether that makes one for the side: 'season', 'mixed' or 'even'"""
    rows = {i: r for i, r in data()["beaches"][island].items() if r["side"] == side}
    some = [i for i, r in rows.items() if has_season(r)]
    return some, "even" if not some else "season" if 3 * len(some) >= 2 * len(rows) else "mixed"


def month_answer(island, m):
    """the answer to "How big are the waves on <island> in <month>?" """
    M, sides = MONTHS[m], SIDES[island]
    parts = [f"{on_side(island, s, [m])} {where}" for s, where in sides.items()]
    lead, where = next(iter(sides.items()))
    year = data()["sides"][island][lead]
    small, big = year["small"][0], year["big"][0]
    here = (f"is one of the big months {where}" if m in months_in(big) else f"is one of the small months {where}" if m in months_in(small)
            else f"lies between the seasons {where}")
    return (f"It depends on the side. In the open water about half a mile off the beaches, a typical day in {M} has {', '.join(parts[:-1])} and "
            f"{parts[-1]}, depending on the beach. {M} {here}: the waves there are biggest {span(big)}, {on_side(island, lead, months_in(big))} on a typical day, and "
            f"smallest {span(small)}, {on_side(island, lead, months_in(small))}. {source()}. That is no forecast: big swells can come in any "
            f"month, and a long swell can break higher at the beach than it stands out there.{EVERY}")


def half(island, ids, season):
    """how high the sea stands off some beaches on a typical day of one half of the year, 'winter' or 'summer': '2 to 3.5 feet', or '' """
    some = [r[season][0] for r in (at(island, i) for i in ids) if r]
    return spread(some) if some else ""


def halves(island, ids):
    """both halves of the year off some beaches, as a sentence for the place under the State's two season lines, or ''"""
    w, s = half(island, ids, "winter"), half(island, ids, "summer")
    if not w:
        return ""
    return (f"Off {'these beaches' if len(ids) > 1 else 'this beach'} a typical day has "
            + (f"{w} in both halves of the year" if w == s else f"{w} from November through April and {s} from May through October")
            + ", in the open water about half a mile out.")


def winter_line(island, beaches, name, every="these beaches"):
    """The State writes one winter line for the south facing shores of all islands, "Flat-to-small waves." Some of them stand open to the
    trade wind sea, which is as high in winter as in summer: all of Kaʻū, Pohoiki, Sandy Beach, Shipwreck Beach. A page that quotes
    the line for south facing beaches names these behind it. every: what a sentence calls the beaches when the line fits none."""
    rows = [(b, r) for b in beaches for r in [at(island, b["id"])] if r]
    big = sorted(name(b) for b, r in rows if step(r["winter"][0]) >= max(3.5, step(r["summer"][0])))
    if not big:
        return ""
    return (f" The State's winter line does not fit {every if len(big) == len(rows) else series(big, 'and')}: "
            "the waves there are as big in winter as in summer.")


def side_year(island, side, name):
    """the year of one side of an island in words: its small and its big months, or that no month stands out, or which of its beaches have
    a season. name: the name of a beach by its id."""
    r, (some, kind) = data()["sides"][island][side], with_season(island, side)
    if kind == "season":
        small, big = r["small"][0], r["big"][0]
        return (f"The waves are smallest {span(small)}, {day(on_side(island, side, months_in(small)))}, and biggest {span(big)}, "
                f"{on_side(island, side, months_in(big))}.")
    if kind == "even":
        return f"No month stands out: {day(on_side(island, side, range(12)))}, all year."
    rows = data()["beaches"][island]
    top = max(range(12), key=lambda m: sum(rows[i]["typical"][m] for i in some))
    rest = spread([statistics.median(x["typical"]) for i, x in rows.items() if x["side"] == side and i not in some])
    return (f"It goes by the beach. Off {series([name(i) for i in some], 'and')} the waves are biggest in "
            f"{'winter' if top in (10, 11, 0, 1, 2, 3) else 'summer'}, with {spread([rows[i]['typical'][top] for i in some])} on a typical day in {MONTHS[top]}. "
            f"Off the other beaches here no month stands out, with {rest} on a typical day.")


def series(parts, word):
    return parts[0] if len(parts) == 1 else f"{', '.join(parts[:-1])} {word} {parts[-1]}"


def year_line(island):
    """the year of an island in words: which sides have a season and when, which have none, and which differ from beach to beach"""
    seasons, even, mixed = [], [], []
    for side, where in SIDES[island].items():
        r, kind = data()["sides"][island][side], with_season(island, side)[1]
        if kind == "season":
            small, big = r["small"][0], r["big"][0]
            seasons.append(f"{cap(where)} the waves are biggest {span(big)}, {on_side(island, side, months_in(big))} on a typical day, and smallest "
                           f"{span(small)}, {on_side(island, side, months_in(small))}.")
        elif kind == "mixed":
            mixed.append(where)
        else:
            even.append(f"{where} ({on_side(island, side, range(12))} on a typical day)")
    line = " ".join((*seasons, *([f"No month stands out {series(even, 'or')}."] if even else []),
                     *([f"{cap(series(mixed, 'and'))} it goes by the beach."] if mixed else [])))
    return line.replace(" on a typical day", " on a typical day depending on the beach", 1)


def link(text_html):
    """an answer as HTML, with the name of the page for all beaches as a link"""
    return text_html.replace(EVERY, f' Every beach: <a href="{PAGE}">{PAGE_NAME}</a>.')


def also(island):
    """a sentence on the beach that the table of the year would leave a reader wrong about, or ''"""
    if island not in ALSO:
        return ""
    bid, where = ALSO[island]
    r = at(island, bid)
    (small, s1, _), (big, b1, b2) = r["small"], r["big"]
    return f"{where} {about(b1)} on a typical day {span(big)}, one day in ten over {feet(b2)}, and {about(s1)} {span(small)}."


def cell(r, m):
    """a month of a beach in a table: '4.5 / 7', a typical day and the height one day in ten goes over"""
    return f"{num(r['typical'][m])} / {num(r['one_in_ten'][m])}"
