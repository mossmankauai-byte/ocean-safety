#!/usr/bin/env python3
"""Write today's readings into the beach pages so they can be read without running scripts.

Why: the conditions card on every beach page is filled in by the visitor's
browser. Search and assistant crawlers (OAI-SearchBot, PerplexityBot, ClaudeBot)
do not run scripts, so the only text they get from the card is "Reading today's
ocean conditions". This script asks the same two Open-Meteo services the page
asks, and writes the answer into the page as plain sentences. In a browser the
page's own script still replaces it with live values.

Rules this script keeps
  * Readings and a time stamp only. Never a verdict. A reading stays true as a
    statement about that time; a verdict goes stale.
  * If a reading cannot be fetched, the page says there is no reading and when it
    was asked. A stale or made up number is never left in place.
  * A value the feed did not return is named as missing, never filled in.
  * Cadence: early morning, near midday and early evening Hawaiʻi time, so the page never says "right now".
  * National Weather Service alerts are listed only when the service returns
    them. The page never says there are no alerts.
  * Google shows its stored copy of a page for a week or more. So the dated lines in the
    glance box and the live card carry data-nosnippet, and the search description names an
    alert that is in effect but never says there is none.
  * dateModified and the sitemap lastmod move only for pages that really changed.

Run by .github/workflows/daily-freshness.yml. Usage:
    python3 scripts/prerender_conditions.py            # fetch and write
    python3 scripts/prerender_conditions.py --dry-run  # fetch and report, write nothing
    python3 scripts/prerender_conditions.py --fixture scripts/data/prerender-fixture.json   # no network, for tests
"""
import argparse
import datetime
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
MARINE = ("https://marine-api.open-meteo.com/v1/marine?latitude={lat}&longitude={lon}"
          "&current=wave_height,wave_period&daily=wave_height_max"
          "&length_unit=imperial&timezone=Pacific%2FHonolulu&forecast_days=1")
ALERTS = "https://api.weather.gov/alerts/active?area=HI"
# NOAA tide prediction stations, the same ones the app and the connector use. tree -> (station id, station name).
TIDE_STATIONS = {"today": ("1611400", "Nāwiliwili"), "oahu/today": ("1612340", "Honolulu"),
                 "maui/today": ("1615680", "Kahului"), "big-island/today": ("1617433", "Kawaihae")}
TIDE_HILO = ("1617760", "Hilo")          # the east side of Hawaiʻi Island reads Hilo
TIDES = ("https://api.tidesandcurrents.noaa.gov/api/prod/datagetter?product=predictions&application=oceansafety.app"
         "&begin_date={day}&end_date={day}&datum=MLLW&station={id}&time_zone=lst&units=english&interval=hilo&format=json")

COND_RE = re.compile(r'<div id="cond-body"(?: data-nosnippet)?><div class="cond-(?:loading|static)"[^>]*>.*?</div></div>', re.S)
LOADING = '<div id="cond-body"><div class="cond-loading">Reading today\'s ocean conditions…</div></div>'
HUB_RE = re.compile(r'<div id="hub-readings">.*?</div><!--/hub-readings-->', re.S)
HUB_EMPTY = '<div id="hub-readings"></div><!--/hub-readings-->'
SUM_RE = re.compile(r'<div id="island-summary">.*?</div><!--/island-summary-->', re.S)
SUM_EMPTY = '<div id="island-summary"></div><!--/island-summary-->'
GRP_RE = re.compile(r'<div class="grp"><h2>([^<]+)</h2>')
ROW_RE = re.compile(r'<a class="row" href="([^"]+)"')
LANDING = {"today": "kauai", "oahu/today": "oahu", "maui/today": "maui", "big-island/today": "big-island"}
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


def fetch_readings(points):
    """points: list of (lat, lon). Returns one dict (or None) per point. Open-Meteo takes many points in one call.
    A group that fails is asked for again: one dropped connection used to leave Hawaiʻi Island, the last group,
    with no reading until the next run."""
    out = [None] * len(points)
    for start in range(0, len(points), 40):
        chunk = points[start:start + 40]
        lat = ",".join(f"{p[0]}" for p in chunk)
        lon = ",".join(f"{p[1]}" for p in chunk)
        for wait in (0,) + RETRY_AFTER:
            time.sleep(wait)
            try:
                fc = get(FORECAST.format(lat=lat, lon=lon))
                mar = get(MARINE.format(lat=lat, lon=lon))
                break
            except Exception as ex:
                print(f"  feed failed for beaches {start} to {start + len(chunk) - 1}: {ex.__class__.__name__} {getattr(ex, 'reason', '')}".rstrip())
        else:                              # three failed tries leave those beaches on the loading line
            continue
        fc = fc if isinstance(fc, list) else [fc]
        mar = mar if isinstance(mar, list) else [mar]
        if len(fc) != len(chunk) or len(mar) != len(chunk):
            print(f"  feed returned the wrong number of places for beaches {start} to {start + len(chunk) - 1}")
            continue
        for i, (f, m) in enumerate(zip(fc, mar)):
            out[start + i] = reading(f, m)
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


def reading(f, m):
    """One beach's numbers, or None when the two numbers that matter most are missing."""
    cur, mcur = (f or {}).get("current") or {}, (m or {}).get("current") or {}
    wave, wind = mcur.get("wave_height"), cur.get("wind_speed_10m")
    if wave is None or wind is None:
        return None
    return {"wave": wave, "period": mcur.get("wave_period"), "wind": wind, "gust": cur.get("wind_gusts_10m"),
            "dir": cur.get("wind_direction_10m"), "air": cur.get("temperature_2m"), "uv": cur.get("uv_index"),
            "rain": cur.get("precipitation"), "at": cur.get("time"),
            "wave_max": first((m or {}).get("daily"), "wave_height_max"),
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


MISSING = {"period": "wave period", "dir": "wind direction", "gust": "gusts", "air": "air temperature",
           "wave_max": "the day's wave high", "wind_max": "the day's wind high", "uv_max": "UV index", "rain_sum": "rain"}


def sentences(name, c):
    """Only values the feed returned. A value it did not return is named as missing, never filled in."""
    now = [f"waves near {c['wave']:.1f} ft" + (f" about {c['period']:.0f} seconds apart" if c.get("period") else ""),
           f"wind {c['wind']:.0f} mph" + (f" from the {COMPASS[int((c['dir'] + 22.5) // 45) % 8]}" if c.get("dir") is not None else "")
           + (f" with gusts to {c['gust']:.0f} mph" if c.get("gust") is not None else "")]
    if c.get("air") is not None: now.append(f"air temperature {c['air']:.0f}°F")
    s1 = f"At {name}, the model reading {at_text(c.get('at'))} was {', '.join(now)}."
    day = []
    if c.get("wave_max") is not None: day.append(f"waves up to {c['wave_max']:.1f} ft")
    if c.get("wind_max") is not None:
        day.append(f"wind up to {c['wind_max']:.0f} mph" + (f" with gusts to {c['gust_max']:.0f} mph" if c.get("gust_max") is not None else ""))
    if c.get("uv_max") is not None: day.append(f"UV index peaking near {c['uv_max']:.0f}")
    if c.get("rain_sum") is not None: day.append(f"{c['rain_sum']:.2f} in of rain")
    s2 = f"Forecast for the whole day: {', '.join(day)}." if day else ""
    gone = [v for k, v in MISSING.items() if c.get(k) is None]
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


def until(iso):
    try:
        t = datetime.datetime.fromisoformat(iso).astimezone(HST)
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


def nearby_html(me, others, pick, guarded, surf=None):
    """The three nearest beaches on the same island with a reading from this same run.

    me / others: (stem, name, href, (lat, lon), reading). Readings only on every island.
    Kauaʻi (pick=True) lists a lifeguarded beach first and may name the one that read
    calmer: the smallest wave height of the three, by at least half a foot. Never safe or safer.
    surf: beach stem -> its NWS surf alert. When an alert covers this beach or one of the three, or the
    alerts were not read, nothing is called calmer and the wave height picks nothing.
    """
    near = sorted((o for o in others if o[0] != me[0] and o[4] is not None), key=lambda o: miles(me[3], o[3]))[:3]
    if not near:
        return ""
    calm = pick and surf is not None and not any(surf.get(o[0], True) for o in [me] + near)
    if pick and guarded is not None:
        near.sort(key=lambda o: o[0] not in guarded)          # stable: lifeguarded first, then by distance
    bits = []
    for stem, name, href, ll, c in near:
        tag = " (lifeguard tower)" if pick and guarded and stem in guarded else ""
        bits.append(f'<a href="{e(href)}">{e(name)}</a>{tag}, {miles(me[3], ll):.0f} mi: waves {c["wave"]:.1f} ft, wind {c["wind"]:.0f} mph')
    p = 'style="font-size:14.5px;color:#33403f;margin:0 0 7px"'
    head = "Calmer nearby?" if calm else "Nearby beaches, same reading"
    out = f"<p {p}><strong>{head}</strong> " + "; ".join(bits) + ".</p>"
    if calm and guarded is not None:
        w = sorted(near, key=lambda o: o[4]["wave"])
        if len(w) > 1 and w[1][4]["wave"] - w[0][4]["wave"] >= 0.5:
            out += (f"<p {p}>{e(w[0][1])} read calmer at that time, with the smallest waves of the {len(w)} listed. "
                    "That is a model reading, not a verdict: the lifeguards and the National Weather Service have the final word.</p>")
    return out


def near_now(me, others):
    """Phase 3b: the readings at the three nearest beaches, in a box outside the live card so it
    stays on the page after the live values load. Nearest first on every island. No ranking, no pick."""
    near = sorted((o for o in others if o[0] != me[0] and o[4] is not None), key=lambda o: miles(me[3], o[3]))[:3]
    if not near:
        return NEAR_EMPTY
    st = stamp(near[0][4].get("at"))
    when = f"Read {st}." if st else "The feed did not give a read time."
    items = "".join(f'<li><a data-ev="nearby_click" href="{e(href)}">{e(name)}</a>, {miles(me[3], ll):.0f} mi away: '
                    f'waves {c["wave"]:.1f} ft, wind {c["wind"]:.0f} mph</li>' for stem, name, href, ll, c in near)
    return ('<div id="near-now"><div class="near-now"><h2>Readings at nearby beaches</h2>'
            f"<p>{e(when)} Model readings from Open-Meteo, nearest first. This is not a ranking.</p><ul>{items}</ul></div></div><!--/near-now-->")


def short_date(iso):
    """'2026-12-21T05:00' -> 'Dec 21'. None when the feed gave no time: never a made up date."""
    try:
        t = datetime.datetime.fromisoformat(iso)
    except (TypeError, ValueError):
        return None
    return f"{t.strftime('%b')} {t.day}"


def with_title(h, title):
    out = TITLE_RE.sub(lambda _: f"<title>{e(title)}</title>", h, count=1)
    return OGT_RE.sub(lambda mm: mm.group(1) + e(title) + mm.group(2), out)


def beach_title(label, c, noswim=False):
    """Phase 3b search title for a listed page: what the page reads and the date of the reading.
    Never "open" or "closed": the page has no official status to report. No reading: no date.
    A page marked not a swimming beach never says swimming."""
    day = short_date(c.get("at")) if c else None
    if not day:
        return f"{label} today: live waves and wind reading"
    return f"{label} today: {day} waves and wind reading" if noswim else f"{label} swimming conditions today: {day} reading"


def hub_title(h, rows):
    day = next((d for d in (short_date(c.get("at")) for _, _, c in rows) if d), None)
    m = TITLE_RE.search(h)
    if not m:
        return h
    cur = html.unescape(m.group(0)[7:-8])
    new = HUB_TITLE_RE.sub(f"Conditions Today, {day}:" if day else "Conditions Today:", cur, count=1)
    return with_title(h, new) if new != cur else h


ALT_RE = re.compile(r'<a class="alt"(?: style="display:none")? href="/today/(\w+)"')


def with_alt(h, stem, surf):
    """The "Calmer beach nearby" link: hidden while an alert covers this beach or that one, or when the alerts were
    not read. The page's own script decides again in the browser."""
    def one(m):
        ok = surf is not None and not surf.get(stem, True) and not surf.get(m[1], True)
        return f'<a class="alt"{"" if ok else " style=" + chr(34) + "display:none" + chr(34)} href="/today/{m[1]}"'
    return ALT_RE.sub(one, h)


DESC_RE = re.compile(r'(<meta (name="description"|property="og:description"|name="twitter:description") content=")([^"]*)(")')
LEAD_RE = re.compile(r"^.*?\(read [^)]*\)\. ")


def surf_cover(feats, beaches, now):
    """beach key -> its NWS surf alert, {} when it has none, by the app's own rule (scripts/nws_surf.inc.js,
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


def surf_when(ms, short=False):
    t = datetime.datetime.fromtimestamp(ms / 1000, HST)
    hm = t.strftime("%I:%M %p").lstrip("0")
    return f"{t.strftime('%a')} {hm}" if short else f"{hm} HST {t.strftime('%A, %B')} {t.day}"


def surf_text(a, short=False):
    """'High Surf Warning in effect until 6:00 AM HST Saturday, December 26'. The end time is always there when NWS gives one,
    so the line still reads true after the alert is over."""
    if not a["now"]:
        return f"{a['ev']} {'from' if short else 'starts'} {surf_when(a['from'], short)}"
    return a["ev"] + ("" if short else " in effect") + (f" until {surf_when(a['to'], short)}" if a["end"] else "")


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


def desc_lead(name, island, c, surf):
    """The dated first sentence of the search listing: readings and NWS surf alerts, never a verdict.
    The beach name is left out on purpose: the title already carries it, so the readings show first.
    The app's link previews read this sentence back (netlify/edge-functions/share-preview.js, parseLead), so
    after changing its shape run: node tests/share-preview/run.mjs"""
    try:
        t = datetime.datetime.fromisoformat(c.get("at"))
    except (TypeError, ValueError):
        return ""                    # no time from the feed, so no dated line
    ob = open_bit(name, t)
    s = f"{t.strftime('%b')} {t.day}" + (f" ({ob})" if ob else "") + f": waves near {c['wave']:.1f} ft, wind {c['wind']:.0f} mph"
    if surf:                         # never "no alert": Google can show this line for a week, past the next warning
        s += f", NWS {surf_text(surf, True)}"
    return s + f" (read {t.strftime('%I:%M %p').lstrip('0')} HST). "


def preview_lead(name, c, surf):
    """The dated first sentence of this page's own link preview: a surf alert or an open or closed day, else nothing.
    No wave or wind number, as in the app's previews (Nick, 21 Dec 2026): the model's open water waves can be several
    times the surf the app reads at a sheltered beach, and a preview stays in a chat long after the reading."""
    try:
        t = datetime.datetime.fromisoformat(c.get("at"))
    except (TypeError, ValueError):
        return ""
    says = [x for x in (open_bit(name, t), f"NWS {surf_text(surf, True)}" if surf else "") if x]
    return f"{t.strftime('%b')} {t.day}: {'; '.join(says)} (read {t.strftime('%I:%M %p').lstrip('0')} HST). " if says else ""


def with_desc(h, lead, preview):
    """Put the dated sentence in front of the page's own description, or take an old one off when it is empty.
    lead goes into the search listing, preview into the two tags link previews read."""
    return DESC_RE.sub(lambda m: m[1] + e(lead if m[2].startswith('name="desc') else preview, quote=True) + LEAD_RE.sub("", m[3], count=1) + m[4], h)


# "Today at a glance": a dated summary right under the title, rewritten every morning (Nick, 19 Dec 2026,
# from the TLDR at the top idea). Readings, the NWS surf alert, the lifeguard hours and the page's own
# one thing to know. Never a verdict; a sentence about deaths or rescues is left out of the summary.
TLDR_RE = re.compile(r'<div class="tldr" id="tldr"[^>]*>.*?</div><!--/tldr-->', re.S)
H1_END = "</h1>"
LG_RE = re.compile(r'<b>Lifeguard</b><span>([^<]*)</span>')
ONE_RE = re.compile(r'The one thing to know</h2>\s*<p[^>]*>(.*?)</p>', re.S)
TOLL = re.compile(r"\b(drown\w*|die[sd]?|death\w*|deaths|fatal\w*|killed|rescue\w*|injur\w*|paraly\w*)\b|\bsafe", re.I)


# The official source behind each fact in the glance box (Nick, 19 Dec 2026: ChatGPT adds "official" to
# safety searches, and every fact here comes from an official source, so say which one beside the fact).
NWS_HFO = ("National Weather Service Honolulu", "https://www.weather.gov/hfo/")
STATE_LG = ("State of Hawaiʻi lifeguarded beaches list", "https://oceansafety.hawaii.gov/list-of-lifeguarded-beaches/")
OPEN_METEO = ("Open-Meteo marine model", "https://open-meteo.com/")
AGENCY = {"today": ("Kauaʻi Ocean Safety Bureau", "https://www.kauai.gov/Government/Departments-Agencies/Fire-Department/Ocean-Safety-Bureau"),
          "oahu/today": ("City and County of Honolulu Ocean Safety", "https://emergencyservices.honolulu.gov/staying-safe-on-oahu/"),
          "maui/today": ("Maui County Ocean Safety", "https://www.mauicounty.gov/463/Ocean-Safety"),
          "big-island/today": ("Hawaiʻi County Ocean Safety", "")}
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


def tldr(name, h, c, surf, when="", tree=""):
    """The summary box. c None means the feed gave nothing: say so, with the time it was asked."""
    lg = LG_RE.search(h)
    rows, stays, ob = [], [], ""      # rows: dated lines, kept out of Google's previews. stays: lines that do not go stale
    if c is None:
        head = f"No reading this time (asked {when})."
    else:
        t = datetime.datetime.fromisoformat(c["at"]) if c.get("at") else None
        ob = open_bit(name, t) if t else ""
        head = (f"{t.strftime('%a')}, {t.strftime('%b')} {t.day}, read {t.strftime('%I:%M %p').lstrip('0')} HST" if t else "Today")
        w = f"Waves near {c['wave']:.1f} ft, wind {c['wind']:.0f} mph" + (f", gusts to {c['gust']:.0f}" if c.get("gust") is not None else "")
        rows.append(e(w + f" ({OPEN_METEO[0]})."))
    if surf is not None:                             # alerts are read apart from the wave model, so they show without it
        rows.append((f"NWS surf alert: {e(surf_text(surf))}" if surf else "No NWS surf alert in effect for this beach at that time")
                    + f" (official: {link(NWS_HFO)}).")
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
    srcs = [link(NWS_HFO) + " for surf alerts"] + ([link(ag) + " and the " + link(STATE_LG) + " for lifeguard towers and hours"] if ag else []) \
        + ([link(OPEN_SOURCE[name]) + " for open days"] if name in OPEN_SOURCE else []) 
    return ('<div class="tldr" id="tldr" style="background:#fdf2d6;border-left:4px solid #0b485b;border-radius:8px;'
            'padding:10px 14px;margin:10px 0 12px;font-size:14.5px;color:#1c2b2a">'
            f'<div data-nosnippet><p {p}><strong>Today at a glance</strong> ({e(head)})</p>'
            + "".join(f"<p {p}>{r}</p>" for r in rows) + "</div>"
            + "".join(f"<p {p}>{r}</p>" for r in stays)
            + f'<p style="margin:4px 0 0;font-size:12.5px;color:#5b6b6a">Official sources: {"; ".join(srcs)}. Waves and wind: {link(OPEN_METEO)}, a forecast model.</p>'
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
            f"<p {p}>{e(s1)}</p>" + (f"<p {p}>{e(s2)}</p>" if s2 else "") + (f"<p {p}>{e(alert)}</p>" if alert else "")
            + (f'<p {p} id="tide-line">{e(tide)}</p>' if tide else "") + near
            + f'<p {p}>These are model readings from Open-Meteo, not a verdict. Ocean Safe does not call a beach safe. '
            'This text is rewritten a few times a day, not live, so check the time above. '
            'Live values load in your browser and may differ.</p></div></div>')


def missing_block(name, when):
    """The feed gave no wave height or wind for this beach. Say so, with the time it was asked."""
    p = 'style="font-size:14.5px;color:#33403f;margin:0 0 7px"'
    return ('<div id="cond-body" data-nosnippet><div class="cond-static" data-prerendered="0">'
            f"<p {p}>{e(f'No reading for {name}: the Open-Meteo feed did not return wave height and wind for this beach when Ocean Safe asked at {when}.')}</p>"
            f'<p {p}>Live values load in your browser when the feed answers. Check the National Weather Service and the lifeguards before you go.</p></div></div>')


def hub_block(island, rows, alert):
    if not rows:
        return HUB_EMPTY
    at = at_text(rows[0][2].get("at"))
    def high(c):
        return "%.1f ft" % c["wave_max"] if c.get("wave_max") is not None else ""
    body = "".join('<tr><td><a href="%s">%s</a></td><td>%.1f ft</td><td>%s</td><td>%.0f mph</td></tr>'
                   % (e(href), e(name), c["wave"], high(c), c["wind"]) for name, href, c in rows)
    cell = 'style="text-align:left;padding:7px 10px;border-bottom:1px solid #e5e7eb"'
    body = body.replace("<td>", f"<td {cell}>")
    return ('<div id="hub-readings"><h2 style="font-size:18px;margin:22px 0 4px">'
            f"{e(island)} wave height and wind by beach</h2>"
            f'<p style="font-size:13px;color:#6b7280">Model readings from Open-Meteo {e(at)}, rewritten a few times a day, not live. Readings, not a verdict.</p>'
            + (f'<p style="font-size:14px;color:#33403f;margin-top:6px">{e(alert)}</p>' if alert else "")
            + '<table style="width:100%;border-collapse:collapse;font-size:14px;background:#fff;margin-top:8px">'
            f"<tr><th {cell}>Beach</th><th {cell}>Waves at reading</th><th {cell}>Waves, day high</th><th {cell}>Wind at reading</th></tr>"
            f"{body}</table></div><!--/hub-readings-->")


def hub_coasts(h):
    """Coast name -> the beach links under it, read from the hub's own groups. Groups that are not rows of beaches are skipped."""
    out, heads = [], list(GRP_RE.finditer(h))
    for i, m in enumerate(heads):
        seg = h[m.end():heads[i + 1].start() if i + 1 < len(heads) else len(h)]
        hrefs = ROW_RE.findall(seg)
        if hrefs:
            out.append((html.unescape(m.group(1)), set(hrefs)))
    return out


def span(vals, unit, fmt="%.1f"):
    lo, hi = min(vals), max(vals)
    return (fmt % lo if fmt % lo == fmt % hi else f"{fmt % lo} to {fmt % hi}") + " " + unit


def summary_block(island, rows, coasts, alert):
    """A dated paragraph of ranges for the island. Readings only: no beach is named, so nothing is ranked."""
    if not rows:
        return SUM_EMPTY
    cs = [c for _, _, c in rows]
    st = stamp(cs[0].get("at"))
    when = f"Read at {st}" if st else "Read at a time the feed did not give"
    n = len(cs)
    text = (f"{when}: Open-Meteo model readings at {n} {island} spot{'s' if n != 1 else ''} show waves of "
            f"{span([c['wave'] for c in cs], 'ft')} and wind of {span([c['wind'] for c in cs], 'mph', '%.0f')}.")
    highs = [c["wave_max"] for c in cs if c.get("wave_max") is not None]
    if highs:
        text += f" The model's high for waves through the day is {span(highs, 'ft')}."
    bits = []
    for coast, hrefs in coasts:
        w = [c["wave"] for _, href, c in rows if href in hrefs]
        if w:
            bits.append(f"{coast}, {span(w, 'ft')}")
    if len(bits) > 1:
        text += " Waves by coast: " + "; ".join(bits) + "."
    text += " These are numbers from a model, written into this page at the time shown. They are readings, not a verdict."
    return ('<div id="island-summary"><h2 style="font-size:18px;margin:22px 0 4px">'
            f"{e(island)} ocean readings today</h2>"
            f'<p style="font-size:15px;line-height:1.55;color:#33403f">{e(text)}</p>'
            + (f'<p style="font-size:14px;color:#33403f;margin-top:6px">{e(alert)}</p>' if alert else "")
            + "</div><!--/island-summary-->")


def with_summary(h, box, before=None):
    """Put the summary in its slot. A page with no slot gets one just above `before` (the hub table)."""
    if SUM_RE.search(h):
        return SUM_RE.sub(lambda _: box, h, count=1)
    if before and before in h:
        return h.replace(before, box + "\n" + before, 1)
    return h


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
        readings = [reading(fx["forecast"], fx["marine"]) for _ in pages]
        alerts, feats = fx.get("alerts"), fx.get("features", [] if fx.get("alerts") == [] else None)
        tides = {k: [tuple(r) for r in v] for k, v in (fx.get("tides") or {}).items()}
    else:
        readings = fetch_readings([(x[3]["lat"], x[3]["lon"]) for x in pages])
        alerts, feats = fetch_alerts()
        tides = fetch_tides(today)

    cover = surf_cover(feats, {f"{x[0]}/{x[1].stem}": x[3]["nws"] for x in pages}, now)
    by_tree = {t: None if cover is None else {k.rsplit("/", 1)[1]: a for k, a in cover.items() if k.rsplit("/", 1)[0] == t} for t in TREES}

    labels = {}                                      # phase 3b: display names for the listed landing pages
    if CONVERT.exists():
        labels = {(x["tree"], x["stem"]): x.get("label") for x in json.loads(CONVERT.read_text(encoding="utf-8"))["pages"]}

    changed_urls, done, reset, hub_rows = [], 0, 0, {t: [] for t in TREES}
    spots = {t: [(x[1].stem, x[4], f"/{t}/{x[1].stem}", (x[3]["lat"], x[3]["lon"]), c)
                 for x, c in zip(pages, readings) if x[0] == t] for t in TREES}
    guarded = kauai_guarded() if any(x[0] == "today" for x in pages) else None
    for (tree, p, h, B, name), c in zip(pages, readings):
        me = (p.stem, name, "", (B["lat"], B["lon"]), c)
        listed = bool(NEAR_RE.search(h))               # a phase 3b page: nearby readings live in their own box
        near = "" if listed else nearby_html(me, spots[tree], tree == "today", guarded, by_tree[tree])
        island, words = TREES[tree]
        url = f"{SITE}/{tree}/{p.stem}"
        surf = None if cover is None else cover[f"{tree}/{p.stem}"]
        if c is None:
            new = with_desc(COND_RE.sub(lambda _: missing_block(name, asked), h, count=1), "", "")
            new = with_sources_ld(with_tldr(new, tldr(name, h, None, surf, asked, tree)), tree, name)
            reset += 1
        else:
            st = tide_station(tree, B)
            tide = tide_line(st, tides.get(st[0]) if st else None, today)
            new = COND_RE.sub(lambda _: block(name, c, alert_line(alerts, island, words), near, tide), h, count=1)
            new = with_desc(new, desc_lead(name, island, c, surf), preview_lead(name, c, surf))
            new = with_sources_ld(with_tldr(new, tldr(name, h, c, surf, tree=tree)), tree, name)
            if new != h:                         # dateModified moves only when the text moved
                new = MOD_RE.sub(rf"\g<1>{today}\g<2>", new)
            hub_rows[tree].append((name, f"/{tree}/{p.stem}", c))
            done += 1
        if tree == "today":
            new = with_alt(new, p.stem, by_tree[tree])
        if listed:
            new = NEAR_RE.sub(lambda _: near_now(me, spots[tree]), new, count=1)
            label = labels.get((tree, p.stem)) or re.sub(r"\s*\([^)]*\)", "", name)
            new = with_title(new, beach_title(label, c, B.get("category") == "noswim"))
            if c is not None and new != h:
                new = MOD_RE.sub(rf"\g<1>{today}\g<2>", new)
        if new != h and not args.hubs_only:
            changed_urls.append(url)
            if not args.dry_run:
                p.write_text(new, encoding="utf-8")

    for tree, rows in hub_rows.items():
        hub = ROOT / tree / "index.html"
        if not hub.exists():
            continue
        h = hub.read_text(encoding="utf-8")
        if not HUB_RE.search(h):
            continue
        island, words = TREES[tree]
        alert = alert_line(alerts, island, words)
        box = summary_block(island, rows, hub_coasts(h), alert)
        new = HUB_RE.sub(lambda _: hub_block(island, rows, alert), with_summary(h, box, '<div id="hub-readings">'), count=1)
        if "<!-- convert -->" in new:                  # phase 3b: the listed hubs carry the reading's date in the title
            new = hub_title(new, rows)
        if rows and new != h:
            new = MOD_RE.sub(rf"\g<1>{today}\g<2>", new)
        if new != h:
            changed_urls.append(f"{SITE}/{tree}/")
            if not args.dry_run:
                hub.write_text(new, encoding="utf-8")
        land = ROOT / LANDING.get(tree, "-") / "index.html"      # the island landing page carries the same paragraph
        if land.exists():
            l0 = land.read_text(encoding="utf-8")
            l1 = with_summary(l0, box)
            if rows and l1 != l0:
                l1 = MOD_RE.sub(rf"\g<1>{today}\g<2>", l1)
            if l1 != l0:
                changed_urls.append(f"{SITE}/{LANDING[tree]}/")
                if not args.dry_run:
                    land.write_text(l1, encoding="utf-8")

    if not args.dry_run and not args.hubs_only:
        write_rain_by_side(pages, readings, today)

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
          f" | NWS alerts read: {'no' if alerts is None else len(alerts)} | tide stations read: {len(tides)} of 5")
    if done == 0:
        sys.exit("no page got a reading. Check the Open-Meteo calls.")


if __name__ == "__main__":
    main()
