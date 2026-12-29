#!/usr/bin/env python3
"""No page may promise a lifeguard at a beach whose record says there is none.

Why: a lifeguard line is copied from the beach record into about ten kinds of page, by builders
that run by hand and by the daily job. On Dec 26 2026 the record for Punaluʻu was corrected (the
County station is closed for now), and until every copy was found and rebuilt, about 30 pages
went on giving visitors hours for a tower with nobody in it. This reads the copies:

- a row in a list ("Kona, Lifeguard 9:30am to 4:45pm daily") that links to a beach with no lifeguard,
- the beaches close by on the page of a trail, an activity or a market,
- the glance box, the fact line, the question and the "Text your group" line on the beach's own page,
- the data behind the "lowest surf first" list on the four island pages.

It also reads the other way: a beach with a tower whose own page says there is no lifeguard.
And the counts: "Of the 45 Maui beaches OceanSafe tracks, 9 have a daily lifeguard" is a number written into
guides, start pages and search descriptions by hand. Two towers were shut in December 2026 (Punaluʻu, and Hāna
Bay, which is staffed for a children's program only), and until Dec 28 some fifteen pages went on saying ten.
A beach counts when its record has a lifeguard and its park is not closed.
And hours printed in any of those places are the hours in the record. Until Dec 26 2026 nine Maui
beaches had three different sets of hours on the site, all older than the County's own page.
A tower that is not staffed every day (seasonal_active) says so wherever it stands: hours without the days read as every day.
Until Dec 28 2026 four parks on Hawaiʻi Island where the County has lifeguards on weekends and holidays stood as "9:30am to
4:45pm daily" in the record and on some 90 pages, two of them on the list of beaches for kids with "a full time lifeguard".
And hours in a row say that they are the lifeguard's: until that day "Hāpuna Beach, 9:30am to 4:45pm daily" stood on 270 pages
and read as the hours the beach is open.
The records are read from netlify/functions/data/beaches.json (node scripts/build_assistant_data.mjs).

When only the glance box or the island page fails, the daily job has not run since the record
changed: run scripts/prerender_conditions.py, or start daily-freshness.yml by hand.

Run: python3 scripts/test_tower_lines.py
"""
import html
import json
import pathlib
import re
import sys

import build_shore_pages as SH

ROOT = pathlib.Path(__file__).resolve().parent.parent
SITE = "https://oceansafety.app"
HOURS = re.compile(r"\d{1,2}(:\d\d)?\s?[ap]\.?m\.?\s*to\s*\d{1,2}(:\d\d)?\s?[ap]\.?m", re.I)
SPAN = re.compile(r"(\d{1,2})(?::(\d\d))?\s?([ap])\.?m\.?\s*to\s*(\d{1,2})(?::(\d\d))?\s?([ap])\.?m", re.I)
TOWER = re.compile(r"(^|· )Lifeguard tower( ·|$)")
ROW = re.compile(r'<a class="row[^"]*" href="(?:' + re.escape(SITE) + r')?(/[^"#?]+)"[^>]*>(.*?)</a>', re.S)
SOME = re.compile(r"weekend|holiday|summer|not (?:always|staffed every day)|unstaffed|confirm|rely|by the county", re.I)      # what tells that a tower is not always staffed
SKIP = {"node_modules", "tests", "tools", "docs"}

WORDS = dict(zip("one two three four five six seven eight nine ten eleven twelve".split(), range(1, 13)))
N = r"(?P<n>\d+|(?i:" + "|".join(WORDS) + "))"
ISLE = {"Kauaʻi": "kauai", "Maui": "maui", "Oʻahu": "oahu", "Hawaiʻi Island": "hawaii", "Big Island": "hawaii",
        "カウアイ島": "kauai", "マウイ島": "maui", "オアフ島": "oahu", "ハワイ島": "hawaii"}
OF = "(?P<isle>" + "|".join(ISLE) + ")"
# the sentences that count: how many of our beaches on an island have a lifeguard, and out of how many
COUNTS = [re.compile(p) for p in (
    r"[Oo]f the (?P<all>\d+) " + OF + r" beaches OceanSafe tracks,? (?:only )?" + N + " have",
    N + r" of the (?P<all>\d+) " + OF + r" beaches OceanSafe tracks have",
    r"(?P<all>\d+) beach pages\. " + N + " have a lifeguard tower",
    r"which " + N + " have a (?:county )?lifeguard tower",
    r"(?P<all>\d+) beaches by shore(?:, | and marks the )" + N + r" (?:of them with|that have) a lifeguard tower",
    N + r" of the (?P<all>\d+) on this map have a lifeguard tower",
    N + r" (?:" + OF + r" )?beaches (?:on this island )?have (?:county |daily )?lifeguards",
    r"OceanSafeが記録する" + OF + r"(?P<all>\d+)か所のビーチのうち、[^。]{0,40}?(?P<n>\d+)か所",
)]
COUNTED = ("beaches OceanSafe tracks", " beach pages. ", " have a lifeguard tower", " have a county lifeguard tower", " of them with a lifeguard tower",
           " have lifeguards", " have county lifeguards", " have daily lifeguards", "OceanSafeが記録する")

FAILS = []
RAN = 0
READ = 0    # lines with hours that were held against a record


def ok(cond, msg):
    global RAN
    RAN += 1
    if not cond:
        FAILS.append(msg)


def text(s):
    return re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]+>", " ", s))).strip()


def spans(s):
    """the hours in a line, however they are written: 8am to 6:15pm and 8 AM to 6:15 PM are the same"""
    return {(int(a), b or "00", c.lower(), int(d), e or "00", f.lower()) for a, b, c, d, e, f in SPAN.findall(s)}


def same_hours(where, b, line):
    global READ
    said = spans(line)
    if said:
        READ += 1
        ok(said <= spans(b.get("lifeguard_hours") or ""), f"{where}: other lifeguard hours than the record of {b['name']} ({b.get('lifeguard_hours')}): {line[:120]}")
        ok(b["lifeguard"] != "seasonal_active" or SOME.search(line), f"{where}: gives the hours at {b['name']} without its days ({b.get('lifeguard_hours')}): {line[:120]}")


def days(where, b, line):
    """'not staffed every day' is a fact about the days, so it needs a record that gives them. Without them: not always staffed."""
    m = re.search(r"\b(not staffed every day|not always staffed)\b", line)
    if m:
        ok(b["lifeguard"] == "seasonal_active" and (m[1] == "not staffed every day") == bool(re.search("weekend", b.get("lifeguard_hours") or "", re.I)),
           f"{where}: {m[1]}, the record of {b['name']} says: {b.get('lifeguard_hours')}")


def whose(where, b, line):
    """hours beside a beach read as the hours it is open, so a row says that they are the lifeguard's"""
    ok(not HOURS.search(line) or re.search(r"guard|tower", line, re.I), f"{where}: hours at {b['name']} without the word lifeguard: {line[:120]}")


def records():
    rows = json.loads((ROOT / "netlify/functions/data/beaches.json").read_text(encoding="utf-8"))["beaches"]
    return {b["page"].replace(SITE, ""): b for b in rows if b.get("page")}


def the_lists(recs):
    seen = 0
    for path in sorted(ROOT.rglob("*.html")):
        rel = path.relative_to(ROOT)
        if SKIP & set(rel.parts):
            continue
        for href, inner in ROW.findall(path.read_text(encoding="utf-8", errors="ignore")):
            b = recs.get(href)
            if not b:
                continue
            # the warning under the row may quote other hours, so only the line with the facts is read
            facts = [text(x) for x in re.findall(r'<span class="rd">(.*?)</span>', inner, re.S)]
            if b["lifeguard"] != "none":
                for line in facts + [text(x) for x in re.findall(r'<div class="d">(Lifeguard tower.*?)</div>', inner, re.S)]:
                    same_hours(rel, b, line)
                    ok(b["lifeguard"] != "seasonal_active" or not TOWER.search(line), f"{rel}: does not say that the tower at {b['name']} is not staffed every day: {line[:120]}")
                    whose(rel, b, line)
                    days(rel, b, line)
                continue
            seen += 1
            for line in facts:
                ok(not (TOWER.search(line) or (HOURS.search(line) and not re.search(r"\bno lifeguard|not count on", line, re.I))),
                   f"{rel}: gives a lifeguard to {b['name']}, whose record says none: {line[:120]}")
    ok(seen > 300, f"only {seen} list rows to beaches without a lifeguard were found: the row markup changed, so this check reads nothing")


def the_promises(recs):
    """what a list says of the towers of all its beaches: a full time lifeguard, a lifeguard tower, a mark for kids, how many are staffed every day"""
    for key in ("kauai", "maui", "oahu", "big-island"):
        for what in ("beaches-with-lifeguards", "beaches-for-kids-and-toddlers", "swimming-beaches"):
            rel = f"{key}/best/{key}-{what}.html"
            s = (ROOT / rel).read_text(encoding="utf-8")
            rows = [recs[href] for href, _ in ROW.findall(s) if href in recs]
            every = [b for b in rows if b["lifeguard"] == "full_time"]
            ok(len(rows) > 2 and all(b["lifeguard"] != "none" for b in rows), f"{rel}: {len(rows)} rows, without a lifeguard: {[b['name'] for b in rows if b['lifeguard'] == 'none']}")
            if re.search("full[ -]time", text(re.sub(r'<a (?!class="row)[^>]*>.*?</a>', " ", s, flags=re.S)), re.I):      # the names of other lists, at the foot, are theirs
                ok(every == rows, f"{rel}: promises a full time lifeguard, not so at {[b['name'] for b in rows if b not in every]}")
            if what == "beaches-for-kids-and-toddlers":
                ok(all(b["kid_friendly"] for b in rows), f"{rel}: not for kids by the record: {[b['name'] for b in rows if not b['kid_friendly']]}")
            for m in re.finditer(r"(\d+) of (?:them as|these \d+ towers (?:is|are) not) staffed every day", text(s)):
                ok(int(m[1]) == (len(rows) - len(every) if " not " in m[0] else len(every)), f"{rel}: {m[0]}, the records have {len(every)} of {len(rows)} for every day")
            ok(every == rows or re.search(r"\d+ of (them as|these \d+ towers (is|are) not) staffed every day", text(s)), f"{rel}: does not say that some towers are not staffed every day")


def the_beach_pages(recs):
    boxes = 0
    for href, b in recs.items():
        path = ROOT / (href.strip("/") + ".html")
        ok(path.exists(), f"{href}: the record names a page that is not there")
        if not path.exists():
            continue
        s = path.read_text(encoding="utf-8")
        box = re.search(r"<p[^>]*>Lifeguard: (.*?)</p>", s, re.S)
        glance = text(box[1]) if box else ""
        boxes += bool(glance)
        fact = re.search(r'<div class="fact"><b>Lifeguard</b><span>(.*?)</span>', s, re.S)
        say = re.search(r'data-say="([^"]*)"', s)
        lines = {"Today at a glance": glance, "Beach facts": text(fact[1]) if fact else "", "Text your group": html.unescape(say[1]) if say else ""}
        if b["lifeguard"] == "none":
            for where, line in lines.items():
                ok(not HOURS.search(line) or re.search(r"\bno (county )?lifeguard|not count on", line, re.I), f"{href}: {where} gives lifeguard hours, the record says none: {line[:120]}")
            ok("What are the lifeguard hours at" not in s, f"{href}: asks for the lifeguard hours of a beach with no lifeguard")
        else:
            for where, line in lines.items():
                ok(not re.match(r"no (county )?lifeguard", line, re.I) and not re.search(r"\bNo lifeguard\.$", line), f"{href}: {where} says there is no lifeguard, the record has a tower: {line[:120]}")
                same_hours(f"{href}: {where}", b, line)
    ok(boxes > 100, f"only {boxes} beach pages with a lifeguard line in the glance box were found: its markup changed, so this check reads nothing")


def the_neighbors(recs):
    """the beaches close by on the page of a trail, an activity or a market"""
    seen = 0
    for path in sorted(ROOT.glob("*/*/*.html")):
        if path.parent.name not in ("activities", "markets", "trails"):
            continue
        for part in re.findall(r'<h2>Beaches close by</h2><ul class="list">(.*?)</ul>', path.read_text(encoding="utf-8"), re.S):
            for href, rest in re.findall(r'<li><a href="([^"]+)">[^<]*</a>(.*?)</li>', part, re.S):
                b, line = recs.get(href), text(rest)
                if not b:
                    continue
                seen += 1
                rel = path.relative_to(ROOT)
                if b["lifeguard"] == "none":
                    ok(not HOURS.search(line) or re.search(r"\bno lifeguard|not count on", line, re.I), f"{rel}: gives a lifeguard to {b['name']}, whose record says none: {line[:120]}")
                    continue
                same_hours(rel, b, line)
                whose(rel, b, line)
    ok(seen > 500, f"only {seen} beaches close by were found on the pages of trails, activities and markets: the markup changed, so this check reads nothing")


def the_towns(recs):
    """the beaches on the page of a town, a hotel or a harbor"""
    seen = 0
    for path in sorted(ROOT.glob("*/near/*.html")):
        rel = path.relative_to(ROOT)
        for href, line in re.findall(r'<li><a href="([^"]+)">[^<]*</a>: ([^<]*? away, (?:county lifeguard tower|no lifeguard)[^<]*)', path.read_text(encoding="utf-8")):
            b = recs.get(href.split("#")[0].replace(SITE, ""))
            ok(b, f"{rel}: {href} is on the list and has no record")
            if b:
                seen += 1
                ok(("county lifeguard tower" in line) == (b["lifeguard"] != "none"), f"{rel}: the record of {b['name']} says {b['lifeguard']}: {line[:120]}")
                ok((b["lifeguard"] == "seasonal_active") == bool(re.search(r"tower that is not (always staffed|staffed every day)", line)),
                   f"{rel}: the tower at {b['name']} is {b['lifeguard']} by the record: {line[:120]}")
                days(rel, b, line)
    ok(seen > 500, f"only {seen} beaches were found on the town pages: the markup changed, so this check reads nothing")


def the_island_pages(recs):
    for page in ("today/index.html", "oahu/today/index.html", "maui/today/index.html", "big-island/today/index.html"):
        s = (ROOT / page).read_text(encoding="utf-8")
        rows = re.findall(r'\{"i":"[^"]+","n":"([^"]+)","h":"([^"]+)"[^{}]*?"g":"([^"]*)"', s)
        ok(rows, f"{page}: no beach data found, so this check reads nothing")
        for name, href, hours in rows:
            b = recs.get(href)
            ok(not b or b["lifeguard"] != "none", f"{page}: the list gives {name} a lifeguard ({hours}), the record says none")
            if b:
                same_hours(page, b, hours)


def island(rel, named=None):
    if named:
        return ISLE[named]
    m = re.search(r"kauai|maui|oahu|big-island|hawaii", str(rel))
    return m and m[0].replace("big-island", "hawaii")


def the_counts(recs):
    def guarded(rows):
        return sum(b["lifeguard"] != "none" and not b.get("park_closed") for b in rows)
    have = {k: [b for b in recs.values() if b["island"] == k] for k in ("kauai", "maui", "oahu", "hawaii")}
    seen = 0

    def read(rel, words):
        nonlocal seen
        for p in COUNTS:
            for m in p.finditer(words):
                g = m.groupdict()
                key = island(rel, g.get("isle"))
                ok(key in have, f"{rel}: no island for this count: {m[0][:120]}")
                if key not in have:
                    continue
                seen += 1
                said = WORDS.get(g["n"].lower()) or int(g["n"])
                if re.match(r"\W*(?:\w+ ){0,2}daily lifeguard", words[m.end():m.end() + 40]) or "daily lifeguard" in m[0]:
                    daily = sum(b["lifeguard"] == "full_time" and not b.get("park_closed") for b in have[key])
                    ok(said == daily, f"{rel}: the records have {daily} beaches there with a lifeguard every day: {words[m.start():m.end() + 40]}")
                ok(said == guarded(have[key]) and int(g.get("all") or len(have[key])) == len(have[key]),
                   f"{rel}: the records have {len(have[key])} beaches there and {guarded(have[key])} with a lifeguard: {m[0][:120]}")

    for path in sorted(ROOT.rglob("*.html")):
        rel = path.relative_to(ROOT)
        s = "" if SKIP & set(rel.parts) else path.read_text(encoding="utf-8", errors="ignore")
        if any(w in s for w in COUNTED):
            read(rel, " ".join([text(s)] + [html.unescape(x) for x in re.findall(r'<meta [^>]*content="([^"]*)"', s)]))
    # and what those pages are written from
    data = ROOT / "scripts/data"
    for path in sorted(data.glob("guide_content_*.json")):
        read(path.name, path.read_text(encoding="utf-8"))
    for page, meta in json.loads((data / "ctr_meta_overrides.json").read_text(encoding="utf-8")).items():
        read(page, json.dumps(meta, ensure_ascii=False))
    ok(seen > 60, f"only {seen} counts were found: the sentences changed, so this check reads nothing")

    # one row for each shore on the start pages, and the tables that compare two islands
    for key, app in (("maui", "maui"), ("oahu", "oahu"), ("big-island", "hawaii")):
        s = (ROOT / key / "index.html").read_text(encoding="utf-8")
        for side, (_, slug) in SH.SIDES[key].items():
            rows = [b for b in have[app] if b["side"] == side]
            m = re.search(rf'href="/{key}/beaches/{slug}"><div class="nm">[^<]*</div><div class="d">(\d+) beach pages[^<]*?(?:(\d+) lifeguarded|(no lifeguard) on this coast)</div>', s)
            ok(m and int(m[1]) == len(rows) and int(m[2] or 0) == guarded(rows),
               f"{key}/index.html: the row of {slug} says {m and m[0][-90:]}, the records have {len(rows)} beaches and {guarded(rows)} with a lifeguard")
    tables = sorted((ROOT / "hawaii").glob("*-vs-*.html"))
    ok(len(tables) == 6, f"{len(tables)} pages compare two islands, not 6")
    for path in tables:
        two = [have[island(x)] for x in path.stem.split("-vs-")]
        s = path.read_text(encoding="utf-8")
        for label, want in (("Beaches in our records", len), ("With a county lifeguard tower", guarded)):
            m = re.search(rf"<td>{label}</td><td>(\d+)</td><td>(\d+)</td>", s)
            ok(m and [int(m[1]), int(m[2])] == [want(x) for x in two], f"{path.stem}: {label} {m and m.groups()}, the records say {[want(x) for x in two]}")


def main():
    recs = records()
    the_lists(recs)
    the_promises(recs)
    the_beach_pages(recs)
    the_neighbors(recs)
    the_towns(recs)
    the_island_pages(recs)
    the_counts(recs)
    ok(READ > 500, f"only {READ} lines with lifeguard hours were found: the markup changed, so this check reads nothing")
    for f in FAILS[:40]:
        print("FAIL", f)
    if len(FAILS) > 40:
        print(f"... and {len(FAILS) - 40} more")
    print(f"{'FAIL' if FAILS else 'PASS'} · {RAN} checks, {len(FAILS)} failed")
    return 1 if FAILS else 0


if __name__ == "__main__":
    sys.exit(main())
