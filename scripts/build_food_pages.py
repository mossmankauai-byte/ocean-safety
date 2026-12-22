#!/usr/bin/env python3
"""Food list pages for Maui, Oʻahu and Hawaiʻi Island, at /<island>/food/<slug>.

Why: Kauaʻi's food lists (fish tacos, happy hour, poke) are some of the most
shown pages in search, and the other three islands had none, though the app
holds 55 to 60 food, drink and food truck records for each.

How a page is made
  * Every place comes from data/<island>.js, the same records the live map
    shows (scripts/export_food.mjs reads them).
  * A list is one kind of food or one side of the island. A list with fewer
    than three places is not built.
  * Pages are lists, not rankings. Places are in the order the map holds them.
  * Review site scores and "verify" notes in a record are dropped, and dashes
    in hours become "to". The build stops if a dash is left on a page.
  * A food record links to its card on the live map (?island=&food=).

Usage: python3 scripts/build_food_pages.py [--check]
"""
import datetime
import html
import json
import pathlib
import re
import subprocess
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
SITE = "https://oceansafety.app"
TODAY = datetime.date.today().isoformat()
ISLANDS = {
    "maui": dict(label="Maui", path="maui"),
    "oahu": dict(label="Oʻahu", path="oahu"),
    "hawaii": dict(label="Hawaiʻi Island", path="big-island", short="Big Island"),
}
e = lambda s: html.escape(str(s), quote=True)
NOISE = re.compile(r"yelp|tripadvisor|google|\breviews?\b|\brating|\brated\b|best[- ]rated|\bstars?\b|verify|\bpanel\b|conflict|still shows", re.I)


def clean(s):
    """Drop review scores and editor notes, and take the dashes out."""
    s = re.sub(r"\(([^()]*)\)", lambda m: "" if NOISE.search(m.group(1)) else m.group(0), str(s))
    parts = [p for p in re.split(r"(?<=[.!?;])\s+", s) if not NOISE.search(p)]
    s = " ".join(parts).strip().rstrip(";")
    s = re.sub(r"\s*\u2014\s*", ", ", s)      # an aside becomes a comma
    s = re.sub(r"\s*\u2013\s*", " to ", s)    # 11am to 9pm, Tue to Sat
    return re.sub(r"\s{2,}", " ", s).strip()


def words(p):
    return " ".join([p.get("type", ""), p.get("name", "")] + [t.replace("_", " ") for t in p.get("tags", [])]).lower()


def has(*keys):
    return lambda p: any(k in words(p) for k in keys)


# slug stem, heading, what the list is, test
KINDS = [
    ("poke", "Poke", "serve poke", has("poke")),
    ("plate-lunch", "Plate lunch and local food", "serve plate lunch or other local style food", has("plate lunch", "local grindz", "okazuya", "loco moco", "hawaiian", "saimin")),
    ("breakfast-and-brunch", "Breakfast and brunch", "serve breakfast or brunch", has("breakfast", "brunch")),
    ("shave-ice-and-sweets", "Shave ice, malasadas and bakeries", "are shave ice stands, bakeries or dessert stops", has("shave ice", "dessert", "malasada", "bakery", "pie")),
    ("seafood", "Seafood and fresh fish", "serve seafood or fresh fish", has("seafood", "fish")),
    ("food-trucks", "Food trucks", "are food trucks", lambda p: p["_kind"] == "truck"),
    ("coffee", "Coffee", "are coffee shops, roasters or coffee farms", has("coffee")),
    ("breweries-and-bars", "Breweries, bars and tasting rooms", "are breweries, bars, wineries or tasting rooms",
     lambda p: p["_kind"] == "drink" and has("brew", "beer", "cocktail", " bar", "winery", "wine", "mai tai", "distill", "taproom")(p)),
    ("cheap-eats", "Cheap eats", "are marked $ on the map, the lowest price band", lambda p: p.get("price") == "$" and p["_kind"] != "drink"),
    ("oceanfront-and-sunset-dining", "Oceanfront and sunset dining", "sit on the water or are known for sunset", has("oceanfront", "sunset")),
    ("dinner-and-date-night", "Dinner and date night", "are sit down dinner places, many taking reservations", has("fine dining", "date night", "chef", "reservations required", "special occasion", "steakhouse")),
]


def slugify(s):
    s = s.lower().replace("ʻ", "").replace("ā", "a").replace("ī", "i").replace("ū", "u").replace("ō", "o").replace("ē", "e")
    return re.sub(r"[^a-z0-9]+", "-", s).strip("-")


def load():
    raw = json.loads(subprocess.check_output(["node", str(ROOT / "scripts/export_food.mjs")]))
    out = {}
    for k, v in raw.items():
        seen, rows = set(), []
        for kind, key in (("food", "foods"), ("truck", "trucks"), ("drink", "drinks")):
            for p in v[key]:
                if p["id"] in seen or not p.get("name"):
                    continue
                seen.add(p["id"])
                rows.append(dict(p, _kind=kind, name=clean(p["name"])))
        out[k] = rows
    return out


def lists_for(k, rows):
    lab = ISLANDS[k].get("short", ISLANDS[k]["label"])
    out = []
    for stem, head, what, test in KINDS:
        got = [p for p in rows if test(p)]
        if len(got) >= 3:
            out.append(dict(slug=f"{stem}-{slugify(lab)}", h1=f"{head} on {lab if k != 'hawaii' else 'the Big Island'}", what=what, rows=got))
    for side in dict.fromkeys(p["r"] for p in rows):
        got = [p for p in rows if p["r"] == side]
        if len(got) >= 3:
            where = side if any(w in side for w in ("Maui", "Honolulu", "Kona", "Kohala", "Kaʻū", "Hilo", "Hāna")) else f"{side}, {lab}"
            tail = "" if slugify(lab) in slugify(side) else f"-{slugify(lab)}"
            out.append(dict(slug=f"where-to-eat-{slugify(side)}{tail}", h1=f"Where to eat: {where}",
                            what=f"are in {side} on the map", rows=got))
    return out


CSS = None


def shell(k, title, desc, url, crumb, body, ld):
    isl = ISLANDS[k]
    return f"""<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<meta name="theme-color" content="#0f4c5c">
<title>{e(title)} | Ocean Safe</title>
<meta name="description" content="{e(desc)}">
<link rel="canonical" href="{url}">
<link rel="icon" type="image/png" sizes="32x32" href="/icons/favicon-32.png">
<link rel="apple-touch-icon" href="/icons/apple-touch-icon.png">
<meta property="og:type" content="article">
<meta property="og:title" content="{e(title)}">
<meta property="og:description" content="{e(desc)}">
<meta property="og:url" content="{url}">
<meta property="og:image" content="{SITE}/icons/og-image.png">
<meta property="og:site_name" content="Ocean Safe">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;600;700&display=swap" rel="stylesheet">
<script type="application/ld+json">{ld}</script>
<style>{CSS}
.pl{{background:#fff;border:1px solid #e5e7eb;border-radius:12px;padding:14px 16px;margin:0 0 10px}}
.pl h2{{font-size:16px;margin:0 0 2px;color:#0f4c5c}}.pl .m{{font-size:13px;color:#6b7280;margin:0 0 6px}}
.pl p{{font-size:14.5px;margin:0 0 6px}}.pl .a{{font-size:13.5px}}.pl .a a{{margin-right:12px}}
.row{{display:flex;justify-content:space-between;align-items:center;background:#fff;border:1px solid #e5e7eb;border-radius:12px;padding:12px 14px;margin-bottom:8px;text-decoration:none}}
.row .nm{{font-size:14.5px;font-weight:600;color:#1c1c1c}}.row .ar{{color:#0f4c5c}}</style>
<script src="/ph.js" defer></script>
<link rel="stylesheet" href="/assets/brand.css">
</head>
<body>
<div class="wrap">
<header class="top"><a href="/?island={k}"><img class="logo" src="/icons/logo-128.webp" width="42" height="42" alt=""><span class="brand">Ocean Safe<small>{e(isl['label'])} Visitor Guide</small></span></a></header>
<nav class="crumb">{crumb}</nav>
{body}
<footer><p><strong>Ocean Safe</strong> is a free, no-login {e(isl['label'])} visitor guide. These lists come from the places on our map. They are lists, not rankings. Hours and menus change, so check with the place before you drive.</p>
<p style="margin-top:8px"><a href="/{isl['path']}/today/">Beach conditions</a> &middot; <a href="/{isl['path']}/food/">{e(isl['label'])} food lists</a> &middot; <a href="/{isl['path']}/guide/">{e(isl['label'])} guides</a> &middot; <a href="/?island={k}">App</a></p></footer>
</div>
</body>
</html>
"""


def card(k, p):
    meta = " · ".join(x for x in (clean(p.get("type", "")), p.get("r", ""), p.get("price", "")) if x)
    links = []
    if p["_kind"] == "food":
        links.append(f'<a href="/?island={k}&amp;food={e(p["id"])}">Open on the live map</a>')
    if str(p.get("website", "")).startswith("https://"):
        links.append(f'<a href="{e(p["website"])}" target="_blank" rel="noopener nofollow">Website</a>')
    if p.get("phone"):
        links.append(e(p["phone"]))
    hours = clean(p.get("hours", ""))
    return (f'<div class="pl"><h2>{e(p["name"])}</h2><p class="m">{e(meta)}</p><p>{e(clean(p.get("tip", "")))}</p>'
            + (f'<p class="m">Hours on our map: {e(hours)}</p>' if hours else "")
            + f'<p class="a">{"".join(links)}</p></div>')


def page(k, lst, others):
    isl = ISLANDS[k]
    lab = isl["label"]
    n = len(lst["rows"])
    url = f"{SITE}/{isl['path']}/food/{lst['slug']}"
    names = [p["name"] for p in lst["rows"]]
    title = f"{lst['h1']}: {n} Places, Hours and Prices"
    desc = f"{', '.join(names[:4])}{' and more' if n > 4 else ''}. {n} places on the Ocean Safe map that {lst['what']}, with hours, price band and a link for each."
    if len(desc) > 200:
        desc = f"{', '.join(names[:3])} and more. {n} places that {lst['what']}, with hours and price band for each."
    intro = (f"These {n} places on the Ocean Safe map {lst['what']}. It is a list, not a ranking, in no special order. "
             f"Hours come from our map and can change, so call or check the website first.")
    more = "".join(f'<a class="chip" href="/{isl["path"]}/food/{o["slug"]}">{e(o["h1"])}</a>' for o in others if o["slug"] != lst["slug"])
    body = (f'<h1>{e(lst["h1"])}</h1>\n<p class="intro">{e(intro)}</p>\n' + "\n".join(card(k, p) for p in lst["rows"])
            + f'\n<a class="cta" href="/?island={k}">See beach conditions today on the Ocean Safe map →<small>Food, beaches and today\'s ocean conditions for {e(lab)}, free and no signup</small></a>'
            + f'\n<div class="crosslinks"><div class="lbl">More {e(lab)} food lists</div><div class="chips">{more}</div></div>')
    items = []
    for i, p in enumerate(lst["rows"], 1):
        it = {"@type": "FoodEstablishment", "name": p["name"], "priceRange": p.get("price") or None,
              "telephone": p.get("phone") or None, "url": p.get("website") if str(p.get("website", "")).startswith("https://") else None,
              "geo": {"@type": "GeoCoordinates", "latitude": p["lat"], "longitude": p["lon"]}}
        items.append({"@type": "ListItem", "position": i, "item": {a: b for a, b in it.items() if b}})
    ld = json.dumps({"@context": "https://schema.org", "@graph": [
        {"@type": "WebPage", "name": title, "url": url, "dateModified": TODAY, "isPartOf": {"@type": "WebSite", "name": "Ocean Safe", "url": SITE + "/"}},
        {"@type": "BreadcrumbList", "itemListElement": [
            {"@type": "ListItem", "position": 1, "name": "Home", "item": SITE + "/"},
            {"@type": "ListItem", "position": 2, "name": f"{lab} food", "item": f"{SITE}/{isl['path']}/food/"},
            {"@type": "ListItem", "position": 3, "name": lst["h1"], "item": url}]},
        {"@type": "ItemList", "name": lst["h1"], "numberOfItems": n, "itemListElement": items}]}, ensure_ascii=False)
    crumb = f'<a href="/?island={k}">Home</a> &rsaquo; <a href="/{isl["path"]}/food/">{e(lab)} food</a> &rsaquo; {e(lst["h1"])}'
    return url, shell(k, title, desc, url, crumb, body, ld)


def hub(k, lists, total):
    isl = ISLANDS[k]
    lab = isl["label"]
    url = f"{SITE}/{isl['path']}/food/"
    title = f"Where to Eat on {lab}: {len(lists)} Food Lists by Kind and by Side"
    desc = f"{total} {lab} places to eat and drink from the Ocean Safe map, sorted into {len(lists)} lists: poke, plate lunch, breakfast, food trucks, coffee and each side of the island."
    rows = "".join(f'<a class="row" href="/{isl["path"]}/food/{l["slug"]}"><span class="nm">{e(l["h1"])} ({len(l["rows"])})</span><span class="ar">→</span></a>' for l in lists)
    body = (f'<h1>Where to eat on {e(lab)}</h1>\n<p class="intro">{e(desc)} They are lists, not rankings.</p>\n{rows}'
            f'\n<a class="cta" href="/?island={k}">See beach conditions today on the Ocean Safe map →<small>Every place on these lists is on the map</small></a>')
    ld = json.dumps({"@context": "https://schema.org", "@type": "CollectionPage", "name": title, "url": url, "dateModified": TODAY}, ensure_ascii=False)
    return url, shell(k, title, desc, url, f'<a href="/?island={k}">Home</a> &rsaquo; {e(lab)} food', body, ld)


def main():
    global CSS
    check = "--check" in sys.argv
    CSS = re.search(r"<style>([\s\S]*?)</style>", (ROOT / "scripts/data/guide_template_kauai.html").read_text(encoding="utf-8")).group(1)
    data = load()
    sm_path = ROOT / "sitemap.xml"
    sm = sm_path.read_text(encoding="utf-8")
    count = 0
    for k, rows in data.items():
        lists = lists_for(k, rows)
        out = [(f"{ISLANDS[k]['path']}/food/index.html",) + hub(k, lists, len(rows))]
        for lst in lists:
            url, pg = page(k, lst, lists)
            out.append((f"{ISLANDS[k]['path']}/food/{lst['slug']}.html", url, pg))
        for rel, url, pg in out:
            if "\u2014" in pg or "\u2013" in pg:
                sys.exit(f"{rel}: a dash is left on the page")
            if not check:
                p = ROOT / rel
                p.parent.mkdir(parents=True, exist_ok=True)
                p.write_text(pg, encoding="utf-8")
                if f"<loc>{url}</loc>" not in sm:
                    sm = sm.replace("</urlset>", f"<url><loc>{url}</loc><lastmod>{TODAY}</lastmod></url>\n</urlset>")
            count += 1
        print(f"{k}: {len(lists)} lists from {len(rows)} places")
    if not check:
        sm_path.write_text(sm, encoding="utf-8")
    print(f"{count} pages {'checked' if check else 'written'}")


if __name__ == "__main__":
    main()
