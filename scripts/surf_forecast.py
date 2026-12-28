#!/usr/bin/env python3
"""The National Weather Service surf forecast for Hawaiʻi, read by shore.

Honolulu's Surf Zone Forecast (product SRF, office HFO) comes out about four times a day. For each island it
gives the surf on north, west, south and east facing shores, morning and afternoon, today and tomorrow, as the
full face of the wave in feet. It is the official number, and it is far better for a visitor than an open water
model: on December 26, 2026 it gave Poʻipū's shore 2 to 4 ft while the model read 5.6 ft off the beach.

    read(get)              the newest forecast, or None. get(url) returns parsed JSON. A part of the islands that the
                           newest bulletin leaves out or garbles comes from the one before it
    parse(text)            the same from the bulletin's text, for tests
    at_beach(srf, b)       what it says for one beach: the shore it counts under and a height for each period

Anything not understood is None, never a guess: a page with no forecast says so.
"""
import datetime
import re

HST = datetime.timezone(datetime.timedelta(hours=-10))
LIST = "https://api.weather.gov/products/types/SRF/locations/HFO"
PRODUCT = "https://api.weather.gov/products/"
DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"]
DEG = {"north": 0, "east": 90, "south": 180, "west": 270}

SEG_RE = re.compile(r"(HIZ[\d>\-\n]+?)-\d{6}-[ \t]*\n([^\n]+?)-[ \t]*\n")
TIME_RE = re.compile(r"^(\d{1,2})(\d\d) (AM|PM) HST [A-Z][a-z]{2} ([A-Z][a-z]{2}) (\d{1,2}) (\d{4})", re.M)
HEAD_RE = re.compile(r"^ *((?:Rest of )?(?:Today|Tonight)|This Afternoon|Overnight) +(" + "|".join(DAYS) + r") *$", re.M)
COLS_RE = re.compile(r"^ +(AM|PM) +(AM|PM) +(AM|PM) +(AM|PM) *$", re.M)
ROW_RE = re.compile(r"^(North|South|East|West) Facing +(.+?) *$", re.M)
FEET_RE = re.compile(r"^(\d{1,2})(?:-(\d{1,2}))?$")


def zones(text):
    """'HIZ003-029>031' -> {'HIZ003', 'HIZ029', 'HIZ030', 'HIZ031'}"""
    out = set()
    for part in re.sub(r"\s", "", text).replace("HIZ", "").split("-"):
        if ">" in part:
            a, b = part.split(">")
            out |= {f"HIZ{n:03d}" for n in range(int(a), int(b) + 1)}
        elif part:
            out.add(f"HIZ{int(part):03d}")
    return out


def periods(seg, issued):
    """The four columns as (from, to) times. None when the header is not one we know."""
    head, cols = HEAD_RE.search(seg), COLS_RE.search(seg)
    if not head or not cols:
        return None
    night = "ight" in head[1]
    if cols.groups() != (("PM", "AM", "AM", "PM") if night else ("AM", "PM", "AM", "PM")):
        return None
    day = issued.replace(hour=0, minute=0, second=0, microsecond=0)
    if night and issued.hour < 12:            # written after midnight: that night began the day before
        day -= datetime.timedelta(days=1)
    h = lambda n: day + datetime.timedelta(hours=n)
    if DAYS[h(24).weekday()] != head[2]:
        return None
    return [(h(12), h(24)), (h(24), h(30)), (h(30), h(36)), (h(36), h(48))] if night else \
           [(h(0), h(12)), (h(12), h(24)), (h(24), h(36)), (h(36), h(48))]


def feet(cell):
    m = FEET_RE.match(cell)
    if not m:
        return None
    lo, hi = int(m[1]), int(m[2] or m[1])
    return (lo, hi) if lo <= hi <= 80 else None


def parse(text):
    """{'issued', 'periods', 'areas': [{'name', 'zones', 'rows': {'north': [(20, 30), ...4]}}]} or None.

    A part ends at its $$ or where the next zone code starts, whichever comes first. The bulletin of December 26, 2026,
    9:25 PM had no $$ between the two sides of Hawaiʻi Island: read as one part, Kona had no forecast and the south
    shore of Kaʻū got Kona's 1 to 3 feet in place of its own 3 to 5."""
    areas, when, cols = [], None, None
    for seg in re.split(r"\n\$\$|\n(?=HIZ\d)", text or ""):
        m, t = SEG_RE.search(seg), TIME_RE.search(seg)
        if not t:
            continue
        hour = int(t[1]) % 12 + (12 if t[3] == "PM" else 0)
        try:
            issued = datetime.datetime.strptime(f"{t[4]} {t[5]} {t[6]}", "%b %d %Y").replace(hour=hour, minute=int(t[2]), tzinfo=HST)
        except ValueError:
            return None
        if not m:                             # the head of the bulletin. A correction can carry a later time than its tables
            when = max(when or issued, issued)
            continue
        per = periods(seg, issued)
        if per is None:
            continue                          # a table we cannot place in time is worth nothing
        if cols and per != cols:
            return None                       # islands on different days: do not guess which is right
        found = ROW_RE.findall(seg)
        if len({shore for shore, _ in found}) < len(found):
            continue                          # two tables in one part: do not guess which one is its own
        rows = {}
        for shore, cells in found:
            got = [feet(c) for c in cells.split()]
            if len(got) == 4 and None not in got:
                rows[shore.lower()] = got
        if rows:
            areas.append({"name": m[2].strip(), "zones": zones(m[1]), "rows": rows})
            when, cols = max(when or issued, issued), per
    return {"issued": when, "periods": cols, "areas": areas} if areas else None


# One zone of each part of the bulletin: Kauaʻi, Oʻahu, Maui, and the two sides of Hawaiʻi Island.
PARTS = ("HIZ029", "HIZ007", "HIZ017", "HIZ054", "HIZ026")


def read(get):
    srf, gone = None, list(PARTS)
    try:
        ids = [x["id"] for x in get(LIST)["@graph"][:4]]
        for i in ids:
            one = parse(get(PRODUCT + i)["productText"])
            if srf is None:
                srf = one
            elif one and one["periods"] == srf["periods"]:       # the same two days, so its numbers stand in the same columns
                more = [a for a in one["areas"] if a["zones"] & set(gone)]
                if more:
                    srf["areas"] += more
                    srf["issued"] = min(srf["issued"], one["issued"])        # never said to be newer than it is
            gone = [z for z in PARTS if not area_for(srf, z)]
            if not gone:
                break
    except Exception as ex:
        print(f"  NWS surf forecast not read: {ex.__class__.__name__}")
    if srf is None:
        print("  NWS surf forecast: nothing could be read. When this lasts, its layout has changed and scripts/surf_forecast.py needs a look")
    elif gone:
        print(f"  NWS surf forecast: no numbers for the parts with {', '.join(gone)}")
    return srf


# Coasts that take a swell whichever way a beach on them faces: west swell from Pākala to Kekaha on Kauaʻi and on Oʻahu's
# Waiʻanae coast, north swell from Polihale round to Kalihiwai, on Oʻahu's North Shore and from Honolua to Fleming on Maui,
# and east swell on all of Kaʻū and lower Puna.
COAST = {"HIZ003": "west", "HIZ006": "west", "HIZ007": "north", "HIZ017": "north", "HIZ029": "north", "HIZ052": "east"}


def shores(zone, facing, more=()):
    """The forecast shores a beach counts under: any within 60 degrees of the way it faces, any within 50 of a further way its
    waves come in (swell_facing on its record), and its coast's own.

    Both widths come from a year of the University of Hawaiʻi's nearshore wave model (Dec 2025 to Dec 2026, every second day).
    Until Dec 27, 2026 it was 50 degrees and the facing alone. That gave 37 beaches a number of a shore that was too small: Kapalua
    Bay had the west shore's on days when north swell broke in the bay, Pine Trees in Kona never had the south shore's."""
    near = lambda f, w: {d for d, a in DEG.items() if abs((f - a + 180) % 360 - 180) <= w}
    return near(facing, 60).union({COAST[zone]} if zone in COAST else (), *(near(f, 50) for f in more))


def area_for(srf, zone):
    return next((a for a in (srf or {}).get("areas", []) if zone in a["zones"]), None)


def at_beach(srf, b):
    """b: {zone, facing} and sf, the further ways its waves come in, where it has any. (shore, [(low, high) for each period]).
    A beach between two shores gets the higher one, and a beach whose shore is not listed gets the highest of its area.
    None when there is no forecast."""
    area = area_for(srf, b["zone"])
    if not area:
        return None
    rows = area["rows"]
    mine = [s for s in shores(b["zone"], b["facing"], b.get("sf", ())) if s in rows] or list(rows)
    top = max(sorted(mine), key=lambda s: ([r[1] for r in rows[s]], [r[0] for r in rows[s]]))
    return top, [max((rows[s][i] for s in mine), key=lambda r: (r[1], r[0])) for i in range(4)]


def period_at(srf, now):
    """Which column covers this moment. None when the forecast has run out."""
    return next((i for i, (a, z) in enumerate((srf or {}).get("periods") or []) if a <= now < z), None)
