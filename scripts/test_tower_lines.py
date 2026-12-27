#!/usr/bin/env python3
"""No page may promise a lifeguard at a beach whose record says there is none.

Why: a lifeguard line is copied from the beach record into about ten kinds of page, by builders
that run by hand and by the daily job. On Dec 26 2026 the record for Punaluʻu was corrected (the
County station is closed for now), and until every copy was found and rebuilt, about 30 pages
went on giving visitors hours for a tower with nobody in it. This reads the copies:

- a row in a list ("Kona, 9:30am to 4:45pm daily") that links to a beach with no lifeguard,
- the glance box, the fact line, the question and the "Text your group" line on the beach's own page,
- the data behind the "lowest surf first" list on the four island pages.

It also reads the other way: a beach with a tower whose own page says there is no lifeguard.
And hours printed in any of those places are the hours in the record. Until Dec 26 2026 nine Maui
beaches had three different sets of hours on the site, all older than the County's own page.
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

ROOT = pathlib.Path(__file__).resolve().parent.parent
SITE = "https://oceansafety.app"
HOURS = re.compile(r"\d{1,2}(:\d\d)?\s?[ap]\.?m\.?\s*to\s*\d{1,2}(:\d\d)?\s?[ap]\.?m", re.I)
SPAN = re.compile(r"(\d{1,2})(?::(\d\d))?\s?([ap])\.?m\.?\s*to\s*(\d{1,2})(?::(\d\d))?\s?([ap])\.?m", re.I)
TOWER = re.compile(r"(^|· )Lifeguard tower( ·|$)")
ROW = re.compile(r'<a class="row[^"]*" href="(?:' + re.escape(SITE) + r')?(/[^"#?]+)"[^>]*>(.*?)</a>', re.S)
SKIP = {"node_modules", "tests", "tools", "docs"}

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
                continue
            seen += 1
            for line in facts:
                ok(not (TOWER.search(line) or (HOURS.search(line) and not re.search(r"\bno lifeguard|not count on", line, re.I))),
                   f"{rel}: gives a lifeguard to {b['name']}, whose record says none: {line[:120]}")
    ok(seen > 300, f"only {seen} list rows to beaches without a lifeguard were found: the row markup changed, so this check reads nothing")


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


def main():
    recs = records()
    the_lists(recs)
    the_beach_pages(recs)
    the_island_pages(recs)
    ok(READ > 500, f"only {READ} lines with lifeguard hours were found: the markup changed, so this check reads nothing")
    for f in FAILS[:40]:
        print("FAIL", f)
    if len(FAILS) > 40:
        print(f"... and {len(FAILS) - 40} more")
    print(f"{'FAIL' if FAILS else 'PASS'} · {RAN} checks, {len(FAILS)} failed")
    return 1 if FAILS else 0


if __name__ == "__main__":
    sys.exit(main())
