#!/usr/bin/env python3
"""Put the Ocean Safe brand bar on every public page: the app logo image in header.top, and /assets/brand.css.

The page builders already write this markup. Run this after merging a branch that was built before it, or on a
hand written page. Safe to run twice. Partner, sales and dashboard pages have their own headers and are left alone.

  python3 scripts/brand_header.py          write
  python3 scripts/brand_header.py --check  list pages that still need it, exit 1 if any
"""
import pathlib, re, subprocess, sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
IMG = '<img class="logo" src="/icons/logo-128.webp" width="42" height="42" alt="">'
CSS = '<link rel="stylesheet" href="/assets/brand.css">'
OLD = re.compile(r'<span class="logo">(?:≈|&#8776;|<svg\b.*?</svg>)</span>', re.S)
APP_IMG = re.compile(r'(<header class="top"><a href="/">)<img src="/icons/pwa-192\.png" alt="">OceanSafe</a>')


def brand(h):
    head = re.search(r'<header class="top">.*?</header>', h, re.S)
    if not head:
        return h
    new = OLD.sub(IMG, head[0])
    new = APP_IMG.sub(lambda m: m[1] + IMG + '<span class="brand">Ocean Safe</span></a>', new)
    if IMG not in new:
        return h
    h = h[:head.start()] + new + h[head.end():]
    if CSS not in h:
        h = h.replace("</head>", CSS + "\n</head>", 1)
    return h


def main():
    check = "--check" in sys.argv
    files = subprocess.run(["git", "ls-files", "-co", "--exclude-standard", "*.html"], cwd=ROOT, capture_output=True, text=True).stdout.split("\n")
    todo = []
    for f in filter(None, files):
        p = ROOT / f
        old = p.read_text(encoding="utf-8")
        new = brand(old)
        if new != old:
            todo.append(f)
            if not check:
                p.write_text(new, encoding="utf-8")
    print(f"{len(todo)} pages {'need the brand bar' if check else 'branded'}")
    if check and todo:
        print("\n".join(todo[:20]))
        sys.exit(1)


if __name__ == "__main__":
    main()
