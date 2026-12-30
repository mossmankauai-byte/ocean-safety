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
import prerender_conditions as P  # noqa: E402
from no_road import apart  # noqa: E402
from market_times import when  # noqa: E402
from title_fit import fit, pick  # noqa: E402

ROOT, SITE, TODAY, e = T.ROOT, T.SITE, T.TODAY, T.e
# Kauaʻi's beach pages are at /today/, its guides at /guide/ and its food lists at /best/.
F.ISLANDS["kauai"] = dict(label="Kauaʻi", path="kauai")
ISLANDS = F.ISLANDS
TODAY_DIR = {"kauai": "today"}
# The Kauaʻi lists of places to eat (/best/) that go with a page, by its address: those of the town itself, or of the town its hotel,
# port or airport is in. On the other islands the list is the one for the side of the island (scripts/build_food_pages.py).
EAT = {**{town: [f"where-to-eat-in-{town}"] for town in ("hanalei", "princeville", "kilauea", "kapaa", "wailua", "lihue", "poipu", "koloa", "hanapepe")},
       "waimea": ["where-to-eat-near-waimea-canyon"], "lihue-airport-lih": ["breakfast-and-coffee-near-lihue-airport", "where-to-eat-in-lihue"],
       "nawiliwili-harbor-cruise-port": ["where-to-eat-in-lihue"], "1-hotel-hanalei-bay": ["where-to-eat-in-princeville"],
       "grand-hyatt-kauai": ["where-to-eat-in-poipu"], "sheraton-kauai": ["where-to-eat-in-poipu"], "royal-sonesta-kauai": ["where-to-eat-in-lihue"],
       "hilton-garden-inn-kauai": ["where-to-eat-in-wailua"], "waipouli-beach-resort": ["where-to-eat-in-kapaa"]}
H1_RE = re.compile(r"<h1>(.*?)</h1>", re.S)
NOT_US = "OceanSafe is not connected with {n} and does not take bookings for it. This page only lists what is near it on our map."

# kind: town (a place people stay or visit), airport, port (cruise), resort
PLACES = {
    "kauai": [
        ("Poʻipū", "resort", 21.8765, -159.4600), ("Kōloa", "town", 21.9040, -159.4690),
        ("Līhuʻe", "town", 21.9750, -159.3680), ("Wailua", "town", 22.0520, -159.3370),
        ("Kapaʻa", "town", 22.0780, -159.3190), ("Kīlauea", "town", 22.2120, -159.4080),
        ("Princeville", "resort", 22.2180, -159.4790), ("Hanalei", "town", 22.2040, -159.5000),
        ("Hanapēpē", "town", 21.9110, -159.5930), ("Waimea", "town", 21.9560, -159.6690),
        ("Līhuʻe Airport (LIH)", "airport", 21.9760, -159.3390), ("Nāwiliwili Harbor cruise port", "port", 21.9540, -159.3560),
    ],
    "maui": [
        ("Kīhei", "town", 20.7644, -156.4450), ("Wailea", "resort", 20.6900, -156.4410),
        ("Lahaina", "town", 20.8783, -156.6825), ("Kāʻanapali", "resort", 20.9250, -156.6940),
        ("Kapalua", "resort", 21.0000, -156.6650), ("Pāʻia", "town", 20.9033, -156.3694),
        ("Hāna", "town", 20.7575, -155.9903), ("Kahului Airport (OGG)", "airport", 20.8987, -156.4305),
        ("Kahului Harbor cruise port", "port", 20.8950, -156.4760),
        ("Kahului", "town", 20.8893, -156.4729), ("Wailuku", "town", 20.8911, -156.5047),
        ("Makawao", "town", 20.8569, -156.3130),
    ],
    "oahu": [
        ("Waikīkī", "town", 21.2767, -157.8275), ("Haleʻiwa", "town", 21.5928, -158.1034),
        ("Kailua", "town", 21.4022, -157.7394), ("Ko Olina", "resort", 21.3360, -158.1220),
        ("Lāʻie", "town", 21.6455, -157.9250), ("Honolulu Airport (HNL)", "airport", 21.3245, -157.9251),
        ("Honolulu Harbor cruise port", "port", 21.3050, -157.8640),
        ("Downtown Honolulu", "town", 21.3069, -157.8583), ("Kapolei", "town", 21.3355, -158.0580),
        ("Kāneʻohe", "town", 21.4180, -157.8030), ("Waimānalo", "town", 21.3400, -157.7120),
        ("Kahuku", "town", 21.6800, -157.9500),
    ],
    "hawaii": [
        ("Kailua-Kona", "town", 19.6400, -155.9969), ("Hilo", "town", 19.7074, -155.0885),
        ("Waikoloa", "resort", 19.9200, -155.8870), ("Kona Airport (KOA)", "airport", 19.7388, -156.0456),
        ("Hilo Airport (ITO)", "airport", 19.7203, -155.0485),
        ("Hilo Harbor cruise port", "port", 19.7310, -155.0570), ("Kailua Pier cruise port (Kona)", "port", 19.6392, -155.9972),
        ("Waimea (Kamuela)", "town", 20.0230, -155.6720), ("Hāwī", "town", 20.2390, -155.8330),
        ("Honokaʻa", "town", 20.0790, -155.4670), ("Captain Cook", "town", 19.4970, -155.9220),
        ("Pāhoa", "town", 19.4950, -154.9450), ("Volcano Village", "town", 19.4260, -155.2370),
        ("Pāhala and Punaluʻu", "town", 19.2030, -155.4790),
    ],
}
# Resorts people name in a search ("snorkeling near Westin Kāʻanapali"). Points from OpenStreetMap (see the note in the file).
# (name, area it is in, lat, lon). One per stretch of coast, so no two pages carry the same list.
RESORTS = json.loads((ROOT / "scripts/data/resort_points.json").read_text(encoding="utf-8"))


def tower(b):
    """'county lifeguard tower', with the word for one that has no lifeguard on some days; '' without a tower"""
    return {"full_time": "county lifeguard tower", "seasonal_active": f"county lifeguard tower that is {T.some_days(b)}"}.get(b["lifeguard"], "")


def miles(a, b, c, d):
    p = math.radians
    x = math.sin(p(c - a) / 2) ** 2 + math.cos(p(a)) * math.cos(p(c)) * math.sin(p(d - b) / 2) ** 2
    return 3958.8 * 2 * math.asin(math.sqrt(x))


def near(rows, lat, lon, n, cap=None):
    """The closest `n`, leaving out what no road joins to here (no_road.py)."""
    got = sorted(((miles(lat, lon, r["lat"], r["lon"]), r) for r in rows if r.get("lat") and r.get("lon")
                  and not apart((lat, lon), (r["lat"], r["lon"]))), key=lambda t: t[0])
    return [(d, r) for d, r in got if cap is None or d <= cap][:n]


def dist(d):
    return "under half a mile" if d < 0.5 else f"about {d:.0f} mile{'s' if round(d) != 1 else ''}" if d >= 1.5 else "about 1 mile"


def fine(d):
    """A closer reading for resorts, where the beach is often at the door."""
    return "a few steps" if d < 0.12 else f"about {d:.1f} miles" if d < 1.95 and f"{d:.1f}" != "1.0" else dist(d)


def brief(name, kind, guarded, close):
    """The lead of a near page in fewer words, longest first. Every wording holds every caution of the beaches it names."""
    if not guarded:
        return []
    names = lambda b: dict.fromkeys((b["name"], one := re.sub(r"\s*\([^)]*\)", "", b["name"]), one.replace(" Beach Park", ""), one.removesuffix(" Beach")))  # noqa: E731
    d0, b0 = guarded[0]
    some = T.some_days(b0) if b0["lifeguard"] != "full_time" else ""
    haz = b0.get("hazard_only")
    dry = "" if haz or {"swim", "snorkel"} & set(b0.get("good_for", [])) else " It is not listed for swimming or snorkeling."
    if some and haz: warns = [f" Its tower is {some} and it carries a hazard warning, so read its page first.", f" Its tower is {some}. It has a hazard warning, so read its page.",
                               f", {some}. It has a hazard warning, so read its page."]
    elif haz: warns = [" It carries a hazard warning, so read its page first.", " It has a hazard warning, so read its page first."]
    elif some: warns = [f" Its tower is {some}, so read its page first.{dry}"]
    else: warns = [dry]
    if kind != "hotel" or not close:
        return [f"{x}: {b}, {dist(d0)}{line}{'' if w[:1] == ',' else '.'}{w}" for line in (" in a straight line", "") for b in names(b0) for w in warns
                for x in (f"Closest beach to {name} with a lifeguard", f"Closest lifeguarded beach to {name}", f"Closest lifeguard to {name}")]
    d1, b1 = close[0]
    if b1.get("park_closed"):
        return []
    if b1["id"] == b0["id"]:
        own = f"It has a {tower(b1)}." if not (haz or some or dry) else f"It has a lifeguard tower.{warns[0]}"
        return [f"Closest beach to {name}: {b}, {fine(d1)}. {own}" for b in names(b1)]
    has = ", no lifeguard and a hazard warning, so read its page first" if b1.get("hazard_only") else ", no lifeguard"
    return [f"Closest beach to {name}: {x}{far}{has}. Closest with {'a lifeguard' if b1.get('hazard_only') else 'one'}: {y}{off}{'' if w[:1] == ',' else '.'}{w}"
            for far, off in ((f", {fine(d1)}", f", {fine(d0)}"), ("", f", {fine(d0)}"), ("", "")) for y in names(b0) for x in names(b1) for w in warns]


def cap1(t):
    return t[:1].upper() + t[1:]


RANKED = re.compile(r"\b(best|calmest|safest|most (sheltered|protected|reliable|beginner-friendly)|go-to|gentler)\b", re.I)
# A clause that states a beach's injury or rescue record. The hazard and what to do about it stay.
RECORD = re.compile(r"\b(leads|busiest)\b|hurt here regularly|spine injur|drown|died|death|fatal", re.I)


def first(s, limit=170, ranked=True):
    """The start of a beach tip, without any clause about a death.
    With ranked=False the whole tip is kept, so no warning falls off the end, and only the clauses
    that rank the beach or state its injury or rescue record are left out."""
    if ranked:
        parts = [x for x in re.split(r"(?<=[.!?;])\s+", T.clean(s)) if not re.search(r"drown|died|death|fatal", x, re.I)]
        return T.sentences(" ".join(parts).rstrip(";"), limit)
    kept = []
    for x in re.split(r"(?<=[.!?;])\s+", T.clean(s)):
        bits = re.split(r"(, |: )", x.rstrip(".;"))
        out = ""
        for i in range(0, len(bits), 2):
            if RANKED.search(bits[i]) or RECORD.search(bits[i]): continue
            out += (bits[i - 1] if out and i else "") + bits[i]
        out = re.sub(r"^(but|and|so) ", "", out.strip(), flags=re.I)
        if out: kept.append(cap1(out) + ("" if out[-1] in "!?" else "."))
    return " ".join(kept)


def plain(s, limit=150, ranked=True):
    """Activity and food text: review scores out, and any sentence with a verdict word out."""
    keep = [x for x in T.SENT.split(F.clean(s)) if not re.search(r"\bsafe", x, re.I) and (ranked or not RANKED.search(x))]
    return T.sentences(" ".join(keep), limit)


def beach_dir(k):
    return TODAY_DIR.get(k, f"{ISLANDS[k]['path']}/today")


def fix_kauai(pg):
    """The shared page shell writes /kauai/today/, /kauai/food/ and /kauai/guide/, which live elsewhere for Kauaʻi."""
    return (pg.replace("/kauai/today/", "/today/").replace("/kauai/guide/", "/guide/")
              .replace('<a href="/kauai/food/">Kauaʻi food lists</a>', '<a href="/best/">Best of Kauaʻi</a>')
              .replace('<a href="/kauai/food/">All Kauaʻi food lists</a>', '<a href="/best/">Kauaʻi food and activity lists</a>'))


def exists(rel):
    return (ROOT / f"{rel}.html").exists() or (ROOT / rel / "index.html").exists()


def load():
    d = json.loads((ROOT / "netlify/functions/data/beaches.json").read_text(encoding="utf-8"))
    places = json.loads(subprocess.check_output(["node", str(ROOT / "scripts/export_places.mjs")]))
    food = F.load()
    food["kauai"] = [dict(p, _kind="food", name=F.name_of(p["name"])) for p in places["kauai"]["foods"] if p.get("name")]
    out = {}
    for k in ISLANDS:
        out[k] = dict(beaches=[b for b in d["beaches"] if b["island"] == k], trails=[t for t in d["trails"] if t["island"] == k],
                      acts=places[k]["acts"], markets=places[k]["markets"], food=[p for p in food[k] if p["_kind"] != "drink"])
    return out


def li(href, name, rest):
    return f'<li><a href="{href}">{e(F.name_of(name))}</a>: {rest}</li>'


def eat_lists(k, slug, closest):
    """Links to every place to eat in the same town, or on the same side of the island as the closest one."""
    lists = [f"best/{s}" for s in EAT[slug]] if k == "kauai" else [f"{ISLANDS[k]['path']}/food/{F.side_list(k, closest['r'])}"]
    out = ""
    for rel in filter(exists, lists):
        name = H1_RE.search((ROOT / f"{rel}.html").read_text(encoding="utf-8"))[1]
        out += f'<a href="/{rel}">{name.split(":")[0] if k == "kauai" else name}</a>. '      # without the count, which can change before this page does
    return out


def page(k, place, data, all_places):
    isl = ISLANDS[k]
    path, lab = isl["path"], isl["label"]
    name, kind, lat, lon = place[:4]
    area = place[4] if len(place) > 4 else ""
    slug = F.slugify(name)
    url = f"{SITE}/{path}/near/{slug}"
    swim = [b for b in data["beaches"] if not b.get("hazard_only")]
    # Towers count wherever they are: Kahaluʻu and Magic Sands in Kona have one and carry a hazard warning too.
    # Not at a park its agency has closed (park_closed on the record): nobody has confirmed that tower is staffed.
    towers = [b for b in data["beaches"] if tower(b) and not b.get("park_closed")]
    guarded = near(towers, lat, lon, 4)
    close = near(data["beaches"] if kind == "hotel" else swim, lat, lon, 10, cap=10)
    watch = near([b for b in data["beaches"] if b.get("hazard_only")], lat, lon, 5, cap=8)
    food = near(data["food"], lat, lon, 6, cap=8)
    acts = near([a for a in data["acts"] if not a.get("shut")], lat, lon, 6, cap=10)      # not a place that is closed for now (export_places.mjs)
    trails = near(data["trails"], lat, lon, 99, cap=12)
    trails = sorted(trails, key=lambda t: t[1].get("status") == "closed")[:4]   # a trail its agency lists as closed comes after every open one
    markets = near(data["markets"], lat, lon, 4, cap=10)

    # The Hawaiʻi Island port pages are the first built under the no ranking rule. Older pages follow in their own pass.
    strict = (k, kind) == ("hawaii", "port")

    def before(b):
        """what to know of the beach with the closest tower before going there"""
        some = f" The tower there is {T.some_days(b)}" if b["lifeguard"] != "full_time" else ""
        if b.get("hazard_only"):
            return (f"{some} and the beach carries a hazard warning in the app" if some else " It also carries a hazard warning in the app") + ", so read its page first."
        return ((f"{some}, so read its page first." if some else "")
                + (" It is not listed for swimming or snorkeling on our map." if not {"swim", "snorkel"} & set(b.get("good_for", [])) else ""))

    def beach_li(d, b):
        href = f"/{beach_dir(k)}/{b['id']}" if exists(f"{beach_dir(k)}/{b['id']}") else f"/?island={k}&amp;beach={b['id']}"
        if b.get("park_closed"):          # the closure is the whole row: no tower, no tip about the swimming
            return li(href, b["name"], f"{(fine if kind == 'hotel' else dist)(d)} away. Park closed until further notice ({e(P.shut_words(b))}).")
        return li(href, b["name"], f"{(fine if kind == 'hotel' else dist)(d)} away, {tower(b) or 'no lifeguard'}{', hazard warning' if b.get('hazard_only') else ''}. {e(cap1(first(b.get('tip'), ranked=not strict)))}".rstrip())

    head = {"airport": f"Beaches near {name}", "port": f"Beaches near {name}",
            "hotel": f"Beaches and snorkeling near {name}",
            "resort": f"{name}: beaches, lifeguards and things to do nearby", "town": f"{name}: beaches, lifeguards and things to do nearby"}[kind]
    secs = []
    if kind == "hotel" and close:
        d1, b1 = close[0]
        d0, b0 = guarded[0]
        same = b0["id"] == b1["id"]
        lead = (f"The closest beach to {name} on the OceanSafe map is {b1['name']}, {fine(d1)} away. "
                + (f"Its park is closed until further notice ({P.shut_words(b1)}). The closest beach with a county lifeguard is {b0['name']}, {fine(d0)} away." + before(b0)
                   if b1.get("park_closed") else
                   f"It has a {tower(b1)}." if same else f"It has no county lifeguard. The closest one that does is {b0['name']}, {fine(d0)} away." + before(b0))
                + (f" {b1['name']} carries a hazard warning in the app, so read its page first." if b1.get("hazard_only") else ""))
        secs.append(f'<section class="sec"><h2>The closest beaches</h2><ul>{"".join(beach_li(d, b) for d, b in close[:4])}</ul></section>')
        secs.append(f'<section class="sec"><h2>Closest lifeguard towers</h2><ul>{"".join(beach_li(d, b) for d, b in guarded[:3])}</ul></section>')
    elif guarded:
        d0, b0 = guarded[0]
        lead = f"The closest beach to {name} with a lifeguard on the OceanSafe map is {b0['name']}, {dist(d0)} away in a straight line." + before(b0)
        secs.append(f'<section class="sec"><h2>Closest beaches with a lifeguard</h2><ul>{"".join(beach_li(d, b) for d, b in guarded)}</ul></section>')
    else:
        lead = f"No beach near {name} on the OceanSafe map has a lifeguard tower."
    rest = [] if kind == "hotel" else [(d, b) for d, b in close if b["id"] not in {g["id"] for _, g in guarded}][:6]
    if rest:
        secs.append(f'<section class="sec"><h2>Other beaches close by</h2><ul>{"".join(beach_li(d, b) for d, b in rest)}</ul></section>')
    shown = {b["id"] for _, b in guarded} | {b["id"] for _, b in (close[:4] if kind == "hotel" else rest)}
    snorkel = [b for b in data["beaches"] if "snorkel" in b.get("good_for", []) and not b.get("park_closed")]
    snork = [(d, b) for d, b in near(snorkel, lat, lon, 4, cap=12) if b["id"] not in shown]
    if near(snorkel, lat, lon, 1, cap=12):
        close_s = near(snorkel, lat, lon, 3, cap=12)
        names_s = ", ".join(f"{e(b['name'])} ({dist(d)})" for d, b in close_s)
        extra = f'<ul>{"".join(beach_li(d, b) for d, b in snork)}</ul>' if snork else ""
        secs.append(f'<section class="sec"><h2>Snorkeling nearby</h2><p>The closest beaches listed for snorkeling on our map: {names_s}. '
                    f'See <a href="/{path}/beaches/{path}-snorkel-conditions-today">{e(lab)} snorkel conditions today</a> for the waves and wind at each.</p>{extra}</section>')
    shown |= {b["id"] for _, b in snork}
    watch = [(d, b) for d, b in watch if b["id"] not in shown]
    if watch and exists(f"{beach_dir(k)}/dangerous-beaches"):
        names = ", ".join(e(b["name"]) for _, b in watch)
        secs.append(f'<section class="sec"><h2>Places to watch from shore</h2><p>These spots near {e(name)} are on the map as places to look at, not to swim: {names}. '
                    f'See <a href="/{path}/today/dangerous-beaches">why each one is on the list</a>.</p></section>')
    if food:
        rows = "".join(li(f"/?island={k}&amp;food={e(p['id'])}" if p["_kind"] == "food" else f"/{path}/food/", p["name"],
                          f"{dist(d)} away. {e(F.kind(p))}{', ' + e(p['price']) if p.get('price') else ''}") for d, p in food)
        secs.append(f'<section class="sec"><h2>Where to eat nearby</h2><ul>{rows}</ul><p>{eat_lists(k, slug, food[0][1])}<a href="/{path}/food/">All {e(lab)} food lists</a>.</p></section>')
    if acts:
        def act_href(a):
            s = a["id"].replace("_", "-")
            return f"/{path}/activities/{s}" if exists(f"{path}/activities/{s}") else f"/?island={k}&amp;act={e(a['id'])}"
        rows = "".join(li(act_href(a), a["name"], f"{dist(d)} away. {e(plain(a.get('tip', ''), ranked=not strict))}".rstrip()) for d, a in acts)
        secs.append(f'<section class="sec"><h2>Things to do nearby</h2><ul>{rows}</ul></section>')
    if trails:
        def tr_href(t):
            s = t["id"].replace("_", "-")
            return f"/{path}/trails/{s}" if exists(f"{path}/trails/{s}") else f"/?island={k}&amp;hike={e(t['id'])}"
        rows = "".join(li(tr_href(t), t["name"], f"{dist(d)} away, {e(str(t.get('difficulty', '')))}, {t.get('length_miles')} mile{'' if t.get('length_miles') == 1 else 's'}{'. ' + e(t['status_note']) if t.get('status_note') else ''}") for d, t in trails)
        secs.append(f'<section class="sec"><h2>Trails nearby</h2><ul>{rows}</ul></section>')
    if markets:
        rows = "".join(li(f"/?island={k}&amp;market={e(m['id'])}", m["name"], f"{dist(d)} away, {when(m)}") for d, m in markets if when(m))
        if rows:
            secs.append(f'<section class="sec"><h2>Farmers markets nearby</h2><ul>{rows}</ul></section>')
    n_g = len([1 for d, b in near(towers, lat, lon, 50, cap=8)])
    n_s = len(near(data["beaches"], lat, lon, 99, cap=8))
    count = f"Within 8 miles the map has {n_s} beach{'es' if n_s != 1 else ''}, {n_g} with a lifeguard." if n_s else "No beach on the map is within 8 miles."
    intro = (f"{lead} {count} "
             + (f"{NOT_US.format(n=name)} " if kind == "hotel" else "") + f"Distances on this page are straight lines from {name}, so the drive is longer. Check the exact beach on the morning you go.")
    title = f"{head}, {isl.get('short', lab)}" if kind in ("airport", "port") else f"Beaches and Snorkeling Near {name}, {area}" if kind == "hotel" else f"{name}, {isl.get('short', lab)}: Beaches, Lifeguards, Food and Things to Do"
    if kind == "town" and not n_s:          # an inland town: say what is there, beaches last
        head = f"{name}: food, trails, things to do and the closest beaches"
        title = f"{name}, {isl.get('short', lab)}: Food, Trails, Things to Do and the Closest Beaches"
    # The same facts in fewer words. A beach is never named here without the caution that belongs to it (before): when that does
    # not fit, the line names no beach. A generic line on many pages is what Google calls boilerplate, so it stays the last resort.
    said = lead.replace(" on the OceanSafe map", "")
    desc = pick(*(x + y for x in (said, *brief(name, kind, guarded, close))
                  for y in (" Plus places to eat, things to do and trails close by.", " Plus food, things to do and trails.", "")),
                f"Beaches near {name} with lifeguard hours, hazards and straight line distances, plus places to eat, things to do and trails close by.",
                f"Beaches near {name} with lifeguard hours, hazards and distances, plus places to eat and trails.")
    if kind == "hotel":
        all_places = [p for p in all_places if p[1] in ("hotel", "resort")]
    else:
        all_places = [p for p in all_places if p[1] != "hotel"]
    others = "".join(f'<a class="chip" href="/{path}/near/{F.slugify(p[0])}">{e(p[0])}</a>' for p in all_places if p[0] != name)
    # a locator picture of the nearest beach, when the beach card for it exists
    pic, fig = None, ""
    for _, b in (guarded or close)[:1]:
        if (ROOT / "og" / "beaches" / path / f"{b['id']}.jpg").exists():
            pic = f"{SITE}/og/beaches/{path}/{b['id']}.jpg"
            fig = (f'<figure style="margin:0 0 18px"><img src="/og/beaches/{path}/{b["id"]}.jpg" width="1200" height="630" loading="lazy" '
                   f'style="width:100%;height:auto;border-radius:12px;border:1px solid #e5e7eb" alt="Map showing where {e(b["name"])} is on {e(lab)}, the closest {'lifeguarded ' if strict and guarded else ''}beach to {e(name)} on the OceanSafe map">'
                   f'<figcaption style="font-size:13px;color:#6b7280;margin-top:6px">Where {e(b["name"])} is on {e(lab)}. It is the closest {"lifeguarded " if guarded else ""}beach to {e(name)} on our map.</figcaption></figure>')
    body = (f'<h1>{e(head)}</h1>\n<p class="intro">{e(intro)}</p>\n{fig}\n' + "\n".join(secs)
            + f'\n<a class="cta" href="/?island={k}">See beach conditions today on the OceanSafe map →<small>Today\'s ocean conditions for {e(lab) + ' beaches' if strict else 'every ' + e(lab) + ' beach'}, free and no signup</small></a>'
            + f'\n<div class="crosslinks"><div class="lbl">Other places on {e(lab)}</div><div class="chips">{others}'
            + f'<a class="chip" href="/{path}/today/">{e(lab)} beach conditions today</a></div></div>')
    ld = json.dumps({"@context": "https://schema.org", "@graph": [
        {"@type": "WebPage", "name": title, "url": url, "dateModified": TODAY, "isPartOf": {"@type": "WebSite", "name": "OceanSafe", "url": SITE + "/"},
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
    desc = f"Pick a town, resort area, airport or cruise port on {lab} to see the closest lifeguarded beaches, food, things to do and trails on the OceanSafe map."
    def link(p): return f'<a class="row" href="/{path}/near/{F.slugify(p[0])}"><span class="nm">{e(p[0])}</span><span class="ar">→</span></a>'
    rows = "".join(link(p) for p in places if p[1] != "hotel")
    hotels = "".join(link(p) for p in places if p[1] == "hotel")
    if hotels:
        rows += f'\n<h2 style="font-size:17px;margin:20px 0 8px;color:#0f4c5c">Beaches near a resort</h2>\n{hotels}'
    body = f'<h1>{e(lab)} by place</h1>\n<p class="intro">{e(desc)}</p>\n{rows}\n<a class="cta" href="/?island={k}">See beach conditions today on the OceanSafe map →<small>Every place on these pages is on the map</small></a>'
    ld = json.dumps({"@context": "https://schema.org", "@type": "CollectionPage", "name": title, "url": url, "dateModified": TODAY}, ensure_ascii=False)
    return url, F.shell(k, title, desc, url, f'<a href="/?island={k}">Home</a> &rsaquo; {e(lab)} by place', body, ld)


# ── topic lists from the activity records ───────────────────────────────────
TOPICS = [
    ("things-to-do-{s}-when-it-rains", "Things to do on {lab} when it rains", "are indoors or marked as fine in rain", lambda a: {"rain_ok", "indoor"} & set(a.get("tags", []))),
    ("free-things-to-do-{s}", "Free things to do on {lab}", "are marked free", lambda a: "free" in a.get("tags", [])),
    ("things-to-do-{s}-with-kids", "Things to do on {lab} with kids", "are tagged for toddlers or young children", lambda a: {"toddler", "little_kid"} & set(a.get("tags", []))),
    ("stroller-and-wheelchair-accessible-things-to-do-{s}", "Stroller and wheelchair accessible things to do on {lab}", "are tagged as accessible or stroller friendly", lambda a: {"ada", "stroller"} & set(a.get("tags", []))),
]


FEES = json.loads((ROOT / "scripts/data/visitor_fees.json").read_text(encoding="utf-8"))["places"]


def paid_note(path):
    """The line on a free list that names the parks which charge visitors, so nobody looks for them there."""
    names = [p["say"] for p in FEES if p["island"] == path]
    return (f'<p class="intro">Visitors from out of state pay at {e(", ".join(names[:-1]))} and {e(names[-1])}, so those are not on this list. '
            '<a href="/hawaii/state-park-fees">What each park charges</a></p>\n')


BEACH = '<p class="intro">For the beach: <a href="/hawaii/wheelchair-accessible-beaches">who lends a beach wheelchair, and where there is a mat on the sand</a></p>\n'      # on the lists of accessible things to do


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
            cards.append(f'<div class="pl"><h2><a href="{href}">{e(F.name_of(a["name"]))}</a></h2><p class="m">{e(meta)}</p><p>{e(plain(a.get("tip", ""), 320))}</p>'
                         + (f'<p class="m">Hours on our map: {e(hours)}</p>' if hours else "") + "</div>")
        n = len(rows)
        title = f"{h1}: {n} Places"
        names = ", ".join(F.name_of(a["name"]) for a in rows[:3])
        desc = pick(*(f"{', '.join(F.name_of(a['name']) for a in rows[:show])} and more. {n} places that {what}, with price and hours."
                      for show in (3, 2, 1)))
        intro = f"These {n} places on the OceanSafe map {what}. It is a list, not a ranking, in no special order. Prices and hours come from our map and can change, so check before you go."
        more = "".join(f'<a class="chip" href="/{path}/things-to-do/{o[0]}">{e(o[1])}</a>' for o in made if o[0] != slug)
        root = f"things-to-do-{F.slugify(isl.get('short', lab))}"
        if exists(root):
            more += f'<a class="chip" href="/{root}">All things to do on {e(short)}</a>'
        body = (f'<h1>{e(h1)}</h1>\n<p class="intro">{e(intro)}</p>\n' + (paid_note(path) if slug.startswith("free-") else BEACH if "wheelchair" in slug else "") + "\n".join(cards)
                + f'\n<a class="cta" href="/?island={k}">See beach conditions today on the OceanSafe map →<small>Every place on this list is on the map, free and no signup</small></a>'
                + f'\n<div class="crosslinks"><div class="lbl">More for {e(short)}</div><div class="chips">{more}<a class="chip" href="/{path}/today/">{e(lab)} beach conditions today</a></div></div>')
        ld = json.dumps({"@context": "https://schema.org", "@graph": [
            {"@type": "WebPage", "name": title, "url": url, "dateModified": TODAY, "isPartOf": {"@type": "WebSite", "name": "OceanSafe", "url": SITE + "/"}},
            {"@type": "ItemList", "name": h1, "numberOfItems": n, "itemListElement": [
                {"@type": "ListItem", "position": i, "name": F.name_of(a["name"])} for i, a in enumerate(rows, 1)]}]}, ensure_ascii=False)
        crumb = f'<a href="/?island={k}">Home</a> &rsaquo; {e(h1)}'
        out.append((f"{path}/things-to-do/{slug}.html", url, F.shell(k, title, desc, url, crumb, body, ld)))
    return out


FOOT_OLD = re.compile(r"These lists come from the places on our map\. They are lists, not rankings\. Hours and menus change, so check with the place before you drive\.")
FOOT_NEW = "These pages list what is on our map near one place, ordered by straight line distance. They are lists, not rankings, and OceanSafe does not call a beach safe. Check the day's conditions before you go."


def main():
    check = "--check" in sys.argv
    F.CSS = re.search(r"<style>([\s\S]*?)</style>", (ROOT / "scripts/data/guide_template_kauai.html").read_text(encoding="utf-8")).group(1)
    data = load()
    sm_path = ROOT / "sitemap.xml"
    sm = sm_path.read_text(encoding="utf-8")
    count = 0
    for k, places in PLACES.items():
        path = ISLANDS[k]["path"]
        places = places + [(r["name"], "hotel", r["lat"], r["lon"], r["area"]) for r in RESORTS[k]]
        out = [(f"{path}/near/index.html",) + hub(k, places)]
        for pl in places:
            slug, url, pg = page(k, pl, data[k], places)
            out.append((f"{path}/near/{slug}.html", url, pg))
        if k != "kauai":                # Kauaʻi's topic lists are the hand written ones under /best/
            out += topic_pages(k, data[k]["acts"])
        for rel, url, pg in out:
            pg = FOOT_OLD.sub(FOOT_NEW, pg)
            if k == "kauai": pg = fix_kauai(pg)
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
