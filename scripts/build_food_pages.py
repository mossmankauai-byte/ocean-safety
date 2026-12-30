#!/usr/bin/env python3
"""Food list pages for Maui, Oʻahu and Hawaiʻi Island, at /<island>/food/<slug>.

Why: Kauaʻi's food lists (fish tacos, happy hour, poke) are some of the most
shown pages in search, and the other three islands had none, though the app
holds 55 to 60 food, drink and food truck records for each.

How a page is made
  * Every place comes from data/<island>.js, the same records the live map
    shows (scripts/export_food.mjs reads them).
  * A list is one kind of food, one dish or one side of the island. A list with
    fewer than three places is not built.
  * A dish list (fish tacos, happy hour, garlic shrimp) holds the places whose own
    record names that dish in words the card shows: its type, name, tip or hours.
    A tag alone does not count, and nothing is inferred from the kind of place.
    A place with two records is named once.
  * Pages are lists, not rankings. Places are in the order the map holds them.
  * Review site scores and "verify" notes in a record are dropped, and dashes
    in hours become "to". The build stops if a dash is left on a page.
  * A food record links to its card on the live map (?island=&food=).
  * A place that closed while guides still send people to it is no row. A line under the
    intro says so, with who says it and when (scripts/data/places_closed.json).
  * The hub links the island's other list families (gifts, markets, trails, beach
    lists) when their pages are on disk, so build_gift_pages.py runs before this.

Usage: python3 scripts/build_food_pages.py [--check]
"""
import datetime
import html
import json
import pathlib
import re
import subprocess
import sys

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
from title_fit import fit, pick  # noqa: E402

ROOT = pathlib.Path(__file__).resolve().parent.parent
SITE = "https://oceansafety.app"
# Today in Hawaiʻi. The machines that build these pages keep UTC, where it is already tomorrow after 2 PM Hawaiʻi time.
TODAY = datetime.datetime.now(datetime.timezone(datetime.timedelta(hours=-10))).date().isoformat()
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


def name_of(s):
    """A place name keeps every word. Only its dashes go. clean() took "Star Noodle" for a review score and left it blank."""
    s = re.sub(r"\s*\u2014\s*", ", ", str(s))
    return re.sub(r"\s{2,}", " ", re.sub(r"\s*\u2013\s*", " to ", s)).strip()


def words(p):
    return " ".join([p.get("type", ""), p.get("name", "")] + [t.replace("_", " ") for t in p.get("tags", [])]).lower()


def has(*keys):
    return lambda p: any(k in words(p) for k in keys)


def says(*keys):
    """True when the words on the card name one of these: the type, name, tip or hours. A tag alone does not count,
    because a visitor reading the card would find nothing that says so."""
    def test(p):
        text = " ".join(str(p.get(f, "")) for f in ("type", "name", "tip", "hours")).lower().replace("-", " ")
        return any(k in text for k in keys)
    return test


# One place that the map holds twice, as a restaurant and as a truck or a bar. A dish list names it once.
SAME = {"ft_giovannis": "giovannis_shrimp_kahuku", "monkeypod_kitchen_koolina": "monkeypod_kapolei",
        "ft_gesteshrimp": "geste_shrimp"}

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

# Dish lists. Same four parts, then a line for the top of the page where the fact changes often.
DISHES = [
    ("fish-tacos", "Fish tacos", "serve fish tacos", says("fish taco"), ""),
    ("happy-hour", "Happy hour", "have a happy hour", says("happy hour"),
     "Happy hour times change more often than opening hours, so check on the day."),
    ("garlic-shrimp", "Garlic shrimp", "serve garlic shrimp", lambda p: says("shrimp")(p) and says("garlic", "scampi")(p), ""),
    ("mai-tais", "Mai tais", "serve mai tais", says("mai tai"), ""),
    ("burgers", "Burgers", "serve burgers", says("burger"), ""),
    ("malasadas", "Malasadas", "sell malasadas", says("malasada"), ""),
    ("pizza", "Pizza", "serve pizza", says("pizza"), ""),
    ("loco-moco", "Loco moco", "serve loco moco", says("loco moco"), ""),
    ("saimin-and-noodles", "Saimin and noodles", "serve saimin, dry mein, ramen or other noodles", says("saimin", "dry mein", "ramen", "noodle"), ""),
]


KITCHEN = re.compile(r"\b(?:american|bbq|chinese|filipino|hawaiian|italian|japanese|korean|mexican|thai|venezuelan|vietnamese)\b")


def slugify(s):
    s = s.lower().replace("ʻ", "").replace("ā", "a").replace("ī", "i").replace("ū", "u").replace("ō", "o").replace("ē", "e")
    return re.sub(r"[^a-z0-9]+", "-", s).strip("-")


def kind(p):
    """What a place is, from its record, with the capitals that many records leave out: hawaiian / seafood is Hawaiian / seafood."""
    return KITCHEN.sub(lambda m: "BBQ" if m[0] == "bbq" else m[0].capitalize(), clean(p.get("type", "")))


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
                rows.append(dict(p, _kind=kind, name=name_of(p["name"])))
        out[k] = rows
    return out


SHUT = json.loads((ROOT / "scripts/data/places_closed.json").read_text(encoding="utf-8"))


def shut_line(k, stem):
    """What this list says about the places that would be on it if they were open. `stem` is the list's address without the island."""
    said = [x["line"] for x in SHUT.get(k, []) if any(stem == s or stem.startswith(s + "-") for s in x["lists"])]
    return f'<p class="intro">{e(" ".join(said))}</p>\n' if said else ""


def side_list(k, side):
    """The address of the list of every place to eat on one side of an island."""
    lab = slugify(ISLANDS[k].get("short", ISLANDS[k]["label"]))
    return f"where-to-eat-{slugify(side)}" + ("" if lab in slugify(side) else f"-{lab}")


def lists_for(k, rows):
    lab = ISLANDS[k].get("short", ISLANDS[k]["label"])
    out = []
    for stem, head, what, test in KINDS:
        got = [p for p in rows if test(p)]
        if len(got) >= 3:
            out.append(dict(slug=f"{stem}-{slugify(lab)}", h1=f"{head} on {lab if k != 'hawaii' else 'the Big Island'}", what=what, rows=got))
    for stem, head, what, test, note in DISHES:
        got = [p for p in rows if test(p)]
        ids = {p["id"] for p in got}
        got = [p for p in got if SAME.get(p["id"]) not in ids]
        if len(got) >= 3:
            out.append(dict(slug=f"{stem}-{slugify(lab)}", h1=f"{head} on {lab if k != 'hawaii' else 'the Big Island'}", what=what, rows=got, note=note, dish=True))
    for side in dict.fromkeys(p["r"] for p in rows):
        got = [p for p in rows if p["r"] == side]
        if len(got) >= 3:
            where = side if any(w in side for w in ("Maui", "Honolulu", "Kona", "Kohala", "Kaʻū", "Hilo", "Hāna")) else f"{side}, {lab}"
            out.append(dict(slug=side_list(k, side), h1=f"Where to eat: {where}",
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
<title>{html.escape(fit(f"{title} | OceanSafe"), quote=False)}</title>
<meta name="description" content="{e(desc)}">
<link rel="canonical" href="{url}">
<link rel="icon" type="image/png" sizes="32x32" href="/icons/favicon-32.png">
<link rel="apple-touch-icon" href="/icons/apple-touch-icon.png">
<meta property="og:type" content="article">
<meta property="og:title" content="{e(title)}">
<meta property="og:description" content="{e(desc)}">
<meta property="og:url" content="{url}">
<meta property="og:image" content="{SITE}/icons/og-image.png">
<meta property="og:site_name" content="OceanSafe">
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
<header class="top"><a href="/?island={k}"><img class="logo" src="/icons/logo-128.webp" width="42" height="42" alt=""><span class="brand">OceanSafe<small>{e(isl['label'])} Visitor Guide</small></span></a></header>
<nav class="crumb">{crumb}</nav>
{body}
<footer><p><strong>OceanSafe</strong> is a free, no-login {e(isl['label'])} visitor guide. These lists come from the places on our map. They are lists, not rankings. Hours and menus change, so check with the place before you drive.</p>
<p style="margin-top:8px"><a href="/{isl['path']}/today/">Beach conditions</a> &middot; <a href="/{isl['path']}/food/">{e(isl['label'])} food lists</a> &middot; <a href="/{isl['path']}/guide/">{e(isl['label'])} guides</a> &middot; <a href="/?island={k}">App</a></p></footer>
</div>
</body>
</html>
"""


def card(k, p):
    meta = " · ".join(x for x in (kind(p), p.get("r", ""), p.get("price", "")) if x)
    links = [f'<a href="/?island={k}&amp;food={e(p["id"])}">Open on the live map</a>']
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
    lead = (", ".join(names[:4]) + (" and more" if n > 4 else "")).rstrip(".")   # "Aloha Beer Co." ends in its own period
    desc = f"{lead}. {n} places on the OceanSafe map that {lst['what']}, with hours, price band and a link for each."
    if len(desc) > 160:
        some = lambda k: (", ".join(names[:k]) + (" and more" if n > k else "")).rstrip(".")   # noqa: E731
        desc = pick(*(f"{some(k)}. {n} places that {lst['what']}, with {x}." for k in (4, 3, 2, 1) for x in ("hours, price band and a link for each", "hours and price band for each")),
                    *(f"{some(k)}. {n} places, with hours and price band for each." for k in (2, 1)))
    intro = (f"These {n} places on the OceanSafe map {lst['what']}. It is a list, not a ranking, in no special order. "
             f"Hours come from our map and can change, so call or check the website first."
             + (f" {lst['note']}" if lst.get("note") else ""))
    more = "".join(f'<a class="chip" href="/{isl["path"]}/food/{o["slug"]}">{e(o["h1"])}</a>' for o in others if o["slug"] != lst["slug"])
    body = (f'<h1>{e(lst["h1"])}</h1>\n<p class="intro">{e(intro)}</p>\n' + shut_line(k, lst["slug"]) + "\n".join(card(k, p) for p in lst["rows"])
            + f'\n<a class="cta" href="/?island={k}">See beach conditions today on the OceanSafe map →<small>Food, beaches and today\'s ocean conditions for {e(lab)}, free and no signup</small></a>'
            + f'\n<div class="crosslinks"><div class="lbl">More {e(lab)} food lists</div><div class="chips">{more}</div></div>')
    items = []
    for i, p in enumerate(lst["rows"], 1):
        it = {"@type": "FoodEstablishment", "name": p["name"], "priceRange": p.get("price") or None,
              "telephone": p.get("phone") or None, "url": p.get("website") if str(p.get("website", "")).startswith("https://") else None,
              "geo": {"@type": "GeoCoordinates", "latitude": p["lat"], "longitude": p["lon"]}}
        items.append({"@type": "ListItem", "position": i, "item": {a: b for a, b in it.items() if b}})
    ld = json.dumps({"@context": "https://schema.org", "@graph": [
        {"@type": "WebPage", "name": title, "url": url, "dateModified": TODAY, "isPartOf": {"@type": "WebSite", "name": "OceanSafe", "url": SITE + "/"}},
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
    desc = f"{total} {lab} places to eat and drink from the OceanSafe map, in {len(lists)} lists: poke, plate lunch, breakfast, food trucks, coffee and each side of the island."
    rows = "".join(f'<a class="row" href="/{isl["path"]}/food/{l["slug"]}"><span class="nm">{e(l["h1"])} ({len(l["rows"])})</span><span class="ar">→</span></a>' for l in lists)
    # The other list families of this island, when they have been built (build_gift_pages.py runs first).
    short = "the Big Island" if k == "hawaii" else lab
    more = "".join(f'<a class="chip" href="{href}">{e(label)}</a>' for rel, href, label in (
        (f"things-to-do/gifts-and-souvenirs-{slugify(isl.get('short', lab))}.html", f"/{isl['path']}/things-to-do/gifts-and-souvenirs-{slugify(isl.get('short', lab))}", f"Gifts and souvenirs from {short}"),
        ("markets/index.html", f"/{isl['path']}/markets/", f"{lab} farmers markets"),
        ("trails/index.html", f"/{isl['path']}/trails/", f"{lab} trails"),
        ("best/index.html", f"/{isl['path']}/best/", f"{lab} beach lists"),
    ) if (ROOT / isl["path"] / rel).is_file())
    body = (f'<h1>Where to eat on {e(lab)}</h1>\n<p class="intro">{e(desc)} They are lists, not rankings.</p>\n{rows}'
            f'\n<a class="cta" href="/?island={k}">See beach conditions today on the OceanSafe map →<small>Every place on these lists is on the map</small></a>'
            + (f'\n<div class="crosslinks"><div class="lbl">More {e(lab)} lists</div><div class="chips">{more}</div></div>' if more else ""))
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
