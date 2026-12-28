#!/usr/bin/env python3
"""No card and no page may call a beach, its water or a swim safe.

Why: "OceanSafe does not call a beach safe" is printed on every beach page and answered by the
assistant connector, and until Dec 26 2026 fourteen cards on our own map said otherwise: "a safe
default for families", "the safest swim in Kailua-Kona town", "little kids can swim safely". The
page builder had a table that reworded them on the pages, so the pages read right and the map,
where a family looks before going in, did not.

This reads what the map shows and what the pages say:

- every tip, hazard, warning and rule in the records (index.html and data/*.js): a sentence with
  "safe" in it has to be a sentence that says no ("no safe entry", "not safe to swim"),
- the rip current cards: short, and without the sources they were written from. A visitor reads
  them on a phone at the water's edge. The sources go in "source_notes", which nobody is shown,
- every page: phrases that call water or a beach safe ("safest beach", "safe swim", "kid-safe"), in its
  text, its page data, its search description and the words that stand for a picture. Until Dec 28 2026
  the last were not read, and one of them paired each dangerous beach "with a safer beach".
  scripts/build_today_pages.py refuses the word altogether on the pages it writes.

When a card fails: say what is true instead (guarded or not, sheltered by what, calm in which season),
change its Japanese and Hindi line too, and rebuild the pages the card is on.

Run: python3 scripts/test_safe_words.py
"""
import html
import json
import pathlib
import re
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
APP = ["index.html", "data/maui.js", "data/oahu.js", "data/hawaii.js"]
FIELD = re.compile(r"""(?:"(tip|danger|caution|desc|rule|warning|when|reason|story|parking|lg_hours|note)"|\b(tip|danger|caution|desc|rule|warning|when|reason|story|parking|lg_hours))"""
                   r"""\s*:\s*("(?:[^"\\\n]|\\.)*"|'(?:[^'\\\n]|\\.)*')""")
SAFE = re.compile(r"\bsafe(?:r|st|ly)?\b", re.I)
SAYS_NO = re.compile(r"\b(?:no|not|never|nothing|neither|too much|too rough)\b[^.;:]{0,45}\bsafe(?:r|st|ly)?\b|reef[- ]safer?\b|\bfail[- ]safe\b", re.I)
CLAIM = re.compile(r"\b(?:kid|toddler|family)[- ]safe\b|\bsafe(?:st|r),? (?:[a-z]+,? )?(?:bet|choice|option|swap|pick|alternative)s?\b"
                   r"|\bsafe(?:st|r)? (?:swim|swims|swimming|beach|beaches|spot|spots|snorkel|snorkeling|water|waters|place to swim|places to swim"
                   r"|for (?:kids|keiki|children|families|toddlers|swimming|beginners))\b", re.I)
BEFORE_NO = re.compile(r"\b(?:no|not|never|isn't|aren't|don't|doesn't|without|nor|less)\b[^.?!]{0,60}$", re.I)
SOURCE = re.compile(r"\.com\b|\bTribune\b|Star-Advertiser|Civil Beat|Video News|Big Island Now|Wikipedia|OpenStreetMap|\bOSM\b|Police Department|\bKITV\b|\bKHON\b|West Hawaii Today", re.I)
ATTR = re.compile(r'\b(?:alt|title|aria-label|content)="([^"]*[Ss]afe[^"]*)"')
LONGEST = 520          # characters: about ten lines on a phone
# steward.html, dashboard.html and p/demo.html hold old copies of the records and are not in the sitemap
SKIP = {"node_modules", "tests", "tools", "docs"}
OLD_COPIES = {"p/demo.html", "steward.html", "dashboard.html"}

FAILS = []
RAN = 0


def ok(cond, msg):
    global RAN
    RAN += 1
    if not cond:
        FAILS.append(msg)


def said(literal):
    """The text of a quoted string in the app's own code."""
    body = literal[1:-1]
    return body.replace("\\'", "'").replace('\\"', '"').replace("\\n", " ")


def the_cards():
    seen = 0
    for f in APP:
        for m in FIELD.finditer((ROOT / f).read_text(encoding="utf-8")):
            seen += 1
            text = said(m[3])
            for sentence in re.split(r"(?<=[.!?])\s+", text):
                if SAFE.search(sentence):
                    ok(SAYS_NO.search(sentence), f"{f}: a card calls something safe ({m[1] or m[2]}): {sentence[:200]}")
    ok(seen > 1500, f"only {seen} card texts found: the way the records are written changed, so this check reads nothing")


def the_rip_cards():
    cards = json.loads((ROOT / "netlify/functions/data/beaches.json").read_text(encoding="utf-8"))["channels"]
    ok(len(cards) > 20, f"only {len(cards)} rip current cards found")
    for c in cards:
        for name in ("what_happens", "rule"):
            text = c.get(name) or ""
            ok(len(text) <= LONGEST, f"{c['island']} rip current card {c['id']}: {name} is {len(text)} characters. Keep it under {LONGEST} and move the rest to source_notes")
            hit = SOURCE.search(text)
            ok(not hit, f"{c['island']} rip current card {c['id']}: {name} names a source ({hit and hit[0]}). Sources go in source_notes")


def the_pages():
    seen = 0
    for path in sorted(ROOT.rglob("*.html")):
        rel = path.relative_to(ROOT)
        if SKIP & set(rel.parts) or str(rel) in OLD_COPIES or str(rel) == "index.html":
            continue
        seen += 1
        page = path.read_text(encoding="utf-8", errors="ignore")
        page = re.sub(r"<script(?![^>]*ld\+json)\b.*?</script>|<style\b.*?</style>", " ", page, flags=re.S)
        unseen = " . ".join(ATTR.findall(page))
        text = re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]+>", " ", page) + " . " + unseen))
        for m in CLAIM.finditer(text):
            ok(BEFORE_NO.search(text[max(0, m.start() - 70):m.start()]), f"{rel}: calls something safe: ...{text[max(0, m.start() - 70):m.end() + 40]}...")
        ok(True, "")
    ok(seen > 1500, f"only {seen} pages read")


def main():
    the_cards()
    the_rip_cards()
    the_pages()
    for f in FAILS[:40]:
        print("FAIL", f)
    if len(FAILS) > 40:
        print(f"... and {len(FAILS) - 40} more")
    print(f"{'FAIL' if FAILS else 'PASS'} · {RAN} checks, {len(FAILS)} failed")
    return 1 if FAILS else 0


if __name__ == "__main__":
    sys.exit(main())
