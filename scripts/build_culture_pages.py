#!/usr/bin/env python3
"""Cultural pages for the word grid: one page per ahupuaʻa and one per native species.

Built from the same culture/ data the Culture layer in the app draws, with the same
method as scripts/build_today_pages.py.

Trees
  /ahupuaa/                      what an ahupuaʻa is, four island links
  /ahupuaa/<island>/             every ahupuaʻa on the island, grouped by moku
  /ahupuaa/<island>/<slug>       one ahupuaʻa
  /native-species/               every species, by group
  /native-species/<island>/      native plants and animals recorded on one island
  /native-species/<slug>         one species

How a page is made
  * Every fact comes from that place's or species' own record in culture/ and is
    followed on the page by the named source it was read from. Nothing is invented here.
  * The word grid (scripts/data/culture-word-grid.csv) lists the phrases people search.
    A question goes on a page only when the grid row has that phrase AND the record has
    a fact that answers it.
  * Sacred sites are never listed. Only streams, shore features, ridges and land
    sections from the place name catalog are named (KINDS), and nothing whose kind or
    name reads as a temple, shrine, burial or cave (HOLD).
  * Place name meanings are not printed. The meanings in the data come from two books
    that are in copyright (Place Names of Hawaii and the Hawaiian Dictionary).
  * Habitat zones are not printed. They were assigned by hand for the island picture
    in the app and have no named source.
  * A page stays noindex until its required facts are present (see ahu_missing and
    sp_missing).
  * The build fails if a banned word reaches a page (check() from build_today_pages).

Usage:
    python3 scripts/build_culture_pages.py            # build pages, sitemap
    python3 scripts/build_culture_pages.py --check    # build in memory, write nothing
    python3 scripts/build_culture_pages.py --grid     # rewrite the word grid from the records
"""
import collections
import csv
import html
import json
import pathlib
import re
import sys
import unicodedata

sys.dont_write_bytecode = True

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
import build_today_pages as T  # noqa: E402  (shared head, style, house rule check, sitemap)
from title_fit import fit, pick  # noqa: E402

ROOT, SITE, TODAY = T.ROOT, T.SITE, T.TODAY
# Pixel size of each species photo, by address. scripts/species_photo_sizes.py keeps the file.
PHOTO_SIZES = json.loads((ROOT / "scripts/data/species_photo_sizes.json").read_text(encoding="utf-8"))
e = html.escape
GRID = ROOT / "scripts/data/culture-word-grid.csv"
STYLE_FILE = "culture/pages.css"     # one shared sheet, so 780 pages do not each carry the style

# data key, URL folder, label, beach page tree
ISLANDS = collections.OrderedDict([
    ("kauai", dict(dir="kauai", label="Kauaʻi", beaches="today")),
    ("oahu", dict(dir="oahu", label="Oʻahu", beaches="oahu/today")),
    ("maui", dict(dir="maui", label="Maui", beaches="maui/today")),
    ("hawaii", dict(dir="big-island", label="Hawaiʻi Island", beaches="big-island/today")),
])
GROUPS = {"P": "Plants", "B": "Birds", "F": "Fish", "S": "Snails and shells", "I": "Insects and spiders", "O": "Other sea life"}
GROUP_ONE = {"P": "Plant", "B": "Bird", "F": "Fish", "S": "Shell or snail", "I": "Insect or spider", "O": "Sea life"}

# Named sources. Every fact line on a page ends with one of these.
SRC = {
    "gis": ("Hawaiʻi Statewide GIS Program, Ahupuaa layer (Office of Hawaiian Affairs 2009, names edited by the State Historic Preservation Division)",
            "https://files.hawaii.gov/dbedt/op/gis/data/ahupuaa.pdf"),
    "usgs": ("U.S. Geological Survey, 3D Elevation Program", "https://elevation.nationalmap.gov/arcgis/rest/services/3DEPElevation/ImageServer"),
    "rain": ("Rainfall Atlas of Hawaiʻi (Giambelluca and others, 2013)", "https://rainfall.geography.hawaii.edu/"),
    "dar": ("DLNR Division of Aquatic Resources, streams layer (2008)", "https://files.hawaii.gov/dbedt/op/gis/data/streams_dar.pdf"),
    "mah": ("Māhele Book, 1848, and Land Commission Award records, as indexed in the Soehren catalog", "https://manoa.hawaii.edu/hawaiiancollection/soehren/"),
    "soe": ("Lloyd J. Soehren, Catalog of Hawaiʻi Place Names, University of Hawaiʻi at Mānoa Library", "https://manoa.hawaii.edu/hawaiiancollection/soehren/"),
    "inat": ("iNaturalist, research grade observations of species found only in Hawaiʻi, open locations only",
             "https://www.inaturalist.org/observations?place_id=11&endemic=true&quality_grade=research"),
    "nps": ("U.S. National Park Service, The Ahupuaʻa", "https://home.nps.gov/havo/learn/historyculture/ahupuaa.htm"),
    "os": ("OceanSafe beach records", SITE + "/today/how-we-score"),
}

# Place kinds that may be named on a page, and words that hold a name back whatever its kind.
KINDS = {"water": "Streams, springs and ponds", "coast": "Along the shore", "hill": "Ridges, hills and cliffs",
         "valley": "Valleys", "ili": "ʻIli, the smaller land sections inside it"}
HOLD = re.compile(r"^ke ?ana|^ana|heiau|luakini|ko[ʻ']?a\b|burial|ilina|grave|cave|\bana\b|shrine|altar|temple|kapu|pohaku|pōhaku|birth", re.I)

CSS = """
.cite{font-size:11.5px;color:var(--mute)}.cite a{color:var(--mute)}
.sp{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:9px;margin-top:10px}
.sp a{display:flex;gap:9px;align-items:center;background:#fff;border:1px solid var(--border);border-radius:12px;padding:8px 10px;text-decoration:none;color:var(--ink)}
.sp img{width:46px;height:46px;border-radius:9px;background:#fdf2d6;object-fit:contain;flex:none}
.sp b{display:block;font-size:13.5px;line-height:1.2}.sp small{display:block;font-size:11.5px;color:var(--mute)}
.hero{display:flex;gap:14px;align-items:center;margin:10px 0 4px}
.hero img{width:120px;height:120px;border-radius:16px;background:#fdf2d6;object-fit:contain;flex:none}
.photo{margin-top:12px}.photo img{width:100%;max-width:420px;border-radius:12px;display:block}
.note li{margin-top:6px}.note{font-size:14.5px;color:#33403f;padding-left:18px}
.src{font-size:13px;color:#33403f;padding-left:18px}.src li{margin-top:6px}
table.rd{width:100%;border-collapse:collapse;font-size:14px;background:#fff;border:1px solid var(--border);border-radius:12px;overflow:hidden;margin-top:10px}
table.rd th,table.rd td{text-align:left;padding:8px 11px;border-bottom:1px solid var(--border)}
table.rd th{font-size:11.5px;text-transform:uppercase;letter-spacing:.04em;color:var(--mute)}
.care{background:#fff;border:1px solid var(--border);border-left:4px solid #e2a332;border-radius:12px;padding:12px 14px;font-size:14px;color:#33403f;margin-top:12px}
"""


# ── helpers ─────────────────────────────────────────────────────────────────
def fold(s):
    """Plain ASCII for slugs and search phrases: no ʻokina, no kahakō."""
    s = unicodedata.normalize("NFD", s.replace("ʻ", "").replace("'", ""))
    return "".join(c for c in s if not unicodedata.combining(c))


def slug(s):
    return re.sub(r"[^a-z0-9]+", "-", fold(s).lower()).strip("-")


def cite(*keys):
    return ' <span class="cite">(' + "; ".join(f'<a href="{SRC[k][1]}" rel="noopener">{e(SRC[k][0].split(",")[0])}</a>' for k in keys) + ")</span>"


def r10(n):
    return f"{int(round(n / 10.0) * 10):,}"


def inside(lon, lat, geom):
    polys = [geom["coordinates"]] if geom["type"] == "Polygon" else geom["coordinates"]
    for poly in polys:
        hit = False
        for ring_i, ring in enumerate(poly):
            c, j = False, len(ring) - 1
            for i in range(len(ring)):
                xi, yi, xj, yj = ring[i][0], ring[i][1], ring[j][0], ring[j][1]
                if (yi > lat) != (yj > lat) and lon < (xj - xi) * (lat - yi) / (yj - yi) + xi:
                    c = not c
                j = i
            if ring_i == 0: hit = c
            elif c: hit = False
        if hit: return True
    return False


# ── reading the data ────────────────────────────────────────────────────────
def beaches(tree):
    """(id, name, lat, lon) for each beach page already on the site."""
    out = []
    for f in sorted((ROOT / tree).glob("*.html")):
        h = f.read_text(encoding="utf-8")
        if 'id="cond-body"' not in h: continue
        la, lo = re.search(r'"latitude": ?(-?[\d.]+)', h), re.search(r'"longitude": ?(-?[\d.]+)', h)
        m = re.search(r'"about": \{"@type": "Place", "name": "([^"]+)"', h)
        if not (la and lo and m): continue
        out.append((f.stem, T.clean(re.sub(r"\s*\([^)]*draft[^)]*\)", "", m.group(1))), float(la.group(1)), float(lo.group(1))))
    return out


def load():
    """All ahupuaʻa and species records, cross linked."""
    notes = json.loads((ROOT / "culture/life/island.json").read_text(encoding="utf-8"))["notes"]
    photos = json.loads((ROOT / "culture/life/photos.json").read_text(encoding="utf-8"))
    art = {p.stem for p in (ROOT / "culture/life/art").glob("*.webp")}
    ahus, species = [], {}
    for key, isl in ISLANDS.items():
        feats = json.loads((ROOT / f"culture/ahupuaa/{key}.geojson").read_text(encoding="utf-8"))["features"]
        src = json.loads((ROOT / f"culture/sources/{key}.json").read_text(encoding="utf-8"))["ahupuaa"]
        life = json.loads((ROOT / f"culture/life/{key}.json").read_text(encoding="utf-8"))
        bl = beaches(isl["beaches"])
        for hw, en, sci, grp in life["taxa"]:
            species.setdefault(sci, dict(hw=hw, en=en, sci=sci, grp=grp, slug=slug(sci), where={}, note=notes.get(sci), photo=photos.get(sci),
                                         art=slug(sci) if slug(sci) in art else None))
        merged = collections.OrderedDict()          # one page per (name, moku); the layer can hold a place in several pieces
        for f in feats:
            p = f["properties"]
            a = merged.setdefault((p["ahupuaa"], p["moku"]), dict(island=key, name=p["ahupuaa"], moku=p["moku"], acres=0, ids=[], geoms=[]))
            a["acres"] += p.get("acres") or 0; a["ids"].append(str(p["id"])); a["geoms"].append(f["geometry"])
        names = collections.Counter(slug(n) for n, _ in merged)
        full = collections.Counter(slug(n) + "-" + slug(mk) for n, mk in merged)
        for (n, mk), a in merged.items():
            a["slug"] = slug(n) + ("-" + slug(mk) if names[slug(n)] > 1 else "") + ("-" + a["ids"][0] if full[slug(n) + "-" + slug(mk)] > 1 else "")
            rows = [src[i] for i in a["ids"] if i in src]
            a["ft"] = [min(r["ft"][0] for r in rows if r.get("ft")), max(r["ft"][1] for r in rows if r.get("ft"))] if any(r.get("ft") for r in rows) else None
            a["rain"] = [min(r["rain"][0] for r in rows if r.get("rain")), max(r["rain"][1] for r in rows if r.get("rain"))] if any(r.get("rain") for r in rows) else None
            wai = collections.OrderedDict()
            for r in rows:
                for w in r.get("wai", []): wai[w["n"]] = wai.get(w["n"], 0) or w["p"]
            a["wai"] = [dict(n=k, p=v) for k, v in wai.items() if not HOLD.search(k)]
            parts = [s for r in rows for s in r.get("s", [])]
            a["mahele"] = next((s["mahele"] for s in parts if s.get("mahele") and fold(s["n"]).lower() == fold(n).lower()), None)
            places = collections.OrderedDict()
            for s in parts:
                for pl in s.get("places", []):
                    if pl.get("g") in KINDS and not HOLD.search(pl["n"]) and not HOLD.search(pl.get("f", "")):
                        places.setdefault(pl["g"], [])
                        if pl["n"] not in [x[0] for x in places[pl["g"]]]: places[pl["g"]].append((pl["n"], pl.get("f", "")))
            a["places"] = places
            seen = collections.Counter()
            for i in a["ids"]:
                for ti, c in life["ahupuaa"].get(i, {}).get("t", []): seen[life["taxa"][ti][2]] += c
            a["life"] = seen.most_common()
            a["beaches"] = [(b[0], b[1]) for b in bl if any(inside(b[3], b[2], g) for g in a["geoms"])]
            for sci, c in a["life"]: species[sci]["where"].setdefault(key, []).append((c, a))
            ahus.append(a)
    for s in species.values():
        s["name"] = s["hw"] or s["en"]
        for k in s["where"]: s["where"][k].sort(key=lambda x: -x[0])
        s["seen"] = sum(c for w in s["where"].values() for c, _ in w)
    fetched = json.loads((ROOT / "culture/life/kauai.json").read_text(encoding="utf-8"))["fetched"]
    return ahus, species, fetched


# ── index gates ─────────────────────────────────────────────────────────────
def ahu_missing(a):
    """What an ahupuaʻa page still lacks before it may be indexed."""
    miss = []
    if not a["acres"]: miss.append("size")
    if not a["ft"]: miss.append("elevation")
    depth = sum([bool(a["wai"]), bool(a["mahele"]), len(a["life"]) >= 3, bool(a["places"]), bool(a["beaches"])])
    if depth < 3: miss.append("three of streams, Māhele, species, place names, beaches")
    return miss


def sp_missing(s):
    miss = []
    if not s["where"]: miss.append("a place it was recorded")
    if not (s["note"] or (s["art"] and sum(len(w) for w in s["where"].values()) >= 3)): miss.append("notes, or a drawing and three places")
    return miss


# ── the word grid ───────────────────────────────────────────────────────────
def write_grid(ahus, species):
    """One row per page with the phrases people search. Phrases are added only where the record can answer them."""
    rows = []
    for a in ahus:
        n, isl = fold(a["name"]).lower(), fold(ISLANDS[a["island"]]["label"]).lower()
        kw = [f"{n} ahupuaa", f"what moku is {n} in", f"{n} {isl} ahupuaa map", "what is an ahupuaa"]
        if a["acres"]: kw.append(f"how big is {n} ahupuaa")
        if a["ft"]: kw.append(f"{n} elevation")
        if a["rain"]: kw.append(f"how much rain does {n} get")
        if a["wai"]: kw.append(f"{n} streams")
        if a["mahele"]: kw.append(f"{n} mahele")
        if a["life"]: kw.append(f"native plants and animals in {n}")
        if a["places"]: kw.append(f"place names in {n}")
        if a["beaches"]: kw += [f"beaches in {n}"] + [f"what ahupuaa is {fold(b[1]).lower()} in" for b in a["beaches"]]
        rows.append(("ahupuaa", ISLANDS[a["island"]]["label"], a["slug"], a["name"], len(kw), "; ".join(kw)))
    for s in sorted(species.values(), key=lambda x: x["slug"]):
        n = fold(s["name"]).lower()
        kw = [f"{n} hawaii", f"{n} scientific name", f"is {n} endemic to hawaii"]
        if s["hw"] and s["en"]: kw += [f"hawaiian name for {fold(s['en']).lower()}", f"{n} in english"]
        for k in s["where"]: kw.append(f"where to see {n} on {fold(ISLANDS[k]['label']).lower()}")
        if s["note"] and s["note"].get("hk"): kw.append(f"what did hawaiians use {n} for")
        if s["note"] and s["note"].get("wild"): kw.append(f"{n} facts")
        rows.append(("species", "", s["slug"], s["name"], len(kw), "; ".join(kw)))
    with GRID.open("w", encoding="utf-8", newline="") as f:
        w = csv.writer(f); w.writerow(["type", "island", "slug", "name", "keyword_count", "keywords"]); w.writerows(rows)
    return len(rows)


def load_grid():
    with GRID.open(encoding="utf-8") as f:
        return {(r["type"], r["island"], r["slug"]): [k.strip() for k in r["keywords"].split(";")] for r in csv.DictReader(f)}


def has(kw, *parts):
    return any(all(p in k for p in parts) for k in kw)


# ── page parts ──────────────────────────────────────────────────────────────
def ahu_url(a): return f"/ahupuaa/{ISLANDS[a['island']]['dir']}/{a['slug']}"
def sp_url(s): return f"/native-species/{s['slug']}"


def shell(title, desc, url, og, ld, crumbs, body, miss, style):
    head = T.HEAD.format(title=e(fit(title)), desc=e(desc), url=url, og=e(og), ld=json.dumps(ld, ensure_ascii=False), style=style,
                         robots='\n<meta name="robots" content="noindex,follow">' if miss else "")
    nav = " &rsaquo; ".join(f'<a href="{u}">{e(t)}</a>' if u else e(t) for t, u in crumbs)
    head = head.replace("<style></style>", f'<link rel="stylesheet" href="/{STYLE_FILE}">')
    return head + f"""<body>
<div class="wrap">
<header class="top">
  <a href="/"><img class="logo" src="/icons/logo-128.webp" width="42" height="42" alt=""><span class="brand">OceanSafe<small>Hawaiʻi land and native life</small></span></a>
</header>
<nav class="crumb">{nav}</nav>
{body}
<footer>
  <p><strong>OceanSafe</strong> is a free, no-login guide for Hawaiʻi visitors. Every line on this page is read from the named public source beside it. Sacred sites are not listed.</p>
  <p style="margin-top:8px"><a href="/ahupuaa/">Ahupuaʻa</a> &middot; <a href="/native-species/">Native species</a> &middot; <a href="/today/">Kauaʻi beaches</a> &middot; <a href="/oahu/today/">Oʻahu</a> &middot; <a href="/maui/today/">Maui</a> &middot; <a href="/big-island/today/">Hawaiʻi Island</a> &middot; <a href="/about">About</a></p>
</footer>
</div>
</body>
</html>
"""


def crumbs_ld(items):
    return {"@type": "BreadcrumbList", "itemListElement": [
        {"@type": "ListItem", "position": i + 1, "name": t, "item": SITE + u} for i, (t, u) in enumerate(items)]}


def faq_parts(qa):
    if not qa: return "", None
    h = ('<section class="faq">\n  <h2 class="sh">Questions people ask</h2>\n  <dl>'
         + "".join(f"<dt>{e(q)}</dt><dd>{e(a)}</dd>" for q, a in qa) + "</dl>\n</section>\n")
    return h, {"@type": "FAQPage", "mainEntity": [{"@type": "Question", "name": q, "acceptedAnswer": {"@type": "Answer", "text": a}} for q, a in qa]}


def sp_cards(items, species, fetched=None):
    out = []
    for sci, c in items:
        s = species[sci]
        img = f'<img src="/culture/life/art/{s["art"]}.webp" alt="" width="46" height="46" loading="lazy">' if s["art"] else ""
        out.append(f'<a href="{sp_url(s)}">{img}<span><b>{e(s["name"])}</b><small>{e(GROUP_ONE[s["grp"]])} &middot; {c} sighting{"" if c == 1 else "s"}</small></span></a>')
    return '<div class="sp">' + "".join(out) + "</div>"


def src_list(keys):
    return ('<section>\n  <h2 class="sh">Where this comes from</h2>\n  <ul class="src">'
            + "".join(f'<li><a href="{SRC[k][1]}" rel="noopener">{e(SRC[k][0])}</a></li>' for k in keys) + "</ul>\n</section>\n")


# ── ahupuaʻa page ───────────────────────────────────────────────────────────
def mahele_text(a):
    m = a["mahele"]
    if not m: return ""
    what = {"gov": "Government land", "crown": "Crown land", "kept": "konohiki land" + (f", kept by {m['who']}" if m.get("who") else "")}[m["k"]]
    return f"At the 1848 Māhele {a['name']} became {what}."


def land_text(a):
    out = []
    if a["ft"]:
        out.append((f"It runs from the shore up to about {r10(a['ft'][1])} ft" if a["ft"][0] < 20
                    else f"It lies inland, from about {r10(a['ft'][0])} to {r10(a['ft'][1])} ft") + ".")
    if a["rain"]:
        out.append((f"Average yearly rain is about {a['rain'][0]} inches" if a["rain"][0] == a["rain"][1]
                    else f"Average yearly rain runs from under {a['rain'][0]} inches where it is driest to over {a['rain'][1]} where it is wettest") + ".")
    return out


def ahu_page(a, species, kw, peers, fetched, style):
    isl = ISLANDS[a["island"]]
    name, url = a["name"], SITE + ahu_url(a)
    used = ["gis"]
    intro = f"{name} is an ahupuaʻa in the moku of {a['moku']} on {isl['label']}." + (f" The State boundary layer gives it about {a['acres']:,} acres." if a["acres"] else "")
    facts = [("Island", isl["label"], "gis"), ("Moku", a["moku"], "gis")]
    if a["acres"]: facts.append(("Size", f"About {a['acres']:,} acres", "gis"))
    land = land_text(a)
    if a["ft"]: facts.append(("Ridge to shore", land[0], "usgs")); used.append("usgs")
    if a["rain"]: facts.append(("Rain", land[-1], "rain")); used.append("rain")
    if a["wai"]:
        facts.append(("Streams", ", ".join(w["n"] + (" (flows all year)" if w["p"] else " (not year-round)") for w in a["wai"]) + ".", "dar")); used.append("dar")
    mh = mahele_text(a)
    if mh: facts.append(("1848 Māhele", mh + " People are named as the record spells them.", "mah")); used.append("mah")
    facts_html = "".join(f'<div class="fact"><b>{e(k)}</b><span>{e(v)}{cite(c)}</span></div>' for k, v, c in facts)

    life_html = ""
    if a["life"]:
        used.append("inat")
        total = sum(c for _, c in a["life"])
        life_html = (f'<section>\n  <h2 class="sh">Native plants and animals recorded in {e(name)}</h2>\n'
                     f'  <p style="font-size:14.5px;color:#33403f">{len(a["life"])} species found only in Hawaiʻi have checked sightings inside this ahupuaʻa, {total:,} sightings in all as of {fetched}. '
                     f'This shows where people have recorded them, not everywhere they live. Sightings with hidden locations are left out.{cite("inat")}</p>\n'
                     + sp_cards(a["life"][:12], species) + "\n</section>\n")
    places_html = ""
    if a["places"]:
        used.append("soe")
        places_html = (f'<section>\n  <h2 class="sh">Place names inside {e(name)}</h2>\n'
                       f'  <p style="font-size:14.5px;color:#33403f">Some of the names the Soehren catalog lists here, by kind. Sacred sites are not listed on this page.{cite("soe")}</p>\n'
                       + "".join(f'<div class="fact"><b>{e(KINDS[g])}</b><span>{e(", ".join(n for n, _ in v))}</span></div>' for g, v in a["places"].items())
                       + "\n</section>\n")
    beach_html = ""
    if a["beaches"]:
        used.append("os")
        beach_html = (f'<div class="crosslinks">\n  <div class="lbl">Beaches inside {e(name)}, with conditions today</div>\n  <div class="chips">'
                      + "".join(f'<a class="chip" href="/{isl["beaches"]}/{b[0]}">{e(b[1])}</a>' for b in a["beaches"]) + "</div>\n</div>\n")

    qa = []
    if has(kw, "what moku is"): qa.append((f"What moku is {name} in?", f"{name} is in the moku of {a['moku']} on {isl['label']}, by the State of Hawaiʻi ahupuaʻa boundary layer."))
    if has(kw, "how big") and a["acres"]: qa.append((f"How big is the {name} ahupuaʻa?", f"About {a['acres']:,} acres, by the State of Hawaiʻi ahupuaʻa boundary layer."))
    if has(kw, "elevation") and a["ft"]: qa.append((f"How high does {name} go?", land[0] + " Elevation is from the U.S. Geological Survey 3D Elevation Program."))
    if has(kw, "how much rain") and a["rain"]: qa.append((f"How much rain does {name} get?", land[-1] + " This is from the Rainfall Atlas of Hawaiʻi."))
    if has(kw, "streams") and a["wai"]:
        yr = [w["n"] for w in a["wai"] if w["p"]]
        qa.append((f"What streams run through {name}?", ", ".join(w["n"] for w in a["wai"]) + ". " + (f"{len(yr)} of {len(a['wai'])} flow all year. " if yr else "None is listed as flowing all year. ")
                   + "This is from the DLNR Division of Aquatic Resources streams layer."))
    if has(kw, "mahele") and mh: qa.append((f"What happened to {name} at the 1848 Māhele?", mh + " This is from the Māhele Book and Land Commission Award records, as indexed in the Soehren catalog."))
    if has(kw, "native plants and animals") and a["life"]:
        top = ", ".join(species[s]["name"] for s, _ in a["life"][:5])
        qa.append((f"What native plants and animals have been recorded in {name}?",
                   f"{len(a['life'])} species found only in Hawaiʻi have research grade sightings on iNaturalist inside {name}. The most recorded: {top}."))
    for b in a["beaches"]:
        if has(kw, "what ahupuaa is " + fold(b[1]).lower()):
            qa.append((f"What ahupuaʻa is {b[1]} in?", f"{b[1]} sits inside the {name} ahupuaʻa, moku of {a['moku']}, by the State of Hawaiʻi ahupuaʻa boundary layer."))
    if has(kw, "what is an ahupuaa"):
        qa.append(("What is an ahupuaʻa?", "The National Park Service describes ahupuaʻa as named land sections that were the basic units of agricultural production. Each one sits inside a larger district called a moku."))
        used.append("nps")
    faq_html, faq_ld = faq_parts(qa)

    where = f"{a['moku']}, {isl['label']}" if (name, a["island"]) in SAME_NAME else isl["label"]   # two ʻĀpua on Hawaiʻi Island
    title = f"{name} ahupuaʻa, {where}: moku, size, streams and native species | OceanSafe"
    # its own figures, not a list of headings that 293 other pages share
    is_ = f"{name} ahupuaʻa in the moku of {a['moku']}, {isl['label']}"
    size = f"about {a['acres']:,} acres" if a["acres"] else ""
    high = (f"from the shore up to about {r10(a['ft'][1])} ft" if a["ft"][0] < 20 else f"from about {r10(a['ft'][0])} to {r10(a['ft'][1])} ft") if a["ft"] else ""
    first = is_ + "".join(f"{sep}{x}" for sep, x in zip((": ", ", "), [x for x in (size, high) if x])) + "."
    whole = [w["n"] for w in a["wai"] or [] if not re.search(r" \w$", w["n"])]      # the State layer cuts one name: "Kawaiaholehole G"
    wai = [f" Streams: {', '.join(whole[:n])}{' and more' if len(a['wai']) > min(n, len(whole)) else ''}." for n in (3, 2, 1)] if whole else [""]
    top = [species[x]["name"] for x, _ in a["life"][:2]] if a["life"] else []
    n = len(a["life"] or [])
    life = ([f" {n} species found only in Hawaiʻi recorded{', ' + ' and '.join(top) + ' the most' if n > 2 and len(top) == 2 else ''}.", f" {n} native species recorded."] if n > 1
            else [f" {top[0]} recorded."] if n else [""])
    desc = pick(*(first + w + x for x in life for w in wai), *(first + w for w in wai), *(first + x for x in life), first)
    crumbs = [("Home", "/"), ("Ahupuaʻa", "/ahupuaa/"), (isl["label"], f"/ahupuaa/{isl['dir']}/"), (name, None)]
    ld = {"@context": "https://schema.org", "@graph": [
        {"@type": "WebPage", "name": f"{name} ahupuaʻa, {isl['label']}", "url": url, "dateModified": TODAY,
         "isPartOf": {"@type": "WebSite", "name": "OceanSafe", "url": SITE + "/"}, "about": {"@type": "Place", "name": f"{name} ahupuaʻa"}},
        crumbs_ld([("Home", "/"), ("Ahupuaʻa", "/ahupuaa/"), (isl["label"], f"/ahupuaa/{isl['dir']}/"), (name, ahu_url(a))]),
        {"@type": "Place", "name": f"{name} ahupuaʻa", "containedInPlace": {"@type": "Place", "name": f"Moku of {a['moku']}, {isl['label']}, Hawaiʻi"}}]}
    if faq_ld: ld["@graph"].append(faq_ld)
    chips = "".join(f'<a class="chip" href="{ahu_url(p)}">{e(p["name"])}</a>' for p in peers[:10])
    body = f"""
<span class="shore-tag">Moku of {e(a['moku'])}</span>
<h1>{e(name)} ahupuaʻa, {e(isl['label'])}</h1>
<p class="intro">{e(intro)}{cite("gis")}</p>

<a class="cta" href="/?island={a['island']}">See {e(name)} on the OceanSafe map →<small>Open the map, tap the kalo leaf button for the Culture layer, then tap {e(name)}. Free, no signup</small></a>

<section>
  <h2 class="sh">{e(name)} at a glance</h2>
  {facts_html}
</section>

{life_html}{places_html}{beach_html}{faq_html}
<div class="care">Names follow the State of Hawaiʻi boundary layer. This page lists land, water and living things only. Sacred sites are not listed, and place name meanings are left to the published dictionaries.</div>
{src_list(dict.fromkeys(used))}
<div class="crosslinks">
  <div class="lbl">More ahupuaʻa in the moku of {e(a['moku'])}</div>
  <div class="chips">{chips}<a class="chip" href="/ahupuaa/{isl['dir']}/">All {e(isl['label'])} ahupuaʻa</a></div>
</div>
"""
    miss = ahu_missing(a)
    return shell(title, desc, url, f"{name} ahupuaʻa, {isl['label']}", ld, crumbs, body, miss, style), miss


SAME_NAME = set()


# ── species page ────────────────────────────────────────────────────────────
def sp_page(s, kw, peers, fetched, style):
    name, url = s["name"], SITE + sp_url(s)
    both = f"{s['hw']} ({s['en']})" if s["hw"] and s["en"] else s["name"]
    used = ["inat"]
    facts = []
    if s["hw"] and s["en"]: facts += [("Hawaiian name", s["hw"]), ("English name", s["en"])]
    else: facts.append(("Name", s["name"]))
    facts += [("Scientific name", s["sci"]), ("Kind", f"{GROUP_ONE[s['grp']]} found only in Hawaiʻi")]
    if s["seen"]: facts.append(("Checked sightings", f"{s['seen']:,} inside mapped ahupuaʻa on {len(s['where'])} island{'' if len(s['where']) == 1 else 's'}, as of {fetched}"))
    facts_html = "".join(f'<div class="fact"><b>{e(k)}</b><span>{e(v)}{cite("inat")}</span></div>' for k, v in facts)
    art = f'<img src="/culture/life/art/{s["art"]}.webp" alt="Drawing of {e(name)} ({e(s["sci"])})" width="120" height="120">' if s["art"] else ""
    kind = GROUP_ONE[s["grp"]].lower()
    lead = f"{name} ({s['sci']}) is {'an' if kind[0] in 'aeiou' else 'a'} {kind} found only in Hawaiʻi."
    if s["seen"]:
        lead += (f" iNaturalist holds {s['seen']:,} checked sightings of it inside mapped ahupuaʻa on "
                 f"{len(s['where'])} island{'' if len(s['where']) == 1 else 's'}, as of {fetched}.")
    photo = ""
    ph = s["photo"]
    if ph and len(ph) >= 4 and ph[1] and ph[2] in ("cc0", "cc-by", "cc-by-sa"):
        wh = PHOTO_SIZES.get(ph[1])  # room for the photo before it loads, so the text below does not jump
        dims = f' width="{wh[0]}" height="{wh[1]}" style="height:auto"' if wh else ""
        photo = (f'<div class="photo"><img src="{e(ph[1])}"{dims} alt="Photo of {e(name)}" loading="lazy">'
                 f'<p class="cite">Photo: {e(ph[3])}, {e(ph[2].upper())}, via <a href="https://www.inaturalist.org/taxa/{ph[0]}" rel="noopener">iNaturalist</a></p></div>')
    elif ph:
        photo = f'<p class="cite" style="margin-top:8px"><a href="https://www.inaturalist.org/taxa/{ph[0]}" rel="noopener">See photos of {e(name)} on iNaturalist</a></p>'

    art_note = ""
    if s["art"]:
        art_note = ('<p class="cite">The drawing is an illustration made with AI.'
                    + (" Use the photo to identify it." if "<img" in photo else "") + "</p>")

    note_html = ""
    n = s["note"]
    if n:
        SRC["note:" + s["sci"]] = (n["src"], n["url"]); used.append("note:" + s["sci"])
        if n.get("hk"):
            note_html += ('<section>\n  <h2 class="sh">Hawaiian knowledge</h2>\n  <ul class="note">' + "".join(f"<li>{e(x)}</li>" for x in n["hk"])
                          + f'</ul>\n  <p class="cite">Source: <a href="{e(n["url"])}" rel="noopener">{e(n["src"])}</a></p>\n</section>\n')
        if n.get("wild"):
            note_html += ('<section>\n  <h2 class="sh">Natural history</h2>\n  <ul class="note">' + "".join(f"<li>{e(x)}</li>" for x in n["wild"])
                          + f'</ul>\n  <p class="cite">Source: <a href="{e(n["url"])}" rel="noopener">{e(n["src"])}</a></p>\n</section>\n')

    where_html = ""
    if s["where"]:
        rows = ""
        for k, w in s["where"].items():
            isl = ISLANDS[k]
            rows += (f'<tr><td><a href="/native-species/{isl["dir"]}/">{e(isl["label"])}</a></td><td>'
                     + ", ".join(f'<a href="{ahu_url(a)}">{e(a["name"])}</a> ({c})' for c, a in w[:6])
                     + (f" and {len(w) - 6} more" if len(w) > 6 else "") + "</td></tr>")
        where_html = (f'<section>\n  <h2 class="sh">Where {e(name)} has been recorded</h2>\n'
                      f'  <p style="font-size:14.5px;color:#33403f">Ahupuaʻa with the most checked sightings, with the count beside each. This shows where people have recorded it, not everywhere it lives. '
                      f'Sightings with hidden locations are left out.{cite("inat")}</p>\n'
                      f'  <table class="rd"><tr><th>Island</th><th>Ahupuaʻa</th></tr>{rows}</table>\n</section>\n')

    qa = []
    if s["hw"] and s["en"] and has(kw, "hawaiian name for"):
        qa.append((f"What is the Hawaiian name for the {s['en']}?", f"{s['hw']}. Its scientific name is {s['sci']}. Names are as iNaturalist lists them."))
    if has(kw, "scientific name"): qa.append((f"What is the scientific name of {name}?", f"{s['sci']}."))
    if has(kw, "endemic"): qa.append((f"Is {name} found only in Hawaiʻi?", f"Yes. iNaturalist lists {s['sci']} as endemic to Hawaiʻi, which means it lives nowhere else on its own."))
    for k, w in s["where"].items():
        lab = ISLANDS[k]["label"]
        if has(kw, "where to see", fold(lab).lower()):
            qa.append((f"Where has {name} been seen on {lab}?",
                       "The most checked sightings are in " + ", ".join(f"{a['name']} ({a['moku']})" for c, a in w[:4])
                       + ". This is from research grade iNaturalist observations with open locations, and shows where people recorded it, not everywhere it lives."))
    if n and n.get("hk") and has(kw, "what did hawaiians use"):
        qa.append((f"What did Hawaiians use {name} for?", " ".join(n["hk"][:2]) + f" This is from the {n['src']}."))
    faq_html, faq_ld = faq_parts(qa)

    shown = f"{both}, {s['sci']}" if both in SAME_NAME else both   # several species share a Hawaiian name
    title = f"{shown}: where it has been seen in Hawaiʻi and what it is | OceanSafe"
    is_ = f"{both}, {s['sci']}: { {'I': 'an insect or spider', 'O': 'sea life'}.get(s['grp'], 'a ' + GROUP_ONE[s['grp']].lower())} found only in Hawaiʻi. "
    more = " Hawaiian knowledge and natural history." if n else ""
    seen = sorted(((c, a["name"], ISLANDS[k]["label"]) for k, w in s["where"].items() for c, a in w), key=lambda x: (-x[0], x[1]))
    spots = [" and ".join(f"{x[1]} ({x[2]})" for x in seen[:m]) for m in (3, 2, 1) if len(seen) >= m]
    if len(seen) >= 3: spots[0] = f"{seen[0][1]} ({seen[0][2]}), " + " and ".join(f"{x[1]} ({x[2]})" for x in seen[1:3])
    desc = pick(*(f"{is_}Recorded in {p}{', among other places' if len(seen) > p.count('(') else ''}.{m}" for p in spots for m in (more, "")),
                *(is_ + x for x in ("Where it has been recorded on each island, from named sources.", "Where it has been recorded on each island.")))
    crumbs = [("Home", "/"), ("Native species", "/native-species/"), (name, None)]
    ld = {"@context": "https://schema.org", "@graph": [
        {"@type": "WebPage", "name": both, "url": url, "dateModified": TODAY, "isPartOf": {"@type": "WebSite", "name": "OceanSafe", "url": SITE + "/"},
         "about": {"@type": "Taxon", "name": s["sci"], "alternateName": [x for x in (s["hw"], s["en"]) if x], "taxonRank": "species"}},
        crumbs_ld([("Home", "/"), ("Native species", "/native-species/"), (name, sp_url(s))])]}
    if faq_ld: ld["@graph"].append(faq_ld)
    chips = "".join(f'<a class="chip" href="{sp_url(p)}">{e(p["name"])}</a>' for p in peers[:10])
    sub = f"{e(s['en'])} &middot; " if s["hw"] and s["en"] else ""
    body = f"""
<span class="shore-tag">{e(GROUP_ONE[s['grp']])} found only in Hawaiʻi</span>
<div class="hero">{art}<div><h1>{e(name)}</h1><p class="intro" style="margin-top:4px">{sub}<i>{e(s['sci'])}</i></p></div></div>
<p class="intro">{e(lead)}</p>
{art_note}{photo}
<section>
  <h2 class="sh">{e(name)} at a glance</h2>
  {facts_html}
</section>

{note_html}{where_html}
<a class="cta" href="/">See which native species have been recorded where you are standing →<small>Open the OceanSafe map and tap the kalo leaf button for the Culture layer. Free, no signup</small></a>

{faq_html}
<div class="care">Please look without picking or touching.</div>
{src_list(dict.fromkeys(used))}
<div class="crosslinks">
  <div class="lbl">More {e(GROUPS[s['grp']].lower())} found only in Hawaiʻi</div>
  <div class="chips">{chips}<a class="chip" href="/native-species/">All native species</a></div>
</div>
"""
    miss = sp_missing(s)
    return shell(title, desc, url, both, ld, crumbs, body, miss, style), miss


# ── hubs ────────────────────────────────────────────────────────────────────
def hub_ld(name, path, crumbs):
    return {"@context": "https://schema.org", "@graph": [
        {"@type": "CollectionPage", "name": name, "url": SITE + path, "dateModified": TODAY, "isPartOf": {"@type": "WebSite", "name": "OceanSafe", "url": SITE + "/"}},
        crumbs_ld(crumbs)]}


def ahu_island_hub(key, ahus, style):
    isl = ISLANDS[key]
    mine = [a for a in ahus if a["island"] == key]
    moku = collections.OrderedDict()
    for a in sorted(mine, key=lambda x: (fold(x["moku"]), fold(x["name"]))): moku.setdefault(a["moku"], []).append(a)
    path = f"/ahupuaa/{isl['dir']}/"
    secs = ""
    for mk, rows in moku.items():
        secs += (f'<section>\n  <h2 class="sh">Moku of {e(mk)}: {len(rows)} ahupuaʻa</h2>\n  <table class="rd"><tr><th>Ahupuaʻa</th><th>Acres</th><th>Streams</th><th>Native species recorded</th></tr>'
                 + "".join(f'<tr><td><a href="{ahu_url(a)}">{e(a["name"])}</a></td><td>{a["acres"]:,}</td><td>{len(a["wai"]) or ""}</td><td>{len(a["life"]) or ""}</td></tr>' for a in rows)
                 + "</table>\n</section>\n")
    title = f"Ahupuaʻa of {isl['label']}: all {len(mine)} by moku, with size, streams and native species | OceanSafe"
    desc = f"Every ahupuaʻa on {isl['label']}, grouped by its moku, with acres, streams and the native species recorded in each. From named public sources."
    body = f"""
<h1>Ahupuaʻa of {e(isl['label'])}</h1>
<p class="intro">{e(isl['label'])} has {len(mine)} ahupuaʻa in {len(moku)} moku in the State boundary layer. Pick one to see its size, ridge to shore, rain, streams, the 1848 Māhele and the native species recorded there.{cite("gis")}</p>
<a class="cta" href="/?island={key}">Find the ahupuaʻa you are standing in →<small>Open the OceanSafe map and tap the kalo leaf button for the Culture layer. Free, no signup</small></a>
{secs}{src_list(["gis", "dar", "inat"])}
<div class="crosslinks"><div class="lbl">Other islands</div><div class="chips">{"".join(f'<a class="chip" href="/ahupuaa/{v["dir"]}/">{e(v["label"])}</a>' for k, v in ISLANDS.items() if k != key)}<a class="chip" href="/native-species/{isl['dir']}/">Native species on {e(isl['label'])}</a></div></div>
"""
    crumbs = [("Home", "/"), ("Ahupuaʻa", "/ahupuaa/"), (isl["label"], None)]
    return shell(title, desc, SITE + path, f"Ahupuaʻa of {isl['label']}", hub_ld(f"Ahupuaʻa of {isl['label']}", path, [("Home", "/"), ("Ahupuaʻa", "/ahupuaa/"), (isl["label"], path)]),
                 crumbs, body, [], style)


def ahu_root_hub(ahus, style):
    rows = "".join(f'<tr><td><a href="/ahupuaa/{v["dir"]}/">{e(v["label"])}</a></td><td>{len({a["moku"] for a in ahus if a["island"] == k})}</td><td>{sum(1 for a in ahus if a["island"] == k)}</td></tr>'
                   for k, v in ISLANDS.items())
    qa = [("What is an ahupuaʻa?", "The National Park Service describes ahupuaʻa as named land sections that were the basic units of agricultural production. Each one sits inside a larger district called a moku."),
          ("How do I find out which ahupuaʻa I am in?", "Open the OceanSafe map, tap the kalo leaf button to turn on the Culture layer, and tap the place where you are. The boundaries drawn are the State of Hawaiʻi ahupuaʻa layer.")]
    faq_html, faq_ld = faq_parts(qa)
    ld = hub_ld("Ahupuaʻa of Hawaiʻi", "/ahupuaa/", [("Home", "/"), ("Ahupuaʻa", "/ahupuaa/")]); ld["@graph"].append(faq_ld)
    body = f"""
<h1>Ahupuaʻa of Hawaiʻi: find the one you are standing in</h1>
<p class="intro">An ahupuaʻa is a named section of land. The National Park Service describes them as the basic units of agricultural production, each inside a larger district called a moku.{cite("nps")} These pages cover the {len(ahus)} ahupuaʻa on Kauaʻi, Oʻahu, Maui and Hawaiʻi Island in the State boundary layer.{cite("gis")}</p>
<a class="cta" href="/">Find the ahupuaʻa you are standing in →<small>Open the OceanSafe map and tap the kalo leaf button for the Culture layer. Free, no signup</small></a>
<section>
  <h2 class="sh">By island</h2>
  <table class="rd"><tr><th>Island</th><th>Moku</th><th>Ahupuaʻa</th></tr>{rows}</table>
</section>
{faq_html}
<div class="care">These pages list land, water and living things only. Sacred sites are not listed, and place name meanings are left to the published dictionaries.</div>
{src_list(["gis", "nps", "usgs", "rain", "dar", "mah", "soe", "inat"])}
<div class="crosslinks"><div class="lbl">Also</div><div class="chips"><a class="chip" href="/native-species/">Native species of Hawaiʻi</a></div></div>
"""
    return shell("Ahupuaʻa of Hawaiʻi: what they are and which one you are in | OceanSafe",
                 "What an ahupuaʻa is, and every ahupuaʻa on Kauaʻi, Oʻahu, Maui and Hawaiʻi Island by moku, with size, streams, the 1848 Māhele and native species.",
                 SITE + "/ahupuaa/", "Ahupuaʻa of Hawaiʻi", ld, [("Home", "/"), ("Ahupuaʻa", None)], body, [], style)


def sp_hub(species, key, fetched, style):
    """key None: every species. Otherwise the species recorded on one island."""
    isl = ISLANDS.get(key)
    path = f"/native-species/{isl['dir']}/" if isl else "/native-species/"
    pool = [s for s in species.values() if (key in s["where"] if isl else True)]
    count = (lambda s: sum(c for c, _ in s["where"].get(key, []))) if isl else (lambda s: s["seen"])
    secs = ""
    for g, label in GROUPS.items():
        rows = sorted([s for s in pool if s["grp"] == g], key=lambda s: -count(s))
        if not rows: continue
        secs += (f'<section>\n  <h2 class="sh">{e(label)}: {len(rows)}</h2>\n'
                 + sp_cards([(s["sci"], count(s)) for s in rows], species) + "\n</section>\n")
    where = f"on {isl['label']}" if isl else "in Hawaiʻi"
    h1 = f"Native plants and animals to look for {where}"
    title = f"{h1}: {len(pool)} species found only in Hawaiʻi | OceanSafe"
    desc = pick(f"{len(pool)} plants, birds, fish and other species found only in Hawaiʻi, with checked sightings {where}: names, drawings and where each has been recorded.",
                f"{len(pool)} species found only in Hawaiʻi, with checked sightings {where}: names, drawings and where each has been recorded.")
    other = "".join(f'<a class="chip" href="/native-species/{v["dir"]}/">{e(v["label"])}</a>' for k, v in ISLANDS.items() if k != key)
    body = f"""
<h1>{e(h1)}</h1>
<p class="intro">{len(pool)} species found only in Hawaiʻi have checked sightings inside mapped ahupuaʻa {e(where)}, as of {fetched}. Most recorded first in each group. This shows what people have recorded, not everything that lives here.{cite("inat")}</p>
<a class="cta" href="/{'?island=' + key if isl else ''}">See what has been recorded where you are standing →<small>Open the OceanSafe map and tap the kalo leaf button for the Culture layer. Free, no signup</small></a>
{secs}
<div class="care">Please look without picking or touching.</div>
{src_list(["inat"])}
<div class="crosslinks"><div class="lbl">{'Other islands' if isl else 'By island'}</div><div class="chips">{other}{'<a class="chip" href="/native-species/">All islands</a><a class="chip" href="/ahupuaa/' + isl['dir'] + '/">Ahupuaʻa of ' + e(isl['label']) + '</a>' if isl else '<a class="chip" href="/ahupuaa/">Ahupuaʻa of Hawaiʻi</a>'}</div></div>
"""
    cr = [("Home", "/"), ("Native species", "/native-species/" if isl else None)] + ([(isl["label"], None)] if isl else [])
    cl = [("Home", "/"), ("Native species", "/native-species/")] + ([(isl["label"], path)] if isl else [])
    return path, shell(title, desc, SITE + path, h1, hub_ld(h1, path, cl), cr, body, [], style)


# ── main ────────────────────────────────────────────────────────────────────
# ── the assistant connector's copy ──────────────────────────────────────────
def write_assistant(ahus, species, fetched):
    """Compact ahupuaʻa and species records for netlify/functions/mcp.mjs (data/culture.json).
    Same records and the same holds as the pages: nothing the pages leave out goes out here."""
    def ring_box(g):
        pts = [pt for poly in (g["coordinates"] if g["type"] == "MultiPolygon" else [g["coordinates"]]) for pt in poly[0]]
        return min(p[0] for p in pts), min(p[1] for p in pts), max(p[0] for p in pts), max(p[1] for p in pts)
    A = []
    for a in ahus:
        boxes = [ring_box(g) for g in a["geoms"]]
        lon = (min(b[0] for b in boxes) + max(b[2] for b in boxes)) / 2
        lat = (min(b[1] for b in boxes) + max(b[3] for b in boxes)) / 2
        A.append(dict(
            island=a["island"], name=a["name"], moku=a["moku"], slug=a["slug"], acres=r10(a["acres"]) if a["acres"] else None,
            lat=round(lat, 4), lon=round(lon, 4), ft=a["ft"], rain=a["rain"],
            streams=[w["n"] for w in a["wai"]][:8], beaches=[dict(id=b[0], name=b[1]) for b in a["beaches"]][:12],
            species=[species[sci]["name"] for sci, _ in a["life"][:8]], page=SITE + ahu_url(a)))
    S = []
    for s in sorted(species.values(), key=lambda x: x["slug"]):
        if not s["where"]: continue
        S.append(dict(
            name=s["name"], hawaiian=s["hw"] or None, english=s["en"] or None, scientific=s["sci"], group=GROUP_ONE[s["grp"]], grp=s["grp"], slug=s["slug"],
            uses=[T.clean(x) for x in (s["note"] or {}).get("hk", [])] or None, about=[T.clean(x) for x in (s["note"] or {}).get("wild", [])] or None,
            notes_source=(s["note"] or {}).get("src"), notes_link=(s["note"] or {}).get("url"), sightings=s["seen"],
            where={k: [a["name"] for _, a in w[:5]] for k, w in s["where"].items()}, page=SITE + sp_url(s)))
    out = dict(fetched=fetched, ahupuaa=A, species=S)
    text = json.dumps(out, ensure_ascii=False, separators=(",", ":"))
    T.check("netlify/functions/data/culture.json", text)
    (ROOT / "netlify/functions/data/culture.json").write_text(text, encoding="utf-8")
    return f"{len(A)} ahupuaʻa, {len(S)} species"


def main():
    write = "--check" not in sys.argv
    ahus, species, fetched = load()
    if "--grid" in sys.argv:
        print(f"word grid rewritten: {write_grid(ahus, species)} rows"); return
    if "--assistant" in sys.argv:
        print(f"assistant culture data written: {write_assistant(ahus, species, fetched)}"); return
    grid = load_grid()
    names = collections.Counter([(a["name"], a["island"]) for a in ahus]
                                + [f"{x['hw']} ({x['en']})" if x["hw"] and x["en"] else x["name"] for x in species.values()])
    SAME_NAME.update(n for n, c in names.items() if c > 1)   # titles must differ, so these get the moku or the scientific name
    style = ""
    sheet = T.kauai_style() + CSS
    T.check(STYLE_FILE, sheet)
    if write: (ROOT / STYLE_FILE).write_text(sheet, encoding="utf-8")
    pages = collections.OrderedDict()     # path -> (html, missing)
    pages["ahupuaa/index.html"] = (ahu_root_hub(ahus, style), [])
    for key, isl in ISLANDS.items():
        pages[f"ahupuaa/{isl['dir']}/index.html"] = (ahu_island_hub(key, ahus, style), [])
        mine = [a for a in ahus if a["island"] == key]
        for a in mine:
            kw = grid.get(("ahupuaa", isl["label"], a["slug"]))
            if kw is None: sys.exit(f"no word grid row for {isl['label']} {a['slug']}; run with --grid")
            peers = [p for p in mine if p["moku"] == a["moku"] and p is not a and not ahu_missing(p)]
            path = f"ahupuaa/{isl['dir']}/{a['slug']}.html"
            if path in pages: sys.exit(f"two ahupuaʻa want {path}")
            pages[path] = ahu_page(a, species, kw, peers, fetched, style)
        p, h = sp_hub(species, key, fetched, style); pages[p.strip("/") + "/index.html"] = (h, [])
    p, h = sp_hub(species, None, fetched, style); pages["native-species/index.html"] = (h, [])
    for s in species.values():
        kw = grid.get(("species", "", s["slug"]))
        if kw is None: sys.exit(f"no word grid row for species {s['slug']}; run with --grid")
        peers = sorted([p for p in species.values() if p["grp"] == s["grp"] and p is not s and not sp_missing(p)], key=lambda p: -p["seen"])
        pages[f"native-species/{s['slug']}.html"] = sp_page(s, kw, peers, fetched, style)

    urls, held, wrote = [], 0, 0
    for path, (page, miss) in pages.items():
        T.check(path, page)
        if re.search(r"means? [\"“]|meaning of the name", page): raise ValueError(f"{path}: a name meaning made it into the page")
        if miss: held += 1
        else: urls.append(SITE + "/" + re.sub(r"(index)?\.html$", "", path))
        if write:
            out = ROOT / path; out.parent.mkdir(parents=True, exist_ok=True)
            wrote += T.write_page(out, page)
    added = T.update_sitemap(urls) if write else 0
    n_ahu = sum(1 for p in pages if p.startswith("ahupuaa/") and not p.endswith("index.html"))
    n_sp = sum(1 for p in pages if p.startswith("native-species/") and not p.endswith("index.html"))
    print(f"built {n_ahu} ahupuaʻa pages, {n_sp} species pages and {len(pages) - n_ahu - n_sp} hubs; "
          f"{len(urls)} open to search, {held} held back (noindex); {wrote} files written; {added} new sitemap entries")


if __name__ == "__main__":
    main()
