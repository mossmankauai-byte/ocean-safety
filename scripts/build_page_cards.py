#!/usr/bin/env python3
"""A share picture of its own for list pages, guide pages and the Japanese and Hindi beach pages.

Why: these pages all shared the one default og:image, so every link preview
looked the same. This gives each page a picture and lists it in sitemap-images.xml.

  * ja/<island>/<beach> and hi/<island>/<beach>: the locator picture the English
    beach page already has (og/beaches/<island>/<beach>.jpg). Nothing new is drawn.
  * best/, guide/, <island>/best, <island>/beaches, <island>/guide: a card with the
    island outline and the page's own H1, drawn by build_beach_cards.card() into
    og/pages/<page path>.jpg. A card is drawn once and then left alone; pass
    --redraw to draw them again. A page whose H1 cannot be drawn in Fraunces, runs
    too long, or uses "safe" as a verdict keeps the default picture and is printed.

Only the default picture is replaced, so a page with a picture of its own is left alone.
Run it after build_beach_cards.py. Idempotent. The daily job runs it with
--no-draw after the page builders, which write the default picture back.

Usage: python3 scripts/build_page_cards.py [--check] [--redraw]
"""
import html
import pathlib
import re
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
SITE = "https://oceansafety.app"
DEFAULT = f"{SITE}/icons/og-image.png"
ISL = {"kauai": ("kauai", "Kauaʻi"), "maui": ("maui", "Maui"), "oahu": ("oahu", "Oʻahu"), "big-island": ("hawaii", "Hawaiʻi Island")}
DRAWN = [("best", "kauai", "LOCAL LIST"), ("guide", "kauai", "TRAVEL GUIDE")]
for _i in ISL:
    DRAWN += [(f"{_i}/best", _i, "BEACH LIST"), (f"{_i}/beaches", _i, "BEACH GUIDE"), (f"{_i}/guide", _i, "TRAVEL GUIDE"), (f"{_i}/tours", _i, "TOURS AND WEATHER")]
TAGLINE = "Hawaiʻi beach conditions and local guides"
OG = re.compile(r'(<meta property="og:image" content=")[^"]*(">)')
TW = re.compile(r'(<meta name="twitter:image" content=")[^"]*(">)')
H1 = re.compile(r"<h1[^>]*>(.*?)</h1>", re.S)
CANON = re.compile(r'<link rel="canonical" href="([^"]+)"')
VERDICT = re.compile(r"\bsaf(e|er|est)\b", re.I)
OKCHARS = set("ʻ‘’āēīōūĀĒĪŌŪ")


def set_image(h, url):
    if DEFAULT not in h and "/og/beaches/" not in h and "/og/pages/" not in h:
        return h
    out = OG.sub(lambda m: m.group(1) + url + m.group(2), h, count=1)
    if TW.search(out):
        out = TW.sub(lambda m: m.group(1) + url + m.group(2), out, count=1)
    else:
        out = OG.sub(lambda m: m.group(0) + f'\n<meta name="twitter:card" content="summary_large_image">\n<meta name="twitter:image" content="{url}">', out, count=1)
    return out


def main():
    check, redraw = "--check" in sys.argv, "--redraw" in sys.argv
    nodraw = "--no-draw" in sys.argv  # the daily job: point pages at cards that exist, draw none
    entries, pages, made, kept = {}, 0, 0, []

    def page(p, h, url):
        nonlocal pages
        out = set_image(h, url)
        c = CANON.search(out)
        if c and url in out:
            entries[c.group(1)] = url
        if out != h:
            pages += 1
            if not check:
                p.write_text(out, encoding="utf-8")

    for lang in ("ja", "hi"):
        for i in ISL:
            for p in sorted((ROOT / lang / i).glob("*.html")):
                if (ROOT / f"og/beaches/{i}/{p.stem}.jpg").exists():
                    page(p, p.read_text(encoding="utf-8"), f"{SITE}/og/beaches/{i}/{p.stem}.jpg")
    cards = None
    for tree, i, kicker in DRAWN:
        key, label = ISL[i]
        for p in sorted((ROOT / tree).glob("*.html")):
            h = p.read_text(encoding="utf-8")
            m = H1.search(h)
            title = html.unescape(re.sub(r"<[^>]+>", "", m.group(1))).strip() if m else ""
            title = re.sub(r"\s+", " ", re.split(r": | \u2014 ", title)[0])
            if not title or VERDICT.search(title) or any(ord(ch) > 0xFF and ch not in OKCHARS for ch in title):
                kept.append(f"{tree}/{p.name}: {title!r}")
                continue
            rel = f"og/pages/{tree}/{p.stem}.jpg"
            jpg = ROOT / rel
            if nodraw and not jpg.exists():
                continue
            if redraw or not jpg.exists():
                if cards is None:
                    sys.path.insert(0, str(ROOT / "scripts"))
                    import build_beach_cards as cards
                if len(cards.wrap(title, 40, 500)) > 6:
                    kept.append(f"{tree}/{p.name}: too long: {title!r}")
                    continue
                made += 1
                if not check:
                    jpg.parent.mkdir(parents=True, exist_ok=True)
                    jpg.write_bytes(cards.card(key, label, title, "", None, None, kicker=kicker, tagline=TAGLINE))
            page(p, h, f"{SITE}/{rel}")
    smp = ROOT / "sitemap-images.xml"
    sm = smp.read_text(encoding="utf-8")
    blocks = re.findall(r"  <url>.*?</url>", sm, re.S)
    have = {b.split("<loc>")[1].split("</loc>")[0] for b in blocks}
    new = [f"  <url>\n    <loc>{loc}</loc>\n    <image:image>\n      <image:loc>{img}</image:loc>\n    </image:image>\n  </url>"
           for loc, img in entries.items() if loc not in have]
    if new and not check:
        smp.write_text(sm.replace("\n</urlset>", "\n" + "\n".join(new) + "\n</urlset>"), encoding="utf-8")
    for k in kept:
        print("kept the default:", k)
    print(f"{made} cards {'to draw' if check else 'drawn'}, {pages} pages {'to update' if check else 'updated'}, {len(new)} added to sitemap-images.xml ({len(blocks) + len(new)} in all)")


if __name__ == "__main__":
    main()
