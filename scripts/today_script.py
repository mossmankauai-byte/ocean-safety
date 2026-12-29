#!/usr/bin/env python3
"""The live script on every beach today page: scripts/data/today_cond_script.js, with the shared matchers for
surf and flood alerts (scripts/nws_surf.inc.js, scripts/nws_flood.inc.js), the rule for the State's water advisories
(scripts/state_water.inc.js) and the beach's own values put in.

build_today_pages.py uses script() for the pages it builds. scripts/sync_nws_copies.py uses write_pages()
to put the same script on every today page, the hand kept Kauaʻi ones included. The one other thing it writes is
the beach's position in the page's structured data."""
import functools
import json
import pathlib
import re

ROOT = pathlib.Path(__file__).resolve().parent.parent
TREES = {"today": "kauai", "maui/today": "maui", "oahu/today": "oahu", "big-island/today": "hawaii"}
B_RE = re.compile(r"var B=(\{.*?\});")
SCRIPT_RE = re.compile(r"<script>\s*\(function\(\)\{\s*var B=\{.*?</script>", re.S)
ALT_RE = re.compile(r'<a class="alt"(?: style="display:none")? href="/([a-z/-]*today)/(\w+)"')
GEO_RE = re.compile(r'("geo": \{"@type": "GeoCoordinates", "latitude": )-?[\d.]+(, "longitude": )-?[\d.]+(?=\})')
SLOT = "/*__NWS_MATCH__*/\n"


@functools.lru_cache(None)
def beaches():
    """(island, id) -> what the matcher needs, from the app's own records. The `facing` already on these
    pages is 0 on most Kauaʻi ones, so it cannot be used to match an alert."""
    recs = json.loads((ROOT / "netlify/functions/data/beaches.json").read_text(encoding="utf-8"))["beaches"]
    app = (ROOT / "index.html").read_text(encoding="utf-8")
    zones = dict(re.findall(r"(\w+):'(HIZ\d{3})'", re.search(r"const BEACH_NWS_ZONE=\{([^}]*)\}", app)[1]))
    out = {}
    for r in recs:
        isl, i = r["island"], r["id"]
        if r["nws_zone"] != zones.get(i) or not isinstance(r["facing_deg"], (int, float)):
            raise SystemExit(f"{isl}/{i}: beaches.json and the app disagree on the NWS zone, or it has no facing. Run scripts/build_assistant_data.mjs")
        if isl == "kauai":
            rec = app[app.index("{id:'" + i + "',"):]
        else:
            rec = (ROOT / f"data/{isl}.js").read_text(encoding="utf-8")
            rec = rec[re.search(r'"?id"?: ?"' + i + '"', rec).start():]
        rec = re.split(r"[{,]\s*\"?id\"?: ?[\"']", rec[5:])[0]
        morph = re.search(r"\bmorph\"?: ?[\"'](\w+)", rec)
        more = re.search(r"\bswell_facing\"?: ?(\[[^\]]*\]|\d+)", rec)      # the further ways its waves come in, for the shore forecast
        # The same test as nwsWhy() in index.html: reef protected water gets the reef sentence. The rest is what the flood
        # matcher asks of a beach (_floodP in index.html): its pin, 3 km around it, and whether a stream reaches the sea there.
        # The State's water advisories name it by its id.
        out[isl, i] = {"id": i, "zone": r["nws_zone"], "facing": r["facing_deg"], "isl": isl,
                       "reef": bool(r["reef"] and morph and re.search("lagoon|reef", morph[1])),
                       "lat": r["lat"], "lon": r["lon"], "km": 3, "wet": r["stream_mouth"]}
        if more:
            more = json.loads(more[1])
            out[isl, i]["sf"] = more if isinstance(more, list) else [more]
    return out


@functools.lru_cache(None)
def pins():
    """(island, id) -> latitude and longitude of the beach's pin on the map. What is close by is measured from there and
    search engines are told that spot, so a page never keeps a position of its own: on Dec 27 2026, a day after the pins were
    corrected, 23 Kauaʻi pages still stood on the old ones, ʻAnini's 5 km away off Hanalei. The reading itself comes from our
    server by the beach's id, at the points in netlify/functions/data/card_points.mjs and PAGE_ONLY in wx.mjs."""
    recs = json.loads((ROOT / "netlify/functions/data/beaches.json").read_text(encoding="utf-8"))["beaches"]
    return {(r["island"], r["id"]): (r["lat"], r["lon"]) for r in recs}


@functools.lru_cache(None)
def shut():
    """(island, id) of every beach whose park is closed (park_closed on the app's record). No page suggests one."""
    recs = json.loads((ROOT / "netlify/functions/data/beaches.json").read_text(encoding="utf-8"))["beaches"]
    return {(r["island"], r["id"]) for r in recs if r.get("park_closed")}


def script(B, isl, beach, alt=None):
    """B: the page's values. alt: (island, id) of the beach the page suggests, when it has one. Without it the script
    keeps the link hidden, which is what a closed park gets."""
    B = {k: v for k, v in B.items() if k not in ("id", "nws", "alt")}
    B["id"] = beach                 # its name in the readings our server sends
    B["lat"], B["lon"] = pins()[isl, beach]
    B["nws"] = beaches()[isl, beach]
    if alt and alt not in shut():
        B["alt"] = beaches()[alt]
    js = (ROOT / "scripts/data/today_cond_script.js").read_text(encoding="utf-8")
    match = "".join((ROOT / f"scripts/{f}.inc.js").read_text(encoding="utf-8") for f in ("nws_surf", "nws_flood", "state_water"))
    if js.count(SLOT) != 1 or js.count("var B={};") != 1:
        raise SystemExit("scripts/data/today_cond_script.js lost its var B or its matcher slot")
    js = js.replace("var B={};", "var B=" + json.dumps(B, ensure_ascii=False) + ";").replace(SLOT, match)
    return re.sub(r"^\s*//.*\n", "", js, flags=re.M)      # comment lines stay in the sources


def write_pages(check=False):
    """Put the current script on every beach today page. Returns the pages that were out of date."""
    stale = []
    for tree, isl in TREES.items():
        for p in sorted((ROOT / tree).glob("*.html")):
            h = p.read_text(encoding="utf-8")
            if 'id="cond-body"' not in h:
                continue
            found = SCRIPT_RE.findall(h)
            if len(found) != 1:
                raise SystemExit(f"{p}: expected one conditions script, found {len(found)}")
            alt = ALT_RE.search(h)
            if not alt and 'class="alt"' in h:
                raise SystemExit(f"{p}: the suggested beach link could not be read")
            new = script(json.loads(B_RE.search(found[0])[1]), isl, p.stem, (TREES[alt[1]], alt[2]) if alt else None)
            new = h.replace(found[0], "<script>\n" + new + "</script>")
            lat, lon = pins()[isl, p.stem]
            new, n = GEO_RE.subn(lambda m: f"{m[1]}{lat}{m[2]}{lon}", new)
            if n != 1:
                raise SystemExit(f"{p}: expected one position in the structured data, found {n}")
            if new != h:
                stale.append(f"{tree}/{p.name}")
                if not check:
                    p.write_text(new, encoding="utf-8")
    return stale
