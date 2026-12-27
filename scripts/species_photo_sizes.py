#!/usr/bin/env python3
"""Width and height for the species photos.

A species page shows one iNaturalist photo near the top. Without its size in the markup the
browser keeps no room for it, and when the file arrives everything below jumps down by the
height of the photo. With width and height on the tag the room is there from the first paint.
height:auto sits on the same tag, so the photo keeps its shape at any column width whichever
copy of the stylesheet the visitor has.

The sizes are in scripts/data/species_photo_sizes.json, by photo address.
scripts/build_culture_pages.py reads them when it writes a species page.

    python3 scripts/species_photo_sizes.py            # read the size of any shown photo not in the file yet (the first
                                                      # bytes of the picture), then write the sizes into the built pages:
                                                      # the img tag of the photo and nothing else
    python3 scripts/species_photo_sizes.py --check    # fail if a built page shows a photo without its size
"""
import json
import pathlib
import re
import struct
import sys
import urllib.request

ROOT = pathlib.Path(__file__).resolve().parent.parent
SIZES = ROOT / "scripts/data/species_photo_sizes.json"
SHOWN = ("cc0", "cc-by", "cc-by-sa")  # the licences build_culture_pages.py shows a photo for
TAG = re.compile(r'(<div class="photo"><img src="([^"]+)")(?: width="\d+" height="\d+" style="height:auto")?( alt=)')


def size_of(data):
    """(width, height) of a JPEG or PNG from its first bytes, or None."""
    if data[:8] == b"\x89PNG\r\n\x1a\n":
        return struct.unpack(">II", data[16:24])
    if data[:2] != b"\xff\xd8":
        return None
    i = 2
    while i + 9 < len(data):
        if data[i] != 0xFF:
            return None
        kind = data[i + 1]
        if kind in (0xC0, 0xC1, 0xC2):
            h, w = struct.unpack(">HH", data[i + 5:i + 9])
            return w, h
        i += 2 + struct.unpack(">H", data[i + 2:i + 4])[0]
    return None


def fetch(url):
    for n in (65535, 1048575):
        req = urllib.request.Request(url, headers={"Range": f"bytes=0-{n}", "User-Agent": "Mozilla/5.0"})
        with urllib.request.urlopen(req, timeout=30) as r:
            wh = size_of(r.read())
        if wh:
            return wh
    return None


def write_sizes(sizes):
    lines = [f" {json.dumps(u)}: [{w}, {h}]" for u, (w, h) in sorted(sizes.items())]
    SIZES.write_text("{\n" + ",\n".join(lines) + "\n}\n", encoding="utf-8")


def main():
    check = "--check" in sys.argv
    sizes = json.loads(SIZES.read_text(encoding="utf-8"))
    photos = json.loads((ROOT / "culture/life/photos.json").read_text(encoding="utf-8"))
    shown = sorted({p[1] for p in photos.values() if len(p) >= 4 and p[1] and p[2] in SHOWN})
    missing = [u for u in shown if u not in sizes]
    if missing and not check:
        for u in missing:
            wh = fetch(u)
            print(f"  {u}: {wh[0]} x {wh[1]}" if wh else f"  {u}: size not read")
            if wh:
                sizes[u] = list(wh)
        write_sizes(sizes)
    changed = bare = 0
    for page in sorted((ROOT / "native-species").glob("*.html")):
        html = page.read_text(encoding="utf-8")

        def put(m):
            wh = sizes.get(m.group(2))
            return m.group(1) + (f' width="{wh[0]}" height="{wh[1]}" style="height:auto"' if wh else "") + m.group(3)

        new = TAG.sub(put, html)
        bare += len(re.findall(r'<div class="photo"><img src="[^"]+" alt=', new))
        if new != html:
            changed += 1
            if not check:
                page.write_text(new, encoding="utf-8")
    print(f"{len(shown)} photos with a licence we show, {len(sizes)} sizes on file, "
          f"{changed} pages {'would change' if check else 'changed'}, {bare} photos on a page without a size")
    if check and (changed or bare):
        sys.exit(1)


if __name__ == "__main__":
    main()
