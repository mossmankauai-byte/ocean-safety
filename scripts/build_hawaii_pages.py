#!/usr/bin/env python3
"""Statewide pages: one page that covers all four islands for the questions visitors ask about Hawaiʻi as a whole.

Pages at /hawaii/<slug>, plus a hub at /hawaii/. They exist because ChatGPT's searches for
statewide questions ("where are the lifeguarded beaches in Hawaii", "which Hawaiian island
has the calmest beaches in January", "how do I check a beach before I go") never pulled an
Ocean Safe page: every page we had was about one island. Read 19 Dec 2026, see
/mnt/project-files/seo-research/chatgpt-answer-teardown-2026-12-19.md in the project files.

How a page is made
  * Lifeguarded beaches: every beach whose record has a county lifeguard tower, on the four
    islands, grouped by island, with the hours from the record (B.lg) and a link to the beach page.
  * Calm side in winter: the State of Hawaiʻi surf seasons lines for each shore (S.SEASONS),
    quoted, then the south facing beaches with a lifeguard tower on each island from the records.
    It names a side of each island, never a "calmest island" verdict.
  * Check a beach before you go: the steps, each pointing at the official source that answers it.
  * Island vs island: six pages, one per pair. Counts come from the beach records, the weather table from
    the NOAA normals in scripts/data/climate_normals.json, the season lines from the State page, and the
    drive times and park facts from each island's guide pages. The "pick" lines are by trip, never a verdict on water.
  * Waterfalls, black sand and beginner surf on all four islands, from the activity, trail and beach records.
  * The same house rule check as every other page (T.check): no dashes, no counts, never "safe".

Usage:
    python3 scripts/build_hawaii_pages.py            # write pages and sitemap
    python3 scripts/build_hawaii_pages.py --check    # build in memory, write nothing
"""
import json
import pathlib
import sys

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
import build_today_pages as T  # noqa: E402
import build_season_pages as S  # noqa: E402
import build_best_pages as B  # noqa: E402

ROOT, SITE, TODAY, e = T.ROOT, T.SITE, T.TODAY, T.e
ORDER = ("kauai", "maui", "oahu", "big-island")
NWS = "https://www.weather.gov/hfo/"
NWS_SURF = "https://www.weather.gov/hfo/SRF"
STATE = "https://oceansafety.hawaii.gov/"
DOH = "https://health.hawaii.gov/cwb/"
ISL = {k: S.ISLANDS[k] for k in ORDER}


def beaches(key):
    return [b for b in S.beaches_for(key) if isinstance(b.get("lat"), (int, float)) and B.has_page(key, b)]


def row(isl, b, extra=""):
    bits = [T.clean(b["r"]), B.lg(b)] if T.guarded(b) else [T.clean(b["r"])]
    if T.sheltered(b): bits.append("Reef or breakwater in front")
    line = f'<span class="rd">{e(" · ".join(x for x in bits if x))}</span>'
    if B.warn(b): line += f'<span class="rd hz">Hazard warning: {e(B.hazard(b))}</span>'
    return (f'<a class="row" href="{isl["page"](b["id"])}"><span class="rdot {"ra" if B.warn(b) else "rn"}"></span>'
            f'<span class="rmain"><span class="rnm">{e(S.nm(b))}</span>{line}{extra}</span><span class="rarrow">→</span></a>')


def shell(slug, title, desc, h1, short, lede, body, qa, items):
    url = f"{SITE}/hawaii/{slug}" if slug else f"{SITE}/hawaii/"
    graph = [{"@type": "CollectionPage" if items else "WebPage", "name": h1, "url": url, "dateModified": TODAY,
              "isPartOf": {"@type": "WebSite", "name": "Ocean Safe", "url": SITE + "/"},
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
    ld = {"@context": "https://schema.org", "@graph": graph}
    faq_html = ('<section class="faq grp"><h2>Questions visitors ask</h2><dl>'
                + "".join(f"<dt>{e(q)}</dt><dd>{e(a)}</dd>" for q, a in qa) + "</dl></section>") if qa else ""
    crumb = (f'<nav class="crumb"><a href="/">Home</a> &rsaquo; <a href="/hawaii/">All four islands</a> &rsaquo; {e(short)}</nav>'
             if slug else '<nav class="crumb"><a href="/">Home</a> &rsaquo; All four islands</nav>')
    others = " &middot; ".join(f'<a href="/hawaii/{s}">{e(t)}</a>' for s, t in PAGES if s != slug)
    return T.HEAD.format(title=e(title), desc=e(desc), url=url, og=e(h1), ld=json.dumps(ld, ensure_ascii=False),
                         style=STYLE, robots="") + f"""<body>
<div class="wrap">
<header class="top"><a href="/"><img class="logo" src="/icons/logo-128.webp" width="42" height="42" alt=""><span class="brand">Ocean Safe<small>All four islands</small></span></a></header>
{crumb}
<h1>{e(h1)}</h1>
<p class="lede">{lede}</p>
<p class="upd">Updated {B.human(TODAY)}</p>
{body}
{faq_html}
<a class="cta" href="/">Open the free Ocean Safe map →<small>Today's waves, wind, NWS alerts and lifeguard hours for beaches on Kauaʻi, Maui, Oʻahu and Hawaiʻi Island. No signup</small></a>
<footer>
<p><strong>Ocean Safe</strong> is a free, no-login ocean guide for Hawaiʻi visitors. We describe conditions and patterns and don't certify any beach as safe. Always follow posted signs, county lifeguards, and <a href="{NWS}" rel="noopener">weather.gov</a>.</p>
<p style="margin-top:8px">More for all four islands: {others}</p>
</footer>
</div>
</body>
</html>
"""


# ── lifeguarded beaches ─────────────────────────────────────────────────────
def lifeguards(data):
    body, items, counts = "", [], []
    for key in ORDER:
        isl = ISL[key]
        rows = sorted([b for b in data[key] if T.guarded(b)], key=lambda b: (not B.full(b), b["r"], S.nm(b)))
        counts.append(f"{isl['label']} {len(rows)}")
        items += [(f"{S.nm(b)}, {isl['label']}", f"{SITE}{isl['page'](b['id'])}") for b in rows]
        agency = B.AGENCY[key]
        src = f'<a href="{agency[1]}" rel="noopener">{e(agency[0])}</a>' if agency[1] else e(agency[0])
        body += (f'<div class="grp"><h2>{e(isl["label"])}: {len(rows)} beaches with a lifeguard tower</h2>'
                 f'<p class="note">{e(B.hours_summary(rows))} Towers are run by {src}. '
                 f'<a href="/?island={isl["app"]}">Open {e(isl["label"])} on the live map</a> &middot; '
                 f'<a href="/{key}/best/{key}-beaches-with-lifeguards">{e(isl["label"])} list on its own</a></p>'
                 + "".join(row(isl, b) for b in rows) + "</div>")
    n = len(items)
    qa = [("Where are the lifeguarded beaches in Hawaiʻi?",
           f"Ocean Safe's records list {n} beaches with a county lifeguard tower across the four islands: {', '.join(counts)}. "
           "Every one is on this page, grouped by island, with the hours from the record and a link to today's conditions."),
          ("Who runs the lifeguard towers?",
           "Each county runs its own: the Kauaʻi Ocean Safety Bureau, Maui County Ocean Safety, the City and County of Honolulu "
           "Ocean Safety on Oʻahu, and Hawaiʻi County Ocean Safety. The State of Hawaiʻi keeps one list of lifeguarded beaches for all of them."),
          ("What are the usual lifeguard hours?",
           "Most towers list hours close to 9am to 5pm or 8am to 6:30pm, every day. Some open only part of the year. "
           "The hours for each beach are on its row above. They can change, so check the tower when you arrive."),
          ("Is there a map of lifeguarded beaches in Hawaiʻi?",
           "Yes. The free Ocean Safe map at oceansafety.app shows each beach with its lifeguard hours and today's waves and wind. "
           "Each beach page above has a link that opens that beach on the map.")]
    lede = (f"{n} beaches on Kauaʻi, Maui, Oʻahu and Hawaiʻi Island have a county lifeguard tower in Ocean Safe's records "
            f"({e(', '.join(counts))}). Each row has the tower hours and links to that beach's page with today's waves, wind and NWS alerts.")
    body = ('<p class="note">The State of Hawaiʻi keeps the official <a href="' + T.STATE_LIST + '" rel="noopener">list of lifeguarded beaches</a>. '
            'This page follows Ocean Safe\'s beach records, which carry the same towers plus today\'s readings.</p>'
            '<div class="legend"><span><span class="sw" style="background:#0f4c5c"></span> Beach page</span>'
            '<span><span class="sw a"></span> Carries a hazard warning in the app</span></div>' + body)
    return shell("lifeguarded-beaches", "Lifeguarded beaches in Hawaiʻi: every tower on Kauaʻi, Maui, Oʻahu and Hawaiʻi Island | Ocean Safe",
                 f"All {n} Hawaiʻi beaches with a county lifeguard tower, on all four islands, with the hours for each and today's conditions one tap away.",
                 "Lifeguarded beaches in Hawaiʻi, all four islands", "Lifeguarded beaches", lede, body, qa, items), n


# ── the calm side in winter ─────────────────────────────────────────────────
def calm_side(data):
    W = S.SEASONS["winter"]["lines"]
    quote = "".join(f'<blockquote class="q">{e(S.SHORE_LABEL[s])}: {e(W[s])}<cite>Hawaiʻi Ocean Safety, State of Hawaiʻi</cite></blockquote>'
                    for s in ("north", "west", "east", "south"))
    body, items, per = "", [], []
    for key in ORDER:
        isl = ISL[key]
        rows = sorted([b for b in data[key] if S.shore(b) == "south" and T.guarded(b) and not B.warn(b)],
                      key=lambda b: (not B.full(b), not T.sheltered(b), S.nm(b)))
        if not rows:
            # Hawaiʻi Island's guarded beaches face west (the Kona and Kohala coast). Show those with a reef in front,
            # under the State's west line, instead of leaving the island out.
            rows = sorted([b for b in data[key] if S.shore(b) == "west" and T.guarded(b) and not B.warn(b)],
                          key=lambda b: (not T.sheltered(b), S.nm(b)))
            if not rows: continue
            items += [(f"{S.nm(b)}, {isl['label']}", f"{SITE}{isl['page'](b['id'])}") for b in rows]
            body += (f'<div class="grp"><h2>{e(isl["label"])}: no south facing beach has a tower; these face west</h2>'
                     f'<p class="note">The State\'s winter line for west facing shores: "{e(W["west"])}" Read the NWS surf forecast for the day.</p>'
                     + "".join(row(isl, b) for b in rows)
                     + f'<p class="note">More in <a href="/seasons/{key}-beaches-in-winter">{e(isl["label"])} beaches in winter</a>.</p></div>')
            continue
        per.append((isl["label"], rows))
        items += [(f"{S.nm(b)}, {isl['label']}", f"{SITE}{isl['page'](b['id'])}") for b in rows]
        body += (f'<div class="grp"><h2>{e(isl["label"])}: south facing beaches with a lifeguard tower</h2>'
                 + "".join(row(isl, b) for b in rows)
                 + f'<p class="note">More in <a href="/seasons/{key}-beaches-in-winter">{e(isl["label"])} beaches in winter</a>.</p></div>')
    first = "; ".join(f"{lab}: {B.names(r[:3])}" for lab, r in per)
    qa = [("Which Hawaiian island has the calmest beaches in January?",
           "No island is calm all the way around in January. Every island gets the big winter swell on its north facing shores, "
           f"and the State of Hawaiʻi describes south facing shores in winter as \"{W['south']}\" So the calmer water in January "
           f"is on the south side of each island. South facing beaches with a lifeguard tower include {first}."),
          ("Is the north shore rough in winter?",
           f"The State of Hawaiʻi's winter line for north facing shores, November through April, is \"{W['north']}\""),
          ("Do west facing beaches get big surf in winter?",
           f"Sometimes. The State's winter line for west facing shores is \"{W['west']}\" Read the NWS surf forecast for the day."),
          ("Does the calm side change in summer?",
           "Yes. From May through October the State describes south facing shores as \"" + S.SEASONS["summer"]["lines"]["south"]
           + "\" and north facing shores as \"" + S.SEASONS["summer"]["lines"]["north"] + "\""),
          ("Anything else to watch on south shores?",
           "Box jellyfish come in on some south and leeward shores about 8 to 12 days after each full moon. "
           "Each island has a calendar page with the dates.")]
    body = ('<div class="grp"><h2>What the State says about each shore in winter, November through April</h2>' + quote + "</div>" + body
            + '<div class="grp"><h2>Box jellyfish dates</h2><ul class="list">'
            + "".join(f'<li><a href="/{k}/beaches/box-jellyfish-calendar-{k}">Box jellyfish calendar, {e(ISL[k]["label"])}</a></li>'
                      for k in ORDER if (ROOT / f"{k}/beaches/box-jellyfish-calendar-{k}.html").exists()) + "</ul></div>")
    lede = ("In January the calmer water on every Hawaiian island is on its south facing shores. North facing shores take the big "
            "winter swells. That is the State of Hawaiʻi's surf season pattern, quoted below. Below it, the south facing beaches "
            "with a lifeguard tower on Kauaʻi, Maui and Oʻahu. On Hawaiʻi Island the towers are on the west facing Kona and Kohala coast.")
    return shell("calm-beaches-in-winter", "Calmest Hawaiʻi beaches in January and winter: the south side of each island | Ocean Safe",
                 "Which Hawaiian island has the calmest beaches in January? The south facing shore of each one. The State's winter surf lines "
                 "and the south facing beaches with a lifeguard tower on Kauaʻi, Maui, Oʻahu and Hawaiʻi Island.",
                 "Calmer beaches in January and winter: the south side of every island", "Calm side in winter", lede, body, qa, items)


# ── check a beach before you go ─────────────────────────────────────────────
def check_page():
    hubs = " &middot; ".join(f'<a href="{ISL[k]["hub"]}">{e(ISL[k]["label"])} today</a>' for k in ORDER)
    steps = [
        ("Pick a beach with a lifeguard tower.",
         'Every one on the four islands is on <a href="/hawaii/lifeguarded-beaches">one page</a>, with its hours. Swim in front of the tower.'),
        ("Read the National Weather Service surf forecast.",
         f'The <a href="{NWS_SURF}" rel="noopener">NWS Honolulu surf forecast</a> gives wave heights by shore and any High Surf Advisory or Warning. '
         "An advisory for the shore you are going to means stay out of the water there."),
        ("Look at today's numbers for that exact beach.",
         f"Ocean Safe has a page per beach with today's wave height, wind, rain and NWS alerts: {hubs}. "
         'Or open the <a href="/">live map</a> and tap the beach.'),
        ("Check the State's beach warnings.",
         f'<a href="{STATE}" rel="noopener">Hawaiʻi Ocean Safety</a>, run by the State, posts warnings and closures by beach.'),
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
           "for that beach on Ocean Safe, check the State's Hawaiʻi Ocean Safety warnings, and after heavy rain check the Health "
           "Department's brown water advisories. At the beach, ask the lifeguard and watch the water first."),
          ("What are the main ocean hazards for first time visitors?",
           "Big surf and shorebreak, rip currents, strong currents at reef channels, slippery rocks and rogue waves on ledges, "
           "box jellyfish after a full moon, and brown water after heavy rain. Each beach page on Ocean Safe lists the ones known there."),
          ("Is there an app that shows Hawaiʻi beach conditions?",
           "Ocean Safe at oceansafety.app is a free map of beaches on Kauaʻi, Maui, Oʻahu and Hawaiʻi Island with today's waves, wind, "
           "NWS alerts and lifeguard hours. No signup. The State's Hawaiʻi Ocean Safety site posts official warnings."),
          ("Where do I find the official surf advisory?",
           "The National Weather Service Honolulu office issues High Surf Advisories and Warnings by shore at weather.gov/hfo.")]
    lede = ("Seven checks before you swim anywhere in Hawaiʻi, in the order to do them. Each points to the official source "
            "that answers it, and to today's numbers for the beach you picked.")
    return shell("check-a-beach-before-you-go", "How to check a Hawaiʻi beach before you go: 7 checks with official sources | Ocean Safe",
                 "How to check a Hawaiʻi beach before you swim: lifeguard tower, NWS surf advisory, today's waves for that beach, State warnings, "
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
        num[k] = dict(n=len(d), lg=sum(1 for x in d if T.guarded(x)), sn=sum(1 for x in d if B.does(x, "snorkel")), hz=sum(1 for x in d if B.warn(x)))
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
            f'<p class="note">Counted from the beaches on the Ocean Safe map, which does not hold every beach. Lifeguard lists: '
            f'<a href="/{a}/best/{a}-beaches-with-lifeguards">{e(ISL[a]["label"])}</a>, <a href="/{b}/best/{b}-beaches-with-lifeguards">{e(ISL[b]["label"])}</a>.</p></div>'
            + f'<div class="grp"><h2>Weather by month: average high and rain</h2><table class="rd"><tr><th>Month</th>{th}</tr>{trs}</table>'
            f'<p class="note">NOAA 1991 to 2020 averages for each airport: {e(year)}. One airport does not stand for a whole island. Windward sides and mountains are wetter.</p></div>'
            + '<div class="grp"><h2>Surf season is the same on both</h2>'
            f'<blockquote class="q">North facing shores, November through April: {e(W["north"])}<cite>Hawaiʻi Ocean Safety, State of Hawaiʻi</cite></blockquote>'
            f'<blockquote class="q">South facing shores, May through October: {e(U["south"])}<cite>Hawaiʻi Ocean Safety, State of Hawaiʻi</cite></blockquote>'
            '<p class="note">So the side of the island you stay on matters more to your swimming than which island you pick.</p></div>')
    wet = {k: sum(r[2] for r in NORMALS[STATION[k][0][1]]) for k in (a, b)}
    more_lg = a if num[a]["lg"] > num[b]["lg"] else b if num[b]["lg"] > num[a]["lg"] else None
    lg_a = (f"{SHORT[more_lg]} does, with {num[more_lg]['lg']} towers in Ocean Safe's records against {num[b if more_lg == a else a]['lg']}." if more_lg
            else f"It is even: {num[a]['lg']} each in Ocean Safe's records.")
    qa = [(f"Is {la} or {lb} better for a first trip?", pick),
          (f"Which has more lifeguarded beaches, {la} or {lb}?", lg_a[0].upper() + lg_a[1:] + " Swim in front of a staffed tower on either island."),
          (f"Is {la} or {lb} calmer in winter?",
           f"Neither is calm all the way around. In winter the calmer side is usually {FACTS[a]['calm_winter']} on {la}, and {FACTS[b]['calm_winter']} on {lb}. Check the day's waves before you go in."),
          (f"Which is rainier, {la} or {lb}?", f"By airport averages: {year}. Each island has a wet side and a dry side, so where you stay matters more.")]
    slug = pair_slug(a, b)
    na, nb = (("Big Island" if k == "big-island" else SHORT[k]) for k in (a, b))
    return shell(slug, f"{na} vs {nb}: Beaches, Weather by Month and Which to Pick | Ocean Safe",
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
            nm = N.F.clean(r["name"])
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
    return shell("waterfalls", "Hawaiʻi Waterfalls by Island: Roadside Lookouts, Short Walks and Hikes | Ocean Safe",
                 f"{len(items)} waterfalls and waterfall hikes on Kauaʻi, Maui, Oʻahu and Hawaiʻi Island: which have a roadside lookout, what they cost, hours and hike length.",
                 "Hawaiʻi waterfalls, island by island", "Waterfalls",
                 f"{len(items)} places to see a waterfall on the Ocean Safe map, on all four islands. Three have a lookout you can drive right up to. This is a list, not a ranking. Prices and hours can change, so check before you drive.",
                 body, qa, items)


def by_activity(data, slug, title, desc, h1, short, lede, pick, kind, qa, order=lambda b: (B.warn(b), not T.guarded(b), S.nm(b))):
    body, items = "", []
    for key in ORDER:
        rows = sorted([b for b in data[key] if pick(key, b)], key=order)
        if not rows: continue
        items += [(f"{S.nm(b)}, {ISL[key]['label']}", f"{SITE}{ISL[key]['page'](b['id'])}") for b in rows]
        out = "".join(row(ISL[key], b, f'<span class="rd" style="display:block;margin-top:3px">{e(B.said(b, kind))}</span>' if B.said(b, kind) else "") for b in rows)
        body += f'<div class="grp"><h2>{e(ISL[key]["label"])}</h2>{out}</div>'
    return shell(slug, title + " | Ocean Safe", desc, h1, short, lede, body, qa, items)


def sand(data):
    ids = {"big-island": B.SAND, "maui": ("waianapanapa",)}
    return by_activity(data, "black-sand-beaches", "Black Sand Beaches in Hawaiʻi: Where They Are and What to Know First",
        "Hawaiʻi's black sand beaches on Hawaiʻi Island and Maui, plus the green sand beach: where each is, whether there is a lifeguard and the hazard at each.",
        "Black sand beaches in Hawaiʻi", "Black sand beaches",
        "Five of the six beaches here have black sand and one, Papakōlea, is green. Five are on Hawaiʻi Island and one, Waiʻānapanapa, is on Maui. Every one carries a hazard warning in the app, so they are places to see, not to swim.",
        lambda k, b: b["id"] in ids.get(k, ()), "sand",
        [("Which Hawaiian island has black sand beaches?", "Hawaiʻi Island has the most: Punaluʻu, Pohoiki, Kehena and Pololū. Maui has Waiʻānapanapa, near Hāna, which needs a visitor reservation."),
         ("Can you swim at a black sand beach in Hawaiʻi?", "All six on this page carry a hazard warning for strong currents, shorebreak or both. Punaluʻu has a lifeguard tower in its record. Read the hazard line for each and plan to look, not swim."),
         ("Can you take black sand home?", "No. Hawaiʻi law (HRS 171-58.5 and 205A-44) prohibits taking sand from the shoreline, apart from narrow exceptions."),
         ("How close can you get to the turtles at Punaluʻu?", "Stay at least 10 feet back, in and out of the water, and never touch or feed them.")])


def learn(data):
    return by_activity(data, "beginner-surf-beaches", "Beginner Surf Beaches in Hawaiʻi: Where People Learn on Oʻahu and Maui",
        "Where beginners learn to surf in Hawaiʻi: the breaks our beach records name on Oʻahu and Maui, with lifeguard hours, the hazard at each and today's waves.",
        "Beginner surf beaches in Hawaiʻi", "Beginner surf",
        "Six beaches on Oʻahu and Maui have a record that names a beginner break. Each row says what the record says, whether there is a lifeguard, and links to today's wave height.",
        lambda k, b: b["id"] in B.LEARN.get(k, ()), "surf",
        [("Where is the easiest place to learn to surf in Hawaiʻi?", "Waikīkī on Oʻahu is where most visitors take a first lesson. Offshore reefs keep it gentle on most days and there are lifeguard towers. On Maui the busiest learning spot is Cove Park in Kīhei."),
         ("What about Kauaʻi and the Big Island?", "Our beach records do not name a beginner break there yet, so they are not on this list. Surf schools on both islands pick the spot each morning by the waves."),
         ("What waves are right for a first lesson?", "Small ones. Ask the instructor and the lifeguard, stay off the reef at low tide, and skip any day with a High Surf Advisory for that shore.")])


VS = [(pair_slug(a, b), " vs ".join("Big Island" if k == "big-island" else SHORT[k] for k in (a, b))) for a, b in PAIRS]
PAGES = [("lifeguarded-beaches", "Lifeguarded beaches, all islands"),
         ("calm-beaches-in-winter", "Calm side in winter"),
         ("check-a-beach-before-you-go", "Check a beach before you go"),
         ("waterfalls", "Waterfalls, all islands"),
         ("black-sand-beaches", "Black sand beaches"),
         ("beginner-surf-beaches", "Beginner surf beaches")] + VS


def hub():
    rows = "".join(f'<a class="row" href="/hawaii/{s}"><span class="rdot rn"></span><span class="rmain"><span class="rnm">{e(t)}</span></span>'
                   '<span class="rarrow">→</span></a>' for s, t in PAGES)
    isl = "".join(f'<a class="row" href="{ISL[k]["hub"]}"><span class="rdot rn"></span><span class="rmain"><span class="rnm">{e(ISL[k]["label"])} beaches today</span></span>'
                  '<span class="rarrow">→</span></a>' for k in ORDER)
    return shell("", "Hawaiʻi beaches on all four islands: lifeguards, winter, before you go | Ocean Safe",
                 "Pages that cover Kauaʻi, Maui, Oʻahu and Hawaiʻi Island together: every lifeguarded beach, the calm side in winter, waterfalls, black sand, and each island compared with the others.",
                 "Hawaiʻi beaches, all four islands", "", "Pages that answer the same question for Kauaʻi, Maui, Oʻahu and Hawaiʻi Island at once.",
                 f'<div class="grp">{rows}</div><div class="grp"><h2>One island at a time</h2>{isl}</div>', [], [])


STYLE = T.hub_style() + B.EXTRA_STYLE + "table.rd{display:table}ol.list li{margin-bottom:8px}\n"


def build():
    data = {k: beaches(k) for k in ORDER}
    lg_html, n = lifeguards(data)
    pages = {"hawaii/lifeguarded-beaches.html": lg_html,
             "hawaii/calm-beaches-in-winter.html": calm_side(data),
             "hawaii/check-a-beach-before-you-go.html": check_page(),
             "hawaii/waterfalls.html": waterfalls(data),
             "hawaii/black-sand-beaches.html": sand(data),
             "hawaii/beginner-surf-beaches.html": learn(data),
             **{f"hawaii/{pair_slug(a, b)}.html": versus(data, a, b) for a, b in PAIRS},
             "hawaii/index.html": hub()}
    urls = [f"{SITE}/hawaii/{s}" for s, _ in PAGES] + [f"{SITE}/hawaii/"]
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
        print(f"built {len(pages)} statewide pages; {added} new sitemap entries")
    else:
        print(f"check passed: {len(pages)} statewide pages")


if __name__ == "__main__":
    main()
