#!/usr/bin/env python3
"""The maps we draw ourselves say what the records say, and their files are made from the drawing as it stands.

Why: the first picture of today/dangerous-beaches was drawn by hand. When Salt Pond closed after Hurricane
Lowell, the text of the page was corrected and the picture went on sending people there until Dec 28 2026.

- every file is made from the drawing that scripts/island_maps.py gives today, and has its size,
- the picture of the dangerous beaches names the beaches of that page, and no other,
- the words that stand for it on the page name them too,
- the beach map of an island has every beach of our records once, with the mark its record gives it, and so has
  the list on the page around it; in the PDF each name opens the page of its beach, and the code the live map.

When it fails: node scripts/draw_island_maps.mjs, then python3 scripts/build_beach_map_pages.py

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


def the_beach_maps():
    drawn = M.drawings()
    for island, folder in M.FOLDER.items():
        mine = {b["page"]: b for b in M.BEACHES.values() if b["island"] == island}
        svg = drawn[f"map-{island}"]["svg"]
        names = re.findall(r'<text [^>]*data-href="([^"]+)"[^>]*>(.*?)</text>', svg)
        ok(sorted(u for u, _ in names) == sorted(mine), f"{folder}: {len(names)} names on the sheet, {len(mine)} beaches in the records")
        for url, said in names:
            b = mine.get(url)
            shut = bool(b and b.get("park_closed"))
            ok(b and ("(park closed)" in said) == shut and (" !</tspan>" in said) == (M.rough(b) and not shut),
               f"{folder}: the sheet marks this beach otherwise than its record: {re.sub('<[^>]+>', '', said)}")
        kinds = {url: "shut" if b.get("park_closed") else "some" if b["lifeguard"] == "seasonal_active" else "tower" if b["lifeguard"] != "none" else "none"
                 for url, b in mine.items()}
        some = list(kinds.values()).count("some")
        towers = list(kinds.values()).count("tower") + some
        # Each beach has two marks, one on the coast and one beside its name. The legend has one.
        halves = len(re.findall(r'<path d="M[\d.]+ [\d.]+a[^"]*z" fill="' + M.TEAL, svg))
        ok(halves == 2 * some + bool(some) and ("Not always staffed" in svg) == bool(some), f"{folder}: {halves} half filled marks on the sheet, {some} towers that are not always staffed")
        ok(f"{len(mine)} beaches by shore. {towers} have a lifeguard tower." in svg, f"{folder}: the line under the title counts otherwise than the records ({len(mine)}, {towers})")

        page = (ROOT / folder / "beach-map.html").read_text(encoding="utf-8")
        rows = {f"https://oceansafety.app{href}": kind for href, kind in re.findall(r'<a class="row" href="([^"]+)"><span class="rdot (\w+)"></span>', page)}
        ok(rows == kinds, f"{folder}/beach-map.html: the list differs from the records at {sorted(u for u in {*rows, *kinds} if rows.get(u) != kinds.get(u))[:5]}")
        links = re.findall(rb"/URI \((https://[^)]+)\)", (ROOT / folder / "beach-map.pdf").read_bytes())
        ok(sorted(x.decode() for x in links) == sorted([*mine, f"https://oceansafety.app/?island={island}"]), f"{folder}/beach-map.pdf: {len(links)} links, not one for each beach and one for the live map")


def main():
    the_files()
    the_danger_page()
    the_beach_maps()
    for f in FAILS[:30]:
        print("FAIL", f)
    print(f"{'FAIL' if FAILS else 'PASS'} · {RAN} checks, {len(FAILS)} failed")
    return 1 if FAILS else 0


if __name__ == "__main__":
    sys.exit(main())
