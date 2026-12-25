#!/usr/bin/env python3
"""Keep every page's fonts on our own site, so no visitor's browser contacts Google Fonts.

  python3 scripts/self_host_fonts.py            swap any Google Fonts tags for our stylesheets
  python3 scripts/self_host_fonts.py --check    change nothing, fail if any are left (runs in CI)

Covers every file git tracks: pages, page builders, templates, scripts and _headers.
Safe to run again: a file with nothing to swap is not touched.

Fonts live in assets/fonts/, one stylesheet per family. They are separate on purpose: brand.css
has its own Fraunces, and the Hindi pages name a Noto font they do not load, so one combined
stylesheet would change how those pages look. Files there are cached for a year, so a new
font version gets a new file name and a new line in SHEETS.
"""
import pathlib
import re
import subprocess
import sys
import urllib.parse

ROOT = pathlib.Path(__file__).resolve().parent.parent
FONT_DIR = "/assets/fonts/"
SHEETS = {
    "DM Sans": "dm-sans-v17.css",
    "Fraunces": "fraunces-v40.css",
    "Inter": "inter-v21.css",
    "Noto Sans Devanagari": "noto-sans-devanagari-v33.css",
}

# Also finds the hosts written inside a pattern, the way sw.js used to: fonts\.(a|b)\.com
HOST = re.compile(r"fonts\\?\.\(?(?:googleapis|gstatic)", re.I)
TAG = re.compile(r"<link\b[^>]*?fonts\.(?:googleapis|gstatic)\.com[^>]*>", re.I)
SHEET_LINK = re.compile(re.escape(FONT_DIR) + r"([\w.-]+\.css)")
CSS_URL = re.compile(r"url\(([^)]+)\)")
BINARY = {".png", ".jpg", ".jpeg", ".gif", ".webp", ".ico", ".pdf", ".mp4", ".mov", ".woff2", ".bin", ".pyc"}


def our_links(tag):
    """Our stylesheet tags for one Google tag. A preconnect needs none."""
    href = re.search(r"""href=["']([^"']+)["']""", tag)[1].replace("&amp;", "&")
    query = urllib.parse.parse_qs(urllib.parse.urlparse(href).query)
    families = [f.split(":")[0] for f in query.get("family", [])]
    unknown = [f for f in families if f not in SHEETS]
    if unknown:
        raise SystemExit(f"No font files here for {', '.join(unknown)}. Add them to {FONT_DIR} and SHEETS.")
    return "".join(f'<link rel="stylesheet" href="{FONT_DIR}{SHEETS[f]}">' for f in families)


def swap(text):
    out = []
    for line in text.splitlines(keepends=True):
        new = TAG.sub(lambda m: our_links(m[0]), line)
        if new != line and not new.strip():
            continue  # the line held only a preconnect
        out.append(new)
    return "".join(out)


def tracked():
    names = subprocess.check_output(
        ["git", "ls-files", "-z", "--cached", "--others", "--exclude-standard"], cwd=ROOT, text=True)
    for name in sorted(set(filter(None, names.split("\0")))):
        path = ROOT / name
        if path.suffix.lower() not in BINARY and path.is_file():
            yield name, path


def read(path):
    # newline="" keeps each file's own line endings
    with open(path, encoding="utf-8", errors="surrogateescape", newline="") as f:
        return f.read()


def main():
    check = "--check" in sys.argv[1:]
    changed, left, missing, linked = 0, [], set(), set()
    for name, path in tracked():
        text = read(path)
        if not check and HOST.search(text):
            new = swap(text)
            if new != text:
                with open(path, "w", encoding="utf-8", errors="surrogateescape", newline="") as f:
                    f.write(new)
                changed += 1
                text = new
        left += [f"{name}:{n}" for n, line in enumerate(text.splitlines(), 1) if HOST.search(line)]
        linked.update(SHEET_LINK.findall(text))
    for sheet in sorted(linked | set(SHEETS.values())):
        css = ROOT / FONT_DIR.strip("/") / sheet
        if not css.is_file():
            missing.add(FONT_DIR + sheet)
            continue
        missing.update(FONT_DIR + u for u in CSS_URL.findall(read(css)) if not (css.parent / u).is_file())

    if not check:
        print(f"{changed} files changed")
    for where in left[:40]:
        print(f"Google font host: {where}")
    if len(left) > 40:
        print(f"... and {len(left) - 40} more")
    for name in sorted(missing):
        print(f"Missing font file: {name}")
    if left or missing:
        print("FAIL: fonts must come from our own site. Run python3 scripts/self_host_fonts.py")
        return 1
    print("OK: no page, builder or header rule refers to a Google font host")
    return 0


if __name__ == "__main__":
    sys.exit(main())
