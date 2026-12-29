#!/usr/bin/env python3
"""Put "Is <beach> open today?" on every beach page, and keep its answer in step.

It is what visitors type most. The answer is open_today in scripts/closures.py: what an agency says of the place, its own
schedule, or that the closure notices held none for it on the day we went through them, with a link to every closure on
the island. It changes when the lists are read again, when a line in OPEN_NOTES (build_today_pages.py) comes, goes or
reaches its last day, and from one day to the next at a place with set days (Hanauma Bay). So the daily job runs this too.

The same answer in a few words stands in the box under the title (short in scripts/closures.py, between the marks of BOX_LINE), because
that is where people look first and the question is what they came with. scripts/prerender_conditions.py writes that box afresh a few
times a day and keeps the line it finds there.

build_today_pages.py writes the same answer when it builds a page. The pages of Kauaʻi and Hawaiʻi Island are kept by hand
and by sync_today_pages.mjs, so the question is placed here, after the first one. Safe to run again: only an answer that
is not the one of today is written, on the page and in its FAQ data.

    python3 scripts/add_open_today_faq.py            # write
    python3 scripts/add_open_today_faq.py --check    # report only
"""
import datetime
import html
import json
import re
import sys

import build_today_pages as T
import closures as C

TREES = {"today": "Kauaʻi Ocean Safety Bureau and the County of Kauaʻi",
         # the builder's own words for the islands it builds, so that it and this script write the same answer
         "big-island/today": T.MORE["hawaii"]["agency"],
         "maui/today": T.ISLANDS["maui"]["agency"],
         "oahu/today": T.ISLANDS["oahu"]["agency"]}
SKIP = {"index.html", "how-we-score.html", "dangerous-beaches.html"}
LD = re.compile(r'(<script type="application/ld\+json">)(.*?)(</script>)', re.S)
FIRST_Q = re.compile(r"<dt>Is it safe to swim at (.+?) today\?</dt>")
OPEN_Q = re.compile(r"<dt>(Is ([^<]+) open today\?)</dt><dd>(.*?)</dd>", re.S)

BOX = re.compile(r'<div class="tldr" id="tldr".*?<!--/tldr-->', re.S)
BOX_LINE = re.compile(r'<p style="margin:0 0 4px"><span id="closures-line">.*?</span></p>', re.S)
GLANCE_END = re.compile(r"<div data-nosnippet>.*?</div>", re.S)          # the readings of the day; the lines after it are open to previews


def pages():
    """every beach page, with the agency its answer sends people to"""
    for tree, agency in TREES.items():
        for path in sorted((T.ROOT / tree).glob("*.html")):
            if path.name not in SKIP:
                yield path, agency


def shown(a):
    """the answer as it stands on the page"""
    return C.link(html.escape(a))


def in_box(page, bid, beach, day):
    """The page with the short answer in the box under the title, under the readings and above the lifeguard line. A page the daily job
    has not been over yet has no box, and gets the line on the next run."""
    box = BOX.search(page)
    if not box:
        return page
    said = C.short(bid, beach, day)
    line = f'<p style="margin:0 0 4px"><span id="closures-line">{shown(said)}</span></p>' if said else ""
    new = BOX_LINE.sub("", box[0])
    if line:
        at = GLANCE_END.search(new).end()
        new = new[:at] + line + new[at:]
    return page[:box.start()] + new + page[box.end():]


def step(page, bid, agency, day):
    """The page with the answer of that day, in the questions and in the box. The question goes in where it is missing."""
    asked = OPEN_Q.search(page) or FIRST_Q.search(page)
    if asked:
        page = in_box(page, bid, html.unescape(asked[2] if asked.re is OPEN_Q else asked[1]), day)
    here = OPEN_Q.search(page)
    if here:
        # The name as the question on the page spells it.
        q, a = C.open_today(bid, html.unescape(here[2]), agency, day)
        if here[3] == shown(a):
            return page
        page = page[:here.start(3)] + shown(a) + page[here.end(3):]
    else:
        first = FIRST_Q.search(page)
        if not first:
            return page
        q, a = C.open_today(bid, html.unescape(first[1]), agency, day)
        at = page.index("</dd>", first.start()) + len("</dd>")
        page = page[:at] + f"<dt>{html.escape(q)}</dt><dd>{shown(a)}</dd>" + page[at:]
    m = LD.search(page)
    ld = json.loads(m[2])
    asked = next(g for g in ld["@graph"] if g.get("@type") == "FAQPage")["mainEntity"]
    known = next((x for x in asked if x.get("name") == q), None)
    if known:
        known["acceptedAnswer"]["text"] = a
    else:
        asked.insert(1, {"@type": "Question", "name": q, "acceptedAnswer": {"@type": "Answer", "text": a}})
    return page[:m.start(2)] + json.dumps(ld, ensure_ascii=False) + page[m.end(2):]


def main(write):
    n, day = 0, datetime.date.fromisoformat(T.TODAY)
    for path, agency in pages():
        old = path.read_text(encoding="utf-8")
        new = step(old, path.stem, agency, day)
        if new != old:
            n += 1
            if write:
                path.write_text(new, encoding="utf-8")
    print(f"{n} pages {'updated' if write else 'would change'}")


if __name__ == "__main__":
    main("--check" not in sys.argv)
