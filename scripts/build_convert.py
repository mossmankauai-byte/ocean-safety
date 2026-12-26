#!/usr/bin/env python3
"""Phase 3b, convert the visit: the live map button and Text your group on every beach page.

On each beach page in the four today folders, and on the four island lists:
  1. tags the first .cta open_map_click
  2. adds a bar right after it: the same link (both buttons sit at the bottom of the screen on
     phones) and Text your group, plus /convert.js, which sends the message and counts the taps
The message is put together in convert.js from what this script writes on the button: the place,
one line picked by hand from the page's own words ("say" in data/convert-pages.json) and the
lifeguard hours. A line the page no longer carries stops this script, so a message never says
what its page does not. A beach with no line yet is named at the end of the run.

The pages listed in data/convert-pages.json also get, as before:
  3. "Open <beach> on the live map" as the words of the first .cta, and the home screen offer
  4. on beach pages an empty near-now box that scripts/prerender_conditions.py fills with the
     readings at the three nearest beaches. That box is what gives a page a dated title there,
     so it is never added to a page that is not listed.

A post-processor, like ctr_beach_meta.py: safe to run twice, and it has to run again after
build_today_pages.py rebuilds a page. `--check` writes nothing and exits 1 if a page would change.
Test: node tests/share/pages.mjs
"""
import argparse
import html
import json
import pathlib
import re
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
LIST = ROOT / "data" / "convert-pages.json"
TREES = {"today": "Kauaʻi", "oahu/today": "Oʻahu", "maui/today": "Maui", "big-island/today": "Hawaiʻi Island"}
e = html.escape

B_RE = re.compile(r"var B=(\{.*?\});")
CTA_RE = re.compile(r'<a class="cta"(?: data-ev="open_map_click")? href="([^"]+)">(.*?)</a>', re.S)
SMALL_RE = re.compile(r"<small>.*?</small>", re.S)
HEAD_RE = re.compile(r"<!-- convert-head -->.*?<!-- /convert-head -->\n", re.S)
BODY_RE = re.compile(r"\n<!-- convert -->.*?<!-- /convert -->", re.S)
NEAR_RE = re.compile(r'<div id="near-now">.*?</div><!--/near-now-->', re.S)
NEAR_EMPTY = '<div id="near-now"></div><!--/near-now-->'
NAME_RE = re.compile(r'"about": \{"@type": "Place", "name": "([^"]+)"')
LG_RE = re.compile(r"<b>Lifeguard</b><span>([^<]*)</span>")
DESC_RE = re.compile(r'<meta name="description" content="([^"]*)"')
# The page's own words that the place is not for swimming, after the dated sentence. Same rule as the
# app's link preview (NO_SWIM in netlify/edge-functions/share-preview.js).
NO_SWIM = re.compile(r"^(?:.*?\(read [^)]*\)\. )?[^.?!]{1,120} is not a swimming beach\.")
SHIFT = re.compile(r"(\d{1,2})(?::(\d\d))?am to (\d{1,2})(?::(\d\d))?pm")

CSS = (
    ".cv-bar{display:flex;gap:10px;align-items:center;justify-content:center;margin:12px 0 0}"
    ".cv-go{display:none}"
    ".cv-share{display:inline-flex;align-items:center;gap:7px;background:#fff;color:#0f4c5c;border:1px solid #e5e7eb;"
    "border-radius:12px;padding:10px 14px;font-weight:600;font-size:14px;font-family:inherit;cursor:pointer}"
    ".cv-share svg{width:16px;height:16px;flex:none}"
    ".cv-inst{border:1px solid #e5e7eb;border-radius:14px;padding:14px 16px;margin:14px 0 0;font-size:14.5px;color:#33403f;background:#fff}"
    ".cv-inst button{font-family:inherit;font-size:14px;font-weight:600;border-radius:10px;padding:9px 14px;margin:10px 8px 0 0;cursor:pointer;"
    "border:1px solid #e5e7eb;background:#fff;color:#0f4c5c}"
    ".cv-inst button.cv-yes{background:#0f4c5c;color:#fff;border-color:#0f4c5c}"
    ".near-now{margin:22px 0 0}.near-now h2{font-size:17px;margin:0 0 4px}.near-now p{font-size:13px;color:#6b7280;margin:0 0 8px}"
    ".near-now ul{list-style:none;margin:0;padding:0}.near-now li{font-size:14.5px;padding:9px 0;border-top:1px solid #e5e7eb}"
    "@media(max-width:720px){body{padding-bottom:84px}"
    ".cv-bar{position:fixed;left:0;right:0;bottom:0;z-index:50;margin:0;align-items:stretch;padding:10px 12px calc(10px + env(safe-area-inset-bottom));"
    "background:#fff;border-top:1px solid #e5e7eb;box-shadow:0 -6px 18px rgba(0,0,0,.08)}"
    ".cv-go,.cv-share{display:flex;flex:1 1 auto;align-items:center;justify-content:center;font-weight:700;font-size:15px;"
    "white-space:nowrap;border-radius:12px;padding:13px 8px}.cv-go{background:#0f4c5c;color:#fff;text-decoration:none}}"
    "@media(max-width:350px){.cv-share svg{display:none}}"
)
SHARE_SVG = ('<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" '
             'aria-hidden="true"><path d="M12 15V3"/><path d="M8 7l4-4 4 4"/><path d="M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7"/></svg>')


def head_block(h, full):
    manifest = "" if not full or 'rel="manifest"' in HEAD_RE.sub("", h) else '<link rel="manifest" href="/manifest.webmanifest">\n'
    return f"<!-- convert-head -->\n{manifest}<style>{CSS}</style>\n<!-- /convert-head -->\n"


def words(h):
    """What the page says to a reader, as plain text."""
    body = re.sub(r"<(script|style)\b.*?</\1>", " ", h[h.index("<body"):], flags=re.S)
    return re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]+>", "", body)))


def sentence(t):
    return t[:1].upper() + t[1:].rstrip(".") + "." if t else ""


def guard_line(h, where):
    """The lifeguard sentence of the message. Only a plain daily shift or no lifeguard at all can be
    worded here. Anything else needs its own line under "guard" in the list."""
    m = LG_RE.search(h)
    t = html.unescape(m.group(1)).strip() if m else ""
    if re.match(r"No (?:dedicated |county |city )?lifeguard\b", t):
        return "No lifeguard."
    hrs = SHIFT.search(t)
    if not hrs or not re.search(r"\bdaily\b|Mon to Sun", t) or re.search(r"\b(only|closed|confirm|rely|unstaffed|unguarded)\b", t, re.I):
        sys.exit(f'{where}: the lifeguard text needs a line under "guard" in {LIST.name}: {t!r}')
    a, am, b, bm = hrs.groups()
    clock = lambda x, y, z: x + (f":{y}" if y and y != "00" else "") + z
    return f"Lifeguards {'about ' if t.startswith('Approx') else ''}{clock(a, am, 'am')} to {clock(b, bm, 'pm')} daily."


def message(h, where, say, guard):
    """(place, words) for a beach: who and where, then its one line and the lifeguard line."""
    name = NAME_RE.search(h)
    if not name:
        sys.exit(f"{where}: no place name in the page's structured data")
    if say and say not in words(h):
        sys.exit(f'{where}: the page no longer says "{say}". Pick a new line under "say" in {LIST.name}.')
    lg = sentence(guard) if guard is not None else guard_line(h, where)
    if lg == "No lifeguard." and re.search(r"no lifeguard", say, re.I):
        lg = ""
    first = "" if re.search(r"not a (?:swim|casual)|not swim|not to swim", say, re.I) or not NO_SWIM.match(html.unescape(DESC_RE.search(h).group(1))) \
        else "Not a swimming beach."
    return html.unescape(name.group(1)) + ", " + TREES[where.rsplit("/", 1)[0]], " ".join(x for x in (first, sentence(say), lg) if x)


def convert(h, page, lines):
    where = f"{page['tree']}/{page['stem']}"
    hub = page["stem"] == "index"
    full = page["full"]
    if hub:
        text = f"Open the {page['label']} live map"
        place, say = f"{page['label']} beaches today", "Waves, wind and surf alerts, beach by beach."
    else:
        m = B_RE.search(h)
        if not m:
            sys.exit(f"{where}: no var B on the page, cannot name the beach")
        text = f"Open {page.get('label') or json.loads(m.group(1))['short']} on the live map"
        place, say = message(h, where, lines["say"].get(where, ""), lines["guard"].get(where))
    cta = CTA_RE.search(h)
    if not cta:
        sys.exit(f"{where}: no .cta link found. The page template changed; fix this script.")
    near = NEAR_RE.search(h)                              # keep what the prerender wrote there
    href = cta.group(1)                                   # already escaped in the page
    small = SMALL_RE.search(cta.group(2))
    inner = f"{e(text)} →{small.group(0) if small else ''}" if full else cta.group(2)
    new_cta = f'<a class="cta" data-ev="open_map_click" href="{href}">{inner}</a>'
    block = ("\n<!-- convert -->\n"
             f'<div class="cv-bar"><a class="cv-go" data-ev="open_map_click" data-pos="bar" href="{href}">Open the live map</a>'
             f'<button type="button" class="cv-share" data-ev="share_click" data-place="{e(place)}" data-say="{e(say)}">'
             f'{SHARE_SVG}<span>Text your group</span></button></div>\n'
             + ('<div id="cv-install"></div>\n' if full else "")
             + ((near.group(0) if near else NEAR_EMPTY) + "\n" if full and not hub else "")
             + '<script src="/convert.js" defer></script>\n<!-- /convert -->')
    out = BODY_RE.sub("", HEAD_RE.sub("", h))
    out = CTA_RE.sub(lambda _: new_cta + block, out, count=1)
    return out.replace("</head>", head_block(out, full) + "</head>", 1)


def pages_of(d):
    """The listed pages, then every other beach page on disk."""
    listed = [dict(p, full=True) for p in d["pages"]]
    seen = {(p["tree"], p["stem"]) for p in listed}
    rest = [{"tree": t, "stem": p.stem, "full": False} for t in TREES for p in sorted((ROOT / t).glob("*.html"))
            if (t, p.stem) not in seen and B_RE.search(p.read_text(encoding="utf-8"))]
    return listed + rest


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--check", action="store_true")
    args = ap.parse_args()
    d = json.loads(LIST.read_text(encoding="utf-8"))
    pages = pages_of(d)
    on = {f"{p['tree']}/{p['stem']}" for p in pages}
    gone = sorted(k for k in {**d["say"], **d["guard"]} if k not in on)
    if gone:
        sys.exit(f"{LIST.name} has lines for pages that do not exist: {', '.join(gone)}")
    changed = 0
    for page in pages:
        p = ROOT / page["tree"] / f"{page['stem']}.html"
        h = p.read_text(encoding="utf-8")
        new = convert(h, page, d)
        if new != h:
            changed += 1
            if args.check:
                print(f"would change: {p.relative_to(ROOT)}")
            else:
                p.write_text(new, encoding="utf-8")
    print(f"{len(pages)} pages with the bar | {'would change' if args.check else 'changed'}: {changed}")
    bare = sorted(k for k in on if not k.endswith("/index") and not d["say"].get(k))
    if bare:
        print(f"no line picked, so the message is the lifeguard line and the link: {', '.join(bare)}")
    if args.check and changed:
        sys.exit(1)


if __name__ == "__main__":
    main()
