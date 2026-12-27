#!/usr/bin/env python3
"""Gift shop and gallery lists for Maui, Oʻahu and Hawaiʻi Island,
at /<island>/things-to-do/gifts-and-souvenirs-<island>.

Why: Kauaʻi's gifts list is one of its most shown list pages in search
("gifts from kauai"), and the other three islands had none, though the map
holds 11 to 13 shop and gallery records for each.

How a page is made
  * Every shop comes from data/<island>.js (local_crafts), the records behind
    the Shopping tab of the live map. scripts/export_food.mjs reads them.
  * The page is a list, not a ranking, in the order the map holds the shops.
  * Record text goes through the food builder's clean(): review scores and
    editor notes are dropped. A sentence that ranks a shop in our own voice, or
    that was only true on the day it was written, is dropped too (SKIP). A
    named award or a quoted source stays.
  * A list with fewer than three shops is not built.
  * Kauaʻi keeps its hand written list under /best/.

Usage: python3 scripts/build_gift_pages.py [--check]
"""
import json
import pathlib
import re
import subprocess
import sys

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
import build_today_pages as T  # noqa: E402
import build_food_pages as F  # noqa: E402
from title_fit import fit  # noqa: E402

ROOT, SITE, TODAY, e = F.ROOT, F.SITE, F.TODAY, F.e
ISLANDS = F.ISLANDS
SKIP = re.compile(r"\bone of the best\b|\bvoted\b|\bpick\b|\bmust[- ](?:stop|see|visit|try|do)\b|remain in the closed|% recommend", re.I)
FOOT_OLD = "Hours and menus change, so check with the place before you drive."
FOOT_NEW = "Hours change, so check with the shop before you drive."


def tip_of(p):
    """The record's own description, without our rankings or dated asides."""
    parts = [s for s in re.split(r"(?<=[.!?])\s+(?=[A-Z'\"])", str(p.get("tip", ""))) if not SKIP.search(s)]
    return F.clean(" ".join(parts))


def load():
    raw = json.loads(subprocess.check_output(["node", str(ROOT / "scripts/export_food.mjs")]))
    out = {}
    for k, v in raw.items():
        seen, rows = set(), []
        for p in v.get("crafts", []):
            if p["id"] in seen or not p.get("name"):
                continue
            seen.add(p["id"])
            rows.append(dict(p, name=F.name_of(p["name"])))
        out[k] = rows
    return out


def exists(rel):
    return (ROOT / rel).is_file() or (ROOT / rel / "index.html").is_file()


def slug_of(k):
    return f"gifts-and-souvenirs-{F.slugify(ISLANDS[k].get('short', ISLANDS[k]['label']))}"


def card(p):
    meta = " · ".join(x for x in (F.clean(p.get("type", "")), p.get("r", "")) if x)
    links = []
    if str(p.get("website", "")).startswith("https://"):
        links.append(f'<a href="{e(p["website"])}" target="_blank" rel="noopener nofollow">Website</a>')
    if p.get("phone"):
        links.append(e(p["phone"]))
    hours = F.clean(p.get("hours", ""))
    return (f'<div class="pl"><h2>{e(p["name"])}</h2><p class="m">{e(meta)}</p><p>{e(tip_of(p))}</p>'
            + (f'<p class="m">Hours on our map: {e(hours)}</p>' if hours else "")
            + f'<p class="a">{"".join(links)}</p></div>')


def page(k, rows):
    isl = ISLANDS[k]
    lab, path = isl["label"], isl["path"]
    short = "the Big Island" if k == "hawaii" else lab
    n = len(rows)
    url = f"{SITE}/{path}/things-to-do/{slug_of(k)}"
    h1 = f"Gifts and souvenirs from {short}"
    title = f"Gifts and Souvenirs From {short}: {n} Shops and Galleries"
    names = [p["name"] for p in rows]
    for show in (4, 3, 2):
        lead = (", ".join(names[:show]) + (" and more" if n > show else "")).rstrip(".")
        desc = f"{lead}. {n} shops and galleries on the OceanSafe map for {lab}, with what each one sells, hours and a phone number."
        if len(desc) <= 200:
            break
    sides = {}
    for p in rows:
        sides[p.get("r", "")] = sides.get(p.get("r", ""), 0) + 1
    by_side = ", ".join(f"{s} {c}" for s, c in sides.items() if s)
    intro = (f"These {n} shops and galleries are on the OceanSafe map for {lab}. It is a list, not a ranking, in no special order. "
             f"By side of the island: {by_side}. Hours come from our map and can change, so call or check the website before you drive.")
    more = ""
    for rel, label in ((f"{path}/food", f"Where to eat on {lab}"), (f"{path}/markets", f"{lab} farmers markets"),
                       (f"{path}/trails", f"{lab} trails"), (f"{path}/activities", f"{lab} activities")):
        if exists(rel):
            more += f'<a class="chip" href="/{rel}/">{e(label)}</a>'
    s = F.slugify(isl.get("short", lab))
    for stem, label in ((f"free-things-to-do-{s}", f"Free things to do on {short}"), (f"things-to-do-{s}-with-kids", f"Things to do on {short} with kids"),
                        (f"things-to-do-{s}-when-it-rains", f"Things to do on {short} when it rains")):
        if exists(f"{path}/things-to-do/{stem}.html"):
            more += f'<a class="chip" href="/{path}/things-to-do/{stem}">{e(label)}</a>'
    body = (f'<h1>{e(h1)}</h1>\n<p class="intro">{e(intro)}</p>\n' + F.shut_line(k, slug_of(k)) + "\n".join(card(p) for p in rows)
            + f'\n<a class="cta" href="/?island={k}">See beach conditions today on the OceanSafe map →<small>Shops, food, beaches and today\'s ocean conditions for {e(lab)}, free and no signup</small></a>'
            + f'\n<div class="crosslinks"><div class="lbl">More for {e(short)}</div><div class="chips">{more}<a class="chip" href="/{path}/today/">{e(lab)} beach conditions today</a></div></div>')
    items = []
    for i, p in enumerate(rows, 1):
        it = {"@type": "Store", "name": p["name"], "telephone": p.get("phone") or None,
              "url": p.get("website") if str(p.get("website", "")).startswith("https://") else None,
              "geo": {"@type": "GeoCoordinates", "latitude": p["lat"], "longitude": p["lon"]}}
        items.append({"@type": "ListItem", "position": i, "item": {a: b for a, b in it.items() if b}})
    ld = json.dumps({"@context": "https://schema.org", "@graph": [
        {"@type": "WebPage", "name": fit(title), "url": url, "dateModified": TODAY, "isPartOf": {"@type": "WebSite", "name": "OceanSafe", "url": SITE + "/"}},
        {"@type": "BreadcrumbList", "itemListElement": [
            {"@type": "ListItem", "position": 1, "name": "Home", "item": SITE + "/"},
            {"@type": "ListItem", "position": 2, "name": h1, "item": url}]},
        {"@type": "ItemList", "name": h1, "numberOfItems": n, "itemListElement": items}]}, ensure_ascii=False)
    crumb = f'<a href="/?island={k}">Home</a> &rsaquo; {e(h1)}'
    return f"{path}/things-to-do/{slug_of(k)}.html", url, F.shell(k, title, desc, url, crumb, body, ld).replace(FOOT_OLD, FOOT_NEW)


def build():
    F.CSS = re.search(r"<style>([\s\S]*?)</style>", (ROOT / "scripts/data/guide_template_kauai.html").read_text(encoding="utf-8")).group(1)
    out = []
    for k, rows in load().items():
        if len(rows) >= 3:
            out.append(page(k, rows))
    return out


def main():
    check = "--check" in sys.argv
    pages = build()
    sm_path = ROOT / "sitemap.xml"
    sm = sm_path.read_text(encoding="utf-8")
    for rel, url, pg in pages:
        T.check(rel, pg)
        if not check:
            p = ROOT / rel
            p.parent.mkdir(parents=True, exist_ok=True)
            T.write_page(p, pg)
            if f"<loc>{url}</loc>" not in sm:
                sm = sm.replace("</urlset>", f"<url><loc>{url}</loc><lastmod>{TODAY}</lastmod></url>\n</urlset>")
    if not check:
        sm_path.write_text(sm, encoding="utf-8")
    print(f"{len(pages)} gift list pages {'checked' if check else 'written'}")


if __name__ == "__main__":
    main()
