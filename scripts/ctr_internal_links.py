#!/usr/bin/env python3
"""Link every guide and list page to the beach pages visitors search for most.

Why: Search Console (Sep to Dec 2026) had the beach pages at positions 6 to 10
for "is <beach> open today" and "<beach> conditions today". Rank lifts clicks
more than wording does, and links from the site's own pages are the part of
rank we control. Each guide and best-of page on an island gets one row of
"<beach> today" links, so those pages get a link from every page on their
island instead of only from their hub.

Idempotent: the block sits between marker comments and is replaced each run.
Usage: python3 scripts/ctr_internal_links.py [--dry-run]
"""
import argparse
import html
import json
import pathlib
import re

ROOT = pathlib.Path(__file__).resolve().parent.parent
START, END = "<!-- top-beaches -->", "<!-- /top-beaches -->"
BLOCK_RE = re.compile(re.escape(START) + r".*?" + re.escape(END) + r"\n?", re.S)
LD_RE = re.compile(r'<script type="application/ld\+json">(.*?)</script>', re.S)

# island -> (label, beach tree, beach ids in search demand order, pages that get the row)
ISLANDS = {
    "kauai": ("Kauaʻi", "today", ["hanalei", "poipu", "queens_bath", "anini", "tunnels", "kee", "lumahai"],
              ["guide/*.html", "best/*.html", "kauai-travel-guide.html", "things-to-do-kauai.html", "kauai-beaches.html"]),
    "big-island": ("Hawaiʻi Island", "big-island/today",
                   ["honaunau_two_step", "hapuna", "magic_sands", "kahaluu", "punaluu", "kua_bay"],
                   ["big-island/guide/*.html", "big-island-travel-guide.html", "big-island-beaches.html", "things-to-do-big-island.html"]),
    "maui": ("Maui", "maui/today", ["kaanapali", "napili_bay", "kamaole_ii", "big_beach_makena", "honolua_bay", "baldwin"],
             ["maui/guide/*.html"]),
    "oahu": ("Oʻahu", "oahu/today", ["hanauma_bay", "waikiki", "waimea_bay", "lanikai", "sharks_cove", "sunset_beach"],
             ["oahu/guide/*.html"]),
}


def short_name(tree, bid):
    """The beach's name from its own page (the Beach / TouristAttraction node)."""
    h = (ROOT / tree / f"{bid}.html").read_text(encoding="utf-8")
    for block in LD_RE.findall(h):
        try:
            g = json.loads(block)
        except ValueError:
            continue
        for node in g.get("@graph", []):
            t = node.get("@type")
            t = t if isinstance(t, list) else [t]
            if "Beach" in t or "TouristAttraction" in t:
                return node["name"]
    raise SystemExit(f"no beach name on {tree}/{bid}")


def row(key, label, tree, ids, here):
    chips = "".join(f'<a class="chip" href="/{tree}/{b}">{html.escape(short_name(tree, b))} today</a>'
                    for b in ids if f"/{tree}/{b}" != here)
    return (f'{START}<div class="crosslinks">\n  <div class="lbl">Live conditions at the {html.escape(label)} beaches visitors check most</div>\n'
            f'  <div class="chips">{chips}<a class="chip" href="/{key}/beaches/{key}-snorkel-conditions-today">{html.escape(label)} snorkel conditions today</a>'
            f'<a class="chip" href="/{tree}/">All {html.escape(label)} beaches today</a></div>\n</div>{END}\n')


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--dry-run", action="store_true")
    a = ap.parse_args()
    changed = total = 0
    for key, (label, tree, ids, globs) in ISLANDS.items():
        files = sorted({p for g in globs for p in ROOT.glob(g)})
        for p in files:
            h = p.read_text(encoding="utf-8")
            if 'name="robots" content="noindex' in h or "location.replace(" in h[:3000] or "<footer>" not in h:
                continue
            total += 1
            here = "/" + str(p.relative_to(ROOT))[:-5]
            out = BLOCK_RE.sub("", h)
            out = out.replace("<footer>", row(key, label, tree, ids, here) + "<footer>", 1)
            if out != h:
                changed += 1
                if not a.dry_run:
                    p.write_text(out, encoding="utf-8")
    print(f"{changed} of {total} guide and list pages {'would change' if a.dry_run else 'changed'}")


if __name__ == "__main__":
    main()
