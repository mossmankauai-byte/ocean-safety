#!/usr/bin/env python3
"""Search titles and descriptions for every beach page, written for the click.

Why: Search Console (Sep to Dec 2026) showed the beach pages sitting at
positions 6 to 10 for "is <beach> open for swimming today" and "<beach>
conditions today", clicked about 3 times in 100. The old titles led with
"conditions today, surf report and lifeguard hours | OceanSafe" and ran past
the width Google shows. The new ones lead with the place and the word "Today",
and the description answers the question the searcher typed, with the plain
spelling (Poipu, Kaanapali) next to the Hawaiian one so both searches match.

Rules
  * Neither says a beach is "open" or "closed": we have no live status to report.
    The two pages in OPEN_Q are the exception, because they quote the agency's own
    gate and hours. The pages in ASKED say "Closures", which is what they report: what
    the notices of the County and the State held on the day we read them.
  * The title never says a beach is safe. Spots that are not swimming beaches
    get "Hazard Check", never "Swim Conditions". Which ones is read from each page's own
    record (marked); HAZARD adds to it. scripts/test_no_swim_titles.py checks every page.
  * The dated sentence the daily job writes (prerender_conditions.dated_lead) stays
    in front of the description; this script only rewrites what follows it.
  * Idempotent: running it twice changes nothing the second time.

Usage: python3 scripts/ctr_beach_meta.py [--dry-run]
"""
import argparse
import html
import json
import pathlib
import re
import unicodedata

ROOT = pathlib.Path(__file__).resolve().parent.parent
TREES = {"today": "Kauaʻi", "maui/today": "Maui", "oahu/today": "Oʻahu", "big-island/today": "Hawaiʻi Island"}
PLAIN_ISLAND = {"Hawaiʻi Island": "Big Island"}
SKIP = {"index", "dangerous-beaches", "how-we-score"}
# The mark in a page that the place is not for swimming: its own record, or the banner under the title.
MARK_RE = re.compile(r'"category":\s*"noswim"|<div class="noswim">')
# Spots treated the same way, picked by hand. Some have no mark on the page. A page with the mark needs no line here.
HAZARD = {
    "today": {"brennecke", "kalihiwai", "lumahai", "pakala", "polihale", "queens_bath", "secret", "wainiha", "hanamaulu"},
    "maui/today": {"tavares", "kahului_harbor", "koki", "kihei_cove_park"},
    "oahu/today": {"china_walls", "yokohama_bay", "grays_beach", "diamond_head_beach", "sunset_beach"},
    "big-island/today": {"pololu", "honolii", "pohoiki", "papakolea", "south_point", "whittington", "honuapo", "punaluu", "kua_bay"},
}
# Places visitors ask "is it open today" about. ChatGPT read our pages for these on 19 Dec 2026 but
# cited the County and City pages, whose titles answer the question. These titles ask it, and the
# description answers it from the official source before anything else.
OPEN_Q = {
    ("today", "queens_bath"): (
        "Is Queen's Bath Open Today? Gate, Surf and Hazard Check",
        "Is Queen's Bath open today? The County of Kauaʻi locks the access gate through winter and on high surf days, "
        "and a locked gate means stay out. Live waves, wind and NWS alerts for this lava ledge in Princeville, North Shore, "
        "Kauaʻi. Readings, not a safety verdict."),
    ("oahu/today", "hanauma_bay"): (
        "Is Hanauma Bay Open Today? Hours, Surf and Swim Conditions",
        "Is Hanauma Bay open today? Open Wednesday to Sunday, entry 6:45 a.m. to 1:30 p.m.; closed Mondays, Tuesdays, "
        "Christmas and New Year's Day (City and County of Honolulu). Live waves, wind and lifeguard hours, South Shore, "
        "Oʻahu. Readings, not a safety verdict."),
}
# Beaches people ask "is it open" about. In Search Console, 30 Nov to 27 Dec 2026, that was the largest group of searches our
# beach pages were shown for (354 of about 1,540 impressions, 58 searches, 5 clicks). These are the beaches with two impressions
# or more. Each page answers it from the closure notices, in the box under its title (scripts/add_open_today_faq.py). The other
# pages keep their title, to compare with. "hazard" is a page whose title offers no swimming.
ASKED = {
    ("today", "poipu"): "", ("today", "hanalei"): "", ("today", "tunnels"): "", ("today", "anini"): "",
    ("today", "salt_pond"): "", ("today", "shipwreck"): "",
    ("maui/today", "kaihalulu_red_sand"): "hazard",
    ("oahu/today", "bellows"): "", ("oahu/today", "yokohama_bay"): "hazard", ("oahu/today", "sunset_beach"): "hazard",
    ("big-island/today", "waialea"): "", ("big-island/today", "spencer"): "", ("big-island/today", "punaluu"): "hazard",
    ("big-island/today", "pololu"): "hazard", ("big-island/today", "kua_bay"): "hazard",
}
ASKED_NAME = {("big-island/today", "spencer"): "Spencer Beach Park", ("big-island/today", "punaluu"): "Punaluʻu Beach"}      # the full name is too long
LISTED = '<div id="near-now">'          # a landing page of data/convert-pages.json: scripts/prerender_conditions.py writes its title
LEAD_RE = re.compile(r"^.*?\(read [^)]*\)\. ")
DESC_RE = re.compile(r'(<meta (?:name="description"|property="og:description"|name="twitter:description") content=")([^"]*)(")')
TITLE_RE = re.compile(r"<title>[^<]*</title>")
OGT_RE = re.compile(r'(<meta (?:property="og:title"|name="twitter:title") content=")[^"]*(")')
TAG_RE = re.compile(r'class="shore-tag">([^<]+)<')
LD_RE = re.compile(r'<script type="application/ld\+json">(.*?)</script>', re.S)
e = lambda s: html.escape(s, quote=True)


def plain(s):
    """Poʻipū -> Poipu: drop the ʻokina, apostrophes and the kahakō."""
    s = s.replace("ʻ", "").replace("'", "").replace("’", "")
    return "".join(c for c in unicodedata.normalize("NFD", s) if unicodedata.category(c) != "Mn")


def name_of(h):
    for block in LD_RE.findall(h):
        try:
            g = json.loads(block)
        except ValueError:
            continue
        for node in g.get("@graph", [g]):
            t = node.get("@type")
            t = t if isinstance(t, list) else [t]
            if "TouristAttraction" in t or "Beach" in t:
                return node["name"]
    return None


def marked(h):
    """True when the page's own record or its banner says that this is not a swimming beach."""
    return bool(MARK_RE.search(h))


def title_for(name, isl, hazard):
    kind = "Live Surf and Hazard Check" if hazard else "Live Surf and Swim Conditions"
    t = f"{name} Today: {kind}, {isl}"
    return t if len(t) <= 66 else f"{name} Today: {kind}"


def asked_title(tree, stem, name, isl):
    """The title of a page people ask "is it open" of, or None. The daily job takes it before its own (prerender_conditions.py)."""
    if (tree, stem) in OPEN_Q:
        return OPEN_Q[tree, stem][0]
    if (tree, stem) not in ASKED:
        return None
    name = ASKED_NAME.get((tree, stem), name)
    kind = "Closures, Surf and Hazard Check" if ASKED[tree, stem] else "Closures, Surf and Swim Conditions"
    for t in (f"{name} Today: {kind}, {isl}", f"{name} Today: {kind}"):
        if len(t) <= 66:
            return t
    return f"{re.sub(r' *[(][^)]*[)]', '', name)} Today: {kind}"


def tail_for(name, isl, shore, hazard, old_tail):
    p, base = plain(name), name.split(" (")[0]
    alias = "" if p == name else f" ({p})" if "(" not in name else "" if plain(base) == base else f" or {plain(base)}"
    pi = PLAIN_ISLAND.get(isl)
    where = f"{shore}, {isl}" + (f" ({pi})" if pi else "")
    if hazard:
        if not old_tail.startswith("Today"):           # Kauaʻi's hand written warning stays as written
            return old_tail
        return (f"{name}{alias} is not a swimming beach. Live waves, wind and NWS alerts for this spot, {where}. "
                "Readings, not a safety verdict.")
    return (f"Swimming conditions today: live waves, wind, known hazards and lifeguard hours for {name}{alias}, "
            f"{where}, checked against NWS alerts. Readings, not a safety verdict.")


def fix(path, tree, isl):
    return fixed(path.read_text(encoding="utf-8"), tree, path.stem, isl)


def fixed(h, tree, stem, isl):
    """The page with its title and description written again: "" when nothing changes, None for a page with no beach name or shore."""
    name = name_of(h)
    tag = TAG_RE.search(h)
    if not name or not tag:
        return None
    name, shore = html.unescape(name), html.unescape(tag.group(1)).strip()
    hazard = stem in HAZARD[tree] or marked(h)
    title = asked_title(tree, stem, name, isl)
    if not title:
        title = html.unescape(TITLE_RE.search(h).group(0)[7:-8]) if LISTED in h else title_for(name, isl, hazard)
    oq = OPEN_Q.get((tree, stem))
    m = DESC_RE.search(h)
    cur = html.unescape(m.group(2))
    lm = LEAD_RE.match(cur)
    lead = lm.group(0) if lm else ""
    tail = cur[len(lead):]
    if oq:
        tail = oq[1]
    elif tail.startswith("Swimming conditions today:") or " is not a swimming beach. Live waves" in tail:
        tail = tail_for(name, isl, shore, hazard, "Today")       # our own stock line: written again, so a changed record or rule reaches it
    else:
        tail = tail_for(name, isl, shore, hazard, tail)
    if (tree, stem) in ASKED:
        tail = tail.replace("Swimming conditions today: live waves,", "Swimming conditions today: closure notices, live waves,", 1)
    def kept(mm):
        lm = LEAD_RE.match(html.unescape(mm.group(2)))
        return mm.group(1) + e((lm.group(0) if lm else "") + tail) + mm.group(3)
    out = TITLE_RE.sub(lambda _: f"<title>{e(title)}</title>", h, count=1)
    out = OGT_RE.sub(lambda mm: mm.group(1) + e(title) + mm.group(2), out)
    out = DESC_RE.sub(kept, out)
    return out if out != h else ""


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--dry-run", action="store_true")
    a = ap.parse_args()
    changed = 0
    for tree, isl in TREES.items():
        for p in sorted((ROOT / tree).glob("*.html")):
            if p.stem in SKIP:
                continue
            out = fix(p, tree, isl)
            if out is None:
                print("skip (no beach name or shore):", p.relative_to(ROOT))
            elif out:
                changed += 1
                if not a.dry_run:
                    p.write_text(out, encoding="utf-8")
    print(f"{changed} beach pages {'would change' if a.dry_run else 'changed'}")


if __name__ == "__main__":
    main()
