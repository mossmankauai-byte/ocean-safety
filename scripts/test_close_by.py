#!/usr/bin/env python3
"""What a page calls close by has to be close by road, or at least joined by one.

Why: the town, trail, market and activity pages list the nearest places in a straight line. Until
Dec 26 2026 the first beach "close to" Kalalau Lookout was Keʻe, 6.4 miles, with its lifeguard hours,
and the drive between the two goes most of the way around Kauaʻi. An assistant reads that answer out.

This reads every row with a distance on those pages, and the readings at nearby beaches on the
beach pages, and checks three things against the records:

- no mountain, cliff or river stands between the page's place and the place on the row (scripts/no_road.py),
- a town, trail, market or activity page that gives distances says they are straight lines and the
  drive is longer,
- the line a Kauaʻi beach page writes under "Calmer nearby?" never offers a beach the map keeps only for
  its hazard, or a closed park. Until Dec 26 2026 four pages offered Brennecke Beach there.

Run: python3 scripts/test_close_by.py
"""
import html
import json
import pathlib
import re
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "scripts"))
from no_road import WALLS, apart, inside  # noqa: E402
import build_near_pages as N  # noqa: E402

FOLDER = {"kauai": "kauai", "maui": "maui", "oahu": "oahu", "hawaii": "big-island"}
ROW = re.compile(r'<li><a href="/([^"?]+)">(?:(?!</li>).)*?(?:about|,) (\d+(?:\.\d+)?) miles?(?:(?!</li>).)*</li>', re.S)
NEARBY = re.compile(r'<a [^>]*href="/([^"?]+)"[^>]*>[^<]*</a>(?: \([^)]*\))?, (\d+) mi\b')       # the daily job's list on a beach page
CALMER = re.compile(r"<p [^>]*><strong>(?:Calmer nearby\?|Nearby beaches, same reading)</strong> (.*?)</p>", re.S)       # the same list, on a page with no box
FAILS = []
RAN = 0


def ok(cond, msg):
    global RAN
    RAN += 1
    if not cond:
        FAILS.append(msg)


def text(s):
    return re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]+>", " ", s)))


def points():
    """Every place with a page: its path and where it is."""
    d = json.loads((ROOT / "netlify/functions/data/beaches.json").read_text(encoding="utf-8"))
    out = {}
    for kind, folder in (("beaches", "today"), ("trails", "trails"), ("activities", "activities"), ("markets", "markets")):
        for x in d[kind]:
            if not isinstance(x.get("lat"), (int, float)):
                continue
            isl = FOLDER[x["island"]]
            slug = x["id"] if kind == "beaches" else x["id"].replace("_", "-")
            out[f"today/{slug}" if folder == "today" and isl == "kauai" else f"{isl}/{folder}/{slug}"] = (x["lat"], x["lon"])
    return out


def never_offered():
    """Kauaʻi beach pages that must not stand under "Calmer nearby?": path and why."""
    d = json.loads((ROOT / "netlify/functions/data/beaches.json").read_text(encoding="utf-8"))["beaches"]
    return {f"today/{b['id']}": "a hazard only beach" if b.get("hazard_only") else "a closed park"
            for b in d if b["island"] == "kauai" and (b.get("hazard_only") or b.get("park_closed"))}


def main():
    at = points()
    ok(len(at) > 300, f"only {len(at)} places found in the connector data: its shape changed, so this check reads nothing")
    for w in WALLS:                      # a wall with nobody on one side guards nothing, and one with a place on both parts neighbors
        for name, side in ((w[1], w[2]), (w[3], w[4])):
            ok(any(inside(p, side) for p in at.values()), f"no_road.py: no place on our map is in {name}")
        ok(not [rel for rel, p in at.items() if inside(p, w[2]) and inside(p, w[4])], f"no_road.py: {w[1]} and {w[3]} overlap")
    pages = [(rel, p) for rel, p in at.items() if "/today/" not in rel and not rel.startswith("today/")]
    for isl, spots in N.PLACES.items():
        pages += [(f"{FOLDER.get(isl, isl)}/near/{N.F.slugify(s[0])}", (s[2], s[3])) for s in spots]
    rows = 0
    for rel, here in pages:
        f = ROOT / f"{rel}.html"
        if not f.is_file():
            continue
        page = f.read_text(encoding="utf-8")
        found = [(href, there) for href, _ in ROW.findall(page) if (there := at.get(href))]
        rows += len(found)
        for href, there in found:
            w = apart(here, there)
            ok(not w, f"{rel}: lists {href} as close by, and the drive goes a long way round: {w and w[1]} and {w and w[3]}")
        if found:
            seen = text(page)
            ok("straight line" in seen and "drive is longer" in seen, f"{rel}: gives distances and does not say they are straight lines")
    ok(rows > 900, f"only {rows} rows with a distance found: the way the pages are written changed, so this check reads nothing")
    beaches = 0
    for rel, here in at.items():
        f = ROOT / f"{rel}.html"
        if (rel.startswith("today/") or "/today/" in rel) and f.is_file():
            for href, _ in NEARBY.findall(f.read_text(encoding="utf-8")):
                if there := at.get(href):
                    beaches += 1
                    w = apart(here, there)
                    ok(not w, f"{rel}: gives a reading at {href} as a nearby beach, and the drive goes a long way round: {w and w[1]} and {w and w[3]}")
    ok(beaches > 250, f"only {beaches} readings at nearby beaches found on the beach pages: this check reads nothing there")
    never, lines = never_offered(), 0
    ok(len(never) > 5, f"only {len(never)} hazard only beaches found on Kauaʻi: the connector data changed, so this check reads nothing")
    for f in sorted((ROOT / "today").glob("*.html")):
        for line in CALMER.findall(f.read_text(encoding="utf-8")):
            lines += 1
            for href in re.findall(r'href="/([^"?]+)"', line):
                ok(href not in never, f"today/{f.name}: offers {href} beside \"Calmer nearby?\", and it is {never.get(href)}")
    ok(lines > 10, f"only {lines} Kauaʻi beach pages with a line of nearby beaches: this check reads nothing there")
    for m in FAILS[:40]:
        print("FAIL", m)
    print(f"{'FAIL' if FAILS else 'PASS'} · {RAN} checks, {rows} rows on {len(pages)} pages and {beaches} on the beach pages, {len(FAILS)} failed")
    sys.exit(1 if FAILS else 0)


if __name__ == "__main__":
    main()
