#!/usr/bin/env python3
"""Write today's readings into the beach pages so they can be read without running scripts.

Why: the conditions card on every beach page is filled in by the visitor's
browser. Search and assistant crawlers (OAI-SearchBot, PerplexityBot, ClaudeBot)
do not run scripts, so the only text they get from the card is "Reading today's
ocean conditions". This script asks what the page asks, the wind and the weather
at Open-Meteo and the surf at our own server, and writes the answer into the page
as plain sentences. In a browser the page's own script still replaces it with live values.

Rules this script keeps
  * Readings and a time stamp only. Never a verdict. A reading stays true as a
    statement about that time; a verdict goes stale.
  * If a reading cannot be fetched, the page says there is no reading and when it
    was asked. A stale or made up number is never left in place.
  * A value the feed did not return is named as missing, never filled in.
  * Cadence: early morning, near midday and early evening Hawaiʻi time, so every reading carries its time.
  * National Weather Service alerts are listed only when the service returns
    them. The page never says there are no alerts.
  * Google shows its stored copy of a page for a week or more. So the dated lines in the
    glance box and the live card carry data-nosnippet, the title has no date, and the search
    description names an alert that is in effect but never says there is none and never
    carries a wave or wind number. An alert with its end time and a State water advisory with the
    day it was still open are the dated lines left open.
  * The official word comes first on a beach page: the surf alert, then the National Weather
    Service surf forecast for that shore, then our own reading.
  * The four island pages open with the answer to "where is the water calmest right now",
    written by scripts/calm_now.inc.js: the surf alert, then the National Weather Service
    surf forecast by shore, then every beach with the lowest surf first.
  * dateModified and the sitemap lastmod move only for pages that really changed.

Run by .github/workflows/daily-freshness.yml. Usage:
    python3 scripts/prerender_conditions.py            # fetch and write
    python3 scripts/prerender_conditions.py --dry-run  # fetch and report, write nothing
    python3 scripts/prerender_conditions.py --fixture scripts/data/prerender-fixture.json   # no network, for tests
"""
import argparse
import datetime
import hashlib
import html
import json
import pathlib
import re
import subprocess
import sys
import tempfile
import time
import urllib.parse
import urllib.request

import surf_forecast as SF
import surf_seen as SEEN
from no_road import apart

ROOT = pathlib.Path(__file__).resolve().parent.parent
SITE = "https://oceansafety.app"
HST = datetime.timezone(datetime.timedelta(hours=-10))
UA = {"User-Agent": "OceanSafe-prerender/1.0", "Accept": "application/geo+json, application/json"}
e = html.escape

# tree on disk -> (island name, words that pick this island's zones out of an NWS alert)
TREES = {
    "today": ("Kauaʻi", ("kauai", "niihau")),
    "oahu/today": ("Oʻahu", ("oahu", "waianae", "koolau", "honolulu", "olomana", "ewa plain")),
    "maui/today": ("Maui", ("maui", "haleakala", "kipahulu", "kahoolawe", "maalaea", "pailolo", "alenuihaha")),
    "big-island/today": ("Hawaiʻi Island", ("big island", "kona", "kohala", "hilo", "puna", "kau", "hamakua", "alenuihaha")),
}
ALERT_WORDS = ("surf", "rip current", "flood", "tsunami", "hurricane", "tropical storm", "storm surge", "wind", "gale",
               "small craft", "marine", "seas", "swell")

FORECAST = ("https://api.open-meteo.com/v1/forecast?latitude={lat}&longitude={lon}"
            "&current=temperature_2m,precipitation,wind_speed_10m,wind_gusts_10m,wind_direction_10m,uv_index"
            "&daily=wind_speed_10m_max,wind_gusts_10m_max,uv_index_max,precipitation_sum"
            "&temperature_unit=fahrenheit&wind_speed_unit=mph&precipitation_unit=inch&timezone=Pacific%2FHonolulu&forecast_days=1")
# The surf at every beach of an island, worked out by our own server with the app's formula, so a page and the app never give two numbers
# (surfReadings in netlify/functions/wx.mjs): beach id -> [feet now, highest today, the open sea off its side, seconds apart].
SURF = SITE + "/api/wx?k=surf&island="
ALERTS = "https://api.weather.gov/alerts/active?area=HI"
# The State's water advisories, as our own server reads them for the app (netlify/functions/water.mjs). tree -> its name for the island.
WATER = SITE + "/api/water?island="
ISLES = {"today": "kauai", "oahu/today": "oahu", "maui/today": "maui", "big-island/today": "hawaii"}
# NOAA tide prediction stations, the same ones the app and the connector use. tree -> (station id, station name).
TIDE_STATIONS = {"today": ("1611400", "Nāwiliwili"), "oahu/today": ("1612340", "Honolulu"),
                 "maui/today": ("1615680", "Kahului"), "big-island/today": ("1617433", "Kawaihae")}
TIDE_HILO = ("1617760", "Hilo")          # the east side of Hawaiʻi Island reads Hilo
TIDES = ("https://api.tidesandcurrents.noaa.gov/api/prod/datagetter?product=predictions&application=oceansafety.app"
         "&begin_date={day}&end_date={day}&datum=MLLW&station={id}&time_zone=lst&units=english&interval=hilo&format=json")

COND_RE = re.compile(r'<div id="cond-body"(?: data-nosnippet)?><div class="cond-(?:loading|static)"[^>]*>.*?</div></div>', re.S)
LOADING = '<div id="cond-body"><div class="cond-loading">Reading today\'s ocean conditions…</div></div>'
# The island pages and the snorkel pages: the answer under the title, and the record the browser writes it from again.
# The live map (scripts/live_map.py) sits between the answer and the list, so each has its own box.
CALM_RE = re.compile(r'<section id="calm-now">.*?</section><!--/calm-now-->', re.S)
CALM_LIST_RE = re.compile(r'<section id="calm-list">.*?</section><!--/calm-list-->', re.S)
CALM_DATA_RE = re.compile(r'<!-- calm-data -->.*?<!-- /calm-data -->', re.S)
CALM_JSON_RE = re.compile(r'<script type="application/json" id="calm-data">(.*?)</script>', re.S)
CALM_SLOT = ('<section id="calm-now"></section><!--/calm-now-->\n<section id="calm-list"></section><!--/calm-list-->\n'
             '<!-- calm-data --><!-- /calm-data -->')
CALM_CSS = ('<style id="cn-css">.cn-alert{background:#fef2f2;border-left:4px solid #b91c1c;border-radius:8px;padding:11px 14px;margin:12px 0;font-size:15px;line-height:1.5;color:#7f1d1d}'
            '.cn-alert a{color:inherit}.cn-wait{background:#fffbeb;border-color:#d97706;color:#713f12}.cn-a{font-size:18px;line-height:1.45;margin:12px 0 7px;color:#1c2b2a}'
            '.cn-p{font-size:15px;line-height:1.55;color:#33403f;margin:0 0 7px}.cn-s{font-size:13px;line-height:1.5;color:#5b6b6a;margin:6px 0 8px}'
            '#calm-list h2,#island-summary h2{font-size:18px;margin:22px 0 6px}.cn-t{width:100%;border-collapse:collapse;font-size:14px;background:#fff;border:1px solid #e5e7eb}'
            '.cn-t th,.cn-t td{text-align:left;vertical-align:top;padding:8px 7px;border-bottom:1px solid #e5e7eb}.cn-t td:first-child{overflow-wrap:anywhere}.cn-t th{font-size:12px;color:#5b6b6a}'
            '.cn-t td+td{white-space:nowrap}.cn-t small{display:block;font-size:12px;color:#5b6b6a}.cn-t .cn-g th{background:#fdf2d6;color:#0b485b;font-size:13px}</style>')
HIGH_SURF = "hawaii/high-surf-warning-today.html"
NOW_RE = re.compile(r'(<section class="grp" id="alerts-now">).*?(</section><!--/alerts-now-->)', re.S)     # on that page
UPD_RE = re.compile(r'(<p class="upd">Updated )[^<]*(</p>)')
BROWN = {"hawaii/brown-water-advisory-" + ("big-island" if k == "hawaii" else k) + ".html": k for k in ISLES.values()}
CLOSED = {f.replace("brown-water-advisory", "beach-closures"): k for f, k in BROWN.items()}
WATER_NOW_RE = re.compile(r'(<section class="grp" id="water-now">).*?(</section><!--/water-now-->)', re.S)      # on those four
WATER_LINE_RE = re.compile(r'<p id="water-line"[^>]*>.*?</p>')                                                   # on a beach page
SUM_RE = re.compile(r'<div id="island-summary">.*?</div><!--/island-summary-->', re.S)     # on the island landing pages
SUM_EMPTY = '<div id="island-summary"></div><!--/island-summary-->'
ROW_RE = re.compile(r'<a class="row" href="([^"]+)"><span class="rdot \w+"></span><span class="rmain"><span class="rnm">[^<]*</span><span class="rd">[^<]*</span>')
LANDING = {"today": ("kauai/index.html", "kauai-beaches.html"), "oahu/today": ("oahu/index.html", "oahu-beaches.html"),
           "maui/today": ("maui/index.html", "maui-beaches.html"), "big-island/today": ("big-island/index.html", "big-island-beaches.html")}
B_RE = re.compile(r"var B=(\{.*?\});")
NAME_RE = re.compile(r'"about": \{"@type": "Place", "name": "([^"]+)"')
NEAR_RE = re.compile(r'<div id="near-now">.*?</div><!--/near-now-->', re.S)   # placed by build_convert.py
NEAR_EMPTY = '<div id="near-now"></div><!--/near-now-->'
CONVERT = ROOT / "data" / "convert-pages.json"
TITLE_RE = re.compile(r"<title>[^<]*</title>")
OGT_RE = re.compile(r'(<meta (?:property="og:title"|name="twitter:title") content=")[^"]*(")')
HUB_TITLE_RE = re.compile(r"Conditions Today(?:, [A-Z][a-z]{2} \d{1,2})?:")
MOD_RE = re.compile(r'("dateModified"\s*:\s*")[0-9-]{10}(")')
COMPASS = ["north", "northeast", "east", "southeast", "south", "southwest", "west", "northwest"]


def get(url, timeout=25):
    req = urllib.request.Request(url, headers=UA)
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return json.loads(r.read().decode())


RETRY_AFTER = (10, 40)       # seconds to wait before the second and the third try
SURF_AFTER = (65, 240)       # the server keeps a failed answer for a minute and one with a gap for five, so these are longer


def fetch_surf(now):
    """island key -> the server's answer {'time', 'b': {beach id: row}}, None when it did not come or is more than two hours old.
    An island with a beach missing is asked for again too, and the last answer counts."""
    out, left = dict.fromkeys(ISLES.values()), list(ISLES.values())
    for wait in (0,) + SURF_AFTER:
        time.sleep(wait)
        for k in list(left):
            try:
                j = get(SURF + k)
                age = now - datetime.datetime.fromisoformat(j["time"]).replace(tzinfo=HST) if j.get("b") else None
                if age is None or age > datetime.timedelta(hours=2):
                    print(f"  surf of {k} not read: " + ("no answer from the wave model" if age is None else f"its reading is from {j['time']}"))
                    continue
                out[k] = j
                if all(row[0] is not None for row in j["b"].values()):
                    left.remove(k)
            except Exception as ex:
                print(f"  surf of {k} not read: {ex.__class__.__name__} {getattr(ex, 'reason', '')}".rstrip())
        if not left:
            break
    return out


def fetch_readings(points, surf):
    """points: list of (lat, lon, island key, beach id). surf: the answer of fetch_surf(). Returns one dict (or None) per point. Open-Meteo
    takes many points in one call. A group that fails is asked for again: one dropped connection used to leave Hawaiʻi Island, the last
    group, with no reading until the next run."""
    out = [None] * len(points)
    for start in range(0, len(points), 40):
        chunk = points[start:start + 40]
        lat = ",".join(f"{p[0]}" for p in chunk)
        lon = ",".join(f"{p[1]}" for p in chunk)
        for wait in (0,) + RETRY_AFTER:
            time.sleep(wait)
            try:
                fc = get(FORECAST.format(lat=lat, lon=lon))
                break
            except Exception as ex:
                print(f"  feed failed for beaches {start} to {start + len(chunk) - 1}: {ex.__class__.__name__} {getattr(ex, 'reason', '')}".rstrip())
        else:                              # three failed tries leave those beaches on the loading line
            continue
        fc = fc if isinstance(fc, list) else [fc]
        if len(fc) != len(chunk):
            print(f"  feed returned the wrong number of places for beaches {start} to {start + len(chunk) - 1}")
            continue
        for i, (f, p) in enumerate(zip(fc, chunk)):
            j = surf.get(p[2]) or {}
            out[start + i] = reading(f, (j.get("b") or {}).get(p[3], () if j else None), j.get("time"))
        time.sleep(1)
    return out


def tide_station(tree, B):
    return TIDE_HILO if tree == "big-island/today" and (B or {}).get("shoreLow") == "east side" else TIDE_STATIONS.get(tree)


def fetch_tides(day):
    """day: 'YYYY-MM-DD' in Hawaiʻi. Returns {station id: [(time 'YYYY-MM-DD HH:MM', feet, 'H' or 'L'), ...]}.
    A station that fails is left out, and its pages carry no tide line that day."""
    out = {}
    for sid, _ in list(TIDE_STATIONS.values()) + [TIDE_HILO]:
        try:
            rows = get(TIDES.format(day=day.replace("-", ""), id=sid)).get("predictions") or []
            got = [(r["t"], float(r["v"]), r["type"]) for r in rows if r.get("type") in ("H", "L") and r.get("t", "").startswith(day)]
        except Exception as ex:
            print(f"  tide predictions failed for station {sid}: {ex.__class__.__name__}")
            continue
        if got:
            out[sid] = got
    return out


def tide_line(station, preds, day):
    """One dated sentence of NOAA highs and lows for the station, or '' when there is nothing to say."""
    if not station or not preds:
        return ""
    try:
        d = datetime.date.fromisoformat(day)
        bits = []
        for t, v, kind in preds:
            hm = datetime.datetime.strptime(t, "%Y-%m-%d %H:%M")
            bits.append(f"{'high' if kind == 'H' else 'low'} {v:.1f} ft at {hm.strftime('%I:%M %p').lstrip('0')}")
    except (TypeError, ValueError):
        return ""
    return (f"NOAA tide predictions for {d.strftime('%A, %B')} {d.day} at the {station[1]} station, in Hawaiʻi time: "
            + ", ".join(bits) + ". Predicted for the station, not measured at the beach.")


def first(d, k):
    v = (d or {}).get(k)
    return v[0] if isinstance(v, list) and v else None


def reading(f, row, at=None):
    """One beach's numbers, or None when the two numbers that matter most are missing. row: its surf from fetch_surf(), read at `at`,
    and () for a harbor, which the server leaves out and which has no surf here. The older of the two times is the one the page gives."""
    cur, (wave, most, sea, apart_, outside) = (f or {}).get("current") or {}, (list(row or []) + [None] * 5)[:5]
    wind = cur.get("wind_speed_10m")
    if wind is None or wave is None and row != ():
        return None
    return {"wave": wave, "sea": sea, "period": apart_, "outside": outside, "wind": wind, "gust": cur.get("wind_gusts_10m"),
            "dir": cur.get("wind_direction_10m"), "air": cur.get("temperature_2m"), "uv": cur.get("uv_index"),
            "rain": cur.get("precipitation"), "at": min((t for t in (cur.get("time"), at) if t), default=None),
            "wave_max": most,
            "wind_max": first((f or {}).get("daily"), "wind_speed_10m_max"),
            "gust_max": first((f or {}).get("daily"), "wind_gusts_10m_max"),
            "uv_max": first((f or {}).get("daily"), "uv_index_max"),
            "rain_sum": first((f or {}).get("daily"), "precipitation_sum")}


def stamp(iso):
    """'2026-11-26T05:00' (Honolulu time from the feed) -> '5:00 AM HST on Thursday, November 26, 2026'."""
    try:
        t = datetime.datetime.fromisoformat(iso)
    except (TypeError, ValueError):
        return None                  # never put a made up time on the page
    return f"{t.strftime('%I:%M %p').lstrip('0')} HST on {t.strftime('%A, %B')} {t.day}, {t.year}"


def at_text(iso):
    st = stamp(iso)
    return f"at {st}" if st else "at a time the feed did not give"


MISSING = {"sea": "the open sea", "dir": "wind direction", "gust": "gusts", "air": "air temperature",
           "wave_max": "the day's highest surf", "wind_max": "the day's wind high", "uv_max": "UV index", "rain_sum": "rain"}


HARBOR = "We give no surf for a harbor: its breakwaters stand between it and the open sea."


def sentences(name, c):
    """Only values the feed returned. A value it did not return is named as missing, never filled in."""
    harbor = c["wave"] is None
    now = ([] if harbor else [f"surf near {c['wave']:.1f} ft"]) + [
           f"wind {c['wind']:.0f} mph" + (f" from the {COMPASS[int((c['dir'] + 22.5) // 45) % 8]}" if c.get("dir") is not None else "")
           + (f" with gusts to {c['gust']:.0f} mph" if c.get("gust") is not None else "")]
    if c.get("air") is not None: now.append(f"air temperature {c['air']:.0f}°F")
    s1 = f"At {name}, the model reading {at_text(c.get('at'))} was {', '.join(now)}."
    if harbor:
        s1 += " " + HARBOR
    if c.get("sea") is not None:
        s1 += f" The open sea off this shore had waves near {c['sea']:.1f} ft" + (f" about {c['period']:.0f} seconds apart" if c.get("period") else "") + "."
    day = []
    if c.get("wave_max") is not None: day.append(f"surf up to {c['wave_max']:.1f} ft")
    if c.get("wind_max") is not None:
        day.append(f"wind up to {c['wind_max']:.0f} mph" + (f" with gusts to {c['gust_max']:.0f} mph" if c.get("gust_max") is not None else ""))
    if c.get("uv_max") is not None: day.append(f"UV index peaking near {c['uv_max']:.0f}")
    if c.get("rain_sum") is not None: day.append(f"{c['rain_sum']:.2f} in of rain")
    s2 = f"Forecast for the whole day: {', '.join(day)}." if day else ""
    gone = [v for k, v in MISSING.items() if c.get(k) is None and not (harbor and k in ("sea", "wave_max"))]
    if gone:
        s2 = (s2 + " " if s2 else "") + f"Missing from this reading: {', '.join(gone)}."
    return s1, s2


def fetch_alerts():
    """(the alerts this script lists, the raw answer for surf_cover()). Both None when it could not be read."""
    try:
        feats = get(ALERTS)["features"]
    except Exception as ex:
        print(f"  NWS alerts not read: {ex.__class__.__name__}")
        return None, None
    out = []
    for f in feats:
        p = f.get("properties") or {}
        ev = p.get("event") or ""
        if p.get("status") != "Actual" or not any(w in ev.lower() for w in ALERT_WORDS):
            continue
        out.append({"event": ev, "areas": [a.strip() for a in (p.get("areaDesc") or "").split(";") if a.strip()],
                    "ends": p.get("ends") or p.get("expires")})
    return out, feats


def keep_alerts(feats, now):
    """Hands the alerts just read to /api/wx?k=alerts, which names them while the Weather Service's feed is down (scripts/last_alerts.mjs)."""
    try:
        subprocess.run(["node", str(pathlib.Path(__file__).resolve().parent / "last_alerts.mjs")], check=True, capture_output=True, text=True,
                       timeout=60, input=json.dumps({"at": now.isoformat(), "features": feats}))
    except Exception as ex:
        print(f"  the last alerts not kept: {ex.__class__.__name__} {getattr(ex, 'stderr', '') or ''}"[:300])


def fetch_water():
    """island key -> the answer of /api/water, None when it did not come or the State's list could not be read."""
    out = {}
    for k in ISLES.values():
        try:
            j = get(WATER + k)
            out[k] = j if isinstance(j.get("adv"), list) else None
        except Exception as ex:
            print(f"  water advisories of {k} not read: {ex.__class__.__name__}")
            out[k] = None
    return out


def water_words(now, water):
    """What the pages say of the State's water advisories, by scripts/water_now.mjs: {"pages": {island key: {"html", "lead"}} for the
    four brown water pages, "beaches": {page path: {"line", "said", "out"}}}. An island that was not read is in neither."""
    try:
        r = subprocess.run(["node", str(pathlib.Path(__file__).resolve().parent / "water_now.mjs")], check=True, capture_output=True, text=True,
                           timeout=60, input=json.dumps({"now": now.isoformat(), "water": water}))
        return json.loads(r.stdout)
    except Exception as ex:
        print(f"  water advisories not written: {ex.__class__.__name__} {getattr(ex, 'stderr', '') or ''}"[:300])
        return {"pages": {}, "beaches": {}}


def off_midnight(t, end):
    """'Midnight on Monday' is read as either night, so an alert that ends at midnight ends at 11:59 PM of the day before,
    and one that starts then starts at 12:01 AM. The app says it the same way (nwsWhen in index.html)."""
    return t + datetime.timedelta(minutes=-1 if end else 1) if (t.hour, t.minute) == (0, 0) else t


def until(iso):
    try:
        t = off_midnight(datetime.datetime.fromisoformat(iso).astimezone(HST), True)
    except (TypeError, ValueError):
        return ""
    return f" until {t.strftime('%I:%M %p').lstrip('0')} HST {t.strftime('%A')}"


def alert_line(alerts, island, words):
    """One sentence naming NWS alerts whose zones name this island. Empty when none were returned."""
    if not alerts:
        return ""
    seen, bits = set(), []
    for a in alerts:
        zones = [z for z in a["areas"] if any(re.search(r"\b" + w + r"\b", z.lower().replace("ʻ", "").replace("'", "")) for w in words)]
        zones = [z for z in zones if "summit" not in z.lower()]      # mountain summit zones say nothing about a beach
        if not zones or (a["event"], tuple(zones)) in seen:
            continue
        seen.add((a["event"], tuple(zones)))
        bits.append(f"{a['event']}{until(a['ends'])} for {', '.join(zones[:6])}")
    if not bits:
        return ""
    return (f"National Weather Service alerts naming {island} zones when this was read: {'; '.join(bits[:5])}. "
            "Alerts change through the day.")


def miles(a, b):
    import math
    la1, lo1, la2, lo2 = map(math.radians, (a[0], a[1], b[0], b[1]))
    h = math.sin((la2 - la1) / 2) ** 2 + math.cos(la1) * math.cos(la2) * math.sin((lo2 - lo1) / 2) ** 2
    return 3958.8 * 2 * math.asin(math.sqrt(h))


def kauai_guarded():
    """Kauaʻi beach ids with a lifeguard tower, from the app's own records. Empty if they cannot be read."""
    try:
        sys.path.insert(0, str(ROOT / "scripts"))
        import build_season_pages as S
        return {b["id"] for b in S.load_kauai() if b.get("lg") in ("full_time", "seasonal_active")}
    except Exception as ex:
        print(f"  Kauaʻi lifeguard list not read ({ex.__class__.__name__}): nearby block shows readings only")
        return None


def nearest(me, others):
    """The three nearest beaches with a reading from this run, leaving out what no road joins to this one (no_road.py):
    Keʻe is 15 miles from Polihale in a straight line, and the drive goes most of the way around Kauaʻi."""
    return sorted((o for o in others if o[0] != me[0] and o[4] is not None and o[4]["wave"] is not None and not apart(me[3], o[3])), key=lambda o: miles(me[3], o[3]))[:3]


def nearby_html(me, others, pick, guarded, surf=None):
    """The three nearest beaches on the same island with a reading from this same run.

    me / others: (stem, name, href, (lat, lon), reading). Readings only on every island.
    Kauaʻi (pick=True) lists a lifeguarded beach first and may name the one that read
    calmer: the lowest surf of the three, by at least half a foot and under the 2 feet at which the app can still
    call a beach calm, with under 3 feet outside its reef where it has one. Never safe or safer.
    surf: beach stem -> its NWS surf alert. When an alert covers this beach or one of the three, or the
    alerts or the State's water advisories were not read, nothing is called calmer and the wave height picks nothing.
    """
    near = nearest(me, others)
    if not near:
        return ""
    calm = pick and surf is not None and not any(surf.get(o[0], True) for o in [me] + near)
    low = min((o[4] for o in near), key=lambda c: c["wave"])
    calm = calm and low["wave"] < 2 and (low.get("outside") or 0) < 3
    if pick and guarded is not None:
        near.sort(key=lambda o: o[0] not in guarded)          # stable: lifeguarded first, then by distance
    bits = []
    for stem, name, href, ll, c in near:
        tag = " (lifeguard tower)" if pick and guarded and stem in guarded else ""
        bits.append(f'<a href="{e(href)}">{e(name)}</a>{tag}, {miles(me[3], ll):.0f} mi: surf {c["wave"]:.1f} ft, wind {c["wind"]:.0f} mph')
    p = 'style="font-size:14.5px;color:#33403f;margin:0 0 7px"'
    head = "Calmer nearby?" if calm else "Nearby beaches, same reading"
    out = f"<p {p}><strong>{head}</strong> " + "; ".join(bits) + ".</p>"
    if calm and guarded is not None:
        w = sorted(near, key=lambda o: o[4]["wave"])
        if len(w) > 1 and w[1][4]["wave"] - w[0][4]["wave"] >= 0.5:
            out += (f"<p {p}>{e(w[0][1])} read calmer at that time, with the lowest surf of the {len(w)} listed. "
                    "That is a model reading, not a verdict: the lifeguards and the National Weather Service have the final word.</p>")
    return out


def near_now(me, others):
    """Phase 3b: the readings at the three nearest beaches, in a box outside the live card so it
    stays on the page after the live values load. Nearest first on every island. No ranking, no pick."""
    near = nearest(me, others)
    if not near:
        return NEAR_EMPTY
    st = stamp(near[0][4].get("at"))
    when = f"Read {st}." if st else "The feed did not give a read time."
    items = "".join(f'<li><a data-ev="nearby_click" href="{e(href)}">{e(name)}</a>, {miles(me[3], ll):.0f} mi away: '
                    f'surf {c["wave"]:.1f} ft, wind {c["wind"]:.0f} mph</li>' for stem, name, href, ll, c in near)
    return ('<div id="near-now"><div class="near-now"><h2>Readings at nearby beaches</h2>'
            f"<p>{e(when)} Model readings from Open-Meteo, nearest first. This is not a ranking.</p><ul>{items}</ul></div></div><!--/near-now-->")


def with_title(h, title):
    out = TITLE_RE.sub(lambda _: f"<title>{e(title)}</title>", h, count=1)
    return OGT_RE.sub(lambda mm: mm.group(1) + e(title) + mm.group(2), out)


def beach_title(label, noswim=False):
    """Phase 3b search title for a listed page. No date: Google's copy is often a week old, and last week's date beside
    "today" reads as a page nobody keeps. Never "open" or "closed": the page has no official status to report.
    A page marked not a swimming beach never says swimming."""
    return f"{label} today: live waves and wind reading" if noswim else f"{label} swimming conditions today: live waves and wind"


def hub_title(h):
    """Take the date an earlier version put into an island page's title back out."""
    m = TITLE_RE.search(h)
    cur = html.unescape(m.group(0)[7:-8]) if m else ""
    new = HUB_TITLE_RE.sub("Conditions Today:", cur, count=1)
    return with_title(h, new) if new != cur else h


ALT_RE = re.compile(r'<a class="alt"(?: style="display:none")? href="/today/(\w+)"')


def with_alt(h, stem, surf, shut=()):
    """The "Calmer beach nearby" link: hidden while an alert covers this beach or that one, when that one is closed or under a State
    water advisory (shut), or when any of it was not read. The page's own script decides again in the browser."""
    def one(m):
        ok = surf is not None and not surf.get(stem, True) and not surf.get(m[1], True) and f"/today/{m[1]}" not in shut
        return f'<a class="alt"{"" if ok else " style=" + chr(34) + "display:none" + chr(34)} href="/today/{m[1]}"'
    return ALT_RE.sub(one, h)


DESC_RE = re.compile(r'(<meta (name="description"|property="og:description"|name="twitter:description") content=")([^"]*)(")')
LEAD_RE = re.compile(r"^.*?\(read [^)]*\)\. ")


def surf_cover(feats, beaches, now):
    """beach key -> its NWS alert, {} when it has none, by the app's own rule (scripts/nws_surf.inc.js,
    run through scripts/nws_cover.mjs). None when the alerts were not read. Matching by the beach and not by the
    island keeps a page from naming a Warning for one shore and an Advisory for another as if both were its own."""
    if feats is None:
        return None
    try:
        r = subprocess.run(["node", str(pathlib.Path(__file__).resolve().parent / "nws_cover.mjs")], check=True, capture_output=True, text=True,
                           timeout=60, input=json.dumps({"now": now.isoformat(), "features": feats, "beaches": beaches}))
        got = json.loads(r.stdout)
    except Exception as ex:
        print(f"  NWS surf alerts not matched to beaches: {ex.__class__.__name__}")
        return None
    return None if got is None else {k: got.get(k, {}) for k in beaches}


def surf_when(ms, short=False, end=False):
    t = off_midnight(datetime.datetime.fromtimestamp(ms / 1000, HST), end)
    hm = t.strftime("%I:%M %p").lstrip("0")
    return f"{t.strftime('%a')} {hm}" if short else f"{hm} HST {t.strftime('%A, %B')} {t.day}"


def till(x, short=False):
    return f" until {surf_when(x['to'], short, True)}" if x["end"] else ""


def surf_text(a, short=False):
    """'High Surf Warning in effect until 6:00 AM HST Saturday, December 26, then High Surf Advisory until ...'. The end time is
    always there when NWS gives one, so the line still reads true after the alert is over. The alert that follows is named,
    because the end of an Advisory is no end of the high surf when a Warning comes next."""
    if not a["now"]:
        return f"{a['ev']} {'from' if short else 'starts'} {surf_when(a['from'], short)}"
    n = a.get("next")
    return a["ev"] + ("" if short else " in effect") + till(a, short) + (f", then {n['ev'].replace('High Surf ', '') if short else n['ev']}{till(n, short)}" if n else "")


def alert_text(a):
    """The alert line of the summary box: a storm watch, then the alert, their source, and for the ones that go by island what
    to do. The page's own script (scripts/data/today_cond_script.js) writes the same words over it."""
    w, call = a.get("watch"), a.get("call")
    says = ([f"NWS alert: {w['ev']} in effect{till(w)}"] if w else []) + ([f"NWS {'' if call else 'surf '}alert: {surf_text(a)}"] if a.get("ev") else [])
    do = call or (w["call"] if w and not a.get("ev") else "")
    return f"{e('. '.join(says))} (official: {link(NWS_HFO)})." + (f" {do}." if do else "")


def forecast_line(srf, nws, now):
    """'NWS surf forecast for north facing shores: 20 to 30 ft Saturday morning, 15 to 20 ft Saturday afternoon'. The days are
    named, never "this morning", because the line stays up for hours. '' when there is no forecast for this moment."""
    got, i = SF.at_beach(srf, nws), SF.period_at(srf, now)
    if not got or i is None:
        return ""
    per, half = srf["periods"], datetime.timedelta(hours=12)
    night = per[1][1] - per[1][0] < half           # an afternoon bulletin: tonight, the small hours, then the next day

    def when(k):
        a, z = per[k]
        if a.hour == 0 and z - a < half:
            return f"early {a:%A}"
        return f"{a:%A} " + ("morning" if a.hour < 12 else "night" if night and k == 0 else "afternoon")
    ft = lambda r: f"{r[0]} ft" if r[0] == r[1] else f"{r[0]} to {r[1]} ft"
    side = next((w for z, w in AREA_WORDS.items() if z in SF.area_for(srf, nws["zone"])["zones"]), "")
    return (f"NWS surf forecast for {got[0]} facing shores{' ' + side if side else ''}: "
            + ", ".join(f"{ft(got[1][k])} {when(k)}" for k in range(i, min(i + 3, 4))))


def issued(srf):
    return f"issued {srf['issued']:%a} {srf['issued'].strftime('%I:%M %p').lstrip('0')} HST"


# Places with fixed open days, from the agency that runs them. The dated lead says open or closed for
# that date, because "is <place> open today" is the question visitors ask about them.
# Hanauma Bay: City and County of Honolulu DPR, read 19 Dec 2026 (Wed to Sun, entry 6:45 a.m. to 1:30 p.m.,
# closed Mon, Tue, Christmas Day and New Year's Day).
OPEN_DAYS = {"Hanauma Bay": dict(closed_weekdays={0, 1}, closed_dates={(12, 25), (1, 1)}, hours="entry 6:45 a.m. to 1:30 p.m.")}


def open_bit(name, t):
    o = OPEN_DAYS.get(name)
    if not o:
        return ""
    shut = t.weekday() in o["closed_weekdays"] or (t.month, t.day) in o["closed_dates"]
    return f"{t.strftime('%a')}, closed today" if shut else f"{t.strftime('%a')}, open today, {o['hours']}"


def dated_lead(name, c, surf, shut=None, water=None):
    """The dated first sentence of the search listing and of link previews: an open or closed day, a closed park (shut, the
    record's park_closed), a surf alert with its end time and the State's water advisories with the day they were posted (water,
    from water_words), else nothing. A tsunami or a storm alert is left out: it can be called off within the hour. No wave or wind
    number (Nick, 21 Dec 2026, for previews; 26 Dec for search): Google shows its copy for about a week, so last week's low number
    could stand under a warning. Never "no alert", for the same reason.
    The app's link previews read this sentence back (netlify/edge-functions/share-preview.js, parseLead), so after
    changing its shape run: node tests/share-preview/run.mjs"""
    try:
        t = datetime.datetime.fromisoformat(c.get("at"))
    except (TypeError, ValueError):
        return ""                    # no time from the feed, so no dated line
    gate = f"{t:%a}, closed today and until further notice by the {shut['by']}" if shut else open_bit(name, t)
    says = [x for x in (gate, f"NWS {surf_text(surf, True)}" if surf and surf.get("ev") and not surf.get("call") else "", *(water or {}).get("said", ())) if x]
    return f"{t.strftime('%b')} {t.day}: {'; '.join(says)} (read {t.strftime('%I:%M %p').lstrip('0')} HST). " if says else ""


def with_desc(h, lead):
    """Put the dated sentence in front of the page's own description, or take an old one off when it is empty."""
    return DESC_RE.sub(lambda m: m[1] + e(lead, quote=True) + LEAD_RE.sub("", m[3], count=1) + m[4], h)


# "Today at a glance": a dated summary right under the title, rewritten every morning (Nick, 19 Dec 2026,
# from the TLDR at the top idea). The NWS surf alert and surf forecast, our readings, the lifeguard hours and the
# page's own one thing to know. Never a verdict; a sentence about deaths or rescues is left out of the summary.
TLDR_RE = re.compile(r'<div class="tldr" id="tldr"[^>]*>.*?</div><!--/tldr-->', re.S)
H1_END = "</h1>"
SEEN_CSS = "<style>html:is([data-surf=on],[data-surf=soon]) .seen{display:none}</style>"      # an alert that came up since
LG_RE = re.compile(r'<b>Lifeguard</b><span>([^<]*)</span>')
ONE_RE = re.compile(r'The one thing to know</h2>\s*<p[^>]*>(.*?)</p>', re.S)
TOLL = re.compile(r"\b(drown\w*|die[sd]?|death\w*|deaths|fatal\w*|killed|rescue\w*|injur\w*|paraly\w*)\b|\bsafe", re.I)


# The official source behind each fact in the glance box (Nick, 19 Dec 2026: ChatGPT adds "official" to
# safety searches, and every fact here comes from an official source, so say which one beside the fact).
NWS_HFO = ("National Weather Service Honolulu", "https://www.weather.gov/hfo/")
STATE_LG = ("State of Hawaiʻi lifeguarded beaches list", "https://oceansafety.hawaii.gov/list-of-lifeguarded-beaches/")
OPEN_METEO = ("Open-Meteo marine model", "https://open-meteo.com/")
DOH = ("Hawaiʻi Department of Health", "https://eha-cloud.doh.hawaii.gov/cwb/#!/landing")
AGENCY = {"today": ("Kauaʻi Ocean Safety Bureau", "https://www.kauai.gov/Government/Departments-Agencies/Fire-Department/Ocean-Safety-Bureau"),
          "oahu/today": ("City and County of Honolulu Ocean Safety", "https://emergencyservices.honolulu.gov/staying-safe-on-oahu/"),
          "maui/today": ("Maui County Ocean Safety", "https://www.mauicounty.gov/463/Ocean-Safety"),
          "big-island/today": ("Hawaiʻi County Ocean Safety", "https://www.parks.hawaiicounty.gov/administration/frequently-asked-questions-faqs")}
OPEN_SOURCE = {"Hanauma Bay": ("City and County of Honolulu Parks and Recreation", "https://www.honolulu.gov/dpr/hanauma-bay-nature-preserve/")}


def link(src):
    return f'<a href="{src[1]}" rel="noopener">{e(src[0])}</a>' if src[1] else e(src[0])


def sources_ld(tree, name):
    """isBasedOn and citation entries for the page's WebPage node: the same official sources the box names."""
    out = [NWS_HFO, AGENCY.get(tree, ("", "")), STATE_LG] + ([OPEN_SOURCE[name]] if name in OPEN_SOURCE else []) + [OPEN_METEO]
    return [{"@type": "WebPage", "name": n, "url": u} if u else {"@type": "Organization", "name": n} for n, u in out if n]


LD_BLOCK = re.compile(r'(<script type="application/ld\+json">)(.*?)(</script>)', re.S)


def with_sources_ld(h, tree, name):
    m = LD_BLOCK.search(h)
    if not m:
        return h
    try:
        ld = json.loads(m.group(2))
    except ValueError:
        return h
    nodes = ld.get("@graph", [ld])
    page = next((n for n in nodes if n.get("@type") == "WebPage"), None)
    if page is None:
        return h
    src = sources_ld(tree, name)
    page["isBasedOn"] = src
    page["citation"] = src
    return h[:m.start(2)] + json.dumps(ld, ensure_ascii=False) + h[m.end(2):]


def one_thing(h):
    m = ONE_RE.search(h)
    if not m:
        return ""
    text = html.unescape(re.sub(r"<[^>]+>", "", m.group(1))).strip()
    for sent in re.split(r"(?<=[.!?])\s+", text):
        if sent and not TOLL.search(sent) and len(sent) <= 220:
            return sent
    return ""


def water_line(h, words, path, read):
    """The State's water advisories for a beach, for the top of its box. When the list of its island was not read the line in the page
    stays: it names the day on which the advisory was still open."""
    if not read:
        m = WATER_LINE_RE.search(h)
        return m.group(0) if m else ""
    b = words["beaches"].get(path)
    return ('<p id="water-line" style="margin:0 0 4px;font-weight:600">' + " ".join(f"{e(x)} (official: {link(DOH)})." for x in b["line"]) + "</p>") if b else ""


def tldr(name, h, c, surf, when="", tree="", fc="", shut=None, water="", seen=""):
    """The summary box, the official word first. c None means the feed gave nothing: say so, with the time it was asked.
    fc: the Weather Service surf forecast line for this beach, with its source, already written for a page.
    shut: the record's park_closed. It stands above the alert and is open to previews: it carries its own date.
    water: the paragraph of water_line(), under the alert and open to previews for the same reason.
    seen: what lifeguards saw (scripts/surf_seen.py). It stands on a day without an alert only: yesterday's low number beside one
    reads as leave to go in. SEEN_CSS takes it away when an alert comes up in the browser."""
    lg = LG_RE.search(h)
    # rows: dated lines, kept out of Google's previews. stays: lines that do not go stale. top: a surf alert with its end
    # time. It is open to previews and assistants, because it still reads true after the alert is over.
    rows, stays, ob, top, told = [], [], "", "", None
    if c is None:
        head = f"No reading this time (asked {when})."
    else:
        t = datetime.datetime.fromisoformat(c["at"]) if c.get("at") else None
        ob = open_bit(name, t) if t else ""
        head = (f"{t.strftime('%a')}, {t.strftime('%b')} {t.day}, read {t.strftime('%I:%M %p').lstrip('0')} HST" if t else "Today")
    if surf:                                         # alerts are read apart from the wave model, so they show without it
        line = alert_text(surf)
        if surf.get("end") and not surf.get("call") and not surf.get("watch"): top = line
        else: rows.append(line)                      # a tsunami or a storm alert is taken back when it is over, not at a time given now
    if fc: rows.append(fc)
    if surf == {}:
        rows.append(f"No NWS surf alert in effect for this beach at that time (official: {link(NWS_HFO)}).")
    if seen and surf == {}:
        rows.append(f"{e(seen)} (official: {link(SEEN.PAGE)}). It can have changed since.")
        told = len(rows) - 1
    if c is not None:
        w = ("" if c["wave"] is None else f"surf near {c['wave']:.1f} ft, ") + f"wind {c['wind']:.0f} mph" + (f", gusts to {c['gust']:.0f}" if c.get("gust") is not None else "")
        rows.append(e(f"Our reading for this beach: {w} (from the {OPEN_METEO[0]}).")
                    + (" " + HARBOR if c["wave"] is None else " The forecast is the full face of the wave along the whole shore. Ours is the sea that reaches this beach, and a wave can stand higher as it breaks." if fc else
                       " It is the sea that reaches this beach. A wave can stand higher as it breaks."))
    if ob:
        os_ = OPEN_SOURCE.get(name)
        rows.append(e(f"{name}: {ob.split(', ', 1)[1]}") + (f" (official: {link(os_)})." if os_ else "."))
    if lg:
        txt = html.unescape(lg.group(1)).rstrip(".")
        ag = AGENCY.get(tree)
        if ag and not re.search(r"\bno lifeguard\b", txt, re.I) and ag[0].split()[0] not in txt:
            stays.append(e(f"Lifeguard: {txt}") + f" (official: {link(ag)}).")
        else:
            stays.append(e(f"Lifeguard: {txt}."))
    one = one_thing(h)
    if one:
        stays.append(e(f"Know: {one}"))
    p = 'style="margin:0 0 4px"'
    ag = AGENCY.get(tree)
    srcs = [link(NWS_HFO) + " for surf alerts and the surf forecast"] + ([link(ag) + " and the " + link(STATE_LG) + " for lifeguard towers and hours"] if ag else []) \
        + ([link(OPEN_SOURCE[name]) + " for open days"] if name in OPEN_SOURCE else []) 
    return ('<div class="tldr" id="tldr" style="background:#fdf2d6;border-left:4px solid #0b485b;border-radius:8px;'
            'padding:10px 14px;margin:10px 0 12px;font-size:14.5px;color:#1c2b2a">'
            + (f'<p style="margin:0 0 4px;font-weight:600">Park closed until further notice (official: {link((shut["by"], shut["url"]))}, notice of {datetime.date.fromisoformat(shut["on"]):%B %-d, %Y}).</p>' if shut else "")
            + (f'<p style="margin:0 0 4px;font-weight:600">{top}</p>' if top else "") + water +
            f'<div data-nosnippet><p {p}><strong>Today at a glance</strong> ({e(head)})</p>'
            + "".join((SEEN_CSS + f'<p class="seen" {p}>{r}</p>') if i == told else f"<p {p}>{r}</p>" for i, r in enumerate(rows)) + "</div>"
            + "".join(f"<p {p}>{r}</p>" for r in stays)
            + f'<p style="margin:4px 0 0;font-size:12.5px;color:#5b6b6a">Official sources: {"; ".join(srcs)}. Surf and wind: {link(OPEN_METEO)}, a forecast model.</p>'
            + '<p style="margin:0;font-size:12.5px;color:#5b6b6a">Readings, not a verdict. Check the lifeguard and posted signs.</p>'
            "</div><!--/tldr-->")


def with_tldr(h, box):
    if TLDR_RE.search(h):
        return TLDR_RE.sub(lambda _: box, h, count=1)
    return h.replace(H1_END, H1_END + "\n" + box, 1) if H1_END in h else h


def block(name, c, alert, near="", tide=""):
    s1, s2 = sentences(name, c)
    p = 'style="font-size:14.5px;color:#33403f;margin:0 0 7px"'
    return ('<div id="cond-body" data-nosnippet><div class="cond-static" data-prerendered="1">'
            + (f"<p {p}>{e(alert)}</p>" if alert else "") + f"<p {p}>{e(s1)}</p>" + (f"<p {p}>{e(s2)}</p>" if s2 else "")
            + (f'<p {p} id="tide-line">{e(tide)}</p>' if tide else "") + near
            + f'<p {p}>These are model readings from Open-Meteo, not a verdict. OceanSafe does not call a beach safe. '
            'This text is rewritten a few times a day, not live, so check the time above. '
            'Live values load in your browser and may differ.</p></div></div>')


# "Snorkeling conditions at X today": the four snorkel beaches people search for by that name. The lines that do not
# change by the hour come from each beach's own record. No water clarity number exists, so the page says so.
SNORKEL = {
    ("today", "poipu"): ("Poʻipū Beach", "kauai", "Kauaʻi", "The entry is sandy and there is a lifeguard tower. Give monk seals on the sand 50 feet of space."),
    ("today", "anini"): ("ʻAnini Beach", "kauai", "Kauaʻi", "Stay inside the reef: the channel and the outer water turn dangerous in winter swell. Mid to high tide is the better time over the reef."),
    ("today", "tunnels"): ("Tunnels Beach", "kauai", "Kauaʻi", "There is no lifeguard, and winter swell turns the reef channels into strong currents running out. Summer and flat days only."),
    ("big-island/today", "honaunau_two_step"): ("Two Step", "big-island", "Hawaiʻi Island", "There is no sand and no lifeguard. You get in and out over two lava ledges into deep water, and any surge makes that dangerous."),
}
SNORKEL_RE = re.compile(r'\n<section id="snorkel-now">.*?</section><!--/snorkel-now-->', re.S)
SNORKEL_AT = "<!-- /convert -->"                    # under the map button and the message button, written by build_convert.py
SNORKEL_CSS = ("<style>#snorkel-now p{font-size:14.5px;color:#33403f;margin:0 0 7px}html:is([data-surf=on],[data-surf=soon]) .sn-r p{display:none}"
               "html:is([data-surf=on],[data-surf=soon]) .sn-r::before{display:block;font-size:14.5px;font-weight:600;color:#7f1d1d;margin:0 0 7px;"
               "content:'An alert covers this beach. It is at the top of this page. Stay out of the water, even where it looks calm inside the reef.'}</style>")


def snorkel_now(tree, stem, c, surf, fc, tide, water=None):
    """The section, or '' for every other beach. Under an alert, or a State water advisory that closes the beach (water, from
    water_words), that stands where the numbers would be. When one comes later, the page's own script marks the page (html data-surf)
    and the style above swaps the numbers for a warning, which sits in the style so that no crawler reads it as said on a day
    without one."""
    if (tree, stem) not in SNORKEL:
        return ""
    label, key, island, know = SNORKEL[tree, stem]
    alert = (f"{e(surf_text(surf))} (official: {link(NWS_HFO)}). " + (f"{surf['call']}." if surf.get("call") else "Stay out of the water, even where it looks calm inside the reef.")
             if surf and surf.get("ev") else "")
    if not alert and water and water["out"]:
        alert = " ".join(f"{e(x)} (official: {link(DOH)})." for x in water["line"]) + " Stay out of the water."
    at = stamp((c or {}).get("at"))
    wave = (e(f"Surf and wind: surf near {c['wave']:.1f} ft, wind {c['wind']:.0f} mph" + (f", gusts to {c['gust']:.0f}" if c.get("gust") is not None else "")
              + f" ({OPEN_METEO[0]}, read {at or 'at a time the feed did not give'}).") if c else "Surf and wind: no reading this time.")
    rows = "".join(f"<p>{r}</p>" for r in ([alert] if alert else [fc, wave]) if r)
    return ('\n<section id="snorkel-now">' + SNORKEL_CSS + f'<h2 class="sh">Snorkeling conditions at {e(label)} today</h2><div data-nosnippet>'
            + (f"<div>{rows}</div>" if alert else f'<div class="sn-r">{rows}</div>') + (f"<p>{e(tide)}</p>" if tide else "") + "</div>"
            + "<p>Water clarity: we have no reading for it. Waves, wind and rain stir the water up, so look at it from the sand before you gear up, and stay out if it is brown.</p>"
            + f"<p>{e(know)}</p>"
            + f'<p><a href="/{key}/beaches/{key}-snorkel-conditions-today">{e(island)} snorkel beaches today, lowest surf first</a></p></section><!--/snorkel-now-->')


def with_snorkel(h, block):
    if SNORKEL_RE.search(h):
        return SNORKEL_RE.sub(lambda _: block, h, count=1)
    if block and SNORKEL_AT not in h:
        sys.exit("a snorkel page lost its message button, so the snorkel section has no place. Run scripts/build_convert.py")
    return h.replace(SNORKEL_AT, SNORKEL_AT + block, 1) if block else h


def missing_block(name, when):
    """There was no surf or no wind for this beach. Say so, with the time it was asked."""
    p = 'style="font-size:14.5px;color:#33403f;margin:0 0 7px"'
    return ('<div id="cond-body" data-nosnippet><div class="cond-static" data-prerendered="0">'
            f"<p {p}>{e(f'No reading for {name}: the Open-Meteo feed did not return surf and wind for this beach when OceanSafe asked at {when}.')}</p>"
            f'<p {p}>Live values load in your browser when the feed answers. Check the National Weather Service and the lifeguards before you go.</p></div></div>')


# ── the four island pages ───────────────────────────────────────────────────
HOURS_RE = re.compile(r"(\d{1,2})(?::(\d\d))?\s*am to (\d{1,2})(?::(\d\d))?\s*pm", re.I)
NOT_SWIM = re.compile(r"\bnot a (?:sandy )?swim", re.I)
WEEK = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"]          # counted as the browser counts them
AREA_WORDS = {"HIZ053": "on the Hilo and Kaʻū side", "HIZ023": "on the Kona and Kohala side"}


def beach_records():
    """page path -> the assistant data record: side, tower, hazard. Empty when the file is not there."""
    src = ROOT / "netlify/functions/data/beaches.json"
    if not src.exists():
        return {}
    return {b["page"].replace(SITE, ""): b for b in json.loads(src.read_text(encoding="utf-8"))["beaches"] if b.get("page")}


def tower(rec):
    """(hours of a tower staffed all year, the days it is closed, words for a tower that is not staffed every day)."""
    text, kind = rec.get("lifeguard_hours") or "", rec.get("lifeguard")
    m = HOURS_RE.search(text)
    if kind == "full_time" and m:
        h = lambda a, b, half: f"{a}{':' + b if b and b != '00' else ''} {half}"
        off = [i for i, d in enumerate(WEEK) if re.search(r"closed[^;.]*\b" + d, text)]
        return h(m[1], m[2], "AM") + " to " + h(m[3], m[4], "PM") + (f", closed {' and '.join(WEEK[i] for i in off)}" if off else ""), off, ""
    return "", [], "lifeguard not always there" if kind == "seasonal_active" else "lifeguard tower" if kind == "full_time" else ""


def shut_words(rec):
    """'County of Kauaʻi, December 18' for a beach whose park is closed, else ''. park_closed is set by hand on the app's
    own record, with the agency, the date of its notice and its page, and taken off the day the park opens."""
    c = rec.get("park_closed")
    if not c:
        return ""
    on = datetime.date.fromisoformat(c["on"])
    return f"{c['by']}, {on:%B} {on.day}"


def hub_data(tree, island, spots, srf, recs):
    """The record the island's answer is written from (scripts/calm_now.inc.js), here and again in the browser.
    spots: (stem, name, page values, reading or None)."""
    ms = lambda t: int(t.timestamp() * 1000)
    out, areas, at = [], [], None
    for stem, name, B, c in spots:
        rec, nws = recs.get(f"/{tree}/{stem}", {}), B["nws"]
        hazard = f"{rec.get('hazard') or ''} {rec.get('caution') or ''}"
        shut = shut_words(rec)
        g, off, some = ("", [], "") if shut else tower(rec)      # no hours for a park nobody can go to
        b = {"i": stem, "n": name, "h": f"/{tree}/{stem}", "s": rec.get("side", ""), "z": nws["zone"], "f": nws["facing"],
             "la": B["lat"], "lo": B["lon"], "c": "noswim" if B.get("category") == "noswim" or NOT_SWIM.search(hazard) else B.get("category", ""),
             "v": c["wave"] if c else None, "m": c.get("wave_max") if c else None, "d": c["wind"] if c else None}
        b.update({k: v for k, v in (("w", bool(B.get("winter"))), ("hz", bool(rec.get("hazard_only"))), ("g", g), ("off", off), ("t", some), ("shut", shut),
                                    ("sm", bool(rec.get("stream_mouth")))) if v})
        if c and c.get("at") and at is None:
            at = c["at"]
        got, area = SF.at_beach(srf, nws), SF.area_for(srf, nws["zone"])
        if got:
            words = next((w for z, w in AREA_WORDS.items() if z in area["zones"]), "")
            b.update(o=got[0], r=got[1], **({"a": words} if words else {}))
            if (words, area) not in areas:
                areas.append((words, area))
        out.append(b)
    D = {"k": spots[0][2]["nws"]["isl"], "n": island, "b": out}
    if stamp(at):
        D.update(at=ms(datetime.datetime.fromisoformat(at).replace(tzinfo=HST)), read=stamp(at))
    if areas:
        D["srf"] = {"at": ms(srf["issued"]), "p": [[ms(a), ms(z)] for a, z in srf["periods"]],
                    "s": [{"o": shore, "a": words, "r": r} for words, area in areas for shore, r in area["rows"].items()]}
    return D


def calm_answers(now, islands, feats=None, al=None):
    """key -> {'top', 'list', 'alert', 'al'} for every island record, written by the function the browser runs.
    Alerts come in as the raw feed (feats, None when it was not read) or as the list a page already keeps (al)."""
    ask = {"now": now.isoformat(), "features": feats, "islands": islands, **({"al": al} if al is not None else {})}
    try:
        r = subprocess.run(["node", str(pathlib.Path(__file__).resolve().parent / "calm_now.mjs")], check=True, capture_output=True, text=True,
                           timeout=60, input=json.dumps(ask))
        if r.stderr:                                 # an island without an answer
            print("  " + r.stderr[:300])
        return json.loads(r.stdout)
    except Exception as ex:
        print(f"  island answers not written: {ex.__class__.__name__} {getattr(ex, 'stderr', '') or ''}"[:300])
        return {}


def calm_script():
    js = ROOT / "assets/calm-now.js"
    return f'<script src="/assets/calm-now.js?v={hashlib.sha256(js.read_bytes()).hexdigest()[:10]}" defer></script>' if js.exists() else ""


def with_calm(h, D, ans, now):
    """Put the answer, its record and the script that keeps it live into a page that has the slots.
    The record keeps the time it was written for (t), so build_shore_pages.py can write the snorkel pages from it."""
    rec = dict(D, t=int(now.timestamp() * 1000), ok=bool(ans.get("ok")), alert=ans.get("alert", ""), al=ans.get("al", []))
    data = json.dumps(rec, ensure_ascii=False, separators=(",", ":")).replace("</", "<\\/")
    if not CALM_LIST_RE.search(h):
        h = h.replace("<!--/calm-now-->", '<!--/calm-now-->\n<section id="calm-list"></section><!--/calm-list-->', 1)
    h = CALM_RE.sub(lambda _: f'<section id="calm-now">{ans.get("top", "")}</section><!--/calm-now-->', h, count=1)
    h = CALM_LIST_RE.sub(lambda _: f'<section id="calm-list">{ans.get("list", "")}</section><!--/calm-list-->', h, count=1)
    h = CALM_DATA_RE.sub(lambda _: f'<!-- calm-data --><script type="application/json" id="calm-data">{data}</script>\n{calm_script()}<!-- /calm-data -->', h, count=1)
    return with_css(h)


def with_css(h):
    if 'id="cn-css"' in h:
        return re.sub(r'<style id="cn-css">.*?</style>', lambda _: CALM_CSS, h, count=1, flags=re.S)
    before = "<!-- convert-head -->" if "<!-- convert-head -->" in h else "</head>"      # build_convert.py keeps its block last
    return h.replace(before, CALM_CSS + "\n" + before, 1)


def with_rows(h, D):
    """The by shore list on an island page: the beach's name and the facts that do not change by the hour. It used to carry
    labels such as "calm & protected" that nothing kept up to date."""
    by = {b["h"]: b for b in D["b"]}

    def one(m):
        b = by.get(m[1])
        if not b:
            return m[0]
        facts = [f"Park closed ({b['shut']})" if b.get("shut") else "Lifeguard " + b["g"] if b.get("g") else b["t"].capitalize() if b.get("t") else "No lifeguard"]
        if b["c"] == "noswim": facts.append("Not a swimming beach")
        elif b.get("hz"): facts.append("Hazard warning")
        dot = "rr" if b["c"] == "noswim" else "rn" if b.get("shut") else "ra" if b.get("hz") else "rn"
        return (f'<a class="row" href="{m[1]}"><span class="rdot {dot}"></span><span class="rmain"><span class="rnm">{e(b["n"])}</span>'
                f'<span class="rd">{e(" · ".join(facts))}</span>')
    return ROW_RE.sub(one, h)


def landing_block(island, tree, ans, now):
    """The same answer on the island's landing page, without the list of beaches. No script keeps this one live, so a tsunami
    or a storm alert, which can be called off within the hour, is given with the time it was read."""
    top = ans.get("top")
    if not top:
        return SUM_EMPTY
    if ans.get("box"):
        at = stamp(now.strftime("%Y-%m-%dT%H:%M"))
        top = top.replace(ans["box"], f'<div class="cn-alert"><b>When this was read, at {at}, a National Weather Service {e(ans["ev"])} was in effect for {e(island)}.</b> '
                                      f"Before you go near the water, look at what is in effect now: {link(NWS_HFO)}.</div>", 1)
    return (f'<div id="island-summary"><h2>Where is the water calmest on {e(island)} right now?</h2>{top}'
            f'<p class="cn-p"><a href="/{tree}/">Every {e(island)} beach, lowest surf first</a></p></div><!--/island-summary-->')


def high_surf_now(h, feats, now, isl=None):
    """The page that answers "high surf warning today in Hawaiʻi": every alert in effect by island and shore with the beaches it covers, and
    the dated start of its search description. isl: the same for that island alone, on its page of beach closures. The words come from scripts/page_alert.inc.js, which the browser runs again when the
    page is opened. When the alerts were not read the page stays as it was: each alert on it has its end and the time it was read."""
    if feats is None or not NOW_RE.search(h):
        return h
    try:
        r = subprocess.run(["node", str(pathlib.Path(__file__).resolve().parent / "page_alert.mjs"), "--page"], check=True, capture_output=True, text=True,
                           timeout=60, input=json.dumps({"now": now.isoformat(), "features": feats, "isl": isl}))
        got = json.loads(r.stdout)
    except Exception as ex:
        print(f"  high surf page not written: {ex.__class__.__name__} {getattr(ex, 'stderr', '') or ''}"[:300])
        return h
    h = with_desc(NOW_RE.sub(lambda m: m[1] + got["html"] + m[2], h, count=1), got["lead"])
    h = MOD_RE.sub(rf"\g<1>{now.date().isoformat()}\g<2>", h)
    return with_css(UPD_RE.sub(rf"\g<1>{now.strftime('%B')} {now.day}, {now.year}\g<2>", h, count=1))


def brown_water_now(h, got, now):
    """The page that answers "brown water advisory <island> today": every advisory open on the State's list, by place, and the dated
    start of its search description. The words come from scripts/water_now.inc.js, which the browser runs again when the page is
    opened. When the list was not read (got None) the page stays as it was: it names the time it was read."""
    if not got or not WATER_NOW_RE.search(h):
        return h
    new = with_desc(WATER_NOW_RE.sub(lambda m: m[1] + got["html"] + m[2], h, count=1), got["lead"])
    new = MOD_RE.sub(rf"\g<1>{now.date().isoformat()}\g<2>", new)
    return with_css(UPD_RE.sub(rf"\g<1>{now.strftime('%B')} {now.day}, {now.year}\g<2>", new, count=1))


def closures_now(h, isl, feats, got, now):
    """The page that answers "<island> beach closures today": the parts that go by the day (scripts/closures.py), the surf alerts of the
    island with the dated start of its search description, and the State's water advisories. What could not be read stays as it was: it
    names the time it was read."""
    import closures
    new = high_surf_now(closures.for_day(h, isl, now.date()), feats, now, isl)
    if got:
        new = WATER_NOW_RE.sub(lambda m: m[1] + got["html"] + m[2], new, count=1)
    if new == h:
        return h
    new = MOD_RE.sub(rf"\g<1>{now.date().isoformat()}\g<2>", new)
    return with_css(UPD_RE.sub(rf"\g<1>{now.strftime('%B')} {now.day}, {now.year}\g<2>", new, count=1))


RAIN_OUT = pathlib.Path(tempfile.gettempdir()) / "oceansafe-rain-by-side.json"   # same machine, next step of the daily job


def write_rain_by_side(pages, readings, today):
    """Today's forecast rain on each side of each island, averaged over its beaches.
    build_map_pages.py reads it for the rainy day pages and uses it only when the date is today."""
    src = ROOT / "netlify/functions/data/beaches.json"
    if not src.exists():
        return
    sides = {b["page"]: (b["island"], b["side"]) for b in json.loads(src.read_text(encoding="utf-8"))["beaches"] if b.get("page")}
    acc = {}
    for (tree, p, _h, _B, _n), c in zip(pages, readings):
        where = sides.get(f"{SITE}/{tree}/{p.stem}")
        if not where or not c or c.get("rain_sum") is None:
            continue
        acc.setdefault(where[0], {}).setdefault(where[1], []).append(c["rain_sum"])
    out = {"date": today, "unit": "inch", "source": "Open-Meteo forecast, daily precipitation sum at each beach",
           "islands": {isl: {side: {"rain": round(sum(v) / len(v), 2), "beaches": len(v)} for side, v in s.items()}
                       for isl, s in acc.items()}}
    RAIN_OUT.write_text(json.dumps(out, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--dry-run", action="store_true")
    ap.add_argument("--fixture", help="JSON file with readings and alerts, used in place of the network")
    ap.add_argument("--hubs-only", action="store_true", help="write the island hubs and landing pages, leave the beach pages alone")
    ap.add_argument("--urls-out", help="write the URLs of pages that changed to this file, one per line")
    args = ap.parse_args()
    now = datetime.datetime.now(HST)
    today = now.date().isoformat()
    asked = stamp(now.strftime("%Y-%m-%dT%H:%M"))

    pages = []                                       # (tree, path, html, B, name)
    for tree in TREES:
        for p in sorted((ROOT / tree).glob("*.html")):
            h = p.read_text(encoding="utf-8")
            if not COND_RE.search(h):
                continue
            m = B_RE.search(h)
            if not m:
                sys.exit(f"{p}: has a conditions card but no var B. The page template changed; fix this script before it runs again.")
            B = json.loads(m.group(1))
            nm = NAME_RE.search(h)
            name = re.sub(r"\s*\([^)]*draft[^)]*\)", "", nm.group(1)) if nm else B["short"]
            pages.append((tree, p, h, B, name))
    if not pages:
        sys.exit("no beach pages found")

    if args.fixture:
        fx = json.loads(pathlib.Path(args.fixture).read_text(encoding="utf-8"))
        readings = [reading(fx["forecast"], fx["surf"]) for _ in pages]
        alerts, feats = fx.get("alerts"), fx.get("features", [] if fx.get("alerts") == [] else None)
        tides = {k: [tuple(r) for r in v] for k, v in (fx.get("tides") or {}).items()}
        srf = SF.parse(fx["srf"]) if fx.get("srf") else None
        water = fx.get("water") or {}
        seen = SEEN.parse(fx.get("omr") or "")
    else:
        readings = fetch_readings([(x[3]["lat"], x[3]["lon"], ISLES[x[0]], x[1].stem) for x in pages], fetch_surf(now))
        alerts, feats = fetch_alerts()
        tides = fetch_tides(today)
        srf = SF.read(get)
        water = fetch_water()
        seen = SEEN.read(get)

    words = water_words(now, water)
    read = {t for t, k in ISLES.items() if k in words["pages"]}         # the trees whose list of water advisories was read
    cover = surf_cover(feats, {f"{x[0]}/{x[1].stem}": x[3]["nws"] for x in pages}, now)
    by_tree = {t: None if cover is None else {k.rsplit("/", 1)[1]: a for k, a in cover.items() if k.rsplit("/", 1)[0] == t} for t in TREES}

    labels = {}                                      # phase 3b: display names for the listed landing pages
    if CONVERT.exists():
        labels = {(x["tree"], x["stem"]): x.get("label") for x in json.loads(CONVERT.read_text(encoding="utf-8"))["pages"]}

    changed_urls, done, reset = [], 0, 0
    recs = beach_records()
    shut = {k: b["park_closed"] for k, b in recs.items() if b.get("park_closed")}
    never = set(shut) | {k for k, b in words["beaches"].items() if b["out"]}      # closed, by the park or by a water advisory: not offered as a beach nearby
    spots = {t: [(x[1].stem, x[4], f"/{t}/{x[1].stem}", (x[3]["lat"], x[3]["lon"]), c)
                 for x, c in zip(pages, readings) if x[0] == t and f"/{t}/{x[1].stem}" not in never] for t in TREES}
    guarded = kauai_guarded() if any(x[0] == "today" for x in pages) else None
    # Kauaʻi pages ask "Calmer nearby?" and may name one as calmer. A beach the map keeps only for its hazard is never the
    # answer: until Dec 26 2026 four south shore pages offered Brennecke Beach there, whose shorebreak injures necks and backs.
    calmer = [s for s in spots.get("today", []) if not recs.get(s[2], {}).get("hazard_only")]
    for (tree, p, h, B, name), c in zip(pages, readings):
        me = (p.stem, name, "", (B["lat"], B["lon"]), c)
        listed = bool(NEAR_RE.search(h))               # a phase 3b page: nearby readings live in their own box
        near = "" if listed else nearby_html(me, calmer if tree == "today" else spots[tree], tree == "today", guarded, by_tree[tree] if tree in read else None)
        island, zones = TREES[tree]
        path = f"/{tree}/{p.stem}"
        url, foul, wl = SITE + path, words["beaches"].get(path), water_line(h, words, path, tree in read)
        surf = None if cover is None else cover[f"{tree}/{p.stem}"]
        fc = forecast_line(srf, B["nws"], now)
        fc = f"{e(fc)} (official: {link(NWS_HFO)}, {issued(srf)})." if fc else ""
        saw = SEEN.said(seen.get(f"{tree}/{p.stem}"), now)
        st = tide_station(tree, B)
        tide = tide_line(st, tides.get(st[0]) if st else None, today)
        if c is None:
            new = with_desc(COND_RE.sub(lambda _: missing_block(name, asked), h, count=1), "")
            new = with_sources_ld(with_tldr(new, tldr(name, h, None, surf, asked, tree, fc, shut.get(path), wl, saw)), tree, name)
            new = with_snorkel(new, snorkel_now(tree, p.stem, None, surf, fc, tide, foul))
            reset += 1
        else:
            new = COND_RE.sub(lambda _: block(name, c, alert_line(alerts, island, zones), near, tide), h, count=1)
            new = with_desc(new, dated_lead(name, c, surf, shut.get(path), foul))
            new = with_sources_ld(with_tldr(new, tldr(name, h, c, surf, tree=tree, fc=fc, shut=shut.get(path), water=wl, seen=saw)), tree, name)
            new = with_snorkel(new, snorkel_now(tree, p.stem, c, surf, fc, tide, foul))
            if new != h:                         # dateModified moves only when the text moved
                new = MOD_RE.sub(rf"\g<1>{today}\g<2>", new)
            done += 1
        if tree == "today":
            new = with_alt(new, p.stem, by_tree[tree] if tree in read else None, never)
        if listed:
            new = NEAR_RE.sub(lambda _: near_now(me, spots[tree]), new, count=1)
            label = labels.get((tree, p.stem)) or re.sub(r"\s*\([^)]*\)", "", name)
            new = with_title(new, beach_title(label, B.get("category") == "noswim"))
            if c is not None and new != h:
                new = MOD_RE.sub(rf"\g<1>{today}\g<2>", new)
        if new != h and not args.hubs_only:
            changed_urls.append(url)
            if not args.dry_run:
                p.write_text(new, encoding="utf-8")

    islands = {}
    for tree in TREES:
        here = [(x[1].stem, x[4], x[3], c) for x, c in zip(pages, readings) if x[0] == tree]
        if here and any(c for *_, c in here):
            islands[tree] = hub_data(tree, TREES[tree][0], here, srf, recs)
            # The State's list as read now. When it was not read, the one the page has, which names the time it is from.
            j, hub = water.get(ISLES[tree]) if tree in read else None, ROOT / tree / "index.html"
            old = CALM_JSON_RE.search(hub.read_text(encoding="utf-8")) if not j and hub.exists() else None
            j = j or (json.loads(old[1]).get("wa") if old else None)
            if j:
                islands[tree]["wa"] = {k: j[k] for k in ("at", "island", "adv")}
    answers = calm_answers(now, islands, feats) if islands else {}
    for tree, D in islands.items():
        hub, ans = ROOT / tree / "index.html", answers.get(tree) or {}
        if hub.exists() and CALM_RE.search(h := hub.read_text(encoding="utf-8")):
            new = hub_title(with_rows(with_calm(h, D, ans, now), D))
            if new != h:
                new = MOD_RE.sub(rf"\g<1>{today}\g<2>", new)
                changed_urls.append(f"{SITE}/{tree}/")
                if not args.dry_run:
                    hub.write_text(new, encoding="utf-8")
        for f in LANDING.get(tree, ()):                # the island's landing page and its beach guide carry the same answer
            land = ROOT / f
            if not land.exists() or not SUM_RE.search(l0 := land.read_text(encoding="utf-8")):
                continue
            l1 = with_css(SUM_RE.sub(lambda _: landing_block(TREES[tree][0], tree, ans, now), l0, count=1))
            if l1 != l0:
                l1 = MOD_RE.sub(rf"\g<1>{today}\g<2>", l1)
                changed_urls.append(f"{SITE}/{f.replace('index.html', '').replace('.html', '')}")
                if not args.dry_run:
                    land.write_text(l1, encoding="utf-8")

    page = ROOT / HIGH_SURF
    if page.exists() and (new := high_surf_now(old := page.read_text(encoding="utf-8"), feats, now)) != old:
        changed_urls.append(f"{SITE}/{HIGH_SURF.replace('.html', '')}")
        if not args.dry_run:
            page.write_text(new, encoding="utf-8")

    for f, k in BROWN.items():
        page = ROOT / f
        if page.exists() and (new := brown_water_now(old := page.read_text(encoding="utf-8"), words["pages"].get(k), now)) != old:
            changed_urls.append(f"{SITE}/{f.replace('.html', '')}")
            if not args.dry_run:
                page.write_text(new, encoding="utf-8")

    for f, k in CLOSED.items():
        page = ROOT / f
        if page.exists() and (new := closures_now(old := page.read_text(encoding="utf-8"), k, feats, words["pages"].get(k), now)) != old:
            changed_urls.append(f"{SITE}/{f.replace('.html', '')}")
            if not args.dry_run:
                page.write_text(new, encoding="utf-8")

    if not args.dry_run and not args.hubs_only:
        write_rain_by_side(pages, readings, today)
    if feats is not None and not args.fixture and not args.dry_run:
        keep_alerts(feats, now)

    sm = ROOT / "sitemap.xml"
    if changed_urls and sm.exists() and not args.dry_run:
        text = sm.read_text(encoding="utf-8")
        want = set(changed_urls)

        def bump(m):
            loc = re.search(r"<loc>([^<]+)</loc>", m.group(0))
            if loc and loc.group(1) in want:
                return re.sub(r"<lastmod>[^<]*</lastmod>", f"<lastmod>{today}</lastmod>", m.group(0))
            return m.group(0)
        sm.write_text(re.sub(r"<url>.*?</url>", bump, text, flags=re.S), encoding="utf-8")

    if args.urls_out and not args.dry_run:
        pathlib.Path(args.urls_out).write_text("\n".join(changed_urls) + ("\n" if changed_urls else ""), encoding="utf-8")
    print(f"readings written on {done} pages | marked as no reading: {reset} | pages changed: {len(changed_urls)}"
          f" | NWS alerts read: {'no' if alerts is None else len(alerts)} | tide stations read: {len(tides)} of 5 | water advisories read: {len(read)} of 4 islands")
    if done == 0:
        sys.exit("no page got a reading. Check the Open-Meteo calls.")


if __name__ == "__main__":
    main()
