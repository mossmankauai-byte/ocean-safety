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

Second pass: guide pages whose description is the intro cut mid sentence get
whole sentences from the intro instead (up to about 160 characters), so the
search listing never ends on a half sentence.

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
INTRO_RE = re.compile(r'<p class="intro">(.*?)</p>', re.S)
CUT_DIRS = ("guide", "big-island/guide", "maui/guide", "oahu/guide")
CUT_ROOT = ("big-island-travel-guide", "kauai-travel-guide")
SENT = re.compile(r"(?<=[.!?])\s+(?=[A-Z0-9ʻ])")
e = lambda s: html.escape(s, quote=True)


def whole_sentences(text, limit=160):
    """Whole sentences from the front of `text`, as many as fit in `limit` characters (always at least one)."""
    out = ""
    for s in SENT.split(text):
        if out and len(out) + 1 + len(s) > limit:
            break
        out = f"{out} {s}".strip()
    return out


def finish_cut(h):
    m = DESC_RE.search(h)
    cur = html.unescape(re.search(r'content="([^"]*)"', m.group(0)).group(1)).strip()
    intro = INTRO_RE.search(h)
    if not cur or cur[-1] in '.?!)"' or not intro:
        return h
    text = re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]+>", "", intro.group(1)))).strip()
    d = whole_sentences(text)
    return DESC_RE.sub(lambda mm: mm.group(1) + e(d) + mm.group(2), h) if d else h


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
    cut = 0
    pages = [q for d in CUT_DIRS for q in sorted((ROOT / d).glob("*.html"))] + [ROOT / f"{r}.html" for r in CUT_ROOT]
    for p in pages:
        rel = str(p.relative_to(ROOT))[:-5]
        if rel in over or not p.exists():
            continue
        h = p.read_text(encoding="utf-8")
        out = finish_cut(h)
        if out != h:
            cut += 1
            if not a.dry_run:
                p.write_text(out, encoding="utf-8")
    print(f"{cut} cut descriptions {'would be rebuilt' if a.dry_run else 'rebuilt'} from whole intro sentences")


if __name__ == "__main__":
    main()
