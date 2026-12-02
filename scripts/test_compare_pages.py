#!/usr/bin/env python3
"""Checks every compare page on disk. Plain Python, no test library needed.

    python3 scripts/test_compare_pages.py

Exits 1 and lists every failure if a page breaks a rule.
"""
import html
import json
import pathlib
import re
import sys

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
import build_today_pages as T          # noqa: E402
import build_compare_pages as C        # noqa: E402
import prerender_conditions as P       # noqa: E402

ROOT, SITE = C.ROOT, C.SITE
fails = []


def ok(cond, where, what):
    if not cond:
        fails.append(f"{where}: {what}")


def text_of(h):
    return html.unescape(re.sub(r"<[^>]+>", " ", re.sub(r"<(script|style)[^>]*>.*?</\1>", " ", h, flags=re.S)))


def local(href):
    """A site path -> the file that serves it."""
    p = href.split("?")[0].split("#")[0].strip("/")
    if not p: return ROOT / "index.html"
    for cand in (ROOT / (p + ".html"), ROOT / p / "index.html", ROOT / p):
        if cand.is_file(): return cand
    return None


def main():
    built, urls = C.build()
    sitemap = (ROOT / "sitemap.xml").read_text(encoding="utf-8")
    llms = (ROOT / "llms.txt").read_text(encoding="utf-8")
    ok(C.LLMS_LINE in llms, "llms.txt", "the compare line is missing")
    ok("'## Guides'" in repr(llms) or "## Guides" in llms, "llms.txt", "no Guides block")
    ok(len(C.PAIRS) == len({C.slug(p) for p in C.PAIRS}), "PAIRS", "two pairs share a slug")
    seen = set()
    for p in C.PAIRS:
        k = (p["island"], frozenset((p["a"], p["b"])))
        ok(k not in seen, C.slug(p), "the same two beaches are paired twice (mirrored pages are not allowed)")
        seen.add(k)

    titles = set()
    for path, fresh in built.items():
        f = ROOT / path
        ok(f.is_file(), path, "not built on disk")
        if not f.is_file(): continue
        h = f.read_text(encoding="utf-8")
        stem = "" if f.stem == "index" else f.stem
        url = f"{SITE}/compare/{stem}"
        strip = lambda s: P.CMP_RE.sub("", re.sub(r'"dateModified": "[0-9-]{10}"', "", s))
        ok(strip(h) == strip(fresh), path, "the file on disk is not what the builder makes now. Run build_compare_pages.py")
        ok(f"<loc>{url}</loc>" in sitemap, path, "not in sitemap.xml")
        ok(f'<link rel="canonical" href="{url}">' in h, path, "canonical is wrong")
        ok(len(re.findall(r"<h1[ >]", h)) == 1, path, "needs exactly one h1")
        m = re.search(r"<title>(.*?)</title>", h)
        title = html.unescape(m.group(1)) if m else ""
        ok(0 < len(title) <= 80, path, f"title is {len(title)} characters, limit 80")
        ok(C.YEAR in title, path, "title has no year")
        ok(title not in titles, path, "title repeats another page")
        titles.add(title)
        ok(not re.search(r"[–—]", h), path, "a dash is in the page")
        ok("$" not in text_of(h), path, "a price sign is in the page")
        cov = re.search(r"(?<!certify )\b(?:every|all|each|any)\s+(?:single\s+)?(?:beach|shoreline|shore|break)e?s?\b", text_of(h), re.I)
        ok(not cov, path, f"reads as a 'covers every beach' claim: {cov.group(0) if cov else ''!r}")
        try:
            T.check(path, h)
        except ValueError as ex:
            ok(False, path, str(ex))
        ok(re.search(r"Updated [A-Z][a-z]+ \d{1,2}, \d{4} by Ocean Safe", h), path, "no 'Updated <date> by' line")
        ok("weather.gov" in h and "certify any beach as safe" in h, path, "the lifeguard and weather service pointer is missing")
        for bad in ("/portal", "/rental", "/fleet", "/timeshare", "square.link", "sign up", "subscribe", "get started",
                    "open_beach", "reef_shielded", "pocket_beach", "channel_reef", "Conditions are good now", "Surf data unavailable"):
            ok(bad.lower() not in h.lower(), path, f"'{bad}' is in the page")
        for href in set(re.findall(r'href="(/[^"]*)"', h)):
            ok(local(href) is not None, path, f"link to {href} has no file behind it")
        lds = re.findall(r'<script type="application/ld\+json">(.*?)</script>', h, flags=re.S)
        ok(len(lds) == 1, path, "needs one JSON-LD block")
        graph = json.loads(lds[0])["@graph"] if lds else []
        types = [g["@type"] for g in graph]
        ok("BreadcrumbList" in types, path, "no BreadcrumbList markup")
        ok(not re.search(r"aggregateRating|ratingValue", h), path, "star rating markup is not allowed")
        if not stem:
            ok("ItemList" in types, path, "hub has no ItemList")
            for p in C.PAIRS:
                ok(f'href="/compare/{C.slug(p)}"' in h, path, f"hub does not link {C.slug(p)}")
            continue

        # pair pages only
        ok("Article" in types and "FAQPage" in types, path, "needs Article and FAQPage markup")
        lede = re.search(r"<h1>.*?</h1>\s*<p class=\"lede\">(.*?)</p>", h, flags=re.S)
        ok(lede and re.search(r"\d", lede.group(1)) and len(lede.group(1)) > 120, path, "the verdict must sit right under the h1 and carry a number")
        ok(h.count('<div class="pick">') == 2 and h.count("<li>") >= 10, path, "needs two 'Pick ... when' boxes with lines in them")
        vis = [(html.unescape(q), html.unescape(a)) for q, a in re.findall(r"<dt>(.*?)</dt><dd>(.*?)</dd>", h, flags=re.S)]
        marked = [(q["name"], q["acceptedAnswer"]["text"]) for g in graph if g["@type"] == "FAQPage" for q in g["mainEntity"]]
        ok(len(vis) >= 4, path, f"only {len(vis)} visible questions, need 4")
        ok(vis == marked, path, "questions in the markup do not match the visible ones")
        ok("<details" not in h, path, "questions must be visible text, not folded")
        m = P.CMP_RE.search(h)
        ok(m is not None, path, "no #cmp-readings block for the daily job to fill")
        if m:
            for side in m.groups():
                bp = local(side)
                ok(bp is not None, path, f"beach page {side} is missing")
                if bp is not None:
                    bh = bp.read_text(encoding="utf-8")
                    ok(f'href="/compare/{stem}"' in bh, path, f"{side} does not link back to this page")
                    ok(P.COND_RE.search(bh) and P.B_RE.search(bh), str(side), "the beach page lost its conditions card or var B")
        ok(len(set(re.findall(r'href="(/compare/[a-z0-9-]+)"', h)) - {f"/compare/{stem}"}) >= 3, path, "needs links to at least 3 other pair pages")
        ok("oceansafety.hawaii.gov" in h, path, "no State source link")
        ok('href="/?island=' in h, path, "no button to today's conditions")
        ok(re.search(r"\d\d?(:\d\d)?\s*(am|pm) to \d", h) or "No lifeguard" in h or "lifeguard" in text_of(h).lower(), path, "no lifeguard fact")

    # the builder must be safe to run twice
    ok(C.apply_links(False) == 0, "links", "running the builder again would change beach pages")
    ok(not C.add_llms(False), "llms.txt", "running the builder again would change llms.txt")

    # the daily job: both readings give a dated table, one missing gives no numbers at all
    c = P.reading({"current": {"time": "2026-12-01T05:00", "wind_speed_10m": 12, "temperature_2m": 76},
                   "daily": {"wind_speed_10m_max": [18]}},
                  {"current": {"wave_height": 3.2, "wave_period": 11}, "daily": {"wave_height_max": [4.1]}})
    names = {"/today/poipu": "Poʻipū Beach Park", "/today/hanalei": "Hanalei Bay"}
    full = P.cmp_block("/today/poipu", "/today/hanalei", names, {"/today/poipu": c, "/today/hanalei": c}, "")
    ok("3.2 ft" in full and "December 1, 2026" in full and "HST" in full, "daily job", "a filled block must carry readings and their date")
    ok(P.CMP_RE.fullmatch(full), "daily job", "a filled block must still match, so tomorrow's run can replace it")
    half = P.cmp_block("/today/poipu", "/today/hanalei", names, {"/today/poipu": c}, "")
    ok(not re.search(r"\d\s*(ft|mph)", half) and P.CMP_RE.fullmatch(half), "daily job", "one missing reading must leave no numbers on the page")
    for blk in (full, half):
        try:
            T.check("daily job block", blk)
        except ValueError as ex:
            ok(False, "daily job", str(ex))

    if fails:
        print(f"{len(fails)} FAILED")
        for x in fails: print("  " + x)
        sys.exit(1)
    print(f"compare pages: {len(built)} pages checked, 0 failures")


if __name__ == "__main__":
    main()
