#!/usr/bin/env python3
"""Put the live map in reach on the list pages (/<island>/best/) and season pages.

A visitor who lands on "Maui beaches with lifeguards" has one natural next question:
which of these is good today, and where are they. The page answered that only in its
last button. This adds, on every list and season page:
  1. a line under the intro that links the live map of that island, and
  2. the question "Is there a live map of <island> beaches with today's conditions?"
     first in the page's questions and in its FAQ data, with the address in the text.
It also puts "Big Island" in the titles that only said "Hawaiʻi Island", since that is
the name visitors type.

Run it after build_best_pages.py or build_season_pages.py. Run it again any time: a page
that already has the question is left alone.

    python3 scripts/add_list_map_question.py            # write
    python3 scripts/add_list_map_question.py --check    # report only
"""
import html
import json
import pathlib
import re
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
LD = re.compile(r'(<script type="application/ld\+json">)(.*?)(</script>)', re.S)
ISLANDS = {  # path prefix: (name in the text, island id the app opens)
    "kauai": ("Kauaʻi", "kauai"),
    "maui": ("Maui", "maui"),
    "oahu": ("Oʻahu", "oahu"),
    "big-island": ("Big Island", "hawaii"),
}
TITLE = re.compile(r'(<title>|<meta (?:property|name)="(?:og|twitter):title" content=")Hawaiʻi Island ')


def qa(name, url):
    return (f"Is there a live map of {name} beaches with today's conditions?",
            f"Yes. The free Ocean Safe live map shows every {name} beach in our records with today's wave height and wind, "
            f"lifeguard towers and mapped rip currents: {url} . It opens in any browser with no sign in and no download. "
            "The map shows conditions and hazards. It does not call a beach safe.")


def add(path, key):
    page = path.read_text(encoding="utf-8")
    if "Is there a live map of " in page:
        return None
    m = LD.search(page)
    if not m or '<section class="faq grp">' not in page or '<p class="lede">' not in page:
        return None
    ld = json.loads(m.group(2))
    faq = next((g for g in ld.get("@graph", []) if g.get("@type") == "FAQPage"), None)
    if not faq:
        return None
    name, app = ISLANDS[key]
    url = f"https://oceansafety.app/?island={app}"
    q, a = qa(name, url)
    faq["mainEntity"].insert(0, {"@type": "Question", "name": q, "acceptedAnswer": {"@type": "Answer", "text": a}})
    page = page[:m.start(2)] + json.dumps(ld, ensure_ascii=False) + page[m.end(2):]
    esc = html.escape(url)
    end = page.index("</p>", page.index('<p class="lede">')) + 4
    line = (f'\n<p class="note"><a href="{esc}">Open the live map of {name} beaches</a> to see today\'s waves, '
            "wind and lifeguard towers side by side.</p>")
    page = page[:end] + line + page[end:]
    dl = page.index("<dl>", page.index('<section class="faq grp">')) + 4
    shown = html.escape(a).replace(esc, f'<a href="{esc}">{esc}</a>')
    return page[:dl] + f"<dt>{html.escape(q)}</dt><dd>{shown}</dd>" + page[dl:]


def pages():
    for key in ISLANDS:
        for p in sorted((ROOT / key / "best").glob("*.html")):
            yield p, key
        for p in sorted((ROOT / "seasons").glob(f"{key}-*.html")):
            yield p, key
    for folder in ("today", "beaches"):
        for p in sorted((ROOT / "big-island" / folder).glob("*.html")):
            yield p, None


def main(write):
    asked = named = 0
    for path, key in pages():
        old = path.read_text(encoding="utf-8")
        page = add(path, key) if key else None
        asked += page is not None
        new = page or old
        if "big-island" in str(path.relative_to(ROOT)):
            new = TITLE.sub(r"\1Big Island ", new)
            named += TITLE.search(old) is not None
        if write and new != old:
            path.write_text(new, encoding="utf-8")
    print(f"map question: {asked} pages, Big Island titles: {named} pages{'' if write else ' (check only)'}")


if __name__ == "__main__":
    main("--check" not in sys.argv)
