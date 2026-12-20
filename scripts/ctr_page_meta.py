#!/usr/bin/env python3
"""Apply the hand written search titles and descriptions in scripts/data/ctr_meta_overrides.json.

Why: Search Console (Sep to Dec 2026) listed these pages with hundreds of
impressions and almost no clicks. Their descriptions were the first 200
characters of the intro, cut mid sentence, and the titles did not carry the
answer. Each override puts the place first and the answer the searcher wants
(times, fees, months, distances) in the first line, using only facts that are
already on the page.

Sets <title>, og:title, twitter:title and the three description tags. Runs
after any generator that rewrites these pages. Idempotent.

Usage: python3 scripts/ctr_page_meta.py [--dry-run]
"""
import argparse
import html
import json
import pathlib
import re

ROOT = pathlib.Path(__file__).resolve().parent.parent
DATA = ROOT / "scripts/data/ctr_meta_overrides.json"
TITLE_RE = re.compile(r"<title>[^<]*</title>")
OGT_RE = re.compile(r'(<meta (?:property="og:title"|name="twitter:title") content=")[^"]*(")')
DESC_RE = re.compile(r'(<meta (?:name="description"|property="og:description"|name="twitter:description") content=")[^"]*(")')
e = lambda s: html.escape(s, quote=True)


def page(path):
    for p in (ROOT / f"{path}.html", ROOT / path / "index.html"):
        if p.exists():
            return p
    return None


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--dry-run", action="store_true")
    a = ap.parse_args()
    over = {k: v for k, v in json.loads(DATA.read_text(encoding="utf-8")).items() if not k.startswith("_")}
    changed = 0
    for path, v in over.items():
        p = page(path)
        if not p:
            raise SystemExit(f"no page for {path}")
        h = p.read_text(encoding="utf-8")
        if not TITLE_RE.search(h) or not DESC_RE.search(h):
            raise SystemExit(f"{path}: no title or description tag to replace")
        out = TITLE_RE.sub(lambda _: f"<title>{e(v['title'])}</title>", h, count=1)
        out = OGT_RE.sub(lambda m: m.group(1) + e(v["title"]) + m.group(2), out)
        out = DESC_RE.sub(lambda m: m.group(1) + e(v["desc"]) + m.group(2), out)
        if out != h:
            changed += 1
            if not a.dry_run:
                p.write_text(out, encoding="utf-8")
    print(f"{changed} of {len(over)} pages {'would change' if a.dry_run else 'changed'}")


if __name__ == "__main__":
    main()
