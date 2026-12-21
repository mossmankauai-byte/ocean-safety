#!/usr/bin/env python3
"""Pages for one town, airport or resort area: what is on the map close to it.
Also the topic lists (rainy day, free, with kids, accessible) at /<island>/things-to-do/.

Pages at /<island>/near/<slug>, with a hub at /<island>/near/. They answer the
searches visitors make by place ("beaches near Kahului airport", "things to do
in Kailua", "Kihei beaches with lifeguards") with the records already on the map.

How a page is made
  * A place is a name and a point. Everything on the page is the nearest beach,
    food, activity, trail or market record, by straight line distance from it.
  * Distances are straight lines and the page says so. No drive times are made up.
  * Beach text goes through the today builder's clean(), and every page goes
    through its banned word check. Food text goes through the food builder's
    clean(), which drops review scores and editor notes.
  * Nothing is ranked. Lists are ordered by distance only.

Usage:
    python3 scripts/build_near_pages.py            # write pages and sitemap
    python3 scripts/build_near_pages.py --check    # build in memory, write nothing
"""
import json
import math
import pathlib
import re
import subprocess
import sys

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
import build_today_pages as T  # noqa: E402
import build_food_pages as F  # noqa: E402

ROOT, SITE, TODAY, e = T.ROOT, T.SITE, T.TODAY, T.e
ISLANDS = F.ISLANDS
DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"]

# kind: town (a place people stay or visit), airport, port (cruise), resort
PLACES = {
    "maui": [
        ("Kīhei", "town", 20.7644, -156.4450), ("Wailea", "resort", 20.6900, -156.4410),
        ("Lahaina", "town", 20.8783, -156.6825), ("Kāʻanapali", "resort", 20.9250, -156.6940),
        ("Kapalua", "resort", 21.0000, -156.6650), ("Pāʻia", "town", 20.9033, -156.3694),
        ("Hāna", "town", 20.7575, -155.9903), ("Kahului Airport (OGG)", "airport", 20.8987, -156.4305),
        ("Kahului Harbor cruise port", "port", 20.8950, -156.4760),
    ],
    "oahu": [
        ("Waikīkī", "town", 21.2767, -157.8275), ("Haleʻiwa", "town", 21.5928, -158.1034),
        ("Kailua", "town", 21.4022, -157.7394), ("Ko Olina", "resort", 21.3360, -158.1220),
        ("Lāʻie", "town", 21.6455, -157.9250), ("Honolulu Airport (HNL)", "airport", 21.3245, -157.9251),
        ("Honolulu Harbor cruise port", "port", 21.3050, -157.8640),
    ],
    "hawaii": [
        ("Kailua-Kona", "town", 19.6400, -155.9969), ("Hilo", "town", 19.7074, -155.0885),
        ("Waikoloa", "resort", 19.9200, -155.8870), ("Kona Airport (KOA)", "airport", 19.7388, -156.0456),
        ("Hilo Airport (ITO)", "airport", 19.7203, -155.0485),
    ],
}
LG = {"full_time": "county lifeguard tower", "seasonal_active": "lifeguard for part of the year"}


def miles(a, b, c, d):
    p = math.radians
    x = math.sin(p(c - a) / 2) ** 2 + math.cos(p(a)) * math.cos(p(c)) * math.sin(p(d - b) / 2) ** 2
    return 3958.8 * 2 * math.asin(math.sqrt(x))


def near(rows, lat, lon, n, cap=None):
    got = sorted(((miles(lat, lon, r["lat"], r["lon"]), r) for r in rows if r.get("lat") and r.get("lon")), key=lambda t: t[0])
    return [(d, r) for d, r in got if cap is None or d <= cap][:n]


def dist(d):
    return "under half a mile" if d < 0.5 else f"about {d:.0f} mile{'s' if round(d) != 1 else ''}" if d >= 1.5 else "about 1 mile"


def first(s, limit=170):
    """The start of a beach tip, without any clause about a death."""
    parts = [x for x in re.split(r"(?<=[.!?;])\s+", T.clean(s)) if not re.search(r"drown|died|death|fatal", x, re.I)]
    return T.sentences(" ".join(parts).rstrip(";") , limit)


def plain(s, limit=150):
    """Activity and food text: review scores out, and any sentence with a verdict word out."""
    keep = [x for x in T.SENT.split(F.clean(s)) if not re.search(r"\bsafe", x, re.I)]
    return T.sentences(" ".join(keep), limit)


def exists(rel):
    return (ROOT / f"{rel}.html").exists() or (ROOT / rel / "index.html").exists()


def load():
    d = json.loads((ROOT / "netlify/functions/data/beaches.json").read_text(encoding="utf-8"))
    places = json.loads(subprocess.check_output(["node", str(ROOT / "scripts/export_places.mjs")]))
    food = F.load()
    out = {}
    for k in ISLANDS:
        out[k] = dict(beaches=[b for b in d["beaches"] if b["island"] == k], trails=[t for t in d["trails"] if t["island"] == k],
                      acts=places[k]["acts"], markets=places[k]["markets"], food=[p for p in food[k] if p["_kind"] != "drink"])
    return out


def li(href, name, rest):
    return f'<li><a href="{href}">{e(F.clean(name))}</a>: {rest}</li>'


def page(k, place, data, all_places):
    isl = ISLANDS[k]
    path, lab = isl["path"], isl["label"]
    name, kind, lat, lon = place
    slug = F.slugify(name)
    url = f"{SITE}/{path}/near/{slug}"
    swim = [b for b in data["beaches"] if not b.get("hazard_only")]
    guarded = near([b for b in swim if b["lifeguard"] in LG], lat, lon, 4)
    close = near(swim, lat, lon, 10, cap=10)
    watch = near([b for b in data["beaches"] if b.get("hazard_only")], lat, lon, 5, cap=8)
    food = near(data["food"], lat, lon, 6, cap=8)
    acts = near(data["acts"], lat, lon, 6, cap=10)
    trails = near(data["trails"], lat, lon, 4, cap=12)
    markets = near(data["markets"], lat, lon, 4, cap=10)

    def beach_li(d, b):
        href = f"/{path}/today/{b['id']}" if exists(f"{path}/today/{b['id']}") else f"/?island={k}&amp;beach={b['id']}"
        return li(href, b["name"], f"{dist(d)} away, {LG.get(b['lifeguard'], 'no lifeguard')}. {e(first(b.get('tip')))}")

    head = {"airport": f"Beaches near {name}", "port": f"Beaches near {name}",
            "resort": f"{name}: beaches, lifeguards and things to do nearby", "town": f"{name}: beaches, lifeguards and things to do nearby"}[kind]
    secs = []
    if guarded:
        d0, b0 = guarded[0]
        lead = f"The closest beach to {name} with a lifeguard on the Ocean Safe map is {b0['name']}, {dist(d0)} away in a straight line."
        secs.append(f'<section class="sec"><h2>Closest beaches with a lifeguard</h2><ul>{"".join(beach_li(d, b) for d, b in guarded)}</ul></section>')
    else:
        lead = f"No beach near {name} on the Ocean Safe map has a lifeguard tower."
    rest = [(d, b) for d, b in close if b["id"] not in {g["id"] for _, g in guarded}][:6]
    if rest:
        secs.append(f'<section class="sec"><h2>Other beaches close by</h2><ul>{"".join(beach_li(d, b) for d, b in rest)}</ul></section>')
    if watch and exists(f"{path}/today/dangerous-beaches"):
        names = ", ".join(e(b["name"]) for _, b in watch)
        secs.append(f'<section class="sec"><h2>Places to watch from shore</h2><p>These spots near {e(name)} are on the map as places to look at, not to swim: {names}. '
                    f'See <a href="/{path}/today/dangerous-beaches">why each one is on the list</a>.</p></section>')
    if food:
        rows = "".join(li(f"/?island={k}&amp;food={e(p['id'])}" if p["_kind"] == "food" else f"/{path}/food/", p["name"],
                          f"{dist(d)} away. {e(F.clean(p.get('type', '')))}{', ' + e(p['price']) if p.get('price') else ''}") for d, p in food)
        secs.append(f'<section class="sec"><h2>Where to eat nearby</h2><ul>{rows}</ul><p><a href="/{path}/food/">All {e(lab)} food lists</a>.</p></section>')
    if acts:
        def act_href(a):
            s = a["id"].replace("_", "-")
            return f"/{path}/activities/{s}" if exists(f"{path}/activities/{s}") else f"/?island={k}&amp;act={e(a['id'])}"
        rows = "".join(li(act_href(a), a["name"], f"{dist(d)} away. {e(plain(a.get('tip', '')))}") for d, a in acts)
        secs.append(f'<section class="sec"><h2>Things to do nearby</h2><ul>{rows}</ul></section>')
    if trails:
        def tr_href(t):
            s = t["id"].replace("_", "-")
            return f"/{path}/trails/{s}" if exists(f"{path}/trails/{s}") else f"/?island={k}&amp;hike={e(t['id'])}"
        rows = "".join(li(tr_href(t), t["name"], f"{dist(d)} away, {e(str(t.get('difficulty', '')))}, {t.get('length_miles')} miles") for d, t in trails)
        secs.append(f'<section class="sec"><h2>Trails nearby</h2><ul>{rows}</ul></section>')
    if markets:
        rows = "".join(li(f"/?island={k}&amp;market={e(m['id'])}", m["name"], f"{dist(d)} away, {DAYS[m['day']]}s") for d, m in markets if isinstance(m.get("day"), int))
        if rows:
            secs.append(f'<section class="sec"><h2>Farmers markets nearby</h2><ul>{rows}</ul></section>')
    n_g = len([1 for d, b in near([b for b in swim if b["lifeguard"] in LG], lat, lon, 50, cap=8)])
    n_s = len(near(swim, lat, lon, 99, cap=8))
    intro = (f"{lead} Within 8 miles the map has {n_s} swimming beach{'es' if n_s != 1 else ''}, {n_g} with a lifeguard. "
             f"Distances on this page are straight lines from {name}, so the drive is longer. Check the exact beach on the morning you go.")
    title = f"{head}, {isl.get('short', lab)}" if kind in ("airport", "port") else f"{name}, {isl.get('short', lab)}: Beaches, Lifeguards, Food and Things to Do"
    desc = f"{lead} Plus the other beaches, places to eat, things to do and trails closest to {name}, from the Ocean Safe map."
    others = "".join(f'<a class="chip" href="/{path}/near/{F.slugify(p[0])}">{e(p[0])}</a>' for p in all_places if p[0] != name)
    # a locator picture of the nearest beach, when the beach card for it exists
    pic, fig = None, ""
    for _, b in (guarded or close)[:1]:
        if (ROOT / "og" / "beaches" / path / f"{b['id']}.jpg").exists():
            pic = f"{SITE}/og/beaches/{path}/{b['id']}.jpg"
            fig = (f'<figure style="margin:0 0 18px"><img src="/og/beaches/{path}/{b["id"]}.jpg" width="1200" height="630" loading="lazy" '
                   f'style="width:100%;height:auto;border-radius:12px;border:1px solid #e5e7eb" alt="Map showing where {e(b["name"])} is on {e(lab)}, the closest beach to {e(name)} on the Ocean Safe map">'
                   f'<figcaption style="font-size:13px;color:#6b7280;margin-top:6px">Where {e(b["name"])} is on {e(lab)}. It is the closest {"lifeguarded " if guarded else ""}beach to {e(name)} on our map.</figcaption></figure>')
    body = (f'<h1>{e(head)}</h1>\n<p class="intro">{e(intro)}</p>\n{fig}\n' + "\n".join(secs)
            + f'\n<a class="cta" href="/?island={k}">See beach conditions today on the Ocean Safe map →<small>Today\'s ocean conditions for every {e(lab)} beach, free and no signup</small></a>'
            + f'\n<div class="crosslinks"><div class="lbl">Other places on {e(lab)}</div><div class="chips">{others}'
            + f'<a class="chip" href="/{path}/today/">{e(lab)} beach conditions today</a></div></div>')
    ld = json.dumps({"@context": "https://schema.org", "@graph": [
        {"@type": "WebPage", "name": title, "url": url, "dateModified": TODAY, "isPartOf": {"@type": "WebSite", "name": "Ocean Safe", "url": SITE + "/"},
         "about": {"@type": "Place", "name": name, "geo": {"@type": "GeoCoordinates", "latitude": lat, "longitude": lon}}},
        {"@type": "BreadcrumbList", "itemListElement": [
            {"@type": "ListItem", "position": 1, "name": "Home", "item": SITE + "/"},
            {"@type": "ListItem", "position": 2, "name": f"{lab} by place", "item": f"{SITE}/{path}/near/"},
            {"@type": "ListItem", "position": 3, "name": name, "item": url}]}]}, ensure_ascii=False)
    crumb = f'<a href="/?island={k}">Home</a> &rsaquo; <a href="/{path}/near/">{e(lab)} by place</a> &rsaquo; {e(name)}'
    pg = F.shell(k, title, desc, url, crumb, body, ld)
    if pic:
        pg = pg.replace(f'<meta property="og:image" content="{SITE}/icons/og-image.png">', f'<meta property="og:image" content="{pic}">', 1)
    return slug, url, pg


def hub(k, places):
    isl = ISLANDS[k]
    path, lab = isl["path"], isl["label"]
    url = f"{SITE}/{path}/near/"
    title = f"{lab} by Place: Beaches and Things to Do Near Each Town and Airport"
    desc = f"Pick a town, resort area, airport or cruise port on {lab} to see the closest lifeguarded beaches, food, things to do and trails on the Ocean Safe map."
    rows = "".join(f'<a class="row" href="/{path}/near/{F.slugify(p[0])}"><span class="nm">{e(p[0])}</span><span class="ar">→</span></a>' for p in places)
    body = f'<h1>{e(lab)} by place</h1>\n<p class="intro">{e(desc)}</p>\n{rows}\n<a class="cta" href="/?island={k}">See beach conditions today on the Ocean Safe map →<small>Every place on these pages is on the map</small></a>'
    ld = json.dumps({"@context": "https://schema.org", "@type": "CollectionPage", "name": title, "url": url, "dateModified": TODAY}, ensure_ascii=False)
    return url, F.shell(k, title, desc, url, f'<a href="/?island={k}">Home</a> &rsaquo; {e(lab)} by place', body, ld)


# ── topic lists from the activity records ───────────────────────────────────
TOPICS = [
    ("things-to-do-{s}-when-it-rains", "Things to do on {lab} when it rains", "are indoors or marked as fine in rain", lambda a: {"rain_ok", "indoor"} & set(a.get("tags", []))),
    ("free-things-to-do-{s}", "Free things to do on {lab}", "are marked free", lambda a: "free" in a.get("tags", [])),
    ("things-to-do-{s}-with-kids", "Things to do on {lab} with kids", "are tagged for toddlers or young children", lambda a: {"toddler", "little_kid"} & set(a.get("tags", []))),
    ("stroller-and-wheelchair-accessible-things-to-do-{s}", "Stroller and wheelchair accessible things to do on {lab}", "are tagged as accessible or stroller friendly", lambda a: {"ada", "stroller"} & set(a.get("tags", []))),
]


def topic_pages(k, acts):
    isl = ISLANDS[k]
    path, lab = isl["path"], isl["label"]
    short = "the Big Island" if k == "hawaii" else lab
    made = []
    for stem, head, what, test in TOPICS:
        rows = [a for a in acts if test(a)]
        if len(rows) >= 4:
            made.append((stem.format(s=F.slugify(isl.get("short", lab))), head.format(lab=short), what, rows))
    out = []
    for slug, h1, what, rows in made:
        url = f"{SITE}/{path}/things-to-do/{slug}"
        cards = []
        for a in rows:
            s = a["id"].replace("_", "-")
            href = f"/{path}/activities/{s}" if exists(f"{path}/activities/{s}") else f"/?island={k}&amp;act={e(a['id'])}"
            meta = " · ".join(x for x in (F.clean(a.get("type", "")), a.get("r", ""), F.clean(a.get("price", ""))) if x)
            hours = F.clean(a.get("hours", ""))
            cards.append(f'<div class="pl"><h2><a href="{href}">{e(F.clean(a["name"]))}</a></h2><p class="m">{e(meta)}</p><p>{e(plain(a.get("tip", ""), 320))}</p>'
                         + (f'<p class="m">Hours on our map: {e(hours)}</p>' if hours else "") + "</div>")
        n = len(rows)
        title = f"{h1}: {n} Places"
        names = ", ".join(F.clean(a["name"]) for a in rows[:3])
        desc = f"{names} and more. {n} places on the Ocean Safe map that {what}, with price and hours for each."
        intro = f"These {n} places on the Ocean Safe map {what}. It is a list, not a ranking, in no special order. Prices and hours come from our map and can change, so check before you go."
        more = "".join(f'<a class="chip" href="/{path}/things-to-do/{o[0]}">{e(o[1])}</a>' for o in made if o[0] != slug)
        root = f"things-to-do-{F.slugify(isl.get('short', lab))}"
        if exists(root):
            more += f'<a class="chip" href="/{root}">All things to do on {e(short)}</a>'
        body = (f'<h1>{e(h1)}</h1>\n<p class="intro">{e(intro)}</p>\n' + "\n".join(cards)
                + f'\n<a class="cta" href="/?island={k}">See beach conditions today on the Ocean Safe map →<small>Every place on this list is on the map, free and no signup</small></a>'
                + f'\n<div class="crosslinks"><div class="lbl">More for {e(short)}</div><div class="chips">{more}<a class="chip" href="/{path}/today/">{e(lab)} beach conditions today</a></div></div>')
        ld = json.dumps({"@context": "https://schema.org", "@graph": [
            {"@type": "WebPage", "name": title, "url": url, "dateModified": TODAY, "isPartOf": {"@type": "WebSite", "name": "Ocean Safe", "url": SITE + "/"}},
            {"@type": "ItemList", "name": h1, "numberOfItems": n, "itemListElement": [
                {"@type": "ListItem", "position": i, "name": F.clean(a["name"])} for i, a in enumerate(rows, 1)]}]}, ensure_ascii=False)
        crumb = f'<a href="/?island={k}">Home</a> &rsaquo; {e(h1)}'
        out.append((f"{path}/things-to-do/{slug}.html", url, F.shell(k, title, desc, url, crumb, body, ld)))
    return out


FOOT_OLD = re.compile(r"These lists come from the places on our map\. They are lists, not rankings\. Hours and menus change, so check with the place before you drive\.")
FOOT_NEW = "These pages list what is on our map near one place, ordered by straight line distance. They are lists, not rankings, and Ocean Safe does not call any beach safe. Check the day's conditions before you go."


def main():
    check = "--check" in sys.argv
    F.CSS = re.search(r"<style>([\s\S]*?)</style>", (ROOT / "scripts/data/guide_template_kauai.html").read_text(encoding="utf-8")).group(1)
    data = load()
    sm_path = ROOT / "sitemap.xml"
    sm = sm_path.read_text(encoding="utf-8")
    count = 0
    for k, places in PLACES.items():
        path = ISLANDS[k]["path"]
        out = [(f"{path}/near/index.html",) + hub(k, places)]
        for pl in places:
            slug, url, pg = page(k, pl, data[k], places)
            out.append((f"{path}/near/{slug}.html", url, pg))
        out += topic_pages(k, data[k]["acts"])
        for rel, url, pg in out:
            pg = FOOT_OLD.sub(FOOT_NEW, pg)
            T.check(rel, pg)
            if not check:
                p = ROOT / rel
                p.parent.mkdir(parents=True, exist_ok=True)
                p.write_text(pg, encoding="utf-8")
                if f"<loc>{url}</loc>" not in sm:
                    sm = sm.replace("</urlset>", f"<url><loc>{url}</loc><lastmod>{TODAY}</lastmod></url>\n</urlset>")
            count += 1
        print(f"{k}: {len(places)} places")
    if not check:
        sm_path.write_text(sm, encoding="utf-8")
    print(f"{count} pages {'checked' if check else 'written'}")


if __name__ == "__main__":
    main()
