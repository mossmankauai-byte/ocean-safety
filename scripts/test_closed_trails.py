#!/usr/bin/env python3
"""A trail the State or a county has closed must say so wherever a visitor meets its name.

Why: after Hurricane Lowell (September 2026) the closures went into the trail records, and the app
and its day plan have followed them since. The pages did not. On Dec 26 2026 about 45 town, market
and activity pages listed Kuilau Ridge as a walk nearby, two hiking lists had closed trails as
their first pick, and a search for a closed trail showed its length and parking and nothing else.

For every trail with a closure in its record (status "closed" or "partial") this reads:

- its own page: the title and the search description say it,
- every row that links to its page, on any page: the closure is on the row,
- every sentence that lists it by name on the trail pages: the closure is beside the name.

A trail whose status is "check" (nobody has said either way) must have its notice on its own page.

After a closure changes: edit `status` in the trail's record (index.html or data/*.js), then
node scripts/build_assistant_data.mjs, and the trail, near, place and Kauaʻi list builders.

Run: python3 scripts/test_closed_trails.py
"""
import html
import json
import pathlib
import re
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
FOLDER = {"kauai": "kauai", "maui": "maui", "oahu": "oahu", "hawaii": "big-island"}
SKIP = {"node_modules", "tests", "tools", "docs"}
ABOUT = {"big-island/guide/is-waipio-valley-road-open-today.html"}      # the whole page is about that closure
SAYS = re.compile(r"\bclosed\b|\bclosure\b|open only|only the first", re.I)
ROW = re.compile(r"<li\b[^>]*>(?:(?!</li>).)*</li>|<a class=\"row[^\"]*\"[^>]*>(?:(?!</a>).)*</a>|<h2>\s*<a (?:(?!</h2>).)*</h2>(?:(?!<h2>).){0,700}|<p>(?:(?!</p>).)*</p>", re.S)

FAILS = []
RAN = 0


def ok(cond, msg):
    global RAN
    RAN += 1
    if not cond:
        FAILS.append(msg)


def text(s):
    return re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]+>", " ", s))).strip()


def trails():
    rows = json.loads((ROOT / "netlify/functions/data/beaches.json").read_text(encoding="utf-8"))["trails"]
    return {f"/{FOLDER[t['island']]}/trails/{t['id'].replace('_', '-')}": t for t in rows if t.get("status")}


def own_pages(noted):
    for href, t in noted.items():
        path = ROOT / (href[1:] + ".html")
        ok(path.exists(), f"{href}: the record has a closure and the page is not there")
        if not path.exists():
            continue
        page = path.read_text(encoding="utf-8")
        title = html.unescape(re.search(r"<title>(.*?)</title>", page, re.S)[1])
        desc = html.unescape(re.search(r'<meta name="description" content="([^"]*)"', page)[1])
        if t["status"] in ("closed", "partial"):
            ok("closed" in title.lower(), f"{href}: the title does not say it is closed: {title}")
            ok(SAYS.search(desc), f"{href}: the search description does not say it is closed: {desc}")
        note = re.sub(r"\s+", " ", t.get("status_note") or "").strip()
        ok(note and note[:60] in text(page), f"{href}: the notice is not on the page: {note[:90]}")


def rows(noted):
    shut = {h: t for h, t in noted.items() if t["status"] in ("closed", "partial")}
    any_link = re.compile(r'href="(?:https://oceansafety\.app)?(' + "|".join(re.escape(h) for h in shut) + r')"')
    seen = 0
    for path in sorted(ROOT.rglob("*.html")):
        rel = path.relative_to(ROOT)
        if SKIP & set(rel.parts) or str(rel) in ABOUT:
            continue
        page = path.read_text(encoding="utf-8", errors="ignore")
        if not any_link.search(page):
            continue
        body = re.sub(r"<(script|style)\b.*?</\1>", " ", page, flags=re.S)
        for m in ROW.finditer(body):
            for href in set(any_link.findall(m[0])):
                seen += 1
                ok(SAYS.search(text(m[0])), f"{rel}: lists {shut[href]['name']} and does not say it is closed: {text(m[0])[:130]}")
    ok(seen > 40, f"only {seen} rows that link to a closed trail were found: the row markup changed, so this check reads nothing")


def sentences(noted):
    shut = [t for t in noted.values() if t["status"] in ("closed", "partial")]
    for key in FOLDER.values():
        for path in sorted((ROOT / key / "trails").glob("*.html")):
            page = path.read_text(encoding="utf-8")
            for p in re.findall(r"<dd>(.*?)</dd>|<p class=\"lede\">(.*?)</p>", page, re.S):
                said = text(p[0] or p[1])
                for t in shut:
                    name = re.sub(r"\s+", " ", t["name"])
                    for m in re.finditer(re.escape(name) + r"(?=,| and |\.)", said):
                        if said.count(",") > 3:      # a sentence that lists trails, not one about this trail
                            ok(False, f"{path.relative_to(ROOT)}: names {name} in a list without its closure: {said[max(0, m.start() - 40):m.end() + 30]}")


def main():
    noted = trails()
    ok(noted, "no trail in the records has a closure: if that is true, this check has nothing left to read")
    own_pages(noted)
    rows(noted)
    sentences(noted)
    for f in FAILS[:40]:
        print("FAIL", f)
    if len(FAILS) > 40:
        print(f"... and {len(FAILS) - 40} more")
    print(f"{'FAIL' if FAILS else 'PASS'} · {RAN} checks, {len(FAILS)} failed")
    return 1 if FAILS else 0


if __name__ == "__main__":
    sys.exit(main())
