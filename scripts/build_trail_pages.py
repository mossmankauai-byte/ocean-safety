#!/usr/bin/env python3
"""Trail pages: one page per trail in OceanSafe's records, a hub per island, and lists by one fact.

Why: the app has a card for every trail (length, climb, time, parking, the warning),
and a link that opens the map on that card (?island=<x>&hike=<id>), but no page said so.
A person who asks an assistant about one trail should get a link that opens the map on
that exact trail. These pages carry the record's facts and that link.

Rules:
  * Every fact is the trail's own record in netlify/functions/data/beaches.json.
    Nothing is added, and a field the record leaves empty is left off the page.
  * Record text goes through the today builder's clean(), and T.check runs on every
    page: no verdict, no death or rescue count, no dashes.
  * The page stays a page. It does not send the visitor on to the app as it loads.
    These pages did that until Dec 26 2026, and Google filed them under "Page with
    redirect" and left them out of search. The button is the way to the map.
    scripts/check_no_jump.py fails the build if a sitemap page does it again.
  * A list (easy hikes, hard hikes, trails that allow dogs, one side of an island,
    trails near a town) is one fact from the records, said in words at the top of
    the page. It is ordered by length, shortest first, and is not a ranking. A
    trail whose record does not hold the fact is left off, and the page says so
    where that matters (dogs). A list with fewer than five trails is not built.
  * Near a town means within 25 miles in a straight line, from the trail's pin in
    the record to one named spot in the town. Such a list runs nearest first,
    every row gives the distance, and the page says a straight line is not the
    drive. A side of the island stands in for a town only where the side is the
    town: the South Shore of Oahu for Honolulu. The Kohala side in the records
    holds trails in Hamakua and North Kona, and South Maui holds four Haleakala
    summit trails, so no list is named for either.
  * Every trail page links the lists it is on, so a list is never reached from
    the hub alone.

Usage:
    python3 scripts/build_trail_pages.py            # write pages and sitemap
    python3 scripts/build_trail_pages.py --check    # build in memory, write nothing
"""
import json
import math
import pathlib
import re
import sys

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
import build_today_pages as T  # noqa: E402
from title_fit import MAX, fit, pick  # noqa: E402
import build_season_pages as S  # noqa: E402
import build_shore_pages as SH  # noqa: E402
import build_place_pages as P  # noqa: E402

ROOT, SITE, TODAY, e = T.ROOT, T.SITE, T.TODAY, T.e
DATA = ROOT / "netlify/functions/data/beaches.json"
KEY_FOR = {v: k for k, v in SH.DATA_KEY.items()}   # record island -> url folder


def plain(s):
    """Record text for a page: cleaned, and without any sentence that gives a verdict."""
    s = T.clean(s).replace("~", "about ")
    keep = [x for x in re.split(r"(?<=[.!?])\s+", s) if not re.search(r"\bsafe", x, re.I)]
    return " ".join(keep).strip()


def slug(t):
    return t["id"].replace("_", "-")


def app_link(key, t):
    return f"/?island={S.ISLANDS[key]['app']}&hike={t['id']}"


STEWARD = {"state": "State of Hawaiʻi, Nā Ala Hele trail program", "parks": "Hawaiʻi State Parks",
           "nps": "National Park Service", "fws": "U.S. Fish and Wildlife Service"}
NAMES = {"dogs": "dogs on leash", "bikes": "bikes", "horses": "horses", "toilets": "toilets", "water": "drinking water",
         "shelter": "a shelter", "tables": "picnic tables", "signs": "nature signs"}
STATUS = {"closed": "Closed", "partial": "Partly closed", "check": "Check before you go"}
# The lookout over Waipiʻo is open. Only the road below it is closed, to people on foot.
SAID = {"waipio_valley_lookout": "road closed on foot"}


def listed(keys):
    return ", ".join(NAMES[k] for k in keys)


def unit(n, word):
    """1 mile, 1 hour. Everything else takes the s: 0.5 miles, 1 to 2 hours."""
    return f"{n} {word}{'' if str(n).strip() in ('1', '1.0') else 's'}"


def facts(t):
    out = []
    if t.get("difficulty"): out.append(("Difficulty", str(t["difficulty"]).capitalize()))
    if t.get("length_miles"): out.append(("Length", unit(t["length_miles"], "mile") + (f" {t['shape']}" if t.get("shape") else "")))
    if t.get("climb_feet"): out.append(("Climb", f"{int(float(t['climb_feet'])):,} feet"))
    if t.get("hours"): out.append(("Time", unit(t["hours"], "hour")))
    if t.get("side"): out.append(("Side of the island", T.clean(t["side"])))
    if t.get("allowed"): out.append(("Also allowed", listed(t["allowed"]).capitalize()))
    if t.get("at_the_trail"): out.append(("At the trail", listed(t["at_the_trail"]).capitalize()))
    if t.get("steward"): out.append(("Looked after by", STEWARD[t["steward"]]))
    return out


def shell(key, title, desc, url, og, ld, style, crumb, body, cta):
    isl = S.ISLANDS[key]
    lab = isl["label"]
    trail = f'<a href="/{key}/trails/">{e(lab)} trails</a>'
    nav = f'<a href="/">Home</a> &rsaquo; {trail} &rsaquo; {e(crumb)}' if crumb else f'<a href="/">Home</a> &rsaquo; {e(lab)} trails'
    return T.HEAD.format(title=e(fit(title)), desc=e(desc), url=url, og=e(og), ld=ld, style=style, robots="") + f"""<body>
<div class="wrap">
<header class="top"><a href="/?island={isl['app']}"><img class="logo" src="/icons/logo-128.webp" width="42" height="42" alt=""><span class="brand">OceanSafe<small>{e(lab)} Trails</small></span></a></header>
<nav class="crumb">{nav}</nav>
{body}
{cta}
<footer>
<p><strong>OceanSafe</strong> is a free, no-login ocean guide for Hawaiʻi visitors. We describe conditions and patterns and don't certify any beach as safe. Always follow posted signs, closures, and <a href="https://www.weather.gov/hfo/" rel="noopener">weather.gov</a>.</p>
<p style="margin-top:8px">More for {e(lab)}: {trail} &middot; <a href="{isl['hub']}">{e(lab)} beaches today</a> &middot; <a href="/{key}/beaches/">{e(lab)} beaches by shore</a></p>
</footer>
</div>
</body>
</html>
"""


def trail_page(key, t, style, ctx, lists=()):
    isl = S.ISLANDS[key]
    lab = isl["label"]
    name = T.clean(t["name"])
    url = f"{SITE}/{key}/trails/{slug(t)}"
    full = SITE + app_link(key, t)
    f = facts(t)
    tip, warn, park = plain(t.get("tip")), plain(t.get("warning")), plain(t.get("parking"))
    rows = "".join(f"<tr><th>{e(k)}</th><td>{e(v)}</td></tr>" for k, v in f)
    short = ", ".join(f"{k.lower()} {v}" for k, v in f if k in ("Length", "Climb", "Time"))
    qa = []
    note = plain(t.get("status_note"))
    if note:
        qa.append((f"Is {name} open?", f"{note} Notices change, so check the land manager's page before you go: {t['status_source']}"))
    if short:
        qa.append((f"How long is {name}?", f"OceanSafe's record for {name}: {short}." + (f" Difficulty: {t['difficulty']}." if t.get("difficulty") else "")))
    if park:
        qa.append((f"Where do I park for {name}?", park))
    if warn:
        qa.append((f"What should I watch for on {name}?", warn + " Check for closures and the weather before you go."))
    near_html, near_qa = P.close_by(key, t, ctx)
    if near_qa: qa.append(near_qa)
    qa.append((f"Is there a live map for {name}?",
               f"Yes. {name} is on the free OceanSafe live map, with its length, climb, parking and the beaches nearby: {full} . "
               "The link opens the map on this trail. It opens in any browser with no sign in and no download. "
               "The map shows conditions and hazards. It does not call a beach safe."))
    site = (f'<li>Official page: <a href="{e(t["official_site"])}" rel="noopener">{e(t["official_site"].split("/")[2])}</a></li>'
            if t.get("official_site") else "")
    on = "".join(f'<li><a href="/{key}/trails/{l[0]}">{e(l[1])}</a>: {n_of(len(l[5]))}</li>' for l in lists if any(r is t for r in l[5]))
    on = f'\n<div class="grp"><h2>Lists with this trail</h2><ul class="list">{on}</ul></div>' if on else ""
    body = f"""<h1>{e(name)}: length, climb, parking and what to watch for</h1>
<p class="lede">{e(name)} is on {e(lab)}{", " + e(T.clean(t["side"])) if t.get("side") else ""}. {e(tip)}</p>
<p class="upd">Updated {SH.human(__import__("datetime").date.fromisoformat(TODAY))}</p>
{f'<div class="grp"><h2>{STATUS[t["status"]]}</h2><p class="note">{e(note)} <a href="{e(t["status_source"])}" rel="noopener">See the latest notice</a></p></div>' if note else ''}
<table class="rd">{rows}</table>
{f'<div class="grp"><h2>What to watch for</h2><p class="note">{e(warn)}</p></div>' if warn else ''}
{f'<div class="grp"><h2>Parking</h2><p class="note">{e(park)}</p></div>' if park else ''}
{near_html}{on}
{SH.faq_block(qa)}
<div class="grp"><h2>Where this comes from</h2><ul class="list">
<li>Length, climb, time, parking and the warning: OceanSafe's own trail record, the same one the app shows.</li>
{site}
<li>Trails close for weather and repairs. Check the land manager's page and posted signs on the day.</li>
</ul></div>"""
    cta = (f'<a class="cta" href="{e(app_link(key, t))}">Open {e(name)} on the live map →'
           f'<small>The map opens on this trail, with the beaches nearby. Free, no signup</small></a>')
    g = [{"@type": "WebPage", "name": name, "url": url, "dateModified": TODAY,
          "isPartOf": {"@type": "WebSite", "name": "OceanSafe", "url": SITE + "/"},
          "about": {"@type": "Place", "name": name, "hasMap": full,
                    "geo": {"@type": "GeoCoordinates", "latitude": float(t["lat"]), "longitude": float(t["lon"])}}},
         {"@type": "BreadcrumbList", "itemListElement": [
             {"@type": "ListItem", "position": 1, "name": "Home", "item": SITE + "/"},
             {"@type": "ListItem", "position": 2, "name": f"{lab} trails", "item": f"{SITE}/{key}/trails/"},
             {"@type": "ListItem", "position": 3, "name": name, "item": url}]},
         {"@type": "FAQPage", "mainEntity": [
             {"@type": "Question", "name": q, "acceptedAnswer": {"@type": "Answer", "text": a}} for q, a in qa]}]
    ld = json.dumps({"@context": "https://schema.org", "@graph": g}, ensure_ascii=False)
    title, desc = search_text(t, lab, short)
    return url, shell(key, title, desc, url, name, ld, style, name, body, cta)


def closure(t):
    """What to call this trail's closure in a few words, or nothing."""
    return {"closed": SAID.get(t["id"], "closed"), "partial": "partly closed"}.get(t.get("status"), "")


def named(t):
    """The name in a sentence that lists trails, with the closure beside it."""
    return T.clean(t["name"]) + (f" ({closure(t)})" if closure(t) else "")


def search_text(t, lab, short):
    """Title and description of a trail's page as a search shows them. A closure comes before the length and the climb:
    people search "is this trail open", and the page is of no use to them if the answer is only inside it."""
    name, shut, note = T.clean(t["name"]), closure(t), plain(t.get("status_note"))
    title = f"{name}, {lab}: length, climb, parking and trail map | OceanSafe"
    if shut:
        ends = [f"{who}: {shut}{end}" for who in (f"{name}, {lab}", name) for end in (", latest notice and trail map", ", trail map", "")]
        title = pick(*ends, limit=MAX)
    if note:
        # A notice to check something is told whole or not at all: its first sentence alone can say the opposite.
        told = [note] + ([note.split(". ")[0].rstrip(".") + "."] if shut else [])
        parts = short.split(", ")
        facts_ = [" " + ", ".join(parts[:n]).capitalize() + "." for n in range(len(parts), 0, -1)] if short else []
        for x in told:
            for end in facts_ + [""]:
                desc = f"{name} on {lab}. {x}{end}"
                if len(desc) <= 160:
                    return title, desc
    is_ = f"{name} on {lab}: {short or 'what the trail is like'}."
    return title, pick(*(is_ + x for x in (" Parking, what to watch for, and a link that opens the live map on this trail.",
                                           " Parking, what to watch for and a live map of this trail.", " Parking, what to watch for and a map.", " Parking and a map.", "")))


def row(key, t, first=""):
    bits = " · ".join(([STATUS[t["status"]]] if t.get("status") else []) + ([first] if first else []) + [v for _, v in facts(t)[:4]])
    return (f'<a class="row" href="/{key}/trails/{slug(t)}"><span class="rdot rn"></span><span class="rmain">'
            f'<span class="rnm">{e(T.clean(t["name"]))}</span><span class="rd">{e(bits)}</span></span><span class="rarrow">→</span></a>')


# ── lists by one fact ───────────────────────────────────────────────────────
def miles(t):
    return float(t.get("length_miles") or 0)


def n_of(n, word="trail"):
    return f"{n} {word}{'' if n == 1 else 's'}"


EASY = ("Easy is our own mark for a short walk with little climb. It says nothing about the day: rain makes any trail slick "
        "and streams rise fast, so read what to watch for on the trail's page.")


def short_note(lab, rows, rest):
    by = [(sum(1 for t in rows if t.get("difficulty") == d), d) for d in ("easy", "moderate", "strenuous")]
    by = [f"{c} {d}" for c, d in by if c]
    said = by[0].replace(" ", " is marked " if by[0].startswith("1 ") else " are marked ", 1)
    rest_said = (", ".join(by[1:-1]) + (" and " if len(by) > 2 else "") + by[-1]) if len(by) > 1 else ""
    return f"Short is not the same as easy. Of these {len(rows)}, {said}{', ' if len(by) > 2 else ' and ' if rest_said else ''}{rest_said}."


def dog_note(lab, rows, rest):
    return (f"The dog rule comes from the State's Nā Ala Hele trail program, which looks after these trails. Our records hold no dog rule "
            f"for the other {n_of(len(rest))} on the {lab} map, so they are not on this list. Rules change, so check the State's page "
            "for the trail, linked from its page here.")


def in_haleakala(t):
    return t.get("steward") == "nps" and "Haleakal" in (t.get("parking") or "")


def park_note(lab, rows, rest):
    coast = sum(1 for t in rows if t.get("side") == "East/Hāna")
    return (f"The National Park Service looks after all {len(rows)}, and each record lists the park entry fee under parking. "
            f"{coast} of them start in the Kīpahulu district on the coast past Hāna. The rest start in the summit district.")


HARD = ("Strenuous is our own mark for a long or steep trail. It says nothing about the day: rain makes any trail slick "
        "and streams rise fast, so read what to watch for on the trail's page before you go.")


class Near:
    """Trails within 25 miles of a town in a straight line, from the trail's pin in the record to one named spot.
    A straight line is not the drive, and the page says so in the row, at the top and under the list."""
    WITHIN = 25

    def __init__(self, town, lat, lon, spot):
        self.town, self.lat, self.lon, self.spot = town, lat, lon, spot

    def miles(self, t):
        a, b = math.radians(self.lat), math.radians(float(t["lat"]))
        h = math.sin((b - a) / 2) ** 2 + math.cos(a) * math.cos(b) * math.sin(math.radians(float(t["lon"]) - self.lon) / 2) ** 2
        return 2 * 3958.8 * math.asin(math.sqrt(h))

    def whole(self, t):
        return max(1, int(self.miles(t) + 0.5))

    def __call__(self, t):
        return self.miles(t) <= self.WITHIN

    def said(self, t):
        return f"About {unit(self.whole(t), 'mile')} from {self.town}"

    def note(self, lab, rows, rest):
        return (f"Each distance is a straight line from the trail's pin on our map to {self.spot}, rounded to the mile. "
                f"Roads do not run straight, so the drive is longer. The other {n_of(len(rest))} on the {lab} map "
                f"are more than {self.WITHIN} miles from {self.town}.")


HILO = Near("Hilo", 19.7241, -155.0868, "the Hilo bayfront")
KONA = Near("Kailua-Kona", 19.6400, -155.9969, "Kailua Pier")

# island folder, slug, heading, the end of the title, the question it answers, the fact, test, note
LISTS = [
    ("maui", "easy-hikes-maui", "Easy hikes on Maui", "trails with length, climb and parking", "Which Maui hikes are easy?",
     "are marked easy in OceanSafe's records", lambda t: t.get("difficulty") == "easy", EASY),
    ("maui", "road-to-hana-hikes", "Road to Hāna hikes", "trails with length, climb and parking", "Which hikes are on the Road to Hāna?",
     "are on the East/Hāna side of Maui in OceanSafe's records, the side the Hāna Highway runs through",
     lambda t: t.get("side") == "East/Hāna", "They are in order of length, not in their order along the road."),
    ("maui", "haleakala-hikes", "Haleakalā hikes", "national park trails, length and climb", "Which hikes are in Haleakalā National Park?",
     "are in Haleakalā National Park in OceanSafe's records", in_haleakala, park_note),
    ("oahu", "short-hikes-oahu", "Short hikes on Oʻahu", "trails of 2 miles or less", "Which Oʻahu hikes are 2 miles or less?",
     "are 2 miles or less from start to finish in OceanSafe's records", lambda t: 0 < miles(t) <= 2, short_note),
    ("oahu", "dog-friendly-hikes-oahu", "Dog friendly hikes on Oʻahu", "State trails that allow dogs", "Which Oʻahu hikes allow dogs?",
     "allow dogs on a leash in OceanSafe's records", lambda t: "dogs" in (t.get("allowed") or []), dog_note),
    ("oahu", "hikes-near-honolulu", "Hikes near Honolulu and Waikīkī", "trails, length and climb", "Which hikes are near Honolulu and Waikīkī?",
     "are on the South Shore of Oʻahu in OceanSafe's records, the side that holds Honolulu and Waikīkī",
     lambda t: t.get("side") == "South Shore", ""),
    ("big-island", "easy-hikes-big-island", "Easy hikes on the Big Island", "trails, length and parking", "Which Big Island hikes are easy?",
     "are marked easy in OceanSafe's records", lambda t: t.get("difficulty") == "easy", EASY),
    ("big-island", "dog-friendly-hikes-big-island", "Dog friendly hikes on the Big Island", "State trails", "Which Big Island hikes allow dogs?",
     "allow dogs on a leash in OceanSafe's records", lambda t: "dogs" in (t.get("allowed") or []), dog_note),
    ("kauai", "waimea-canyon-and-kokee-hikes", "Waimea Canyon and Kōkeʻe hikes", "trails, length and climb",
     "Which hikes are in Waimea Canyon and Kōkeʻe?", "are in Waimea Canyon or Kōkeʻe in OceanSafe's records",
     lambda t: t.get("side") in ("Waimea Canyon", "Kokee"), ""),
    ("kauai", "hard-hikes-kauai", "Hard hikes on Kauaʻi", "strenuous trails, length and climb", "Which Kauaʻi hikes are hard?",
     "are marked strenuous in OceanSafe's records", lambda t: t.get("difficulty") == "strenuous", HARD),
    ("oahu", "hard-hikes-oahu", "Hard hikes on Oʻahu", "strenuous trails, length and climb", "Which Oʻahu hikes are hard?",
     "are marked strenuous in OceanSafe's records", lambda t: t.get("difficulty") == "strenuous", HARD),
    ("oahu", "windward-oahu-hikes", "Windward Oʻahu hikes", "trails, length and climb", "Which hikes are on the Windward side of Oʻahu?",
     "are on the Windward side of Oʻahu in OceanSafe's records, the side that holds Kailua and Kāneʻohe",
     lambda t: t.get("side") == "Windward", ""),
    ("big-island", "hikes-near-hilo", "Hikes near Hilo", "Big Island trails by distance from town", "Which hikes are near Hilo?",
     "are within 25 miles of Hilo in a straight line, by the trail's pin on the OceanSafe map", HILO, HILO.note),
    ("big-island", "hikes-near-kona", "Hikes near Kona", "Big Island trails by distance from town", "Which hikes are near Kona?",
     "are within 25 miles of Kailua-Kona in a straight line, by the trail's pin on the OceanSafe map", KONA, KONA.note),
]

# The page a reader of a list is likely to need next: what is open, and what is close by. Each must be on disk, or the build stops.
ALSO = {
    "haleakala-hikes": [("/maui/guide/is-haleakala-summit-open-today", "Is Haleakalā summit open today? Hours, sunrise reservations and closures"),
                        ("/maui/guide/haleakala-sunrise-reservations", "Haleakalā sunrise reservations: how to book")],
    "road-to-hana-hikes": [("/maui/guide/road-to-hana-and-waianapanapa-reservations", "Road to Hāna reservations: Waiʻānapanapa and what to book"),
                           ("/maui/near/hana", "Hāna: beaches, lifeguards and things to do nearby")],
    "hikes-near-honolulu": [("/oahu/guide/is-diamond-head-open-today", "Is Diamond Head open today? Hours, reservations and closures"),
                            ("/oahu/near/waikiki", "Waikīkī: beaches, lifeguards and things to do nearby")],
    "windward-oahu-hikes": [("/oahu/beaches/windward-oahu-beaches", "Windward Oʻahu beaches today"),
                            ("/oahu/food/where-to-eat-windward-oahu", "Where to eat on the Windward side")],
    "waimea-canyon-and-kokee-hikes": [("/guide/is-waimea-canyon-open-today", "Are Waimea Canyon and Kōkeʻe open today? Hours, fees and closures"),
                                      ("/best/best-lookouts-in-waimea-canyon", "Waimea Canyon lookouts, and what is open now")],
    "hard-hikes-kauai": [("/guide/is-the-kalalau-trail-open-today", "Is the Kalalau Trail open today? Permits, day hikes and closures"),
                         ("/guide/is-waimea-canyon-open-today", "Are Waimea Canyon and Kōkeʻe open today? Hours, fees and closures")],
    "hikes-near-hilo": [("/big-island/guide/is-hawaii-volcanoes-national-park-open-today", "Is Hawaiʻi Volcanoes National Park open today? Hours, fees and closures"),
                        ("/big-island/near/hilo", "Hilo: beaches, lifeguards and things to do nearby")],
    "hikes-near-kona": [("/big-island/near/kailua-kona", "Kailua-Kona: beaches, lifeguards and things to do nearby"),
                        ("/big-island/food/where-to-eat-kona-big-island", "Where to eat in Kona")],
}


def lists_for(key, trails):
    """The lists this island has: (slug, heading, title tail, fact, note, rows, question, the town it is near or None)."""
    out = []
    taken = {slug(t) for t in trails}
    for k, sl, h1, tail, ask, fact, test, note in LISTS:
        if k != key:
            continue
        if sl in taken: sys.exit(f"{key}: the list {sl} has the address of a trail")
        near = test if isinstance(test, Near) else None
        rows = sorted((t for t in trails if test(t)), key=near.miles if near else miles)
        if len(rows) >= 5:
            rest = [t for t in trails if not test(t)]
            out.append((sl, h1, tail, fact, note(S.ISLANDS[key]["label"], rows, rest) if callable(note) else note, rows, ask, near))
    return out


def list_page(key, lst, others, style, total):
    sl, h1, tail, fact, note, rows, ask, near = lst
    isl = S.ISLANDS[key]
    lab = isl["label"]
    n = len(rows)
    url = f"{SITE}/{key}/trails/{sl}"
    names = ", ".join(named(t) for t in rows)
    noted = [t for t in rows if t.get("status")]
    if near:
        order = (f"They are listed nearest first, from about {near.whole(rows[0])} to about {unit(near.whole(rows[-1]), 'mile')} "
                 f"from {near.town}. The drive is longer than the straight line.")
    else:
        order = f"They are listed shortest first, from {rows[0]['length_miles']} to {unit(rows[-1]['length_miles'], 'mile')}."
    lede = (f"These {n_of(n, lab + ' trail')} {fact}. {order} It is a list, not a ranking."
            + (f" {n_of(len(noted))} on it {'has' if len(noted) == 1 else 'have'} a closure or a notice in our records, marked on the row." if noted else ""))
    qa = [(ask, f"{n_of(n)} {fact}: {names}. Each has its own page with length, climb, time, parking and what to watch for."),
          ("Is there a live map of these trails?",
           f"Yes. The free OceanSafe map shows them next to the beaches and today's conditions: {SITE}/?island={isl['app']} . "
           "Each trail page has a link that opens the map on that trail. No sign in and no download.")]
    more = "".join(f'<li><a href="/{key}/trails/{o[0]}">{e(o[1])}</a></li>' for o in others if o[0] != sl)
    for href, _ in ALSO.get(sl, []):
        if not (ROOT / (href[1:] + ".html")).is_file(): sys.exit(f"{sl}: links {href}, which is not on disk")
    also = "".join(f'<li><a href="{href}">{e(text)}</a></li>' for href, text in ALSO.get(sl, []))
    also = f'\n<div class="grp"><h2>Also on OceanSafe</h2><ul class="list">{also}</ul></div>' if also else ""
    body = f"""<h1>{e(h1)}: {n} {e(tail)}</h1>
<p class="lede">{e(lede)}</p>
<p class="upd">Updated {SH.human(__import__("datetime").date.fromisoformat(TODAY))}</p>
<div class="grp">{"".join(row(key, t, near.said(t) if near else "") for t in rows)}</div>
{f'<div class="grp"><h2>What this list is</h2><p class="note">{e(note)}</p></div>' if note else ''}{also}
{SH.faq_block(qa)}
<div class="grp"><h2>More {e(lab)} trails</h2><ul class="list">{more}<li><a href="/{key}/trails/">All {total} {e(lab)} trails on the map</a></li></ul></div>"""
    g = [{"@type": "CollectionPage", "name": h1, "url": url, "dateModified": TODAY,
          "isPartOf": {"@type": "WebSite", "name": "OceanSafe", "url": SITE + "/"}},
         {"@type": "BreadcrumbList", "itemListElement": [
             {"@type": "ListItem", "position": 1, "name": "Home", "item": SITE + "/"},
             {"@type": "ListItem", "position": 2, "name": f"{lab} trails", "item": f"{SITE}/{key}/trails/"},
             {"@type": "ListItem", "position": 3, "name": h1, "item": url}]},
         {"@type": "ItemList", "numberOfItems": n, "itemListElement": [
             {"@type": "ListItem", "position": i + 1, "name": T.clean(t["name"]), "url": f"{SITE}/{key}/trails/{slug(t)}"}
             for i, t in enumerate(rows)]},
         {"@type": "FAQPage", "mainEntity": [
             {"@type": "Question", "name": q, "acceptedAnswer": {"@type": "Answer", "text": a}} for q, a in qa]}]
    ld = json.dumps({"@context": "https://schema.org", "@graph": g}, ensure_ascii=False)
    title = f"{h1}: {n} {tail} | OceanSafe"
    first = [t for t in rows if t.get("status") != "closed"] or rows
    for show in (3, 2, 1):
        desc = (f"{h1}: {', '.join(T.clean(t['name']) for t in first[:show])} and {n - show} more. "
                "Length, climb, time and parking for each, from OceanSafe's records.")
        if len(desc) <= 160:
            break
    cta = (f'<a class="cta" href="/?island={isl["app"]}">See {e(lab)} live in OceanSafe →'
           f'<small>Trails, beaches and today\'s conditions on one map. Free, no signup</small></a>')
    return url, shell(key, title, desc, url, h1, ld, style, h1, body, cta)


def hub(key, trails, style):
    isl = S.ISLANDS[key]
    lab = isl["label"]
    url = f"{SITE}/{key}/trails/"
    rows = ""
    for t in trails:
        rows += row(key, t)
    lists = "".join(f'<li><a href="/{key}/trails/{l[0]}">{e(l[1])}</a>: {n_of(len(l[5]))}</li>' for l in lists_for(key, trails))
    lists = f'\n<div class="grp"><h2>{e(lab)} trail lists</h2><ul class="list">{lists}</ul></div>' if lists else ""
    maps = "".join(f'<li><a href="{e(app_link(key, t))}">{e(T.clean(t["name"]))} on the live map</a></li>' for t in trails)
    names = ", ".join(named(t) for t in trails)
    qa = [(f"What trails are on the OceanSafe map for {lab}?", f"{len(trails)} trails: {names}. Each has its own page with length, climb, time, parking and what to watch for."),
          (f"Is there a live map of {lab} trails?",
           f"Yes. The free OceanSafe map shows these trails next to the beaches and today's conditions: {SITE}/?island={isl['app']} . "
           "Each trail page has a link that opens the map on that trail. No sign in and no download.")]
    body = f"""<h1>{e(lab)} trails: length, climb and parking for each</h1>
<p class="lede">{len(trails)} {e(lab)} trails in OceanSafe's records: {e(names)}. Each one links to its page, and to the live map opened on that trail.</p>
<p class="upd">Updated {SH.human(__import__("datetime").date.fromisoformat(TODAY))}</p>
<div class="grp">{rows}</div>{lists}
<div class="grp"><h2>Open each one on the live map</h2><p class="note">Each link opens the free OceanSafe map on that exact trail. No sign in.</p><ul class="list">{maps}</ul></div>
{SH.faq_block(qa)}"""
    g = [{"@type": "CollectionPage", "name": f"{lab} trails", "url": url, "dateModified": TODAY,
          "isPartOf": {"@type": "WebSite", "name": "OceanSafe", "url": SITE + "/"}},
         {"@type": "ItemList", "itemListElement": [
             {"@type": "ListItem", "position": n + 1, "name": T.clean(t["name"]), "url": f"{SITE}/{key}/trails/{slug(t)}"}
             for n, t in enumerate(trails)]},
         {"@type": "FAQPage", "mainEntity": [
             {"@type": "Question", "name": q, "acceptedAnswer": {"@type": "Answer", "text": a}} for q, a in qa]}]
    ld = json.dumps({"@context": "https://schema.org", "@graph": g}, ensure_ascii=False)
    title = f"{lab} trails: length, climb, parking and a live map for each | OceanSafe"
    desc = f"{len(trails)} {lab} trails with length, climb, time and parking from OceanSafe's records, each with a link that opens the live map on that trail."
    cta = (f'<a class="cta" href="/?island={isl["app"]}">See {e(lab)} live in OceanSafe →'
           f'<small>Trails, beaches and today\'s conditions on one map. Free, no signup</small></a>')
    return url, shell(key, title, desc, url, f"{lab} trails", ld, style, "", body, cta)


def build():
    # An answer prints the land manager's page as a bare address so it reads the same as the page's structured data.
    # A long address has no place to break, and on a phone it pushed three trail pages wider than the screen.
    style = T.hub_style() + SH.EXTRA_STYLE + ".faq dd{overflow-wrap:anywhere}\n"
    trails = json.loads(DATA.read_text(encoding="utf-8"))["trails"]
    data = P.places()
    pages, urls = {}, []
    for key in S.ISLANDS:
        mine = [t for t in trails if KEY_FOR.get(t["island"]) == key]
        if not mine: sys.exit(f"{key}: no trails in the records")
        ctx = P.context(key, data)
        lists = lists_for(key, mine)
        for t in mine:
            url, h = trail_page(key, t, style, ctx, lists)
            pages[url[len(SITE) + 1:] + ".html"] = h; urls.append(url)
        url, h = hub(key, mine, style)
        pages[f"{key}/trails/index.html"] = h; urls.append(url)
        for lst in lists:
            url, h = list_page(key, lst, lists, style, len(mine))
            pages[url[len(SITE) + 1:] + ".html"] = h; urls.append(url)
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
        print(f"built {len(pages)} trail pages; {added} new sitemap entries")
    else:
        print(f"check passed: {len(pages)} trail pages")


if __name__ == "__main__":
    main()
