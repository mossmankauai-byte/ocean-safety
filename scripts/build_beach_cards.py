#!/usr/bin/env python3
"""One locator picture per beach page, for search results, link previews and the page itself.

Why: every beach page shared one generic og:image, so Google had no picture of
its own to show beside the result and chat apps showed the same card for every
beach. This draws each island from the State ahupuaʻa boundary layer the
culture pages already use (culture/ahupuaa/<island>.geojson), marks the beach
with a gold dot, and writes the beach name beside it. No photo rights involved.

Then, on each beach page (idempotent):
  * og:image and twitter:image point at the beach's own picture
  * the Beach node in the JSON-LD gets "image", the WebPage gets "primaryImageOfPage"
  * a figure goes after the live conditions card (conditions stay first), so the picture is on the page Google reads
And it writes sitemap-images.xml, listed in robots.txt.

Usage: python3 scripts/build_beach_cards.py [--check]
"""
import html
import io
import json
import math
import pathlib
import re
import sys

try:
    from fontTools.ttLib import TTFont
except ImportError:  # the converted fonts in .cache-fonts are enough to draw with
    TTFont = None
from PIL import Image, ImageDraw, ImageFont

ROOT = pathlib.Path(__file__).resolve().parent.parent
SITE = "https://oceansafety.app"
TREES = {"today": ("kauai", "Kauaʻi"), "maui/today": ("maui", "Maui"), "oahu/today": ("oahu", "Oʻahu"),
         "big-island/today": ("hawaii", "Hawaiʻi Island")}
OUT = "og/beaches"
SKIP = {"index", "dangerous-beaches", "how-we-score"}
W, H = 1200, 630
TEAL, CREAM, GOLD, INK, LINE = (11, 72, 91), (253, 242, 214), (226, 163, 50), (28, 28, 28), (33, 98, 116)
FIG_START, FIG_END = "<!-- beach-card -->", "<!-- /beach-card -->"
LD_RE = re.compile(r'(<script type="application/ld\+json">)(.*?)(</script>)', re.S)
IMG_META = re.compile(r'(<meta (?:property="og:image"|name="twitter:image") content=")[^"]*(")')
TAG_RE = re.compile(r'class="shore-tag">([^<]+)<')
FIG_RE = re.compile(re.escape(FIG_START) + r".*?" + re.escape(FIG_END) + r"\n?", re.S)
e = lambda s: html.escape(s, quote=True)


def font(size):
    """Fraunces 600 from the site's own woff2 files. The latin-ext file has the kahakō; the ʻokina is drawn as ‘."""
    cache = ROOT / ".cache-fonts"
    cache.mkdir(exist_ok=True)
    ttf = cache / "fraunces-600-ext.ttf"
    if not ttf.exists():
        t = TTFont(ROOT / "assets/fonts/fraunces-latin-ext-600-normal.woff2")
        t.flavor = None
        t.save(ttf)
    latin = cache / "fraunces-600.ttf"
    if not latin.exists():
        t = TTFont(ROOT / "assets/fonts/fraunces-latin-600-normal.woff2")
        t.flavor = None
        t.save(latin)
    return ImageFont.truetype(str(ttf), size), ImageFont.truetype(str(latin), size)


def cmap():
    if not hasattr(cmap, "m"):
        font(10)
        if TTFont is None:
            cmap.m = {ord(c) for c in "āēīōūĀĒĪŌŪ"}
            return cmap.m
        cmap.m = TTFont(ROOT / ".cache-fonts/fraunces-600-ext.ttf").getBestCmap()
    return cmap.m


def runs(text, size):
    """Split text into runs that one Fraunces file can draw, so kerning inside a run stays intact."""
    ext, lat = font(size)
    out = []
    for ch in text.replace("ʻ", "‘"):
        f = ext if ord(ch) in cmap() else lat
        if out and out[-1][0] is f:
            out[-1][1] += ch
        else:
            out.append([f, ch])
    return out


def draw_text(d, xy, text, size, fill):
    x, y = xy
    for f, t in runs(text, size):
        d.text((x, y), t, font=f, fill=fill)
        x += f.getlength(t)
    return x


def width(text, size):
    return sum(f.getlength(t) for f, t in runs(text, size))


def wrap(text, size, maxw):
    lines, cur = [], ""
    for w in text.split():
        t = f"{cur} {w}".strip()
        if cur and width(t, size) > maxw:
            lines.append(cur)
            cur = w
        else:
            cur = t
    return lines + [cur]


ISLANDS = {}


def island(key):
    if key not in ISLANDS:
        g = json.loads((ROOT / f"culture/ahupuaa/{key}.geojson").read_text(encoding="utf-8"))
        rings = []
        for f in g["features"]:
            geo = f["geometry"]
            polys = [geo["coordinates"]] if geo["type"] == "Polygon" else geo["coordinates"]
            for poly in polys:
                rings.append(poly[0])
        xs = [p[0] for r in rings for p in r]
        ys = [p[1] for r in rings for p in r]
        ISLANDS[key] = (rings, (min(xs), max(xs), min(ys), max(ys)))
    return ISLANDS[key]


def card(key, label, name, shore, lat, lon, kicker="LIVE BEACH CONDITIONS", tagline="Surf, wind and lifeguards, updated daily"):
    """Drawn at twice the size and scaled down: Fraunces at small sizes renders badly with hinting."""
    S = 2
    img = Image.new("RGB", (W * S, H * S), CREAM)
    d = ImageDraw.Draw(img)
    rings, (x0, x1, y0, y1) = island(key)
    k = math.cos(math.radians((y0 + y1) / 2))
    box = [v * S for v in (600, 50, 1150, 580)]
    sc = min((box[2] - box[0]) / ((x1 - x0) * k), (box[3] - box[1]) / (y1 - y0))
    ox = box[0] + ((box[2] - box[0]) - (x1 - x0) * k * sc) / 2
    oy = box[1] + ((box[3] - box[1]) - (y1 - y0) * sc) / 2
    P = lambda x, y: (ox + (x - x0) * k * sc, oy + (y1 - y) * sc)
    for r in rings:
        d.polygon([P(x, y) for x, y in r], fill=TEAL, outline=LINE)
    if lat is not None:
        bx, by = P(lon, lat)
        for rad, col in ((30, CREAM), (22, TEAL), (17, GOLD)):
            rad *= S
            d.ellipse((bx - rad, by - rad, bx + rad, by + rad), fill=col)
    T = lambda xy, text, size, fill: draw_text(d, (xy[0] * S, xy[1] * S), text, size * S, fill)
    y = 70
    T((64, y), kicker, 24, (138, 92, 10))
    y += 58
    size = 66
    lines = wrap(name, size, 500)
    while len(lines) > 3 and size > 40:
        size -= 6
        lines = wrap(name, size, 500)
    for ln in lines:
        T((64, y), ln, size, INK)
        y += int(size * 1.15)
    y += 14
    for ln in wrap(f"{shore}, {label}" if shore else label, 32, 500):
        T((64, y), ln, 32, TEAL)
        y += 42
    T((64, 500), tagline, 26, (60, 70, 70))
    T((64, 545), "oceansafety.app", 28, TEAL)
    img = img.resize((W, H), Image.LANCZOS)
    buf = io.BytesIO()
    img.save(buf, "JPEG", quality=82, optimize=False, progressive=True)
    return buf.getvalue()


def ld_with_image(block, img, alt):
    g = json.loads(block)
    for node in g.get("@graph", []):
        t = node.get("@type")
        t = t if isinstance(t, list) else [t]
        if "WebPage" in t:
            node["primaryImageOfPage"] = {"@type": "ImageObject", "url": img, "width": W, "height": H, "caption": alt}
        if "Beach" in t or "TouristAttraction" in t:
            node["image"] = img
    return json.dumps(g, ensure_ascii=False)


def name_of(h):
    for m in LD_RE.finditer(h):
        try:
            g = json.loads(m.group(2))
        except ValueError:
            continue
        for node in g.get("@graph", []):
            t = node.get("@type")
            t = t if isinstance(t, list) else [t]
            if "Beach" in t or "TouristAttraction" in t:
                return node["name"], node["geo"]["latitude"], node["geo"]["longitude"]
    return None


def main():
    check = "--check" in sys.argv
    entries, made, pages = [], 0, 0
    for tree, (key, label) in TREES.items():
        isl_dir = "kauai" if tree == "today" else tree.split("/")[0]
        for p in sorted((ROOT / tree).glob("*.html")):
            if p.stem in SKIP:
                continue
            h = p.read_text(encoding="utf-8")
            got, tag = name_of(h), TAG_RE.search(h)
            if not got or not tag:
                print("skip:", p.relative_to(ROOT))
                continue
            name, lat, lon = got
            shore = html.unescape(tag.group(1)).strip()
            rel = f"{OUT}/{isl_dir}/{p.stem}.jpg"
            url = f"{SITE}/{rel}"
            alt = f"Map of {label} with {name} marked ({shore})"
            jpg = ROOT / rel
            data = card(key, label, name, shore, lat, lon)
            if not jpg.exists() or jpg.read_bytes() != data:
                made += 1
                if not check:
                    jpg.parent.mkdir(parents=True, exist_ok=True)
                    jpg.write_bytes(data)
            out = IMG_META.sub(lambda m: m.group(1) + url + m.group(2), h)
            out = LD_RE.sub(lambda m: m.group(1) + (ld_with_image(m.group(2), url, alt) if '"Beach"' in m.group(2) or "TouristAttraction" in m.group(2) else m.group(2)) + m.group(3), out)
            fig = (f'{FIG_START}<figure class="beach-card" style="margin:0 0 20px"><img src="/{rel}" width="600" height="315" '
                   f'alt="{e(alt)}" style="width:100%;height:auto;border-radius:14px;border:1px solid var(--border)" loading="lazy" decoding="async"></figure>{FIG_END}\n')
            out = FIG_RE.sub("", out)
            at = out.find("<section", out.find('<div class="cond">'))
            if at < 0:
                raise SystemExit(f"{p.relative_to(ROOT)}: no section after the conditions card")
            out = out[:at] + fig + out[at:]
            if out != h:
                pages += 1
                if not check:
                    p.write_text(out, encoding="utf-8")
            page_url = f"{SITE}/{tree}/{p.stem}"
            entries.append(f"  <url>\n    <loc>{page_url}</loc>\n    <image:image>\n      <image:loc>{url}</image:loc>\n    </image:image>\n  </url>")
    smp = ROOT / "sitemap-images.xml"
    mine = {b.split("<loc>")[1].split("</loc>")[0] for b in entries}
    if smp.exists():   # keep the entries build_page_cards.py wrote for other trees
        entries += [b for b in re.findall(r"  <url>.*?</url>", smp.read_text(encoding="utf-8"), re.S)
                    if b.split("<loc>")[1].split("</loc>")[0] not in mine
                    and not any(b.split("<loc>")[1].startswith(f"{SITE}/{t}/") for t in TREES)]
    sm = ('<?xml version="1.0" encoding="UTF-8"?>\n'
          '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">\n'
          + "\n".join(entries) + "\n</urlset>\n")
    if not smp.exists() or smp.read_text(encoding="utf-8") != sm:
        if not check:
            smp.write_text(sm, encoding="utf-8")
    print(f"{made} pictures {'to draw' if check else 'drawn'}, {pages} pages {'to update' if check else 'updated'}, {len(entries)} in sitemap-images.xml")


if __name__ == "__main__":
    main()
