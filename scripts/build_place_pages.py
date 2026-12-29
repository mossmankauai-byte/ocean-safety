#!/usr/bin/env python3
"""Farmers market and family activity pages, one per place, with a hub per island.

Why: the app has a card for every farmers market and family activity, and a link that
opens the map on that card (?island=<x>&market=<id>, ?island=<x>&act=<id>), but no page
said so. A person who asks an assistant about one place should get a link that opens
the map on that exact place.

Rules:
  * Every fact is the place's own record (scripts/export_places.mjs reads them from
    data/<island>.js and index.html). A field the record leaves empty is left off.
  * Review counts and star ratings are dropped, and so is any field still marked
    [verify]. Activities tagged as a beach are left out: the beach pages cover them.
  * T.check runs on every page: no verdict, no death or rescue count, no dashes.
  * "Is it open today?" on an activity page is answered by scripts/opening_hours.py, from the hours on the card and
    what the place says of holidays. assets/open-today.js adds the sentence for the day the page is read on.
  * The page stays a page. It does not send the visitor on to the app as it loads.
    These pages did that until Dec 26 2026, and Google filed them under "Page with
    redirect" and left them out of search. The button is the way to the map.
    scripts/check_no_jump.py fails the build if a sitemap page does it again.

Usage:
    python3 scripts/build_place_pages.py            # write pages and sitemap
    python3 scripts/build_place_pages.py --check    # build in memory, write nothing
"""
import datetime
import json
import pathlib
import re
import subprocess
import sys

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
import build_today_pages as T  # noqa: E402
from title_fit import fit  # noqa: E402
from no_road import apart  # noqa: E402
from market_times import DAYS, days, runs, say_days, slots, week, when  # noqa: E402
import build_season_pages as S  # noqa: E402
import build_shore_pages as SH  # noqa: E402
import opening_hours as OH  # noqa: E402

ROOT, SITE, TODAY, e = T.ROOT, T.SITE, T.TODAY, T.e
DATA_KEY = SH.DATA_KEY                      # url folder -> record island
RATING = re.compile(r"(yelp|google|tripadvisor|alltrails|stars?\b|★|reviews?\b|travelers' choice)", re.I)
VERIFY = re.compile(r"\bverify\b", re.I)
KIND = {"playground": "Playground", "wildlife": "Wildlife", "scenic": "Scenic stop", "cultural": "Culture and history",
        "town": "Town", "museum": "Museum", "garden": "Garden", "hike": "Walk", "tour": "Tour", "farm": "Farm"}


def places():
    out = subprocess.run(["node", str(ROOT / "scripts/export_places.mjs")], capture_output=True, text=True, check=True).stdout
    return json.loads(out)


def plain(s):
    """Record text for a page: cleaned, with no ratings, no [verify] and no verdict sentence."""
    if not s or VERIFY.search(str(s)) and len(str(s)) < 160:
        return "" if s and VERIFY.search(str(s)) else (s or "")
    s = T.clean(str(s)).replace("~", "about ")
    keep = [x for x in re.split(r"(?<=[.!?])\s+", s)
            if not RATING.search(x) and not VERIFY.search(x) and not re.search(r"\bsafe", x, re.I)]
    return " ".join(keep).strip()


def field(p, k):
    v = p.get(k)
    if not v or VERIFY.search(str(v)): return ""
    return plain(v)


def slug(p):
    return p["id"].replace("_", "-")


# ── close by: the nearest beaches, trails, markets and activities from our own records ──
import math  # noqa: E402

TRAILS = None


def miles(a, b):
    la1, lo1, la2, lo2 = map(math.radians, (float(a["lat"]), float(a["lon"]), float(b["lat"]), float(b["lon"])))
    h = math.sin((la2 - la1) / 2) ** 2 + math.cos(la1) * math.cos(la2) * math.sin((lo2 - lo1) / 2) ** 2
    return 3958.8 * 2 * math.asin(math.sqrt(h))


def near(p, items, n, skip=None):
    """The closest `n`, by straight line, leaving out what no road joins to here (no_road.py).
    A trail its agency lists as closed comes after every open one, and so does a place that is closed for now (`shut`, export_places.mjs)."""
    here = (float(p["lat"]), float(p["lon"]))
    rows = [(miles(p, x), x) for x in items if x.get("lat") and x.get("lon") and x.get("id") != skip
            and not apart(here, (float(x["lat"]), float(x["lon"])))]
    return sorted(rows, key=lambda r: (r[1].get("status") == "closed" or bool(r[1].get("shut")), r[0]))[:n]


def dist(d):
    return "under half a mile" if d < 0.5 else f"{d:.1f} miles"


STRAIGHT = "These distances are straight lines, so the drive is longer."


def about(b):
    """A beach on somebody else's page: its lifeguard line, then the note a list gives it (LIST_NOTES in build_today_pages.py)."""
    line = T.row_hours(SH.lg(b))
    return f"{line.rstrip('.')}. {T.LIST_NOTES[b['id']]}" if b["id"] in T.LIST_NOTES else line


def close_by(key, p, ctx):
    """HTML block and one FAQ answer: the nearest beaches (with lifeguard hours), trails,
    markets and activities, each linked to its page. Facts and distances come from the records."""
    beaches = near(p, ctx["beaches"], 3)
    groups = []
    if beaches:
        li = "".join(f'<li><a href="{S.ISLANDS[key]["page"](b["id"])}">{e(S.nm(b))}</a>, {dist(d)}. {e(about(b))}</li>' for d, b in beaches)
        groups.append(("Beaches close by", li))
    for label, items, kind, sub in (("Trails close by", ctx["trails"], "trails", lambda x: x.get("status_note") or ""),
                                    ("Farmers markets close by", ctx["markets"], "markets", when),
                                    ("Family activities close by", ctx["acts"], "activities", lambda x: field(x, "hours"))):
        rows = [(d, x) for d, x in near(p, items, 2, skip=p.get("id")) if d < 15]
        if rows:
            li = "".join(f'<li><a href="/{key}/{kind}/{slug(x)}">{e(T.clean(x["name"]))}</a>, {dist(d)}'
                         + (f". {e(sub(x))}" if sub(x) else "") + "</li>" for d, x in rows)
            groups.append((label, li))
    html_ = "".join(f'<div class="grp"><h2>{e(h)}</h2><ul class="list">{li}</ul></div>' for h, li in groups)
    if groups: html_ = html_[:-len("</div>")] + f'<p class="note">{STRAIGHT}</p></div>'
    qa = None
    if beaches:
        name = T.clean(p["name"])
        qa = (f"What beaches are close to {name}?",
              "In a straight line, closest first: "
              + " ".join(f"{S.nm(b)}, {dist(d)}: {about(b).rstrip('.')}." for d, b in beaches)   # a record line may end in its own full stop
              + " The drive is longer. Each beach has its own page with today's wave height and wind.")
    return html_, qa


def context(key, data):
    global TRAILS
    if TRAILS is None:
        TRAILS = json.loads((ROOT / "netlify/functions/data/beaches.json").read_text(encoding="utf-8"))["trails"]
    d = data[DATA_KEY[key]]
    return {"beaches": [b for b in S.beaches_for(key) if isinstance(b.get("lat"), (int, float)) and SH.has_page(key, b)],
            "trails": [t for t in TRAILS if t["island"] == DATA_KEY[key]],
            "markets": [x for x in d["markets"] if x.get("lat")],
            "acts": [x for x in d["acts"] if x.get("lat") and "beach" not in (x.get("tags") or [])]}


def shell(key, kind, title, desc, url, og, ld, style, crumb, body, cta):
    isl = S.ISLANDS[key]
    lab = isl["label"]
    hub = f'<a href="/{key}/{kind}/">{e(lab)} {"farmers markets" if kind == "markets" else "family activities"}</a>'
    nav = f'<a href="/">Home</a> &rsaquo; {hub} &rsaquo; {e(crumb)}' if crumb else f'<a href="/">Home</a> &rsaquo; {hub}'
    other = (f'<a href="/{key}/activities/">{e(lab)} family activities</a>' if kind == "markets"
             else f'<a href="/{key}/markets/">{e(lab)} farmers markets</a>')
    return T.HEAD.format(title=e(fit(title)), desc=e(desc), url=url, og=e(og), ld=ld, style=style, robots="") + f"""<body>
<div class="wrap">
<header class="top"><a href="/?island={isl['app']}"><img class="logo" src="/icons/logo-128.webp" width="42" height="42" alt=""><span class="brand">OceanSafe<small>{e(lab)}</small></span></a></header>
<nav class="crumb">{nav}</nav>
{body}
{cta}
<footer>
<p><strong>OceanSafe</strong> is a free, no-login ocean guide for Hawaiʻi visitors. We describe conditions and patterns and don't certify any beach as safe. Hours and prices change, so check with the place before you go.</p>
<p style="margin-top:8px">More for {e(lab)}: {hub} &middot; {other} &middot; <a href="/{key}/trails/">{e(lab)} trails</a> &middot; <a href="{isl['hub']}">{e(lab)} beaches today</a></p>
</footer>
</div>
</body>
</html>
"""


def map_answer(name, full, what):
    return (f"Is there a map for {name}?",
            f"Yes. {name} is on the free OceanSafe live map, with {what} and the beaches nearby: {full} . "
            "The link opens the map on this place. It opens in any browser with no sign in and no download.")


def ld(name, url, key, kind, crumb_name, qa, full, p, typ, more=()):
    lab = S.ISLANDS[key]["label"]
    place = {"@type": typ, "name": name, "hasMap": full,
             "geo": {"@type": "GeoCoordinates", "latitude": float(p["lat"]), "longitude": float(p["lon"])}}
    if field(p, "address"): place["address"] = field(p, "address")
    if p.get("website") and not VERIFY.search(p["website"]): place["url"] = p["website"]
    place.update(more)
    g = [{"@type": "WebPage", "name": name, "url": url, "dateModified": TODAY,
          "isPartOf": {"@type": "WebSite", "name": "OceanSafe", "url": SITE + "/"}, "about": place},
         {"@type": "BreadcrumbList", "itemListElement": [
             {"@type": "ListItem", "position": 1, "name": "Home", "item": SITE + "/"},
             {"@type": "ListItem", "position": 2, "name": f"{lab} {crumb_name}", "item": f"{SITE}/{key}/{kind}/"},
             {"@type": "ListItem", "position": 3, "name": name, "item": url}]},
         {"@type": "FAQPage", "mainEntity": [
             {"@type": "Question", "name": q, "acceptedAnswer": {"@type": "Answer", "text": a}} for q, a in qa]}]
    return json.dumps({"@context": "https://schema.org", "@graph": g}, ensure_ascii=False)


def site_li(p):
    w = p.get("website")
    if not w or VERIFY.search(w) or not w.startswith("http"): return ""
    return f'<li>Their own page: <a href="{e(w)}" rel="noopener">{e(w.split("/")[2])}</a></li>'


def updated():
    return f'<p class="upd">Updated {SH.human(datetime.date.fromisoformat(TODAY))}</p>'


def market_title(name, lab, p):
    """The market's name, days and hours: as much as fits in the 65 characters Google shows."""
    w, brief, ds = when(p), when(p, short=True), days(p)
    tries = ([f"{name}, {lab}: {x}" for x in (w + ", parking and map", w, w.replace(":00 ", " "), brief)] + [f"{name}: {brief}"]
             + [f"{x}: {say_days(ds, s)}" for s in (False, True) for x in (f"{name}, {lab}", name)])
    return next((t for t in tries if len(t) <= 65), tries[-1])


def market_desc(name, lab, p):
    """The search description of one market: its days and hours, then what the page has, in 160 characters or fewer."""
    tails = (" Where it is, parking, what to look for, and a link that opens the live map on it.", " Where it is, parking and a link to the live map.", " Address and map.", "")
    return next(t for t in (f"{name} on {lab}: {w}.{x}" for w in (when(p), when(p, short=True)) for x in tails) if len(t) <= 160)


# Markets that older guides still list and that no longer run, by island (scripts/data/markets_gone.json).
MARKETS_GONE = {k: v for k, v in json.loads((ROOT / "scripts/data/markets_gone.json").read_text(encoding="utf-8")).items() if isinstance(v, dict)}


def gone_qa(key):
    g = MARKETS_GONE.get(key)
    return [(g["question"], g["answer"])] if g else []


def market_page(key, p, style, ctx):
    lab = S.ISLANDS[key]["label"]
    name = T.clean(p["name"])
    url = f"{SITE}/{key}/markets/{slug(p)}"
    link = f"/?island={S.ISLANDS[key]['app']}&market={p['id']}"
    full = SITE + link
    w, addr, park, tip, story = when(p), field(p, "address"), field(p, "parking"), field(p, "tip"), field(p, "story")
    look = [plain(x) for x in (p.get("look_for") or []) if plain(x)]
    rows = "".join(f"<tr><th>{k}</th><td>{e(v)}</td></tr>" for k, v in
                   [("When", w), ("Where", addr), ("Side of the island", T.clean(p.get("r", ""))), ("Parking", park)] if v)
    qa = []
    if w: qa.append((f"When is {name}?", f"{w}, by OceanSafe's record. Times can change on holidays, so check before you go."))
    if addr: qa.append((f"Where is {name}?", addr.rstrip(".") + "." + (f" Parking: {park}" if park else "")))
    if look: qa.append((f"What should I look for at {name}?", (lambda t: t[:1].upper() + t[1:])(", ".join(look[:8])) + "."))
    near_html, near_qa = close_by(key, p, ctx)
    if near_qa: qa.append(near_qa)
    qa.append(map_answer(name, full, "its day, hours and parking"))
    body = f"""<h1>{e(name)}: day, hours, parking and what to buy</h1>
<p class="lede">{e(name)} is a farmers market on {e(lab)}. It runs {e(runs(p))}. {e(tip)}</p>
{updated()}
<table class="rd">{rows}</table>
{f'<div class="grp"><h2>About this market</h2><p class="note">{e(story)}</p></div>' if story else ''}
{f'<div class="grp"><h2>Look for</h2><ul class="list">' + "".join(f"<li>{e(x)}</li>" for x in look) + '</ul></div>' if look else ''}
{near_html}
{SH.faq_block(qa)}
<div class="grp"><h2>Where this comes from</h2><ul class="list">
<li>Day, hours, address and parking: OceanSafe's own market record, the same one the app shows.</li>
{site_li(p)}
</ul></div>"""
    cta = (f'<a class="cta" href="{e(link)}">Open {e(name)} on the live map →'
           f'<small>The map opens on this market, with the beaches nearby. Free, no signup</small></a>')
    return url, shell(key, "markets", market_title(name, lab, p), market_desc(name, lab, p), url, name, ld(name, url, key, "markets", "farmers markets", qa, full, p, "Place"),
                      style, name, body, cta)


# Places that are closed for now, by the id of the card they keep: the line for the reader and where it was read.
CLOSED = {x["card"]: x for v in json.loads((ROOT / "scripts/data/places_closed.json").read_text(encoding="utf-8")).values() if isinstance(v, list)
          for x in v if x.get("card")}


def act_desc(name, lab, price, hours, asks=False):
    """The search description of one activity, in 160 characters or fewer: the price first, then the hours. The other way
    round on a page that asks whether the place is open today."""
    say = [x.rstrip(".") + "." for x in ((hours, price) if asks else (price, hours)) if x]
    head = f"{name} on {lab}: " + (" ".join(say) or "hours and price.")
    while len(head) > 160 and ". " in head: head = head[:head.rindex(". ") + 1]
    for tail in (" Who it suits, and a link that opens the live map on it.", " Open it on the live map."):
        if len(head + tail) <= 160: return head + tail
    return head


def act_page(key, p, style, ctx):
    lab = S.ISLANDS[key]["label"]
    name = T.clean(p["name"])
    url = f"{SITE}/{key}/activities/{slug(p)}"
    link = f"/?island={S.ISLANDS[key]['app']}&act={p['id']}"
    full = SITE + link
    price, hours, tip = field(p, "price"), field(p, "hours"), field(p, "tip")
    shut = CLOSED[p["id"]] if p.get("shut") else None      # no entry stops the build: a closure needs its source
    x, today = None if shut else OH.entry(DATA_KEY[key], p["id"]), datetime.date.fromisoformat(TODAY)
    mins = p.get("duration_min") if not shut else None
    tags = set(p.get("tags") or [])
    good = [t for k, t in [("toddler", "toddlers"), ("little_kid", "little kids"), ("school_age", "school age kids"), ("teen", "teens")] if k in tags]
    has = [t for k, t in [("stroller", "stroller friendly"), ("ada", "wheelchair access"), ("restrooms", "restrooms"),
                          ("shaded", "shade"), ("rain_ok", "good on a rainy day"), ("indoor", "indoors")] if k in tags]
    rows = "".join(f"<tr><th>{k}</th><td>{e(v)}</td></tr>" for k, v in
                   [("Kind", KIND.get(p.get("type"), "")), ("Price", price), ("Hours", hours),
                    ("Time to allow", f"About {int(mins)} minutes" if mins else ""), ("Side of the island", T.clean(p.get("r", ""))),
                    ("Good for", ", ".join(good)), ("Has", ", ".join(has))] if v)
    qa = []
    if shut: qa.append((f"Is {name} open?", f"No, by what we read on {SH.human(datetime.date.fromisoformat(shut['checked']))}. {shut['line']}"))
    elif x:
        qa.append((OH.question(name, x), OH.answer(DATA_KEY[key], p, x, name, hours)))
        qa += [q for q in (OH.holidays(p, x, name, today), OH.cost(name, price) if price else None) if q]
    elif hours or price: qa.append((f"What are the hours and price for {name}?",
                                  " ".join(x for x in [f"Hours: {hours}." if hours else "", f"Price: {price}." if price else ""] if x)
                                  + " These change, so check with them before you go."))
    if good: qa.append((f"Is {name} good for kids?", f"OceanSafe's record lists it for {', '.join(good)}" + (f", with {', '.join(has)}." if has else ".")))
    near_html, near_qa = close_by(key, p, ctx)
    if near_qa: qa.append(near_qa)
    qa.append(map_answer(name, full, "the closure" if shut else "its hours and price"))
    asks, live = OH.title(name, lab, x, price), OH.live(p, x, today)
    know = "hours, price and what to know with kids" if price else "hours and what to know with kids"
    h1 = (f"{name}: closed for now" if shut else f"{name}: {know}" if not asks else f"{name}: which {OH.when(x)}, {know}" if x.get("show")
          else f"Is {name} open today? {know[0].upper()}{know[1:]}")
    opening = e(OH.lede(p, x, name, lab))
    if live: opening = f'<span id="open-today" data-week="{e(json.dumps(live[0]))}" data-days="{e(json.dumps(live[1], ensure_ascii=False))}">{opening}</span>'
    body = f"""<h1>{e(h1)}</h1>
<p class="lede">{opening} {e(tip)}</p>
{updated()}
<table class="rd">{rows}</table>
{near_html}
{OH.link(SH.faq_block(qa))}
<div class="grp"><h2>Where this comes from</h2><ul class="list">
<li>Hours, price and what it has: OceanSafe's own record, the same one the app shows.</li>
{"".join(f'<li>The closure: <a href="{e(u)}" rel="noopener">{e(w)}</a></li>' for w, u in shut["sources"]) if shut else ""}{site_li(p)}
</ul></div>{chr(10) + '<script src="/assets/open-today.js" defer></script>' if live else ''}"""
    cta = (f'<a class="cta" href="{e(link)}">Open {e(name)} on the live map →'
           f'<small>The map opens on this place, with the beaches nearby. Free, no signup</small></a>')
    title = f"Is {shut.get('called') or name} open? Closed for now, {lab} | OceanSafe" if shut else asks or f"{name}, {lab}: hours, price and map | OceanSafe"
    desc = shut["desc"] if shut else act_desc(name, lab, price, hours, bool(asks))
    return url, shell(key, "activities", title, desc, url, name,
                      ld(name, url, key, "activities", "family activities", qa, full, p, "TouristAttraction", {} if shut else OH.facts(p, x, price, today)),
                      style, name, body, cta)


def hub(key, kind, items, style):
    isl = S.ISLANDS[key]
    lab = isl["label"]
    url = f"{SITE}/{key}/{kind}/"
    param = "market" if kind == "markets" else "act"
    if kind == "markets":
        items = sorted(items, key=lambda p: (week(days(p)[0]), slots(p)[0][1]))
    rows = ""
    for p in items:
        sub = when(p) if kind == "markets" else " · ".join(x for x in [KIND.get(p.get("type"), ""), "Closed for now" if p.get("shut") else field(p, "price")] if x)
        rows += (f'<a class="row" href="/{key}/{kind}/{slug(p)}"><span class="rdot rn"></span><span class="rmain">'
                 f'<span class="rnm">{e(T.clean(p["name"]))}</span><span class="rd">{e(sub)}</span></span><span class="rarrow">→</span></a>')
    maps = "".join(f'<li><a href="/?island={isl["app"]}&amp;{param}={p["id"]}">{e(T.clean(p["name"]))} on the live map</a></li>' for p in items)
    names = ", ".join(T.clean(p["name"]) for p in items)
    if kind == "markets":
        h1 = f"{lab} farmers markets: every market by day and time"
        what = "farmers markets"
        qa = gone_qa(key) + [(f"What farmers markets are on {lab}?",
               f"{len(items)} in OceanSafe's records: " + "; ".join(f"{T.clean(p['name'])} ({when(p)})" for p in items if when(p)) + "."),
              (f"Is there a map of {lab} farmers markets?",
               f"Yes. The free OceanSafe map shows them next to the beaches: {SITE}/?island={isl['app']} . Each market page has a link that opens the map on that market.")]
    else:
        h1 = f"{lab} family activities: playgrounds, gardens, wildlife and towns"
        what = "family activities"
        qa = [(f"What can kids do on {lab} besides the beach?", f"{len(items)} places in OceanSafe's records: {names}."),
              (f"Is there a map of {lab} family activities?",
               f"Yes. The free OceanSafe map shows them next to the beaches: {SITE}/?island={isl['app']} . Each page has a link that opens the map on that place.")]
    day_link = (f'<a href="/{key}/markets/today">Which {e(lab)} farmers markets are open today</a>' if kind == "markets"
                else f'<a href="/{key}/activities/rainy-day">What to do on {e(lab)} when it rains</a>')
    if kind == "markets" and key == "kauai":   # the only island whose lists name a pick (best/DELIVERY.yml)
        day_link += ' · <a href="/best/best-farmers-markets-kauai-and-what-days">Our pick for each day</a>'
    gone = f'\n<p class="note">{e(MARKETS_GONE[key]["line"])}</p>' if kind == "markets" and key in MARKETS_GONE else ""
    body = f"""<h1>{e(h1)}</h1>
<p class="lede">{len(items)} {e(lab)} {what} in OceanSafe's records. Each one links to its page, and to the live map opened on that place.</p>
{updated()}
<p class="note">{day_link}</p>{gone}
<div class="grp">{rows}</div>
<div class="grp"><h2>Open each one on the live map</h2><p class="note">Each link opens the free OceanSafe map on that exact place. No sign in.</p><ul class="list">{maps}</ul></div>
{SH.faq_block(qa)}"""
    g = [{"@type": "CollectionPage", "name": h1, "url": url, "dateModified": TODAY,
          "isPartOf": {"@type": "WebSite", "name": "OceanSafe", "url": SITE + "/"}},
         {"@type": "ItemList", "itemListElement": [
             {"@type": "ListItem", "position": n + 1, "name": T.clean(p["name"]), "url": f"{SITE}/{key}/{kind}/{slug(p)}"}
             for n, p in enumerate(items)]},
         {"@type": "FAQPage", "mainEntity": [
             {"@type": "Question", "name": q, "acceptedAnswer": {"@type": "Answer", "text": a}} for q, a in qa]}]
    title = f"{h1} | OceanSafe"
    desc = f"{len(items)} {lab} {what} from OceanSafe's records, each with a link that opens the live map on that place."
    if kind == "markets":
        title = f"{lab} Farmers Markets by Day: All {len(items)} With Hours and Map"
        desc = f"Every farmers market we know on {lab}, by day of the week, with hours, address and parking, each one on a free live map."
    cta = (f'<a class="cta" href="/?island={isl["app"]}">See {e(lab)} live in OceanSafe →'
           f'<small>{e(what.capitalize())}, beaches and today\'s conditions on one map. Free, no signup</small></a>')
    return url, shell(key, kind, title, desc, url, h1, json.dumps({"@context": "https://schema.org", "@graph": g}, ensure_ascii=False),
                 style, "", body, cta)


def build():
    style = T.hub_style() + SH.EXTRA_STYLE
    data = places()
    pages, urls = {}, []
    for key in S.ISLANDS:
        d = data[DATA_KEY[key]]
        ctx = context(key, data)
        markets = [p for p in d["markets"] if p.get("lat") and p.get("lon")]
        acts = [p for p in d["acts"] if p.get("lat") and p.get("lon") and "beach" not in (p.get("tags") or [])]
        for p in markets:
            url, h = market_page(key, p, style, ctx); pages[url[len(SITE) + 1:] + ".html"] = h; urls.append(url)
        for p in acts:
            url, h = act_page(key, p, style, ctx); pages[url[len(SITE) + 1:] + ".html"] = h; urls.append(url)
        for kind, items in (("markets", markets), ("activities", acts)):
            url, h = hub(key, kind, items, style); pages[f"{key}/{kind}/index.html"] = h; urls.append(url)
    return pages, urls


def main():
    write = "--check" not in sys.argv
    pages, urls = build()
    for p, h in pages.items():
        T.check(p, h)
    if write:
        for p, h in pages.items():
            (ROOT / p).parent.mkdir(parents=True, exist_ok=True)
            T.write_page(ROOT / p, h)
        added = T.update_sitemap(urls)
        print(f"built {len(pages)} place pages; {added} new sitemap entries")
    else:
        print(f"check passed: {len(pages)} place pages")


if __name__ == "__main__":
    main()
