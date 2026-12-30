#!/usr/bin/env python3
"""Pages that answer "is there one map for all of this" and "what is open today".

  /hawaii-map/                       one page that counts every layer of the map, per island
  /<island>/markets/today            farmers markets open today and tomorrow, with the date in the answer
  /<island>/activities/rainy-day     places marked indoors or fine in rain, plus today's markets

Every row links to the live map opened on that exact place. The day pages are rebuilt each
morning by .github/workflows/daily-freshness.yml, and they say the date they were built for,
so a stale copy can be told apart from a fresh one.

Records come from scripts/export_places.mjs and netlify/functions/data/*.json. Nothing here
calls the network, names a paid offer or gives a verdict on a beach.

  python3 scripts/build_map_pages.py            write the pages and add them to the sitemap
  python3 scripts/build_map_pages.py --check    build in memory and run the house rule check
"""
import datetime
import json
import pathlib
import sys
import tempfile

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
import build_today_pages as T  # noqa: E402
from title_fit import fit, pick  # noqa: E402
import build_season_pages as S  # noqa: E402
import build_shore_pages as SH  # noqa: E402
import build_place_pages as PP  # noqa: E402
import market_times as MT  # noqa: E402
import opening_hours as OH  # noqa: E402

ROOT, SITE, e = T.ROOT, T.SITE, T.e
DATA_KEY = SH.DATA_KEY
DAYS = MT.DAYS
# The day in Hawaiʻi (UTC minus 10, no daylight time), not the day on the build machine.
NOW = datetime.datetime.now(datetime.timezone.utc) - datetime.timedelta(hours=10)
DAY = NOW.date()
STAMP = DAY.isoformat()


def holiday(day):
    """(Thanksgiving, Christmas Day or New Year's Day when the day is one of them, a sentence when the day after it is one, and on both
    days the way to the page on sights, shops and buses, which scripts/holiday_page.py writes).
    No market is called open on those three: some skip a holiday, and no record says which."""
    big, nxt = OH.big_day(day), OH.big_day(day + datetime.timedelta(1))
    link = f' On the holiday: <a href="{OH.PAGE}">which sights, shops and buses are open</a>.'
    return big, f" That is {nxt}, when some markets stay shut." if nxt else "", link if big or nxt else ""


BIG, EVE, ELSE = holiday(DAY)


def long_day(d):
    return f"{DAYS[(d.weekday() + 1) % 7]}, {d.strftime('%B')} {d.day}"


def dow(d):
    return (d.weekday() + 1) % 7


def hours(p, d):
    return MT.span(*MT.on(p, d))


def on_day(markets, d):
    """The markets that run on one day of the week, the first to open first."""
    return sorted([p for p in markets if MT.on(p, d)], key=lambda p: MT.on(p, d)[0])


def shell(title, desc, url, og, ld, style, crumb, body, cta, more):
    return T.HEAD.format(title=e(fit(title)), desc=e(desc), url=url, og=e(og), ld=ld, style=style, robots="") + f"""<body>
<div class="wrap">
<header class="top"><a href="/"><img class="logo" src="/icons/logo-128.webp" width="42" height="42" alt=""><span class="brand">OceanSafe<small>Hawaiʻi</small></span></a></header>
<nav class="crumb">{crumb}</nav>
{body}
{cta}
<footer>
<p><strong>OceanSafe</strong> is a free, no-login ocean guide for Hawaiʻi visitors. We describe conditions and patterns and don't certify any beach as safe. Hours and prices change, so check with the place before you go.</p>
<p style="margin-top:8px">{more}</p>
</footer>
</div>
</body>
</html>
"""


def graph(name, url, qa, items=None):
    g = [{"@type": "CollectionPage", "name": name, "url": url, "dateModified": STAMP,
          "isPartOf": {"@type": "WebSite", "name": "OceanSafe", "url": SITE + "/"}},
         {"@type": "FAQPage", "mainEntity": [
             {"@type": "Question", "name": q, "acceptedAnswer": {"@type": "Answer", "text": a}} for q, a in qa]}]
    if items:
        g.insert(1, {"@type": "ItemList", "itemListElement": [
            {"@type": "ListItem", "position": n + 1, "name": nm, "url": u} for n, (nm, u) in enumerate(items)]})
    return json.dumps({"@context": "https://schema.org", "@graph": g}, ensure_ascii=False)


def updated():
    return f'<p class="upd">Written for {long_day(DAY)}, {DAY.year}, Hawaiʻi time</p>'


def market_row(key, p, isl, d):
    where = ", ".join(x for x in [PP.field(p, "address"), T.clean(p.get("r") or "")] if x)
    return (f'<a class="row" href="/?island={isl["app"]}&amp;market={p["id"]}"><span class="rdot rn"></span><span class="rmain">'
            f'<span class="rnm">{e(T.clean(p["name"]))}</span><span class="rd">{e(hours(p, d))}{" · " + e(where) if where else ""}</span>'
            f'</span><span class="rarrow">→</span></a>')


def said(items, d):
    return "; ".join(f"{T.clean(p['name'])} ({hours(p, d)})" for p in items)


def markets_desc(lab, today, answer):
    """The search description of a markets today page: the answer, with as much of each market as 160 characters hold."""
    head = f"{lab} farmers markets open today, {long_day(DAY)}"
    rest = f"{len(today)} {head}, with hours and address, tomorrow's and the rest of the week, each on the live map."
    if not today: rest = f"No {lab} farmers market in OceanSafe's records is open today, {long_day(DAY)}. The next ones, with hours and address, each on the live map."
    if BIG and today:
        head = f"Today is {BIG}, when some farmers markets stay shut. A regular day on {lab}"
        rest = f"Today is {BIG}, when some {lab} farmers markets stay shut. Which ones have a regular day, with hours, and the rest of the week."
    opens = [f"{T.clean(p['name'])} {hours(p, dow(DAY)).replace(':00 ', ' ')}" for p in today]
    tries = [answer] + ([f"{head}: {'; '.join(opens)}.", f"{head}: {', '.join(T.clean(p['name']) for p in today)}."] if today else [])
    return next((t for t in tries if len(t) <= 160), rest)


def markets_today(key, markets, style):
    isl = S.ISLANDS[key]
    lab = isl["label"]
    url = f"{SITE}/{key}/markets/today"
    by = {d: on_day(markets, d) for d in range(7)}
    now, then = dow(DAY), (dow(DAY) + 1) % 7
    today, tomorrow = by[now], by[then]
    nxt = next((d for d in ((now + k) % 7 for k in range(1, 8)) if by[d]), None)
    n = len(today)
    if n and BIG:
        answer = (f"Today, {long_day(DAY)}, is {BIG}, and some farmers markets skip a holiday. OceanSafe's records do not say which do. "
                  f"{'These have' if n > 1 else 'This one has'} a regular day on {lab} today: {said(today, now)}. Ask the market before you drive.")
    elif n:
        answer = (f"{n} {lab} farmers market{'s are' if n > 1 else ' is'} open today, {long_day(DAY)}, in OceanSafe's records: {said(today, now)}.")
    else:
        answer = f"No {lab} farmers market in OceanSafe's records is open today, {long_day(DAY)}."
        if nxt is not None: answer += f" The next ones are on {DAYS[nxt]}: {said(by[nxt], nxt)}."
    h1 = f"{lab} farmers markets {f'on {BIG}' if BIG else 'open today'}: {long_day(DAY)}"
    body = f'<h1>{e(h1)}</h1>\n<p class="lede">{e(answer)} Tap a market to open it on the live map.</p>\n{updated()}\n'
    if today:
        body += f'<div class="grp"><h2>{"A regular day" if BIG else "Open today"}, {DAYS[now]}</h2>{"".join(market_row(key, p, isl, now) for p in today)}</div>\n'
    if tomorrow:
        body += f'<div class="grp"><h2>Tomorrow, {DAYS[then]}</h2>{"".join(market_row(key, p, isl, then) for p in tomorrow)}</div>\n'
    for d in ((now + k) % 7 for k in range(2, 7)):
        if by[d]: body += f'<div class="grp"><h2>{DAYS[d]}</h2>{"".join(market_row(key, p, isl, d) for p in by[d])}</div>\n'
    qa = [(f"What farmers markets are open on {lab} today?", answer),
          (f"What farmers markets are open on {lab} tomorrow?",
           (f"Tomorrow, {DAYS[then]}: {said(tomorrow, then)}.{EVE}" if tomorrow else f"None in OceanSafe's records tomorrow, {DAYS[then]}.")),
          (f"Is there a map of {lab} farmers markets?",
           f"Yes. The free OceanSafe map shows every market next to the beaches and trails: {SITE}/?island={isl['app']} . "
           "Each market on this page links to the map opened on that market.")]
    qa += PP.gone_qa(key)
    body += f'<p class="note">Days and hours are from OceanSafe\'s records. Markets close on some holidays and in bad weather, so check with the market before you drive.{ELSE}</p>\n'
    body += SH.faq_block(qa)
    title = f"{lab} farmers markets {f'on {BIG}, {DAY:%B} {DAY.day}' if BIG else f'open today, {long_day(DAY)}'} | OceanSafe"
    desc = markets_desc(lab, today, answer)
    crumb = f'<a href="/">Home</a> &rsaquo; <a href="/{key}/markets/">{e(lab)} farmers markets</a> &rsaquo; Open today'
    cta = (f'<a class="cta" href="/?island={isl["app"]}">Open the {e(lab)} map in OceanSafe →'
           '<small>Markets, beaches, trails and today\'s conditions on one map. Free, no signup</small></a>')
    more = (f'More for {e(lab)}: <a href="/{key}/markets/">all farmers markets</a> &middot; <a href="/{key}/activities/rainy-day">rainy day ideas</a>'
            f' &middot; <a href="/{key}/trails/">trails</a> &middot; <a href="{isl["hub"]}">beaches today</a> &middot; <a href="/hawaii-map/">everything on the map</a>')
    items = [(T.clean(p["name"]), f"{SITE}/?island={isl['app']}&market={p['id']}") for p in today + tomorrow]
    return url, shell(title, desc, url, h1, graph(h1, url, qa, items), style, crumb, body, cta, more)


def rain_ok(p):
    tags = p.get("tags") or []
    return "rain_ok" in tags or "indoor" in tags


RAIN_ATLAS = "https://rainfall.geography.hawaii.edu/"
NWS_FLOOD = "https://www.weather.gov/safety/flood"
# Where the trade winds drop most of the rain, and the side that usually stays drier (Rainfall Atlas of Hawaiʻi).
WET_DRY = {"kauai": ("on the North Shore and the East Side", "the South Shore around Poʻipū and the West Side around Waimea"),
           "maui": ("on the Hāna side and the North Shore around Haʻikū", "South Maui (Kīhei, Wailea), Lahaina and Kāʻanapali"),
           "oahu": ("on the Windward side (Kailua, Kāneʻohe) and in the valleys behind Honolulu", "the Leeward side (Waiʻanae, Ko Olina) and Waikīkī"),
           "big-island": ("in Hilo and Puna", "Kona and the Kohala resort coast")}
# Waterfall lookouts in the records that you see from the road or a short paved path.
FALLS = {"kauai": ["wailua_falls", "opaekaa_falls"], "big-island": ["hi_rainbow_falls", "hi_akaka_falls"]}
RAIN_FILE = pathlib.Path(tempfile.gettempdir()) / "oceansafe-rain-by-side.json"   # same machine, next step of the daily job
# How a sentence names each side: (row label, "the most rain ___").
SIDE_SAY = {"North Shore": ("North Shore", "on the North Shore"), "East Side": ("East Side", "on the East Side"),
            "South Shore": ("South Shore", "on the South Shore"), "West Side": ("West Side", "on the West Side"),
            "West Maui": ("West Maui", "in West Maui"), "South Maui": ("South Maui", "in South Maui"),
            "East/Hāna": ("East Maui and Hāna", "on the Hāna side"), "Windward": ("Windward side", "on the Windward side"),
            "Leeward": ("Leeward side", "on the Leeward side"), "Kona": ("Kona", "on the Kona side"),
            "Kohala": ("Kohala coast", "on the Kohala coast"), "Hilo/Puna": ("Hilo and Puna", "in Hilo and Puna"),
            "Kaʻū": ("Kaʻū", "in Kaʻū")}


def rain_today(key):
    """[(side, label, inches)] driest first, from the forecast the daily job just read; [] when there is none for today."""
    try:
        r = json.loads(RAIN_FILE.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return []
    if r.get("date") != STAMP:
        return []
    sides = (r.get("islands") or {}).get(DATA_KEY[key]) or {}
    out = [(s, SIDE_SAY[s], v["rain"]) for s, v in sides.items() if s in SH.SIDE_KEY[key] and s in SIDE_SAY and v.get("rain") is not None]
    return sorted(out, key=lambda x: x[2])


def inches(x):
    return "no rain" if x < 0.01 else f"{x:.2f} in of rain"


def rainy_day(key, acts, markets, style):
    isl = S.ISLANDS[key]
    lab, app = isl["label"], isl["app"]
    url = f"{SITE}/{key}/activities/rainy-day"
    wet, dry = WET_DRY[key]
    sides = rain_today(key)
    order = {s[0]: i for i, s in enumerate(sides)}
    picks = sorted([p for p in acts if rain_ok(p)], key=lambda p: order.get(p.get("r"), 99))
    falls = [p for i in FALLS.get(key, []) for p in acts if p["id"] == i]
    names = ", ".join(T.clean(p["name"]) for p in picks)
    n = len(picks)
    today_line = ""
    if sides:
        lo, hi = sides[0], sides[-1]
        if hi[2] - lo[2] < 0.05:
            today_line = (f"For {long_day(DAY)} the forecast is close to even across {lab}, from {inches(lo[2])} to {inches(hi[2])} by side.")
        else:
            today_line = (f"For {long_day(DAY)} the forecast has the least rain {lo[1][1]} ({inches(lo[2])}) "
                          f"and the most {hi[1][1]} ({inches(hi[2])}).")
    side_line = f"Rain on {lab} is usually local: the trade winds drop most of it {wet}, and {dry} usually get less."
    indoor = (f"Indoors or fine in rain in OceanSafe's records: {names}." if n
              else f"OceanSafe has no {lab} place marked indoors yet.")
    answer = " ".join(x for x in [side_line, today_line, indoor] if x)
    h1 = f"What to do on {lab} when it rains"
    body = f'<h1>{e(h1)}</h1>\n<p class="lede">{e(answer)} Tap a place to open it on the live map.</p>\n{updated()}\n'
    if sides:
        rows = "".join(
            f'<a class="row" href="/?island={app}&amp;show=all&amp;side={SH.SIDE_KEY[key][s]}"><span class="rdot rn"></span><span class="rmain">'
            f'<span class="rnm">{e(label[0])}</span><span class="rd">{e(inches(x).capitalize())} forecast today</span></span><span class="rarrow">→</span></a>'
            for s, label, x in sides)
        body += (f'<div class="grp"><h2>Where it is drier today</h2>{rows}'
                 f'<p class="note">Open-Meteo forecast for today, averaged over the beaches on each side. Rain can differ a lot from one side of {e(lab)} to the next, '
                 'so check before you drive. Tap a side to see its beaches on the live map.</p></div>\n')
    if picks:
        rows = ""
        for p in picks:
            sub = " · ".join(x for x in [PP.KIND.get(p.get("type"), ""), T.clean(p.get("r") or ""), PP.field(p, "price"), PP.field(p, "hours")] if x)
            rows += (f'<a class="row" href="/?island={app}&amp;act={p["id"]}"><span class="rdot rn"></span><span class="rmain">'
                     f'<span class="rnm">{e(T.clean(p["name"]))}</span><span class="rd">{e(sub)}</span></span><span class="rarrow">→</span></a>')
        if ELSE:
            day = f"Today is {BIG}" if BIG else f"Tomorrow is {OH.big_day(DAY + datetime.timedelta(1))}"
            rows += f'<p class="note">{day}, and some places are closed or keep other hours.{ELSE}</p>'
        body += f'<div class="grp"><h2>Things to do indoors or in the rain</h2>{rows}</div>\n'
    if falls:
        rows = "".join(
            f'<a class="row" href="/?island={app}&amp;act={p["id"]}"><span class="rdot rn"></span><span class="rmain">'
            f'<span class="rnm">{e(T.clean(p["name"]))}</span><span class="rd">{e(T.clean(p.get("r") or ""))}</span></span><span class="rarrow">→</span></a>'
            for p in falls)
        body += (f'<div class="grp"><h2>Waterfall lookouts by the road</h2>{rows}'
                 '<p class="note">Waterfalls run fullest during and after rain. Watch from the lookout. Do not cross or wade in a stream '
                 f'that is rising or brown: flash floods can rise in minutes. <a href="{NWS_FLOOD}" rel="noopener">National Weather Service flood tips</a>.</p></div>\n')
    today = on_day(markets, dow(DAY))
    if today:
        body += (f'<div class="grp"><h2>Farmers markets {"with a regular day" if BIG else "open"} today, {e(DAYS[dow(DAY)])}</h2>{"".join(market_row(key, p, isl, dow(DAY)) for p in today)}'
                 f'<p class="note">{f"Today is {BIG}, and some markets skip a holiday. " if BIG else ""}Some markets close in bad weather. Check with the market before you drive.</p></div>\n')
    body += (f'<div class="grp"><h2>Before you swim after rain</h2><p class="note">Heavy rain can push brown water out of stream mouths. '
             'Lifeguards and park staff post warning signs, or close the water, for brown water. '
             f'<a href="{isl["hub"]}">See today\'s readings for each {e(lab)} beach</a>, which include the day\'s rain.</p></div>\n')
    if key == "kauai":
        body += ('<div class="grp"><h2>More rainy day ideas</h2><p class="note">Tours and paid stops that work in the rain: '
                 '<a href="/best/things-to-do-kauai-when-it-rains">rainy day things to do on Kauaʻi</a>.</p></div>\n')
    qa = [(f"What is there to do on {lab} when it rains?", answer),
          (f"Which side of {lab} gets the least rain?",
           f"The trade winds drop most of the rain {wet}. {dry[0].upper() + dry[1:]} usually get less. {today_line}".strip()),
          (f"Can you go to the beach on {lab} when it rains?",
           "Heavy rain can push brown water out of stream mouths, and lifeguards and park staff post signs or close the water for it. "
           f"Each {lab} beach page shows today's readings, including rain: {SITE}{isl['hub']} ."),
          (f"Is there a map of rainy day places on {lab}?",
           f"Yes. Each place on this page opens on the free OceanSafe map, next to the beaches and trails: {SITE}/?island={app} .")]
    if today:
        qa.append((f"Are any {lab} farmers markets open today?", f"Today, {long_day(DAY)}{f', is {BIG}, and some markets skip a holiday. A regular day for' if BIG else ''}: {said(today, dow(DAY))}. Some markets close in bad weather."))
    body += SH.faq_block(qa)
    body += (f'<div class="grp"><h2>Where this comes from</h2><ul class="list"><li>Which side is wetter: the '
             f'<a href="{RAIN_ATLAS}" rel="noopener">Rainfall Atlas of Hawaiʻi</a>, University of Hawaiʻi at Mānoa.</li>'
             '<li>Today\'s rain by side: Open-Meteo forecast at the beaches OceanSafe lists, read a few times a day.</li>'
             '<li>Places, hours and prices: OceanSafe\'s own records. Check with the place before you go.</li></ul></div>\n')
    title = f"What to do on {lab} when it rains, and the drier side today | OceanSafe"
    desc = " ".join(x for x in [today_line, side_line, indoor] if x)
    ideas = f"What to do on {lab} when it rains: indoor places and the side that usually gets less rain."
    desc = pick(desc, f"{today_line} {ideas}".strip(), f"{today_line} Indoor places and the usual drier side.".strip(), today_line or ideas, ideas)
    crumb = f'<a href="/">Home</a> &rsaquo; <a href="/{key}/activities/">{e(lab)} family activities</a> &rsaquo; Rainy day'
    cta = (f'<a class="cta" href="/?island={app}">Open the {e(lab)} map in OceanSafe →'
           '<small>Things to do, markets, beaches and today\'s conditions on one map. Free, no signup</small></a>')
    more = (f'More for {e(lab)}: <a href="/{key}/activities/">all family activities</a> &middot; <a href="/{key}/markets/today">markets open today</a>'
            f' &middot; <a href="/{key}/trails/">trails</a> &middot; <a href="{isl["hub"]}">beaches today</a> &middot; <a href="/hawaii-map/">everything on the map</a>')
    items = [(T.clean(p["name"]), f"{SITE}/?island={app}&act={p['id']}") for p in picks + falls]
    return url, shell(title, desc, url, h1, graph(h1, url, qa, items), style, crumb, body, cta, more)


def one_map(data, style):
    """The statewide page: what is on the map, counted from the records, with a way in for each island."""
    A = json.loads((ROOT / "netlify/functions/data/beaches.json").read_text(encoding="utf-8"))
    C = json.loads((ROOT / "netlify/functions/data/culture.json").read_text(encoding="utf-8"))
    url = f"{SITE}/hawaii-map/"
    rows, tot = "", dict(beaches=0, rips=0, trails=0, markets=0, acts=0, ahu=0)
    for key, isl in S.ISLANDS.items():
        k = DATA_KEY[key]
        d = data[k]
        c = dict(beaches=sum(1 for b in A["beaches"] if b["island"] == k),
                 rips=sum(1 for x in A["channels"] if x["island"] == k),
                 trails=sum(1 for t in A["trails"] if t["island"] == k),
                 markets=sum(1 for p in d["markets"] if p.get("lat") and p.get("day") is not None),
                 acts=sum(1 for p in d["acts"] if p.get("lat") and "beach" not in (p.get("tags") or [])),
                 ahu=sum(1 for a in C["ahupuaa"] if a["island"] == k))
        for x in tot: tot[x] += c[x]
        app = isl["app"]
        rows += (f'<div class="grp"><h2>{e(isl["label"])}</h2><ul class="list">'
                 f'<li><a href="/?island={app}">{c["beaches"]} beaches with today\'s readings, lifeguard hours and parking</a></li>'
                 + (f'<li><a href="/?island={app}&amp;show=hazards">{c["rips"]} mapped rip currents</a></li>' if c["rips"] else "")
                 + f'<li><a href="/{key}/trails/">{c["trails"]} trails</a> with length, climb and parking</li>'
                 f'<li><a href="/{key}/markets/today">{c["markets"]} farmers markets, with the ones open today</a></li>'
                 f'<li><a href="/{key}/activities/">{c["acts"]} family places</a>, and <a href="/{key}/activities/rainy-day">the ones for a rainy day</a></li>'
                 f'<li><a href="/?island={app}&amp;theme=culture">{c["ahu"]} ahupuaʻa on the Culture layer</a></li>'
                 f'<li><a href="/{key}/beach-map">A beach map to print</a>, one page with the lifeguard towers marked</li>'
                 f'</ul><p class="note"><a href="/?island={app}">Open the {e(isl["label"])} map →</a></p></div>\n')
    species = len(C["species"])
    h1 = "One free map for a Hawaiʻi trip: beaches, trails, markets, things to do and culture"
    answer = (f"OceanSafe puts {tot['beaches']} beaches, {tot['rips']} mapped rip currents, {tot['trails']} trails, {tot['markets']} farmers markets, "
              f"{tot['acts']} family places and {tot['ahu']} ahupuaʻa on one free map for Kauaʻi, Maui, Oʻahu and Hawaiʻi Island, "
              f"with today's surf, wind, rain and tide readings on the beaches. No sign in.")
    body = (f'<h1>{e(h1)}</h1>\n<p class="lede">{e(answer)}</p>\n'
            f'<p class="upd">Counted from the records on {long_day(DAY)}, {DAY.year}</p>\n{rows}'
            f'<div class="grp"><h2>Native plants and animals</h2><p class="note">{species} species found only in Hawaiʻi, each with where it has been recorded. '
            '<a href="/native-species/">See the list</a>, or turn on the Culture layer on any island map.</p></div>\n'
            '<div class="grp"><h2>Ask an assistant</h2><p class="note">ChatGPT, Claude and other assistants can read the same records and open this map inside the chat. '
            '<a href="/assistant">How to add OceanSafe to an assistant</a>.</p></div>\n')
    qa = [("Is there one map with Hawaiʻi beaches, trails, farmers markets and things to do?", answer + f" Open it at {SITE}/ and pick an island."),
          ("Can I open the map on one island?",
           "Yes. " + " ".join(f"{isl['label']}: {SITE}/?island={isl['app']} ." for isl in S.ISLANDS.values())),
          ("Does the map show today's ocean conditions?",
           "Yes. Each beach shows today's wave, wind, rain and tide readings from NOAA and the National Weather Service, with lifeguard hours and known hazards. "
           "OceanSafe gives readings and records and does not call a beach safe."),
          ("Does it cost anything or need an account?", "No. The map is free and has no sign in.")]
    body += SH.faq_block(qa)
    title = "One free map for a Hawaiʻi trip: beaches, trails and markets"
    desc = "One free map of Kauaʻi, Maui, Oʻahu and Hawaiʻi Island: beaches, rip currents, trails, farmers markets and family places, with today's surf, wind and tide."
    crumb = '<a href="/">Home</a> &rsaquo; Everything on the map'
    cta = ('<a class="cta" href="/">Open the OceanSafe map →<small>Pick an island. Free, no signup</small></a>')
    more = " &middot; ".join(f'<a href="{isl["hub"]}">{e(isl["label"])} beaches today</a>' for isl in S.ISLANDS.values())
    items = [(f"{isl['label']} map", f"{SITE}/?island={isl['app']}") for isl in S.ISLANDS.values()]
    return url, shell(title, desc, url, h1, graph(h1, url, qa, items), style, crumb, body, cta, more)


def build():
    style = T.hub_style() + SH.EXTRA_STYLE
    data = PP.places()
    pages, urls = {}, []
    for key in S.ISLANDS:
        d = data[DATA_KEY[key]]
        markets = [p for p in d["markets"] if p.get("lat") and p.get("day") is not None and p.get("start_min") is not None]
        acts = [p for p in d["acts"] if p.get("lat") and p.get("lon") and "beach" not in (p.get("tags") or [])]
        url, h = markets_today(key, markets, style); pages[f"{key}/markets/today.html"] = h; urls.append(url)
        url, h = rainy_day(key, acts, markets, style); pages[f"{key}/activities/rainy-day.html"] = h; urls.append(url)
    url, h = one_map(data, style); pages["hawaii-map/index.html"] = h; urls.append(url)
    return pages, urls


def main():
    pages, urls = build()
    for p, h in pages.items():
        T.check(p, h)
    if "--check" in sys.argv:
        print(f"check passed: {len(pages)} map pages for {STAMP}")
        return
    for p, h in pages.items():
        (ROOT / p).parent.mkdir(parents=True, exist_ok=True)
        (ROOT / p).write_text(h, encoding="utf-8")
    added = T.update_sitemap(urls)
    print(f"built {len(pages)} map pages for {STAMP}; {added} new sitemap entries")


if __name__ == "__main__":
    main()
