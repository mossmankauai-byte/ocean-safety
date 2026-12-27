#!/usr/bin/env python3
"""Checks for the Kauaʻi lists in /best/ that scripts/build_kauai_lists.py writes.

Why: a list that names a pick sends people to a door. After Hurricane Lowell
(September 2026) two of our picks were closed and three lists still named them,
because nothing tied a row to the day it was read. These checks hold each page
to scripts/data/kauai_lists.json, and hold every page in /best/ to the list of
places that file records as closed.

Run: python3 scripts/test_kauai_lists.py
"""
import datetime
import html
import json
import pathlib
import re
import subprocess
import sys

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
import build_kauai_lists as K  # noqa: E402
import sunset_months as S  # noqa: E402

ROOT = K.ROOT
ROW = re.compile(r'<div class="pick"([^>]*)><div class="pick-h"><span class="pick-rank">(\d+)</span><span class="pick-name">(.*?)</span></div>'
                 r'<div class="pick-meta">(.*?)</div><div class="pick-why">(.*?)</div><div class="pick-links">(.*?)</div></div>')
NAME = re.compile(r'<span class="pick-name">(.*?)</span>')
CRUMB = re.compile(r'<nav class="crumb">[^\n]*&rsaquo; ([^<]*)</nav>')
TITLE = re.compile(r"<title>([^<]*)</title>")
DESC = re.compile(r'<meta name="description" content="([^"]*)"')
COUNT = re.compile(r"\b(\d+) (?:Places|Everyday Places|Shops|Taprooms|Fish Counters|Beaches|Lifeguarded Beaches|Trucks|Stops|Picks|Open Now|With No Hike|That Cost Nothing)\b")
MAP_LINK = re.compile(r'href="/\?island=kauai&amp;(food|hike|beach|act|market)=([a-z0-9_]+)"')
DASH = re.compile("[\u2013\u2014]")
CHIP = re.compile(r'<a class="chip" href="[^"]+">([^<]*)</a>')
CUT_AT = 40   # the delivery that made these pages cut a path label at 40 characters, mid word
CHIP_CUT_AT = 28   # and the label of a link to another list at 28
FAILS = []
RAN = 0


def ok(cond, msg):
    global RAN
    RAN += 1
    if not cond:
        FAILS.append(msg)


def text(s):
    return html.unescape(re.sub(r"<[^>]+>", " ", s))


def readable(page):
    """The page without its styles and scripts, the data block kept: what a person or a search engine reads."""
    ld = "".join(m.group(2) for m in K.LD_RE.finditer(page))
    return re.sub(r"<(script|style)\b[\s\S]*?</\1>", " ", page) + ld


def short_date(iso):
    d = datetime.date.fromisoformat(iso)
    return f"{d:%b} {d.day}, {d.year}"


def test_builder_is_in_step():
    r = subprocess.run([sys.executable, str(ROOT / "scripts/build_kauai_lists.py"), "--check"], capture_output=True, text=True)
    ok(r.returncode == 0, "scripts/build_kauai_lists.py --check: a page is out of step with kauai_lists.json: " + r.stdout.strip()[-300:])


def test_pages(d, ids, over):
    day = short_date(d["checked"])
    for path, page in d["pages"].items():
        h = (ROOT / f"{path}.html").read_text(encoding="utf-8")
        rows = ROW.findall(h)
        ok([html.unescape(r[2]) for r in rows] == [r["name"] for r in page["rows"]], f"{path}: the rows on the page are not the rows in the data file")
        ok([int(r[1]) for r in rows] == list(range(1, len(rows) + 1)), f"{path}: the rows are not numbered 1 to {len(rows)}")
        ld = K.LD_RE.findall(h)
        ok(len(ld) == 1, f"{path}: {len(ld)} data blocks")
        graph = json.loads(ld[0][1])["@graph"] if len(ld) == 1 else []
        kinds = [n.get("@type") for n in graph]
        ok("FAQPage" not in kinds, f"{path}: the data block still holds questions that name the old picks")
        lists = [n for n in graph if n.get("@type") == "ItemList"]
        ok(len(lists) == 1 and [i["name"] for i in lists[0]["itemListElement"]] == [r["name"] for r in page["rows"]]
           and lists[0].get("numberOfItems") == len(page["rows"]), f"{path}: the list in the data block is not the rows")
        web = [n for n in graph if n.get("@type") == "WebPage"]
        ok(len(web) == 1 and web[0].get("dateModified") == d["checked"], f"{path}: dateModified is not the day the places were read")
        title, desc = TITLE.search(h), DESC.search(h)
        ok(title and html.unescape(title.group(1)) == over[path]["title"], f"{path}: the title is not the one in ctr_meta_overrides.json")
        ok(desc and html.unescape(desc.group(1)) == over[path]["desc"], f"{path}: the description is not the one in ctr_meta_overrides.json")
        ok(len(over[path]["title"]) <= 65, f"{path}: title is {len(over[path]['title'])} characters")
        ok(len(over[path]["desc"]) <= 160, f"{path}: the description is {len(over[path]['desc'])} characters, and a search result cuts it at about 160")
        for n in COUNT.findall(over[path]["title"]) + COUNT.findall(page["h1"]):
            ok(int(n) == len(page["rows"]), f"{path}: the title says {n} places and the list has {len(page['rows'])}")
        ok(not K.TWO_WORDS.search(h), f"{path}: the name is OceanSafe, one word")
        for attrs, _, name, _, why, links in rows:
            row = next((r for r in page["rows"] if r["name"] == html.unescape(name)), None)
            if not row:
                continue
            ok(day in text(why), f"{path}: the row for {row['name']} does not say it was read on {day}")
            link = MAP_LINK.findall(links)
            want = [(K.kind_of(row), row["id"])] if row.get("id") and row.get("map", True) else []
            ok(link == want, f"{path}: {row['name']} map link is {link}, expected {want}")
            ok(not link or link[0][1] in ids[link[0][0]], f"{path}: {row['name']} links to a record the map does not have")
            ok(("data-place" in attrs) == bool(row.get("id")), f"{path}: {row['name']} data-place does not follow its record id")
            ok(row.get("map", True) or row.get("map_note"), f"{path}: {row['name']} holds its map link back without saying why")
            ok('target="_blank"' not in links or 'rel="noopener"' in links, f"{path}: {row['name']} opens a new tab without rel=noopener")


def test_no_closed_place(d, over):
    """A place the data file records as closed is not a row on any /best/ page, and no search description names it as open."""
    pages = sorted((ROOT / "best").glob("*.html"))
    ok(len(pages) > 50, f"only {len(pages)} pages in /best/")
    for c in d["closed"]:
        rx = re.compile(c["match"], re.I)
        for p in pages:
            h = p.read_text(encoding="utf-8")
            names = [html.unescape(n) for n in NAME.findall(h)]
            ok(not any(rx.search(n) for n in names), f"best/{p.name}: a row names {c['name']}, which is closed ({c['source']})")
            # the page's own search title and description too: most pages in /best/ have no entry in the overrides file,
            # and the kids list named Salt Pond Beach Park in its description while the County listed the park as closed
            for what, m in (("title", TITLE.search(h)), ("description", DESC.search(h))):
                s = html.unescape(m.group(1)) if m else ""
                ok(not rx.search(s) or "closed" in s.lower(), f"best/{p.name}: the {what} names {c['name']} without saying it is closed")
        for path, v in over.items():
            if path.startswith("best/"):
                for field in ("title", "desc"):
                    s = v[field]
                    ok(not rx.search(s) or "closed" in s.lower(), f"{path}: the {field} names {c['name']} without saying it is closed")
    # the patterns find the places they are for, and leave the beach beside the restaurant alone
    hit = lambda name: [c["name"] for c in d["closed"] if re.search(c["match"], name, re.I)]
    ok(hit("The Beach House") == ["The Beach House Restaurant"] and hit("RumFire Poipu Beach") == ["RumFire Poipu Beach"]
       and hit("Rum Fire") == ["RumFire Poipu Beach"], "the closed place patterns miss their own places")
    ok(hit("Lawai Beach (Beach House)") == [] and hit("Lāwaʻi Beach (Beach House)") == [], "the Beach House pattern takes the beach for the restaurant")
    ok(hit("Salt Pond Beach Park") == ["Salt Pond Park"] and hit("Salt Pond Beach") == ["Salt Pond Park"], "the Salt Pond pattern misses the park's own names")


def test_sunset_months(d):
    """The sunset list says in which months the sun goes down into the ocean. The outline of the island has to agree."""
    rows = d["pages"]["best/best-beach-for-sunset-kauai"]["rows"]
    outline, pins = S.rings("kauai"), S.pins("kauai")
    full = "January February March April May June July August September October November December".split()
    for r in rows:
        first, last = (S.MONTHS.index(m) for m in r["sunset"])
        got = S.share(outline, *r.get("stand", pins[r["id"]]))
        for k in range((last - first) % 12 + 1):
            m = (first + k) % 12
            ok(got[S.MONTHS[m]] >= .5, f"sunset list: {r['name']} is given for {full[m]}, and land hides the sun from {1 - got[S.MONTHS[m]]:.0%} of the beach")
        ok(full[first] in r["where"] and (full[last] in r["where"] or f"early {full[(last + 1) % 12]}" in r["where"]),
           f"sunset list: {r['name']} says {r['where']!r}, and its months are {full[first]} to {full[last]}")
    # Polihale looks straight out to sea, and the beaches of the east side never see it
    ok(min(S.share(outline, *pins["polihale"]).values()) == 1 and max(S.share(outline, *pins["kealia"]).values()) == 0,
       "scripts/sunset_months.py gives Polihale or Keālia a sunset they do not have")


def test_every_best_page():
    """No dash on any page in /best/, and no path label or link label cut short."""
    for p in sorted((ROOT / "best").glob("*.html")):
        h = p.read_text(encoding="utf-8")
        ok(not DASH.search(readable(h)), f"best/{p.name}: an em or en dash")
        for chip in map(html.unescape, CHIP.findall(h)):
            ok(len(chip) != CHIP_CUT_AT and chip == chip.strip() and chip.count("(") == chip.count(")"),
               f"best/{p.name}: a link label looks cut short: {chip!r}")
        m = CRUMB.search(h)
        if not m:
            continue
        label = html.unescape(m.group(1))
        ok(len(label) != CUT_AT and label.count("(") == label.count(")") and label == label.strip(),
           f"best/{p.name}: the path label looks cut short: {label!r}")
        ok('"position": 3, "name": ' + json.dumps(label, ensure_ascii=False) in h, f"best/{p.name}: the path label on the page is not the one in its data block")


def main():
    d = K.load()
    ids = K.map_ids()
    over = json.loads(K.meta.DATA.read_text(encoding="utf-8"))
    K.check_data(d, ids)
    test_builder_is_in_step()
    test_pages(d, ids, over)
    test_no_closed_place(d, over)
    test_sunset_months(d)
    test_every_best_page()
    for f in FAILS:
        print("FAIL:", f)
    print(f"{RAN} checks, {len(FAILS)} failed")
    sys.exit(1 if FAILS else 0)


if __name__ == "__main__":
    main()
