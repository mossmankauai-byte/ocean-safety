#!/usr/bin/env python3
"""Shore pages: the questions visitors ask an assistant about one side of one island.

For each of the four islands, at /<island>/beaches/:
  * <island>-rip-currents: every beach whose record names a rip or current, and every
    mapped rip channel, with the record's own line for each.
  * box-jellyfish-calendar-<island>: the moon pattern dates for the next twelve months
    and the sides of the island where box jellyfish come in.
  * one page per side of the island (North Shore Oʻahu, Kona, South Maui and so on):
    each beach on that side, its lifeguard hours and hazard, the State season lines
    for that shore and the surf advisory sizes.
  * <island>-snorkel-conditions-today: this morning's wave height and wind at every beach
    listed for snorkeling, taken from the readings prerender_conditions.py wrote into the
    island's today hub, with a script that refreshes them in the browser.
  * a hub listing the above.

Why these: in December 2026 ChatGPT was asked 28 visitor questions across all four
islands and its hidden searches were read. Rip current, jellyfish calendar and "north
shore / Kona / south Maui today" searches named beaches and sides of the island, and
the pages that named every beach got linked. See
/mnt/project-files/seo-research/chatgpt-hidden-searches-2026-12-16.md.

Rules, the same as the other builders:
  * Facts come from the beach records (data/<island>.js, index.html for Kauai) and the
    rip channels in netlify/functions/data/beaches.json. Season lines are quoted from
    the State surf seasons page, advisory sizes from the NWS Honolulu table, the rip
    current steps from NOAA. The jellyfish dates are computed from full moon times,
    the same way the /mcp connector does it.
  * Never a verdict, never a death or rescue count, no dashes: T.check runs on every page.

Usage:
    python3 scripts/build_shore_pages.py            # write pages, hub links and sitemap
    python3 scripts/build_shore_pages.py --check    # build in memory, write nothing
"""
import datetime
import json
import math
import pathlib
import re
import sys

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
import build_today_pages as T  # noqa: E402
from title_fit import fit  # noqa: E402
import build_season_pages as S  # noqa: E402

ROOT, SITE, TODAY, e = T.ROOT, T.SITE, T.TODAY, T.e
NOAA_RIP = "https://www.nhc.noaa.gov/rip-currents/survive.html"
AQUARIUM = "https://www.waikikiaquarium.org/"
CHANNELS = ROOT / "netlify/functions/data/beaches.json"
DATA_KEY = {"kauai": "kauai", "maui": "maui", "oahu": "oahu", "big-island": "hawaii"}

# Sides where box jellyfish come in after a full moon. Same list as JELLY_SIDES in
# netlify/functions/mcp.mjs and JELLY.regions in index.html.
JELLY_SIDES = ["South Shore", "West Side", "Honolulu", "Leeward", "South Maui", "West Maui", "Kona", "Kohala", "Kaʻū"]

# How each side is named in a search, and its page slug.
SIDES = {
    "kauai": {"North Shore": ("North Shore Kauaʻi", "north-shore-kauai-beaches"),
              "East Side": ("East Side Kauaʻi", "east-side-kauai-beaches"),
              "South Shore": ("South Shore Kauaʻi, Poʻipū", "poipu-south-shore-kauai-beaches"),
              "West Side": ("West Side Kauaʻi", "west-side-kauai-beaches")},
    "maui": {"West Maui": ("West Maui, Kāʻanapali to Kapalua", "west-maui-beaches"),
             "South Maui": ("South Maui, Kīhei to Mākena", "south-maui-beaches"),
             "North Shore": ("North Shore Maui, Pāʻia", "north-shore-maui-beaches"),
             "East/Hāna": ("East Maui and Hāna", "east-maui-hana-beaches")},
    "oahu": {"South Shore": ("South Shore Oʻahu, Waikīkī to Hanauma", "south-shore-oahu-beaches"),
             "North Shore": ("North Shore Oʻahu", "north-shore-oahu-beaches"),
             "Windward": ("Windward Oʻahu, Kailua and Lanikai", "windward-oahu-beaches"),
             "Leeward": ("Leeward Oʻahu, Waiʻanae Coast", "leeward-oahu-beaches")},
    "big-island": {"Kona": ("Kona", "kona-beaches"),
                   "Kohala": ("Kohala Coast", "kohala-coast-beaches"),
                   "Hilo/Puna": ("Hilo and Puna", "hilo-puna-beaches"),
                   "Kaʻū": ("Kaʻū", "kau-beaches")},
}

RIP = re.compile(r"\b(rips?|currents?|undertow|pull)\b", re.I)
DEATHS = re.compile(r"\b(drown\w*|die[sd]?|death\w*|fatal\w*|killed|injur\w*|paraly\w*|trauma|rescue\w*)\b", re.I)
NOTE = re.compile(r"\s*\([^()]*\b(?:draft|WRONG|verify)\b[^()]*\)", re.I)


def lg(b):
    """Lifeguard hours from the record, minus the editing notes some hand kept records carry."""
    return re.sub(r"~\s*", "about ", NOTE.sub("", T.lg_text(b))).strip()


def the(short):
    return ("the " + short) if short.startswith(("North Shore", "South Shore", "East Side", "West Side", "Windward", "Leeward", "Kohala")) else short


def plain(s):
    return " ".join(x for x in T.SENT.split(T.clean(s or "")) if x.strip() and not DEATHS.search(x) and not re.search(r"\bsafe", x, re.I))


def rip_lines(b):
    """Sentences in the record that name a rip or current, minus any toll."""
    text = plain(b.get("danger") or "") + " " + plain(b.get("tip") or "")
    out = [x for x in T.SENT.split(text) if RIP.search(x)]
    return T.end(T.sentences(" ".join(out), 260)) if out else ""


def hazard(b):
    text = plain(b.get("danger") or b.get("tip"))
    return T.end(T.sentences(text, 170)) if text.strip() else ""


def has_page(key, b):
    return (ROOT / (S.ISLANDS[key]["page"](b["id"]).lstrip("/") + ".html")).exists()


def names(rows):
    out = [S.nm(b) for b in rows]
    return ", ".join(out[:-1]) + " and " + out[-1] if len(out) > 1 else (out[0] if out else "")


def human(d):
    return f"{d.strftime('%B')} {d.day}, {d.year}"


# ── full moons, Meeus chapter 49, the same as netlify/functions/mcp.mjs ─────
def full_moon(k):
    t = k / 1236.85
    r = math.pi / 180
    E = 1 - 0.002516 * t - 0.0000074 * t * t
    M = (2.5534 + 29.1053567 * k - 0.0000014 * t * t) * r
    Mp = (201.5643 + 385.81693528 * k + 0.0107582 * t * t) * r
    F = (160.7108 + 390.67050284 * k - 0.0016118 * t * t) * r
    Om = (124.7746 - 1.56375588 * k + 0.0020672 * t * t) * r
    s = math.sin
    jde = (2451550.09766 + 29.530588861 * k + 0.00015437 * t * t
           - 0.40614 * s(Mp) + 0.17302 * E * s(M) + 0.01614 * s(2 * Mp) + 0.01043 * s(2 * F)
           + 0.00734 * E * s(Mp - M) - 0.00515 * E * s(Mp + M) + 0.00209 * E * E * s(2 * M)
           - 0.00111 * s(Mp - 2 * F) - 0.00057 * s(Mp + 2 * F) + 0.00056 * E * s(2 * Mp + M)
           - 0.00042 * s(3 * Mp) + 0.00042 * E * s(M + 2 * F) + 0.00038 * E * s(M - 2 * F)
           - 0.00024 * E * s(2 * Mp - M) - 0.00017 * s(Om))
    utc = datetime.datetime(1970, 1, 1) + datetime.timedelta(days=jde - 2440587.5, seconds=-72)
    return (utc - datetime.timedelta(hours=10)).date()          # Hawaiʻi time


def jelly_windows(start, months=12):
    d0 = datetime.date.fromisoformat(start)
    k = math.floor(((d0 - datetime.date(2000, 1, 6)).days) / 29.530588861) - 1.5     # full moons sit at k + 0.5
    out = []
    while True:
        m = full_moon(k)
        k += 1
        if m + datetime.timedelta(days=12) < d0:
            continue
        if m > d0 + datetime.timedelta(days=30.5 * months):
            return out
        out.append(m)


def fmt(d):
    return f"{d.strftime('%a')} {d.strftime('%b')} {d.day}"


ICS = {}        # island key -> calendar file text, filled by jelly_page
ICS_LINK = '<p class="note"><a href="{href}" download>Add these dates to your calendar (.ics file)</a>. The file holds the same windows as this table and nothing else.</p>'


def jelly_ics(key, lab, moons, url):
    """The table on the box jellyfish calendar page as a calendar file: one all-day entry per window
    (days 8 to 12 after each full moon). Same dates as the page, no reading and no forecast."""
    d = datetime.timedelta
    stamp = TODAY.replace("-", "") + "T000000Z"

    def fold(line):                       # RFC 5545: lines no longer than 75 octets
        out, cur = [], ""
        for ch in line:
            if len((cur + ch).encode("utf-8")) > 73:
                out.append(cur)
                cur = " "
            cur += ch
        return out + [cur]

    L = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Ocean Safe//Box jellyfish calendar//EN", "CALSCALE:GREGORIAN",
         "METHOD:PUBLISH", f"X-WR-CALNAME:Box jellyfish windows, {lab}"]
    for m in moons:
        a, z = m + d(8), m + d(13)        # DTEND is the day after the last day
        L += ["BEGIN:VEVENT", f"UID:jelly-{key}-{a.isoformat()}@oceansafety.app", f"DTSTAMP:{stamp}",
              f"DTSTART;VALUE=DATE:{a.strftime('%Y%m%d')}", f"DTEND;VALUE=DATE:{z.strftime('%Y%m%d')}",
              f"SUMMARY:Box jellyfish window\\, {lab} south and leeward shores",
              "DESCRIPTION:Days 8 to 12 after the full moon. A moon pattern\\, not a forecast or a sighting. "
              f"Look for posted signs and ask the lifeguard. {url}",
              f"URL:{url}", "TRANSP:TRANSPARENT", "END:VEVENT"]
    L.append("END:VCALENDAR")
    return "\r\n".join(x for line in L for x in fold(line)) + "\r\n"


def ics_path(key):
    return ROOT / key / "beaches" / f"box-jellyfish-calendar-{key}.ics"


# ── page parts ──────────────────────────────────────────────────────────────
def row(key, b, extra=""):
    isl = S.ISLANDS[key]
    bits = [T.clean(b["r"]), lg(b)]
    if T.sheltered(b): bits.append("Reef or breakwater in front")
    line = f'<span class="rd">{e(" · ".join(bits))}</span>'
    if extra: line += f'<span class="rd hz">{e(extra)}</span>'
    warn = bool(b.get("warning_only"))
    return (f'<a class="row" href="{isl["page"](b["id"])}"><span class="rdot {"ra" if warn else "rn"}"></span>'
            f'<span class="rmain"><span class="rnm">{e(S.nm(b))}</span>{line}</span><span class="rarrow">→</span></a>')


# The app's own key for each side (ACTIVE.regions in index.html), for ?side= links.
SIDE_KEY = {"kauai": {"North Shore": "north", "East Side": "east", "South Shore": "south", "West Side": "west"},
            "maui": {"West Maui": "west", "South Maui": "south", "North Shore": "north", "East/Hāna": "east"},
            "oahu": {"North Shore": "north", "Windward": "windward", "South Shore": "south", "Leeward": "leeward"},
            "big-island": {"Kona": "kona", "Kohala": "kohala", "Hilo/Puna": "hilo", "Kaʻū": "kau"}}


def map_list(key, rows, chans=(), top=None):
    """One link per place that opens the live map on that exact beach or rip channel.
    `top` is (label, query) for a first link that opens the map on a whole view."""
    app = S.ISLANDS[key]["app"]
    li = f'<li><a href="/?island={app}&amp;{top[1]}">{e(top[0])}</a></li>' if top else ""
    li += "".join(f'<li><a href="/?island={app}&amp;channel={c["id"]}">{e(T.clean(c["name"]))}, mapped {e(c["kind"])}, on the live map</a></li>'
                 for c in chans)
    li += "".join(f'<li><a href="/?island={app}&amp;beach={b["id"]}">{e(S.nm(b))}: conditions today</a></li>' for b in rows)
    if not li: return ""
    return ('<div class="grp"><h2>Beach conditions today for each one</h2>'
            '<p class="note">Each link opens the free Ocean Safe map on that exact spot, with today\'s readings. No sign in.</p>'
            f'<ul class="list">{li}</ul></div>')


def map_qa(key, what):
    """The live map link, in the text an assistant reads."""
    isl = S.ISLANDS[key]
    return (f"Is there a live map of {what}?",
            f"Yes. The free Ocean Safe live map shows every {isl['label']} beach with today's wave height and wind, lifeguard hours "
            f"and the mapped rip currents: {SITE}/?island={isl['app']} . It opens in any browser with no sign in and no download. "
            "The map shows conditions and hazards. It does not call a beach safe.")


def faq_block(qa):
    return ('<section class="faq grp"><h2>Questions visitors ask</h2><dl>'
            + "".join(f"<dt>{e(q)}</dt><dd>{e(a)}</dd>" for q, a in qa) + "</dl></section>")


def ld_for(name, url, lab, rows, qa, key, crumb):
    isl = S.ISLANDS[key]
    g = [{"@type": "CollectionPage", "name": name, "url": url, "dateModified": TODAY,
          "isPartOf": {"@type": "WebSite", "name": "Ocean Safe", "url": SITE + "/"},
          "about": {"@type": "Place", "name": f"{lab}, Hawaiʻi"}},
         {"@type": "BreadcrumbList", "itemListElement": [
             {"@type": "ListItem", "position": 1, "name": "Home", "item": SITE + "/"},
             {"@type": "ListItem", "position": 2, "name": f"{lab} beaches by shore", "item": f"{SITE}/{key}/beaches/"},
             {"@type": "ListItem", "position": 3, "name": crumb, "item": url}]},
         {"@type": "FAQPage", "mainEntity": [
             {"@type": "Question", "name": q, "acceptedAnswer": {"@type": "Answer", "text": a}} for q, a in qa]}]
    if rows:
        g.insert(2, {"@type": "ItemList", "itemListElement": [
            {"@type": "ListItem", "position": n + 1, "name": S.nm(b), "url": f"{SITE}{isl['page'](b['id'])}"}
            for n, b in enumerate(rows)]})
    return json.dumps({"@context": "https://schema.org", "@graph": g}, ensure_ascii=False)


def shell(key, title, desc, url, og, ld, style, crumb, body):
    isl = S.ISLANDS[key]
    lab = isl["label"]
    more = " &middot; ".join(f'<a href="{h}">{e(t)}</a>' for t, h in links(key) if not url.endswith(h))
    return T.HEAD.format(title=e(fit(title)), desc=e(desc), url=url, og=e(og), ld=ld, style=style, robots="") + f"""<body>
<div class="wrap">
<header class="top"><a href="/?island={isl['app']}"><img class="logo" src="/icons/logo-128.webp" width="42" height="42" alt=""><span class="brand">Ocean Safe<small>{e(lab)} Beaches by Shore</small></span></a></header>
<nav class="crumb"><a href="/">Home</a> &rsaquo; <a href="/{key}/beaches/">{e(lab)} beaches by shore</a> &rsaquo; {e(crumb)}</nav>
{body}
<a class="cta" href="/?island={isl['app']}">See {e(lab)} beaches live in Ocean Safe →<small>Today's wave height, wind and alerts for every {e(lab)} beach. Free, no signup</small></a>
<footer>
<p><strong>Ocean Safe</strong> is a free, no-login ocean guide for Hawaiʻi visitors. We describe conditions and patterns and don't certify any beach as safe. Always follow posted signs, county lifeguards, and <a href="https://www.weather.gov/hfo/" rel="noopener">weather.gov</a>.</p>
<p style="margin-top:8px">More for {e(lab)}: {more} &middot; <a href="{isl['hub']}">{e(lab)} beaches today</a></p>
</footer>
</div>
</body>
</html>
"""


def links(key):
    lab = S.ISLANDS[key]["label"]
    out = [(f"{lab} snorkel conditions today", f"/{key}/beaches/{key}-snorkel-conditions-today"),
           (f"{lab} rip currents", f"/{key}/beaches/{key}-rip-currents"),
           (f"Box jellyfish calendar, {lab}", f"/{key}/beaches/box-jellyfish-calendar-{key}")]
    out += [(f"{name} beaches", f"/{key}/beaches/{slug}") for _, (name, slug) in SIDES[key].items()]
    out.append((f"{lab} beach lists: lifeguards, kids, snorkeling", f"/{key}/best/"))
    return out


# ── the three page kinds ────────────────────────────────────────────────────
def rip_page(key, beaches, chans, style):
    isl = S.ISLANDS[key]
    lab = isl["label"]
    by_beach = {}
    for c in chans:
        by_beach.setdefault(c["beach_id"], []).append(c)
    rows = [b for b in beaches if by_beach.get(b["id"]) or rip_lines(b)]
    rows.sort(key=lambda b: (list(SIDES[key]).index(b["r"]) if b["r"] in SIDES[key] else 9, not by_beach.get(b["id"]), S.nm(b)))
    url = f"{SITE}/{key}/beaches/{key}-rip-currents"
    groups = ""
    for side, (sname, _) in SIDES[key].items():
        here = [b for b in rows if b["r"] == side]
        if not here: continue
        items = ""
        for b in here:
            ch = by_beach.get(b["id"], [])
            line = " ".join(f"Mapped {c['kind']}: {c['name']}. {T.clean(c['rule'])}" for c in ch) or rip_lines(b)
            items += row(key, b, line)
        groups += f'<div class="grp"><h2>{e(sname)}</h2>{items}</div>'
    falling = [c for c in chans if c.get("stronger_on_falling_tide")]
    north_west = [b for b in rows if S.shore(b) in ("north", "west")]
    qa = [(f"Where are the rip currents on {lab}?",
           f"{len(rows)} {lab} beaches in Ocean Safe's records name a rip or a current: {names(rows)}. "
           f"{len(chans)} of the channels are mapped in the app, so you can see where the water runs out. "
           "Rips can form at any beach when waves are breaking, so read today's wave height for the beach you pick."),
          ("What do I do if a rip current pulls me out?",
           "NOAA's advice: relax and float, because a rip pulls you away from shore, not under. Swim parallel to the shore, "
           "not straight back against it. If you can't get out, face the shore, float or tread water, and wave and yell for help.")]
    if north_west:
        qa.append((f"When are rip currents strongest on {lab}?",
                   "When the surf is big. The State of Hawaiʻi's winter line for north facing shores, November through April, is "
                   f"\"{S.SEASONS['winter']['lines']['north']}\" On this list that matters most at {names(north_west[:8])}."))
    if falling:
        qa.append(("Does the tide change the rip current?",
                   f"At some spots, yes. The record marks these channels as stronger on a falling tide: "
                   f"{', '.join(T.clean(c['name']) for c in falling)}. Check the tide time before you go in."))
    qa.append((f"Do {lab} lifeguards warn about rip currents?",
               "Yes. Guards post signs and flags for the day's conditions. Swim in front of a staffed tower and ask the guard where "
               "the current is running before you go in."))
    qa.append(map_qa(key, f"{lab} rip currents"))
    body = f"""<h1>{e(lab)} rip currents: where they run, beach by beach</h1>
<p class="lede">{len(rows)} {e(lab)} beaches in Ocean Safe's records name a rip or a current: {e(names(rows))}. Each row gives the record's own line and links to the beach's page with today's wave height, wind and any NWS surf advisory.</p>
<p class="upd">Updated {human(datetime.date.fromisoformat(TODAY))}</p>
<div class="grp"><h2>If a rip current pulls you out</h2><ul class="list">
<li>Relax and float. A rip pulls you away from shore, not under.</li>
<li>Swim parallel to the shore, not straight back against the current.</li>
<li>If you can't get out, float or tread water, face the shore, and wave and yell for help.</li>
<li>If someone else is caught, tell a lifeguard and call 911. Throw them something that floats.</li>
</ul><p class="note">Steps from <a href="{NOAA_RIP}" rel="noopener">NOAA, How to survive a rip current</a>.</p></div>
{groups}
{map_list(key, rows, chans)}
{faq_block(qa)}
<div class="grp"><h2>Where this comes from</h2><ul class="list">
<li>Rip lines and mapped channels: Ocean Safe's own beach records, which name their sources in the app.</li>
<li>Winter surf line: <a href="{S.STATE_SEASONS}" rel="noopener">Hawaiʻi's Surf Seasons</a>, State of Hawaiʻi.</li>
<li>What to do: <a href="{NOAA_RIP}" rel="noopener">NOAA</a>.</li>
</ul></div>"""
    title = f"{lab} rip currents: where they run at each beach, and what to do | Ocean Safe"
    desc = (f"Rip currents on {lab}, beach by beach: {len(rows)} beaches whose record names a rip or current, "
            f"{len(chans)} mapped channels, lifeguard hours and NOAA's steps if one pulls you out.")
    return url, rows, shell(key, title, desc, url, f"{lab} rip currents", ld_for(f"{lab} rip currents", url, lab, rows, qa, key, "Rip currents"),
                            style, "Rip currents", body)


def jelly_page(key, beaches, style):
    isl = S.ISLANDS[key]
    lab = isl["label"]
    sides = [s for s in SIDES[key] if s in JELLY_SIDES]
    rows = [b for b in beaches if b["r"] in sides]
    moons = jelly_windows(TODAY)
    url = f"{SITE}/{key}/beaches/box-jellyfish-calendar-{key}"
    d = datetime.timedelta
    trs = "".join(f"<tr><td>{fmt(m)}</td><td>{fmt(m + d(8))} to {fmt(m + d(10))}</td><td>{fmt(m + d(8))} to {fmt(m + d(12))}</td></tr>"
                  for m in moons)
    ICS[key] = jelly_ics(key, lab, moons, url)
    y0, y1 = moons[0].year, moons[-1].year
    span = f"{y0}" if y0 == y1 else f"{y0} and {y1}"
    now = datetime.date.fromisoformat(TODAY)
    nxt = next(m for m in moons if m + d(12) >= now)
    when = (f"The current window runs to {human(nxt + d(12))}" if nxt + d(8) <= now
            else f"The next window starts {human(nxt + d(8))}")
    side_names = "the " + " and ".join(T.clean(s) for s in sides) if len(sides) < 3 else ", ".join(T.clean(s) for s in sides[:-1]) + " and " + T.clean(sides[-1])
    qa = [(f"When are box jellyfish on {lab}?",
           "Box jellyfish usually come to south and leeward shores 8 to 12 days after a full moon, most often days 8 to 10. "
           f"{when}. This is a moon pattern, not a forecast or a sighting."),
          (f"Which {lab} beaches get box jellyfish?",
           f"The pattern is seen on south and leeward facing sides. On {lab} that is {side_names}, which covers {names(rows[:12])}"
           + (" and others." if len(rows) > 12 else ".")),
          ("What do I do if I get stung?",
           "Get out of the water and tell a lifeguard. Rinse with vinegar if the guard has it and pick off any tentacle pieces "
           "with a gloved hand or a card. Call 911 for trouble breathing, chest pain or a big area of skin."),
          ("Where does this calendar come from?",
           "Ocean Safe works out the full moon times and adds 8 to 12 days. The Waikīkī Aquarium publishes a calendar on the "
           "same pattern. Look for posted signs and ask the lifeguard on the day.")]
    qa.append(map_qa(key, f"{lab} beaches"))
    srows = "".join(row(key, b) for b in rows)
    body = f"""<h1>Box jellyfish calendar {e(span)}: {e(lab)}</h1>
<p class="lede">Box jellyfish usually come to south and leeward shores 8 to 12 days after a full moon, most often days 8 to 10. On {e(lab)} that means {e(side_names)}. {e(when)}.</p>
<p class="upd">Updated {human(datetime.date.fromisoformat(TODAY))}. Dates in Hawaiʻi time.</p>
<table class="rd"><tr><th>Full moon</th><th>Most often</th><th>Can come</th></tr>{trs}</table>
{ICS_LINK.format(href=f"/{key}/beaches/box-jellyfish-calendar-{key}.ics")}
<p class="note">A moon pattern, not a forecast or a sighting. They can come a day early or late, or on other days. Look for posted signs and ask the lifeguard.</p>
<div class="grp"><h2>{e(lab)} beaches on these sides</h2>{srows}</div>
{map_list(key, rows)}
{faq_block(qa)}
<div class="grp"><h2>Where this comes from</h2><ul class="list">
<li>Full moon times: computed by Ocean Safe (Meeus, Astronomical Algorithms), the same as the app and the Ocean Safe assistant connector.</li>
<li>The 8 to 12 day pattern: the <a href="{AQUARIUM}" rel="noopener">Waikīkī Aquarium</a> box jellyfish calendar uses the same pattern.</li>
<li>Which beaches are on which side: Ocean Safe's own beach records.</li>
</ul></div>"""
    title = f"Box jellyfish calendar {span}, {lab}: dates by full moon and the beaches they reach | Ocean Safe"
    desc = (f"{lab} box jellyfish calendar for {span}: the days 8 to 12 after each full moon, in Hawaiʻi time, and the "
            f"{len(rows)} beaches on the sides where they come in. {when}.")
    return url, rows, shell(key, title, desc, url, f"Box jellyfish calendar, {lab}",
                            ld_for(f"Box jellyfish calendar, {lab}", url, lab, rows, qa, key, "Box jellyfish calendar"), style,
                            "Box jellyfish calendar", body)


def side_page(key, side, beaches, chans, style):
    isl = S.ISLANDS[key]
    lab = isl["label"]
    sname, slug = SIDES[key][side]
    short = sname.split(",")[0]
    rows = sorted([b for b in beaches if b["r"] == side], key=lambda b: (bool(b.get("warning_only")), not T.guarded(b), S.nm(b)))
    url = f"{SITE}/{key}/beaches/{slug}"
    count = {}
    for b in rows:
        count[S.shore(b)] = count.get(S.shore(b), 0) + 1
    shores = sorted(count, key=lambda x: -count[x])
    seas = ""
    for s in shores:
        adv, warn = S.nws(key, s)
        on = [b for b in rows if S.shore(b) == s]
        seas += (f'<div class="grp"><h2>{e(S.SHORE_LABEL[s])}: {e(names(on[:6]))}{" and others" if len(on) > 6 else ""}</h2>'
                 f'<blockquote class="q">Winter, November through April: {e(S.SEASONS["winter"]["lines"][s])}<cite>Hawaiʻi Ocean Safety, State of Hawaiʻi</cite></blockquote>'
                 f'<blockquote class="q">Summer, May through October: {e(S.SEASONS["summer"]["lines"][s])}<cite>Hawaiʻi Ocean Safety, State of Hawaiʻi</cite></blockquote>'
                 f'<p class="note">The National Weather Service Honolulu issues a High Surf Advisory for {e(s)} facing shores at {adv} foot '
                 f'wave faces and a warning at {warn} feet.</p></div>')
    items = "".join(row(key, b, ("Hazard warning: " + hazard(b)) if b.get("warning_only") and hazard(b) else "") for b in rows)
    guarded = [b for b in rows if T.guarded(b)]
    mine = [c for c in chans if c["beach_id"] in {b["id"] for b in rows}]
    main = shores[0]
    adv, _ = S.nws(key, main)
    qa = [(f"Is there a surf advisory on {the(short)} today?",
           f"Each {short} beach page shows any National Weather Service surf advisory or warning in force today, with the wave "
           f"height and wind. An advisory for {main} facing shores starts at {adv} foot wave faces. "
           "The NWS Honolulu surf forecast is at weather.gov/hfo."),
          (f"Which {short} beaches have lifeguards?",
           (f"{len(guarded)} of the {len(rows)}: " + "; ".join(f"{S.nm(b)}, {lg(b).rstrip('.')}" for b in guarded) + ".")
           if guarded else f"None of the {len(rows)} beaches here has a lifeguard tower in Ocean Safe's records."),
          (f"When is {the(short)} calm?",
           f"By the State of Hawaiʻi's season lines, {main} facing shores in winter: \"{S.SEASONS['winter']['lines'][main]}\" "
           f"In summer: \"{S.SEASONS['summer']['lines'][main]}\" Wave conditions change by the day, so read today's numbers.")]
    if mine:
        qa.append((f"Are there rip currents on {the(short)}?",
                   "The app maps these here: " + "; ".join(f"{T.clean(c['name'])} at {S.nm(next(b for b in rows if b['id'] == c['beach_id']))}" for c in mine)
                   + f". All {lab} rip lines are on the rip currents page."))
    if side in JELLY_SIDES:
        qa.append((f"Do box jellyfish come to {the(short)}?",
                   "This side is one where they usually come in 8 to 12 days after a full moon. The dates are on the box jellyfish calendar page."))
    qa.append(map_qa(key, f"{short} beaches"))
    body = f"""<h1>{e(sname)} beaches today: surf, lifeguards and the hazard at each</h1>
<p class="lede">{len(rows)} beaches on {e(the(short))} in Ocean Safe's records: {e(names(rows))}. Each one links to its page with today's wave height, wind, lifeguard hours and any NWS surf advisory.</p>
<p class="upd">Updated {human(datetime.date.fromisoformat(TODAY))}</p>
<div class="legend"><span><span class="sw" style="background:#0f4c5c"></span> Beach page</span><span><span class="sw a"></span> Carries a hazard warning in the app</span></div>
<div class="grp">{items}</div>
{seas}
{map_list(key, rows, top=(f"All {sname} beaches: conditions today", "show=all&amp;side=" + SIDE_KEY[key][side]))}
{faq_block(qa)}
<div class="grp"><h2>Where this comes from</h2><ul class="list">
<li>Season lines: <a href="{S.STATE_SEASONS}" rel="noopener">Hawaiʻi's Surf Seasons</a>, State of Hawaiʻi. Advisory sizes: <a href="{S.NWS_SURF}" rel="noopener">NWS Honolulu</a>.</li>
<li>Lifeguard towers and hours: the State of Hawaiʻi <a href="{T.STATE_LIST}" rel="noopener">list of lifeguarded beaches</a> and the county.</li>
<li>Which side a beach is on, the way it faces, reefs and hazards: Ocean Safe's own beach records.</li>
</ul></div>"""
    title = f"{short} beaches today{'' if lab in short else ', ' + lab}: surf, lifeguards and hazards by beach | Ocean Safe"
    if short in ("Kona", "Kohala Coast", "Hilo and Puna", "Kaʻū"):
        title = f"{short} beaches today, Big Island: surf, lifeguards and hazards by beach | Ocean Safe"
    desc = (f"{len(rows)} {short} beaches with today's surf one tap away, lifeguard hours, the hazard at each, the State's winter "
            f"and summer lines and the NWS surf advisory size.")
    return url, rows, shell(key, title, desc, url, f"{sname} beaches",
                            ld_for(f"{sname} beaches", url, lab, rows, qa, key, short), style, short, body)


# ── snorkel conditions today ────────────────────────────────────────────────
SNORK = re.compile(r"snorkel|reef|visib|turtle|coral|\bfish\b|entry|entries", re.I)
HUB_ROW = re.compile(r'<tr><td[^>]*><a href="([^"]+)">[^<]*</a></td><td[^>]*>([\d.]+) ft</td><td[^>]*>([\d.]*)(?: ft)?</td><td[^>]*>(\d+) mph</td></tr>')
HUB_AT = re.compile(r"Model readings from Open-Meteo at ([^<]*?), (?:written once a day|rewritten a few times a day)")
HUB_ALERT = re.compile(r">(National Weather Service alerts naming [^<]*)<")
SNORKEL_NAME = {"kauai": ("Kauaʻi", "Kauai", "the north, south and east shores"), "maui": ("Maui", "Maui", "Kāʻanapali, Kīhei and Wailea"),
                "oahu": ("Oʻahu", "Oahu", "Hanauma Bay, the North Shore and Waikīkī"),
                "big-island": ("Big Island", "Big Island", "Kona, Kohala and Hilo")}
SNORKEL_JS = """(function(){var R=%s;var q=function(k){return R.map(function(r){return r[k]}).join(',')};
var a='latitude='+q(1)+'&longitude='+q(2)+'&timezone=Pacific%%2FHonolulu&forecast_days=1';
Promise.all([fetch('https://api.open-meteo.com/v1/forecast?'+a+'&current=wind_speed_10m&wind_speed_unit=mph').then(function(r){return r.json()}),
fetch('https://marine-api.open-meteo.com/v1/marine?'+a+'&current=wave_height&daily=wave_height_max&length_unit=imperial').then(function(r){return r.json()})])
.then(function(d){var f=[].concat(d[0]),m=[].concat(d[1]);if(f.length!==R.length||m.length!==R.length)return;var tb=document.getElementById('snk'),n=0;
R.forEach(function(r,i){var w=m[i].current&&m[i].current.wave_height,v=f[i].current&&f[i].current.wind_speed_10m,x=m[i].daily&&m[i].daily.wave_height_max&&m[i].daily.wave_height_max[0];
if(w==null||v==null)return;var t=document.getElementById('s-'+r[0]);if(!t)return;var c=t.children;c[1].textContent=w.toFixed(1)+' ft';c[2].textContent=x==null?'n/a':x.toFixed(1)+' ft';c[3].textContent=Math.round(v)+' mph';t.dataset.w=w;n++});
if(!n)return;[].slice.call(tb.children).sort(function(p,q){return (p.dataset.w||99)-(q.dataset.w||99)}).forEach(function(t){tb.appendChild(t)});
var z=f[0].current.time.split('T')[1].split(':'),h=+z[0];document.getElementById('snk-at').textContent='Live model reading, '+((h+11)%%12+1)+':'+z[1]+(h<12?' AM':' PM')+' HST today'}).catch(function(){})})();"""


def hub_readings(key):
    """{page path: (wave, day high, wind)}, the time they were read, and any NWS alert line, from the today hub."""
    h = (ROOT / S.ISLANDS[key]["hub"].strip("/") / "index.html").read_text(encoding="utf-8")
    at, alert = HUB_AT.search(h), HUB_ALERT.search(h)
    return ({m[0]: (float(m[1]), float(m[2]) if m[2] else None, int(m[3])) for m in HUB_ROW.findall(h)},
            at.group(1) if at else "", T.html.unescape(alert.group(1)) if alert else "")


def snorkel_page(key, beaches, style):
    isl = S.ISLANDS[key]
    lab, ascii_name, spots = SNORKEL_NAME[key]
    island = isl["label"]
    slug = f"{key}-snorkel-conditions-today"
    url = f"{SITE}/{key}/beaches/{slug}"
    rows = [b for b in beaches if "snorkel" in b.get("intents", [])]
    got, at, alert = hub_readings(key)
    rd = {b["id"]: got.get(isl["page"](b["id"])) for b in rows}
    rows.sort(key=lambda b: (rd[b["id"]] is None, rd[b["id"]][0] if rd[b["id"]] else 0, S.nm(b)))
    have = [b for b in rows if rd[b["id"]]]
    guarded = [b for b in rows if T.guarded(b)]
    if have:
        lo, hi = have[0], have[-1]
        winds = [rd[b["id"]][2] for b in have]
        by_side = {}
        for b in have: by_side.setdefault(b["r"], []).append(rd[b["id"]][0])
        side_line = "; ".join(f"{SIDES[key][s][0].split(',')[0]} {min(v):.1f} to {max(v):.1f} ft" if max(v) - min(v) >= .1
                              else f"{SIDES[key][s][0].split(',')[0]} {v[0]:.1f} ft"
                              for s, v in sorted(by_side.items(), key=lambda x: sum(x[1]) / len(x[1])))
        now = (f"At {at}, model wave heights at {len(have)} {lab} snorkel beaches ran from {rd[lo['id']][0]:.1f} ft at {S.nm(lo)} "
               f"to {rd[hi['id']][0]:.1f} ft at {S.nm(hi)}, with wind from {min(winds)} to {max(winds)} mph. By side: {side_line}.")
    else:
        now = f"This morning's readings for {lab} have not come in yet. The table fills in when the live feed answers."

    def cell(v, u): return "n/a" if v is None else f"{v:.1f} {u}" if u == "ft" else f"{v} {u}"
    trs = ""
    for b in rows:
        r = rd[b["id"]] or (None, None, None)
        trs += (f'<tr id="s-{b["id"]}"{"" if r[0] is None else f" data-w={r[0]}"}><td><a href="{isl["page"](b["id"])}">{e(S.nm(b))}</a>'
                f'<br><small>{e(T.clean(b["r"]))}{", lifeguard tower" if T.guarded(b) else ""}{", hazard warning" if b.get("warning_only") else ""}</small></td>'
                f'<td>{cell(r[0], "ft")}</td><td>{cell(r[1], "ft")}</td><td>{cell(r[2], "mph")}</td></tr>')

    def note(b):
        text = plain(b.get("tip")) + " " + plain(b.get("danger"))
        out = " ".join(x for x in T.SENT.split(text) if SNORK.search(x)) or text
        return T.end(T.sentences(out.strip(), 230)) if out.strip() else ""
    cards = ""
    for s, (sname, sslug) in SIDES[key].items():
        here = [b for b in rows if b["r"] == s]
        if not here: continue
        cards += (f'<div class="grp"><h2>{e(sname)}</h2>' + "".join(row(key, b, note(b)) for b in here)
                  + f'<p class="note">Surf season lines and advisory sizes for this side: <a href="/{key}/beaches/{sslug}">{e(sname)} beaches</a>.</p></div>')
    clear = ("Ocean Safe does not measure water clarity, so this page does not say how clear the water is. What stirs it up is on the page: "
             "waves lift sand off the bottom, wind chops the surface, and rain sends brown runoff out of streams. "
             "Look at the water from the sand before you gear up, and stay out if it is brown.")
    qa = [(f"What are the snorkel conditions on {lab} today?", now + (f" {alert}" if alert else "") + " These are model readings, not a verdict on any beach."),
          (f"Which {lab} snorkel beach has the lowest waves today?",
           (f"In that reading, {names(have[:3])} had the lowest model wave heights. Low waves are one number: currents, entries and lifeguards differ, "
            "so open the beach's page and read its hazard line first." if have else "The table on this page sorts by wave height as soon as the readings arrive.")),
          (f"How clear is the water on {lab} today?", clear),
          (f"Which {lab} snorkel beaches have lifeguards?",
           (f"{len(guarded)} of the {len(rows)} here: {names(guarded)}. Hours are on each row." if guarded else f"None of the {len(rows)} here has a tower in Ocean Safe's records.")),
          map_qa(key, f"{lab} snorkel conditions")]
    safety = next((f"/{p}" for p in (f"{key}/guide/{key}-snorkel-safety-where-people-get-in-trouble",) if (ROOT / f"{p}.html").exists()), "")
    body = f"""<h1>{e(lab)} snorkel conditions today: waves and wind at {len(rows)} beaches</h1>
<p class="lede">{e(now)}</p>
{f'<p class="lede">{e(alert)}</p>' if alert else ''}
<p class="upd" id="snk-at">{e('Read at ' + at if at else 'Updated ' + human(datetime.date.fromisoformat(TODAY)))}</p>
<div class="grp"><h2>Waves and wind today, lowest waves first</h2>
<table class="rd snk"><thead><tr><th>Snorkel beach</th><th>Waves</th><th>Day high</th><th>Wind</th></tr></thead><tbody id="snk">{trs}</tbody></table>
<p class="note">Model readings from <a href="https://open-meteo.com/" rel="noopener">Open-Meteo</a> for the water off each beach. A reef can break waves down before they reach the sand, and surge can still run through a channel. The order is by wave height only. It is not a ranking and not a safety verdict.</p></div>
<div class="grp"><h2>Is the water clear?</h2><p class="note">{e(clear)}</p></div>
{cards}
<div class="grp"><h2>Before you get in</h2><ul class="list">
<li>Check for a High Surf Advisory from the <a href="{T.NWS}" rel="noopener">National Weather Service Honolulu</a>.</li>
<li>Go with a buddy, stay close to shore, and pick your way out before you go in.</li>
<li>Ask the lifeguard where to enter if there is a tower.{f' <a href="{safety}">Where snorkelers get in trouble on {e(lab)}</a>.' if safety else ''}</li>
<li>Do not stand on or touch coral, and give turtles room.</li></ul></div>
{map_list(key, rows, top=(f"{island} map with the snorkel filter on", "show=snorkel"))}
{faq_block(qa)}
<script>{SNORKEL_JS % json.dumps([[b["id"], b["lat"], b["lon"]] for b in rows])}</script>"""
    title = f"{lab} Snorkel Conditions Today: Waves and Wind at {len(rows)} Beaches"
    lead = (f"{at.split(', ', 1)[1].rsplit(',', 1)[0] if ', ' in at else 'Today'}: waves {rd[have[0]['id']][0]:.1f} to {rd[have[-1]['id']][0]:.1f} ft, wind "
            f"{min(winds)} to {max(winds)} mph. " if have else "")
    desc = lead + f"{ascii_name} snorkel conditions today for {spots}: live waves and wind, lifeguard hours and the hazard at each. Readings, not a verdict."
    ld = ld_for(f"{lab} snorkel conditions today", url, island, rows, qa, key, "Snorkel conditions today")
    return url, rows, shell(key, title, desc, url, f"{lab} snorkel conditions today", ld, style, "Snorkel conditions today", body)


def hub(key, made, style):
    lab = S.ISLANDS[key]["label"]
    url = f"{SITE}/{key}/beaches/"
    rows = "".join(f'<a class="row" href="{h}"><span class="rdot rn"></span><span class="rmain"><span class="rnm">{e(t)}</span>'
                   f'<span class="rd">{n} beaches</span></span><span class="rarrow">→</span></a>' for t, h, n in made)
    ld = json.dumps({"@context": "https://schema.org", "@type": "CollectionPage", "name": f"{lab} beaches by shore", "url": url,
                     "dateModified": TODAY, "isPartOf": {"@type": "WebSite", "name": "Ocean Safe", "url": SITE + "/"}}, ensure_ascii=False)
    body = f"""<h1>{e(lab)} beaches by shore: rip currents, box jellyfish and each side of the island</h1>
<p class="lede">Each page groups {e(lab)} beaches by a side of the island or a hazard. Every row links to the beach's page with today's conditions.</p>
<p class="upd">Updated {human(datetime.date.fromisoformat(TODAY))}</p>
<div class="grp">{rows}</div>"""
    return shell(key, f"{lab} beaches by shore: rip currents, box jellyfish, each side | Ocean Safe",
                 f"{lab} beaches by side of the island, plus rip currents and the box jellyfish calendar, each with lifeguard hours and today's conditions.",
                 url, f"{lab} beaches by shore", ld, style, "All", body)


# ── links from the island's beaches today page ──────────────────────────────
MARK = re.compile(r'<p class="shore-links".*?</p>', re.S)


def hub_links(key):
    isl = S.ISLANDS[key]
    p = ROOT / isl["hub"].strip("/") / "index.html"
    h = p.read_text(encoding="utf-8")
    # Maui and Oʻahu hubs also point at their dangerous beaches page and guides, when those exist.
    more = []
    if key in ("maui", "oahu"):
        if (ROOT / key / "today" / "dangerous-beaches.html").exists():
            more.append((f"{isl['label']} beaches to watch from shore", f"/{key}/today/dangerous-beaches"))
        if (ROOT / key / "guide" / "index.html").exists():
            more.append((f"{isl['label']} guides: weather, surf season, driving times, reservations", f"/{key}/guide/"))
        if (ROOT / f"{key}-travel-guide.html").exists():
            more.append((f"{isl['label']} travel guide", f"/{key}-travel-guide"))
    # Every island with food lists gets a link to them.
    root = isl["hub"].strip("/").split("/")[0]
    if root != "today" and (ROOT / root / "food" / "index.html").exists():
        more.append((f"Where to eat on {isl['label']}", f"/{root}/food/"))
    if root != "today" and (ROOT / root / "near" / "index.html").exists():
        more.append((f"{isl['label']} by town, resort and airport", f"/{root}/near/"))
    if root == "today":          # Kauaʻi: the hub is /today/, the rest of its pages sit elsewhere
        more += [(t, u) for t, u, f in (("Kauaʻi by town, resort and airport", "/kauai/near/", "kauai/near/index.html"),
                                        ("Where to stay on Kauaʻi", "/guide/where-to-stay-on-kauai", "guide/where-to-stay-on-kauai.html"))
                 if (ROOT / f).exists()]
    line = ('<p class="shore-links" style="margin-top:8px">By shore: '
            + " &middot; ".join(f'<a href="{u}">{e(t)}</a>' for t, u in more + links(key))
            + ' &middot; <a href="/hawaii/">All four islands: lifeguarded beaches, calm side in winter, check before you go</a></p>')
    new = MARK.sub(lambda _: line, h, count=1) if MARK.search(h) else h.replace("</footer>", line + "</footer>", 1)
    if "</footer>" not in h: sys.exit(f"{p}: no footer to add the shore links to")
    return p, new


EXTRA_STYLE = S.EXTRA_STYLE + (".upd{font-size:13px;font-weight:600;color:#0f4c5c;margin-top:8px}"
                               ".rd.hz{display:block;color:#92400e;margin-top:3px}"
                               "table.rd{display:table}"
                               ".snk td{vertical-align:top}.snk td:nth-child(n+2),.snk th:nth-child(n+2){white-space:nowrap;font-variant-numeric:tabular-nums}.snk small{color:#6b7280}\n")


def build():
    style = T.hub_style() + EXTRA_STYLE
    chans_all = json.loads(CHANNELS.read_text(encoding="utf-8"))["channels"]
    pages, urls, hubs = {}, [], {}
    for key in SIDES:
        beaches = [b for b in S.beaches_for(key) if isinstance(b.get("lat"), (int, float)) and has_page(key, b)]
        unknown = {b["r"] for b in beaches} - set(SIDES[key])
        if unknown: sys.exit(f"{key}: side not named in SIDES: {unknown}")
        chans = [c for c in chans_all if c["island"] == DATA_KEY[key] and any(b["id"] == c["beach_id"] for b in beaches)]
        made = []
        url, rows, h = snorkel_page(key, beaches, style)
        pages[url[len(SITE) + 1:] + ".html"] = h; urls.append(url); made.append((f"{S.ISLANDS[key]['label']} snorkel conditions today", url[len(SITE):], len(rows)))
        url, rows, h = rip_page(key, beaches, chans, style)
        pages[url[len(SITE) + 1:] + ".html"] = h; urls.append(url); made.append((f"{S.ISLANDS[key]['label']} rip currents", url[len(SITE):], len(rows)))
        url, rows, h = jelly_page(key, beaches, style)
        pages[url[len(SITE) + 1:] + ".html"] = h; urls.append(url); made.append((f"Box jellyfish calendar, {S.ISLANDS[key]['label']}", url[len(SITE):], len(rows)))
        for side in SIDES[key]:
            url, rows, h = side_page(key, side, beaches, chans, style)
            if not rows: sys.exit(f"{key}/{side}: no beaches")
            pages[url[len(SITE) + 1:] + ".html"] = h; urls.append(url); made.append((f"{SIDES[key][side][0]} beaches", url[len(SITE):], len(rows)))
        pages[f"{key}/beaches/index.html"] = hub(key, made, style)
        urls.append(f"{SITE}/{key}/beaches/")
        hubs[key] = hub_links(key)
    return pages, urls, hubs


def ics_only():
    """Write the four calendar files and put the link on the calendar pages already on disk,
    without rebuilding every shore page."""
    build()
    for key, text in ICS.items():
        ics_path(key).write_bytes(text.encode("utf-8"))
        page = ROOT / key / "beaches" / f"box-jellyfish-calendar-{key}.html"
        h = page.read_text(encoding="utf-8")
        link = ICS_LINK.format(href=f"/{key}/beaches/box-jellyfish-calendar-{key}.ics")
        if link not in h:
            h2 = h.replace("</table>\n<p class=\"note\">A moon pattern", "</table>\n" + link + "\n<p class=\"note\">A moon pattern", 1)
            if h2 == h:
                sys.exit(f"{page}: table not found")
            page.write_text(h2, encoding="utf-8")
        print(f"{ics_path(key).relative_to(ROOT)}: {text.count('BEGIN:VEVENT')} windows")


def main():
    if "--ics-only" in sys.argv:
        return ics_only()
    write = "--check" not in sys.argv
    pages, urls, hubs = build()
    for p, h in pages.items():
        T.check(p, h)
    if write:
        for p, h in pages.items():
            (ROOT / p).parent.mkdir(parents=True, exist_ok=True)
            T.write_page(ROOT / p, h)
        for key, text in ICS.items():
            ics_path(key).write_bytes(text.encode("utf-8"))
        for p, h in hubs.values():
            p.write_text(h, encoding="utf-8")
        added = T.update_sitemap(urls)
        print(f"built {len(pages)} shore pages; {added} new sitemap entries")
    else:
        print(f"check passed: {len(pages)} shore pages")


if __name__ == "__main__":
    main()
