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

    titles, descs = set(), set()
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
        ok(f"Updated {C.date_words()} by {C.BYLINE}." in h, path, "no 'Updated <date> by' line")
        ok(f'"dateModified": "{C.REVIEWED}"' in h, path, "dateModified must match the visible Updated date")
        t = text_of(h)
        for pat, why in ((r"\b(BUT|NOT|ONLY|UNCONFIRMED)\b", "shouted note text"), (r"\bthe record\b|\btag(ged)?\b", "talks about our database"),
                         (r"\bis calm\b|postcard|\bmilder\b|\bgentle(r|st)?\b|\bprotected\b|\bsheltered\b|family-friendly", "a calm word of our own"),
                         (r"\bAI\b", "says AI"), (r"\bNone\b|\bnan\b|<td></td>", "an empty value"), (r"\ba (east|[aeiou]\w+ facing)", "a / an"),
                         (r"comfortable with no lifeguard|judging the water yourself", "makes going unguarded a matter of confidence"),
                         (r"\b(died|killed|deadl(y|iest))\b|\d+\+? (documented|recorded)", "an unsourced death claim")):
            m_ = re.search(pat, h if "<td>" in pat else t)
            ok(not m_, path, f"{why}: {m_.group(0) if m_ else ''!r}")
        ok('<table class="rd"' not in h and "table.cmp{display:table;width:100%;table-layout:fixed" in h, path,
           "tables must use class cmp: the shared .rd rule is display:block and breaks words mid-word on a phone")
        ok("Not flagged" not in h and "hazard flag" not in h, path, "no hazard flag row: 'not flagged' reads as the app clearing a beach")
        ok(not re.search(r"no separate hazard line|stay on the sand at both|behind an offshore reef", h), path, "a line the review threw out is back")
        dm = re.search(r'<meta name="description" content="([^"]*)"', h)
        d_ = html.unescape(dm.group(1)) if dm else ""
        ok(50 <= len(d_) <= 160, path, f"description is {len(d_)} characters, wanted 50 to 160")
        ok(d_ not in descs, path, "description repeats another page")
        descs.add(d_)
        on_kauai = "Kauaʻi Beach vs Beach" in h
        ok(("not yet been checked in person" in h) != on_kauai, path, "the 'not checked in person' note must be on every page off Kauaʻi and on the hub, and only there")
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
        n_sent = len(T.SENT.split(html.unescape(lede.group(1)).replace("Samuel M.", "Samuel M"))) if lede else 0
        ok(2 <= n_sent <= 3, path, f"the verdict is {n_sent} sentences, the rule is 2 to 3")
        dist = re.search(r"about ([\d.]+ miles) apart", lede.group(1)) if lede else None
        ok(dist and f"About {dist.group(1)} in a straight line" in h, path, "the distance in the verdict and in the distance answer differ")
        ok(h.index("<h2>Known hazards</h2>") < h.index("<h2>Which one to pick</h2>"), path, "hazards must come before the pick boxes")
        haz = re.findall(r'<p class="hz"><strong>.*?</strong> (.*?)</p>', h)
        ok(len(haz) == 2 and all(len(x) > 80 for x in haz), path, "needs a hazard line for each beach")
        cells = re.search(r"<tr><td>Lifeguard</td><td>(.*?)</td><td>(.*?)</td></tr>", h)
        ok(cells and all(len(c) > 10 for c in cells.groups()), path, "the Lifeguard row needs a line for each beach")
        if cells and all(c.startswith("No ") for c in cells.groups()):
            ok("Ask a lifeguard on the day" not in h and "ask the guards" not in h, path, "tells readers to ask a lifeguard where there is none")
            ok("list-of-lifeguarded-beaches" in h, path, "no pointer to the State's list of lifeguarded beaches")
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

    inbound = {C.slug(p): 0 for p in C.PAIRS}
    for p in C.PAIRS:
        for o in C.more_pairs(p): inbound[C.slug(o)] += 1
    for k, n in inbound.items():
        ok(n >= 3, k, f"only {n} other pair pages link here")
    on_disk = {f.name for f in (ROOT / "compare").glob("*.html")}
    ok(on_disk == {pathlib.Path(k).name for k in built}, "compare/", f"stray or missing pages: {sorted(on_disk ^ {pathlib.Path(k).name for k in built})}")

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
    ok('<table class="cmp">' in full, "daily job", "the readings table must use class cmp")
    ok("now" not in text_of(full).lower().split() and "lifeguard" not in full, "daily job", "the block must not say 'now' or add a lifeguard line")
    ok("weather.gov/hfo" in full and "open water" in full, "daily job", "a filled block must point to the weather service and say the numbers are open water model heights")
    warn = "National Weather Service alerts naming Kauaʻi zones when this was read: High Surf Warning."
    for blk in (P.cmp_block("/today/poipu", "/today/hanalei", names, {"/today/poipu": c, "/today/hanalei": c}, warn),
                P.cmp_block("/today/poipu", "/today/hanalei", names, {}, warn)):
        ok("High Surf Warning" in blk and blk.index("High Surf Warning") < blk.index('class="note"'), "daily job", "an alert must lead the block, readings or not")
        ok(re.search(r"Read at [\d:]+ [AP]M HST on \w+, \w+ \d+, \d{4}", blk), "daily job", "an alert must carry the time it was read")
    blind = P.cmp_block("/today/poipu", "/today/hanalei", names, {}, "", alerts_read=False)
    ok("could not be read" in blind and "HST" in blind and P.CMP_RE.fullmatch(blind), "daily job", "an unread alert feed must be said out loud, with the time")
    for p_ in C.PAIRS:
        isl_ = C.ISLANDS[p_["island"]]
        h_ = (ROOT / "compare" / (C.slug(p_) + ".html")).read_text(encoding="utf-8")
        ok(f'data-a="{isl_["page"](p_["a"])}" data-b="{isl_["page"](p_["b"])}"' in h_, C.slug(p_), "the readings block is not for this pair's two beaches")
    nohigh = dict(c, wave_max=None)
    ok(not re.search(r"\d\s*(ft|mph)", P.cmp_block("/today/poipu", "/today/hanalei", names, {"/today/poipu": nohigh, "/today/hanalei": c}, "")),
       "daily job", "a missing day high must leave no numbers on the page")
    for blk in (full, half, blind):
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
