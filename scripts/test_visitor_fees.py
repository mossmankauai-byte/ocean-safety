#!/usr/bin/env python3
"""A park that charges visitors must not be called free anywhere, and must give the same price everywhere.

Why: the State added four parks to its fee list in January and February 2026, and Maui County
began charging at two Kamaʻole lots in July. On Dec 26 2026 our map still said "Free" at Rainbow
Falls, Wailua Falls, ʻŌpaekaʻa Falls, the Wailua heiau, the Tantalus lookout, Kahaluʻu and the
Kamaʻole lots, gave the 2019 price at Kōkeʻe and the 2020 price at Big Beach, and listed four of
them on pages called "Free things to do". The guides on the same site had the right prices.

scripts/data/visitor_fees.json is the one place a price is kept. This reads the copies:

- the card of each place on the map (price and tags of an activity, parking line of a beach or trail),
- the page of all fees, hawaii/state-park-fees.html,
- the lists of free things to do (the Kauaʻi one in /best/ too), and the guides with a line of free places,
- pages that still give a price from before.

After a price change: read the agency's page, change the JSON and its `read` day, change the
cards it names, then run node scripts/build_assistant_data.mjs and the page builders.

Run: python3 scripts/test_visitor_fees.py
"""
import datetime
import html
import json
import pathlib
import re
import subprocess
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
FEES = json.loads((ROOT / "scripts/data/visitor_fees.json").read_text(encoding="utf-8"))
FOLDER = {"kauai": "kauai", "maui": "maui", "oahu": "oahu", "hawaii": "big-island"}
# Prices and booking sites that were right once. (text, why)
OLD = [("Park entry $5/car", "Kōkeʻe and Waimea Canyon charge $5 a person and $10 a vehicle"),
       ("Free entry; $5 non-resident parking", "Mākena charges $5 a person and $10 a vehicle"),
       ("Free lot at the park plus roadside on S. Kīhei Rd", "the Kamaʻole I lot charges visitors $10 a day"),
       ("$10 adults / kids free", "Kīlauea Point is $11 with the booking fee"),
       ("book via gostateparks.hawaii.gov. No permit, no entry", "Hāʻena is booked at gohaena.com"),
       ("reservation through gostateparks.hawaii.gov. No reservation, no entry", "Hāʻena is booked at gohaena.com"),
       ("Free (reservation required)", "Keʻe Beach is in Hāʻena State Park, which charges visitors $5 a person"),
       ("Free (donations welcome)", "the Hilo zoo charges admission since August 1, 2025")]
SKIP = {"node_modules", "tests", "tools", "docs"}

FAILS = []
RAN = 0


def ok(cond, msg):
    global RAN
    RAN += 1
    if not cond:
        FAILS.append(msg)


def text(s):
    s = re.sub(r"<(script|style)\b.*?</\1>", " ", s, flags=re.S)
    return re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]+>", " ", s))).strip()


def records():
    ex = json.loads(subprocess.check_output(["node", str(ROOT / "scripts/export_places.mjs")]))
    data = json.loads((ROOT / "netlify/functions/data/beaches.json").read_text(encoding="utf-8"))
    out = {f"{k}/act/{a['id']}": a for k, v in ex.items() for a in v["acts"]}
    out.update({f"{b['island']}/beach/{b['id']}": b for b in data["beaches"]})
    out.update({f"{t['island']}/hike/{t['id']}": t for t in data["trails"]})
    return out


def the_cards(recs):
    for p in FEES["places"]:
        for card in p["cards"]:
            r = recs.get(card)
            ok(r is not None, f"{card}: named under {p['name']} in visitor_fees.json, but there is no such record")
            if r is None:
                continue
            said = r.get("price", "") if "/act/" in card else r.get("parking", "")
            for m in p["money"]:
                ok(m in said, f"{card}: {p['name']} charges visitors {p['pays']}, and the card says {said!r}")
            ok("free" not in (r.get("tags") or []), f"{card}: tagged free, and {p['name']} charges visitors {p['pays']}")


def the_page():
    path = ROOT / "hawaii/state-park-fees.html"
    ok(path.exists(), "hawaii/state-park-fees.html is missing: python3 scripts/build_hawaii_pages.py --only=state-park-fees")
    if not path.exists():
        return
    page = path.read_text(encoding="utf-8")
    said = text(page)
    n = sum(p.get("parks", 0) for p in FEES["places"] if p["by"] == "state")
    title = html.unescape(re.search(r"<title>(.*?)</title>", page)[1])
    ok(f"All {n} Parks" in title, f"hawaii/state-park-fees.html: the title says {title!r}, the file counts {n} state parks")
    for p in FEES["places"]:
        ok(f"{p['pays']} {p['note']}" in said, f"hawaii/state-park-fees.html: {p['name']} is not given as {p['pays']!r}: rebuild the page")
        ok(p["src"].startswith("https://") and p["src"] in page, f"{p['name']}: no official page to link to")
        ok((ROOT / f"{p['link'].lstrip('/')}.html").exists(), f"{p['name']}: {p['link']} is not a page of ours")


def the_free_lists(recs):
    lists = [p for p in ROOT.glob("*/things-to-do/free-*.html")]
    ok(len(lists) >= 3, f"only {len(lists)} lists of free things to do found")
    paid = {}
    for p in FEES["places"]:
        for card in p["cards"]:
            island, kind, i = card.split("/")
            if kind == "act":
                paid[f"/{FOLDER[island]}/activities/{i.replace('_', '-')}"] = p["name"]
                paid[f"act={i}"] = p["name"]
    # the Kauaʻi list in /best/ has rows of its own: scripts/build_kauai_lists.py
    kauai = (ROOT / "best/best-free-things-to-do-kauai.html").read_text(encoding="utf-8")
    rows = re.findall(r'<div class="pick-links">(.*?)</div>', kauai)
    ok(len(rows) >= 5, f"best/best-free-things-to-do-kauai.html: only {len(rows)} rows found, so this check reads nothing")
    for href in re.findall(r'href="(/\?[^"]*)"', "".join(rows)):
        hit = next((n for u, n in paid.items() if html.unescape(href).endswith(u)), None)
        ok(hit is None, f"best/best-free-things-to-do-kauai.html: lists {href} as free, and {hit} charges visitors")
    for f in lists:
        for href in re.findall(r'<h2><a href="([^"]+)"', f.read_text(encoding="utf-8")):
            hit = next((n for u, n in paid.items() if html.unescape(href).endswith(u)), None)
            ok(hit is None, f"{f.relative_to(ROOT)}: lists {href} as free, and {hit} charges visitors")


def the_free_sentences(recs):
    """The guides that say "Free on the map: this place, that place", or "Free: this place" in a sentence of their own."""
    seen = 0
    paid = {recs[c]["name"]: p for p in FEES["places"] for c in p["cards"] if c in recs}
    for path in sorted(ROOT.rglob("*.html")):
        if SKIP & set(path.relative_to(ROOT).parts):
            continue
        for said in re.findall(r"Free on the map: ([^<]*)|<p>Free: ([^.<]*)", path.read_text(encoding="utf-8", errors="ignore")):
            seen += 1
            said = html.unescape("".join(said))
            for name, p in paid.items():
                ok(name not in said and p["say"].removeprefix("the ") not in said,
                   f"{path.relative_to(ROOT)}: says {name} is free, and it charges visitors {p['pays']}")
    ok(seen >= 3, "no guide with a line of free places was found: its words changed, so this check reads nothing")


def old_prices():
    for path in sorted(ROOT.rglob("*.html")):
        rel = path.relative_to(ROOT)
        # The demo copies of the app are not kept up to date and are not in the sitemap.
        if SKIP & set(rel.parts) or str(rel) in ("p/demo.html", "steward.html", "dashboard.html"):
            continue
        page = path.read_text(encoding="utf-8", errors="ignore")
        for old, why in OLD:
            ok(old not in page, f"{rel}: still says {old!r}, and {why}")


def main():
    recs = records()
    the_cards(recs)
    the_page()
    the_free_lists(recs)
    the_free_sentences(recs)
    old_prices()
    age = (datetime.date.today() - datetime.date.fromisoformat(FEES["read"])).days
    if age > 180:
        print(f"note: the prices were last read {age} days ago. Read the agency pages again.")
    if FAILS:
        print(f"{len(FAILS)} of {RAN} visitor fee checks failed:")
        for f in FAILS:
            print("  " + f)
        sys.exit(1)
    print(f"visitor fee check passed: {len(FEES['places'])} places, {RAN} checks")


if __name__ == "__main__":
    main()
