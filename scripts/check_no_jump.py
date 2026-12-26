#!/usr/bin/env python3
"""Fail when a page in sitemap.xml sends the visitor somewhere else as it loads.

Why: Google runs a page's scripts. A page that changes its own address on load is filed
under "Page with redirect" in Search Console and left out of search, whatever its text
says. The trail, market and activity pages did this until Dec 26 2026 (a script at the
top of the head opened the app on that place). That day the report held 173 pages, and
every one it listed was one of these. In the month before, Google showed 15 of 187 of
them, against 70 of 77 town pages that stay put. A page that should be found has to stay
a page. The way to the map is a link or a button.

    python3 scripts/check_no_jump.py

What it reads: every inline script and every meta refresh on every sitemap page. Two
kinds of page may change their address, and both are named below with the reason.
CI runs this on every pull request and push to main.
"""
import pathlib
import re
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
SITE = "https://oceansafety.app"

# The app itself. It changes its own address when a person picks an island or a language.
APP = {"index.html"}
# Island landing pages. They hand over to the app only when the address carries a query or
# the page runs as an installed app, so a search engine reading the plain address stays put.
# Every address change on them has to sit behind that same test.
GUARDED = {"kauai/index.html", "maui/index.html", "oahu/index.html", "big-island/index.html"}
GUARD = "if(q||a)"

SCRIPT = re.compile(r"<script\b([^>]*)>(.*?)</script>", re.S | re.I)
MOVE = re.compile(r"location\.(?:replace|assign)\(|(?<![\w$.])(?:(?:window|document|top|self|parent)\.)?location(?:\.href)?\s*=(?!=)")
REFRESH = re.compile(r"<meta\b[^>]*http-equiv=[\"']?refresh", re.I)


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


def jumps(rel, html):
    """Each place where this page changes its own address without a reason we accept."""
    out = []
    if REFRESH.search(html):
        out.append("a meta refresh")
    if rel in APP:
        return out
    for attrs, code in SCRIPT.findall(html):
        if "src=" in attrs or "application/ld+json" in attrs:
            continue
        for m in MOVE.finditer(code):
            if rel in GUARDED and code[max(0, m.start() - len(GUARD)):m.start()] == GUARD:
                continue
            out.append(re.sub(r"\s+", " ", code[max(0, m.start() - 40):m.end() + 40]).strip())
    return out


def main():
    urls = sitemap_urls()
    seen, bad, unmapped = set(), [], []
    for url in urls:
        f = file_for(url)
        if f is None:
            unmapped.append(url)
            continue
        if f in seen:
            continue
        seen.add(f)
        rel = str(f.relative_to(ROOT))
        for j in jumps(rel, f.read_text(encoding="utf-8", errors="ignore")):
            bad.append((rel, j))
    print(f"{len(urls)} sitemap urls, {len(seen)} files, {len({r for r, _ in bad})} that change their own address, "
          f"{len(unmapped)} with no file")
    for rel, j in bad[:40]:
        print(f"  JUMPS: {rel}: {j}")
    if len(bad) > 40:
        print(f"  JUMPS: and {len(bad) - 40} more")
    for url in unmapped[:40]:
        print(f"  NO FILE: {url}")
    if bad or unmapped:
        sys.exit(1)
    print("ok: every sitemap page stays on its own address")


if __name__ == "__main__":
    main()
