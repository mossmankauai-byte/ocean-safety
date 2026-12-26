#!/usr/bin/env python3
"""The default share picture, icons/og-image.png: the name, what the map holds, and the four islands.

Pages without a picture of their own use it, the home page included. The old one said "Ocean" and "Safe" as two
words, "Kauaʻi Beach Guide" and a netlify.app address. Same card style as og/beaches (build_beach_cards.py), and
the same State ahupuaʻa boundary layer for the island shapes.

Usage: python3 scripts/build_share_picture.py
"""
import math

from PIL import Image, ImageDraw

from build_beach_cards import CREAM, GOLD, INK, LINE, ROOT, TEAL, W, H, draw_text, island

OUT = ROOT / "icons/og-image.png"
# left, top, right, bottom of each island on the 1200 by 630 card, at one scale and in their real order
SPOTS = {"kauai": (590, 96), "oahu": (742, 170), "maui": (905, 262), "hawaii": (985, 372)}
PX_PER_KM = 1.42


def main():
    S = 2
    img = Image.new("RGB", (W * S, H * S), CREAM)
    d = ImageDraw.Draw(img)
    for key, (left, top) in SPOTS.items():
        rings, (x0, x1, y0, y1) = island(key)
        ky = 111.0 * PX_PER_KM * S
        kx = ky * math.cos(math.radians((y0 + y1) / 2))
        P = lambda p: (left * S + (p[0] - x0) * kx, top * S + (y1 - p[1]) * ky)
        for r in rings:
            d.polygon([P(p) for p in r], fill=TEAL, outline=LINE)
    logo = Image.open(ROOT / "icons/pwa-512.png").convert("RGBA").resize((104 * S, 104 * S), Image.LANCZOS)
    img.paste(logo, (64 * S, 66 * S), logo)
    T = lambda xy, text, size, fill: draw_text(d, (xy[0] * S, xy[1] * S), text, size * S, fill)
    T((64, 200), "OceanSafe", 92, INK)
    T((64, 322), "One live map of Hawaiʻi", 40, TEAL)
    T((64, 396), "Beaches, surf and lifeguards", 28, (60, 70, 70))
    T((64, 436), "Trails, markets, food and culture", 28, (60, 70, 70))
    T((64, 536), "oceansafety.app", 32, TEAL)
    d.rectangle((64 * S, 512 * S, 184 * S, 516 * S), fill=GOLD)
    img = img.resize((W, H), Image.LANCZOS).quantize(128, dither=Image.Dither.NONE)
    img.save(OUT, optimize=True)
    print(OUT.relative_to(ROOT), OUT.stat().st_size)


if __name__ == "__main__":
    main()
