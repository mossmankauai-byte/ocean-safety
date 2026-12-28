#!/usr/bin/env python3
"""The maps we draw ourselves say what the records say, and their files are made from the drawing as it stands.

Why: the first picture of today/dangerous-beaches was drawn by hand. When Salt Pond closed after Hurricane
Lowell, the text of the page was corrected and the picture went on sending people there until Dec 28 2026.

- every file is made from the drawing that scripts/island_maps.py gives today, and has its size,
- the picture of the dangerous beaches names the beaches of that page, and no other,
- the words that stand for it on the page name them too.

When it fails: node scripts/draw_island_maps.mjs

Run: python3 scripts/test_island_maps.py
"""
import html
import json
import pathlib
import re
import struct
import sys

import island_maps as M

ROOT = M.ROOT
NOTE = json.loads((ROOT / "scripts/data/island_maps.json").read_text(encoding="utf-8"))
FAILS, RAN = [], 0


def ok(cond, msg):
    global RAN
    RAN += 1
    if not cond:
        FAILS.append(msg)


def pixels(path):
    """width and height of a PNG or a WebP file"""
    b = path.read_bytes()
    if b[:8] == b"\x89PNG\r\n\x1a\n":
        return struct.unpack(">II", b[16:24])
    if b[:4] == b"RIFF" and b[12:16] == b"VP8 ":
        w, h = struct.unpack("<HH", b[26:30])
        return w & 0x3FFF, h & 0x3FFF
    if b[:4] == b"RIFF" and b[12:16] == b"VP8X":
        return int.from_bytes(b[24:27], "little") + 1, int.from_bytes(b[27:30], "little") + 1
    return None


def the_files():
    drawn = M.drawings()
    ok(set(NOTE) == set(drawn), f"island_maps.json lists {sorted(NOTE)}, the drawings are {sorted(drawn)}")
    for name, d in drawn.items():
        ok(NOTE.get(name, {}).get("stamp") == M.stamp(d), f"{name}: a record has changed since its files were made. Run node scripts/draw_island_maps.mjs")
        for file, scale in d["files"].items():
            path = ROOT / file
            ok(path.exists(), f"{file} is not there")
            if path.exists() and path.suffix in (".png", ".webp"):
                ok(pixels(path) == (d["width"] * scale, d["height"] * scale), f"{file}: {pixels(path)} pixels, not {d['width'] * scale} x {d['height'] * scale}")


def the_danger_page():
    page = (ROOT / "today/dangerous-beaches.html").read_text(encoding="utf-8")
    rows = re.findall(r'<div class="drow"><h3>(.*?)<span class="sh">.*?<p class="swap">Swim instead: <a href="/today/([a-z_]+)"', page, re.S)
    ok(len(rows) == 8, f"today/dangerous-beaches: {len(rows)} beaches read, not 8")
    named = {(re.search(r'href="/today/([a-z_]+)"', h) or [None, "koloa_landing"])[1] for h, _ in rows}
    ok(named == {r[0] for r in M.DANGER}, f"the picture has {sorted(r[0] for r in M.DANGER)}, the page {sorted(named)}")
    ok({s for _, s in rows} == {r[0] for r in M.INSTEAD}, f"the picture sends people to {[r[0] for r in M.INSTEAD]}, the page to {sorted({s for _, s in rows})}")
    img = re.search(r'<img class="info" src="/([^"]+)"[^>]* alt="([^"]+)"', page)
    ok(img and img[1] in M.drawings()["danger-kauai"]["files"], f"today/dangerous-beaches shows {img and img[1]}, not the picture we draw")
    alt = html.unescape(img[2]) if img else ""
    for r in M.DANGER + M.INSTEAD:
        ok(r[1] in alt, f"today/dangerous-beaches: the words for the picture leave out {r[1]}")
    data = re.search(r'"@type": "ImageObject".*?"description": ("(?:[^"\\]|\\.)*")', page)
    ok(data and json.loads(data[1]) == alt, "today/dangerous-beaches: the page data describes another picture than the page")


def main():
    the_files()
    the_danger_page()
    for f in FAILS[:30]:
        print("FAIL", f)
    print(f"{'FAIL' if FAILS else 'PASS'} · {RAN} checks, {len(FAILS)} failed")
    return 1 if FAILS else 0


if __name__ == "__main__":
    sys.exit(main())
