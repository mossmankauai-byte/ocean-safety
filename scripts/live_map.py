#!/usr/bin/env python3
"""The live map near the top of the pages people land on from search.

Writes one block (#live-map) into every beach page, island page, shore page, guide, month, list, statewide, season, town,
food, trail, activity and market page: a title, the box live-map.js puts the map in, one line on how to use it and a link
that opens the same view full screen. The map is the app in a frame, opened on what the page is about: the beach, the
trail, the shore, the town, or the tab and filter. view() below says which.

Half of the browsers see it (live-map.js). Everyone does on /hawaii-map/, which is about the map itself, and on the trail,
activity and market pages, which used to send every visitor straight into the app.
Search engines are asked not to follow the box's links or fetch the frame (robots.txt): each is the same app again.

Not on the ahupuaʻa and species pages, whose subject is a layer the map does not open on.

A post-processor, like build_convert.py: safe to run twice, and it has to run again after a builder writes a page afresh.
`--check` writes nothing and exits 1 if a page would change. Test: node tests/live-map/run.mjs
"""
import argparse
import html
import pathlib
import re
import sys

import build_kauai_lists as kauai

ROOT = pathlib.Path(__file__).resolve().parent.parent
e = html.escape
NAME = {"kauai": "Kauaʻi", "maui": "Maui", "oahu": "Oʻahu", "hawaii": "Hawaiʻi Island"}
FOLDER = {"kauai": "kauai", "maui": "maui", "oahu": "oahu", "big-island": "hawaii"}          # page folder -> the app's island

BLOCK_RE = re.compile(r"\n?<!-- live-map -->.*?<!-- /live-map -->", re.S)
CSS_RE = re.compile(r'<style id="lm-css">.*?</style>\n?', re.S)
CTA_BEACH = re.compile(r'<a class="cta"[^>]* href="(?:https://oceansafety\.app)?/\?island=(\w+)&(?:amp;)?beach=([\w-]+)"')
PLACE_RE = re.compile(r'"about": \{"@type": "Place", "name": "([^"]+)"')
CTA_PLACE = re.compile(r'<a class="cta"[^>]* href="(?:https://oceansafety\.app)?/\?island=(\w+)&(?:amp;)?(?:hike|act|market)=([\w-]+)"')
H1_RE = re.compile(r"<h1>([^<:]+?)(?: on (?:Maui|Oʻahu|the Big Island))?(?::|</h1>)")          # a list's name, without the island and the count
ROW_BEACH = re.compile(r'<a class="row" href="/((?:[\w-]+/)?today/[\w-]+)"')          # a beach on a list, by its own page
ROW_LINK = re.compile(r'href="/(?:\?[^"]*?(?:food|act)=([\w-]+)|([\w-]+/(?:trails|activities)/[\w-]+))"')
ABOUT_RE = re.compile(r'"about": \{"@type": "\w+", "name": "([^"]+)"')
GEO_RE = re.compile(r'"latitude": ?(-?[\d.]+), ?"longitude": ?(-?[\d.]+)')
# What may stand between the title and the map: the opening lines of the page and a trail's closed notice
# (STATUS in build_trail_pages.py), nothing else.
OPENING = re.compile(r'\s*(?:<p\b[^>]*>(?:(?!<p\b).)*?</p>|<div class="disc">(?:(?!<div\b).)*?</div>|<style\b[^>]*>.*?</style>|<!--(?! live-map).*?-->'
                     r'|<div class="grp"><h2>(?:Closed|Partly closed|Check before you go)</h2>(?:(?!<div\b).)*?</div>)', re.S)

CSS = ('<style id="lm-css">.lm{margin:0 0 22px;position:relative}.lm[hidden]{display:none}.lm-h{font-weight:700;font-size:15.5px;color:#0b485b;margin:14px 0 8px}'
       '.lm-box{position:relative;height:440px;border-radius:16px;overflow:hidden;border:1px solid #cddcdb;background:#cfe0e5}'
       '.lm-box iframe{position:absolute;inset:0;width:100%;height:100%;border:0;opacity:0;transition:opacity .3s}.lm-on iframe{opacity:1}'
       '.lm-go{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;color:#0b485b;font-weight:600;font-size:15px}'
       '.lm-n{display:flex;justify-content:space-between;gap:14px;font-size:13px;line-height:1.45;color:#5b6b6a;margin:8px 0 0}.lm-n a{white-space:nowrap;font-weight:600;color:#0b485b}'
       '.lm-isl{display:flex;flex-wrap:wrap;gap:6px;margin:0 0 9px}.lm-isl a{font-size:14px;font-weight:600;color:#0b485b;background:#fff;border:1px solid #cddcdb;border-radius:999px;padding:8px 13px;text-decoration:none}'
       '.lm-isl a[aria-current]{background:#0b485b;border-color:#0b485b;color:#fff}'
       '.lm-skip{position:absolute;left:-9999px}.lm-skip:focus{left:8px;top:8px;z-index:2;background:#fff;color:#0b485b;padding:8px 12px;border-radius:8px}'
       '@media(max-width:600px){.lm-box{margin:0 calc(50% - 50vw);border-radius:0;border-left:0;border-right:0}}@media print{.lm{display:none}}</style>')
# Runs right under the box, before anything below it is painted. Storage off: the page as it was.
HALF = ("<script>(function(d,k){var h=/[?&]lm=([ab])\\b/.exec(location.search);try{h=h?h[1]:localStorage.getItem(k);if(h!=='a'&&h!=='b')h=Math.random()<.5?'a':'b';"
        "localStorage.setItem(k,h)}catch(e){h='b'}if(h==='a')d.getElementById('live-map').hidden=false})(document,'os_lm')</script>")

BEACHES = "Tap a pin for surf, lifeguards and hazards."
PLACES = "Tap a pin for hours, directions and tips."
TRAILS = "Tap a pin for length, climb and closures."
CLOSED = "A closed park has a grey pin. Tap any pin for its notice, surf and lifeguards."
NOTICE = "Tap a pin for its notices, surf and lifeguards."

FOOD = {"drinks": "Bars and drinks", "coffee": "Coffee", "farmers": "Farmers markets", "crafts": "Local shops", "food": "Places to eat"}
SHORE = {
    "north-shore-kauai-beaches": ("north", "North Shore Kauaʻi"), "east-side-kauai-beaches": ("east", "East Side Kauaʻi"),
    "poipu-south-shore-kauai-beaches": ("south", "South Shore Kauaʻi"), "west-side-kauai-beaches": ("west", "West Side Kauaʻi"),
    "west-maui-beaches": ("west", "West Maui"), "south-maui-beaches": ("south", "South Maui"), "north-shore-maui-beaches": ("north", "North Shore Maui"),
    "east-maui-hana-beaches": ("east", "East Maui and Hāna"), "north-shore-oahu-beaches": ("north", "North Shore Oʻahu"),
    "south-shore-oahu-beaches": ("south", "South Shore Oʻahu"), "windward-oahu-beaches": ("windward", "Windward Oʻahu"),
    "leeward-oahu-beaches": ("leeward", "Leeward Oʻahu"), "kona-beaches": ("kona", "Kona"), "kohala-coast-beaches": ("kohala", "The Kohala Coast"),
    "hilo-puna-beaches": ("hilo", "Hilo and Puna"), "kau-beaches": ("kau", "Kaʻū"),
}
# Pages about one place: (what to add to the island, the place's name, the line under the map).
PLACE = {
    "kauai-after-hurricane-lowell": ("", "Kauaʻi", CLOSED), "beach-closures-kauai": ("", "Kauaʻi", CLOSED),
    "beach-closures-maui": ("", "Maui", NOTICE), "beach-closures-oahu": ("", "Oʻahu", NOTICE), "beach-closures-big-island": ("", "Hawaiʻi Island", NOTICE),
    "is-haena-state-park-open-today": ("at=kee", "Hāʻena State Park and Keʻe Beach", BEACHES),
    "do-i-need-a-reservation-for-haena-state-park-kee-beach": ("at=kee", "Hāʻena State Park and Keʻe Beach", BEACHES),
    "is-polihale-open-today": ("at=polihale", "Polihale", BEACHES),
    "is-secret-falls-open-today": ("tab=family&ll=22.045,-159.355,12.5", "The Wailua River", PLACES),
    "is-the-kalalau-trail-open-today": ("tab=trails&ll=22.215,-159.57,12", "The Kalalau Trail", TRAILS),
    "best-na-pali-view-hike-without-backpacking": ("tab=trails&ll=22.13,-159.66,11.5", "Nā Pali view hikes", TRAILS),
    "is-waimea-canyon-open-today": ("tab=trails&ll=22.08,-159.67,11.5", "Waimea Canyon", TRAILS),
    "best-lookouts-in-waimea-canyon": ("tab=trails&ll=22.08,-159.67,11.5", "Waimea Canyon", TRAILS),
    "haleakala-sunrise-reservations": ("tab=trails&ll=20.725,-156.2,11", "Haleakalā", TRAILS),
    "is-haleakala-summit-open-today": ("tab=trails&ll=20.725,-156.2,11", "Haleakalā", TRAILS),
    "is-iao-valley-open-today": ("tab=trails&ll=20.885,-156.54,12", "ʻĪao Valley", TRAILS),
    "is-waianapanapa-state-park-open-today": ("at=waianapanapa", "Waiʻānapanapa", BEACHES),
    "road-to-hana-and-waianapanapa-reservations": ("ll=20.8,-156.05,10.5", "The road to Hāna", BEACHES),
    "diamond-head-reservations": ("tab=trails&ll=21.265,-157.81,12.5", "Diamond Head", TRAILS),
    "is-diamond-head-open-today": ("tab=trails&ll=21.265,-157.81,12.5", "Diamond Head", TRAILS),
    "hanauma-bay-reservations": ("at=hanauma_bay", "Hanauma Bay", BEACHES),
    "is-hawaii-volcanoes-national-park-open-today": ("tab=trails&ll=19.38,-155.22,10.5", "Hawaiʻi Volcanoes", TRAILS),
    "kona-brush-fire-what-is-open": ("ll=19.71,-156.02,11.5", "The Kona coast", BEACHES),
    "is-waipio-valley-road-open-today": ("tab=trails&at=waipio_valley_lookout", "Waipiʻo Valley", TRAILS),
    "mauna-kea-summit-and-stargazing": ("tab=trails&ll=19.78,-155.5,10.5", "Mauna Kea", TRAILS),
    "tide-times-hanalei-bay-kauai": ("at=hanalei", "Hanalei Bay", BEACHES), "tide-times-nawiliwili-kauai": ("at=kalapaki", "Nāwiliwili and Kalapakī", BEACHES),
    "tide-times-honolulu-oahu": ("ll=21.285,-157.86,12", "Honolulu", BEACHES), "tide-times-kaneohe-bay-oahu": ("ll=21.45,-157.77,11.5", "Kāneʻohe Bay", BEACHES),
    "tide-times-kahului-maui": ("ll=20.905,-156.46,12", "Kahului", BEACHES), "tide-times-makena-maui": ("at=makena_landing", "Mākena", BEACHES),
    "tide-times-hilo-big-island": ("ll=19.735,-155.04,12", "Hilo", BEACHES), "tide-times-kawaihae-big-island": ("ll=20.02,-155.83,12", "Kawaihae", BEACHES),
    "waikiki-beaches": ("at=waikiki", "Waikīkī", BEACHES),
    "best-snorkeling-near-poipu-south-shore": ("show=snorkel&side=south", "South shore snorkel beaches", BEACHES),
    "best-snorkeling-on-the-north-shore": ("show=snorkel&side=north", "North shore snorkel beaches", BEACHES),
}
# Pages about a kind of thing, first match wins: (words in the address, what to add, the name, the line under the map).
KIND = [
    (r"snorkel", "show=snorkel", "Snorkel beaches", BEACHES),
    (r"rip-currents|dangerous-beaches|get-in-trouble", "show=hazards", "Mapped hazards", "Tap a pin for the hazard and how it hurts people."),
    (r"tide-pools", "show=tidepools", "Tide pools", BEACHES),
    (r"sunset-beaches|beach-for-sunset", "show=photography", "Sunset beaches", BEACHES),
    (r"sunrise-beaches", "show=photography", "Sunrise beaches", BEACHES),
    (r"swimming-beaches|boogie|safest-beach|beaches-for-kids", "show=swim", "Swimming beaches", BEACHES),
    (r"farmers-markets", "tab=food&sub=farmers", FOOD["farmers"], PLACES),
    (r"souvenirs|bring-home", "tab=food&sub=crafts", FOOD["crafts"], PLACES),
    (r"brewer|bars|mai-tai|happy-hour", "tab=food&sub=drinks", FOOD["drinks"], PLACES),
    (r"coffee|juice|acai", "tab=food&sub=coffee", FOOD["coffee"], PLACES),
    (r"taco|breakfast|dining|bbq|loco-moco|malasada|plate-lunch|poke|saimin|shave-ice|where-do-locals-eat|cheap-eats|dinner|food-trucks|seafood|where-to-eat",
     "tab=food", FOOD["food"], PLACES),
    (r"hike", "tab=trails", "Trails", TRAILS),
    (r"sea-turtles|monk-seals|birds", "tab=family&sub=wildlife", "Wildlife spots", PLACES),
    (r"waterfalls", "tab=family&sub=scenic", "Waterfalls and lookouts", PLACES),
    (r"things-to-do", "tab=family", "Things to do", PLACES),
]
# How today looks for a boat trip or a flight (build_tour_day_pages.py): the beaches along the way the boats go, or what is to see from the ground.
TOURS = {
    "na-pali-boat-conditions-today": ("pins=polihale,kee,haena,hanalei,kekaha", "Beaches along the way", BEACHES, "shore"),
    "maui-boat-conditions-today": ("pins=kaanapali,kahekili_airport,makena_landing,maluaka,big_beach_makena", "Beaches along the way", BEACHES, "shore"),
    "oahu-boat-conditions-today": ("pins=waikiki,ala_moana,ko_olina_lagoon,kualoa,haleiwa_alii", "Beaches along the way", BEACHES, "shore"),
    "kona-boat-conditions-today": ("pins=kamakahonu,old_kona_airport,kahaluu,kealakekua_manini,honaunau_two_step", "Beaches along the way", BEACHES, "shore"),
    "helicopter-weather-today": ("tab=family&sub=scenic", "Waterfalls and lookouts", PLACES, "list"),
}
# What a list of beaches is called over its map, where the nearest filter of the app has another name.
CALLED = {"beaches-with-lifeguards": "Beaches with lifeguards", "beaches-for-kids-and-toddlers": "Beaches for kids and toddlers",
          "boogie-boarding-beaches": "Boogie boarding beaches", "beginner-surf-beaches": "Beginner surf beaches", "black-sand-beaches": "Black sand beaches"}
# Kauaʻi lists in /best/ (scripts/data/kauai_lists.json) whose every row has a card of one kind: the map shows those places and no others.
LISTS = kauai.load()["pages"]
PINNED = {"food": ("tab=food&", PLACES), "hike": ("tab=trails&", TRAILS), "act": ("tab=family&", PLACES), "beach": ("", BEACHES)}
# Pages about one trail, activity or market, and the lists of them: (the tab and filter, the list's name, the line under the map).
PIN = {
    "trails": ("tab=trails", "trails", TRAILS),
    "activities": ("tab=family", "things to do", PLACES),
    "markets": ("tab=food&sub=farmers", "farmers markets", PLACES),
}
# Statewide pages that name no single island: the one the map opens on until the reader picks another.
FIRST = {"black-sand-beaches": "hawaii", "waterfalls": "kauai", "kauai-vs-big-island": "kauai", "maui-vs-kauai": "maui", "maui-vs-big-island": "maui"}


def view(rel, h):
    """(island, the rest of the address, the name over the map, the line under it, kind of page) or None for no map."""
    parts, stem = rel.split("/"), rel.rsplit("/", 1)[-1][:-5]
    top = parts[0]
    if stem == "how-we-score":
        return None
    if rel == "hawaii-map/index.html":
        return ("oahu", "", "The live map", BEACHES, "map")
    folder = top if top in FOLDER else None
    if folder and stem == "beach-map":        # the sheet to print: the live map under it is what the sheet cannot say
        return (FOLDER[folder], "", "The same beaches", BEACHES, "map")
    inner = parts[1] if folder and len(parts) > 2 else top
    if inner == "today" or (folder and len(parts) > 2 and parts[1] == "today"):
        isl = FOLDER.get(folder, "kauai")
        m = CTA_BEACH.search(h)
        if m and stem != "index":
            name = PLACE_RE.search(h)
            return (m[1], f"at={m[2]}", html.unescape(name[1]) if name else NAME[isl], BEACHES, "beach")
        return with_kind(isl, stem, "hub")
    if inner == "near":
        isl, geo = FOLDER[folder], GEO_RE.search(h)
        if stem == "index" or not geo:
            return (isl, "", NAME[isl], BEACHES, "town")
        place = re.search(r"<h1>(?:[^<]*? near ([^<]+)|([^<:]+):)", h)
        if not place:
            sys.exit(f"{rel}: no place name in the title")
        return (isl, f"near={geo[1]},{geo[2]}", f"Beaches near {html.unescape(place[1] or place[2])}", BEACHES, "town")
    if inner == "beaches":
        isl = FOLDER[folder]
        if stem in SHORE:
            return (isl, f"side={SHORE[stem][0]}", SHORE[stem][1], BEACHES, "shore")
        v = with_kind(isl, stem, "shore")
        return only_listed(v, stem, h) if "snorkel" in stem else v
    if inner == "tours":
        q, name, line, kind = next(v for words, v in TOURS.items() if stem.endswith(words))
        return (FOLDER[folder], q, name, line, kind)
    if inner in PIN:
        isl, (q, many, line), m = FOLDER[folder], PIN[inner], CTA_PLACE.search(h)
        if not m and inner == "trails" and stem != "index":
            return (isl, f"{q}&pins={listed(rel, h)}", html.unescape(H1_RE.search(h)[1]), line, "places")
        if not m:
            return (isl, q, f"{NAME[isl]} {many}", line, "places")
        name = ABOUT_RE.search(h)
        if not name:
            sys.exit(f"{rel}: no place name in the page's data")
        # Without what stands in brackets behind it: the line has to fit a phone, and the page's title says it in full.
        return (m[1], f"{q}&at={m[2]}", re.sub(r" \([^()]*\)$", "", html.unescape(name[1])), line, "place")
    if inner in ("best", "guide", "food", "things-to-do"):
        isl = FOLDER.get(folder, "kauai")
        if inner == "food" and stem == "index":
            return (isl, "tab=food", FOOD["food"], PLACES, "food")
        if inner == "food":
            return (isl, f"tab=food&pins={listed(rel, h)}", html.unescape(H1_RE.search(h)[1]), PLACES, "food")
        if v := kauai_list(rel):
            return v
        if stem.startswith("gifts-"):
            return (isl, "tab=food&sub=crafts", FOOD["crafts"], PLACES, "list")
        if inner == "things-to-do":
            return (isl, f"tab=family&pins={listed(rel, h)}", "Things to do", PLACES, "list")
        if inner == "best" and folder and stem != "index" and stem not in PLACE:
            return only_listed(with_kind(isl, stem, "list"), stem, h)
        return with_kind(isl, stem, {"best": "list", "food": "food"}.get(inner, "month" if re.search(r"-in-(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)", stem) else "guide"))
    if top in ("hawaii", "seasons"):
        named = [k for k in FOLDER if re.search(rf"(?:^|-){k}(?:-|$)", stem)]
        kind = "season" if top == "seasons" else "statewide"
        if len(named) == 1:
            return with_kind(FOLDER[named[0]], stem, kind)
        if stem == "open-on-holidays":            # the sights on Oʻahu that the page names: it has the most, and the other islands are one tap away
            ids = {CTA_PLACE.search((ROOT / f"{p}.html").read_text(encoding="utf-8"))[2] for p in re.findall(r'<a href="/(oahu/activities/[\w-]+)"', h)}
            return ("oahu", f"tab=family&pins={','.join(sorted(ids))}", "These sights on Oʻahu", PLACES, kind)
        return (FIRST.get(stem, "oahu"), "", "The live map", BEACHES, kind)
    if folder and rel == f"{folder}/index.html":
        return (FOLDER[folder], "", NAME[FOLDER[folder]], BEACHES, "hub")
    m = re.fullmatch(r"(?:things-to-do-)?(kauai|maui|oahu|big-island)(?:-beaches|-travel-guide)?\.html", rel)
    if m:
        return with_kind(FOLDER[m[1]], stem, "guide")
    return None


def kauai_list(rel):
    """The view of a Kauaʻi list that names nothing but places with a card of one kind, or None."""
    page = LISTS.get(rel[:-5])
    kinds = {kauai.kind_of(r) if kauai.pins(r) else "" for r in page["rows"]} if page else {""}
    if len(kinds) > 1 or not kinds <= set(PINNED):
        return None
    kind = kinds.pop()
    q, line = PINNED[kind]
    name = page.get("map_name") or (with_kind("kauai", rel.rsplit("/", 1)[-1][:-5], "list")[2] if kind == "beach" else page["h1"].split(":")[0])
    return ("kauai", f"{q}pins={','.join(dict.fromkeys(i for r in page['rows'] for i in kauai.pins(r)))}", name, line, "list")


def only_listed(v, stem, h):
    """The view of a page that lists beaches, on exactly those beaches. A filter of the app would show other ones: it
    leaves out the beaches the app draws under Hazards alone, and holds some that are on no list."""
    isl, _, name, line, kind = v
    ids = {CTA_BEACH.search((ROOT / f"{page}.html").read_text(encoding="utf-8"))[2] for page in ROW_BEACH.findall(h[h.index("<h1>"):])}
    if not ids:
        sys.exit(f"{stem}: a list of beaches with no beach on it")
    return (isl, f"pins={','.join(sorted(ids))}", next((n for words, n in CALLED.items() if stem.endswith(words)), name), line, kind)


def listed(rel, h):
    """The places a list page holds, by the ids the app knows them by, in the page's order. A row links the place on the
    map or the place's own page, whose button names it."""
    ids = []
    for on_map, page in ROW_LINK.findall(h[h.index("<h1>"):h.index('<a class="cta"')]):
        m = None if on_map or not (ROOT / f"{page}.html").is_file() else CTA_PLACE.search((ROOT / f"{page}.html").read_text(encoding="utf-8"))
        ids.append(on_map or (m[2] if m else ""))
    ids = list(dict.fromkeys(i for i in ids if i))
    rows = len(re.findall(r'<div class="pl">', h)) or int(re.search(r'"numberOfItems": (\d+)', h)[1])
    if len(ids) != rows:
        sys.exit(f"{rel}: {rows} places on the page, {len(ids)} of them known to the map")
    return ",".join(ids)


def with_kind(isl, stem, kind):
    if stem in PLACE:
        q, name, line = PLACE[stem]
        return (isl, q, name, line, kind)
    for words, q, name, line in KIND:
        if re.search(words, stem):
            return (isl, q, name, line, kind)
    return (isl, "", NAME[isl], BEACHES, kind)


def block(v):
    isl, rest, name, line, kind = v
    q = f"island={isl}" + (f"&{rest}" if rest else "")
    many = name == "The live map"
    title = name if many else f"{name} on the live map"
    picks = ""
    if many:
        picks = '<p class="lm-isl">' + "".join(
            f'<a href="/?island={k}"{" aria-current=" + chr(34) + "true" + chr(34) if k == isl else ""}>{n}</a>' for k, n in NAME.items()) + "</p>"
    everyone = kind in ("map", "place", "places")
    return (f'\n<!-- live-map -->\n<section class="lm" id="live-map" data-view="{e(q)}" data-kind="{kind}" data-name="{e(title)}" aria-label="{e(title)}"'
            f'{" data-all" if everyone else " hidden"}><a class="lm-skip" href="#after-map">Skip the map</a><p class="lm-h">{e(title)}</p>{picks}'
            f'<div class="lm-box"><a class="lm-go" rel="nofollow" href="/?{e(q)}">Load the live map</a></div>'
            f'<p class="lm-n" id="after-map"><span>{e(line)}</span><a class="lm-full" rel="nofollow" href="/?{e(q)}">Full screen</a></p></section>'
            f'{"" if everyone else HALF}<script src="/live-map.js" defer></script>\n<!-- /live-map -->')


def seat(h, rel):
    """Where the map goes: right under the page's answer. On a month page the answer is its weather section, on a
    weather by month guide the tables of the year, on a box jellyfish calendar the dates."""
    i = h.find("<!-- /mw:weather -->")
    if i >= 0:
        return h.index("</section>", i) + len("</section>")
    for mark in ("<!-- /mw:year -->", "<!--/tldr-->", "<!--/calm-now-->", "<!--/island-summary-->", "<!--/closures-now-->", "<!--/alerts-now-->", "<!--/water-now-->",
                 "<!--/jelly-dates-->", "<!--/beach-map-->", "<!--/tour-book-->"):
        if mark in h:
            return h.index(mark) + len(mark)
    i = h.find("</h1>")
    if i < 0:
        sys.exit(f"{rel}: no title to put the map under")
    i += 5
    while m := OPENING.match(h, i):
        i = m.end()
    return i


def put(h, rel):
    v = view(rel, h)
    out = CSS_RE.sub("", BLOCK_RE.sub("", h))
    if not v:
        return out
    i = seat(out, rel)
    out = out[:i] + block(v) + out[i:]
    before = "<!-- convert-head -->" if "<!-- convert-head -->" in out else "</head>"        # build_convert.py keeps its block last
    return out.replace(before, CSS + "\n" + before, 1)


def pages():
    """Every page of the site that is in the sitemap and gets a map, as (path in the repo, text)."""
    for u in re.findall(r"<loc>https://oceansafety\.app/([^<]+)</loc>", (ROOT / "sitemap.xml").read_text(encoding="utf-8")):
        for f in (u + ".html", u.rstrip("/") + "/index.html", u):
            p = ROOT / f
            if p.is_file():
                h = p.read_text(encoding="utf-8")
                if view(f, h):
                    yield f, h
                break


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--check", action="store_true")
    ap.add_argument("--list", action="store_true", help="print the view each page opens on")
    args = ap.parse_args()
    n = changed = 0
    for f, h in pages():
        n += 1
        if args.list:
            print(f, *view(f, h)[:3], sep=" | ")
            continue
        new = put(h, f)
        if new != h:
            changed += 1
            if args.check:
                print(f"would change: {f}")
            else:
                (ROOT / f).write_text(new, encoding="utf-8")
    if not args.list:
        print(f"{n} pages with the live map | {'would change' if args.check else 'changed'}: {changed}")
    sys.exit(1 if args.check and changed else 0)


if __name__ == "__main__":
    main()
