#!/usr/bin/env python3
"""things-to-do-maui.html and things-to-do-oahu.html: every place on the map by area, from the cards of today.

Why: both pages were written once, on Dec 21 2026, from the cards of that day. The cards moved on and the pages
did not. On Dec 27 they still promised a monk seal at the Waikīkī Aquarium, which has none, called Pōkaʻi Bay ideal for
toddlers, and counted 10 trails where the map has 19 on Maui and 26 on Oʻahu.

What it writes, into the page and into the same guide in scripts/data/guide_content_<island>.json (which
scripts/generate_island_guides.mjs turns into a page again): the heading, the first lines, the quick facts, one list for
each area, the trails, and what is free or fine in the rain. A place gets the first sentences of its card, every sentence
of it that names a danger, its price and its hours. The rest of the page stays as it is.

Kauaʻi and Hawaiʻi Island have guides written by hand (things-to-do-kauai.html, things-to-do-big-island.html).

After a change to an activity or a trail:
    node scripts/build_assistant_data.mjs
    python3 scripts/build_things_to_do.py
    python3 scripts/build_things_to_do.py --check    # writes nothing, fails when a page is behind the cards
"""
import json
import pathlib
import re
import subprocess
import sys

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
import build_today_pages as T  # noqa: E402
import build_food_pages as F  # noqa: E402

ROOT, SITE, TODAY, e = T.ROOT, T.SITE, T.TODAY, T.e
LABEL = {"maui": "Maui", "oahu": "Oʻahu"}
# The areas of a page in their order, each as (name on the map, heading). A place goes by `r` on its record.
AREAS = {
    "maui": [("South Maui", "South Maui"), ("Central Maui", "Central Maui"), ("Upcountry", "Upcountry Maui"), ("West Maui", "West Maui"),
             ("North Shore", "North Shore"), ("East/Hāna", "The Road to Hāna and East Maui")],
    "oahu": [("South Shore", "South Shore"), ("Honolulu", "Honolulu"), ("Windward", "Windward side"), ("North Shore", "North Shore"),
             ("Leeward", "Leeward side")],
}
# The map has four sides for Maui and counts Kula and Wailuku with the shore below them. A page by area cannot: they are half an hour apart.
ELSEWHERE = {
    "maui": {**dict.fromkeys(("maui_tropical_plantation", "keopuolani_park", "wailuku_town"), "Central Maui"),
             **dict.fromkeys(("haleakala_summit", "maui_wine_ulupalakua", "makawao_town", "maui_pineapple_tour", "surfing_goat_dairy",
                              "alii_kula_lavender", "kula_botanical_garden"), "Upcountry")},
    "oahu": {},
}
DANGER = re.compile(r"lifeguard|drown|current|shorebreak|swept|flash flood|slippery|no fence|for experts|not to swim|not open for swimming|"
                    r"stay out|pounds|in it\b.*\bhurt|hurt their|dumps?\b|arm's reach|deep water|\brough\b", re.I)
ENOUGH = 170   # characters: with this many a row stops at the end of the sentence, dangers apart


def sentence(s):
    s = s.strip()
    return s if s[-1:] in ".!?" else s + "."


def row_text(a):
    """The card in short: its first sentences, and after them each one that names a danger. Then the price and the hours."""
    said, first = [], 0
    for x in T.SENT.split(F.clean(a["tip"])):
        if first < ENOUGH:
            first += len(x) + 1
            said.append(x)
        elif DANGER.search(x):
            said.append(x)
    return " ".join(sentence(x) for x in said + [F.clean(a.get("price", "")), F.clean(a.get("hours", ""))] if x)


def names(rows):
    return ", ".join(e(F.name_of(a["name"])) for a in rows)


def guide(k, acts, trails):
    """What the page says, in the fields the guide has in scripts/data/guide_content_<island>.json."""
    lab, n, m = LABEL[k], len(acts), len(trails)
    area = {a["id"]: ELSEWHERE[k].get(a["id"], a["r"]) for a in acts}
    lost = sorted(set(area.values()) - {r for r, _ in AREAS[k]})
    if lost:
        sys.exit(f"{k}: no heading for the area {', '.join(lost)}. Add it to AREAS in scripts/build_things_to_do.py")
    sections = []
    for r, head in AREAS[k]:
        lis = ""
        for a in (a for a in acts if area[a["id"]] == r):
            page = f"{k}/activities/{a['id'].replace('_', '-')}"
            href = f"/{page}" if (ROOT / f"{page}.html").exists() else f"/?island={k}&amp;act={a['id']}"
            lis += f'<li><a href="{href}">{e(F.name_of(a["name"]))}</a>: {e(row_text(a))}</li>'
        if lis:
            sections.append({"h2": head, "body": f"<ul>{lis}</ul>"})
    # A trail with a notice (closed, or nobody has said either way) is on the list of all trails, where the notice stands beside it.
    links = [f'<a href="/{k}/trails/{t["id"].replace("_", "-")}">{e(F.name_of(t["name"]))}</a>' for t in trails if not t.get("status")]
    sections.append({"h2": "Trails and walks", "body":
        f'<p>Trails on the OceanSafe map for {lab}: {", ".join(links[:-1])} and {links[-1]}. Each page has the length, the climb, where to park and what to watch for.</p>'
        f'<p>Start early, carry water, and turn around if a stream is rising. See <a href="/{k}/trails/">all {lab} trails</a>, with the closures.</p>'})
    free = [a for a in acts if "free" in a.get("tags", [])]
    dry = [a for a in acts if {"rain_ok", "indoor"} & set(a.get("tags", []))]
    sections.append({"h2": "Free days and rainy days", "body":
        f"<p>Free on the map: {names(free)}.</p><p>Good when it rains: {names(dry)}.</p>"
        f'<p>After heavy rain the ocean near stream mouths turns brown. Stay out of brown water and check <a href="/{k}/today/">today\'s conditions</a>.</p>'})
    return {
        "title": f"Things to Do on {lab}: {n} Places by Area, Plus Trails",
        "intro": f"These are the {n} places and {m} trails on the OceanSafe map for {lab}, grouped by area so you can plan a day without crossing the island twice. "
                 "Prices and hours come from our map and can change, so check before you drive. Each name opens that place on the live map.",
        "sections": sections,
        "keyFacts": [f"The OceanSafe map lists {n} things to do and {m} trails on {lab}.", f"{len(free)} of the things to do are free.",
                     f"{len(dry)} of them are fine on a rainy day."],
    }


def once(s, pattern, new, what):
    s, n = re.subn(pattern, lambda _: new, s, count=2, flags=re.S)
    if n != 1:
        sys.exit(f"{what}: found {n} times, expected once")
    return s


def put(page, g):
    """The page with this guide in it. Everything between the quick facts and "Before you go" is ours, the live map above them is not."""
    page = once(page, r"<h1>.*?</h1>", f"<h1>{g['title']}</h1>", "the heading")
    page = once(page, r'<p class="intro">.*?</p>', f'<p class="intro">{g["intro"]}</p>', "the first lines")
    middle = ('<div class="facts"><h2>Quick facts</h2><ul>' + "".join(f"<li>{x}</li>" for x in g["keyFacts"]) + "</ul></div>\n"
              + "".join(f'<section class="sec"><h2>{s["h2"]}</h2>{s["body"]}</section>' for s in g["sections"]) + "\n")
    page = once(page, r'<div class="facts">.*?(?=<div class="notes">)', middle, "the quick facts and the lists")
    ld = re.search(r'<script type="application/ld\+json">(.*?)</script>', page, re.S)[1]
    d = json.loads(ld)
    article = next(x for x in d["@graph"] if x["@type"] == "Article")
    article["headline"], article["description"] = g["title"], g["intro"].split(". ")[0] + "."
    return page.replace(ld, json.dumps(d, ensure_ascii=False, separators=(",", ":")))


def undated(s):
    return re.sub(r'"dateModified":"[\d-]+"', "", s)


def main():
    check = "--check" in sys.argv
    places = json.loads(subprocess.check_output(["node", str(ROOT / "scripts/export_places.mjs")]))
    trails = json.loads((ROOT / "netlify/functions/data/beaches.json").read_text(encoding="utf-8"))["trails"]
    sm_path = ROOT / "sitemap.xml"
    sm, behind = sm_path.read_text(encoding="utf-8"), []
    for k in LABEL:
        g = guide(k, places[k]["acts"], [t for t in trails if t["island"] == k])
        rel, data = f"things-to-do-{k}.html", ROOT / f"scripts/data/guide_content_{k}.json"
        old, guides = (ROOT / rel).read_text(encoding="utf-8"), json.loads(data.read_text(encoding="utf-8"))
        entry = next(x for x in guides if x["slug"] == f"things-to-do-{k}")
        new = put(old, g)
        T.check(rel, " ".join([g["title"], g["intro"], *g["keyFacts"]] + [s["body"] for s in g["sections"]]))
        if undated(new) != undated(old):
            behind.append(rel)
        if any(entry[f] != g[f] for f in g):
            behind.append(f"{data.relative_to(ROOT)} (things-to-do-{k})")
        if check:
            continue
        if undated(new) != undated(old):
            (ROOT / rel).write_text(re.sub(r'"dateModified":"[\d-]+"', f'"dateModified":"{TODAY}"', new), encoding="utf-8")
            sm = re.sub(rf"(<loc>{SITE}/things-to-do-{k}</loc><lastmod>)[\d-]+", rf"\g<1>{TODAY}", sm)
        entry.update(g)
        data.write_text(json.dumps(guides, ensure_ascii=False, indent=1), encoding="utf-8")
        print(f"{rel}: {g['keyFacts'][0]}")
    if check:
        if behind:
            sys.exit("behind the cards on the map: " + ", ".join(behind) + ". Run python3 scripts/build_things_to_do.py")
        print("the two pages of things to do say what the cards say")
        return
    sm_path.write_text(sm, encoding="utf-8")


if __name__ == "__main__":
    main()
