#!/usr/bin/env python3
"""Add the "Is there a live map for <beach>?" question and the map link to every beach page.

Assistants quote the text of a page. Each beach page already has a button that opens
the beach on the live map, but no sentence that says so with the address in it. This
adds that question to the page and its FAQ data, and names the map on the place in the
page data (hasMap). The Maui and Oʻahu builder adds the same question on a rebuild
(T.map_qa), so this script is for the pages as they stand, on all four islands.
Run it again any time: a page that already has the question is left alone.

    python3 scripts/add_map_faq.py            # write
    python3 scripts/add_map_faq.py --check    # report only
"""
import html
import json
import re
import sys

import build_today_pages as T

TREES = ("today", "big-island/today", "maui/today", "oahu/today")
LD = re.compile(r'(<script type="application/ld\+json">)(.*?)(</script>)', re.S)
APP = re.compile(r'<a class="cta" href="(https://oceansafety\.app/\?island=\w+&(?:amp;)?beach=[\w-]+)"')


def add(path):
    page = path.read_text(encoding="utf-8")
    if "Is there a live map for " in page or '<section class="faq">' not in page:
        return None
    m, app = LD.search(page), APP.search(page)
    if not m or not app:
        return None
    ld = json.loads(m.group(2))
    faq = next((g for g in ld["@graph"] if g.get("@type") == "FAQPage"), None)
    web = next((g for g in ld["@graph"] if isinstance(g.get("about"), dict) and g["about"].get("name")), None)
    if not faq or not web:
        return None
    url = html.unescape(app.group(1))
    name = T.clean(re.sub(r"\s*\([^)]*draft[^)]*\)", "", web["about"]["name"]))
    q, a = T.map_qa(name, url)
    faq["mainEntity"].append({"@type": "Question", "name": q, "acceptedAnswer": {"@type": "Answer", "text": a}})
    web["about"]["hasMap"] = url
    page = page[:m.start(2)] + json.dumps(ld, ensure_ascii=False) + page[m.end(2):]
    start = page.index('<section class="faq">')
    end = page.index("</dl>", start)
    return page[:end] + f"<dt>{html.escape(q)}</dt><dd>{html.escape(a)}</dd>" + page[end:]


def main(write):
    n = 0
    for tree in TREES:
        for path in sorted((T.ROOT / tree).glob("*.html")):
            page = add(path)
            if page is None:
                continue
            T.check(str(path), page) if tree in ("maui/today", "oahu/today") else None
            n += 1
            if write:
                path.write_text(page, encoding="utf-8")
    print(f"{n} pages {'updated' if write else 'would change'}")


if __name__ == "__main__":
    main("--check" not in sys.argv)
