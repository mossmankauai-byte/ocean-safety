#!/usr/bin/env python3
"""Add a "Same guide for the other islands" row to guide pages.

Each island has its own copy of the common guides (driving times, weather by
month, surf season, sunscreen law, sea turtles and so on). This links each
copy to the others, so a reader, a crawler or an assistant that lands on the
Kauaʻi page finds the Maui, Oʻahu and Hawaiʻi Island ones.

The row sits between <!-- sister-islands --> markers, so a rerun replaces it.
Run it after the guide generators, which write pages without the row. The daily job runs it too: until
Dec 28, 2026 it wrote the four snorkel conditions pages afresh each night and left their row off.

Usage:
    python3 scripts/link_sister_islands.py           # write
    python3 scripts/link_sister_islands.py --check   # report, write nothing, fail when a page is behind
"""
import pathlib
import re
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
LABEL = {"kauai": "Kauaʻi", "maui": "Maui", "oahu": "Oʻahu", "big-island": "Hawaiʻi Island"}
# topic: the page for each island, as a site path with no extension
TOPICS = {
    "Luaus compared": {"kauai": "best/best-luau-kauai-smith-s-vs-kalamaku", "maui": "maui/guide/maui-luaus-compared",
                       "oahu": "oahu/guide/oahu-luaus-compared"},
    "Driving times": {"kauai": "guide/kauai-driving-times-between-towns", "maui": "maui/guide/maui-driving-times-between-towns",
                      "oahu": "oahu/guide/oahu-driving-times-between-towns", "big-island": "big-island/guide/big-island-driving-times-between-towns"},
    "Weather month by month": {"kauai": "guide/kauai-weather-month-by-month", "maui": "maui/guide/maui-weather-month-by-month",
                               "oahu": "oahu/guide/oahu-weather-month-by-month", "big-island": "big-island/guide/big-island-weather-month-by-month"},
    "Surf season by shore": {"kauai": "guide/kauai-surf-season-when-each-shore-is-calm", "maui": "maui/guide/maui-surf-season-when-each-shore-is-calm",
                             "oahu": "oahu/guide/oahu-surf-season-when-each-shore-is-calm", "big-island": "big-island/guide/big-island-surf-season-when-each-shore-is-calm"},
    "Best time to visit": {"kauai": "guide/best-time-to-visit-kauai", "maui": "maui/guide/best-time-to-visit-maui",
                           "oahu": "oahu/guide/best-time-to-visit-oahu", "big-island": "big-island/guide/best-time-to-visit-the-big-island"},
    "Sunscreen law": {"kauai": "guide/reef-safe-sunscreen-kauai-act-104", "maui": "maui/guide/reef-safe-sunscreen-maui-mineral-only-law",
                      "oahu": "oahu/guide/reef-safe-sunscreen-oahu-hawaii-law", "big-island": "big-island/guide/reef-safe-sunscreen-big-island-law"},
    "Cell service": {"kauai": "guide/cell-service-connectivity-kauai", "maui": "maui/guide/cell-service-connectivity-maui",
                     "big-island": "big-island/guide/cell-service-connectivity-big-island"},
    "Sea turtles": {"kauai": "guide/see-sea-turtles-kauai", "maui": "maui/guide/see-sea-turtles-maui",
                    "oahu": "oahu/guide/see-sea-turtles-oahu", "big-island": "big-island/guide/see-sea-turtles-big-island"},
    "Whale watching": {"kauai": "guide/whale-watching-kauai", "maui": "maui/guide/whale-watching-maui",
                       "oahu": "oahu/guide/whale-watching-oahu", "big-island": "big-island/guide/whale-watching-big-island"},
    "Monk seals": {"kauai": "guide/hawaiian-monk-seals-kauai", "maui": "maui/guide/hawaiian-monk-seals-maui", "oahu": "oahu/guide/hawaiian-monk-seals-oahu"},
    "What to pack": {"kauai": "guide/what-to-pack-for-kauai", "maui": "maui/guide/what-to-pack-for-maui",
                     "oahu": "oahu/guide/what-to-pack-for-oahu", "big-island": "big-island/guide/what-to-pack-for-the-big-island"},
    "First time": {"kauai": "guide/first-time-on-kauai-what-to-know", "maui": "maui/guide/first-time-on-maui-what-to-know",
                   "oahu": "oahu/guide/first-time-on-oahu-what-to-know", "big-island": "big-island/guide/first-time-on-the-big-island-what-to-know"},
    "3 day itinerary": {"kauai": "guide/3-days-on-kauai", "maui": "maui/guide/3-days-on-maui",
                        "oahu": "oahu/guide/3-days-on-oahu", "big-island": "big-island/guide/3-days-on-the-big-island"},
    "5 day itinerary": {"kauai": "guide/5-days-on-kauai", "maui": "maui/guide/5-days-on-maui",
                        "oahu": "oahu/guide/5-days-on-oahu", "big-island": "big-island/guide/5-days-on-the-big-island"},
    "Snorkel safety": {"maui": "maui/guide/maui-snorkel-safety-where-people-get-in-trouble", "oahu": "oahu/guide/oahu-snorkel-safety-where-people-get-in-trouble",
                       "big-island": "big-island/guide/big-island-snorkel-safety-where-people-get-in-trouble"},
    "Travel guide": {"kauai": "kauai-travel-guide", "maui": "maui-travel-guide", "oahu": "oahu-travel-guide", "big-island": "big-island-travel-guide"},
    "Beaches": {"kauai": "kauai-beaches", "maui": "maui-beaches", "oahu": "oahu-beaches", "big-island": "big-island-beaches"},
    "Beaches to watch from shore": {"kauai": "today/dangerous-beaches", "maui": "maui/today/dangerous-beaches",
                                    "oahu": "oahu/today/dangerous-beaches", "big-island": "big-island/today/dangerous-beaches"},
    "Snorkel conditions today": {k: f"{k}/beaches/{k}-snorkel-conditions-today" for k in ("kauai", "maui", "oahu", "big-island")},
    "Where to stay": {"kauai": "guide/where-to-stay-on-kauai", "maui": "maui/guide/where-to-stay-on-maui",
                      "oahu": "oahu/guide/where-to-stay-on-oahu", "big-island": "big-island/guide/kona-vs-hilo"},
    "Sunset by month": {k: f"{k}/best/{k}-sunset-beaches" for k in ("kauai", "maui", "oahu", "big-island")},
    "Sunrise by month": {k: f"{k}/best/{k}-sunrise-beaches" for k in ("kauai", "maui", "oahu", "big-island")},
    "Tide pools": {k: f"{k}/best/{k}-tide-pools" for k in ("kauai", "oahu", "big-island")},
    "Boogie boarding beaches": {k: f"{k}/best/{k}-boogie-boarding-beaches" for k in ("kauai", "maui", "oahu")},
    "Beginner surf beaches": {k: f"{k}/best/{k}-beginner-surf-beaches" for k in ("kauai", "maui", "oahu", "big-island")},
    **{m: {"kauai": f"guide/kauai-in-{m.lower()}", "maui": f"maui/guide/maui-in-{m.lower()}", "oahu": f"oahu/guide/oahu-in-{m.lower()}",
           "big-island": f"big-island/guide/big-island-in-{m.lower()}"}
       for m in "January February March April May June July August September October November December".split()},
    "Things to do": {"kauai": "things-to-do-kauai", "maui": "things-to-do-maui", "oahu": "things-to-do-oahu", "big-island": "things-to-do-big-island"},
}
MARK = re.compile(r"<!-- sister-islands -->.*?<!-- /sister-islands -->\n?", re.S)


def row(topic, pages, me, styled=True):
    if not styled:      # pages without the chip styles get a plain line
        links = " &middot; ".join(f'<a href="/{p}">{topic}: {LABEL[k]}</a>' for k, p in pages.items() if k != me)
        return f'<!-- sister-islands --><p style="font-size:14px;margin:18px 0">Same guide for the other islands: {links}</p><!-- /sister-islands -->\n'
    chips = "".join(f'<a class="chip" href="/{p}">{topic}: {LABEL[k]}</a>' for k, p in pages.items() if k != me)
    return (f'<!-- sister-islands --><div class="crosslinks"><div class="lbl">Same guide for the other islands</div>'
            f'<div class="chips">{chips}</div></div><!-- /sister-islands -->\n')


def main():
    check = "--check" in sys.argv
    changed = missing = 0
    for topic, pages in TOPICS.items():
        live = {k: p for k, p in pages.items() if (ROOT / f"{p}.html").exists()}
        missing += len(pages) - len(live)
        if len(live) < 2:
            continue
        for k, p in live.items():
            f = ROOT / f"{p}.html"
            h = f.read_text(encoding="utf-8")
            new = MARK.sub("", h)
            at = new.find("<!-- top-beaches -->")      # stay above the top beaches row, which ctr_internal_links.py keeps just before the footer
            if at < 0:
                at = new.find("<footer")
            if at < 0:
                sys.exit(f"{f}: no footer to put the row before")
            new = new[:at] + row(topic, live, k, ".chip{" in new or ".chip {" in new) + new[at:]
            if new != h:
                changed += 1
                if not check:
                    f.write_text(new, encoding="utf-8")
    print(f"{changed} pages {'would change' if check else 'changed'}; {missing} listed pages not found")
    if check and changed:
        sys.exit("Run python3 scripts/link_sister_islands.py")


if __name__ == "__main__":
    main()
