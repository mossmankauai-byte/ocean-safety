#!/usr/bin/env python3
"""Statewide pages: one page that covers all four islands for the questions visitors ask about Hawaiʻi as a whole.

Pages at /hawaii/<slug>, plus a hub at /hawaii/. They exist because ChatGPT's searches for
statewide questions ("where are the lifeguarded beaches in Hawaii", "which Hawaiian island
has the calmest beaches in January", "how do I check a beach before I go") never pulled an
OceanSafe page: every page we had was about one island. Read 19 Dec 2026, see
/mnt/project-files/seo-research/chatgpt-answer-teardown-2026-12-19.md in the project files.

How a page is made
  * Lifeguarded beaches: every beach whose record has a county lifeguard tower, on the four
    islands, grouped by island, with the hours from the record (B.lg) and a link to the beach page.
  * Calm side in winter: the State of Hawaiʻi surf seasons lines for each shore (S.SEASONS),
    quoted, then the beaches with a lifeguard tower on the side of each island with the smaller waves, each with the height of
    the sea off it in January (scripts/data/wave_months.json). That is the south shore on Kauaʻi, Maui and Oʻahu and the west
    facing Kohala Coast on Hawaiʻi Island: until Dec 28 2026 the page said the south side of every island, and Kaʻū, the
    south of Hawaiʻi Island, has 4 to 5 feet in January. It names a side of each island, never a "calmest island" verdict.
  * Check a beach before you go: the steps, each pointing at the official source that answers it.
  * Island vs island: six pages, one per pair. Counts come from the beach records, the weather table from
    the NOAA normals in scripts/data/climate_normals.json, the season lines from the State page, and the
    drive times and park facts from each island's guide pages. The "pick" lines are by trip, never a verdict on water.
  * Waterfalls, black sand and beginner surf on all four islands, from the activity, trail and beach records.
  * What the parks charge visitors: every state, county and federal place with a fee, from scripts/data/visitor_fees.json.
  * Waves by month: how high the sea stands off every beach, and in which months it is smallest and biggest, from
    scripts/data/wave_months.json (scripts/fetch_wave_months.py), in the words of scripts/wave_months.py. The same numbers
    for all twelve months go into the table file hawaii/waves-by-month.csv, written with the page.
  * Best time to visit: visitors on an average day and the price of a hotel night, every month on every island, from
    scripts/data/visitor_months.json. scripts/build_best_time.py writes the same numbers into the guide of each island. The page
    makes some statements about all four islands at once, and the build stops when one of them no longer holds.
  * Open on holidays: what sights, shops, buses and offices do on New Year's Day, Thanksgiving and Christmas Day, and the State and
    federal holidays of the year. The data and the words are in scripts/holiday_page.py. The daily job runs this one page too
    (--only=open-on-holidays), because it turns to the next of the three days by itself.
  * Box jellyfish calendar for the four islands: the windows after each full moon, on which day after it the warnings of the last
    years went up, first aid for a sting, and each island's own calendar. The words, the dates and the list of warnings are those of
    scripts/jellyfish.py. The whole list goes into the table file hawaii/box-jellyfish-signs.csv, written with the page. The daily job
    runs this one page (--only=box-jellyfish-calendar), because the next days change with the date.
  * Beach closures today, one page an island: what the counties and the State list as closed, read by hand into
    scripts/data/closures.json (scripts/closures.py), with the surf alerts and the State's water advisories in effect.
  * The same house rule check as every other page (T.check): no dashes, no counts, never "safe".

Usage:
    python3 scripts/build_hawaii_pages.py            # write pages and sitemap
    python3 scripts/build_hawaii_pages.py --check    # build in memory, write nothing
    python3 scripts/build_hawaii_pages.py --only=tide-times --only=index    # write only pages whose file name starts so

The tide pages print the next 30 days from scripts/data/tides.json (scripts/fetch_tides.py). Fetch again
and rebuild them before the file runs out; the build stops if it has.
"""
import csv
import io
import json
import pathlib
import re
import sys

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
import build_today_pages as T  # noqa: E402
import build_season_pages as S  # noqa: E402
import build_best_pages as B  # noqa: E402
import prerender_conditions as P  # noqa: E402
import build_month_weather as M  # noqa: E402
import wave_months as WM  # noqa: E402
import surf_schools as SS  # noqa: E402
import beach_access as BA  # noqa: E402
import closures as C  # noqa: E402
import build_trail_pages as TR  # noqa: E402
import build_best_time as BT  # noqa: E402
from title_fit import fit  # noqa: E402

ROOT, SITE, TODAY, e = T.ROOT, T.SITE, T.TODAY, T.e
ORDER = ("kauai", "maui", "oahu", "big-island")
NWS = "https://www.weather.gov/hfo/"
NWS_SURF = "https://www.weather.gov/hfo/SRF"
STATE = "https://oceansafety.hawaii.gov/"
DOH = "https://health.hawaii.gov/cwb/"
ISL = {k: S.ISLANDS[k] for k in ORDER}


def beaches(key):
    return [b for b in S.beaches_for(key) if isinstance(b.get("lat"), (int, float)) and B.has_page(key, b)]


def row(isl, b, extra="", hz=True, none=False):
    """one beach. none: name a beach without a lifeguard as one, for a page about getting in the water there"""
    bits = [T.clean(b["r"]), T.row_hours(B.lg(b))] if T.guarded(b) else [T.clean(b["r"])]
    if none and not T.guarded(b): bits.append(T.sentences(B.lg(b), 0).rstrip("."))
    if b.get("park_closed"):          # the agency that runs the park has closed it: say so, and claim no tower
        bits = [T.clean(b["r"]), f"Park closed until further notice ({P.shut_words(b)})"]
    if T.sheltered(b): bits.append("Reef or breakwater in front")
    line = f'<span class="rd">{e(" · ".join(x for x in bits if x))}</span>'
    if hz and B.warn(b): line += f'<span class="rd hz">Hazard warning: {e(B.hazard(b))}</span>'
    return (f'<a class="row" href="{isl["page"](b["id"])}"><span class="rdot {"ra" if B.warn(b) else "rn"}"></span>'
            f'<span class="rmain"><span class="rnm">{e(S.nm(b))}</span>{line}{extra}</span><span class="rarrow">→</span></a>')


def shell(slug, title, desc, h1, short, lede, body, qa, items, more=(), style=""):
    url = f"{SITE}/hawaii/{slug}" if slug else f"{SITE}/hawaii/"
    graph = [{"@type": "CollectionPage" if items else "WebPage", "name": h1, "url": url, "dateModified": TODAY,
              "isPartOf": {"@type": "WebSite", "name": "OceanSafe", "url": SITE + "/"},
              "about": {"@type": "Place", "name": "Hawaiʻi"}},
             {"@type": "BreadcrumbList", "itemListElement": [
                 {"@type": "ListItem", "position": 1, "name": "Home", "item": SITE + "/"},
                 {"@type": "ListItem", "position": 2, "name": "All four islands", "item": f"{SITE}/hawaii/"}]
              + ([{"@type": "ListItem", "position": 3, "name": h1, "item": url}] if slug else [])}]
    if items:
        graph.append({"@type": "ItemList", "itemListElement": [
            {"@type": "ListItem", "position": n + 1, "name": nm, "url": u} for n, (nm, u) in enumerate(items)]})
    if qa:
        graph.append({"@type": "FAQPage", "mainEntity": [
            {"@type": "Question", "name": q, "acceptedAnswer": {"@type": "Answer", "text": a}} for q, a in qa]})
    graph += more
    ld = {"@context": "https://schema.org", "@graph": graph}
    faq_html = ('<section class="faq grp"><h2>Questions visitors ask</h2><dl>'
                + "".join(f"<dt>{e(q)}</dt><dd>{e(a)}</dd>" for q, a in qa) + "</dl></section>") if qa else ""
    crumb = (f'<nav class="crumb"><a href="/">Home</a> &rsaquo; <a href="/hawaii/">All four islands</a> &rsaquo; {e(short)}</nav>'
             if slug else '<nav class="crumb"><a href="/">Home</a> &rsaquo; All four islands</nav>')
    others = " &middot; ".join(f'<a href="/hawaii/{s}">{e(t)}</a>' for s, t in PAGES if s != slug)
    return T.HEAD.format(title=e(title), desc=e(desc), url=url, og=e(h1), ld=json.dumps(ld, ensure_ascii=False),
                         style=STYLE + style, robots="") + f"""<body>
<div class="wrap">
<header class="top"><a href="/"><img class="logo" src="/icons/logo-128.webp" width="42" height="42" alt=""><span class="brand">OceanSafe<small>All four islands</small></span></a></header>
{crumb}
<h1>{e(h1)}</h1>
<p class="lede">{lede}</p>
<p class="upd">Updated {B.human(TODAY)}</p>
{body}
{faq_html}
<a class="cta" href="/">Open the free OceanSafe map →<small>Today's waves, wind, NWS alerts and lifeguard hours for beaches on Kauaʻi, Maui, Oʻahu and Hawaiʻi Island. No signup</small></a>
<footer>
<p><strong>OceanSafe</strong> is a free, no-login ocean guide for Hawaiʻi visitors. We describe conditions and patterns and don't certify any beach as safe. Always follow posted signs, county lifeguards, and <a href="{NWS}" rel="noopener">weather.gov</a>.</p>
<p style="margin-top:8px">More for all four islands: {others}</p>
<p style="margin-top:8px"><a href="/embed/">Free widget for your site</a> &middot; <a href="/assistant">Ask in ChatGPT or Claude</a> &middot; <a href="/rentals">Kauaʻi gear rentals</a> &middot; <a href="/hi/">हिन्दी</a> &middot; <a href="/press">Press</a></p>
</footer>
</div>
</body>
</html>
"""


def left_out(shut):
    """A note for the beaches left off a list because the agency that runs the park has closed it. '' when there are none."""
    if not shut:
        return ""
    said = "; ".join(f"{S.nm(b)} ({P.shut_words(b)})" for b in shut)
    return f'<p class="note">Left out while the park is closed until further notice: {e(said)}.</p>'


# ── lifeguarded beaches ─────────────────────────────────────────────────────
def lifeguards(data):
    body, items, counts = "", [], []
    for key in ORDER:
        isl = ISL[key]
        rows = sorted([b for b in data[key] if T.guarded(b) and not b.get("park_closed")], key=lambda b: (not B.full(b), b["r"], S.nm(b)))
        counts.append(f"{isl['label']} {len(rows)}")
        items += [(f"{S.nm(b)}, {isl['label']}", f"{SITE}{isl['page'](b['id'])}") for b in rows]
        agency = B.AGENCY[key]
        src = f'<a href="{agency[1]}" rel="noopener">{e(agency[0])}</a>' if agency[1] else e(agency[0])
        body += (f'<div class="grp"><h2>{e(isl["label"])}: {len(rows)} beaches with a lifeguard tower</h2>'
                 f'<p class="note">{e(B.hours_summary(rows))} Towers are run by {src}. '
                 f'<a href="/?island={isl["app"]}">Open {e(isl["label"])} on the live map</a> &middot; '
                 f'<a href="/{key}/best/{key}-beaches-with-lifeguards">{e(isl["label"])} list on its own</a> &middot; '
                 f'<a href="/{key}/beach-map">{e(isl["label"])} beach map to print</a></p>'
                 + "".join(row(isl, b) for b in rows)
                 + left_out([b for b in data[key] if T.guarded(b) and b.get("park_closed")])
                 + (f'<p class="note">{e(T.tower_shut(data[key]))}</p>' if T.tower_shut(data[key]) else "") + "</div>")
    n = len(items)
    some = {k: B.names([b for b in data[k] if b.get("lg") == "seasonal_active" and re.search(r"\bonly\b", T.lg_text(b), re.I)]) for k in ("big-island", "oahu")}
    qa = [("Where are the lifeguarded beaches in Hawaiʻi?",
           f"OceanSafe's records list {n} beaches with a county lifeguard tower across the four islands: {', '.join(counts)}. "
           "Every one is on this page, grouped by island, with the hours from the record and a link to today's conditions."),
          ("Who runs the lifeguard towers?",
           "Each county runs its own: the Kauaʻi Ocean Safety Bureau, Maui County Ocean Safety, the City and County of Honolulu "
           "Ocean Safety on Oʻahu, and Hawaiʻi County Ocean Safety. The State of Hawaiʻi keeps one list of lifeguarded beaches for all of them."),
          ("What are the usual lifeguard hours?",
           "Most towers on Kauaʻi, Maui and Oʻahu list hours close to 8am to 6pm or 6:30pm, every day. On Hawaiʻi Island most list 9:30am to 4:45pm. "
           f"Some have days without a lifeguard: {some['big-island']} on Hawaiʻi Island, and {some['oahu']} on Oʻahu. "
           "The days and hours of each beach are on its row above. They can change, so check the tower when you arrive."),
          ("Is there a map of lifeguarded beaches in Hawaiʻi?",
           "Yes. The free OceanSafe map at oceansafety.app shows each beach with its lifeguard hours and today's waves and wind. "
           "Each beach page above has a link that opens that beach on the map. "
           "To print, there is one sheet for each island with the lifeguard towers marked, such as oceansafety.app/oahu/beach-map .")]
    lede = (f"{n} beaches on Kauaʻi, Maui, Oʻahu and Hawaiʻi Island have a county lifeguard tower in OceanSafe's records "
            f"({e(', '.join(counts))}). Each row has the tower hours and links to that beach's page with today's waves, wind and NWS alerts.")
    body = ('<p class="note">The State of Hawaiʻi keeps the official <a href="' + T.STATE_LIST + '" rel="noopener">list of lifeguarded beaches</a>. '
            'This page follows OceanSafe\'s beach records. Where that list and a county\'s own pages differ, as they do on Hawaiʻi Island, the records go by the county.</p>'
            '<div class="legend"><span><span class="sw" style="background:#0f4c5c"></span> Beach page</span>'
            '<span><span class="sw a"></span> Carries a hazard warning in the app</span></div>' + body)
    return shell("lifeguarded-beaches", "Lifeguarded beaches in Hawaiʻi: every tower on Kauaʻi, Maui, Oʻahu and Hawaiʻi Island | OceanSafe",
                 f"All {n} Hawaiʻi beaches with a county lifeguard tower, on all four islands, with the hours for each and today's conditions one tap away.",
                 "Lifeguarded beaches in Hawaiʻi, all four islands", "Lifeguarded beaches", lede, body, qa, items), n


# ── the calm side in winter ─────────────────────────────────────────────────
def january(isl, b):
    """how high the sea stands off a beach in January, as a line for its row"""
    r = WM.at(isl["app"], b["id"])
    return "" if not r else (f'<span class="rd">Typical day in January: {WM.num(r["typical"][0])} ft half a mile out, one day in ten over '
                             f'{WM.num(r["one_in_ten"][0])} ft</span>')


def calm_side(data):
    W = S.SEASONS["winter"]["lines"]
    on = lambda key, side, m=0: WM.on_side(key, side, [m])                                                                    # noqa: E731
    quote = "".join(f'<blockquote class="q">{e(S.SHORE_LABEL[s])}: {e(W[s])}<cite>Hawaiʻi Ocean Safety, State of Hawaiʻi</cite></blockquote>'
                    for s in ("north", "west", "east", "south"))
    body, items, per = "", [], []
    for key in ORDER:
        isl = ISL[key]
        rows = sorted([b for b in data[key] if S.shore(b) == "south" and T.guarded(b) and T.in_water(b) and not b.get("park_closed")],
                      key=lambda b: (not B.full(b), not T.sheltered(b), S.nm(b)))
        if not rows:
            # Hawaiʻi Island: the south facing Kaʻū coast has no tower, and its waves are not the smaller ones. Those of the west facing Kohala Coast are.
            rows = sorted([b for b in data[key] if b["r"] == "Kohala" and S.shore(b) == "west" and T.guarded(b) and T.in_water(b) and not b.get("park_closed")],
                          key=lambda b: (not T.sheltered(b), S.nm(b)))
            if not rows: continue
            items += [(f"{S.nm(b)}, {isl['label']}", f"{SITE}{isl['page'](b['id'])}") for b in rows]
            per.append((isl["label"], rows))
            body += (f'<div class="grp"><h2>{e(isl["label"])}: beaches with a lifeguard tower on the west facing Kohala Coast</h2>'
                     f'<p class="note">Here the south is not the side with the smaller waves: on a typical day in January the sea has {on("hawaii", "Kaʻū")} off the Kaʻū coast and '
                     f'{on("hawaii", "Kohala")} off the Kohala Coast. The State\'s winter line for west facing shores: "{e(W["west"])}" Read the NWS surf '
                     "forecast for the day.</p>"
                     + "".join(row(isl, b, january(isl, b)) for b in rows)
                     + f'<p class="note">More in <a href="/seasons/{key}-beaches-in-winter">{e(isl["label"])} beaches in winter</a>.</p></div>')
            continue
        per.append((isl["label"], rows))
        items += [(f"{S.nm(b)}, {isl['label']}", f"{SITE}{isl['page'](b['id'])}") for b in rows]
        body += (f'<div class="grp"><h2>{e(isl["label"])}: south facing beaches with a lifeguard tower</h2>'
                 + "".join(row(isl, b, january(isl, b)) for b in rows)
                 + left_out([b for b in data[key] if S.shore(b) == "south" and T.guarded(b) and not B.warn(b) and b.get("park_closed")])
                 + f'<p class="note">More in <a href="/seasons/{key}-beaches-in-winter">{e(isl["label"])} beaches in winter</a>.</p></div>')
    first = "; ".join(f"{lab}: {B.names(r[:3])}" for lab, r in per)
    warm = [round(M.sea(isl)[0]) for isl in json.loads(M.DATA.read_text(encoding="utf-8"))["islands"].values()]
    qa = [("Which Hawaiian island has the calmest beaches in January?",
           "It goes by the shore, not by the island: every island gets the big winter swell on its north facing shores. On a typical day in January the open water "
           f"half a mile out has {on('maui', 'South Maui')} in South Maui, {on('hawaii', 'Kohala')} on the Kohala Coast of Hawaiʻi Island, {on('oahu', 'South Shore')} on "
           f"the south shore of Oʻahu and {on('kauai', 'South Shore')} on the south shore of Kauaʻi. The north shores of Kauaʻi and Oʻahu have {on('kauai', 'North Shore')} "
           f"and {on('oahu', 'North Shore')}. Beaches with a lifeguard tower on the sides with the smaller waves include {first}."),
          ("Can you swim in Hawaiʻi in January?",
           f"Many people do. The ocean averages {min(warm)}°F to {max(warm)}°F around the islands then. What decides it is the beach and the day: north facing shores have "
           "their biggest waves in January, and a swell can wrap around to the other sides. Pick a beach with a lifeguard tower on the side with the smaller waves, "
           "and read its waves and alerts that morning."),
          ("Is the north shore rough in winter?",
           f"The State of Hawaiʻi's winter line for north facing shores, November through April, is \"{W['north']}\""),
          ("Do west facing beaches get big surf in winter?",
           f"Sometimes. The State's winter line for west facing shores is \"{W['west']}\" Read the NWS surf forecast for the day."),
          ("Does the calm side change in summer?",
           "On most islands. From May through October the State describes south facing shores as \"" + S.SEASONS["summer"]["lines"]["south"]
           + "\" and north facing shores as \"" + S.SEASONS["summer"]["lines"]["north"] + "\" On a typical day in July the open water has "
           f"{on('kauai', 'North Shore', 6)} on the north shore of Kauaʻi and {on('oahu', 'South Shore', 6)} on the south shore of Oʻahu. South Maui stays small, at "
           f"{on('maui', 'South Maui', 6)}."),
          ("Anything else to watch on south shores?",
           "Box jellyfish come in on some south and leeward shores about 8 to 12 days after each full moon. "
           "Each island has a calendar page with the dates.")]
    body = ('<div class="grp"><h2>What the State says about each shore in winter, November through April</h2>' + quote + "</div>" + body
            + '<div class="grp"><h2>Box jellyfish dates</h2><ul class="list">'
            + "".join(f'<li><a href="/{k}/beaches/box-jellyfish-calendar-{k}">Box jellyfish calendar, {e(ISL[k]["label"])}</a></li>'
                      for k in ORDER if (ROOT / f"{k}/beaches/box-jellyfish-calendar-{k}.html").exists()) + "</ul></div>")
    lede = ("In January the smallest waves in Hawaiʻi are off South Maui, West Maui from Olowalu to Kāʻanapali, the Kohala Coast of Hawaiʻi Island and Waikīkī. On "
            "Kauaʻi the south shore around Poʻipū has the smallest. North facing shores take the big winter swells. Here is what the State says about each shore, and "
            "the beaches with a lifeguard tower on the side of each island with the smaller waves, with the height of the sea on a typical day in January. The "
            f"heights are for the open water half a mile out, from the University of Hawaiʻi's wave model, {WM.years()}. All months: "
            f'<a href="{WM.PAGE}">{WM.PAGE_NAME}</a>.')
    return shell("calm-beaches-in-winter", "Calmest Hawaiʻi Beaches in January and Winter | OceanSafe",
                 "Which Hawaiian island has the calmest beaches in January? It goes by the shore: South Maui, the Kohala Coast, Waikīkī and Poʻipū, with wave heights.",
                 "Calmer beaches in January and winter, shore by shore", "Calm side in winter", lede, body, qa, items)


# ── waves by month ──────────────────────────────────────────────────────────
GLOSSARY = "https://forecast.weather.gov/glossary.php?word=wave+height"
WAVE_FILE = "hawaii/waves-by-month.csv"


def in_model(data):
    """[(island key, record, its waves), ...] for every beach with a page that is open and that the model has water for"""
    return [(key, b, r) for key in ORDER for b in data[key] if not b.get("park_closed") for r in [WM.at(ISL[key]["app"], b["id"])] if r]


def wave_cells(r):
    """the two cells of a beach: its small and its big months, or one wide cell where no month stands out"""
    line = lambda run, day, ten: f"{WM.short(run)}<br><strong>{WM.num(day)}</strong> / {WM.num(ten)} ft"                          # noqa: E731
    if WM.has_season(r):
        return f"<td>{line(*r['small'])}</td><td>{line(*r['big'])}</td>"
    low, high = WM.num(min(r["typical"])), WM.num(max(r["typical"]))
    w, s = WM.num(r["winter"][1]), WM.num(r["summer"][1])
    ten = f"{w} ft" if w == s else f"{w} ft Nov to Apr, {s} ft May to Oct"
    return f"<td colspan=\"2\">No month stands out<br><strong>{low if low == high else f'{low} to {high}'}</strong> / {ten}</td>"


def wave_list(key, rows):
    """every beach of an island by side, smallest waves of the big months first"""
    isl, out = ISL[key], ""
    for side, where in WM.SIDES[isl["app"]].items():
        some = sorted([(b, r) for k, b, r in rows if k == key and b["r"] == side], key=lambda x: (x[1]["big"][1], x[1]["big"][2], S.nm(x[0])))
        out += (f'<tr><th colspan="3">{e(WM.cap(where))}</th></tr>'
                + "".join(f'<tr><td><a href="{isl["page"](b["id"])}">{e(S.nm(b))}</a>'
                          + ('<br><span class="hz">Hazard beach</span>' if WM.flagged(b, isl["app"]) else "") + f"</td>{wave_cells(r)}</tr>" for b, r in some))
    return out


def waves_by_month(data):
    """When the waves are smallest and biggest at each beach of the four islands, and how high."""
    rows, d = in_model(data), WM.data()
    body = ('<div class="grp"><h2>How to read the heights</h2><p class="note">Each height is for the open water about half a mile off the beach, not for the '
            f'sand. It is the significant wave height: the average of the highest third of the waves (<a href="{GLOSSARY}" rel="noopener">National Weather '
            "Service</a>). Single waves can be close to twice as high. A typical day is the middle one of all the days read in those months, and one day in "
            "ten goes over the second height.</p>"
            '<p class="note">At the beach itself a long swell can break higher than it stands out there, and a reef, a bay or a breakwater can make the waves smaller. '
            "A small number is not an all clear: rip currents and shorebreak are there on small days too, and a big swell can come in any month. On the "
            "day, read the waves, the wind and the alerts on the page of the beach. At a hazard beach OceanSafe does not suggest getting in, in any month.</p></div>")
    for key in ORDER:
        isl = ISL[key]
        cfg = M.ISL[isl["app"]]
        surf = f"/{cfg['dir']}/{cfg['stem'].removesuffix('-in-')}-surf-season-when-each-shore-is-calm"
        gone = [b for b in data[key] if b.get("park_closed")]
        name = f"{isl['label']} (Big Island)" if key == "big-island" else isl["label"]
        body += (f'<div class="grp"><h2>{e(name)} waves by month</h2><p>{e(WM.year_line(isl["app"]))}</p>{M.wave_year_table(isl["app"])}'
                 + (f'<p class="note">{e(WM.also(isl["app"]))}</p>' if WM.also(isl["app"]) else "")
                 + f'<h3 style="margin:18px 0 6px">Every beach on {e(isl["label"])}: when the waves are smallest and biggest</h3>'
                 '<p class="note">The months, then the height of a typical day / the height that one day in ten goes over.</p>'
                 '<table class="rd"><tbody style="vertical-align:top"><tr><th>Beach</th><th>Smallest waves</th><th>Biggest waves</th></tr>'
                 f"{wave_list(key, rows)}</tbody></table>{left_out(gone)}"
                 f'<p class="note">More: <a href="{surf}">{e(isl["label"])} surf season by shore</a> &middot; '
                 f'<a href="/seasons/{key}-beaches-in-winter">{e(isl["label"])} beaches in winter</a> &middot; '
                 f'<a href="/seasons/{key}-beaches-in-summer">in summer</a></p></div>')
    models = ", ".join(f'<a href="{d["source_url"][ISL[k]["app"]]}" rel="noopener">{e(ISL[k]["label"])}</a>' for k in ORDER)
    body += ('<div class="grp"><h2>Where the heights come from</h2><p class="note">They are worked out from the wave model that the University of Hawaiʻi runs for the '
             f"water around each island ({models}). We read it at noon in Hawaiʻi on two days in five, {WM.years()}, {d['days']:,} days in all, and took its points "
             "0.4 to 1.3 km off each beach, in the directions in which the coast looks at the open sea. It is a model, not a measurement. Earlier years are left out, "
             "because the model was changed in July 2019 and had much smaller waves on the trade wind shores before that. It has no water for a crater or a "
             "harbor, so Hanauma Bay and Kahului Harbor are missing.</p>"
             f'<p class="note">All twelve months for every beach, both heights, are in one table file: <a href="/{WAVE_FILE}">waves-by-month.csv</a>. You may '
             "use it. Please name the source: PacIOOS, University of Hawaiʻi, worked out by OceanSafe, with a link to this page.</p>"
             '<p class="note">The Pacific Islands Ocean Observing System (PacIOOS) is funded through the National Oceanic and Atmospheric Administration (NOAA) as a '
             "Regional Association within the U.S. Integrated Ocean Observing System (IOOS). PacIOOS is coordinated by the University of Hawaiʻi School of Ocean and "
             "Earth Science and Technology (SOEST). It gives the data out for free and says that they may contain inaccuracies.</p></div>")
    on = lambda key, side, m: WM.on_side(key, side, [m])                                                                      # noqa: E731
    waimea = WM.at("oahu", "waimea_bay")
    small = [(key, b) for key, b, r in rows if WM.step(max(r["typical"])) <= 2 and WM.step(max(r["one_in_ten"])) <= 3 and not WM.flagged(b, ISL[key]["app"])]
    qa = [("When is big wave season in Hawaiʻi?",
           "On the north shores, from about November to March. In the open water half a mile out, a typical day in January has "
           f"{on('kauai', 'North Shore', 0)} on the north shore of Kauaʻi, {on('oahu', 'North Shore', 0)} on the North Shore of Oʻahu and "
           f"{on('maui', 'North Shore', 0)} on the north shore of Maui. In July it has {on('kauai', 'North Shore', 6)}, {on('oahu', 'North Shore', 6)} and "
           f"{on('maui', 'North Shore', 6)}. The State's ocean safety guidance counts the winter season from November through April."),
          ("Which Hawaiian island has the smallest waves in January?",
           "It goes by the shore, not by the island. On a typical day in January the open water half a mile out has "
           f"{on('maui', 'South Maui', 0)} in South Maui, {on('hawaii', 'Kohala', 0)} on the Kohala Coast of Hawaiʻi Island, {on('oahu', 'South Shore', 0)} on the "
           f"south shore of Oʻahu and {on('kauai', 'South Shore', 0)} on the south shore of Kauaʻi, against {on('kauai', 'North Shore', 0)} on the north shore "
           f"of Kauaʻi and {on('oahu', 'North Shore', 0)} on the North Shore of Oʻahu."),
          ("Do the south shores have big waves in summer?",
           f"They have their bigger months then, but the difference is small. On the south shore of Oʻahu a typical day has {on('oahu', 'South Shore', 6)} in July and "
           f"{on('oahu', 'South Shore', 0)} in January, and on the south shore of Kauaʻi {on('kauai', 'South Shore', 6)} and {on('kauai', 'South Shore', 0)}. A south swell "
           "can still come up to High Surf Advisory height, so read the alert for the day."),
          ("How big are the waves on the North Shore of Oʻahu?",
           f"In the open water half a mile off Waimea Bay, a typical day has {WM.about(waimea['typical'][0])} in January and {WM.about(waimea['typical'][6])} in July. One "
           f"day in ten goes over {WM.feet(waimea['one_in_ten'][0])} in January. A long winter swell breaks higher at the beach than it stands out there."),
          ("Which beaches have small waves all year?",
           f"Off {len(small)} of the beaches on this page a typical day has 2 feet or less in every month, and one day in ten goes over 3 feet at most: "
           + "; ".join(f"{ISL[key]['label']}: {', '.join(S.nm(b) for k, b in small if k == key)}" for key in ORDER if any(k == key for k, _ in small))
           + ". Small waves are not the only thing to check: read the page of the beach for its currents, its bottom and its lifeguard hours.")]
    lede = (f"In which months are the waves small, and in which are they big? Here is the answer for {len(rows)} beaches on Kauaʻi, Maui, Oʻahu and Hawaiʻi Island, in feet, "
            f"from the University of Hawaiʻi's wave model for {WM.years()}. On the north shores the big months are November to March. In South Maui and on the "
            "Kohala Coast the waves are small for most of the year.")
    title = "Hawaiʻi Waves by Month: Wave Heights Beach by Beach | OceanSafe"
    h1 = "Hawaiʻi waves by month, beach by beach"
    what = (f"How high the sea stands off {len(rows)} beaches on Kauaʻi, Maui, Oʻahu and Hawaiʻi Island in each month of the year, in feet of significant wave height: the "
            f"height of a typical day and the height that one day in ten goes over. Worked out from the PacIOOS nearshore wave models, {WM.years()}.")
    ends = [f for f in (min, max)]
    lat, lon = ([f(b[c] for _, b, _ in rows) for f in ends] for c in ("lat", "lon"))
    dataset = {"@type": "Dataset", "name": "Wave heights by month off the beaches of Hawaiʻi", "description": what, "url": SITE + WM.PAGE, "isAccessibleForFree": True,
               "creator": {"@type": "Organization", "name": "OceanSafe", "url": SITE + "/"}, "dateModified": TODAY,
               "isBasedOn": [d["source_url"][ISL[k]["app"]] for k in ORDER], "creditText": "PacIOOS, University of Hawaiʻi, worked out by OceanSafe",
               "temporalCoverage": f"{d['from']}/{d['to']}",
               "spatialCoverage": {"@type": "Place", "name": "Hawaiʻi", "geo": {"@type": "GeoShape", "box": f"{lat[0]:.2f} {lon[0]:.2f} {lat[1]:.2f} {lon[1]:.2f}"}},
               "measurementTechnique": "SWAN nearshore wave model on a grid of about 500 meters, read at noon in Hawaiʻi on two days in five",
               "variableMeasured": [{"@type": "PropertyValue", "name": f"Significant wave height, {n}", "unitText": "feet"}
                                    for n in ("typical day of the month (median)", "height that one day in ten goes over (90th percentile)")],
               "distribution": [{"@type": "DataDownload", "encodingFormat": "text/csv", "contentUrl": f"{SITE}/{WAVE_FILE}"}]}
    return shell(WM.PAGE.rsplit("/", 1)[1], title,
                 f"In which months the waves are smallest and biggest at {len(rows)} beaches on Kauaʻi, Maui, Oʻahu and Hawaiʻi Island, and how high they run on a typical day.",
                 h1, "Waves by month", lede, body, qa, [], [dataset])


def wave_file(data):
    """the table file: one row for each beach, feet, twelve typical days and twelve heights that one day in ten goes over"""
    out = io.StringIO()
    w = csv.writer(out, lineterminator="\n")
    w.writerow(["island", "side", "beach", "latitude", "longitude", *(f"{k}_{m[:3].lower()}_ft" for k in ("typical_day", "one_day_in_ten_over") for m in WM.MONTHS), "page"])
    for key, b, r in in_model(data):
        w.writerow([ISL[key]["label"], T.clean(b["r"]), S.nm(b), b["lat"], b["lon"], *r["typical"], *r["one_in_ten"], SITE + ISL[key]["page"](b["id"])])
    return out.getvalue()


# ── best time to visit ──────────────────────────────────────────────────────
WHALES = "https://hawaiihumpbackwhale.noaa.gov/about/about.html"
STORMS = "https://www.nhc.noaa.gov/cphc/"
DATA_BOOK = "https://files.hawaii.gov/dbedt/economic/databook/db2022/section05.pdf"
LAND = {"kauai": 552, "maui": 727, "oahu": 597, "big-island": 4028}      # square miles, State of Hawaiʻi Data Book, "Land area by island"


def wetter_in_winter():
    """(how many of our weather stations get more rain from November to March than from May to September, how many there are, the others by name)"""
    islands = json.loads(M.DATA.read_text(encoding="utf-8"))["islands"]
    read = [a for k in ORDER for a in islands[ISL[k]["app"]]["areas"] if a["prcp"]]
    other = [a["label"] for a in read if sum(a["prcp"][m] for m in (10, 11, 0, 1, 2)) <= sum(a["prcp"][4:9])]
    return len(read) - len(other), len(read), other


def best_time():
    """Visitors on an average day and the price of a hotel night, every month on every island (scripts/data/visitor_months.json)."""
    D, y = BT.DATA, BT.DATA["year"]
    app, name = {k: ISL[k]["app"] for k in ORDER}, {k: ISL[k]["label"] for k in ORDER}
    isl = {k: D["islands"][app[k]] for k in ORDER}
    crowd, price = {k: BT.crowds(app[k])[0] for k in ORDER}, {k: BT.prices(app[k])[0] for k in ORDER}      # from the lowest up
    state = BT.ranked(D["state"]["per_day"], lambda v: round(v, -3))
    quiet = state[0][1][0]
    fewest = min(ORDER, key=lambda k: sum(isl[k]["per_day"]))
    low, top = (f(ORDER, key=lambda k: sum(isl[k]["hotel_usd"])) for f in (min, max))
    # What the page says of all four islands at once has to be true of each of them, and what it says of every month of each month.
    first_in = lambda k, field, f: all(f(ORDER, key=lambda i: isl[i][field][m]) == k for m in range(12))                # noqa: E731
    if not (all(quiet in price[k][0][1] and price[k][-1][1] == ["December"] and crowd[k][0][1][0] in ("September", "October") for k in ORDER)
            and first_in(fewest, "per_day", min) and first_in(low, "hotel_usd", min) and first_in(top, "hotel_usd", max)):
        raise ValueError("best time to visit Hawaiʻi: a sentence about all islands or all months no longer holds, read best_time() again")
    guide = lambda k: "/" + BT.GUIDES[app[k]]["file"][:-5]                                                               # noqa: E731
    th = lambda t: f"<th {M.YTH}>{t}</th>"                                                                               # noqa: E731
    td = lambda t: f"<td {M.YTD}>{t}</td>"                                                                               # noqa: E731
    heads = "".join(th(f'<a href="{guide(k)}">{e(name[k])}</a>') for k in ORDER)

    def year(show, columns):
        """twelve rows, with the lowest and the highest of each column in bold"""
        ends = [(min(map(show, c), key=BT.number), max(map(show, c), key=BT.number)) for c in columns]
        cell = lambda t, x: td(f"<strong>{t}</strong>" if t in x else t)                                                 # noqa: E731
        return "".join(f"<tr>{td(month)}{''.join(cell(show(c[m]), x) for c, x in zip(columns, ends))}</tr>" for m, month in enumerate(M.MONTHS))
    people = [isl[k]["per_day"] for k in ORDER] + [D["state"]["per_day"]]
    six = M.YTABLE.replace("font-size:13.5px", "font-size:clamp(12px,3.4vw,13.5px)")                                       # six columns on a phone 360 pixels wide
    body = (f'<div class="grp"><h2>Visitors in Hawaiʻi on an average day, by month</h2>{six}<caption {M.CAP}>{y}, to the nearest thousand. Bold: '
            f'the lowest and the highest of the year</caption><tr>{th("Month")}{heads}{th("All islands")}</tr>{year(BT.thousand, people)}</table></div>'
            '<p class="note">These are the people who were on the island on an average day of the month, by the State of Hawaiʻi\'s count. That says more about a crowd '
            "than how many arrived: February is short, and winter visitors stay longer.</p></div>"
            f'<div class="grp"><h2>What a hotel night costs, by month</h2>{M.YTABLE}<caption {M.CAP}>{y}, average price of a room for one night. Bold: the lowest '
            f'and the highest of the year</caption><tr>{th("Month")}{heads}</tr>{year(lambda v: f"${v}", [isl[k]["hotel_usd"] for k in ORDER])}</table></div>'
            '<p class="note">Maui stands for Maui County, with Molokaʻi and Lānaʻi. An average for a whole month hides the weeks inside it, and it leaves out what a hotel '
            "adds in fees and tax. Ask for the price of your own dates.</p></div>")
    wet, stations, other = wetter_in_winter()
    pick = [("Fewer people and lower prices", f"{BT.join(state[0][1] + state[1][1])}. {BT.join(state[2][1])} comes next, with about {state[2][0]:,} visitors in the State on an average day."),
            ("Small waves on the north shores", 'May to September. From November to March the same beaches have their biggest waves: '
             f'<a href="{WM.PAGE}">waves by month, beach by beach</a>.'),
            ("Big winter waves, watched from the dry sand", 'November to February on the North Shore of Oʻahu. Stay well back from the water, and look for a '
             '<a href="/hawaii/high-surf-warning-today">High Surf Warning</a> on the day.'),
            ("Humpback whales", f'January to March is the peak of the season (<a href="{WHALES}" rel="noopener">NOAA, Humpback Whale National Marine Sanctuary</a>).'),
            ("Less rain", f"May to September. {wet} of the {stations} weather stations we compare get more rain from November to March. The other one is {BT.join(other)}, where "
             "summer is the wet season."),
            ("Months to book early", f"December, the most expensive month on all four islands, and {BT.join(state[-1][1])}, the busiest one in the State."),
            ("Hurricane season", f'June 1 to November 30 (<a href="{STORMS}" rel="noopener">Central Pacific Hurricane Center</a>), so {BT.join(state[0][1] + state[1][1])}, the '
             "quiet months, fall in it.")]
    body += ('<div class="grp"><h2>Which month fits your trip?</h2><ul class="list" style="margin:0 0 0 18px">'
             + "".join(f'<li style="margin-bottom:8px"><strong>{e(a)}:</strong> {b}</li>' for a, b in pick) + "</ul></div>")
    lines = ""
    for k in ORDER:
        c, p, months = crowd[k], price[k], M.ISL[app[k]]
        surf = f"/{months['dir']}/{months['stem'].removesuffix('-in-')}-surf-season-when-each-shore-is-calm"
        lines += (f'<h3 style="margin:14px 0 4px">{e(name[k])}{" (the Big Island)" if k == "big-island" else ""}</h3><p class="note">Quietest in {BT.join(c[0][1])} with about '
                  f"{c[0][0]:,} visitors on an average day, busiest in {BT.join(c[-1][1])} with about {c[-1][0]:,}. A hotel night runs from ${p[0][0]} in {BT.join(p[0][1])} to "
                  f'${p[-1][0]} in {BT.join(p[-1][1])}. More: <a href="{guide(k)}">best time to visit {e(name[k])}</a> &middot; '
                  f'<a href="/{M.YEAR[app[k]]["file"][:-5]}">weather by month</a> &middot; <a href="{surf}">surf season by shore</a></p>')
    body += f'<div class="grp"><h2>Island by island</h2>{lines}</div>'
    links_to = lambda month: "".join(td(f'<a href="/{M.ISL[app[k]]["dir"]}/{M.ISL[app[k]]["stem"]}{month.lower()}">{e(name[k])}</a>') for k in ORDER)      # noqa: E731
    body += ('<div class="grp"><h2>Each month on each island</h2><p class="note">The weather by area, the temperature of the sea, the waves and what goes on in that month.</p>'
             + M.YTABLE + "".join(f"<tr>{td(month)}{links_to(month)}</tr>" for month in M.MONTHS) + "</table></div></div>")
    body += ('<div class="grp"><h2>Where the numbers come from</h2><p class="note">Visitors a day and hotel prices are the State of Hawaiʻi\'s for '
             f'{y} (<a href="{D["sources"]["per_day"]}" rel="noopener">monthly visitor report</a>, <a href="{D["sources"]["hotel"]}" rel="noopener">hotel performance</a>), '
             f"with its corrected counts where it has published them. We read them through web search on {B.human(D['read'])}. "
             + (f"For {BT.join([M.MONTHS[m - 1] for m in D['first_counts']])} the visitor number is the first count, which the State corrects later. " if D["first_counts"] else "")
             + "Visitors on an island are the people who flew to Hawaiʻi. The number for all islands also holds those on Molokaʻi, on "
             "Lānaʻi and on cruise ships. Rain is NOAA's average for 1991 to 2020. The size of each island is from the "
             f'<a href="{DATA_BOOK}" rel="noopener">State of Hawaiʻi Data Book</a>.</p></div>')
    room = {k: sum(isl[k]["per_day"]) / 12 / LAND[k] for k in ORDER}
    each = lambda k: f"{room[k]:.0f}" if room[k] < 20 else f"{round(room[k], -1):.0f}"                                   # noqa: E731
    span = lambda k: f"${price[k][0][0]} to ${price[k][-1][0]}"                                                          # noqa: E731
    say = lambda x: f"{BT.join(x[1])} with about {x[0]:,}"                                                               # noqa: E731
    where = lambda k: "in Maui County" if k == "maui" else f"on {name[k]}"                                               # noqa: E731
    others = [k for k in ORDER if k not in (low, top)]
    qa = [("What is the least crowded month to visit Hawaiʻi?",
           f"{quiet}. On an average day of {quiet} {y} about {state[0][0]:,} visitors were in the State, the fewest of the year. Next came {say(state[1])}, then {say(state[2])}. "
           "On each island September or October had the fewest."),
          ("What is the cheapest month to visit Hawaiʻi?",
           f"{quiet}, by the price of a hotel room. In {y} the average night cost the least then on every island: "
           + ", ".join(f"${price[k][0][0]} {where(k)}" for k in ORDER) + ". December cost the most on all four: " + ", ".join(f"${price[k][-1][0]} {where(k)}" for k in ORDER) + "."),
          ("When is Hawaiʻi most crowded?",
           f"In {say(state[-1])} visitors on an average day of {y}, then {say(state[-2])} and {say(state[-3])}. It differs by island: "
           + ", ".join(f"{name[k]} was busiest in {BT.join(crowd[k][-1][1])}" for k in ORDER) + "."),
          ("Which Hawaiian island is the least crowded?",
           f"{name[fewest]} had the fewest visitors in every month of {y}, {crowd[fewest][0][0]:,} to {crowd[fewest][-1][0]:,} on an average day. By its size it is Hawaiʻi Island, "
           f"the Big Island, which is larger than all the others together: about {each('big-island')} visitors for each square mile, against about {each('kauai')} on Kauaʻi, {each('maui')} on Maui "
           f"and {each('oahu')} on Oʻahu."),
          ("Which Hawaiian island has the cheapest hotels?",
           f"{name[low]}, in every month of {y}: {span(low)} a night on average. {'Maui County' if top == 'maui' else name[top]} costs the most in every month, {span(top)}. "
           + " and ".join(f"{name[k]}, {span(k)}," for k in others) + " lie in between.")]
    lede = (f"{BT.join(state[0][1] + state[1][1])} are the quietest months in Hawaiʻi, and {quiet} is the cheapest. In {y} the average hotel night cost the least then on every island. "
            f"{state[-1][1][0]} had the most visitors, December the highest prices. Below are both numbers for each month on Kauaʻi, Maui, Oʻahu and Hawaiʻi Island.")
    return shell(BT.STATEWIDE[7:-5], "Best Time to Visit Hawaiʻi: Crowds and Prices by Month",
                 f"{BT.join(state[0][1] + state[1][1])} have the fewest visitors, {quiet} the lowest hotel prices. Both numbers for each month on Kauaʻi, Maui, Oʻahu and Hawaiʻi Island.",
                 "Best time to visit Hawaiʻi: crowds and prices by month", "Best time to visit", lede, body, qa, [])


# ── check a beach before you go ─────────────────────────────────────────────
# ── videos ──────────────────────────────────────────────────────────────────
# Our own YouTube videos, one per matching page. Nothing loads from YouTube until the
# reader taps play: the player is youtube-nocookie.com, already allowed in _headers.
VIDEOS = {"check": ("3TTB6K6AN4Y", "Hawaiʻi ocean safety: 7 things to check before you swim", "2026-11-28", "PT5M47S", "5 min 47 sec",
                    "The checks on this page as a short video, with the official source for each one."),
          "jelly": ("Ntn1riQDDDo", "Box jellyfish in Hawaiʻi: when they come and what to do if stung", "2026-12-09", "PT4M30S", "4 min 30 sec",
                    "When box jellyfish arrive on south and west facing shores after each full moon, how the sting works, and first aid."),
          "brown": ("0ho05SWufvc", "Brown water in Hawaiʻi: can you swim after heavy rain?", "2026-12-09", "PT3M37S", "3 min 37 sec",
                    "What storm runoff carries and how to check the State's advisories before you go.")}


def video_block(key):
    vid, name, date, iso, mins, desc = VIDEOS[key]
    watch = f"https://www.youtube.com/watch?v={vid}"
    ld = {"@context": "https://schema.org", "@type": "VideoObject", "name": name, "description": desc,
          "thumbnailUrl": f"https://i.ytimg.com/vi/{vid}/hqdefault.jpg", "uploadDate": date, "duration": iso,
          "embedUrl": f"https://www.youtube-nocookie.com/embed/{vid}", "contentUrl": watch,
          "publisher": {"@type": "Organization", "name": "OceanSafe", "url": "https://oceansafety.app/"}}
    return ('<div class="grp"><h2>Watch: the short video</h2>'
            f'<div id="osv" style="position:relative;aspect-ratio:16/9;background:#0f4c5c;border-radius:12px;overflow:hidden">'
            f'<button type="button" id="osv-b" aria-label="Play video: {e(name)}" style="position:absolute;inset:0;width:100%;height:100%;border:0;background:none;color:#fff;font:inherit;cursor:pointer;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;padding:16px">'
            '<svg width="56" height="56" viewBox="0 0 56 56" aria-hidden="true"><circle cx="28" cy="28" r="27" fill="none" stroke="#fff" stroke-width="2"/><path d="M23 18l16 10-16 10z" fill="#fff"/></svg>'
            f'<span style="font-weight:700;font-size:15px;text-align:center">{e(name)}</span><span style="font-size:13px;opacity:.85">{mins}. Plays from YouTube.</span></button></div>'
            f'<p class="note">{e(desc)} <a href="{watch}" rel="noopener">Watch on YouTube</a>.</p>'
            f'<script type="application/ld+json">{json.dumps(ld, ensure_ascii=False)}</script>'
            '<script>document.getElementById("osv-b").addEventListener("click",function(){var f=document.createElement("iframe");'
            f'f.src="https://www.youtube-nocookie.com/embed/{vid}?autoplay=1&rel=0";f.title={json.dumps(name, ensure_ascii=False)};'
            'f.allow="autoplay; encrypted-media; picture-in-picture";f.allowFullscreen=true;'
            'f.style.cssText="position:absolute;inset:0;width:100%;height:100%;border:0";'
            'var b=document.getElementById("osv");b.innerHTML="";b.appendChild(f)})</script></div>')


def check_page():
    hubs = " &middot; ".join(f'<a href="{ISL[k]["hub"]}">{e(ISL[k]["label"])} today</a>' for k in ORDER)
    steps = [
        ("Pick a beach with a lifeguard tower.",
         'Every one on the four islands is on <a href="/hawaii/lifeguarded-beaches">one page</a>, with its hours. Swim in front of the tower.'),
        ("Read the National Weather Service surf forecast.",
         f'The <a href="{NWS_SURF}" rel="noopener">NWS Honolulu surf forecast</a> gives wave heights by shore and any High Surf Advisory or Warning. '
         "An advisory for the shore you are going to means stay out of the water there."),
        ("Look at today's numbers for that exact beach.",
         f"OceanSafe has a page per beach with today's wave height, wind, rain and NWS alerts: {hubs}. "
         'Or open the <a href="/">live map</a> and tap the beach.'),
        ("Learn the beach warning signs.",
         f'<a href="{J.STATE}" rel="noopener">Hawaiʻi Ocean Safety</a>, run by the State, shows what each one means. The signs themselves go up at the '
         "beach, so read them when you get there, and stay out of the water where one says No Swimming."),
        ("After heavy rain, check for brown water.",
         f'The State Department of Health <a href="{DOH}" rel="noopener">Clean Water Branch</a> posts brown water advisories. '
         "Stay out of brown water near stream mouths."),
        ("Check the box jellyfish dates.",
         "About 8 to 12 days after each full moon they reach some south and leeward shores. Each island's calendar: "
         + " &middot; ".join(f'<a href="/{k}/beaches/box-jellyfish-calendar-{k}">{e(ISL[k]["label"])}</a>' for k in ORDER
                             if (ROOT / f"{k}/beaches/box-jellyfish-calendar-{k}.html").exists()) + "."),
        ("At the beach, ask the lifeguard and watch first.",
         "Ask where to get in, read the posted signs, and watch the water for a few full minutes. When in doubt, don't go out."),
    ]
    body = ('<div class="grp"><h2>Seven checks, in order</h2><ol class="list">'
            + "".join(f"<li><strong>{e(t)}</strong> {d}</li>" for t, d in steps) + "</ol></div>"
            + f'<div class="grp"><h2>Winter or summer?</h2><p class="note">North facing shores get the big swells from November through April; '
            f'south facing shores get them in summer. See <a href="/hawaii/calm-beaches-in-winter">the calm side in winter</a> and '
            f'<a href="/seasons/">beaches by season</a>.</p></div>')
    qa = [("How do I check a Hawaiʻi beach before I go?",
           "Pick a beach with a lifeguard tower, read the NWS Honolulu surf forecast for advisories, look at today's wave height and wind "
           "for that beach on OceanSafe, learn the State's beach warning signs, and after heavy rain check the Health "
           "Department's brown water advisories. At the beach, ask the lifeguard and watch the water first."),
          ("What are the main ocean hazards for first time visitors?",
           "Big surf and shorebreak, rip currents, strong currents at reef channels, slippery rocks and rogue waves on ledges, "
           "box jellyfish after a full moon, and brown water after heavy rain. Each beach page on OceanSafe lists the ones known there."),
          ("Is there an app that shows Hawaiʻi beach conditions?",
           "OceanSafe at oceansafety.app is a free map of beaches on Kauaʻi, Maui, Oʻahu and Hawaiʻi Island with today's waves, wind, "
           "NWS alerts and lifeguard hours. No signup. High Surf Advisories and Warnings come from the National Weather Service."),
          ("Where do I find the official surf advisory?",
           "The National Weather Service Honolulu office issues High Surf Advisories and Warnings by shore at weather.gov/hfo.")]
    lede = ("Seven checks before you swim anywhere in Hawaiʻi, in the order to do them. Each points to the official source "
            "that answers it, and to today's numbers for the beach you picked.")
    body += video_block("check")
    return shell("check-a-beach-before-you-go", "How to check a Hawaiʻi beach before you go: 7 checks with official sources",
                 "How to check a Hawaiʻi beach before you swim: lifeguard tower, NWS surf advisory, today's waves for that beach, warning signs, "
                 "brown water and box jellyfish dates. For Kauaʻi, Maui, Oʻahu and Hawaiʻi Island.",
                 "How to check a Hawaiʻi beach before you go", "Check before you go", lede, body, qa, [])


# ── island vs island ────────────────────────────────────────────────────────
NORMALS = json.loads((ROOT / "scripts/data/climate_normals.json").read_text(encoding="utf-8"))["normals"]
STATION = {"kauai": [("Līhuʻe", "USW00022536")], "maui": [("Kahului", "USW00022516")], "oahu": [("Honolulu", "USW00022521")],
           "big-island": [("Kona", "USW00021510"), ("Hilo", "USW00021504")]}
MONTHS = "January February March April May June July August September October November December".split()
GDIR = {"kauai": "guide", "maui": "maui/guide", "oahu": "oahu/guide", "big-island": "big-island/guide"}
SHORT = {"kauai": "Kauaʻi", "maui": "Maui", "oahu": "Oʻahu", "big-island": "the Big Island"}
FACTS = {
    "kauai": dict(calm_winter="the south shore around Poʻipū", calm_summer="the north shore around Hanalei and ʻAnini",
        drive="There is no road around the island. Līhuʻe Airport to Poʻipū is about 25 to 30 minutes, to Princeville about 50 to 60, and to Waimea Canyon about 75. Every drive is out and back.",
        only=[("Nā Pali Coast by boat", "/best/best-na-pali-coast-boat-tour-kauai"), ("Waimea Canyon lookouts", "/best/best-lookouts-in-waimea-canyon"), ("waterfalls you can drive to", "/best/kauai-waterfalls-you-can-drive-to")],
        book="Hāʻena State Park (Keʻe Beach and the Kalalau Trail) needs a reservation, open 30 days out.", drives="kauai-driving-times-between-towns", stay="where-to-stay-on-kauai"),
    "maui": dict(calm_winter="South Maui, from Kīhei to Mākena", calm_summer="West Maui, from Kāʻanapali to Kapalua",
        drive="Kahului Airport to Kīhei is about 20 to 25 minutes, to Wailea 30 to 35, to Lahaina 45 and to Kapalua about an hour. Hāna is 2.5 to 3 hours each way, and the Haleakalā summit is 2.5 hours from Kahului by the Park Service's estimate.",
        only=[("Haleakalā sunrise", "/maui/guide/haleakala-sunrise-reservations"), ("the Road to Hāna", "/maui/guide/road-to-hana-and-waianapanapa-reservations"), ("whales close to shore in winter", "/maui/guide/whale-watching-maui")],
        book="Haleakalā sunrise, Waiʻānapanapa State Park and ʻĪao Valley all need visitor reservations.", drives="maui-driving-times-between-towns", stay="where-to-stay-on-maui"),
    "oahu": dict(calm_winter="the south shore, including Waikīkī", calm_summer="the North Shore",
        drive="Waikīkī is about 9 miles from the airport and is the one place in the islands where many visitors do without a car for days. Waikīkī to the North Shore is 50 to 60 minutes in light traffic, and H-1 is slow at rush hour.",
        only=[("Pearl Harbor", "/oahu/activities/pearl-harbor"), ("Hanauma Bay", "/oahu/guide/hanauma-bay-reservations"), ("Diamond Head", "/oahu/guide/diamond-head-reservations")],
        book="Diamond Head and Hanauma Bay both use reservations for visitors from out of state.", drives="oahu-driving-times-between-towns", stay="where-to-stay-on-oahu"),
    "big-island": dict(calm_winter="the Kona and Kohala coast, between west swells", calm_summer="the Kona and Kohala coast",
        drive="It is by far the largest island. Kona to Hilo is about 1.5 to 2 hours over Saddle Road, and Hawaiʻi Volcanoes National Park is 45 minutes from Hilo but 2 to 2.5 hours from Kailua-Kona.",
        only=[("the night manta ray snorkel", "/big-island/guide/manta-ray-night-snorkel-big-island"), ("Mauna Kea and the stars", "/big-island/guide/mauna-kea-summit-and-stargazing"), ("black sand beaches", "/big-island/best/big-island-black-sand-beaches")],
        book="Manta ray trips and Mauna Kea tours sell out ahead. Hāpuna and other state parks charge visitors for entry and parking.", drives="big-island-driving-times-between-towns", stay="kona-vs-hilo"),
}
# (a, b): the pick lines, written for that pair
PAIRS = {
    ("maui", "kauai"): ("Maui is the better fit if you want resort beaches you can walk to and a choice of long day trips. Kauaʻi is the better fit if you want hikes, canyon views and small towns, and do not mind rain on one side.",
        [("Whales from the beach in winter", "Maui. The shallow channel off West and South Maui is the heart of the humpback sanctuary."),
         ("Hiking and scenery", "Kauaʻi. Waimea Canyon, Kōkeʻe and the Kalalau Trail are on one road system."),
         ("A winter trip with swimming", "Either, on the right shore: Kīhei on Maui, Poʻipū on Kauaʻi."),
         ("Dinner choices and nightlife", "Maui, though it is quiet by city standards."),
         ("Fewest hours in the car", "Kauaʻi is smaller, but it has no loop road. On Maui, the time goes to Hāna and the summit.")]),
    ("oahu", "maui"): ("Oʻahu is the better fit for a first trip, a short trip or a trip without a car. Maui is the better fit for a slower beach week with a rental car.",
        [("A first trip with museums and history", "Oʻahu. Pearl Harbor, ʻIolani Palace and Bishop Museum are all near Honolulu."),
         ("Beaches with lifeguards", "Oʻahu. It has more than twice as many towers in our records as Maui."),
         ("A resort beach week", "Maui, in Wailea or Kāʻanapali. Neither of those beaches has a county tower."),
         ("Food without a reservation", "Oʻahu, by sheer number of places."),
         ("Sunrise above the clouds", "Maui, at Haleakalā, with a reservation.")]),
    ("oahu", "kauai"): ("Oʻahu is a city island with a wild north shore. Kauaʻi is a small town island with a wild everything. Many visitors pick by whether they want to walk to dinner or drive to a trailhead.",
        [("No rental car", "Oʻahu. Kauaʻi is hard without one."),
         ("Quiet", "Kauaʻi. It has no city, and two highways that end."),
         ("Big wave watching in winter", "Oʻahu. Waimea Bay, Pipeline and Sunset Beach are along one road, with lifeguards on the sand."),
         ("Hikes with a view", "Kauaʻi for canyon and coast. Oʻahu for short climbs close to town, such as Diamond Head."),
         ("Swimming with a lifeguard", "Oʻahu has more towers. Kauaʻi has at least one on every side.")]),
    ("maui", "big-island"): ("Maui packs its beaches close together. The Big Island spreads volcano, snow capped summit and black sand across an island you cannot see in a few days.",
        [("Volcanoes", "The Big Island, for Hawaiʻi Volcanoes National Park. Haleakalā on Maui is a summit and a crater view."),
         ("Sandy beaches near the hotel", "Maui. On the Big Island most sand is on the Kohala coast, and much of Kona's shore is lava."),
         ("Snorkeling", "Both are strong. The Big Island has long stretches of west facing reef. Maui's spots are closer together."),
         ("A trip of five days or less", "Maui. The Big Island's drives take up a short trip."),
         ("Night snorkel with manta rays", "The Big Island, off Kona.")]),
    ("oahu", "big-island"): ("These two are the least alike. Oʻahu is the most built up island, and the Big Island is the emptiest and largest. Pick by whether the trip is about places people made or places a volcano made.",
        [("City, food and history", "Oʻahu."),
         ("Lava, craters and stars", "The Big Island."),
         ("Learning to surf", "Oʻahu. Waikīkī is where most visitors take a first lesson."),
         ("Room to yourself", "The Big Island, once you leave Kailua-Kona."),
         ("One hotel for the whole trip", "Oʻahu. On the Big Island, a night or two near Hilo or Volcano saves a long drive.")]),
    ("kauai", "big-island"): ("Kauaʻi is the oldest of the main islands, worn into canyons and cliffs. The Big Island is the youngest and still being built. Both are for people who would rather be outside than in town.",
        [("Green valleys and sea cliffs", "Kauaʻi."),
         ("Craters and lava fields", "The Big Island."),
         ("A short trip", "Kauaʻi. You can base in one place for most of it."),
         ("Reliable sun in winter", "The Big Island's Kona and Kohala coast. Kona is the driest airport on this page."),
         ("Waterfalls", "Kauaʻi has two you can see from a lookout by the road. On the Big Island they are near Hilo.")]),
}


def pair_slug(a, b):
    return f"{a}-vs-{b}"


def versus(data, a, b):
    la, lb = SHORT[a], SHORT[b]
    ca, cb = la.replace("the ", "The ", 1), lb.replace("the ", "The ", 1)
    pick, rows = PAIRS[(a, b)]
    num = {}
    for k in (a, b):
        d = data[k]
        there = [x for x in d if not x.get("park_closed")]      # no tower and no snorkeling at a park that its agency has closed
        num[k] = dict(n=len(d), lg=sum(1 for x in there if T.guarded(x)), sn=sum(1 for x in there if B.does(x, "snorkel")), hz=sum(1 for x in d if B.warn(x)))
    st = STATION[a] + STATION[b]
    th = "".join(f"<th>{e(n)}</th>" for n, _ in st)
    trs = "".join(f"<tr><td>{m}</td>" + "".join(f"<td>{NORMALS[s][i][0]:.0f}°F, {NORMALS[s][i][2]:.1f} in</td>" for _, s in st) + "</tr>" for i, m in enumerate(MONTHS))
    year = "; ".join(f"{n} about {sum(r[2] for r in NORMALS[s]):.0f} inches a year" for n, s in st)
    cnt = "".join(f"<tr><td>{t}</td><td>{num[a][f]}</td><td>{num[b][f]}</td></tr>" for t, f in
                  (("Beaches in our records", "n"), ("With a county lifeguard tower", "lg"), ("Listed for snorkeling", "sn"), ("With a hazard warning in the app", "hz")))

    def side(k):
        F = FACTS[k]
        only = ", ".join(f'<a href="{u}">{e(t)}</a>' for t, u in F["only"])
        return (f'<div class="grp"><h2>{e(ISL[k]["label"])}</h2><ul class="list"><li>Usually calmer in winter: {e(F["calm_winter"])}. In summer: {e(F["calm_summer"])}.</li>'
                f'<li>{e(F["drive"])} <a href="/{GDIR[k]}/{F["drives"]}">Driving times</a>.</li><li>What people come here for: {only}.</li><li>{e(F["book"])}</li>'
                f'<li><a href="/{GDIR[k]}/{F["stay"]}">{"Kona vs Hilo" if k == "big-island" else "Where to stay"}</a> &middot; '
                f'<a href="/{k}/beaches/{k}-snorkel-conditions-today">Snorkel conditions today</a> &middot; <a href="{ISL[k]["hub"]}">Beaches today</a></li></ul></div>')
    W, U = S.SEASONS["winter"]["lines"], S.SEASONS["summer"]["lines"]
    body = ('<div class="grp"><h2>Pick by what the trip is for</h2><ul class="list">' + "".join(f"<li><strong>{e(q)}:</strong> {e(t)}</li>" for q, t in rows) + "</ul></div>"
            + side(a) + side(b)
            + f'<div class="grp"><h2>The beaches, by the numbers</h2><table class="rd"><tr><th></th><th>{e(ca)}</th><th>{e(cb)}</th></tr>{cnt}</table>'
            f'<p class="note">Counted from the beaches on the OceanSafe map, which does not hold every beach.'
            + "".join(e(f" {S.nm(x)} is not counted for lifeguards or snorkeling while its park is closed ({P.shut_words(x)}).") for k in (a, b) for x in data[k] if x.get("park_closed"))
            + f' Lifeguard lists: '
            f'<a href="/{a}/best/{a}-beaches-with-lifeguards">{e(ISL[a]["label"])}</a>, <a href="/{b}/best/{b}-beaches-with-lifeguards">{e(ISL[b]["label"])}</a>.</p></div>'
            + f'<div class="grp"><h2>Weather by month: average high and rain</h2><table class="rd"><tr><th>Month</th>{th}</tr>{trs}</table>'
            f'<p class="note">NOAA 1991 to 2020 averages for each airport: {e(year)}. One airport does not stand for a whole island. Windward sides and mountains are wetter.</p></div>'
            + '<div class="grp"><h2>Surf season is the same on both</h2>'
            f'<blockquote class="q">North facing shores, November through April: {e(W["north"])}<cite>Hawaiʻi Ocean Safety, State of Hawaiʻi</cite></blockquote>'
            f'<blockquote class="q">South facing shores, May through October: {e(U["south"])}<cite>Hawaiʻi Ocean Safety, State of Hawaiʻi</cite></blockquote>'
            '<p class="note">So the side of the island you stay on matters more to your swimming than which island you pick.</p></div>')
    wet = {k: sum(r[2] for r in NORMALS[STATION[k][0][1]]) for k in (a, b)}
    more_lg = a if num[a]["lg"] > num[b]["lg"] else b if num[b]["lg"] > num[a]["lg"] else None
    lg_a = (f"{SHORT[more_lg]} does, with {num[more_lg]['lg']} towers in OceanSafe's records against {num[b if more_lg == a else a]['lg']}." if more_lg
            else f"It is even: {num[a]['lg']} each in OceanSafe's records.")
    qa = [(f"Is {la} or {lb} better for a first trip?", pick),
          (f"Which has more lifeguarded beaches, {la} or {lb}?", lg_a[0].upper() + lg_a[1:] + " Swim in front of a staffed tower on either island."),
          (f"Is {la} or {lb} calmer in winter?",
           f"Neither is calm all the way around. In winter the calmer side is usually {FACTS[a]['calm_winter']} on {la}, and {FACTS[b]['calm_winter']} on {lb}. Check the day's waves before you go in."),
          (f"Which is rainier, {la} or {lb}?", f"By airport averages: {year}. Each island has a wet side and a dry side, so where you stay matters more.")]
    slug = pair_slug(a, b)
    na, nb = (("Big Island" if k == "big-island" else SHORT[k]) for k in (a, b))
    return shell(slug, f"{na} vs {nb}: Beaches, Weather by Month and Which to Pick | OceanSafe",
                 f"{na} vs {nb}, compared on lifeguarded beaches, snorkeling, calm side by season, rain by month and drive times, with a pick for each kind of trip.",
                 f"{na} vs {nb}: which island for your trip", f"{na} vs {nb}", e(pick), body, qa, [])


# ── one thing on all four islands ───────────────────────────────────────────
def places():
    import subprocess
    import build_near_pages as N
    ex = json.loads(subprocess.check_output(["node", str(ROOT / "scripts/export_places.mjs")]))
    trails = json.loads((ROOT / "netlify/functions/data/beaches.json").read_text(encoding="utf-8"))["trails"]
    return N, {k: {a["id"]: a for a in v["acts"]} for k, v in ex.items()}, {t["id"]: t for t in trails}


# Waterfalls named in the activity and trail records. Waipiʻo is left out: visitors may not go down that road.
FALLS = {"kauai": [("act", "wailua_falls"), ("act", "opaekaa_falls"), ("trail", "canyon"), ("trail", "kalalau_2mi")],
         "maui": [("act", "twin_falls_maui"), ("trail", "pipiwai_trail"), ("act", "garden_of_eden"), ("act", "oheo_gulch_kipahulu")],
         "oahu": [("trail", "manoa_falls"), ("act", "waimea_valley")],
         "big-island": [("act", "hi_rainbow_falls"), ("act", "hi_akaka_falls"), ("act", "hi_hawaii_tropical_garden")]}


def waterfalls(data):
    N, acts, trails = places()
    body, items = "", []
    for key in ORDER:
        app = ISL[key]["app"]
        rows = ""
        for kind, i in FALLS[key]:
            r = acts[app][i] if kind == "act" else trails[i]
            nm = N.F.name_of(r["name"])
            s = i.replace("_", "-")
            path = f"{key}/{'activities' if kind == 'act' else 'trails'}/{s}"
            href = f"/{path}" if (ROOT / f"{path}.html").exists() else f"/?island={app}&amp;{'act' if kind == 'act' else 'hike'}={i}"
            tip = " ".join(x for x in T.SENT.split(N.F.clean(r.get("tip", ""))) if not B.DEATHS.search(x) and not N.re.search(r"\bsafe", x, N.re.I))
            meta = ([N.F.clean(r.get("price", "")), N.F.clean(r.get("hours", ""))] if kind == "act"
                    else [f"{r['length_miles']} mile hike", str(r.get("difficulty", "")), f"about {r['hours']} hours".replace(" to ", " to ") if r.get("hours") else ""])
            rows += (f'<a class="row" href="{href}"><span class="rdot rn"></span><span class="rmain"><span class="rnm">{e(nm)}</span>'
                     f'<span class="rd">{e(" · ".join(x for x in meta if x))}</span><span class="rd" style="display:block;margin-top:3px">{e(T.sentences(tip, 300))}</span></span><span class="rarrow">→</span></a>')
            items.append((f"{nm}, {ISL[key]['label']}", f"{SITE}/{path}"))
        body += f'<div class="grp"><h2>{e(ISL[key]["label"])} waterfalls</h2>{rows}</div>'
    body += ('<div class="grp"><h2>Before you go near the water</h2><ul class="list"><li>Streams can rise in minutes when it rains upstream, even under a blue sky. '
             'If the water turns brown or gets louder, get to high ground.</li><li>Fresh water can carry leptospirosis. Stay out with an open cut, and do not drink it. The State Department of Health has the details.</li>'
             '<li>Do not stand under a waterfall. Rocks and branches come over with the water.</li><li>Look for posted closures, and do not cross private land.</li></ul></div>')
    qa = [("Which Hawaiʻi waterfalls can you see without hiking?",
           "On Kauaʻi, Wailua Falls and ʻOpaekaʻa Falls have roadside lookouts. On Hawaiʻi Island, Rainbow Falls in Hilo has a paved lookout and ʻAkaka Falls is a short paved loop."),
          ("Which Hawaiʻi waterfall can you swim at?",
           "Waimea Valley on Oʻahu is a paid garden where staff decide each day if swimming is open, and it hands out life vests. At wild pools nobody is watching, so read the flash flood notes on this page first."),
          ("Can you walk down to Waipiʻo Valley?",
           "No. Hawaiʻi County limits the valley road to residents, permitted operators and Native Hawaiian practice. Visitors can use the lookout at the top.")]
    return shell("waterfalls", "Hawaiʻi Waterfalls by Island: Roadside Lookouts, Short Walks and Hikes | OceanSafe",
                 f"{len(items)} waterfalls and waterfall hikes on Kauaʻi, Maui, Oʻahu and Hawaiʻi Island: which have a roadside lookout, what they cost, hours and hike length.",
                 "Hawaiʻi waterfalls, island by island", "Waterfalls",
                 f"{len(items)} places to see a waterfall on the OceanSafe map, on all four islands. Three have a lookout you can drive right up to. Visitors from out of state pay to enter the state and national parks on it: <a href=\"/hawaii/state-park-fees\">what the parks charge</a>. This is a list, not a ranking. Prices and hours can change, so check before you drive.",
                 body, qa, items)


# ── what the parks charge visitors ──────────────────────────────────────────
FEES = json.loads((ROOT / "scripts/data/visitor_fees.json").read_text(encoding="utf-8"))
WHO = {"state": "State Parks page", "county": "County page", "national": "Federal page"}


def park_fees():
    """Every park and lot that charges visitors from out of state, one table for each island, from scripts/data/visitor_fees.json."""
    rows = FEES["places"]
    n = sum(p["parks"] for p in rows if p["by"] == "state")
    words = "Ten Eleven Twelve Thirteen Fourteen Fifteen Sixteen Seventeen Eighteen Nineteen Twenty".split()
    many = words[n - 10] if 10 <= n <= 20 else str(n)
    few = dict(enumerate("zero one two three four five six seven eight nine ten".split()))
    book = [p for p in rows if p["by"] == "state" and p.get("reserve")]
    state = [x for p in rows if p["by"] == "state" for x in p["name"].replace(" State Parks", " State Park").split(" and ")]
    short = [x.replace(" State Park", "").replace(" State Monument", "").replace(" State Wayside", "").replace(" State Recreation Area", "") for x in state]
    read = " and ".join(B.human(d) for d in sorted({p.get("read", FEES["read"]) for p in rows}))
    body = ""
    for key in ORDER:
        mine = [p for p in rows if p["island"] == key]
        trs = "".join(f'<tr><td><a href="{p["link"]}">{e(p["name"])}</a><br>{e(p["at"])}</td>'
                      f'<td><strong>{e(p["pays"])}</strong><br>{e(p["note"])} <a href="{e(p["src"])}" rel="noopener">{e(p.get("src_name") or WHO[p["by"]])}</a></td></tr>' for p in mine)
        body += (f'<div class="grp"><h2>{e(ISL[key]["label"])}: what visitors pay</h2>'
                 f'<table class="rd"><tbody style="vertical-align:top"><tr><th>Place</th><th>Visitors pay</th></tr>{trs}</tbody></table></div>')
    booked = "".join(f'<li><a href="{p["link"]}">{e(p["name"])}</a>: {e(p["reserve"])}</li>' for p in rows if p.get("reserve"))
    free = " &middot; ".join(f'<a href="/{u}">{e(t)}</a>' for u, t in
                             [("best/best-free-things-to-do-kauai", "Kauaʻi"), ("maui/things-to-do/free-things-to-do-maui", "Maui"),
                              ("oahu/things-to-do/free-things-to-do-oahu", "Oʻahu"), ("big-island/things-to-do/free-things-to-do-big-island", "the Big Island")]
                             if (ROOT / f"{u}.html").exists())
    body += (f'<div class="grp"><h2>Book these before you go</h2><ul class="list">{booked}</ul>'
             '<p class="note">A reservation does not mean the park is open that day. Read the park\'s own page in the morning.</p></div>'
             '<div class="grp"><h2>How paying works</h2><ul class="list">'
             '<li>Hawaiʻi residents enter the state parks free with a Hawaiʻi driver license or state ID.</li>'
             '<li>Children 3 and under do not pay the entry fee at the state parks. At Hanauma Bay it is 12 and under.</li>'
             '<li>Bring a credit card. Several state parks take nothing else. The Hanauma Bay lot is the other way round: cash only.</li>'
             '<li>The America the Beautiful pass covers the national parks and Kīlauea Point. It does not cover state or county parks.</li>'
             '<li>The $100 charge for visitors from other countries that began in 2026 is for 11 national parks. None of them is in Hawaiʻi.</li></ul></div>'
             f'<div class="grp"><h2>Where there is no fee</h2><p class="note">We found no visitor fee at the beach parks of Kauaʻi County, or at Honolulu\'s city beach parks other than Hanauma Bay, as of {B.human(FEES["read"])}. '
             f'Hotels and private lots set their own prices and are not on this page. Free places on our map: {free}.</p></div>'
             f'<div class="grp"><h2>Where the prices come from</h2><p class="note">Each row links to the agency that runs the place. We read them on {read}. '
             'Prices change, and the sign or the booking page is the one that counts.</p></div>')
    qa = [("Which Hawaiʻi state parks charge visitors?",
           f"{many}: {', '.join(short[:-1])} and {short[-1]}. Hawaiʻi residents with a state ID do not pay."),
          ("How much do Hawaiʻi state parks cost for non-residents?",
           "Most ask $5 a person and $10 a vehicle. The Nuʻuanu Pali and Puʻu ʻUalakaʻa (Tantalus) lookouts on Oʻahu ask $7 a vehicle and nothing for each person. Children 3 and under do not pay for entry."),
          ("Which Hawaiʻi state parks need a reservation?",
           f"{few[len(book)].capitalize()} of them for visitors from out of state: {', '.join(p['name'] for p in book[:-1])} and {book[-1]['name']}. The others sell entry and parking on the day."),
          ("Do you have to pay to see Rainbow Falls or Wailua Falls?",
           "Yes, visitors do since early 2026. Rainbow Falls in Hilo and Wailua Falls on Kauaʻi are both in state parks that ask $5 a person and $10 a vehicle, by credit card. The same payment covers Boiling Pots in Hilo, and ʻŌpaekaʻa Falls on Kauaʻi."),
          ("Do visitors pay to park at the Kamaʻole beaches in Kīhei?",
           "Yes, in the paved lots at Kamaʻole Beach Parks I and III, since July 15, 2026. It is $10 a day, $50 a week or $150 a month. Before 10am on weekends and county holidays those lots are for residents only."),
          ("Are Hawaiʻi's beaches free?",
           "Most are. Where there is a fee it is charged by the park or its parking lot, and the ones we found are on this page: Hāʻena, Mākena, Waiʻānapanapa, Hāpuna and Kua Bay among the state parks, and Hanauma Bay, Kahaluʻu and two of the Kamaʻole parks among the county ones.")]
    lede = (f"{many} Hawaiʻi state parks charge visitors who live outside Hawaiʻi. Most ask $5 a person and $10 a vehicle, and {few[len(book)]} need a reservation before you come. "
            "The counties charge at Hanauma Bay, Kahaluʻu, two Kamaʻole beach parks and the zoos in Honolulu and Hilo, and the national parks have their own fees. This page has every one we found, with a link to the agency's own page.")
    return shell("state-park-fees", f"Hawaiʻi State Park Fees for Non-Residents: All {n} Parks",
                 f"What visitors pay at Hawaiʻi's {n} state parks with a fee, at Hanauma Bay and the Kamaʻole beaches, and at the national parks. Which need a reservation.",
                 "What Hawaiʻi's parks charge visitors", "Park fees for visitors", lede, body, qa,
                 [(f"{p['name']}, {ISL[p['island']]['label']}", SITE + p["link"]) for p in rows])


def by_activity(data, slug, title, desc, h1, short, lede, pick, kind, qa, order=lambda b: (B.warn(b), not T.guarded(b), S.nm(b))):
    body, items = "", []
    for key in ORDER:
        rows = sorted([b for b in data[key] if pick(key, b)], key=order)
        if not rows: continue
        items += [(f"{S.nm(b)}, {ISL[key]['label']}", f"{SITE}{ISL[key]['page'](b['id'])}") for b in rows]
        out = "".join(row(ISL[key], b, f'<span class="rd" style="display:block;margin-top:3px">{e(B.said(b, kind))}</span>' if B.said(b, kind) else "") for b in rows)
        body += f'<div class="grp"><h2>{e(ISL[key]["label"])}</h2>{out}</div>'
    return shell(slug, title + " | OceanSafe", desc, h1, short, lede, body, qa, items)


def sand(data):
    ids = {"big-island": B.SAND, "maui": ("waianapanapa",)}
    return by_activity(data, "black-sand-beaches", "Black Sand Beaches in Hawaiʻi: Where They Are and What to Know First",
        "Hawaiʻi's black sand beaches on Hawaiʻi Island and Maui, plus the green sand beach: where each is, whether there is a lifeguard and the hazard at each.",
        "Black sand beaches in Hawaiʻi", "Black sand beaches",
        "Five of the six beaches here have black sand and one, Papakōlea, is green. Five are on Hawaiʻi Island and one, Waiʻānapanapa, is on Maui. Every one carries a hazard warning in the app, so they are places to see, not to swim.",
        lambda k, b: b["id"] in ids.get(k, ()), "sand",
        [("Which Hawaiian island has black sand beaches?", "Hawaiʻi Island has the most: Punaluʻu, Pohoiki, Kehena and Pololū. Maui has Waiʻānapanapa, near Hāna, which needs a visitor reservation."),
         ("Can you swim at a black sand beach in Hawaiʻi?", "All six on this page carry a hazard warning for strong currents, shorebreak or both. None has a lifeguard on duty for now: the County station at Punaluʻu is closed (December 2026). Read the hazard line for each and plan to look, not swim."),
         ("Can you take black sand home?", "No. Hawaiʻi law (HRS 171-58.5 and 205A-44) prohibits taking sand from the shoreline, apart from narrow exceptions."),
         ("How close can you get to the turtles at Punaluʻu?", "Stay at least 10 feet back, in and out of the water, and never touch or feed them.")])


def learn(data):
    """Where people learn to surf on all four islands: the prices side by side, then each beach. The schools one by one are on the page of each
    island (scripts/build_best_pages.py), and what is said of them comes from scripts/surf_schools.py."""
    app = {k: ISL[k]["app"] for k in ORDER}
    of = {k: SS.PLACE[app[k]] for k in ORDER}
    spots = {k: sorted((b for b in data[k] if b["id"] in B.LEARN[k]), key=lambda b: (B.warn(b), not T.guarded(b), S.nm(b))) for k in ORDER}
    group, alone = ({k: SS.prices(app[k], kind) for k in ORDER} for kind in ("group", "alone"))
    height = {k: [v for b in spots[k] for v in WM.at(app[k], b["id"])["typical"]] for k in ORDER}
    tower = {k: [b["id"] for b in spots[k] if B.full(b)] for k in ORDER}
    listed, every = [s for k in ORDER for s in SS.schools(app[k])], sum(len(SS.found(app[k])) for k in ORDER)
    young = {k: [s for s in SS.schools(app[k]) if SS.takes_groups(s) and s["age"] == SS.youngest(app[k])] for k in ORDER}
    read, link = SS.human(SS.data()["read"]), {k: f"/{k}/best/{k}-beginner-surf-beaches" for k in ORDER}
    # The answer on the four islands says who has the most schools, the lowest price and the lowest waves, and where there are lifeguards.
    if (max(ORDER, key=lambda k: len(SS.found(app[k]))), min(ORDER, key=lambda k: min(group[k])), min(ORDER, key=lambda k: max(height[k]))) != ("oahu", "maui", "maui") \
            or tower != {"kauai": ["hanalei", "poipu"], "maui": [], "oahu": ["waikiki"], "big-island": ["kahaluu"]} or [k for k in ORDER if not SS.youngest(app[k])] != ["oahu"]:
        raise ValueError("learn: a sentence that compares the four islands no longer fits the schools or the records")
    rows = "".join(f'<tr><td><a href="{link[k]}">{e(ISL[k]["label"] if k != "big-island" else "Big Island")}</a><br>{len(SS.found(app[k]))} schools</td><td>{SS.spread(group[k])}</td>'
                   f'<td>{SS.spread(alone[k])}</td><td>{SS.youngest(app[k]) or "All ages"}</td></tr>' for k in ORDER)
    # Four columns and no more: with a fifth the table was wider than a phone.
    body = ('<div class="grp"><h2>What a surf lesson costs on each island</h2><table class="rd"><tbody><tr><th>Island</th><th>Group, each</th><th>Private, alone</th>'
            f'<th>Group, from age</th></tr>{rows}</tbody></table>'
            f'<p class="note">From the websites of the {len(listed)} schools that list a price, read {read}, through web search. For a private lesson: the lowest price at each school. '
            "Tax or a fee can come on top. Each island links to its schools one by one, with prices, ages and where they meet.</p></div>")
    items = []
    for k in ORDER:
        items += [(f"{S.nm(b)}, {ISL[k]['label']}", f"{SITE}{ISL[k]['page'](b['id'])}") for b in spots[k]]
        out = "".join(row(ISL[k], b, "".join(f'<span class="rd" style="display:block;margin-top:3px">{e(x)}</span>'
                                             for x in (SS.spot(app[k], b["id"]), SS.wave_line(app[k], b["id"]))), none=True) for b in spots[k])
        body += (f'<div class="grp"><h2>{e(ISL[k]["label"])}</h2>{out}<p class="note"><a href="{link[k]}">The surf schools on {e(of[k])}: prices, ages and the breaks to stay away from</a></p></div>')
    swim = sum(s["swim"] is True for s in listed)
    qa = [("Which Hawaiian island should you learn to surf on?",
           f"Each has a place where people learn. Oʻahu has the most surf schools ({len(SS.found('oahu'))} that we found), and Waikīkī has lifeguards every day. Maui has the lowest price for a "
           f"place in a group ({SS.money(min(group['maui']))}) and the lowest waves off its beginner beaches, {WM.spread(height['maui'])} on a typical day in the open water half a mile out, but no "
           "lifeguard at any of them. On Kauaʻi the lessons are in Hanalei Bay and at Poʻipū, which both have lifeguards every day, and at Kalapakī, which has none; the surf at Hanalei "
           "is bigger in winter. On the Big Island most are in one bay, Kahaluʻu, with lifeguards every day."),
          ("Where is the easiest place to learn to surf in Hawaiʻi?",
           f"That goes by the waves of the day. Most of Oʻahu's surf schools, {len(SS.teach_at('oahu', 'waikiki'))} of the {len(SS.found('oahu'))} we found, teach in Waikīkī, behind offshore reefs. On Maui the "
           "busiest place to learn is Cove Park in Kīhei. On Kauaʻi it is Hanalei Bay, Poʻipū or Kalapakī, and on the Big Island Kahaluʻu Bay."),
          ("How much is a surf lesson in Hawaiʻi?",
           f"A place in a group lesson costs {SS.spread([v for k in ORDER for v in group[k]])}: " + SS.listed(f"{SS.spread(group[k])} on {of[k]}" for k in ORDER)
           + f". A private lesson for one person starts at {SS.spread([v for k in ORDER for v in alone[k]])}, depending on the school. That is what the websites of {len(listed)} schools listed on {read}, "
           "and tax or a fee can come on top."),
          ("From what age can children take a surf lesson in Hawaiʻi?",
           "It goes by the school. The youngest age in a group is " + SS.listed(f"{SS.youngest(app[k])} on {of[k]} ({SS.names(young[k])})" for k in ORDER if SS.youngest(app[k]))
           + f". On Oʻahu {SS.names(young['oahu'])} take all ages. Many schools teach a younger child in a private lesson."),
          ("Do you have to know how to swim for a surf lesson?",
           f"At {swim} of the {len(listed)} schools, yes, by their websites. Most of the others do not say, so ask before you book."),
          ("What waves are right for a first lesson?",
           "Small ones. Ask the instructor, and the lifeguard where there is one, stay off the reef at low tide, and skip any day with a High Surf Advisory for that shore.")]
    return shell("beginner-surf-beaches", "Beginner Surf Beaches in Hawaiʻi: Schools and Lesson Prices",
                 f"Where people learn to surf on Kauaʻi, Maui, Oʻahu and the Big Island, and what {len(listed)} schools charge: from {SS.money(min(v for k in ORDER for v in group[k]))} in a group. "
                 "Lifeguards and waves at each beach.",
                 "Beginner surf beaches in Hawaiʻi: where people learn, and what a lesson costs", "Beginner surf",
                 f"These are the {len(items)} beaches on four islands where people learn to surf, from our own records and the websites of {every} surf schools. A place in a group lesson starts at "
                 + SS.listed(f"{SS.money(min(group[k]))} on {of[k]}" for k in ORDER) + ". Each row gives the lifeguard, the waves through the year and the hazard.",
                 body, qa, items)


def access(data):
    """Beach wheelchairs and mats on all four islands. Every fact comes from scripts/data/beach_access.json."""
    d, app = BA.data(), {k: ISL[k]["app"] for k in ORDER}
    rec = {k: {b["id"]: b for b in data[k]} for k in ORDER}
    of = {k: [(rec[k][r["id"]], r) for r in BA.of(app[k]) if not rec[k][r["id"]].get("park_closed")] for k in ORDER}
    lent = {k: [b["id"] for b, r in of[k] if r.get("chair") == "lent"] for k in ORDER}
    # The answers below name the beaches, so they stop the build when the file no longer bears them out.
    if lent != {"kauai": ["lydgate", "poipu"], "maui": [], "oahu": ["ala_moana", "hanauma_bay", "kualoa"], "big-island": []}:
        raise ValueError(f"access: the answers name other beaches than the file: {lent}")
    read = B.human(d["read"])
    intro = {"kauai": "The County lists a beach wheelchair at two parks that are open. It lists one at Salt Pond Park as well, which is closed until further notice.",
             "maui": "The County names one park with a chair, and its page asks people to call first.",
             "oahu": "The City lends the chairs free, for two hours, first come, first served, to a person of up to 300 pounds who brings a second person along. "
                     "At Kualoa you reserve. The mats lie on the sand, most of them to a viewing point and not into the water.",
             "big-island": "We found no beach where the County or the State lends a beach wheelchair, outside of the yearly surf days for people with disabilities. "
                           "Mobility shops rent them. These two have accessible parking, showers and restrooms or paths."}
    body, items = "", []
    for k in ORDER:
        items += [(f"{S.nm(b)}, {ISL[k]['label']}", f"{SITE}{ISL[k]['page'](b['id'])}") for b, _ in of[k]]
        out = "".join(row(ISL[k], b, "".join(f'<span class="rd" style="display:block;margin-top:3px">{e(x)}</span>' for x in (r["say"], r.get("how")) if x), none=True)
                      for b, r in of[k])
        keys = list(dict.fromkeys(s for _, r in of[k] for s in r["src"])) + (["state"] if k == "big-island" else [])
        body += (f'<div class="grp"><h2>{e(ISL[k]["label"])}</h2><p class="note">{e(intro[k])}</p>{out}<p class="note">Read {read}, through web search: {BA.sources(keys)}</p></div>')
    body += ('<div class="grp"><h2>Free beach days with help in the water</h2><p class="note">AccesSurf runs a free Day at the Beach for people with any disability, visitors included, on most first '
             'Saturdays of the month on Oʻahu, with help to swim, float and surf. You register ahead: its calendar has the days and the place. '
             f'{BA.sources(["accessurf"])}</p></div>')
    qa = [("Which beaches in Hawaiʻi lend a free beach wheelchair?",
           "On Oʻahu the City lends them at Ala Moana, Hanauma Bay and, by reservation, Kualoa. On Kauaʻi the County lists one at Lydgate Beach Park and one at Poʻipū Beach Park. On Maui "
           "ask about Kamaʻole Beach Park I at (808) 270-6136. On the Big Island we found none. Call before you go, because a chair can be out of order."),
          ("Do you have to reserve a beach wheelchair on Oʻahu?",
           "At Kualoa yes, at least one day ahead at (808) 768-8980. At Ala Moana and Hanauma Bay it is first come, first served, for two hours."),
          ("Can you go into the water with a beach wheelchair?",
           "Ask the people who lend it. The chairs have wide tires for soft sand. Most of the mats end at a viewing point on the sand. On Oʻahu the City asks that a second person "
           "come along. Look at the surf and ask the lifeguard first."),
          ("Is there a beach wheelchair in Waikīkī?",
           "The City lists beach mats there, by the Duke Kahanamoku statue at Kūhiō Beach and by the Natatorium at Kaimana Beach, and no chair. The nearest chairs are at Ala Moana, "
           "at the two L&L food concessions: (808) 941-8882.")]
    return shell("wheelchair-accessible-beaches", "Wheelchair Accessible Beaches in Hawaiʻi: Free Chairs and Mats",
                 "Where Oʻahu, Kauaʻi and Maui lend a beach wheelchair or lay a mat on the sand, with hours and phone numbers, and what we found on the Big Island.",
                 "Wheelchair accessible beaches in Hawaiʻi: who lends a chair, and where there is a mat", "Wheelchair accessible beaches",
                 "Five beach parks in Hawaiʻi lend a beach wheelchair by their agency's own word: Ala Moana, Hanauma Bay and Kualoa on Oʻahu, Lydgate and Poʻipū on Kauaʻi. "
                 "Call before you go: we have not seen the chairs ourselves, and two more parks have one that may be out of order.",
                 body, qa, items)


# ── checked today: high surf, box jellyfish, brown water, tides ─────────────
# Each page says where the agency posts today's answer and never states that answer itself.
import datetime  # noqa: E402
import build_shore_pages as SH  # noqa: E402
import holiday_page as HP  # noqa: E402
import jellyfish as J  # noqa: E402

SURF_INFO = "https://www.weather.gov/hfo/highsurfinfo"
CFW = "https://forecast.weather.gov/product.php?site=NWS&issuedby=HFO&product=CFW&format=txt&version=1&glossary=0"
CWB_LIST = "https://eha-cloud.doh.hawaii.gov/cwb/#!/landing"
CWB_GEN = "https://health.hawaii.gov/cwb/clean-water-branch-home-page/general-health-advisory/"
# NWS Honolulu high surf criteria, full face heights in feet, read from SURF_INFO on 21 Dec 2026.
SURF_READ = "2026-12-21"      # the day SURF_ROWS was read there
SURF_ROWS = [("North facing shores", 15, 25), ("West facing shores, Hawaiʻi Island", 8, 12),
             ("West facing shores, other islands", 12, 20), ("South facing shores", 10, 15), ("East facing shores", 10, 15)]


def links(pairs):
    return " &middot; ".join(f'<a href="{h}">{e(t)}</a>' for h, t in pairs)


def island_hubs():
    return links((ISL[k]["hub"], f'{ISL[k]["label"]} beaches today') for k in ORDER)


def standing(rel):
    """A page as it stands, or nothing."""
    return (ROOT / rel).read_text(encoding="utf-8") if (ROOT / rel).exists() else ""


# The alerts in effect. scripts/page_alert.mjs writes them for the daily job (high_surf_now in scripts/prerender_conditions.py), and the
# browser reads them again when the page is opened. This builder keeps what is there.
def alerts_now(rel=P.HIGH_SURF):
    m = P.NOW_RE.search(standing(rel))
    return m.group(0) if m else '<section class="grp" id="alerts-now"></section><!--/alerts-now-->'


def high_surf(data):
    trs = "".join(f"<tr><td>{e(s)}</td><td>{a} feet</td><td>{w} feet</td></tr>" for s, a, w in SURF_ROWS)
    facing = ""
    for k in ORDER:
        n = {s: sum(1 for b in data[k] if S.shore(b) == s) for s in ("north", "east", "south", "west")}
        facing += (f'<li><strong>{e(ISL[k]["label"])}:</strong> {n["north"]} north facing, {n["east"]} east facing, '
                   f'{n["south"]} south facing and {n["west"]} west facing beaches. <a href="{ISL[k]["hub"]}">Today\'s readings for each</a>.</li>')
    body = (f'{alerts_now()}\n<div class="grp"><h2>Where the official alert is posted</h2><p class="note">The National Weather Service office in Honolulu '
            f'issues every High Surf Advisory and High Surf Warning for Hawaiʻi. Its <a href="{CFW}" rel="noopener">Coastal Hazard Message</a> '
            f'names the shores of each island that are under one and when it ends. The <a href="{NWS_SURF}" rel="noopener">surf forecast</a> '
            'gives expected wave heights by shore for today and tomorrow.</p>'
            '<p class="note">This page reads the alerts each time you open it. To tell which beaches one covers, OceanSafe compares the shores and the '
            'forecast zones it names with the zone each beach is in and the way it faces. We have no beaches on Molokaʻi, Lānaʻi and Niʻihau, '
            f'so for those read the Coastal Hazard Message.</p><p class="note">Each OceanSafe beach page shows the alert in force for that beach: {island_hubs()}.</p></div>'
            '<div class="grp"><h2>How big the surf has to be, by shore</h2>'
            f'<table class="rd"><tr><th>Shore</th><th>Advisory at</th><th>Warning at</th></tr>{trs}</table>'
            f'<p class="note">Wave face heights from the <a href="{SURF_INFO}" rel="noopener">National Weather Service Honolulu high surf criteria</a>, '
            f'read {B.human(SURF_READ)}.</p></div>'
            f'<div class="grp"><h2>Which beaches face which shore</h2><ul class="list">{facing}</ul>'
            '<p class="note">North facing shores get the big swells from November through April, and south facing shores get them in summer. '
            'See <a href="/hawaii/calm-beaches-in-winter">the calm side in winter</a> and <a href="/seasons/">beaches by season</a>.</p></div>'
            '<div class="grp"><h2>If your shore is named</h2><p class="note">An advisory or warning for the shore you are going to means stay out of the water there. '
            'Pick a beach on a shore that is not named, with a lifeguard tower, and ask the lifeguard before you get in. '
            '<a href="/hawaii/lifeguarded-beaches">The lifeguarded beaches OceanSafe lists on the four islands</a> are on one page.</p>'
            '<p class="note">An alert does not close a beach by itself. Which beach parks are closed: '
            f'{links((f"/hawaii/{closed_slug(k)}", ISL[k]["label"]) for k in ORDER)}.</p></div>')
    qa = [("Is there a high surf warning in Hawaiʻi today?",
           "The list at the top of this page is read from the National Weather Service each time you open it. It has every High Surf Advisory and High Surf "
           "Warning in effect on Kauaʻi, Maui, Oʻahu and Hawaiʻi Island, the shores each one names, when it ends and the beaches it covers. "
           "The official text is the Coastal Hazard Message at weather.gov/hfo."),
          ("What is the difference between a High Surf Advisory and a High Surf Warning?",
           "The size of the waves. On north facing shores the National Weather Service issues an advisory at 15 foot faces and a warning at 25. "
           "On south and east facing shores it is 10 and 15. On west facing shores it is 12 and 20, or 8 and 12 on Hawaiʻi Island."),
          ("Which shores get high surf in winter?",
           "North facing shores, from November through April. South facing shores get their large swells in summer."),
          ("Can I swim on another shore during a warning?",
           "A warning names shores, not whole islands. Read which shores are named, pick a beach on a shore that is not, choose one with a lifeguard tower and ask the lifeguard.")]
    lede = ("High surf alerts in Hawaiʻi are issued by shore, not by island. Here is every High Surf Advisory and High Surf Warning in effect, "
            "the shores it names, when it ends, and the beaches on our map that it covers.")
    return P.with_css(shell("high-surf-warning-today", "High Surf Warning Today in Hawaiʻi: Which Beaches | OceanSafe",
                            "Every High Surf Advisory and Warning in effect in Hawaiʻi, island by island: the shores each one names, when it ends and the "
                            "beaches on our map that it covers.",
                            "High surf warning today in Hawaiʻi: which shores and beaches", "High surf warning today", lede, body, qa, []))


def jellyfish():
    moons, now = J.windows(TODAY), datetime.date.fromisoformat(TODAY)
    span, when = J.span(moons), J.when(moons, now)
    rows = "".join(f'<a class="row" href="/{k}/beaches/box-jellyfish-calendar-{k}"><span class="rdot rn"></span><span class="rmain"><span class="rnm">'
                   f'{e(ISL[k]["label"])} calendar and beaches</span></span><span class="rarrow">→</span></a>' for k in ORDER)
    signs = [r for _, r in J.every()]
    on = J.in_time(signs)
    none = [ISL[k]["label"] for k in ORDER if not J.warnings(ISL[k]["app"])]
    found = (f"We searched news reports and county releases and found {len(signs)} times since {signs[-1]['day']:%B %Y} that a sign for box jellyfish went up at a beach in "
             f"Hawaiʻi, a beach was closed for them or people were told to stay out. {len(on)} of them came {J.spread(on)}.")
    body = (f'<div class="grp"><h2>Dates for {span}</h2>{J.table(moons)}'
            '<p class="note">Dates in Hawaiʻi time, worked out from the moon. A moon pattern, not a forecast or a sighting. '
            'They can come a day early or late, or on other days. Look for posted signs and ask the lifeguard.</p></div><!--/jelly-dates-->'
            f'{J.first_aid_block()}'
            f'<div class="grp"><h2>Each island\'s calendar, with the beaches on those sides</h2>{rows}</div>'
            f'<div class="grp"><h2>On which day after the full moon warnings went up</h2><p>{e(found)}</p>{J.by_day_table()}'
            f'<p class="note">Found by web search on {J.human(J.READ)}. {f"We found none for {e(J.listed(none))}. " if none else ""}The list is not complete: a sign can go up '
            'without a news report. Every warning, with its first day, '
            f'its beaches, its full moon and its report, is in one table file: <a href="/{J.FILE}">box-jellyfish-signs.csv</a>. You may use it. Please name OceanSafe as the '
            'source, with a link to this page.</p></div>'
            '<div class="grp"><h2>Who publishes the dates</h2>'
            f'<p class="note">The <a href="{J.AQUARIUM}" rel="noopener">Waikīkī Aquarium</a> publishes a box jellyfish calendar. It is watched from Waikīkī on Oʻahu '
            'and marks days 8, 9 and 10 after the full moon as high probability, with days 7 and 11 as low. '
            f'The State\'s <a href="{J.STATE}" rel="noopener">Hawaiʻi Ocean Safety</a> site says box jellyfish come to south and leeward shores 9 to 10 days after the full moon. '
            f'We found no agency calendar for Kauaʻi, Maui or Hawaiʻi Island as of {J.human(J.READ)}, so the dates for those islands are the same moon pattern, not a local count.</p>'
            f'<p class="note">The counts at Waikīkī, 14 years of them, are in <a href="{J.COUNTS}" rel="noopener">a study in PLoS ONE, 2013</a>, which we read about through web search.</p></div>'
            '<div class="grp"><h2>On the day</h2><p class="note">Lifeguards post a sign when box jellyfish are in the water. '
            'A sign at the beach outranks any calendar. '
            f'Beaches on other sides of each island are listed by island: {island_hubs()}.</p></div>')
    qa = [("When are box jellyfish in Hawaiʻi?",
           "Usually 8 to 12 days after each full moon, most often days 8 to 10, on south and leeward shores. "
           f"{when}. The table on this page lists each window for the next 12 months."),
          ("Which beaches in Hawaiʻi get box jellyfish?",
           "The State says south and leeward shores. " + " ".join(J.places(ISL[k]["app"]) for k in ("oahu", "kauai", "big-island"))
           + " Each island's page lists its beaches on those sides."),
          J.SEASON, J.HOUR, J.STUNG,
          ("Is there an official box jellyfish calendar?",
           "The Waikīkī Aquarium publishes one for Oʻahu and marks days 8 to 10 after the full moon as high probability. The State's Hawaiʻi Ocean Safety site says 9 to 10 days. "
           "We found no agency calendar for the other islands."),
          ("Are box jellyfish there on other days?",
           "They can be. The Waikīkī Aquarium says its dates are estimates and that jellyfish may be present any day. Read the posted signs and ask the lifeguard.")]
    lede = ("Box jellyfish come to Hawaiʻi's south and leeward shores on a moon cycle, usually 8 to 12 days after a full moon. "
            f"{when}. Of the {len(signs)} warnings we found since {signs[-1]['day'].year}, {len(on)} came {J.spread(on)}.")
    body += video_block("jelly")
    return shell("box-jellyfish-calendar", fit(f"Hawaiʻi Box Jellyfish Calendar {span}: Four Islands | OceanSafe"),
                 J.describe("in Hawaiʻi", moons, now, "What to do about a sting, and where warnings went up.", "First aid, and where warnings went up."),
                 f"Hawaiʻi box jellyfish calendar {span}", "Box jellyfish calendar", lede, body, qa, [], [J.dataset(TODAY)])


# The State's list as it stands. scripts/water_now.mjs writes it for the daily job (brown_water_now in scripts/prerender_conditions.py), and
# assets/water-now.js reads it again when the page is opened. This builder keeps what is there.
# Where advisories were posted most often and how long they lasted is counted from scripts/data/brown_water_history.json, every one since
# May 2023. scripts/brown_water_history.mjs brings that file up to date.
HISTORY = json.loads((ROOT / "scripts/data/brown_water_history.json").read_text(encoding="utf-8"))
HISTORY_ROWS = 10


def brown_slug(k):
    return f"brown-water-advisory-{k}"


def water_now(rel):
    m = P.WATER_NOW_RE.search(standing(rel))
    return m.group(0) if m else '<section class="grp" id="water-now"></section><!--/water-now-->'


def brown_past(key, near):
    """The counts for one island: every advisory posted for it, the beaches in the area of the ones that name a shore, how many days the closed
    ones were open. near: beach id -> its record on our map."""
    k = ISL[key]["app"]
    days = lambda x: (datetime.date.fromisoformat(x["closed"]) - datetime.date.fromisoformat(x["posted"])).days
    here = [x for x in HISTORY["events"] if x["island"] == k]
    by = {}
    for x in here:
        for b in x["beaches"]:
            if b in near:
                by.setdefault(b, []).append(x["posted"])
    top = sorted(by.items(), key=lambda kv: (-len(kv[1]), S.nm(near[kv[0]])))
    least = max(3, len(top[HISTORY_ROWS - 1][1]) if len(top) >= HISTORY_ROWS else 0)      # a tie at the last row is not cut in two
    done = sorted(days(x) for x in here if x["closed"])
    return {"n": len(here), "wide": sum(x["wide"] for x in here), "top": [(b, l) for b, l in top if len(l) >= least],
            "half": done[(len(done) - 1) // 2], "long": sum(d > 30 for d in done), "done": len(done)}


def brown_water(data, key):
    isl = ISL[key]
    lab = isl["label"]
    rows = sorted([b for b in data[key] if b.get("stream")], key=lambda b: (b["r"], S.nm(b)))
    items = [(f"{S.nm(b)}, {lab}", f"{SITE}{isl['page'](b['id'])}") for b in rows]
    other = links((f"/hawaii/{brown_slug(k)}", ISL[k]["label"]) for k in ORDER if k != key)
    near = {b["id"]: b for b in data[key]}
    old = brown_past(key, near)
    since, read = (datetime.date.fromisoformat(HISTORY[x]) for x in ("since", "read"))
    span = f"between {since:%B} {since.day}, {since.year} and {read:%B} {read.day}, {read.year}"
    trs = "".join(f'<tr><td><a href="{isl["page"](b)}">{e(S.nm(near[b]))}</a></td><td>{len(l)}</td><td>{e(B.human(max(l)))}</td></tr>' for b, l in old["top"])
    lasted = (f"Of the {old['done']} brown water advisories the State posted for {lab} {span} and has closed since, half were closed within {old['half']} days"
              + (f" and {old['long']} stayed open for more than 30" if old["long"] > 1 else "") + ".")
    body = (f'{water_now(f"hawaii/{brown_slug(key)}.html")}\n<div class="grp"><h2>What the advisory says</h2>'
            f'<p class="note">The Department\'s advisories say to stay out of water that looks brown or murky, '
            'especially after storms or heavy rain, and to stay out for 48 to 72 hours after the rain stops and the beach has had full sunshine. '
            'It also warns about leptospirosis in streams and other fresh water. '
            f'The Department\'s <a href="{CWB_GEN}" rel="noopener">general advisory page</a> says storm runoff can carry sewage, micro-organisms and chemicals into coastal water.</p></div>'
            f'<div class="grp"><h2>Where they are posted most often on {e(lab)}</h2>'
            f'<p class="note">The State posted {old["n"]} brown water advisories for {e(lab)} {span}'
            + (f', {old["wide"]} of them for the whole island' if old["wide"] else "") + '. These beaches were in the area of the others most often.</p>'
            f'<table class="rd"><tr><th>Beach</th><th>Advisories</th><th>Latest posted</th></tr>{trs}</table>'
            f'<p class="note">{e(lasted)}</p>'
            '<p class="note">Counted from the State\'s own list. A beach counts when the area the State drew on its map covers the beach or comes within 500 meters of it. '
            'The number says how often an advisory was posted there, not how clean the water is on any day.</p></div>'
            f'<div class="grp"><h2>{len(rows)} {e(lab)} beaches with a stream in the record</h2>'
            '<p class="note">Runoff reaches the ocean at stream and river mouths. These are the beaches whose OceanSafe record notes a stream. '
            'A beach that is not here can still be under an advisory. Hazard warnings are on the beach pages.</p>'
            + "".join(row(isl, b, hz=False) for b in rows) + "</div>"
            '<div class="grp"><h2>Where this list comes from</h2><p class="note">The State Department of Health Clean Water Branch posts every advisory on its '
            f'<a href="{CWB_LIST}" rel="noopener">water quality advisories page</a>. OceanSafe reads that list again when this page is opened, from a copy that is up to 45 minutes old. '
            'The State\'s page is the official one.</p>'
            f'<p class="note">The page of a beach shows its advisory with today\'s rain, waves and wind: <a href="{isl["hub"]}">{e(lab)} beaches today</a>. '
            'For the other checks, see <a href="/hawaii/check-a-beach-before-you-go">how to check a beach before you go</a>. '
            f'Which beach parks are closed: <a href="/hawaii/{closed_slug(key)}">{e(lab)} beach closures today</a>. '
            f'Brown water on the other islands: {other}.</p></div>')
    qa = [(f"Is there a brown water advisory on {lab} today?",
           f"The top of this page lists every water advisory the State Department of Health has open on {lab}, place by place, with the day each was posted and the time the list was read. "
           "An advisory stays open until the State closes it, so one from weeks ago can still count."),
          (f"Which {lab} beaches get brown water advisories most often?",
           f"The State's list names these most {span}: " + ", ".join(f"{S.nm(near[b])} {len(l)}" for b, l in old["top"][:5]) + ". That is how often one was posted there, not how clean the water is on any day."),
          ("How long does a brown water advisory last?", lasted),
          ("How long should I stay out after heavy rain?",
           "The Department's advisories say to stay out of brown or murky water, and to stay out for 48 to 72 hours after the rain stops and the beach has had full sunshine."),
          ("What is in brown water?",
           "The Department of Health says storm runoff can carry sewage, micro-organisms and chemicals. Its advisories also warn about leptospirosis in fresh water."),
          (f"Which {lab} beaches have a stream?",
           f"OceanSafe's records note a stream at {len(rows)} {lab} beaches: {', '.join(S.nm(b) for b in rows)}.")]
    lede = (f"Every water advisory the State has open on {e(lab)}, place by place, with the day it was posted. After heavy rain streams carry runoff into the ocean, "
            "and an advisory stays open until the State closes it.")
    body += video_block("brown") + '\n<script src="/assets/water-now.js" defer></script>'
    return P.with_css(shell(brown_slug(key), f"Brown Water Advisory {lab} Today: Which Beaches | OceanSafe",
                            f"The State's open water advisories on {lab}, by beach and posting day. Where brown water is posted most often, how long it lasts and when to stay out.",
                            f"Brown water advisory on {lab} today: which beaches", f"Brown water, {lab}", lede, body, qa, items))


# ── closed beaches ──────────────────────────────────────────────────────────
# What the counties and the State list as closed, read by hand into scripts/data/closures.json. The parts that go by the day are in
# scripts/closures.py, and the daily job writes them again (closures_now in scripts/prerender_conditions.py), with the surf alerts of the
# island and the State's water advisories. This builder keeps the last two as they stand in the page.
PLACE = {**{k: ISL[k]["label"] for k in ORDER}, "big-island": "Big Island"}      # the name people search by
H1_RE = re.compile(r"<h1[^>]*>(.*?)</h1>", re.S)
SHARK = [("https://dlnr.hawaii.gov/blog/2015/03/18/nr15-047/", "March 2015"), ("https://dlnr.hawaii.gov/blog/2023/10/03/nr23-166/", "October 2023")]


def closed_slug(key):
    return C.SLUG[ISL[key]["app"]]


def closed_desc(k):
    """The search description: the closed parks by name with the day they were read, then as much as fits of what else is there."""
    parks, _ = C.now_on(k, C.READ)
    short = lambda x: C.name(k, x).split(" (")[0].replace(" in Hilo", "").replace(" State Park", "").replace(" Beach Park", "").replace("Queen's Bath", "")   # noqa: E731
    gone, unsure = ([n for x in parks if x["k"] == kind and (n := short(x))] for kind in ("closed", "unsure"))
    said = ([f"{C.listed(gone)} closed"] if gone else ["no park listed as closed for long"]) + ([f"{C.listed(unsure)} not confirmed open"] if unsure else [])
    head = f"As of {C.human(C.READ)}: {', '.join(said)}."
    return next(d for d in (f"{head} {more}" for more in ("With each source, today's surf alerts and water advisories.", "With today's surf alerts and water advisories.",
                                                          "With surf alerts and water advisories.", "With today's surf alerts.")) if len(d) <= 160)


def closures(data, key):
    data, k, isl, name = data[key], ISL[key]["app"], ISL[key], PLACE[key]
    lab, here, gov = isl["label"], C.DATA["islands"][k], "City" if key == "oahu" else "County"
    rel, day, read = f"hawaii/{closed_slug(key)}.html", datetime.date.fromisoformat(TODAY), C.human(C.READ)
    old = standing(rel)
    part = lambda which: C.written(which, k, day, old)      # noqa: E731
    shut = [t for t in json.loads((ROOT / "netlify/functions/data/beaches.json").read_text(encoding="utf-8"))["trails"]
            if t["island"] == k and t.get("status") in ("closed", "partial")]
    trails = "".join(f'<li><a href="/{key}/trails/{t["id"].replace("_", "-")}">{e(t["name"])}</a>: {e(TR.closure(t))}. {e(t["status_note"])} Source: {C.out(t["status_source"], C.host(t["status_source"]))}.</li>' for t in shut)
    guides = "".join(f'<a class="row" href="/{f.relative_to(ROOT).with_suffix("").as_posix()}"><span class="rdot rn"></span><span class="rmain"><span class="rnm">{H1_RE.search(f.read_text(encoding="utf-8"))[1]}</span></span>'
                     '<span class="rarrow">→</span></a>' for g in ("is-*-open-today.html", "*-reservations.html")
                     for f in sorted((ROOT / ("guide" if key == "kauai" else f"{key}/guide")).glob(g)))
    past = "".join(f'<li><strong>{e(x["when"])}.</strong> {e(x["text"])} {C.out(x["url"], x["label"])}.</li>' for x in here["past"])
    post = "".join(f'<li><strong>{e(x["what"])}:</strong> {e(x["text"])}. {C.out(x["url"], x["label"])}.</li>' for x in here["post"])
    other = links((f"/hawaii/{closed_slug(o)}", PLACE[o]) for o in ORDER if o != key)
    sharks = "After a shark bite or a sighting, a beach is typically closed until noon of the next day, for a mile to each side, and for longer when sharks are still seen."
    body = (f'<div class="grp"><h2>Which {e(name)} beaches are closed today?</h2>{part("closed")}'
            f'<p class="note">We found no agency here with a live feed of park closures. On {read} we went through what the {gov}, the State and the local news say, by web search, '
            f'and each closure below names its source. {e(here.get("rest", ""))}</p>'
            '<p class="note">A lifeguard can close a beach for the day, for big surf or because of a shark, and that stands on none of these lists. Read the signs when you get there.</p></div>\n'
            f'{alerts_now(rel)}\n{water_now(rel)}\n<!--/closures-now-->\n{part("parks")}\n{part("days")}\n'
            + (f'<div class="grp"><h2>Closed trails on {e(lab)}</h2><ul class="list">{trails}</ul></div>\n' if trails else "")
            + f'<div class="grp"><h2>Is it open today? One page for each</h2>{guides}</div>\n'
            f'<div class="grp"><h2>Who closes a beach</h2><ul class="list">'
            f'<li>The {gov} closes its beach parks, and its lifeguards can close a beach at any hour, for surf or because of a shark.</li>'
            '<li>State Parks closes the state parks, for storms, for dangerous surf and for repairs.</li>'
            f'<li>{sharks} State Department of Land and Natural Resources, {" and ".join(C.out(u, w) for u, w in SHARK)}.</li>'
            '<li>A High Surf Warning comes from the National Weather Service and a water advisory from the State Department of Health. Neither locks a gate. Both mean stay out of the water, '
            'and a park that is open does not change that.</li></ul></div>\n'
            f'<div class="grp"><h2>Earlier closures on {e(lab)}, and warnings without one</h2><ul class="list">{past}</ul></div>\n'
            f'<div class="grp"><h2>Where closures are posted</h2><ul class="list">{post}</ul></div>\n{part("others")}\n'
            f'<div class="grp"><h2>How this page is kept</h2><p class="note">The surf alerts and the State\'s water advisories are read again each time this page is opened. The closures were last read on {read}. '
            f'If a sign or a gate says something else, go by the sign. Closures on the other islands: {other}. '
            f'The waves and the wind at every beach right now: <a href="{isl["hub"]}">{e(lab)} beaches today</a>.</p></div>'
            '\n<script src="/assets/water-now.js" defer></script>')
    # What the answer below says stays right until the next reading: it names the day, and leaves out a closing with a last day of its own.
    gone, unsure, some, away = ([x for x in here["parks"] if x["k"] == kind] for kind in C.HEADS)
    set_days = [x for x in here["days"] if x.get("say") and "until" not in x]
    named, said = {i for x in here["parks"] + set_days for i in C.ids(x)}, lambda l: C.listed([C.name(k, x) for x in l])
    qa = [(f"Are {name} beaches open today?",
           f"On {read} we found {said(gone) if gone else 'no beach park'} listed as closed until further notice"
           + (f", and no word that {said(unsure)} had opened again" if unsure else "") + ". "
           + (f"{said(set_days)} {'are' if len(set_days) > 1 else 'is'} open with set days, set hours or a reservation. " if set_days else "")
           + "".join(f"{C.name(k, x)} is open in part: {x['say']}. " for x in some)
           + "".join(f"People are asked to stay away from {C.name(k, x)}{' ' + x['say'] if x.get('say') else ''}. " for x in away)
           + f"The other {len(data) - len(named)} beaches on our map were on no list of closures. The top of this page has the list for today. An open beach can still have surf or currents that call for staying out."),
          ("Does a High Surf Warning close the beach?",
           f"Not by itself. The National Weather Service issues the warning, and it means stay out of the water. The {gov}, its lifeguards or State Parks decide whether a beach is closed. " + here["warning"]),
          ("Does a brown water advisory close the beach?",
           "No. The State Department of Health asks people to stay out of water that looks brown or murky, and the advisory locks no gate. It stays open until the State lifts it."),
          ("How long is a beach closed after a shark sighting?", f"{sharks} {here['shark']}".strip() if here.get("shark") else sharks),
          (f"Where do I check whether a beach park on {lab} is open?",
           " ".join(f"{x['what']}: {x['text']} ({x['label']})." for x in here["post"]))]
    lede = (f"Which beach parks on {e(lab)}{' (the Big Island)' if key == 'big-island' else ''} are closed, who says so and on which day, with the surf alerts and the State's water advisories in effect right now.")
    title = next(x for x in (f"{name} Beach Closures Today: What Is Open{more} | OceanSafe" for more in (" and Closed", "")) if len(x) <= 65)
    return P.with_css(shell(closed_slug(key), title, closed_desc(k), f"{name} beach closures today: what is open and what is closed", f"Beach closures, {name}", lede, body, qa, []))


# ── tides ───────────────────────────────────────────────────────────────────
TIDE_FILE = ROOT / "scripts/data/tides.json"
TIDES = json.loads(TIDE_FILE.read_text(encoding="utf-8")) if TIDE_FILE.exists() else None
TIDE_DAYS = 30
NOAA_ST = "https://tidesandcurrents.noaa.gov/noaatidepredictions.html?id="
# One line on where each station sits. Plain geography, nothing about any beach.
TIDE_WHERE = {"1611400": "in Nāwiliwili Harbor at Līhuʻe, on Kauaʻi's east side",
              "1611683": "in Hanalei Bay, on Kauaʻi's north shore",
              "1612340": "in Honolulu Harbor, on Oʻahu's south shore",
              "1612480": "on Moku o Loʻe in Kāneʻohe Bay, on Oʻahu's windward side",
              "1615680": "in Kahului Harbor, on Maui's north shore",
              "1615202": "at Mākena, in South Maui",
              "1617760": "in Hilo Bay, on the east side of Hawaiʻi Island",
              "1617433": "in Kawaihae Harbor, on the Kohala coast of Hawaiʻi Island"}


def tide_slug(st):
    return f"tide-times-{TIDES['stations'][st]['slug']}"


def clock(t):
    h, m = int(t[11:13]), t[14:16]
    return f"{h % 12 or 12}:{m} {'am' if h < 12 else 'pm'}"


def tide_page(st):
    s = TIDES["stations"][st]
    lab = ISL[s["island"]]["label"]
    fetched = datetime.date.fromisoformat(TIDES["fetched"])
    start = datetime.date.fromisoformat(TODAY)
    by = {}
    for t, v, kind in s["hilo"]:
        by.setdefault(t[:10], []).append((t, v, kind))
    # Every day NOAA has given us goes into the page. The script below shows the next
    # TIDE_DAYS from the reader's today, so the table stays full between rebuilds.
    days = sorted(d for d in by if d >= start.isoformat())
    if len(days) < TIDE_DAYS:
        raise ValueError(f"tides.json has under {TIDE_DAYS} days left for {s['name']}: run scripts/fetch_tides.py")
    ft = lambda v: f"{v:.1f}".replace("-0.0", "0.0")
    trs = ""
    for day in days:
        dd = datetime.date.fromisoformat(day)
        hi = ", ".join(f"{clock(t)} ({ft(v)} ft)" for t, v, kind in by[day] if kind == "H") or "none"
        lo = ", ".join(f"{clock(t)} ({ft(v)} ft)" for t, v, kind in by[day] if kind == "L") or "none"
        trs += f'<tr data-d="{day}"><td>{J.fmt(dd)}</td><td>{hi}</td><td>{lo}</td></tr>'
    span = [v for day in days for _, v, _ in by[day]]
    kind = ("NOAA works these out from a reference station and applies a time and height offset for this spot."
            if s["kind"] == "S" else "NOAA works these out from the tide record at this station.")
    same = links((f"/hawaii/{tide_slug(o)}", TIDES["stations"][o]["name"]) for o in TIDES["stations"] if o != st)
    body = (f'<div class="grp"><h2>High and low tides, next {TIDE_DAYS} days</h2>'
            f'<table class="rd" id="tides"><tr><th>Day</th><th>High tide</th><th>Low tide</th></tr>{trs}</table>'
            f'<p class="note">Predictions from <a href="{NOAA_ST}{st}" rel="noopener">NOAA station {st}, {e(s["name"])}</a>, fetched {SH.human(fetched)}. '
            'Times are Hawaiʻi Standard Time. Heights are in feet above mean lower low water, the average of the lower low tide each day.</p></div>'
            f'<p class="note" id="tides-none" hidden>This table has run out of days. NOAA has today\'s predictions for <a href="{NOAA_ST}{st}" rel="noopener">station {st}</a>.</p>'
            '<script>(function(){var n=Date.now()-36e6,t=new Date(n).toISOString().slice(0,10),'
            f'z=new Date(n+{TIDE_DAYS - 1}*864e5).toISOString().slice(0,10),c=0;'
            'document.querySelectorAll("#tides tr[data-d]").forEach(function(r){var d=r.getAttribute("data-d");'
            'if(d<t||d>z)r.hidden=true;else c++});'
            'if(!c){document.getElementById("tides").hidden=true;document.getElementById("tides-none").hidden=false}})()</script>'
            '<div class="grp"><h2>What these numbers are</h2>'
            f'<p class="note">The station is {e(TIDE_WHERE[st])}. {kind} They are predictions, not measurements. '
            'Wind, swell and rain move the real water level up or down, and a tide table says nothing about waves or currents. '
            f'For those, see <a href="{ISL[s["island"]]["hub"]}">{e(lab)} beaches today</a>.</p></div>'
            f'<div class="grp"><h2>Other stations</h2><p class="note">{same}. <a href="/hawaii/tide-times">All eight stations are listed on one page</a>.</p></div>')
    qa = [(f"What time is high tide at {s['name']} today?",
           f"The table on this page lists each day's high and low tides for {s['name']}, {lab}, from NOAA's predictions. NOAA's own page for station {st} has the same predictions and a tide curve."),
          ("How big are the tides here?",
           f"Small. From {SH.human(datetime.date.fromisoformat(days[0]))} to {SH.human(datetime.date.fromisoformat(days[-1]))}, NOAA's predicted highs and lows for {s['name']} run from {min(span):.1f} to {max(span):.1f} feet above mean lower low water."),
          ("Does low tide mean calm water?",
           "No. Tide is the height of the water. Waves, wind and currents are separate from the tide. Ask the lifeguard about the water that day.")]
    lede = (f"Predicted high and low tides for {e(s['name'])}, {e(lab)}, for the next {TIDE_DAYS} days, from the NOAA tide station there.")
    return shell(tide_slug(st), f"{s['name'].split(',')[0]} Tide Times: {lab} High and Low Tides | OceanSafe",
                 f"High and low tide times for {s['name']}, {lab}, for the next {TIDE_DAYS} days. NOAA predictions in Hawaiʻi time, with heights in feet.",
                 f"Tide times for {s['name']}, {lab}", f"Tides, {s['name'].split(',')[0]}", lede, body, qa, [])


def tide_hub():
    rows = ""
    for k in ORDER:
        for st, s in TIDES["stations"].items():
            if s["island"] == k:
                rows += (f'<a class="row" href="/hawaii/{tide_slug(st)}"><span class="rdot rn"></span><span class="rmain"><span class="rnm">{e(s["name"])}, {e(ISL[k]["label"])}</span>'
                         f'<span class="rd">NOAA station {st}, {e(TIDE_WHERE[st])}</span></span><span class="rarrow">→</span></a>')
    allv = [v for x in TIDES["stations"].values() for _, v, _ in x["hilo"]]
    body = (f'<div class="grp"><h2>Eight stations, two per island</h2>{rows}</div>'
            '<div class="grp"><h2>Reading a Hawaiʻi tide table</h2><p class="note">Most days have two high tides and two low tides of different heights. '
            f'In the predictions NOAA gave on {SH.human(datetime.date.fromisoformat(TIDES["fetched"]))} for these eight stations, through {SH.human(datetime.date.fromisoformat(TIDES["through"]))}, '
            f'every high and low falls between {min(allv):.1f} and {max(allv):.1f} feet. Heights are measured from mean lower low water. '
            'A tide table gives the height of the water, not waves or currents, and wind and swell change the real level. '
            f'For waves and wind at a beach: {island_hubs()}.</p></div>')
    qa = [("Where do Hawaiʻi tide times come from?",
           "NOAA's Center for Operational Oceanographic Products and Services publishes tide predictions for stations on each island. The pages here print its predicted highs and lows."),
          ("Which tide station should I use?",
           "The one nearest your beach on the same side of the island. NOAA's predicted times and heights are not the same from one station to the next, even on one island.")]
    return shell("tide-times", "Hawaiʻi Tide Times: 8 NOAA Stations on Four Islands | OceanSafe",
                 "Tide times for Hawaiʻi from eight NOAA stations: Nāwiliwili and Hanalei on Kauaʻi, Honolulu and Kāneʻohe Bay on Oʻahu, Kahului and Mākena on Maui, Hilo and Kawaihae on Hawaiʻi Island.",
                 "Hawaiʻi tide times by station", "Tide times",
                 "High and low tide times for eight NOAA tide stations on Kauaʻi, Oʻahu, Maui and Hawaiʻi Island, each on its own page.", body, qa, [])


# Pages whose answer changes by the day. Listed in their own group on the hub.
DAILY = ([("high-surf-warning-today", "High surf warning today: which shores")]
         + [(closed_slug(k), f"Beach closures today, {PLACE[k]}") for k in ORDER] + [
          ("box-jellyfish-calendar", "Box jellyfish calendar, four islands")]
         + [(brown_slug(k), f'Brown water advisory, {ISL[k]["label"]}') for k in ORDER]
         + ([("tide-times", "Tide times by station")] if TIDES else []))


def daily_pages(data):
    """{path: the function that writes the page}"""
    pages = {"hawaii/high-surf-warning-today.html": lambda: high_surf(data), "hawaii/box-jellyfish-calendar.html": jellyfish,
             **{f"hawaii/{brown_slug(k)}.html": lambda k=k: brown_water(data, k) for k in ORDER},
             **{f"hawaii/{closed_slug(k)}.html": lambda k=k: closures(data, k) for k in ORDER}}
    if TIDES:
        pages["hawaii/tide-times.html"] = tide_hub
        pages.update({f"hawaii/{tide_slug(st)}.html": lambda st=st: tide_page(st) for st in TIDES["stations"]})
    return pages


VS = [(pair_slug(a, b), " vs ".join("Big Island" if k == "big-island" else SHORT[k] for k in (a, b))) for a, b in PAIRS]
PAGES = [("lifeguarded-beaches", "Lifeguarded beaches, four islands"),
         ("calm-beaches-in-winter", "Calm side in winter"),
         ("waves-by-month", "Waves by month, beach by beach"),
         (BT.STATEWIDE[7:-5], "Best time to visit: crowds and prices by month"),
         ("check-a-beach-before-you-go", "Check a beach before you go"),
         ("waterfalls", "Waterfalls, four islands"),
         ("state-park-fees", "What the parks charge visitors"),
         (HP.SLUG, "Open on holidays: sights, shops and buses"),
         ("black-sand-beaches", "Black sand beaches"),
         ("beginner-surf-beaches", "Beginner surf beaches"),
         (BA.PAGE[8:], "Wheelchair accessible beaches")] + VS


def hub():
    rows = "".join(f'<a class="row" href="/hawaii/{s}"><span class="rdot rn"></span><span class="rmain"><span class="rnm">{e(t)}</span></span>'
                   '<span class="rarrow">→</span></a>' for s, t in PAGES)
    daily = "".join(f'<a class="row" href="/hawaii/{s}"><span class="rdot rn"></span><span class="rmain"><span class="rnm">{e(t)}</span></span>'
                    '<span class="rarrow">→</span></a>' for s, t in DAILY)
    isl = "".join(f'<a class="row" href="{ISL[k]["hub"]}"><span class="rdot rn"></span><span class="rmain"><span class="rnm">{e(ISL[k]["label"])} beaches today</span></span>'
                  '<span class="rarrow">→</span></a>' for k in ORDER)
    return shell("", "Hawaiʻi beaches on all four islands: lifeguards, winter, before you go | OceanSafe",
                 "Pages that cover Kauaʻi, Maui, Oʻahu and Hawaiʻi Island together: every lifeguarded beach, the calm side in winter, waterfalls, black sand, and each island compared with the others.",
                 "Hawaiʻi beaches, all four islands", "", "Pages that answer the same question for Kauaʻi, Maui, Oʻahu and Hawaiʻi Island at once.",
                 f'<div class="grp">{rows}</div><div class="grp"><h2>Check today</h2>{daily}</div>'
                 f'<div class="grp"><h2>One island at a time</h2>{isl}</div>', [], [])


STYLE = T.hub_style() + B.EXTRA_STYLE + "table.rd{display:table}ol.list li{margin-bottom:8px}\n"


def build(only=()):
    """Every page, or with `only` the pages whose file name starts with one of its words, and every address for the sitemap.
    A page that is not asked for is not made: the daily job wants the box jellyfish calendar, and must not stop at a tide table that has run out."""
    data = {k: beaches(k) for k in ORDER}
    make = {"hawaii/lifeguarded-beaches.html": lambda: lifeguards(data)[0],
            "hawaii/calm-beaches-in-winter.html": lambda: calm_side(data),
            "hawaii/waves-by-month.html": lambda: waves_by_month(data),
            BT.STATEWIDE: best_time,
            "hawaii/check-a-beach-before-you-go.html": check_page,
            "hawaii/waterfalls.html": lambda: waterfalls(data),
            "hawaii/state-park-fees.html": park_fees,
            f"hawaii/{HP.SLUG}.html": lambda: HP.page(datetime.date.fromisoformat(TODAY), shell),
            "hawaii/black-sand-beaches.html": lambda: sand(data),
            "hawaii/beginner-surf-beaches.html": lambda: learn(data),
            f"{BA.PAGE[1:]}.html": lambda: access(data),
            **{f"hawaii/{pair_slug(a, b)}.html": lambda a=a, b=b: versus(data, a, b) for a, b in PAIRS},
            **daily_pages(data),
            "hawaii/index.html": hub}
    pages = {p: f() for p, f in make.items() if not only or p.startswith(tuple(f"hawaii/{o}" for o in only))}
    urls = ([f"{SITE}/hawaii/{s}" for s, _ in PAGES + DAILY]
            + ([f"{SITE}/hawaii/{tide_slug(st)}" for st in TIDES["stations"]] if TIDES else []) + [f"{SITE}/hawaii/"])
    return pages, urls


def main():
    write = "--check" not in sys.argv
    pages, urls = build([a.split("=", 1)[1] for a in sys.argv if a.startswith("--only=")])
    for p, h in pages.items():
        T.check(p, h)
    if write:
        for p, h in pages.items():
            (ROOT / p).parent.mkdir(parents=True, exist_ok=True)
            T.write_page(ROOT / p, h)
        if "hawaii/waves-by-month.html" in pages:
            (ROOT / WAVE_FILE).write_text(wave_file({k: beaches(k) for k in ORDER}), encoding="utf-8")
        if "hawaii/box-jellyfish-calendar.html" in pages:
            (ROOT / J.FILE).write_text(J.table_file(), encoding="utf-8")
        added = T.update_sitemap(urls)
        print(f"built {len(pages)} statewide pages; {added} new sitemap entries")
    else:
        print(f"check passed: {len(pages)} statewide pages")


if __name__ == "__main__":
    main()
