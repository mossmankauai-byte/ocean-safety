#!/usr/bin/env python3
"""Add the "Is <beach> open today?" question to the Kauaʻi and Hawaiʻi Island beach pages.

Those pages are kept by hand and by sync_today_pages.mjs, not by build_today_pages.py,
so the question that the builder adds on Maui and Oʻahu is placed here. Safe to run
again: a page that already has the question is left alone, unless its beach has a line
in OPEN_NOTES (build_today_pages.py) and the answer on the page is not the one that line
gives. Then the answer is written again, on the page and in its FAQ data, so a note that
is added, changed or taken out reaches the page. That part runs on Maui and Oʻahu too, so
a note reaches one page there without building the island again. A note written with a
last day comes off the page on the first run after that day.

    python3 scripts/add_open_today_faq.py            # write
    python3 scripts/add_open_today_faq.py --check    # report only
"""
import html
import json
import pathlib
import re
import sys

import build_today_pages as T

TREES = {"today": "Kauaʻi Ocean Safety Bureau and the County of Kauaʻi",
         # the builder's own words for the islands it builds, so that it and this script write the same answer
         "big-island/today": T.MORE["hawaii"]["agency"],
         "maui/today": T.ISLANDS["maui"]["agency"],
         "oahu/today": T.ISLANDS["oahu"]["agency"]}
SKIP = {"index.html", "how-we-score.html", "dangerous-beaches.html"}
LD = re.compile(r'(<script type="application/ld\+json">)(.*?)(</script>)', re.S)


def add(path, agency):
    page = path.read_text(encoding="utf-8")
    if "open today?</dt>" in page or '<section class="faq">' not in page:
        return None
    m = LD.search(page)
    ld = json.loads(m.group(2))
    # The name as the page's own first question spells it.
    first_q = re.search(r"<dt>Is it safe to swim at (.+?) today\?</dt>", page)
    if not first_q:
        return None
    q, a = T.open_qa(path.stem, html.unescape(first_q.group(1)), agency)
    faq = next(g for g in ld["@graph"] if g.get("@type") == "FAQPage")
    faq["mainEntity"].insert(1, {"@type": "Question", "name": q, "acceptedAnswer": {"@type": "Answer", "text": a}})
    page = page[:m.start(2)] + json.dumps(ld, ensure_ascii=False) + page[m.end(2):]
    first = page.index("</dd>", page.index('<section class="faq">')) + len("</dd>")
    page = page[:first] + f"<dt>{html.escape(q)}</dt><dd>{html.escape(a)}</dd>" + page[first:]
    return page


OPEN_Q = re.compile(r"<dt>(Is ([^<]+) open today\?)</dt><dd>(.*?)</dd>", re.S)
NOTED = pathlib.Path(__file__).resolve().parent / "data" / "open_notes_on_pages.json"


def renote(path, agency, noted):
    """A page that has the question, for a beach with a note now or a note the last time: bring its answer in step."""
    if path.stem not in T.OPEN_NOTES and path.stem not in noted:
        return None
    page = path.read_text(encoding="utf-8")
    m = OPEN_Q.search(page)
    if not m:
        return None
    q, a = T.open_qa(path.stem, html.unescape(m.group(2)), agency)
    if html.unescape(m.group(3)) == a:
        return None
    page = page[:m.start(3)] + html.escape(a) + page[m.end(3):]
    ld_m = LD.search(page)
    ld = json.loads(ld_m.group(2))
    for g in ld["@graph"]:
        if g.get("@type") == "FAQPage":
            for ent in g["mainEntity"]:
                if ent.get("name") == html.unescape(m.group(1)):
                    ent["acceptedAnswer"]["text"] = a
    return page[:ld_m.start(2)] + json.dumps(ld, ensure_ascii=False) + page[ld_m.end(2):]


def main(write):
    n = 0
    # The beaches whose answer carried a note after the last run: taking a note out of OPEN_NOTES has to reach the page too.
    noted = set(json.loads(NOTED.read_text(encoding="utf-8"))) if NOTED.exists() else set()
    for tree, agency in TREES.items():
        for path in sorted((T.ROOT / tree).glob("*.html")):
            if path.name in SKIP:
                continue
            page = add(path, agency) or renote(path, agency, noted)
            if page is None:
                continue
            n += 1
            if write:
                path.write_text(page, encoding="utf-8")
    if write:
        here = sorted(k for k in T.OPEN_NOTES if T.open_note(k) and any((T.ROOT / tree / f"{k}.html").exists() for tree in TREES))
        NOTED.write_text(json.dumps(here, indent=2) + "\n", encoding="utf-8")
    print(f"{n} pages {'updated' if write else 'would change'}")


if __name__ == "__main__":
    main("--check" not in sys.argv)
