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
<header class="top"><a href="/"><span class="logo">≈</span><span class="brand">Ocean Safe<small>All four islands</small></span></a></header>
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


PAGES = [("lifeguarded-beaches", "Lifeguarded beaches, all islands"),
         ("calm-beaches-in-winter", "Calm side in winter"),
         ("check-a-beach-before-you-go", "Check a beach before you go")]


def hub():
    rows = "".join(f'<a class="row" href="/hawaii/{s}"><span class="rdot rn"></span><span class="rmain"><span class="rnm">{e(t)}</span></span>'
                   '<span class="rarrow">→</span></a>' for s, t in PAGES)
    isl = "".join(f'<a class="row" href="{ISL[k]["hub"]}"><span class="rdot rn"></span><span class="rmain"><span class="rnm">{e(ISL[k]["label"])} beaches today</span></span>'
                  '<span class="rarrow">→</span></a>' for k in ORDER)
    return shell("", "Hawaiʻi beaches on all four islands: lifeguards, winter, before you go | Ocean Safe",
                 "Pages that cover Kauaʻi, Maui, Oʻahu and Hawaiʻi Island together: every lifeguarded beach, the calm side in winter, and how to check a beach before you go.",
                 "Hawaiʻi beaches, all four islands", "", "Pages that answer the same question for Kauaʻi, Maui, Oʻahu and Hawaiʻi Island at once.",
                 f'<div class="grp">{rows}</div><div class="grp"><h2>One island at a time</h2>{isl}</div>', [], [])


STYLE = T.hub_style() + B.EXTRA_STYLE + "ol.list li{margin-bottom:8px}\n"


def build():
    data = {k: beaches(k) for k in ORDER}
    lg_html, n = lifeguards(data)
    pages = {"hawaii/lifeguarded-beaches.html": lg_html,
             "hawaii/calm-beaches-in-winter.html": calm_side(data),
             "hawaii/check-a-beach-before-you-go.html": check_page(),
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
