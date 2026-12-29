#!/usr/bin/env python3
"""Today pages for Kauaʻi and Hawaiʻi Island beaches that are in the app but have no page yet.

The Kauaʻi and Hawaiʻi Island pages were written by hand before build_today_pages.py
existed, and that script only builds Maui and Oʻahu. This one uses its page builder for
the beaches in PAGES and leaves every other page alone. It also adds the hub row, the
sitemap entry, the word grid row and the llms.txt line for each.

Usage:
    python3 scripts/build_new_beach_pages.py [--check] [--rebuild]
Then run, in this order: ctr_beach_meta.py, prerender_conditions.py, build_beach_cards.py,
node scripts/build_assistant_data.mjs, build_shore_pages.py.
"""
import csv
import pathlib
import re
import sys

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
import build_today_pages as T  # noqa: E402
import build_season_pages as S  # noqa: E402
from ctr_beach_meta import plain  # noqa: E402

ROOT, SITE, e = T.ROOT, T.SITE, T.e
GRID = ROOT / "scripts/data/beach-word-grid.csv"
# beach id -> the short name used on chips, headings and rows
PAGES = {
    "kauai": {"baby_beach_poipu": "Baby Beach (Poʻipū)", "lawai_beach": "Lāwaʻi Beach", "hideaways": "Hideaways",
              "wainiha": "Wainiha Bay", "kapaa_beach_park": "Kapaʻa Beach Park", "waipouli": "Waipouli Beach",
              "baby_beach_kapaa": "Baby Beach (Kapaʻa)", "moloaa": "Moloaʻa Bay", "hanamaulu": "Hanamāʻulu Beach"},
    "big-island": {"a_bay": "ʻAnaehoʻomalu Bay", "mauna_lani_makaiwa": "Makaiwa Bay", "kukio_kikaua": "Kīkaua Point",
                   "puako": "Puakō", "mahukona": "Māhukona", "kealakekua_manini": "Kealakekua Bay",
                   "old_kona_airport": "Old Kona Airport", "kohanaiki": "Kohanaiki", "hookena": "Hoʻokena Beach"},
}
ISL = {
    "kauai": dict(label="Kauaʻi", grid="Kauaʻi", agency="Kauaʻi Ocean Safety Bureau",
                  agency_url="https://www.kauai.gov/Government/Departments-Agencies/Fire-Department/Ocean-Safety-Bureau"),
    "big-island": dict(label="Hawaiʻi Island", app="hawaii", grid="Hawaiʻi Island", agency="Hawaiʻi County Ocean Safety", agency_url=T.MORE["hawaii"]["agency_url"]),
}
REGION = {"Kohala": "Kohala (North)", "Kona": "Kona (West)"}


def keywords(b):
    """The question phrases for one beach, the same set the Maui and Oʻahu rows carry."""
    p = re.sub(r"[()]", "", plain(b["n"])).lower()
    kw = [f"{p} conditions today", f"is {p} safe to swim today", f"{p} surf report", f"is there a lifeguard at {p}",
          f"{p} parking", f"{p} weather"]
    if "snorkel" in b["intents"]: kw += [f"snorkeling at {p} today", f"{p} snorkel conditions"]
    if b.get("kid"): kw.append(f"is {p} good for kids")
    if b.get("warning_only"): kw += [f"{p} dangerous", f"can you swim at {p}"]
    if b.get("stream"): kw.append(f"{p} brown water advisory")
    return kw


def fix_paths(key, page):
    """beach_page() writes /<key>/today/ and ?island=<key>. Kauaʻi lives at /today/ and Hawaiʻi Island is island=hawaii."""
    if key == "kauai":
        page = page.replace("/kauai/today/", "/today/").replace(' &middot; <a href="/today/">Kauaʻi</a>', "", 1)
        return page.replace('&middot; <a href="/big-island/today/">', '&middot; <a href="/maui/today/">Maui</a> &middot; <a href="/oahu/today/">Oʻahu</a> &middot; <a href="/big-island/today/">', 1)
    page = page.replace("island=big-island", "island=hawaii").replace(' &middot; <a href="/big-island/today/">Hawaiʻi Island</a>', "", 1)
    return page.replace('<a href="/big-island">', '<a href="/big-island/">')


def hub_row(key, b):
    href = S.ISLANDS[key]["page"](b["id"])
    cat = T.category(b)
    if key == "kauai":
        no_swim = b["id"] in T.HAZARD["today"]
        dot, line = ("rr", "We don't recommend swimming") if no_swim else ("ra", "Conditions-dependent today")
        return (f'<a class="row" href="{href}"><span class="rdot {dot}"></span><span class="rmain"><span class="rnm">{e(b["n"])}</span>'
                f'<span class="rd">{line}</span></span><span class="rarrow">→</span></a>')
    warn = bool(b.get("warning_only")) or cat == "noswim"
    text = T.sentences(T.clean(b["danger"] if warn else b["tip"]), 150)
    return (f'<a class="row{" warn" if warn else ""}" href="{href}"><div class="nm">{e(b["name"])}{" ⚠" if warn else ""}</div>'
            f'<div class="d">{e(text)}</div></a>')


def add_to_hub(key, h, rows):
    for region, items in rows.items():
        items = [(href, r) for href, r in items if f'href="{href}"' not in h]     # build_today_pages.py lists these on its own hub
        if not items: continue
        mark = f"<h2>{region}</h2>" if key == "kauai" else f'<h2 class="sh" id="{region.lower()}">'
        at = h.index(mark) + len(mark)
        last = max(h.rfind('<a class="row', 0, n) for n in [next((x for x in (h.find("<h2", at), h.find('<a class="cta"', at), h.find("<footer", at)) if x > 0), len(h))])
        stop = h.index("</a>", last) + 4
        new = "".join(r for href, r in items if f'href="{href}"><' not in h[at:])
        h = h[:stop] + new + h[stop:]
    return h


def main():
    write, rebuild = "--check" not in sys.argv, "--rebuild" in sys.argv
    style = T.kauai_style()
    urls, grid_rows, llms = [], [], (ROOT / "llms.txt").read_text(encoding="utf-8")
    have = {(r["island"], r["beach_id"]) for r in csv.DictReader(open(GRID, encoding="utf-8"))}
    for key, want in PAGES.items():
        isl = ISL[key]
        beaches = [dict(b) for b in S.beaches_for(key)]
        chans = T.load("hawaii", "channels") if key == "big-island" else []
        for b in beaches:
            b["name"] = S.nm(b)
            b["n"] = want.get(b["id"], re.sub(r"\s*\([^)]*\)", "", b["name"]))
        hub_rows = {}
        for b in (x for x in beaches if x["id"] in want):
            kw = keywords(b)
            peers = [p for p in beaches if p["r"] == b["r"] and p["id"] != b["id"]]
            peers.sort(key=lambda p: (bool(p.get("warning_only")), not T.guarded(p)))
            region = b["r"]
            hub_rows.setdefault(region, []).append((S.ISLANDS[key]["page"](b["id"]), hub_row(key, b)))
            page, miss = T.beach_page(key, isl, b, kw, [c for c in chans if c.get("beach_id") == b["id"]], peers, style)
            if miss: sys.exit(f"{key}/{b['id']}: record is missing {miss}")
            page = fix_paths(key, page)
            tree = S.ISLANDS[key]["hub"].strip("/")
            if b["id"] in T.HAZARD.get(tree, ()):       # beach_page() looks hazards up under /<key>/today
                page = page.replace(e(T.tail_for(b["name"], isl["label"], region, False, "Today")),
                                    e(T.tail_for(b["name"], isl["label"], region, True, "Today")))
            if region in REGION and key == "big-island":
                page = page.replace(f'<span class="shore-tag">{region}</span>', f'<span class="shore-tag">{REGION[region]}</span>')
            rel = S.ISLANDS[key]["page"](b["id"]).lstrip("/") + ".html"
            T.check(rel, page)
            # A page already on the site holds today's reading and later edits. Writing over it would put the
            # loading line back and move dateModified, so it is left alone unless --rebuild asks for it.
            if write and (rebuild or not (ROOT / rel).exists()): T.write_page(ROOT / rel, page)
            url = SITE + S.ISLANDS[key]["page"](b["id"])
            urls.append(url)
            line = f"- {b['name']}: {url}\n"
            if line not in llms:
                tree = SITE + S.ISLANDS[key]["hub"]
                lines = [m for m in re.finditer(r"^- .*: (\S+)$", llms, re.M) if m.group(1).startswith(tree) and len(m.group(1)) > len(tree)
                         and not m.group(1).endswith(("dangerous-beaches", "how-we-score"))]
                at = lines[-1].end() + 1
                llms = llms[:at] + line + llms[at:]
            if (isl["grid"], b["id"]) not in have:
                grid_rows.append([isl["grid"], b["r"], b["id"], b["name"], "yes" if T.guarded(b) else "no", "yes" if b.get("warning_only") else "no",
                                  "yes" if b.get("kid") else "no", " ".join(b["intents"]), len(kw), "; ".join(kw)])
        hub = ROOT / S.ISLANDS[key]["hub"].strip("/") / "index.html"
        h = add_to_hub(key, hub.read_text(encoding="utf-8"), hub_rows)
        if write: hub.write_text(h, encoding="utf-8")
    if write:
        (ROOT / "llms.txt").write_text(llms, encoding="utf-8")
        with open(GRID, "a", encoding="utf-8", newline="") as f:
            csv.writer(f, lineterminator="\n").writerows(grid_rows)
        print(f"built {len(urls)} beach pages; {T.update_sitemap(urls)} new sitemap entries")
    else:
        print(f"check passed: {len(urls)} beach pages")


if __name__ == "__main__":
    main()
