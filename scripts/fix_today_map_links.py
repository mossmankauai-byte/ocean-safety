#!/usr/bin/env python3
"""Make every beach page open its own island in the app.

A beach page links into the live map with ?beach=<id>. Without ?island=<slug> the app
opens whichever island the visitor used last, so a Kauai beach link can land on Maui.
The Kauai pages (/today/) were built by hand and no script regenerates them, so this
script adds the island to their links. The other three trees already carry it; they
are checked here too so a later hand edit cannot bring the old form back.

Safe to run again: a link that already names its island is left alone.

Usage:
    python3 scripts/fix_today_map_links.py            # fix in place
    python3 scripts/fix_today_map_links.py --check    # report only, exit 1 if any link lacks its island
"""
import pathlib
import re
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
TREES = {"today": "kauai", "maui/today": "maui", "oahu/today": "oahu", "big-island/today": "hawaii"}
BARE = re.compile(r'(href=")?(https://oceansafety\.app/|/)\?beach=([A-Za-z0-9_%.-]+)')


def fix(text, island):
    def sub(m):
        amp = "&amp;" if m.group(1) else "&"      # inside an href the ampersand is written as an entity
        return f"{m.group(1) or ''}{m.group(2)}?island={island}{amp}beach={m.group(3)}"
    return BARE.subn(sub, text)


def main():
    check = "--check" in sys.argv
    total = 0
    for tree, island in TREES.items():
        for page in sorted((ROOT / tree).glob("*.html")):
            text = page.read_text(encoding="utf-8")
            new, n = fix(text, island)
            if n:
                total += n
                print(f"{tree}/{page.name}: {n} link{'s' if n != 1 else ''}")
                if not check:
                    page.write_text(new, encoding="utf-8")
    print(f"{total} link{'s' if total != 1 else ''} {'lack an island' if check else 'fixed'}")
    return 1 if check and total else 0


if __name__ == "__main__":
    sys.exit(main())
