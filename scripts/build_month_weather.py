#!/usr/bin/env python3
"""Write the weather and ocean record into the 48 "<island> in <month>" guide pages.

Why: Search Console (28 days to 24 Dec 2026) showed these pages 3,166 times and they got 5 clicks.
Nearly all of those views were searches of the form "big island weather in august", and the pages sat
at about place 10 with one or two airport readings each. This puts the searched words first in the
title and answers them from the public record: every side of the island from the NOAA 1991 to 2020
normals, sea temperature from the NOAA satellite record, and daylight.

What it changes on each page, and nothing else:
  * title, H1 and the search description
  * the first sentences of the intro and the station lines in Quick facts
  * the first paragraph of "Weather in <month>" becomes a table by area
  * a sea temperature paragraph at the end of "The ocean in <month>"
  * five question sections before "What to book", repeated as FAQ data. The fourth, on the waves, reads scripts/data/wave_months.json
    and has a table of the beaches with a lifeguard tower under it. The fifth, on sunsets, reads scripts/data/sunset_dates.json
  * one more source, the date the page changed, and its lastmod in sitemap.xml
  * the page's title wherever it is listed: the two guide lists per island, llms.txt, and the guide
    data those lists are built from (scripts/data/guide_content_<island>.json)
Everything it writes sits between <!-- mw:... --> marks, so it can run again without doubling up.
Hand written lines (surf season notes, what to book, before you go) are left as they are.

It also writes the whole year into the four "<island> weather month by month" guides: two tables, average high
and low and average rain, for the parts of the island people ask about, each month linked to its page. That
block sits between <!-- mw:year --> marks, after the Quick facts box. The four surf season guides get the waves of the year
at five beaches the same way, between <!-- mw:waves --> marks. Nothing else on those guides is touched.

Numbers come from scripts/data/month_weather.json, built by scripts/fetch_month_weather.py, and the wave heights from
scripts/data/wave_months.json, built by scripts/fetch_wave_months.py and said by scripts/wave_months.py.
Never a verdict: an average is described as an average, and no beach is called calm or fine to swim.
A wave height is given for a side or a beach, half a mile out. An average for the whole ocean around an island says nothing
about one shore, which is why these pages had no wave heights until Dec 28 2026.

Run after scripts/generate_island_guides.mjs if that ever rewrites these pages:
    python3 scripts/build_month_weather.py [--dry-run]
"""
import argparse
import datetime
import functools
import html
import json
import math
import pathlib
import re
import sys

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
import build_best_pages as B  # noqa: E402
import build_today_pages as T  # noqa: E402
import sunset_months as S  # noqa: E402
import wave_months as W  # noqa: E402

ROOT = pathlib.Path(__file__).resolve().parent.parent
DATA = ROOT / "scripts/data/month_weather.json"
SITE = "https://oceansafety.app"
MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"]
HST = -10
SUN_YEAR = 2027

# name: how a sentence names the island. head: how the title does. lead: the area a sentence leads with,
# then the areas named after it, as indexes into the island's areas in month_weather.json.
# mid: how a sentence names each shore.
ISL = {
    "kauai": dict(name="Kauaʻi", head="Kauaʻi", on="on Kauaʻi", dir="guide", stem="kauai-in-", today="/today/", todays="Kauaʻi beach conditions today",
                  sun=("Līhuʻe", 21.98, -159.37), lead=0, short="Līhuʻe",
                  mid={"north": "the north shore", "east": "the east side", "south": "the south shore", "west": "the west side"}),
    "oahu": dict(name="Oʻahu", head="Oʻahu", on="on Oʻahu", dir="oahu/guide", stem="oahu-in-", today="/oahu/today/", todays="Oʻahu beach conditions today",
                 sun=("Honolulu", 21.31, -157.86), lead=0, short="Waikīkī",
                 mid={"north": "the North Shore", "east": "the windward side", "south": "the south shore", "west": "the leeward coast"}),
    "maui": dict(name="Maui", head="Maui", on="on Maui", dir="maui/guide", stem="maui-in-", today="/maui/today/", todays="Maui beach conditions today",
                 sun=("Kahului", 20.89, -156.47), lead=0, short="Kahului",
                 mid={"north": "the north shore", "west": "West Maui", "south": "South Maui", "east": "East Maui"}),
    "hawaii": dict(name="the Big Island", head="Big Island", on="on the Big Island", dir="big-island/guide", stem="big-island-in-", today="/big-island/today/",
                   todays="Big Island beach conditions today", sun=("Kailua-Kona", 19.64, -155.99), lead=0, short="Kona",
                   mid={"kona": "the Kona coast", "kohala": "the Kohala Coast", "hilo": "the Hilo side", "kau": "the Kaʻū coast"}),
}
# The pages that list the month pages by title: the island's guide list and its landing page.
HUBS = {"kauai": ("guide/index.html", "kauai/index.html"), "maui": ("maui/guide/index.html", "maui/index.html"),
        "oahu": ("oahu/guide/index.html", "oahu/index.html"), "hawaii": ("big-island/guide/index.html", "big-island/index.html")}
MOUNTAIN_FT = 1500          # a station above this is not a beach reading, so it stays out of the wettest and driest lines

e = lambda s: html.escape(str(s), quote=False)
TH = 'style="text-align:left;padding:6px;border-bottom:2px solid #0b485b"'
TD = 'style="padding:6px;border-bottom:1px solid #e5e7eb;vertical-align:top"'
TABLE = '<div style="overflow-x:auto"><table style="width:100%;border-collapse:collapse;font-size:14px">'


# A title test, set up on Dec 26 2026. Every title opens with the searched words. Half the pages then name the
# areas in the table, half say what the page holds. The halves alternate by month and by island, so each half has
# every month and every island in it. Read it in Search Console on Jan 15 2027: clicks per 1,000 views of each
# half, at a like place in the results. Then give all 48 pages the ending that won and delete the other.
TAIL_PLAIN = "Temperatures, Rain and Ocean"
TAIL_AREAS = {"kauai": "Princeville, Līhuʻe and West Side", "oahu": "Waikīkī and North Shore Averages",
              "maui": "Kāʻanapali, Kīhei and Hāna Averages", "hawaii": "Kona, Hilo and Kohala Averages"}


# The year tables on the four "weather month by month" guides. temp and rain: (index into the island's areas in
# month_weather.json, column head). where: what each column is, in words, so a short head is never a guess. A
# guide that quotes another gauge under the same place name says so here, so the two never read as a clash.
YEAR = {
    "kauai": dict(file="guide/kauai-weather-month-by-month.html",
                  temp=[(1, "Princeville"), (0, "Līhuʻe"), (2, "Poʻipū side"), (4, "West side")],
                  rain=[(1, "Princeville"), (0, "Līhuʻe"), (3, "Makaweli"), (4, "West side")],
                  where="Princeville is on the north shore. Līhuʻe is the airport, on the east side. The Poʻipū side station is at Māhāʻulepū, "
                        "next to Poʻipū. NOAA has no rain normal for it, so the rain table uses Makaweli, on the southwest coast west of "
                        "Hanapēpē. The west side station is at Barking Sands, past Kekaha."),
    "oahu": dict(file="oahu/guide/oahu-weather-month-by-month.html",
                 temp=[(0, "Waikīkī"), (3, "North Shore"), (2, "Kāneʻohe"), (4, "Ko Olina side")],
                 rain=[(0, "Waikīkī"), (3, "North Shore"), (2, "Kāneʻohe"), (4, "Ko Olina side")],
                 where="Waikīkī is NOAA's station in Waikīkī. The North Shore station is in Waimea Valley. The Ko Olina side station is Kalaeloa Airport, on the ʻEwa plain a few miles "
                       "from the resorts. Kāneʻohe is the station in Kāneʻohe town, on the windward side. The Kāneʻohe Bay station quoted "
                       "further down this page is a different gauge, out on the Mōkapu peninsula, and it is drier."),
    "maui": dict(file="maui/guide/maui-weather-month-by-month.html",
                 temp=[(2, "Kāʻanapali"), (4, "Wailea"), (0, "Kahului"), (5, "Hāna side")],
                 rain=[(2, "Kāʻanapali"), (3, "Kīhei"), (0, "Kahului"), (5, "Hāna side")],
                 where="The Kāʻanapali station is at Puʻukoliʻi, 400 feet up the slope behind the resorts. Wailea is the station at Mākena. "
                       "NOAA has no temperature normal for Kīhei, so Kīhei is in the rain table only. Kahului is the airport. The Hāna side "
                       "station is at Kīpahulu, past Hāna town. The Hāna Airport station quoted further down this page is a different gauge."),
    "hawaii": dict(file="big-island/guide/big-island-weather-month-by-month.html",
                   temp=[(0, "Kona Airport"), (1, "Kohala"), (4, "Hilo"), (5, "Volcano")],
                   rain=[(0, "Kona Airport"), (3, "South Kona"), (1, "Kohala"), (4, "Hilo"), (5, "Volcano")],
                   where="Kona Airport is at Keāhole, on the dry shoreline north of Kailua-Kona. The town gauges quoted further down this "
                         "page are wetter. South Kona is the station at Hōnaunau, by Two Step, and NOAA has no temperature normal for it. "
                         "Kohala is Puʻukoholā, by Kawaihae. Hilo is the airport. Volcano is the national park headquarters, 4,000 feet up."),
}


def names_areas(isl, m):
    """True for the half of the pages whose title names the areas."""
    return (m + list(ISL).index(isl)) % 2 == 0


def title_of(isl, m):
    # A long month drops the "and" and keeps every area, so the test above still compares the same two endings.
    t = f"{ISL[isl]['head']} Weather in {MONTHS[m]}: {TAIL_AREAS[isl] if names_areas(isl, m) else TAIL_PLAIN}"
    return t if len(t) <= 60 else ", ".join(t.rsplit(" and ", 1))


def deg(v):
    return f"{math.floor(v + 0.5)}°F"


def inches(v):
    """'0.5 inches', or 'less than 0.1 inches' for a normal that rounds to nothing."""
    return "less than 0.1 inches" if v < 0.05 else f"{v:.1f} inches"


def about(v):
    return inches(v) if v < 0.05 else f"about {inches(v)}"


def short_in(v):
    return "under 0.1 in" if v < 0.05 else f"{v:.1f} in"


def days(v):
    return "under 1" if v < 0.5 else str(math.floor(v + 0.5))


def on_days(v):
    """'on about 5 days', with the singular and 'on fewer than 1 day' where that is what the normal says."""
    n = math.floor(v + 0.5)
    return "on fewer than 1 day" if v < 0.5 else f"on about {n} day{'' if n == 1 else 's'}"


def sun(lat, lon, month):
    """Sunrise and sunset on the 15th in Hawaiʻi time, and the minutes between them (NOAA sunrise equation)."""
    jd = datetime.date(SUN_YEAR, month, 15).toordinal() + 1721424.5
    n = math.ceil(jd - 2451545.0 + 0.0008)
    js = n - lon / 360
    m = math.radians((357.5291 + 0.98560028 * js) % 360)
    c = 1.9148 * math.sin(m) + 0.02 * math.sin(2 * m) + 0.0003 * math.sin(3 * m)
    lam = math.radians((math.degrees(m) + c + 180 + 102.9372) % 360)
    transit = 2451545.0 + js + 0.0053 * math.sin(m) - 0.0069 * math.sin(2 * lam)
    dec = math.asin(math.sin(lam) * math.sin(math.radians(23.4397)))
    w = math.degrees(math.acos((math.sin(math.radians(-0.833)) - math.sin(math.radians(lat)) * math.sin(dec))
                               / (math.cos(math.radians(lat)) * math.cos(dec))))

    def clock(j):
        mins = round(((j + 0.5) % 1) * 1440 + HST * 60) % 1440
        h, mm = divmod(mins, 60)
        return f"{(h - 1) % 12 + 1}:{mm:02d} {'AM' if h < 12 else 'PM'}", mins
    (rise, r), (sets, s) = clock(transit - w / 360), clock(transit + w / 360)
    return rise, sets, s - r


def area_name(a):
    return f"{a['label']} ({a['at']})" if a["at"] else a["label"]


def month_link(isl, i, letters=None):
    """The month's name, or its first letters, linked to that month's page for the island."""
    cfg = ISL[isl]
    return f'<a href="/{cfg["dir"]}/{cfg["stem"]}{MONTHS[i].lower()}">{MONTHS[i][:letters]}</a>'


# How a sentence names an area whose table label is a side of the island.
SAY = {"North shore": "the north shore", "South shore": "the south shore", "West side": "the west side", "Southwest coast": "the southwest coast",
       "Windward side": "the windward side", "North Shore": "the North Shore", "Waiʻanae coast": "the Waiʻanae coast", "Hāna side": "the Hāna side",
       "Kona coast": "the Kona coast", "Kohala Coast": "the Kohala Coast", "Kaʻū coast": "the Kaʻū coast",
       "Līhuʻe and the east side": "Līhuʻe", "Kahului and central Maui": "Kahului", "Kōkeʻe, above Waimea Canyon": "Kōkeʻe", "Kula, upcountry": "Kula",
       "Wailea and Mākena": "the Wailea and Mākena area", "Ko Olina and ʻEwa": "the Ko Olina and ʻEwa area",
       "Kapalua and Nāpili": "the Kapalua and Nāpili area"}


def said(a, start=False):
    """The area as a sentence says it: 'the Hāna side (Kīpahulu)', or 'The Hāna side (Kīpahulu)' to open one."""
    name = SAY.get(a["label"], a["label"])
    name = name[0].upper() + name[1:] if start else name
    return f"{name} ({a['at']})" if a["at"] else name


def sea_level(areas):
    return [a for a in areas if a["elev_ft"] < MOUNTAIN_FT]


def lead_bits(isl, I, m):
    """The first sentences of the page and its search description, both from the same numbers."""
    A, M = I["areas"], MONTHS[m]
    a = A[ISL[isl]["lead"]]
    sst = deg(sea(I)[m])
    r = lambda i: inches(A[i]["prcp"][m])
    ra = lambda i: about(A[i]["prcp"][m])
    head = ISL[isl]["head"]
    first = f"{head} weather in {M}: {ISL[isl]['short']} averages a high of {deg(a['tmax'][m])} and a low of {deg(a['tmin'][m])}, with {about(a['prcp'][m])} of rain."
    short = f"{head} weather in {M}: {ISL[isl]['short']} averages {deg(a['tmax'][m])} highs, {deg(a['tmin'][m])} lows and {inches(a['prcp'][m])} of rain."
    if isl == "kauai":
        second = f"The north shore at Princeville gets {ra(1)} and the west side past Kekaha {ra(4)}."
        short2 = f"Princeville gets {r(1)}, the west side {r(4)}."
    elif isl == "oahu":
        second = f"The windward side at Kāneʻohe gets {ra(2)}."
        short2 = f"The windward side at Kāneʻohe gets {r(2)}."
    elif isl == "maui":
        second = f"Kīhei gets {ra(3)} and the Hāna side {ra(5)}."
        short2 = f"Kīhei gets {r(3)}, the Hāna side {r(5)}."
    else:
        h = A[4]
        second = f"Hilo averages a high of {deg(h['tmax'][m])} and a low of {deg(h['tmin'][m])}, with {ra(4)}."
        short2 = f"Hilo averages {deg(h['tmax'][m])}, {deg(h['tmin'][m])} and {r(4)}."
    intro = f"{first} {second} The ocean is about {sst}."
    desc = f"{short} {short2} Ocean near {sst}."
    if len(desc) > 160:
        desc = f"{short} {short2}"
    return intro, desc, sst


def facts(isl, I, m):
    A, M, cfg = I["areas"], MONTHS[m], ISL[isl]
    out = []
    picks = {"kauai": (0, 1), "oahu": (0, 2), "maui": (0, 5), "hawaii": (0, 4)}[isl]
    for i in picks:
        a = A[i]
        d = f" {on_days(a['days'][m])}" if a["days"] else ""
        out.append(f"{area_name(a)} in {M}: average high {deg(a['tmax'][m])}, low {deg(a['tmin'][m])}, "
                   f"{inches(a['prcp'][m])} of rain{d} (NOAA 1991 to 2020 normals).")
    out.append(f"Ocean temperature in {M}: about {deg(sea(I)[m])} (NOAA satellite record, 2003 to 2025).")
    rise, sets, mins = sun(cfg["sun"][1], cfg["sun"][2], m + 1)
    out.append(f"Daylight in mid {M} at {cfg['sun'][0]}: sunrise about {rise}, sunset about {sets}, {mins // 60} hours {mins % 60} minutes.")
    return "<!-- mw:facts -->" + "".join(f"<li>{e(x)}</li>" for x in out) + "<!-- /mw:facts -->"


def weather(isl, I, m):
    A, M, cfg = I["areas"], MONTHS[m], ISL[isl]
    low = [a for a in sea_level(A) if a["prcp"]]
    dry, wet = min(low, key=lambda a: a["prcp"][m]), max(low, key=lambda a: a["prcp"][m])
    temps = [a["tmax"][m] for a in sea_level(A) if a["tmax"]]
    p = (f"<p>The weather {e(cfg['on'])} in {M} depends on which side of the island you are on. In NOAA's 30 year averages, the driest area "
         f"near sea level in the table is {e(said(dry))}, at {inches(dry['prcp'][m])} of rain for the month, and the wettest is "
         f"{e(said(wet))}, at {inches(wet['prcp'][m])}. Average highs near sea level run from {deg(min(temps))} to {deg(max(temps))}.</p>")
    star = False
    rows = f"<tr><th {TH}>Area</th><th {TH}>Average high</th><th {TH}>Average low</th><th {TH}>Rain</th><th {TH}>Days with rain</th></tr>"
    for a in A:
        est = "*" if any(k in a["est"] for k in ("tmax", "tmin")) else ""
        star = star or bool(est)
        cells = [e(area_name(a)),
                 deg(a["tmax"][m]) + est if a["tmax"] else "",
                 deg(a["tmin"][m]) + est if a["tmin"] else "",
                 short_in(a["prcp"][m]) if a["prcp"] else "",
                 days(a["days"][m]) if a["days"] else ""]
        rows += "<tr>" + "".join(f"<td {TD}>{c}</td>" for c in cells) + "</tr>"
    note = ("<p>Source: NOAA 1991 to 2020 climate normals, the official averages for those 30 years, by weather station. Some stations do not "
            "have all 30 years on record, and NOAA adjusts for the gaps where it can. A day with rain is any day "
            "with 0.01 inch or more, so one passing shower counts. A blank means NOAA has no normal for that station."
            + (" An asterisk marks a temperature NOAA estimated from a short record and nearby stations." if star else "")
            + " Averages are not a forecast.</p>")
    a = A[cfg["lead"]]
    pm, nm = (m - 1) % 12, (m + 1) % 12
    wm, dm = max(range(12), key=lambda i: a["prcp"][i]), min(range(12), key=lambda i: a["prcp"][i])
    here = f"At {e(cfg['short'])}"
    linked = {m}                          # each other month is linked once, to its own page, and this month never

    def mo(i):
        if i in linked:
            return MONTHS[i]
        linked.add(i)
        return month_link(isl, i)
    cmp_ = (f"<p>{here}, {mo(pm)} averages a high of {deg(a['tmax'][pm])} with {inches(a['prcp'][pm])} of rain, and {mo(nm)} "
            f"{deg(a['tmax'][nm])} with {inches(a['prcp'][nm])}. {mo(wm)} is the wettest month of the year there at {inches(a['prcp'][wm])} "
            f"and {mo(dm)} the driest at {inches(a['prcp'][dm])}.</p>")
    return f"<!-- mw:weather -->{p}{TABLE}{rows}</table></div>{note}{cmp_}<!-- /mw:weather -->"


def sea(I):
    """Mean sea temperature by month over the island's shores."""
    return [sum(s["sst_f"][i] for s in I["shores"]) / len(I["shores"]) for i in range(12)]


def ocean(isl, I, m):
    M, cfg, year = MONTHS[m], ISL[isl], sea(I)
    lo, hi = min(I["shores"], key=lambda s: s["sst_f"][m]), max(I["shores"], key=lambda s: s["sst_f"][m])
    cold, warm = min(range(12), key=lambda i: year[i]), max(range(12), key=lambda i: year[i])
    side = (f", from {deg(lo['sst_f'][m])} off {cfg['mid'][lo['key']]} to {deg(hi['sst_f'][m])} off {cfg['mid'][hi['key']]}"
            if deg(lo["sst_f"][m]) != deg(hi["sst_f"][m]) else " on every side of the island")
    p = (f"<p>The ocean around {e(cfg['name'])} averages about {deg(year[m])} in {M}{e(side)}. Over the year it runs from about {deg(year[cold])} "
         f"in {MONTHS[cold]} to about {deg(year[warm])} in {MONTHS[warm]}. That is the sea surface temperature in open water a few miles offshore, "
         "from the NOAA Coral Reef Watch satellite record for 2003 to 2025. It is an average, not a reading for today.</p>")
    return f"<!-- mw:ocean -->{p}<!-- /mw:ocean -->"


@functools.cache
def towers(key):
    """the beaches on the island's sunset page that have a lifeguard tower"""
    return [b for b in B.sun_rows(key) if T.guarded(b)]


def by_side(isl, rows):
    """'at Kekaha and Poʻipū', or side by side of the island where that would be a long row of names"""
    if len(rows) < 9:
        return f"at {B.brief(rows)}"
    sides = (("South Shore", "south"), ("Leeward", "west"), ("North Shore", "north"), ("Windward", "east"))
    here = [(shore, [b for b in rows if b["r"] == r]) for r, shore in sides]
    parts = [f"on {ISL[isl]['mid'][shore]} at {B.brief(some)}" for shore, some in here if some]
    return "; ".join(parts[:-1]) + "; and " + parts[-1] if len(parts) > 1 else parts[0]


def sunset(isl, m):
    """The question on sunsets: the time on the first and the last day of the month, what the sun goes down into at the beaches with a
    lifeguard tower, and the way to the page with every beach and its dates (scripts/build_best_pages.py)."""
    key, M = {"hawaii": "big-island"}.get(isl, isl), MONTHS[m]
    place, bid = B.SUNSET[key]["at"]
    pin = S.load(isl)[bid]["pin"]
    first = datetime.date(SUN_YEAR, m + 1, 1)
    last = (first + datetime.timedelta(31)).replace(day=1) - datetime.timedelta(1)
    at = lambda d: S.hour(S.clock(d.timetuple().tm_yday, *pin), full=True).replace("pm", " PM")  # noqa: E731
    by = B.sun_into(key, towers(key), first.replace(day=15).timetuple().tm_yday)
    over = [w for w in by if w not in ("shut", "land")]
    where = [("into the ocean " if w == "ocean" else f"behind {S.NAMES[w]} ") + by_side(isl, by[w]) for w in over]
    text = (f"At {place} the sun sets at {at(first)} on {M} 1 and at {at(last)} on {M} {last.day}. In the middle of the month, at the beaches "
            f"with a lifeguard tower, it goes down {', '.join(where[:-1])}{', and ' if where[1:] else ''}{where[-1]}. "
            + (f"The land is in the way at {B.brief(by['land'])}. " if by.get("land") else "")
            + (f"At {B.brief(by['shut'])} the park closes before sunset. " if by.get("shut") else "")
            + "".join(f"{S.BOOK[isl, b['id']]} " for w in over for b in by[w] if (isl, b["id"]) in S.BOOK)
            + "Lifeguards often leave before the sun is down, so watch from dry sand. For the other beaches and the dates, see ")
    page = B.SUNSET[key]["title"]
    return (f"What time is sunset {ISL[isl]['on']} in {M}, and where can you see it?",
            f'{e(text)}<a href="/{key}/best/{key}-sunset-beaches">{e(page)}</a>.', f"{text}{page}.")


@functools.cache
def wave_rows(isl):
    """the beaches of the island's table of waves: those with a lifeguard tower that are open and that the app does not flag"""
    key = {"hawaii": "big-island"}.get(isl, isl)
    return [(b, r) for b in B.S.beaches_for(key) if T.guarded(b) and not b.get("park_closed") and not W.flagged(b, isl) for r in [W.at(isl, b["id"])] if r]


def wave_table(isl, m):
    """under the answer on the waves: how high they stand off the beaches with a lifeguard tower, smallest first"""
    key, M = {"hawaii": "big-island"}.get(isl, isl), MONTHS[m]
    rows = sorted(wave_rows(isl), key=lambda x: (x[1]["typical"][m], x[1]["one_in_ten"][m], B.S.nm(x[0])))
    return (f"{TABLE}<tr><th {TH}>Beaches with a lifeguard tower</th><th {TH}>Typical day in {M}</th><th {TH}>One day in ten goes over</th></tr>"
            + "".join(f'<tr><td {TD}><a href="{B.ISLANDS[key]["page"](b["id"])}">{e(B.S.nm(b))}</a></td><td {TD}>{W.num(r["typical"][m])} ft</td>'
                      f'<td {TD}>{W.num(r["one_in_ten"][m])} ft</td></tr>' for b, r in rows)
            + "</table></div><p>Open water about half a mile out, smallest waves first. Beaches that OceanSafe flags as hazard beaches are not in "
              "this table.</p>")


def questions(isl, I, m):
    """(question, answer as HTML, answer as plain text, what stands under the answer) for the five sections and the FAQ data."""
    A, M, cfg = I["areas"], MONTHS[m], ISL[isl]
    low = [a for a in sea_level(A) if a["prcp"]]
    dry, wet = min(low, key=lambda a: a["prcp"][m]), max(low, key=lambda a: a["prcp"][m])
    d = lambda a: f", with rain {on_days(a['days'][m])}" if a["days"] else ""
    rain = (f"It depends on the side. {said(wet, True)} averages {inches(wet['prcp'][m])} of rain in {M}{d(wet)}. "
            f"{said(dry, True)} averages {inches(dry['prcp'][m])}{d(dry)}. A day with rain is any day with 0.01 inch or more, "
            "so one passing shower counts. These are NOAA's 1991 to 2020 averages, not a forecast.")
    year = sea(I)
    cold, warm = min(range(12), key=lambda i: year[i]), max(range(12), key=lambda i: year[i])
    water = (f"About {deg(year[m])}. Over the year the ocean around {cfg['name']} runs from about {deg(year[cold])} in {MONTHS[cold]} to about "
             f"{deg(year[warm])} in {MONTHS[warm]}. That is the NOAA Coral Reef Watch satellite average for 2003 to 2025, measured in open water. "
             "Shallow water close to shore can run warmer or cooler than that.")
    T = [a for a in sea_level(A) if a["tmax"]]
    hot = (f"Near sea level, average highs in {M} run from {deg(min(a['tmax'][m] for a in T))} to {deg(max(a['tmax'][m] for a in T))} and average "
           f"lows from {deg(min(a['tmin'][m] for a in T))} to {deg(max(a['tmin'][m] for a in T))}, depending on the side of the island.")
    up = [a for a in A if a["elev_ft"] >= MOUNTAIN_FT and a["tmax"]]
    if up:
        hot += " " + " ".join(f"{said(a, True)} averages a high of {deg(a['tmax'][m])} and a low of {deg(a['tmin'][m])}." for a in up)
    hot += " These are NOAA's 1991 to 2020 averages."
    waves = W.month_answer(isl, m)
    return [(f"Does it rain a lot {cfg['on']} in {M}?", e(rain), rain, ""),
            (f"How hot is it {cfg['on']} in {M}?", e(hot), hot, ""),
            (f"What is the water temperature around {cfg['name']} in {M}?", e(water), water, ""),
            (f"How big are the waves {cfg['on']} in {M}?", W.link(e(waves)), waves, wave_table(isl, m)),
            (*sunset(isl, m), "")]


def faq_html(qs):
    return "<!-- mw:faq -->" + "".join(f'<section class="sec"><h2>{e(q)}</h2><p>{a}</p>{under}</section>' for q, a, _, under in qs) + "<!-- /mw:faq -->"


SOURCES = [("https://coralreefwatch.noaa.gov/product/5km/index_5km_sst.php", "coralreefwatch.noaa.gov/product/5km/index_5km_sst.php")]
OLD_FACT = re.compile(r"<li>[^<]*average high \d+°F, low \d+°F, about [\d.]+ inches of rain \(NOAA 1991 to 2020 normals\)\.</li>")
OLD_LEAD = re.compile(r"^.*?inches of rain\.\s*(?:That makes it the (?:wettest|driest) month of the year there\.\s*)?", re.S)
OLD_NOTE = re.compile(r"^These are 30 year averages from NOAA for (?:the airport stations, which sit on the dry side(?: at Kona and the wet side at Hilo)?\. "
                      r"Windward and mountain areas are wetter and cooler\.|Līhuʻe Airport on the east side\. The north shore around Hanalei and Princeville "
                      r"is wetter, the south shore around Poʻipū is drier, and Kōkeʻe at the top of Waimea Canyon is much cooler\.)\s*")
OLD_MORE = " for the other sides of the island."
LD_RE = re.compile(r'(<script type="application/ld\+json">)(.*?)(</script>)', re.S)
TITLE_RE = re.compile(r"<title>[^<]*</title>")
OGT_RE = re.compile(r'(<meta property="og:title" content=")[^"]*(")')
DESC_RE = re.compile(r'(<meta (?:name="description"|property="og:description") content=")[^"]*(")')
H1_RE = re.compile(r"<h1>[^<]*</h1>")


def swap(h, name, block, first):
    """Replace the block between the marks, or place it with first(h) when the page has none yet."""
    rx = re.compile(rf"<!-- mw:{name} -->.*?<!-- /mw:{name} -->", re.S)
    return rx.sub(lambda _: block, h, count=1) if rx.search(h) else first(h)


def must(rx, h, what, flags=0):
    m = re.search(rx, h, flags)
    if not m:
        raise SystemExit(f"page has no {what}: the template changed, so nothing was written")
    return m


def page(h, isl, I, m, today):
    """The page with this month's record written in. dateModified moves only when the text did."""
    M, title = MONTHS[m], title_of(isl, m)
    intro, desc, _ = lead_bits(isl, I, m)
    qs = questions(isl, I, m)
    out = TITLE_RE.sub(lambda _: f"<title>{e(title)}</title>", h, count=1)
    out = OGT_RE.sub(lambda x: x[1] + html.escape(title, quote=True) + x[2], out)
    out = DESC_RE.sub(lambda x: x[1] + html.escape(desc, quote=True) + x[2], out)
    out = H1_RE.sub(lambda _: f"<h1>{e(title)}</h1>", out, count=1)

    def first_intro(s):
        x = must(r'(<p class="intro">)(.*?)(</p>)', s, "intro", re.S)
        if not OLD_LEAD.match(x[2]):
            raise SystemExit(f"{isl} {M}: the intro does not open with the station sentence")
        return s[:x.start()] + x[1] + f"<!-- mw:intro -->{e(intro)}<!-- /mw:intro --> " + OLD_LEAD.sub("", x[2], count=1) + x[3] + s[x.end():]
    out = swap(out, "intro", f"<!-- mw:intro -->{e(intro)}<!-- /mw:intro -->", first_intro)

    def first_facts(s):
        x = must(r'(<div class="facts"><h2>Quick facts</h2><ul>)(.*?)(</ul></div>)', s, "Quick facts box", re.S)
        return s[:x.start()] + x[1] + facts(isl, I, m) + OLD_FACT.sub("", x[2]) + x[3] + s[x.end():]
    out = swap(out, "facts", facts(isl, I, m), first_facts)

    def first_weather(s):
        x = must(rf'(<section class="sec"><h2>Weather in {M}</h2>)(.*?)(</section>)', s, f"Weather in {M} section", re.S)
        ps = re.findall(r"<p>(.*?)</p>", x[2], re.S)
        if len(ps) != 3 or not OLD_NOTE.match(ps[1]):
            raise SystemExit(f"{isl} {M}: the weather section is not the three paragraphs this script expects")
        keep = OLD_NOTE.sub("", ps[1], count=1)
        more = ps[2].replace(OLD_MORE, " for the rest of the year.")       # the table now shows the other sides
        return s[:x.start()] + x[1] + weather(isl, I, m) + (f"<p>{keep}</p>" if keep else "") + f"<p>{more}</p>" + x[3] + s[x.end():]
    out = swap(out, "weather", weather(isl, I, m), first_weather)

    def first_ocean(s):
        x = must(rf'(<section class="sec"><h2>The ocean in {M}</h2>.*?)(</section>)', s, f"The ocean in {M} section", re.S)
        return s[:x.start()] + x[1] + ocean(isl, I, m) + x[2] + s[x.end():]
    out = swap(out, "ocean", ocean(isl, I, m), first_ocean)

    def first_faq(s):
        x = must(r'<section class="sec"><h2>What to book</h2>', s, "What to book section")
        return s[:x.start()] + faq_html(qs) + s[x.start():]
    out = swap(out, "faq", faq_html(qs), first_faq)

    for url, label in [*SOURCES, W.about_model(isl)]:
        if url not in out:
            x = must(r'(<details class="src"><summary>Sources</summary><ul>.*?)(</ul></details>)', out, "Sources list", re.S)
            out = out[:x.start()] + x[1] + f'<li><a href="{url}" target="_blank" rel="noopener nofollow">{label}</a></li>' + x[2] + out[x.end():]

    def ld(x, date=None):
        g = json.loads(x[2])
        spaced = '": "' in x[2]
        art = next(n for n in g["@graph"] if n.get("@type") == "Article")
        art["headline"], art["description"] = title, desc
        if date:
            art["dateModified"] = date
        g["@graph"] = [n for n in g["@graph"] if n.get("@type") != "FAQPage"]
        g["@graph"].append({"@type": "FAQPage", "mainEntity": [
            {"@type": "Question", "name": q, "acceptedAnswer": {"@type": "Answer", "text": t}} for q, _, t, _ in qs]})
        return x[1] + (json.dumps(g, ensure_ascii=False) if spaced else json.dumps(g, ensure_ascii=False, separators=(",", ":"))) + x[3]
    must(LD_RE, out, "page data")
    out = LD_RE.sub(ld, out, count=1)
    if out != h:
        out = LD_RE.sub(lambda x: ld(x, today), out, count=1)
    return out


# The year tables have six columns, so they are set a little tighter than the month table to fit a phone.
YTH = 'style="text-align:left;padding:6px 4px;border-bottom:2px solid #0b485b"'
YTD = 'style="padding:6px 4px;border-bottom:1px solid #e5e7eb;vertical-align:top;white-space:nowrap"'
CAP = 'style="text-align:left;font-weight:700;padding:0 4px 6px;color:#2b3635"'
# five beaches side by side on a phone 360 px wide
WTH = 'style="text-align:left;vertical-align:bottom;padding:6px 3px;border-bottom:2px solid #0b485b;font-size:12.5px"'
WTD = 'style="padding:6px 3px;border-bottom:1px solid #e5e7eb;vertical-align:top;white-space:nowrap"'
YTABLE = '<div style="overflow-x:auto;margin:10px 0 14px"><table style="width:100%;border-collapse:collapse;font-size:13.5px">'
COUNT = {3: "three", 4: "four", 5: "five", 6: "six"}
YEAR_SOURCES = [("https://www.ncei.noaa.gov/access/us-climate-normals/", "ncei.noaa.gov/access/us-climate-normals"),
                ("https://coralreefwatch.noaa.gov/product/5km/index_5km_sst.php", "coralreefwatch.noaa.gov/product/5km/index_5km_sst.php")]
whole = lambda v: str(math.floor(v + 0.5))


def year(isl, I):
    """The whole year for the island's weather month by month guide: highs and lows, rain and the ocean, each month linked."""
    A, cfg, Y = I["areas"], ISL[isl], YEAR[isl]
    est = lambda i: any(k in A[i]["est"] for k in ("tmax", "tmin"))
    th = lambda t: f"<th {YTH}>{e(t)}</th>"
    ocean_f = sea(I)
    rows = ""
    for m in range(12):
        cells = [f"{whole(A[i]['tmax'][m])} / {whole(A[i]['tmin'][m])}" for i, _ in Y["temp"]] + [whole(ocean_f[m])]
        rows += f"<tr><td {YTD}>{month_link(isl, m)}</td>" + "".join(f"<td {YTD}>{c}</td>" for c in cells) + "</tr>"
    temps = (f"{YTABLE}<caption {CAP}>Average high and low by month, °F</caption><tr>{th('Month')}"
             + "".join(th(n + ("*" if est(i) else "")) for i, n in Y["temp"]) + f"{th('Sea')}</tr>{rows}</table></div>")
    rows = ""
    for m in range(12):
        cells = ["under 0.1" if A[i]["prcp"][m] < 0.05 else f"{A[i]['prcp'][m]:.1f}" for i, _ in Y["rain"]]
        rows += f"<tr><td {YTD}>{month_link(isl, m)}</td>" + "".join(f"<td {YTD}>{c}</td>" for c in cells) + "</tr>"
    rows += f"<tr><td {YTD}><strong>Year</strong></td>" + "".join(f"<td {YTD}><strong>{sum(A[i]['prcp']):.1f}</strong></td>" for i, _ in Y["rain"]) + "</tr>"
    rain = (f"{YTABLE}<caption {CAP}>Average rain by month, inches</caption><tr>{th('Month')}"
            + "".join(th(n) for _, n in Y["rain"]) + f"</tr>{rows}</table></div>")
    parts = COUNT[len({i for i, _ in Y["temp"] + Y["rain"]})]
    lead = (f"<p>NOAA's 30 year averages for {parts} parts of {e(cfg['name'])}, with the average sea temperature. Pick a month for every "
            "area, the days with rain and the daylight that month.</p>")
    shown = {i for i, _ in Y["temp"]}
    up = []
    for i, a in enumerate(A):
        if a["elev_ft"] >= MOUNTAIN_FT and a["tmax"] and i not in shown:
            c, w = min(range(12), key=lambda k: a["tmax"][k]), max(range(12), key=lambda k: a["tmax"][k])
            up.append(f"{said(a, True)} averages a high of {deg(a['tmax'][c])} and a low of {deg(a['tmin'][c])} in {MONTHS[c]}, "
                      f"and {deg(a['tmax'][w])} and {deg(a['tmin'][w])} in {MONTHS[w]}.")
    high = f'<p style="margin-top:8px">Higher up it is cooler in every month. {e(" ".join(up))}</p>' if up else ""
    note = ('<p style="margin-top:8px">Source: NOAA 1991 to 2020 climate normals, the official averages for those 30 years, by weather '
            "station. Some stations do not have all 30 years on record, and NOAA adjusts for the gaps where it can. The sea column is the "
            "surface temperature in open water a few miles offshore, from the NOAA Coral Reef Watch satellite record for 2003 to 2025. "
            "The year row is the sum of the twelve months."
            + (" An asterisk marks temperatures NOAA estimated from a short record and nearby stations." if any(est(i) for i, _ in Y["temp"]) else "")
            + " Averages are not a forecast.</p>")
    return (f'<!-- mw:year --><section class="sec"><h2>{e(cfg["head"])} weather by month: temperature, rain and ocean</h2>{lead}{temps}{rain}'
            f"<p>{e(Y['where'])}</p>{high}{note}</section><!-- /mw:year -->")


def wave_year_table(isl):
    """the waves of the year at five beaches of the island (W.SHOWN), each month and each beach linked"""
    key = {"hawaii": "big-island"}.get(isl, isl)
    shown = [(name, side, bid, W.at(isl, bid)) for bid, (name, side) in W.SHOWN[isl].items()]
    head = "".join(f'<th {WTH}><a href="{B.ISLANDS[key]["page"](bid)}">{e(name).replace(chr(0xad), "&shy;")}</a><br>'
                   f'<span style="font-weight:400;font-size:11.5px">{e(side)}</span></th>' for name, side, bid, _ in shown)
    rows = "".join(f"<tr><td {WTD}>{month_link(isl, m, 3)}</td>" + "".join(f"<td {WTD}>{W.cell(r, m)}</td>" for *_, r in shown) + "</tr>" for m in range(12))
    return (f"{YTABLE}<caption {CAP}>Wave height by month, feet: typical day / one day in ten over</caption><tr><th {WTH} aria-label=\"Month\"></th>{head}</tr>"
            f"{rows}</table></div>")


def wave_year(isl):
    """The block for the island's surf season guide."""
    also = f" {W.also(isl)}" if W.also(isl) else ""
    return (f'<!-- mw:waves --><section class="sec"><h2>{e(ISL[isl]["head"])} waves by month</h2><p>How high the waves stand off five beaches in each '
            f"month, from the University of Hawaiʻi's wave model, {W.years()}. The first number is a typical day, the second the height that one day "
            f'in ten goes over.</p>{wave_year_table(isl)}<p style="margin-top:8px">{W.link(e(W.OPEN_WATER + also + W.EVERY))}</p></section><!-- /mw:waves -->')


def guide_page(h, name, block, sources, today):
    """A guide with a table of the year written in under its Quick facts. dateModified moves only when the text did."""
    def first(s):
        x = must(r'<div class="facts"><h2>Quick facts</h2><ul>.*?</ul></div>', s, "Quick facts box", re.S)
        return s[:x.end()] + "\n" + block + s[x.end():]
    out = swap(h, name, block, first)
    for url, label in sources:
        if url not in out:
            x = must(r'(<details class="src"><summary>Sources</summary><ul>.*?)(</ul></details>)', out, "Sources list", re.S)
            out = out[:x.start()] + x[1] + f'<li><a href="{url}" target="_blank" rel="noopener nofollow">{label}</a></li>' + x[2] + out[x.end():]
    if out != h:
        def ld(x):
            g = json.loads(x[2])
            spaced = '": "' in x[2]
            next(n for n in g["@graph"] if n.get("@type") == "Article")["dateModified"] = today
            return x[1] + (json.dumps(g, ensure_ascii=False) if spaced else json.dumps(g, ensure_ascii=False, separators=(",", ":"))) + x[3]
        must(LD_RE, out, "page data")
        out = LD_RE.sub(ld, out, count=1)
    return out


def lists():
    """{path: new text} for every list that names a month page by its old title. Empty when all are in line."""
    out = {}
    llms = old_llms = (ROOT / "llms.txt").read_text(encoding="utf-8")
    for isl, cfg in ISL.items():
        titles = {f"{cfg['stem']}{M.lower()}": title_of(isl, m) for m, M in enumerate(MONTHS)}
        p = ROOT / f"scripts/data/guide_content_{isl}.json"
        raw = p.read_text(encoding="utf-8")
        guides = json.loads(raw)
        found = [g for g in guides if g.get("slug") in titles]
        if len(found) != 12:
            raise SystemExit(f"{p.name} holds {len(found)} of the 12 month pages")
        for g in found:
            g["title"] = titles[g["slug"]]
        new = json.dumps(guides, ensure_ascii=False, indent=1) + ("\n" if raw.endswith("\n") else "")
        if new != raw:
            out[p] = new
        for hub in HUBS[isl]:
            p = ROOT / hub
            h = old = p.read_text(encoding="utf-8")
            for slug, t in titles.items():
                rx = re.compile(rf'(<a class="row" href="/{re.escape(cfg["dir"])}/{slug}"><(span|div) class="nm">)[^<]*(</\2>)')
                h, n = rx.subn(lambda x: x[1] + e(t) + x[3], h)
                if n != 1:
                    raise SystemExit(f"{hub} lists /{cfg['dir']}/{slug} {n} times, not once")
            if h != old:
                out[p] = h
        for slug, t in titles.items():                # llms.txt lists the month pages of some islands only
            llms = re.sub(rf"^(\s*- ).*(: {re.escape(SITE)}/{re.escape(cfg['dir'])}/{slug})$", lambda x: x[1] + t + x[2], llms, flags=re.M)
    if llms != old_llms:
        out[ROOT / "llms.txt"] = llms
    return out


def targets():
    for isl, cfg in ISL.items():
        for m, M in enumerate(MONTHS):
            yield isl, m, ROOT / cfg["dir"] / f"{cfg['stem']}{M.lower()}.html"


def guides(data):
    """(page, name of the marks, the block, its sources) for the eight guides that carry a table of the year"""
    for isl, cfg in ISL.items():
        yield ROOT / YEAR[isl]["file"], "year", year(isl, data[isl]), YEAR_SOURCES
        yield ROOT / cfg["dir"] / f"{cfg['stem'].removesuffix('-in-')}-surf-season-when-each-shore-is-calm.html", "waves", wave_year(isl), [W.about_model(isl)]


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--dry-run", action="store_true")
    a = ap.parse_args()
    data = json.loads(DATA.read_text(encoding="utf-8"))["islands"]
    today = (datetime.datetime.now(datetime.timezone.utc) + datetime.timedelta(hours=HST)).date().isoformat()
    changed = []
    for isl, m, p in targets():
        h = p.read_text(encoding="utf-8")
        new = page(h, isl, data[isl], m, today)
        if new != h:
            changed.append(p)
            if not a.dry_run:
                p.write_text(new, encoding="utf-8")
    years = []
    for p, name, block, sources in guides(data):
        h = p.read_text(encoding="utf-8")
        new = guide_page(h, name, block, sources, today)
        if new != h:
            years.append(p)
            if not a.dry_run:
                p.write_text(new, encoding="utf-8")
    listed = lists()
    if not a.dry_run:
        for p, text in listed.items():
            p.write_text(text, encoding="utf-8")
        dated = changed + years + [p for p in listed if p.name == "index.html" and p.parent.name == "guide"]    # the landing pages are dated by the daily job
        if dated:
            sm = ROOT / "sitemap.xml"
            x = sm.read_text(encoding="utf-8")
            for p in dated:
                rel = p.relative_to(ROOT).as_posix()
                loc = f"{SITE}/{rel[:-10] if rel.endswith('/index.html') else rel[:-5]}"
                x, n = re.subn(rf"(<loc>{re.escape(loc)}</loc>\s*<lastmod>)[^<]*(</lastmod>)", rf"\g<1>{today}\g<2>", x)
                if n != 1:
                    raise SystemExit(f"{loc} is not in sitemap.xml exactly once")
            sm.write_text(x, encoding="utf-8")
    verb = "would change" if a.dry_run else "changed"
    print(f"{len(changed)} of 48 month pages {verb}, {len(years)} of 8 guides with a table of the year {verb}, {len(listed)} lists {verb}")


if __name__ == "__main__":
    main()
