#!/usr/bin/env python3
"""What a page calls close by has to be close by road, or at least joined by one.

Why: the town, trail, market and activity pages list the nearest places in a straight line. Until
Dec 26 2026 the first beach "close to" Kalalau Lookout was Keʻe, 6.4 miles, with its lifeguard hours,
and the drive between the two goes most of the way around Kauaʻi. An assistant reads that answer out.

This reads every row with a distance on those pages, and the readings at nearby beaches on the
beach pages, and checks two things against the records:

- no road is missing between the page's place and the place on the row (scripts/no_road.py),
- a town, trail, market or activity page that gives distances says they are straight lines and the
  drive is longer.

Run: python3 scripts/test_close_by.py
"""
import html
import json
import pathlib
import re
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "scripts"))
from no_road import WALLS, apart  # noqa: E402
import build_near_pages as N  # noqa: E402

FOLDER = {"kauai": "kauai", "maui": "maui", "oahu": "oahu", "hawaii": "big-island"}
ROW = re.compile(r'<li><a href="/([^"?]+)">(?:(?!</li>).)*?(?:about|,) (\d+(?:\.\d+)?) miles?(?:(?!</li>).)*</li>', re.S)
NEARBY = re.compile(r'<a [^>]*href="/([^"?]+)"[^>]*>[^<]*</a>(?: \([^)]*\))?, (\d+) mi\b')       # the daily job's list on a beach page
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


def main():
    at = points()
    ok(len(at) > 300, f"only {len(at)} places found in the connector data: its shape changed, so this check reads nothing")
    for w in WALLS:                      # a wall with nobody on one side guards nothing
        for side in (w[2], w[4]):
            ok(any(side[0] < p[0] <= side[1] and side[2] <= p[1] < side[3] for p in at.values()),
               f"no_road.py: no place on our map is in {w[1] if side is w[2] else w[3]}")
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
            ok(not w, f"{rel}: lists {href} as close by, and no road joins {w and w[1]} and {w and w[3]}")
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
                    ok(not w, f"{rel}: gives a reading at {href} as a nearby beach, and no road joins {w and w[1]} and {w and w[3]}")
    ok(beaches > 250, f"only {beaches} readings at nearby beaches found on the beach pages: this check reads nothing there")
    for m in FAILS[:40]:
        print("FAIL", m)
    print(f"{'FAIL' if FAILS else 'PASS'} · {RAN} checks, {rows} rows on {len(pages)} pages and {beaches} on the beach pages, {len(FAILS)} failed")
    sys.exit(1 if FAILS else 0)


if __name__ == "__main__":
    main()
