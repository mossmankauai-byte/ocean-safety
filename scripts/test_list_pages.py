#!/usr/bin/env python3
"""Checks for the lists by one dish, one kind of shop or one trail fact.

Builds every list in memory from today's records and reads the result, then
checks that each one is on disk, in the sitemap and linked from its hub.

Run: python3 scripts/test_list_pages.py
"""
import html
import json
import pathlib
import re
import sys

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
import build_today_pages as T  # noqa: E402
import build_food_pages as F  # noqa: E402
import build_gift_pages as G  # noqa: E402
import build_trail_pages as TR  # noqa: E402

ROOT = F.ROOT
ONE = re.compile(r"(?<![\d.])1 miles\b|(?<![\d.])(?<!to )1 hours\b")   # "1.1 miles" and "0.5 to 1 hours" are right
# What a card on each dish list has to say, in its type, name, tip or hours. Every group needs one of its words.
CARD_SAYS = {
    "fish-tacos": [("fish taco",)], "happy-hour": [("happy hour",)], "garlic-shrimp": [("shrimp",), ("garlic", "scampi")],
    "mai-tais": [("mai tai",)], "burgers": [("burger",)], "malasadas": [("malasada",)], "pizza": [("pizza",)],
    "loco-moco": [("loco moco",)], "saimin-and-noodles": [("saimin", "dry mein", "ramen", "noodle")],
}
EMPTY = re.compile(r"<a\b[^>]*>\s*</a>|<h2>\s*</h2>")
FAILS = []
RAN = 0


def ok(cond, msg):
    global RAN
    RAN += 1
    if not cond:
        FAILS.append(msg)


def text_of(page):
    body = page[page.index("<body"):]
    body = re.sub(r"<(script|style)[\s\S]*?</\1>", " ", body)
    return html.unescape(re.sub(r"<[^>]+>", " ", body))


def head(page):
    title = html.unescape(re.search(r"<title>(.*?)</title>", page).group(1))
    desc = html.unescape(re.search(r'name="description" content="(.*?)"', page).group(1))
    canon = re.search(r'<link rel="canonical" href="(.*?)"', page).group(1)
    return title, desc, canon


def common(rel, url, page, sitemap):
    """What every list page must hold, whatever it lists."""
    title, desc, canon = head(page)
    ok(len(title) <= 65, f"{rel}: title is {len(title)} characters: {title}")
    ok(len(desc) <= 200, f"{rel}: description is {len(desc)} characters")
    ok(".." not in desc, f"{rel}: doubled period in the description: {desc}")
    ok(canon == url, f"{rel}: canonical is {canon}, not {url}")
    ok(not re.search(r"\bbest\b", title, re.I), f"{rel}: the title ranks: {title}")
    ok("It is a list, not a ranking" in text_of(page), f"{rel}: does not say it is a list, not a ranking")
    ok(page.count('src="/ph.js"') == 1, f"{rel}: the visit count tag is on the page {page.count('src=\"/ph.js\"')} times")
    ok(not EMPTY.search(page), f"{rel}: a name is empty")
    ok("noindex" not in page, f"{rel}: noindex")
    for block in re.findall(r'<script type="application/ld\+json">(.*?)</script>', page, flags=re.S):
        try:
            json.loads(block)
        except ValueError as err:
            ok(False, f"{rel}: structured data does not parse: {err}")
    try:
        T.check(rel, page)
        ok(True, "")
    except ValueError as err:
        ok(False, str(err))
    ok(f"<loc>{url}</loc>" in sitemap, f"{rel}: not in sitemap.xml")
    ok((ROOT / rel).is_file(), f"{rel}: not on disk. Run the builder.")


def test_food(sitemap):
    F.CSS = ""
    data = F.load()
    for k, rows in data.items():
        ok(all(p["name"] for p in rows), f"{k}: a food record lost its name")
        for p in rows:      # a note to ourselves in a record reaches the card in the app and on every list
            ok(not re.search(r"nearest listed region|(?:^|[.!?] )Note:", p.get("tip", "")), f"{k}: {p['id']} carries an editor's note in its tip")
        lists = F.lists_for(k, rows)
        path = F.ISLANDS[k]["path"]
        hub = (ROOT / path / "food/index.html").read_text(encoding="utf-8")
        for lst in lists:
            if not lst.get("dish"):
                continue
            url, page = F.page(k, lst, lists)
            rel = f"{path}/food/{lst['slug']}.html"
            common(rel, url, page, sitemap)
            ids = [p["id"] for p in lst["rows"]]
            ok(len(ids) >= 3, f"{rel}: only {len(ids)} places")
            stem = re.sub(r"-(maui|oahu|big-island)$", "", lst["slug"])
            cards = [text_of("<body>" + c).lower().replace("-", " ") for c in page.split('<div class="pl">')[1:]]
            ok(len(cards) == len(ids), f"{rel}: {len(cards)} cards for {len(ids)} places")
            for p, card in zip(lst["rows"], cards):     # the card a visitor reads has to say why the place is here
                ok(all(any(w in card for w in group) for group in CARD_SAYS[stem]), f"{rel}: the card for {p['name']} does not name the dish")
            ok(len(set(p["name"] for p in lst["rows"])) == len(ids), f"{rel}: a place is named twice")
            ok(not any(F.SAME.get(i) in ids for i in ids), f"{rel}: one place under two records")
            ok(f'href="/{path}/food/{lst["slug"]}"' in hub, f"{rel}: the food hub does not link it")
        ok(f"/{path}/things-to-do/{G.slug_of(k)}" in hub, f"{path}/food/: the hub does not link the gift list")
    by = {(k, l["slug"]): [p["id"] for p in l["rows"]] for k, rows in data.items() for l in F.lists_for(k, rows)}
    # A place whose record names another shrimp dish, or says pau hana with no happy hour, stays off.
    ok("haleiwa_joes_haleiwa" not in by[("oahu", "garlic-shrimp-oahu")], "garlic shrimp, Oʻahu: Haleiwa Joe's serves coconut shrimp")
    ok("ft_leilanis_tacos" not in by[("oahu", "garlic-shrimp-oahu")], "garlic shrimp, Oʻahu: Leilani's is a taco truck")
    ok("side_street_inn_honolulu" not in by[("oahu", "happy-hour-oahu")], "happy hour, Oʻahu: Side Street Inn's record names no happy hour")
    ok("monkeypod_kitchen_koolina" in by[("oahu", "happy-hour-oahu")], "happy hour, Oʻahu: Monkeypod Ko Olina's record gives a happy hour")
    # A tag alone does not put a place on a list: these two records are tagged happy_hour and say nothing of one.
    ok("waikiki_brewing_waikiki" not in by[("oahu", "happy-hour-oahu")], "happy hour, Oʻahu: Waikiki Brewing is listed on a tag alone")
    ok("kona_brewing_co" not in by[("hawaii", "happy-hour-big-island")], "happy hour, Hawaiʻi Island: Kona Brewing is listed on a tag alone")
    ok(not F.says("happy hour")(dict(name="A Bar", type="bar", tip="Cold beer.", hours="daily", tags=["happy_hour"])), "says() counts a tag")
    ok(by[("oahu", "mai-tais-oahu")].count("monkeypod_kapolei") == 1 and "monkeypod_kitchen_koolina" not in by[("oahu", "mai-tais-oahu")],
       "mai tais, Oʻahu: Monkeypod is one place")
    ok("star_noodle" in by[("maui", "saimin-and-noodles-maui")], "noodles, Maui: Star Noodle is missing")
    ok(any(p["name"] == "Star Noodle" for p in data["maui"]), "Maui: Star Noodle lost its name again")


def test_gifts(sitemap):
    pages = G.build()
    ok(len(pages) == 3, f"gift lists: {len(pages)} pages, not 3")
    for rel, url, page in pages:
        common(rel, url, page, sitemap)
        text = text_of(page)
        ok(len(re.findall(r'<div class="pl">', page)) >= 3, f"{rel}: fewer than three shops")
        for said in ("one of the best", "Voted", "must-stop", "remain in the closed", "recommend on Facebook", "Yelp", "TripAdvisor"):
            ok(said not in text, f"{rel}: the page says {said!r}")
        ok('"@type": "Store"' in page, f"{rel}: no Store in the structured data")


def test_trails(sitemap):
    pages, urls = TR.build()
    trails = json.loads(TR.DATA.read_text(encoding="utf-8"))["trails"]
    made = 0
    for key in TR.S.ISLANDS:
        mine = [t for t in trails if TR.KEY_FOR.get(t["island"]) == key]
        hub = pages[f"{key}/trails/index.html"]
        for sl, h1, tail, fact, note, rows, ask in TR.lists_for(key, mine):
            made += 1
            rel = f"{key}/trails/{sl}.html"
            page = pages[rel]
            common(rel, f"{TR.SITE}/{key}/trails/{sl}", page, sitemap)
            ok(len(rows) >= 5, f"{rel}: only {len(rows)} trails")
            ok([TR.miles(t) for t in rows] == sorted(TR.miles(t) for t in rows), f"{rel}: not in order of length")
            for t in rows:
                ok(f'href="/{key}/trails/{TR.slug(t)}"' in page, f"{rel}: no link to {t['id']}")
                ok((ROOT / key / "trails" / (TR.slug(t) + ".html")).is_file(), f"{rel}: {t['id']} has no page")
                if t.get("status"):
                    ok(f'{TR.STATUS[t["status"]]} · ' in html.unescape(page), f"{rel}: {t['id']} is listed without its notice")
            if "dog" in sl:
                ok(all("dogs" in (t.get("allowed") or []) for t in rows), f"{rel}: a trail with no dog rule is on the list")
                ok(all(t.get("steward") == "state" for t in rows), f"{rel}: the page credits the State for a trail it does not look after")
                ok("no dog rule for the other" in text_of(page), f"{rel}: does not say the other trails have no rule in our records")
            if sl == "haleakala-hikes":
                ok(all("Haleakal" in (t.get("parking") or "") for t in rows), f"{rel}: a trail whose record does not name the park")
            ok(f'href="/{key}/trails/{sl}"' in hub, f"{rel}: the trail hub does not link it")
            ok(not re.search(ONE, html.unescape(page)), f"{rel}: 1 miles or 1 hours")
    ok(made == 8, f"trail lists: {made} built, 8 expected. If the records changed, look at the lists and change this number.")
    for rel, page in pages.items():
        ok(not re.search(ONE, html.unescape(page)), f"{rel}: 1 miles or 1 hours")


def test_names_on_disk():
    """A name that reads like a review word ("Star Noodle") was once left blank on the food and town pages."""
    seen = 0
    for key in TR.S.ISLANDS:
        for fam in ("food", "near", "things-to-do", "trails"):
            for f in sorted((ROOT / key / fam).glob("*.html")):
                seen += 1
                ok(not EMPTY.search(f.read_text(encoding="utf-8")), f"{f.relative_to(ROOT)}: a link or heading with no name")
    ok(seen > 200, f"only {seen} food, town, topic and trail pages found on disk")
    for name in ("Star Noodle", "Star of the Sea Painted Church", "Google Rock", "Panel 5 Gallery"):
        ok(F.name_of(name) == name, f"name_of changes {name!r}")
    ok(F.name_of("Hanalei \u2014 Pier") == "Hanalei, Pier" and F.name_of("Mon \u2013 Fri") == "Mon to Fri", "name_of leaves a dash in")


def main():
    sitemap = (ROOT / "sitemap.xml").read_text(encoding="utf-8")
    test_food(sitemap)
    test_gifts(sitemap)
    test_trails(sitemap)
    test_names_on_disk()
    for f in FAILS:
        print("FAIL:", f)
    print(f"{RAN} checks, {len(FAILS)} failed")
    sys.exit(1 if FAILS else 0)


if __name__ == "__main__":
    main()
