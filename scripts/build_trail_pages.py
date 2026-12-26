#!/usr/bin/env python3
"""Trail pages: one page per trail in OceanSafe's records, and a hub per island.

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

Usage:
    python3 scripts/build_trail_pages.py            # write pages and sitemap
    python3 scripts/build_trail_pages.py --check    # build in memory, write nothing
"""
import json
import pathlib
import re
import sys

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
import build_today_pages as T  # noqa: E402
from title_fit import fit  # noqa: E402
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


def listed(keys):
    return ", ".join(NAMES[k] for k in keys)


def facts(t):
    out = []
    if t.get("difficulty"): out.append(("Difficulty", str(t["difficulty"]).capitalize()))
    if t.get("length_miles"): out.append(("Length", f"{t['length_miles']} miles" + (f" {t['shape']}" if t.get("shape") else "")))
    if t.get("climb_feet"): out.append(("Climb", f"{int(float(t['climb_feet'])):,} feet"))
    if t.get("hours"): out.append(("Time", f"{t['hours']} hours"))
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


def trail_page(key, t, style, ctx):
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
    body = f"""<h1>{e(name)}: length, climb, parking and what to watch for</h1>
<p class="lede">{e(name)} is on {e(lab)}{", " + e(T.clean(t["side"])) if t.get("side") else ""}. {e(tip)}</p>
<p class="upd">Updated {SH.human(__import__("datetime").date.fromisoformat(TODAY))}</p>
{f'<div class="grp"><h2>{STATUS[t["status"]]}</h2><p class="note">{e(note)} <a href="{e(t["status_source"])}" rel="noopener">See the latest notice</a></p></div>' if note else ''}
<table class="rd">{rows}</table>
{f'<div class="grp"><h2>What to watch for</h2><p class="note">{e(warn)}</p></div>' if warn else ''}
{f'<div class="grp"><h2>Parking</h2><p class="note">{e(park)}</p></div>' if park else ''}
{near_html}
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
    title = f"{name}, {lab}: length, climb, parking and trail map | OceanSafe"
    desc = f"{name} on {lab}: {short or 'what the trail is like'}. Parking, what to watch for, and a link that opens the live map on this trail."
    return url, shell(key, title, desc, url, name, ld, style, name, body, cta)


def hub(key, trails, style):
    isl = S.ISLANDS[key]
    lab = isl["label"]
    url = f"{SITE}/{key}/trails/"
    rows = ""
    for t in trails:
        bits = " · ".join(([STATUS[t["status"]]] if t.get("status") else []) + [v for _, v in facts(t)[:4]])
        rows += (f'<a class="row" href="/{key}/trails/{slug(t)}"><span class="rdot rn"></span><span class="rmain">'
                 f'<span class="rnm">{e(T.clean(t["name"]))}</span><span class="rd">{e(bits)}</span></span><span class="rarrow">→</span></a>')
    maps = "".join(f'<li><a href="{e(app_link(key, t))}">{e(T.clean(t["name"]))} on the live map</a></li>' for t in trails)
    names = ", ".join(T.clean(t["name"]) for t in trails)
    qa = [(f"What trails are on the OceanSafe map for {lab}?", f"{len(trails)} trails: {names}. Each has its own page with length, climb, time, parking and what to watch for."),
          (f"Is there a live map of {lab} trails?",
           f"Yes. The free OceanSafe map shows these trails next to the beaches and today's conditions: {SITE}/?island={isl['app']} . "
           "Each trail page has a link that opens the map on that trail. No sign in and no download.")]
    body = f"""<h1>{e(lab)} trails: length, climb and parking for each</h1>
<p class="lede">{len(trails)} {e(lab)} trails in OceanSafe's records: {e(names)}. Each one links to its page, and to the live map opened on that trail.</p>
<p class="upd">Updated {SH.human(__import__("datetime").date.fromisoformat(TODAY))}</p>
<div class="grp">{rows}</div>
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
    style = T.hub_style() + SH.EXTRA_STYLE
    trails = json.loads(DATA.read_text(encoding="utf-8"))["trails"]
    data = P.places()
    pages, urls = {}, []
    for key in S.ISLANDS:
        mine = [t for t in trails if KEY_FOR.get(t["island"]) == key]
        if not mine: sys.exit(f"{key}: no trails in the records")
        ctx = P.context(key, data)
        for t in mine:
            url, h = trail_page(key, t, style, ctx)
            pages[url[len(SITE) + 1:] + ".html"] = h; urls.append(url)
        url, h = hub(key, mine, style)
        pages[f"{key}/trails/index.html"] = h; urls.append(url)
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
