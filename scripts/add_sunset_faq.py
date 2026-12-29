#!/usr/bin/env python3
"""Put "Can you see the sunset from <beach>?" and "Can you see the sunrise from <beach>?" on every beach page.

The answers are sun_qa in build_today_pages.py: the days (scripts/sunset_months.py and sunrise_months.py), the earliest and
the latest hour, when the park closes or opens, when the lifeguards leave or start, and where the land is in the way all year,
where on the island it is not. That builder writes them on the pages of Maui and Oʻahu. The pages of Kauaʻi and Hawaiʻi Island
are kept by hand, so this script places them there, just above the question about the live map. Safe to run again on all four
islands: it brings an answer in step on the page and in the page's FAQ data, and takes the question off a page that has none
any more (the park closed). Two other scripts place a question of theirs with place() and run(): add_wave_faq.py and
add_jelly_faq.py. ORDER is the order of all of them on a page.

    python3 scripts/add_sunset_faq.py            # write
    python3 scripts/add_sunset_faq.py --check    # report only, exit 1 if a page would change
"""
import html
import json
import pathlib
import re
import sys

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
import build_season_pages as S  # noqa: E402
import build_today_pages as T  # noqa: E402
import sunrise_months as R  # noqa: E402
import sunset_months as M  # noqa: E402

LD = re.compile(r'(<script type="application/ld\+json">)(.*?)(</script>)', re.S)
FIRST = re.compile(r"<dt>Is it safe to swim at (.+?) today\?</dt>")
SUNS = {"Can you see the sunset from ": M, "Can you see the sunrise from ": R}
JELLYFISH, WAVES = "Are there box jellyfish at ", "When are the waves smallest and biggest at "
ACCESS = "Can you get on the sand with a wheelchair at "
ORDER = (ACCESS, JELLYFISH, WAVES, *SUNS, "Is there a live map for ")


def pages():
    """(path, beach record, the app's name for the island) of every beach page"""
    for key, isl in S.ISLANDS.items():
        tree = T.ROOT / ("today" if key == "kauai" else f"{key}/today")
        for b in S.beaches_for(key):
            if (tree / f"{b['id']}.html").is_file():
                yield tree / f"{b['id']}.html", b, isl["app"]


def place(page, starts, qa, shown=html.escape):
    """The page with one question where it should stand: above the first of those after it in ORDER that the page has, else at the end.
    starts: the words the question begins with. qa: (question, answer), or None to take it off. shown: the answer as HTML."""
    above = ORDER[ORDER.index(starts) + 1:]
    m = LD.search(page)
    if '<section class="faq">' not in page:
        return page
    ld = json.loads(m[2])
    faq = next(g for g in ld["@graph"] if g.get("@type") == "FAQPage")
    ask = [q for q in faq["mainEntity"] if not q["name"].startswith(starts)]
    page = re.sub(rf"<dt>{re.escape(starts)}[^<]*</dt><dd>.*?</dd>", "", page, flags=re.S)
    if qa:
        at = next((i for i, q in enumerate(ask) if q["name"].startswith(above)), len(ask))
        ask.insert(at, {"@type": "Question", "name": qa[0], "acceptedAnswer": {"@type": "Answer", "text": qa[1]}})
        start = page.index('<section class="faq">')
        found = [i for i in (page.find(f"<dt>{a}", start) for a in above) if i > 0]
        i = min(found) if found else page.index("</dl>", start)
        page = page[:i] + f"<dt>{html.escape(qa[0])}</dt><dd>{shown(qa[1])}</dd>" + page[i:]
    if ask != faq["mainEntity"]:
        faq["mainEntity"] = ask
        m = LD.search(page)
        page = page[:m.start(2)] + json.dumps(ld, ensure_ascii=False) + page[m.end(2):]
    return page


def put(page, b, island):
    """the page with both questions as they should stand"""
    first = FIRST.search(page)
    if first:
        name = html.unescape(first[1])      # as the page's own first question spells it
        for starts, m in SUNS.items():
            page = place(page, starts, T.sun_qa(b, name, island, m), lambda s: M.link(html.escape(s)))
    return page


def run(write, put, *starts):
    """every beach page through `put`: written, or only counted. starts: how each question begins"""
    n = asked = 0
    for path, b, island in pages():
        old = path.read_text(encoding="utf-8")
        new = put(old, b, island)
        asked += any(f"<dt>{q}" in new for q in starts)
        if new != old:
            n += 1
            if write:
                path.write_text(new, encoding="utf-8")
            else:
                print(f"would change: {path.relative_to(T.ROOT)}")
    print(f"{asked} beach pages with the question | {'changed' if write else 'would change'}: {n}")
    return 0 if write else int(n > 0)


if __name__ == "__main__":
    sys.exit(run("--check" not in sys.argv, put, *SUNS))
