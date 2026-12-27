#!/usr/bin/env python3
"""The Kauaʻi lists in /best/ whose places were read again at each place's own website.

Why: these pages were written in June 2026 and said "verified open as of 2026-06-13". Hurricane Lowell damaged the
south shore in September 2026, and on Dec 26 2026 two places they ranked (RumFire Poipu Beach, The Beach House)
said on their own websites that they were closed. The same pages were also the most shown lists in search while
naming only one to three places.

How a page is made
  * scripts/data/kauai_lists.json holds each page's rows. Every fact in a row was read on the day in `checked`,
    at the source the row names. A place with no website of its own was checked at its Google Maps listing,
    and the row says so. A fact that comes from our June note says that too.
  * The page says what it is ordered by (best/DELIVERY.yml). Kauaʻi lists may name a pick.
  * A row whose place has a record on the map carries data-place, and links the map card. `kind` says which list the
    record is in: food (the default: restaurants, trucks, bars and coffee, shops and groceries), hike, beach, act or
    market. When every row of a list is one kind of food, hike or act record, its live map shows exactly those places
    (scripts/live_map.py). `map: false` holds that link while the card still says something the place's website no longer does.
  * The days and hours of a market are not typed here: the builder reads them from its record, so the list, the map and
    the market's own page cannot disagree.
  * A trail row follows its record: a trail the State lists as closed is never a row, and a row for one that is
    partly open says so.
  * A place in `closed` is never a row on any page in /best/. The page that used to rank it says so in its
    opening lines instead.
  * The questions block in the page's data is dropped: its text named the old first pick, and nothing on the
    page showed it.

A post-processor: it rewrites the page's data block, title line, opening lines and rows in place, leaves the
rest alone (the live map block stays where scripts/live_map.py put it) and is safe to run twice. The search
title and description of each page are in scripts/data/ctr_meta_overrides.json, and this script applies them
to its own pages the way scripts/ctr_page_meta.py does, so one run leaves a page whole. It also names each list
on best/index.html the way the list names itself, and moves the page's day in sitemap.xml up to the day in `checked`.

A new list starts as a copy of a finished list page with the address changed in its head and its data block. Then add its
row to best/index.html, its entry to the two data files, run this script, scripts/build_page_cards.py (it draws the share
picture) and scripts/live_map.py.

Usage: python3 scripts/build_kauai_lists.py [--check]
Test:  python3 scripts/test_kauai_lists.py
"""
import argparse
import datetime
import html
import json
import pathlib
import re
import subprocess
import sys
import urllib.parse

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
import ctr_page_meta as meta  # noqa: E402
import market_times as times  # noqa: E402

ROOT = pathlib.Path(__file__).resolve().parent.parent
DATA = ROOT / "scripts/data/kauai_lists.json"
INDEX = ROOT / "best/index.html"
SITEMAP = ROOT / "sitemap.xml"
SITE = "https://oceansafety.app"
e = lambda s: html.escape(str(s), quote=True)

LD_RE = re.compile(r'(<script type="application/ld\+json">)(.*?)(</script>)', re.S)
H1_RE = re.compile(r"<h1>.*?</h1>", re.S)
TWO_WORDS = re.compile(r"Ocean[\s\u00a0]+Safe(?!ty)")   # the name is one word; scripts/one_name.py reads this file too
CRUMB_RE = re.compile(r'(<nav class="crumb">[^\n]*&rsaquo; )[^<]*(</nav>)')
INTRO_RE = re.compile(r'<p class="intro">.*?</p>', re.S)
NOTE_STYLE = 'font-size:12px;color:var(--mute);margin:-6px 0 16px'
NOTE_RE = re.compile(r'<p style="' + re.escape(NOTE_STYLE) + r'">.*?</p>', re.S)
ROW_START = '<div class="pick"'
RECORDS = {"food": ("FOODS", "FOOD_TRUCKS", "DRINKS", "LOCAL_CRAFTS", "GROCERIES"), "hike": ("HIKES",), "beach": ("B",), "act": ("ACTS",),
           "market": ("FMARKETS",)}   # by the word the app opens them with
DASH = re.compile("[\u2012\u2013\u2014\u2015]")
# An ʻokina typed as an apostrophe in a Hawaiian place name.
PLAIN_OKINA = re.compile(r"Kaua'i|Po'ip|Kapa'a|Lihu'e|Līhu'e|O'ahu|Hawai'i|Kaumuali'i|'Ele'ele")


def load():
    d = json.loads(DATA.read_text(encoding="utf-8"))
    datetime.date.fromisoformat(d["checked"])
    return d


def map_ids():
    """The ids of the Kauaʻi records by kind: what ?food=, ?hike=, ?beach=, ?act= and ?market= open in the app."""
    ix = (ROOT / "index.html").read_text(encoding="utf-8")
    ids = {}
    for kind, names in RECORDS.items():
        ids[kind] = set()
        for name in names:
            i = ix.index(f"let {name}=[")
            ids[kind].update(re.findall(r"""\{"?id"?:['"]([\w-]+)['"]""", ix[i:ix.index("\n];", i)]))
    return ids


def kind_of(row):
    return row.get("kind", "food")


def trail_status():
    """Kauaʻi trails with a closure or a notice on their record, by id."""
    rows = json.loads((ROOT / "netlify/functions/data/beaches.json").read_text(encoding="utf-8"))["trails"]
    return {t["id"]: t["status"] for t in rows if t["island"] == "kauai" and t.get("status")}


def market_records():
    """The Kauaʻi farmers markets on the map, by id."""
    out = subprocess.run(["node", str(ROOT / "scripts/export_places.mjs")], capture_output=True, text=True, check=True).stdout
    return {m["id"]: m for m in json.loads(out)["kauai"]["markets"]}


def with_hours(page, markets):
    """The page with each market row's days and hours in front of its town."""
    said = lambda r: times.when(markets[r["id"]]).replace(":00 ", " ")
    rows = [{**r, "where": f'{said(r)} · {r["where"]}'} if kind_of(r) == "market" else r for r in page["rows"]]
    return {**page, "rows": rows}


def on_map(row):
    return bool(row.get("id")) and row.get("map", True)


def links(row):
    out = []
    if row.get("site"):
        out.append(f'<a href="{e(row["site"])}" target="_blank" rel="noopener">{e(row["site_label"])} ↗</a>')
    if row.get("maps_q"):
        q = urllib.parse.quote_plus(row["maps_q"])
        out.append(f'<a href="https://www.google.com/maps/search/?api=1&amp;query={q}" target="_blank" rel="noopener">Google Maps ↗</a>')
    if on_map(row):
        out.append(f'<a href="/?island=kauai&amp;{kind_of(row)}={e(row["id"])}">Open in OceanSafe →</a>')
    return out


def row_html(n, row):
    place = f' data-place="{e(row["id"])}"' if row.get("id") else ""
    pills = links(row)
    return (f'<div class="pick"{place}><div class="pick-h"><span class="pick-rank">{n}</span>'
            f'<span class="pick-name">{e(row["name"])}</span></div>'
            f'<div class="pick-meta">{e(row["where"])}</div>'
            f'<div class="pick-why">{e(row["text"])} {e(row["src"])}</div>'
            + (f'<div class="pick-links">{"".join(pills)}</div>' if pills else "") + "</div>")


def check_data(d, ids):
    """Stop on anything a page must never carry."""
    problems = []
    closed = [re.compile(c["match"], re.I) for c in d["closed"]]
    trails = trail_status()
    for path, page in d["pages"].items():
        if not (ROOT / f"{path}.html").is_file():
            problems.append(f"{path}: no such page")
        if len(page["rows"]) < 2:
            problems.append(f"{path}: fewer than two places is not a list")
        for row in page["rows"]:
            who = f'{path}: {row.get("name", "?")}'
            for f in ("name", "where", "text", "src"):
                if not row.get(f):
                    problems.append(f"{who}: no {f}")
            if any(c.search(row.get("name", "")) for c in closed):
                problems.append(f"{who}: a closed place is a row")
            if kind_of(row) not in RECORDS:
                problems.append(f'{who}: no such kind {row["kind"]}')
            elif row.get("id") and row["id"] not in ids[kind_of(row)]:
                problems.append(f'{who}: no {kind_of(row)} record {row["id"]} on the Kauaʻi map')
            if kind_of(row) == "market" and not row.get("id"):
                problems.append(f"{who}: a market row needs its record, which holds the days and hours")
            if kind_of(row) == "hike" and trails.get(row.get("id")) == "closed":
                problems.append(f"{who}: the State lists this trail as closed")
            if kind_of(row) == "hike" and trails.get(row.get("id")) == "partial" and "open only" not in row["text"].lower():
                problems.append(f"{who}: part of this trail is closed and the row does not say so")
            if row.get("map") is False and not row.get("map_note"):
                problems.append(f"{who}: the map link is held with no reason")
            if row.get("site") and (not row["site"].startswith("https://") or not row.get("site_label")):
                problems.append(f"{who}: the website needs https and a label")
            if not links(row):
                problems.append(f"{who}: nothing to open")
        text = json.dumps(page, ensure_ascii=False)
        if DASH.search(text):
            problems.append(f"{path}: a dash in the copy")
        if PLAIN_OKINA.search(text):
            problems.append(f"{path}: an ʻokina typed as an apostrophe")
        if TWO_WORDS.search(text):
            problems.append(f"{path}: the name is OceanSafe, one word")
        if re.search(r"\bsafe\b", page["intro"] + page["note"], re.I):
            problems.append(f"{path}: nothing here is called safe")
    if problems:
        sys.exit("kauai_lists.json:\n  " + "\n  ".join(problems))


def one(rx, h, new, path, what):
    if len(rx.findall(h)) != 1:
        sys.exit(f"{path}: expected one {what}, found {len(rx.findall(h))}")
    return rx.sub(lambda _: new, h, count=1)


def data_block(raw, page, path, checked):
    g = json.loads(raw)
    graph = [n for n in g["@graph"] if n.get("@type") != "FAQPage"]
    kinds = [n.get("@type") for n in graph]
    if kinds != ["WebPage", "BreadcrumbList", "ItemList"]:
        sys.exit(f"{path}: the page's data holds {kinds}, not a page, its path and a list")
    web, crumbs, items = graph
    web["name"] = items["name"] = page["h1"]
    if page.get("crumb"):
        crumbs["itemListElement"][-1]["name"] = page["crumb"]
    web["dateModified"] = checked
    items["numberOfItems"] = len(page["rows"])
    items["itemListElement"] = [{"@type": "ListItem", "position": i, "name": r["name"]} for i, r in enumerate(page["rows"], 1)]
    g["@graph"] = graph
    return json.dumps(g, ensure_ascii=False)


def titled(h, path, over):
    """The search title and description, as scripts/ctr_page_meta.py would set them."""
    v = over.get(path)
    if not v:
        sys.exit(f"{path}: no title and description in ctr_meta_overrides.json")
    h = meta.TITLE_RE.sub(lambda _: f"<title>{e(v['title'])}</title>", h, count=1)
    h = meta.OGT_RE.sub(lambda m: m.group(1) + e(v["title"]) + m.group(2), h)
    return meta.DESC_RE.sub(lambda m: m.group(1) + e(v["desc"]) + m.group(2), h)


def build(h, page, path, checked, over):
    h = titled(h, path, over)
    m = LD_RE.search(h)
    if not m or len(LD_RE.findall(h)) != 1:
        sys.exit(f"{path}: expected one data block")
    h = h[:m.start(2)] + data_block(m.group(2), page, path, checked) + h[m.end(2):]
    h = one(H1_RE, h, f'<h1>{e(page["h1"])}</h1>', path, "title line")
    if page.get("crumb"):
        m = CRUMB_RE.search(h)
        if not m or len(CRUMB_RE.findall(h)) != 1:
            sys.exit(f"{path}: expected one path line")
        h = h[:m.end(1)] + e(page["crumb"]) + h[m.start(2):]
    h = one(INTRO_RE, h, f'<p class="intro">{e(page["intro"])}</p>', path, "opening paragraph")
    h = one(NOTE_RE, h, f'<p style="{NOTE_STYLE}">{e(page["note"])}</p>', path, "line under the opening paragraph")
    lines = h.split("\n")
    rows = [i for i, line in enumerate(lines) if line.startswith(ROW_START)]
    if not rows or rows != list(range(rows[0], rows[-1] + 1)):
        sys.exit(f"{path}: the rows are not one run of lines")
    lines[rows[0]:rows[-1] + 1] = [row_html(n, r) for n, r in enumerate(page["rows"], 1)]
    return "\n".join(lines)


def index_page(d):
    """best/index.html with each list named the way the list names itself."""
    h = INDEX.read_text(encoding="utf-8")
    for path, page in d["pages"].items():
        rx = re.compile(rf'(<a class="row" href="/{re.escape(path)}"><span class="nm">)[^<]*(</span>)')
        if len(rx.findall(h)) != 1:
            sys.exit(f"best/index.html: expected one link to {path}")
        h = rx.sub(lambda m: m.group(1) + html.escape(page["h1"], quote=False) + m.group(2), h)
    return h


def sitemap(d):
    """sitemap.xml with no list dated before the day its places were read. A later day stays."""
    x = SITEMAP.read_text(encoding="utf-8")
    for path in d["pages"]:
        rx = re.compile(rf"(<loc>{re.escape(SITE)}/{re.escape(path)}</loc>\s*<lastmod>)([^<]*)(</lastmod>)")
        if len(rx.findall(x)) != 1:
            sys.exit(f"sitemap.xml: expected one entry for {path}")
        x = rx.sub(lambda m: m.group(1) + max(m.group(2), d["checked"]) + m.group(3), x)
    return x


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--check", action="store_true", help="write nothing and exit 1 if a page would change")
    args = ap.parse_args()
    d = load()
    check_data(d, map_ids())
    over = json.loads(meta.DATA.read_text(encoding="utf-8"))
    markets = market_records()
    built = {ROOT / f"{path}.html": build((ROOT / f"{path}.html").read_text(encoding="utf-8"), with_hours(page, markets), path, d["checked"], over)
             for path, page in d["pages"].items()}
    built.update({INDEX: index_page(d), SITEMAP: sitemap(d)})
    changed = 0
    for p, new in built.items():
        if new != p.read_text(encoding="utf-8"):
            changed += 1
            if args.check:
                print(f"would change: {p.relative_to(ROOT)}")
            else:
                p.write_text(new, encoding="utf-8")
    print(f'{len(d["pages"])} Kauaʻi lists | {"would change" if args.check else "changed"}: {changed}')
    sys.exit(1 if args.check and changed else 0)


if __name__ == "__main__":
    main()
