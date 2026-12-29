#!/usr/bin/env python3
"""A beach page that our own record marks as not for swimming offers no swimming in search.

Why: until Dec 28 2026 the search result for Sandy Beach and for Pipeline said "Swim Conditions" while the page behind it
warned people off. The mark is in the page itself: "category": "noswim" in its var B, or the "Not a swimming beach" banner.
scripts/ctr_beach_meta.py reads it there (marked), so a beach that gets the mark later needs no line in a list.
This reads the title and the description, and their copies for link previews, on every English beach page, and in feed.xml.
The Japanese and Hindi pages (scripts/build_lang_pages.py) are not read here yet.

Run: python3 scripts/test_no_swim_titles.py
"""
import html
import pathlib
import re
import sys

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
import ctr_beach_meta as M  # noqa: E402

FAILS = []
RAN = 0
# Written out here and not taken from the script under test, so that a fault in its rule shows.
MARK = re.compile(r'"category":\s*"noswim"|<div class="noswim">|<h2>[^<]*Not a swimming beach')
TITLES = re.compile(r'<title>([^<]*)</title>|<meta (?:property="og:title"|name="twitter:title") content="([^"]*)"')
DESCS = re.compile(r'<meta (?:name="description"|property="og:description"|name="twitter:description") content="([^"]*)"')
OFFER = re.compile(r"swim(?:ming)? conditions|good (?:for|place to) swim", re.I)


def ok(cond, msg):
    global RAN
    RAN += 1
    if not cond:
        FAILS.append(msg)


def pages():
    for tree, isl in M.TREES.items():
        for p in sorted((M.ROOT / tree).glob("*.html")):
            if p.stem not in M.SKIP:
                yield tree, isl, p, p.read_text(encoding="utf-8")


def heads(h):
    return [html.unescape(a or b) for a, b in TITLES.findall(h)], [html.unescape(d) for d in DESCS.findall(h)]


def every_marked_page():
    seen = 0
    for tree, _, p, h in pages():
        titles, descs = heads(h)
        at = f"{tree}/{p.stem}"
        for d in descs:
            ok(not re.search(r"(?<![\w(])([^.;()]+?) \([^)]*\) or \1(?= is |, )", d), f"{at}: the description gives the same name twice: {d}")
        if not MARK.search(h):
            continue
        seen += 1
        ok(len(titles) >= 2 and len(descs) >= 2, f"{at}: a title or a description is missing")
        for t in titles:
            ok(not re.search("swim", t, re.I), f"{at}: marked as not for swimming, and its title says: {t}")
        for d in descs:
            ok(not OFFER.search(d), f"{at}: marked as not for swimming, and its description says: {d}")
            ok(" is not a swimming beach." in d or (tree, p.stem) in M.OPEN_Q, f"{at}: the description does not say that it is not a swimming beach: {d}")
    ok(seen >= 38, f"only {seen} pages with the mark were found: has the page changed its shape?")


def the_feed():
    """feed.xml copies the titles and descriptions (scripts/build_feed.py), so an old copy would go on offering swimming to a feed reader."""
    feed = (M.ROOT / "feed.xml").read_text(encoding="utf-8")
    marks, seen = {f"/{tree}/{p.stem}" for tree, _, p, h in pages() if MARK.search(h)}, 0
    for item in re.findall(r"<(?:item|entry)\b.*?</(?:item|entry)>", feed, re.S):
        at = {u for u in re.findall(r"https://[^/<\"]+(/[^<\"?#]+)", item)} & marks
        seen += bool(at)
        ok(not at or not OFFER.search(html.unescape(html.unescape(item))), f"feed.xml offers swimming at {sorted(at)}: run python3 scripts/build_feed.py")
    ok(seen, "feed.xml names no marked beach: has it changed its shape?")


def a_new_mark():
    """A swimming beach whose record changes gets the other title and description without a line in a list, and one without the mark keeps its own."""
    p = M.ROOT / "today" / "lydgate.html"
    h = p.read_text(encoding="utf-8")
    ok(not MARK.search(h) and M.fix(p, "today", "Kauaʻi") == "", "Lydgate has changed: pick another swimming beach for this check")
    for what, new in (("record", re.sub(r'("category":\s*)"[^"]*"', r'\1"noswim"', h, count=1)),
                      ("banner", h.replace("<body>", '<body><div class="noswim">\n  <h2>⚠ Not a swimming beach</h2>\n</div>', 1))):
        ok(new != h, f"{what}: the mark could not be put on the page")
        titles, descs = heads(M.fixed(new, "today", "lydgate", "Kauaʻi") or new)
        ok(all("Swim" not in t for t in titles), f"{what}: {titles}")
        ok(all(not OFFER.search(d) and " is not a swimming beach." in d for d in descs), f"{what}: {descs}")


def the_alias():
    for name, want in (("Kua Bay (Maniniʻōwali)", "Kua Bay (Maniniʻōwali) is not"),
                       ("Mokuleʻia Beach (Slaughterhouse)", "Mokuleʻia Beach (Slaughterhouse) or Mokuleia Beach is not"),
                       ("Kīholo Bay", "Kīholo Bay (Kiholo Bay) is not"), ("Sandy Beach", "Sandy Beach is not")):
        got = M.tail_for(name, "Oʻahu", "South Shore", True, "Today")
        ok(got.startswith(want), f"{name}: {got}")


every_marked_page()
the_feed()
a_new_mark() if hasattr(M, "fixed") else ok(False, "ctr_beach_meta.py does not read the mark from the page")
the_alias()
if FAILS:
    print("\n".join("FAIL " + f for f in FAILS))
    sys.exit(f"{len(FAILS)} of {RAN} checks failed")
print(f"{RAN} checks passed")
