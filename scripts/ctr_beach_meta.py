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
  * Neither says a beach is "open" or "closed": the page has no official status to
    report. The two pages in OPEN_Q are the exception, because they quote the
    agency's own gate and hours.
  * The title never says a beach is safe. Spots that are not swimming beaches
    get "Hazard Check", never "Swim Conditions".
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
import sys
import unicodedata

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
from title_fit import MAX, pick  # noqa: E402

ROOT = pathlib.Path(__file__).resolve().parent.parent
TREES = {"today": "Kauaʻi", "maui/today": "Maui", "oahu/today": "Oʻahu", "big-island/today": "Hawaiʻi Island"}
PLAIN_ISLAND = {"Hawaiʻi Island": "Big Island"}
SKIP = {"index", "dangerous-beaches", "how-we-score"}
# Spots whose own record says they are not a swimming beach.
HAZARD = {
    "today": {"brennecke", "kalihiwai", "lumahai", "pakala", "polihale", "queens_bath", "secret", "wainiha", "hanamaulu"},
    "maui/today": {"tavares", "kahului_harbor", "koki", "kihei_cove_park"},
    "oahu/today": {"china_walls", "yokohama_bay", "grays_beach", "diamond_head_beach"},
    "big-island/today": {"pololu", "honolii", "pohoiki", "papakolea", "south_point", "whittington", "honuapo"},
}
# Places visitors ask "is it open today" about. ChatGPT read our pages for these on 19 Dec 2026 but
# cited the County and City pages, whose titles answer the question. These titles ask it, and the
# description answers it from the official source before anything else.
OPEN_Q = {
    ("today", "queens_bath"): (
        "Is Queen's Bath Open Today? Gate, Surf and Hazard Check",
        "The County of Kauaʻi locks the Queen's Bath gate through winter and on high surf days, and a locked gate means "
        "stay out. Readings, not a safety verdict."),
    ("oahu/today", "hanauma_bay"): (
        "Is Hanauma Bay Open Today? Hours, Surf and Swim Conditions",
        "Hanauma Bay is open Wednesday to Sunday, entry 6:45 a.m. to 1:30 p.m.; closed Mondays, Tuesdays, Christmas and "
        "New Year's Day. Readings, not a safety verdict."),
}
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


def shorter(name):
    """'Laʻaloa Beach (Magic Sands / White Sands)' with one other name, and with none."""
    return re.sub(r"\(([^)/,]*?)\s*[/,][^)]*\)", r"(\1)", name), re.sub(r"\s*\([^)]*\)", "", name)


def title_for(name, isl, hazard):
    kind = "Live Surf and Hazard Check" if hazard else "Live Surf and Swim Conditions"
    one, bare = shorter(name)                          # a second name goes only when nothing shorter keeps it
    end = "Hazard Check" if hazard else "Swim Conditions"
    return pick(f"{name} Today: {kind}, {isl}", f"{name} Today: {kind}", f"{name} Today: Surf and {end}", f"{name} Today: {end}",
                f"{one} Today: {kind}", f"{one} Today: Surf and {end}", f"{one} Today: {end}",
                f"{bare} Today: {kind}", f"{bare} Today: Surf and {end}", f"{bare} Today: {end}", limit=MAX)


def tail_for(name, isl, shore, hazard, old_tail):
    p = plain(name)
    alias = "" if p == name else (f" or {plain(name.split(' (')[0])}" if "(" in name else f" ({p})")
    pi = PLAIN_ISLAND.get(isl)
    where = f"{shore}, {isl}" + (f" ({pi})" if pi else "")
    ends = [where, f"{shore}, {isl}", isl]
    if plain(alias[4:]) == plain(name.split(" (")[0]) == name.split(" (")[0]:      # "Yokohama Bay (Keawaʻula) or Yokohama Bay"
        alias = ""
    names = [(name, alias), *((n, "") for n in (name, *shorter(name)))]
    if hazard:
        if not old_tail.startswith("Today"):           # Kauaʻi's hand written warning keeps its sentences: whole ones only, the warning first
            return warning(old_tail)
        return pick(*(f"{name}{a} is not a swimming beach. {x}, {w}. Readings, not a safety verdict."
                      for name, a in names for x in ("Live waves, wind and NWS alerts for this spot", "Live waves, wind and NWS alerts") for w in ends))
    stock = "Swimming conditions today: "              # share-preview.js knows the line by this start
    return pick(*(f"{stock}{x} for {name}{a}, {w}. Readings, not a safety verdict." for name, a in names
                  for x in ("live waves, wind, known hazards and lifeguard hours", "live waves, hazards and lifeguard hours") for w in ends))


def warning(text):
    """The hand written warning of a place that is not for swimming, in 160 characters: whole sentences as they stand, none reworded. The
    pointer to the page goes first, then the sentences that tell where to stand, and what the water does stays."""
    says = [x for x in re.split(r"(?<=\.)\s+", text) if not x.startswith("See today's live conditions")]
    if len(" ".join(says)) > 160:                      # the second name goes before any sentence does
        says[0] = re.sub(r" \([^)]*\)", "", says[0], count=1)
    for drop in ("It's a place to photograph", "Sunset and stargazing", "Watch from shore", "Enter the water only"):
        if len(" ".join(says)) > 160:
            says = [x for x in says if not x.startswith(drop)]
    return " ".join(says)


def fix(path, tree, isl):
    h = path.read_text(encoding="utf-8")
    name = name_of(h)
    tag = TAG_RE.search(h)
    if not name or not tag:
        return None
    name, shore = html.unescape(name), html.unescape(tag.group(1)).strip()
    hazard = path.stem in HAZARD[tree] or "⚠ Not a swimming beach" in h      # the banner on the page decides, the list adds to it
    title = title_for(name, isl, hazard)
    oq = OPEN_Q.get((tree, path.stem))
    if oq:
        title = oq[0]
    m = DESC_RE.search(h)
    cur = html.unescape(m.group(2))
    lm = LEAD_RE.match(cur)
    lead = lm.group(0) if lm else ""
    tail = cur[len(lead):]
    if oq:
        tail = oq[1]
    else:
        stock = tail.startswith("Swimming conditions today:") or " is not a swimming beach. Live waves" in tail
        tail = tail_for(name, isl, shore, hazard, "Today" if stock else tail)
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
