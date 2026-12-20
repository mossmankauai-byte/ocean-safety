#!/usr/bin/env python3
"""Add the "Is <beach> open today?" question to the Kauaʻi and Hawaiʻi Island beach pages.

Those pages are kept by hand and by sync_today_pages.mjs, not by build_today_pages.py,
so the question that the builder adds on Maui and Oʻahu is placed here. Safe to run
again: a page that already has the question is left alone.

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
         "big-island/today": "Hawaiʻi County Ocean Safety and Hawaiʻi State Parks"}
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


def main(write):
    n = 0
    for tree, agency in TREES.items():
        for path in sorted((T.ROOT / tree).glob("*.html")):
            if path.name in SKIP:
                continue
            page = add(path, agency)
            if page is None:
                continue
            n += 1
            if write:
                path.write_text(page, encoding="utf-8")
    print(f"{n} pages {'updated' if write else 'would change'}")


if __name__ == "__main__":
    main("--check" not in sys.argv)
