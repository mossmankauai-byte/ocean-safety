#!/usr/bin/env python3
"""Phase 3b, convert the visit: put one primary action on the listed landing pages.

Reads data/convert-pages.json and, on each page listed there:
  1. rewords the first .cta to "Open <beach> on the live map" and tags it open_map_click
  2. adds a bar right after it: the same link (fixed to the bottom of the screen on phones)
     and a Share button, plus /convert.js, which counts the taps in aggregate
  3. on beach pages adds an empty near-now box that scripts/prerender_conditions.py fills
     with the readings at the three nearest beaches

A post-processor, like ctr_beach_meta.py: safe to run twice, and it has to run again after
build_today_pages.py rebuilds a page. `--check` writes nothing and exits 1 if a page would change.
"""
import argparse
import html
import json
import pathlib
import re
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
LIST = ROOT / "data" / "convert-pages.json"
e = html.escape

B_RE = re.compile(r"var B=(\{.*?\});")
CTA_RE = re.compile(r'<a class="cta"(?: data-ev="open_map_click")? href="([^"]+)">(.*?)</a>', re.S)
SMALL_RE = re.compile(r"<small>.*?</small>", re.S)
HEAD_RE = re.compile(r"<!-- convert-head -->.*?<!-- /convert-head -->\n", re.S)
BODY_RE = re.compile(r"\n<!-- convert -->.*?<!-- /convert -->", re.S)
NEAR_RE = re.compile(r'<div id="near-now">.*?</div><!--/near-now-->', re.S)
NEAR_EMPTY = '<div id="near-now"></div><!--/near-now-->'

CSS = (
    ".cv-bar{display:flex;gap:10px;align-items:center;justify-content:center;margin:12px 0 0}"
    ".cv-go{display:none}"
    ".cv-share{display:inline-flex;align-items:center;gap:7px;background:#fff;color:#0f4c5c;border:1px solid #e5e7eb;"
    "border-radius:12px;padding:10px 14px;font-weight:600;font-size:14px;font-family:inherit;cursor:pointer}"
    ".cv-share svg{width:16px;height:16px}"
    ".cv-inst{border:1px solid #e5e7eb;border-radius:14px;padding:14px 16px;margin:14px 0 0;font-size:14.5px;color:#33403f;background:#fff}"
    ".cv-inst button{font-family:inherit;font-size:14px;font-weight:600;border-radius:10px;padding:9px 14px;margin:10px 8px 0 0;cursor:pointer;"
    "border:1px solid #e5e7eb;background:#fff;color:#0f4c5c}"
    ".cv-inst button.cv-yes{background:#0f4c5c;color:#fff;border-color:#0f4c5c}"
    ".near-now{margin:22px 0 0}.near-now h2{font-size:17px;margin:0 0 4px}.near-now p{font-size:13px;color:#6b7280;margin:0 0 8px}"
    ".near-now ul{list-style:none;margin:0;padding:0}.near-now li{font-size:14.5px;padding:9px 0;border-top:1px solid #e5e7eb}"
    "@media(max-width:720px){body{padding-bottom:84px}"
    ".cv-bar{position:fixed;left:0;right:0;bottom:0;z-index:50;margin:0;padding:10px 12px calc(10px + env(safe-area-inset-bottom));"
    "background:#fff;border-top:1px solid #e5e7eb;box-shadow:0 -6px 18px rgba(0,0,0,.08)}"
    ".cv-go{display:block;flex:1;background:#0f4c5c;color:#fff;text-align:center;text-decoration:none;font-weight:700;font-size:15px;"
    "border-radius:12px;padding:13px 10px}}"
)
SHARE_SVG = ('<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" '
             'aria-hidden="true"><path d="M12 15V3"/><path d="M8 7l4-4 4 4"/><path d="M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7"/></svg>')


def head_block(h):
    manifest = "" if 'rel="manifest"' in HEAD_RE.sub("", h) else '<link rel="manifest" href="/manifest.webmanifest">\n'
    return f"<!-- convert-head -->\n{manifest}<style>{CSS}</style>\n<!-- /convert-head -->\n"


def convert(h, page):
    hub = page["stem"] == "index"
    if hub:
        text = f"Open the {page['label']} live map"
    else:
        m = B_RE.search(h)
        if not m:
            sys.exit(f"{page['tree']}/{page['stem']}: no var B on the page, cannot name the beach")
        text = f"Open {page.get('label') or json.loads(m.group(1))['short']} on the live map"
    cta = CTA_RE.search(h)
    if not cta:
        sys.exit(f"{page['tree']}/{page['stem']}: no .cta link found. The page template changed; fix this script.")
    near = NEAR_RE.search(h)                              # keep what the prerender wrote there
    href = cta.group(1)                                   # already escaped in the page
    small = SMALL_RE.search(cta.group(2))
    new_cta = f'<a class="cta" data-ev="open_map_click" href="{href}">{e(text)} →{small.group(0) if small else ""}</a>'
    block = ("\n<!-- convert -->\n"
             f'<div class="cv-bar"><a class="cv-go" data-ev="open_map_click" data-pos="bar" href="{href}">{e(text)}</a>'
             f'<button type="button" class="cv-share" data-ev="share_click">{SHARE_SVG}<span>Share</span></button></div>\n'
             '<div id="cv-install"></div>\n'
             + ("" if hub else (near.group(0) if near else NEAR_EMPTY) + "\n")
             + '<script src="/convert.js" defer></script>\n<!-- /convert -->')
    out = BODY_RE.sub("", HEAD_RE.sub("", h))
    out = CTA_RE.sub(lambda _: new_cta + block, out, count=1)
    return out.replace("</head>", head_block(out) + "</head>", 1)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--check", action="store_true")
    args = ap.parse_args()
    pages = json.loads(LIST.read_text(encoding="utf-8"))["pages"]
    changed = 0
    for page in pages:
        p = ROOT / page["tree"] / f"{page['stem']}.html"
        h = p.read_text(encoding="utf-8")
        new = convert(h, page)
        if new != h:
            changed += 1
            if args.check:
                print(f"would change: {p.relative_to(ROOT)}")
            else:
                p.write_text(new, encoding="utf-8")
    print(f"{len(pages)} pages listed | {'would change' if args.check else 'changed'}: {changed}")
    if args.check and changed:
        sys.exit(1)


if __name__ == "__main__":
    main()
