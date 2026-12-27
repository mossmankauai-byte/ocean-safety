#!/usr/bin/env python3
"""Build /maui/today/dangerous-beaches and /oahu/today/dangerous-beaches.

Why: the Kauaʻi and Hawaiʻi Island "dangerous beaches" pages are among the
most searched pages on the site, and Maui and Oʻahu had none. Each page lists
the beaches the app marks as hazard only, with the app's own hazard note, and
then the lifeguarded beaches on the same island as the place to go instead.

Reads netlify/functions/data/beaches.json (the same export the assistant
connector uses). Styling is taken from the Hawaiʻi Island page so the four
pages match. Adds the two URLs to sitemap.xml. Idempotent.

Usage: python3 scripts/build_dangerous_pages.py
"""
import datetime
import html
import json
import pathlib
import re

ROOT = pathlib.Path(__file__).resolve().parent.parent
SITE = "https://oceansafety.app"
ISLANDS = {
    "maui": {"label": "Maui", "on": "on Maui", "sides": ["West Maui", "South Maui", "North Shore", "East/Hāna"]},
    "oahu": {"label": "Oʻahu", "on": "on Oʻahu", "sides": ["North Shore", "Windward", "South Shore", "Leeward"]},
}
# Short forms that stay in capitals when the shouted words in a hazard note are lowered.
KEEP = {"NNW", "NW", "NE", "N", "MLCD", "PFD", "US", "USA", "II", "III", "A", "I"}
e = lambda s: html.escape(s, quote=True)


def calm(text):
    """Hazard notes shout some words in capitals. Lower them, keep short forms, drop dashes."""
    def fix(m):
        w = m.group(0)
        return w if w in KEEP else w.lower()
    text = re.sub(r"\b[A-Z]{2,}\b", fix, text)
    text = text.replace("\u2014", ", ").replace("\u2013", " to ")
    text = re.sub(r"(^|[.:] )([a-z])", lambda m: m.group(1) + m.group(2).upper(), text)
    return text.strip()


def build(island, beaches, css):
    meta = ISLANDS[island]
    label = meta["label"]
    mine = [b for b in beaches if b["island"] == island]
    order = {s: i for i, s in enumerate(meta["sides"])}
    warn = sorted([b for b in mine if b["hazard_only"] and b["hazard"]], key=lambda b: order.get(b["side"], 9))
    guarded = [b for b in mine if b["lifeguard"] != "none" and not b["hazard_only"]]
    unguarded = sum(1 for b in warn if b["lifeguard"] == "none")
    n = len(warn)
    url = f"{SITE}/{island}/today/dangerous-beaches"
    title = f"Most Dangerous Beaches {meta['on']}: {n} to Watch From Shore"
    desc = (f"{n} {label} beaches where the app's record shows strong shorebreak, rip currents or a hard entry. "
            f"{unguarded} have no lifeguard. Each one links to today's conditions, with guarded beaches to pick instead.")
    rows = []
    faq = []
    for b in warn:
        note = calm(b["hazard"])
        rows.append(f'<a class="row warn" href="/{island}/today/{b["id"]}"><div class="nm">{e(b["name"])}, {e(b["side"])}</div>'
                    f'<div class="d">{e(note)}</div></a>')
        faq.append({"@type": "Question", "name": f"Is {b['name']} safe to swim?",
                    "acceptedAnswer": {"@type": "Answer", "text": note}})
    picks = "".join(f'<a class="row" href="/{island}/today/{b["id"]}"><div class="nm">{e(b["name"])}, {e(b["side"])}</div>'
                    f'<div class="d">Lifeguard tower{": " + e(b["lifeguard_hours"]) if b.get("lifeguard_hours") else ""}. '
                    f'Check today\'s conditions before you go.</div></a>' for b in guarded)
    ld = json.dumps({"@context": "https://schema.org", "@type": "FAQPage", "mainEntity": faq}, ensure_ascii=False)
    today = datetime.datetime.now(datetime.timezone(datetime.timedelta(hours=-10))).date().isoformat()    # today in Hawaiʻi, not on the build machine
    page = f"""<!DOCTYPE html><html lang="en"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1.0"><meta name="theme-color" content="#0f4c5c">
<title>{e(title)}</title><meta name="description" content="{e(desc)}"><link rel="canonical" href="{url}">
<link rel="icon" type="image/png" sizes="32x32" href="/icons/favicon-32.png">
<link rel="apple-touch-icon" href="/icons/apple-touch-icon.png"><meta property="og:title" content="{e(title)}"><meta property="og:description" content="{e(desc)}"><meta property="og:url" content="{url}"><meta property="og:image" content="{SITE}/icons/og-image.png"><meta property="og:site_name" content="OceanSafe">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin><link href="https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;600;700&display=swap" rel="stylesheet"><script type="application/ld+json">{ld}</script>
<style>{css}</style><script src="/ph.js" defer></script><link rel="stylesheet" href="/assets/brand.css">
</head>
<body><div class="wrap"><header class="top"><a href="/?island={island}"><img class="logo" src="/icons/logo-128.webp" width="42" height="42" alt=""><span class="brand">OceanSafe<small>{e(label)} Beach Safety</small></span></a></header><nav class="crumb"><a href="/">Home</a> &rsaquo; <a href="/{island}/today/">{e(label)} today</a> &rsaquo; Dangerous beaches</nav><h1>{e(label)}'s most dangerous beaches</h1><p class="intro">These {n} beaches have the strongest shorebreak, rip currents or hardest entries of the {len(mine)} {e(label)} beaches OceanSafe tracks. {unguarded} of them have no lifeguard. The notes are the same ones the live map shows. Tap a beach for today's surf, wind and any National Weather Service alert. When in doubt, pick a guarded beach from the list at the bottom.</p>{''.join(rows)}<h2 style="font-size:18px;color:#0f4c5c;margin:26px 0 10px">Guarded {e(label)} beaches to pick instead</h2><p class="intro">A lifeguard does not make the water calm, and these beaches have rough days too. They are where someone is watching and can tell you what the water is doing today.</p>{picks}<footer><p><strong>OceanSafe</strong> is a free, no-login ocean-safety guide for {e(label)} visitors. Conditions come from Open-Meteo and NOAA. We never certify a beach as safe. This page is informational and not a substitute for official warnings or a lifeguard's judgment. Updated {today}.</p><p style="margin-top:8px"><a href="/{island}/today/">All {e(label)} conditions</a> &middot; <a href="/{island}/beaches/{island}-rip-currents">{e(label)} rip currents</a> &middot; <a href="/{island}/guide/">{e(label)} guides</a> &middot; <a href="/?island={island}">Live map</a></p></footer></div></body></html>
"""
    out = ROOT / island / "today" / "dangerous-beaches.html"
    out.write_text(page, encoding="utf-8")
    return url, n


def main():
    beaches = json.loads((ROOT / "netlify/functions/data/beaches.json").read_text(encoding="utf-8"))["beaches"]
    css = re.search(r"<style>(.*?)</style>", (ROOT / "big-island/today/dangerous-beaches.html").read_text(encoding="utf-8"), re.S).group(1)
    sm_path = ROOT / "sitemap.xml"
    sm = sm_path.read_text(encoding="utf-8")
    today = datetime.datetime.now(datetime.timezone(datetime.timedelta(hours=-10))).date().isoformat()    # today in Hawaiʻi, not on the build machine
    for island in ISLANDS:
        url, n = build(island, beaches, css)
        if f"<loc>{url}</loc>" not in sm:
            sm = sm.replace("</urlset>", f"<url><loc>{url}</loc><lastmod>{today}</lastmod></url>\n</urlset>")
        print(f"wrote {island}/today/dangerous-beaches.html ({n} beaches)")
    sm_path.write_text(sm, encoding="utf-8")


if __name__ == "__main__":
    main()
