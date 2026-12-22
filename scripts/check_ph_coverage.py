#!/usr/bin/env python3
"""Fail when a page in sitemap.xml does not count its visit.

Every guest page loads /ph.js (aggregate visit counts, no cookie). The app shell and a few
pages carry their own inline PostHog block instead, which counts the same way. A page with
neither is invisible in the numbers, so a search visitor who lands there is never counted.

    python3 scripts/check_ph_coverage.py          # check, exit 1 on any gap or duplicate
    python3 scripts/check_ph_coverage.py --fix    # add the one tag before </head> where it is missing

The builders emit the tag from their head templates (build_today_pages.HEAD is the shared
one). --fix exists for hand-kept pages that have no builder. It adds one line and changes
nothing else. CI runs the check on every pull request and push to main.
"""
import pathlib
import re
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
SITE = "https://oceansafety.app"
TAG = '<script src="/ph.js" defer></script>'
HAS_TAG = re.compile(r'<script\b[^>]*\bsrc="/ph\.js"[^>]*>')
INLINE = "posthog.init("   # the app shell and a few pages count through their own block


def sitemap_urls():
    return re.findall(r"<loc>([^<]+)</loc>", (ROOT / "sitemap.xml").read_text(encoding="utf-8"))


def file_for(url):
    """The file Netlify serves for a clean URL: the path itself, path.html, or path/index.html."""
    path = url[len(SITE):].strip("/") if url.startswith(SITE) else None
    if path is None:
        return None
    if path == "":
        return ROOT / "index.html"
    for cand in (path, path + ".html", path + "/index.html"):
        f = ROOT / cand
        if f.is_file():
            return f
    return None


def main():
    fix = "--fix" in sys.argv
    urls = sitemap_urls()
    unmapped, missing, doubled, fixed, counted = [], [], [], [], 0
    seen = set()
    for url in urls:
        f = file_for(url)
        if f is None:
            unmapped.append(url)
            continue
        if f in seen:
            continue
        seen.add(f)
        html = f.read_text(encoding="utf-8", errors="ignore")
        tags = len(HAS_TAG.findall(html))
        if tags > 1:
            doubled.append(f)
        if tags or INLINE in html:
            counted += 1
            continue
        if fix and html.count("</head>") == 1:
            raw = f.read_text(encoding="utf-8")
            f.write_text(raw.replace("</head>", TAG + "\n</head>", 1), encoding="utf-8")
            fixed.append(f)
            counted += 1
        else:
            missing.append(f)

    rel = lambda p: str(p.relative_to(ROOT))
    print(f"{len(urls)} sitemap urls, {len(seen)} files, {counted} counted, {len(missing)} missing, "
          f"{len(doubled)} doubled, {len(unmapped)} with no file" + (f", {len(fixed)} fixed" if fix else ""))
    for label, items in (("NO FILE", unmapped), ("MISSING ph.js", [rel(p) for p in missing]),
                         ("TAG TWICE", [rel(p) for p in doubled])):
        for item in items[:40]:
            print(f"  {label}: {item}")
        if len(items) > 40:
            print(f"  {label}: and {len(items) - 40} more")
    if unmapped or missing or doubled:
        sys.exit(1)
    print("ok: every sitemap page counts its visit")


if __name__ == "__main__":
    main()
