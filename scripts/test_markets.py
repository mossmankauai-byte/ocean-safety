#!/usr/bin/env python3
"""A farmers market is on every page, and in every answer, on each day it runs, and nowhere once it has stopped.

Why: until Dec 26 2026 the map, 40 pages and the connector sent people to five Kauaʻi markets that no longer
run. And only the app read every day of a market: Hilo Farmers Market, open daily, was missing from "farmers
markets open today" six days a week.

What it holds together:
- the records themselves: days and hours that make sense, a pin on the right island, and a tip that is not a
  review score or a note to ourselves,
- the three readers of a record (mktSlots and mktDays in index.html, scripts/market_times.py, the connector's
  data), which have to say the same days and hours,
- the pages: a market's own page, its island's list, the "open today" page, and the Kauaʻi list of picks,
- the markets in scripts/data/markets_gone.json, which no sitemap page, card, connector answer or Dashboard
  record may name as running, and whose old addresses have to lead somewhere,
- the day phrases on a market's card, which have to exist in Japanese and Hindi.

Run: python3 scripts/test_markets.py
"""
import html
import json
import pathlib
import re
import subprocess
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "scripts"))
import market_times as MT  # noqa: E402

FOLDER = {"kauai": "kauai", "maui": "maui", "oahu": "oahu", "hawaii": "big-island"}
BOX = {"kauai": (21.85, 22.25, -159.80, -159.28), "maui": (20.55, 21.05, -156.72, -155.96),
       "oahu": (21.24, 21.72, -158.30, -157.64), "hawaii": (18.90, 20.28, -156.08, -154.80)}
READ = ("name", "n", "address", "tip", "parking", "story", "look_for", "vendors", "website_label")
NOT_COPY = re.compile(r"yelp|tripadvisor|google (rating|reviews?)|★|\b\d\.\d\s*(stars?|/\s*5)|\d+ reviews?|\[|\bverify\b|placeholder|\btodo\b|\btbd\b", re.I)
DASH = re.compile("[\u2012\u2013\u2014\u2015]")
LIST = "best/best-farmers-markets-kauai-and-what-days.html"
FAILS = []
RAN = 0


def ok(cond, msg):
    global RAN
    RAN += 1
    if not cond:
        FAILS.append(msg)


def read(path):
    return (ROOT / path).read_text(encoding="utf-8")


def node(code):
    return json.loads(subprocess.run(["node", "-e", code], capture_output=True, text=True, check=True, cwd=ROOT).stdout)


def words(s):
    return re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]+>", " ", s)))


def plain(s):
    """A name as a guide without Hawaiian spelling would write it."""
    return s.lower().translate(str.maketrans("āēīōū", "aeiou", "ʻ'‘’"))


def records():
    out = json.loads(subprocess.run(["node", str(ROOT / "scripts/export_places.mjs")], capture_output=True, text=True, check=True).stdout)
    return {k: v["markets"] for k, v in out.items()}


def test_records(recs):
    ids = [m["id"] for ms in recs.values() for m in ms]
    ok(len(ids) == len(set(ids)), "two markets share an id")
    for isl, ms in recs.items():
        ok(len(ms) >= 8, f"{isl}: only {len(ms)} markets")
        a, b, c, d = BOX[isl]
        for m in ms:
            who = f"{isl} {m['id']}"
            seen = []
            for ds, start, end in MT.slots(m):
                ok(ds and all(isinstance(x, int) and 0 <= x <= 6 for x in ds), f"{who}: days are {ds}")
                ok(isinstance(end, int) and 240 <= start < end <= 1440, f"{who}: opens at {start} and closes at {end}")
                seen += ds
            ok(seen, f"{who}: no day or no hours")
            ok(len(seen) == len(set(seen)), f"{who}: one day is listed twice")
            ok(not m.get("days") or (m["day"] in m["days"] and len(m["days"]) > 1), f"{who}: `day` is not one of its `days`")
            ok(a < m["lat"] < b and c < m["lon"] < d, f"{who}: the pin is not on the island")
            for f in READ:
                for s in ([m[f]] if isinstance(m.get(f), str) else m.get(f) or []):
                    ok(not NOT_COPY.search(s), f"{who}: `{f}` holds a review score or a note to ourselves: {s[:90]}")
                    ok(not DASH.search(s), f"{who}: a dash in `{f}`")
            ok(m.get("address") and m.get("tip"), f"{who}: no address or no tip")


def test_readers_agree(recs, conn):
    """The app, the pages and the connector read the same days and hours out of one record."""
    ix = read("index.html")
    i = ix.index("const MKT_DAY=")
    code = ix[i:ix.index("\nlet mktMkrs", i)]
    app = node(f"""{code}
const out = JSON.parse(require('child_process').execFileSync('node', ['scripts/export_places.mjs']).toString()), r = {{}};
for (const k in out) for (const m of out[k].markets) r[m.id] = {{ slots: mktSlots(m).map((s) => [[...s.days], s.start_min, s.end_min]), said: mktDays(mktSlots(m).flatMap((s) => s.days)) }};
console.log(JSON.stringify(r));""")
    by = {m["id"]: m for m in conn["markets"]}
    ok(len(by) == sum(map(len, recs.values())), "the connector does not hold every market: run node scripts/build_assistant_data.mjs")
    for ms in recs.values():
        for m in ms:
            mine = [[ds, a, b] for ds, a, b in MT.slots(m)]
            theirs = [[sorted(ds, key=MT.week), a, b] for ds, a, b in app[m["id"]]["slots"]]
            ok(mine == theirs, f"{m['id']}: the app reads {theirs} and the pages read {mine}")
            ok(app[m["id"]]["said"] == MT.say_days(MT.days(m), short=True), f"{m['id']}: the app says {app[m['id']]['said']}, the pages {MT.say_days(MT.days(m), short=True)}")
            c = by.get(m["id"], {})
            want = [{"days": [MT.DAYS[x] for x in ds], "opens": MT.hm(a), "closes": MT.hm(b)} for ds, a, b in MT.slots(m)]
            got = [{**t, "days": sorted(t["days"], key=lambda x: MT.week(MT.DAYS.index(x)))} for t in c.get("times", [])]
            ok(got == want, f"{m['id']}: the connector says {got}, the record {want}")
            ok("day" not in c and "opens" not in c, f"{m['id']}: the connector still carries a single day")


def test_pages(recs):
    order = {d: i for i, d in enumerate(MT.DAYS)}
    for isl, ms in recs.items():
        f = FOLDER[isl]
        hub, today = words(read(f"{f}/markets/index.html")), read(f"{f}/markets/today.html")
        groups = {}
        for title, body in re.findall(r'<div class="grp"><h2>([^<]+)</h2>(.*?)</div>\n', today, re.S):
            day = next((d for d in MT.DAYS if d in title), None)
            if day and day not in groups: groups[day] = words(body)
        for m in ms:
            page = ROOT / f"{f}/markets/{m['id'].replace('_', '-')}.html"
            name = html.unescape(m["name"])
            ok(page.is_file(), f"{f}/markets: no page for {m['id']}")
            if page.is_file():
                h = page.read_text(encoding="utf-8")
                ok(f"It runs {MT.runs(m)}." in words(h), f"{page.relative_to(ROOT)}: does not say it runs {MT.runs(m)}")
                t = html.unescape(re.search(r"<title>([^<]*)</title>", h).group(1))
                ok(len(t) <= 60, f"{page.relative_to(ROOT)}: the title is {len(t)} characters")
            ok(f"{name} {MT.when(m)}" in hub, f"{f}/markets: the list does not say {name} runs {MT.when(m)}")
            for d in range(7):
                slot, group = MT.on(m, d), groups.get(MT.DAYS[d], "")
                said = f"{name} {MT.span(*slot)}" if slot else ""
                ok(said in group if slot else name not in group,
                   f"{f}/markets/today: {name} is {'missing on' if slot else 'listed on'} {MT.DAYS[d]}{' at ' + MT.span(*slot) if slot else ''}")
    # the Kauaʻi list of picks holds every market on the map, in the order of the week
    d = json.loads(read("scripts/data/kauai_lists.json"))["pages"][LIST[:-5]]
    by = {m["id"]: m for m in recs["kauai"]}
    rows = [r["id"] for r in d["rows"]]
    ok(sorted(rows) == sorted(by), f"{LIST}: the rows are not the Kauaʻi markets on the map: {sorted(set(rows) ^ set(by))}")
    first = [MT.week(by[i]["day"]) for i in rows if i in by]
    ok(first == sorted(first), f"{LIST}: the rows are not in the order of the week")
    n = re.search(r"All (\d+) markets", d["intro"])
    ok(n and int(n.group(1)) == len(rows), f"{LIST}: the opening lines count {n.group(1) if n else 'nothing'} and the list has {len(rows)}")


def test_gone(conn):
    """A market that has stopped is not on a page, a card or in an answer, and its old address leads to the list."""
    gone = {k: v for k, v in json.loads(read("scripts/data/markets_gone.json")).items() if isinstance(v, dict)}
    redirects = [line.split() for line in read("_redirects").splitlines() if line.startswith("/")]
    sitemap = read("sitemap.xml")
    pages = [u.replace("https://oceansafety.app/", "") for u in re.findall(r"<loc>([^<]+)</loc>", sitemap)]
    files = [p for p in ((u or "index") + ("index.html" if u.endswith("/") else ".html") for u in pages) if (ROOT / p).is_file()]
    ok(len(files) > 1500, f"only {len(files)} sitemap pages found on disk")
    others = ["index.html", "dashboard.html", "data/maui.js", "data/oahu.js", "data/hawaii.js", "llms.txt",
              "netlify/functions/data/beaches.json", "netlify/functions/data/card.json"]
    texts = {p: read(p) for p in dict.fromkeys(files + others)}
    for isl, g in gone.items():
        ok(g["line"] in read(f"{FOLDER[isl]}/markets/index.html") or html.escape(g["line"]) in read(f"{FOLDER[isl]}/markets/index.html"),
           f"{FOLDER[isl]}/markets: does not say which markets no longer run")
        ok(conn["markets_gone"].get(isl) == g["line"], f"the connector does not say which {isl} markets no longer run")
        for slug in g["pages"]:
            url = f"/{FOLDER[isl]}/markets/{slug}"
            ok(not (ROOT / f"{url[1:]}.html").exists(), f"{url}: a closed market still has a page")
            ok(f"{url}<" not in sitemap, f"{url}: a closed market is in the sitemap")
            for u in (url, url + ".html"):
                ok(any(r[0] == u and r[2:3] == ["301"] for r in redirects), f"{u}: no redirect to the island's market list")
            links = re.compile(re.escape(slug) + r"\b|" + re.escape(slug.replace("-", "_")) + r"\b")
            for p, t in texts.items():
                if links.search(t): ok(False, f"{p}: still links or names {slug}")
        ok(True, "")
        rx = re.compile("|".join(re.escape(plain(n)) for n in g["named"]))
        for p, t in texts.items():
            m = rx.search(plain(html.unescape(t)))
            ok(not m, f"{p}: names {m.group(0) if m else ''}, which no longer runs")


def test_languages(recs):
    """Every day phrase a market card can show exists in Japanese and Hindi."""
    said = {MT.say_days(ds, short=True) for ms in recs.values() for m in ms for ds in [MT.days(m)] + [s[0] for s in MT.slots(m)]}
    for lang in ("ja", "hi"):
        have = node(f"global.window={{}}; require('./data/i18n-{lang}.js'); console.log(JSON.stringify(Object.keys(window.I18N.{lang})))")
        for s in sorted(said):
            ok(s in have, f"data/i18n-{lang}.js: no translation for \"{s}\"")


def main():
    recs = records()
    conn = json.loads(read("netlify/functions/data/beaches.json"))
    test_records(recs)
    test_readers_agree(recs, conn)
    test_pages(recs)
    test_gone(conn)
    test_languages(recs)
    for f in FAILS:
        print("FAIL:", f)
    print(f"{RAN} checks, {len(FAILS)} failed")
    sys.exit(1 if FAILS else 0)


if __name__ == "__main__":
    main()
