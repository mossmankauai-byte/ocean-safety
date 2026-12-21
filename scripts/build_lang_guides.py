#!/usr/bin/env python3
"""Japanese versions of island guides.

    python3 scripts/build_lang_guides.py            # write pages, index, sitemap entries, hreflang pairs
    python3 scripts/build_lang_guides.py --check    # build in memory and run the house rule checks only

Reads scripts/data/guide_content_ja.json. Each entry is a translation of the English guide with the
same slug in scripts/data/guide_content_<island>.json, and is written to /ja/<island>/guide/<slug>.
An index of all of them goes to /ja/guide/. The English guide gets hreflang links to its Japanese
pair. Run this after generate_island_guides.mjs, which rewrites an English guide's head.

The page shell, styles and checks come from build_lang_pages.py. Nothing here calls a beach safe.
"""
import json
import re
import sys

import build_lang_pages as P

ROOT, SITE = P.ROOT, P.SITE
DATA = ROOT / "scripts" / "data" / "guide_content_ja.json"
ISLAND = {"oahu": "オアフ島", "maui": "マウイ島", "kauai": "カウアイ島", "big-island": "ハワイ島"}
APP = {"oahu": "oahu", "maui": "maui", "kauai": "kauai", "big-island": "hawaii"}
INDEX_URL = SITE + "/ja/guide/"
T = {
    "facts": "要点", "before": "出かける前に", "sources": "出典", "index_h1": "ハワイ旅行ガイド（日本語）",
    "index_title": "ハワイ旅行ガイド（日本語）：予約、シュノーケルの注意点、初めての島 | OceanSafe",
    "index_desc": "オアフ島とマウイ島の旅行ガイドを日本語で。ハナウマ湾とダイヤモンドヘッドの予約、ハレアカラの日の出、シュノーケルの注意点、初めての方への要点。公的な情報をもとにしています。",
    "index_lead": "公的機関の情報をもとにしたガイドです。今日の波、風、潮はOceanSafeの地図で確かめてください。",
    "beaches": "ビーチ情報", "guides": "旅行ガイド", "en": "English",
}
EXTRA_CSS = "section p+p{margin-top:8px}section ul{padding-left:20px}section li{margin:4px 0}.src a{font-size:13px;word-break:break-all}"


def url_of(g):
    return f"{SITE}/ja/{g['island']}/guide/{g['slug']}"


def english_file(g):
    return ROOT / g["island"] / "guide" / f"{g['slug']}.html"


def english_url(g):
    return f"{SITE}/{g['island']}/guide/{g['slug']}"


def style(h):
    return h.replace("</style>", EXTRA_CSS + "\n</style>", 1)


def guide_page(g):
    url, en = url_of(g), english_url(g)
    isl = ISLAND[g["island"]]
    alts = [("ja", url), ("en", en), ("x-default", en)]
    parts = [f'<p class="crumb"><a href="{SITE}/ja/">{T["beaches"]}</a> › <a href="{INDEX_URL}">{T["guides"]}</a> › {isl}</p>',
             f"<h1>{P.esc(g['title'])}</h1>", f'<p class="sub">{P.esc(g["intro"])}</p>',
             f'<section><h2>{T["facts"]}</h2><ul>' + "".join(f"<li>{P.esc(x)}</li>" for x in g["keyFacts"]) + "</ul></section>"]
    parts += [f'<section><h2>{P.esc(s["h2"])}</h2>{s["body"]}</section>' for s in g["sections"]]
    parts.append(f'<section class="warn"><h2>{T["before"]}</h2><ul>' + "".join(f"<li>{P.esc(x)}</li>" for x in g["cautions"]) + "</ul></section>")
    parts.append(f'<a class="cta" href="{SITE}/?lang=ja&amp;island={APP[g["island"]]}">{P.esc(P.L["ja"]["cta"])}<small>{P.esc(P.L["ja"]["cta_sub"])}</small></a>')
    parts.append(f'<section class="src"><h2>{T["sources"]}</h2><ul>' + "".join(
        f'<li><a href="{u}" rel="noopener nofollow">{re.sub(r"^https?://", "", u)[:70]}</a></li>' for u in g["sources"]) + "</ul></section>")
    ld = {"@context": "https://schema.org", "@type": "Article", "headline": g["title"], "description": g["desc"], "url": url,
          "inLanguage": "ja", "isPartOf": {"@type": "WebSite", "name": "Ocean Safe", "url": SITE},
          "translationOfWork": {"@type": "Article", "url": en}, "citation": g["sources"]}
    return url, style(P.shell("ja", f"{g['title']} | OceanSafe", g["desc"], url, alts, ld, "\n".join(parts)))


def index_page(guides):
    parts = [f'<p class="crumb"><a href="{SITE}/ja/">{T["beaches"]}</a> › {T["guides"]}</p>',
             f"<h1>{T['index_h1']}</h1>", f'<p class="sub">{T["index_lead"]}</p>']
    for isl in ("oahu", "maui", "kauai", "big-island"):
        rows = [g for g in guides if g["island"] == isl]
        if not rows: continue
        parts.append(f'<section><h2>{ISLAND[isl]}</h2><ul class="list">' + "".join(
            f'<li><a href="{url_of(g)}">{P.esc(g["title"])}</a></li>' for g in rows) + "</ul></section>")
    parts.append(f'<a class="cta" href="{SITE}/?lang=ja">{P.esc(P.L["ja"]["cta"])}<small>{P.esc(P.L["ja"]["cta_sub"])}</small></a>')
    ld = {"@context": "https://schema.org", "@type": "CollectionPage", "name": T["index_h1"], "url": INDEX_URL, "inLanguage": "ja",
          "isPartOf": {"@type": "WebSite", "name": "Ocean Safe", "url": SITE}}
    return INDEX_URL, style(P.shell("ja", T["index_title"], T["index_desc"], INDEX_URL, [("ja", INDEX_URL)], ld, "\n".join(parts)))


def build():
    guides = json.loads(DATA.read_text(encoding="utf-8"))
    out = [(ROOT / "ja" / g["island"] / "guide" / f"{g['slug']}.html",) + guide_page(g) for g in guides]
    out.append((ROOT / "ja" / "guide" / "index.html",) + index_page(guides))
    return guides, out


def check(guides, pages):
    bad = P.check([(u, h) for _, u, h in pages])
    for g in guides:
        if not english_file(g).exists(): bad.append((url_of(g), "no English guide with this slug"))
    built = {str(f.relative_to(ROOT)) for f, _, _ in pages}
    for _, u, h in pages:
        for href in set(re.findall(r'href="(/[^"#?]+)', h.replace(SITE, ""))):
            t = href.strip("/")
            names = (t, t + ".html", t + "/index.html")
            if t and not any(n in built or (ROOT / n).exists() for n in names):
                bad.append((u, f"broken link {href}"))
    return bad


def english_alternates(guides):
    n = 0
    for g in guides:
        f = english_file(g)
        h = f.read_text(encoding="utf-8")
        tags = "".join(f'\n<link rel="alternate" hreflang="{l}" href="{u}"><!-- lang -->'
                       for l, u in (("en", english_url(g)), ("ja", url_of(g)), ("x-default", english_url(g))))
        new = P.ALT_MARK.sub("", h)
        new = re.sub(r'(<link rel="canonical"[^>]*>)', lambda m: m.group(1) + tags, new, count=1)
        if new != h:
            f.write_text(new, encoding="utf-8"); n += 1
    return n


def main():
    guides, pages = build()
    bad = check(guides, pages)
    for u, why in bad: print(f"FAIL {u}: {why}")
    if bad: sys.exit(1)
    if "--check" in sys.argv:
        print(f"ok: {len(pages)} pages pass"); return
    for f, _, h in pages:
        f.parent.mkdir(parents=True, exist_ok=True)
        f.write_text(h, encoding="utf-8")
    added = P.update_sitemap([u for _, u, _ in pages])
    alt = english_alternates(guides)
    print(f"built {len(pages)} pages; {added} new sitemap entries; hreflang added to {alt} English guides")


if __name__ == "__main__":
    main()
