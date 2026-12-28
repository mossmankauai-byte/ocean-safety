#!/usr/bin/env python3
"""A page that says in which months the waves are small has to be right about the beach, the months and the height.

Why: until Dec 28 2026 our page on calm beaches in January said that the calmer water is on the south side of every island. On
Hawaiʻi Island that is Kaʻū, with 4 to 5 feet on a typical day, when the Kohala Coast has 1.5 to 2.5. The heights are now worked
out for every beach (scripts/fetch_wave_months.py) and kept in scripts/data/wave_months.json, and these read them: the page of
each beach, the month pages, the surf season guides, the 16 pages of one side of an island, the eight pages of beaches by season,
/hawaii/waves-by-month, /hawaii/calm-beaches-in-winter, "Best time of year?" on the cards of the app and the facts ChatGPT and Claude get.

- the file holds every beach on the map at the pin it has now, or says why it does not,
- its numbers hang together: twelve months, the big days over the typical ones, the big months over the small ones,
- what anyone who lives here knows comes out right: Sunset Beach is big in winter, Waikīkī in summer, Kīhei never,
- the answer of a beach gives the numbers of its record, says where they stand, and calls nothing calm or safe,
- the beach pages, the side and season pages, the statewide page and its table file say what the file says,
- where a page quotes the State's winter line for south facing shores, "Flat-to-small waves.", it names the beaches the line does not fit,
- the sentences on those pages that were written by hand still hold,
- the app and the assistant connector hold the same record, and the app says its months and heights.

The month pages and the surf season guides are checked by scripts/test_month_weather.py.
After a beach is added or moved: scripts/fetch_wave_months.py, then the builders that scripts/wave_months.py names.

Run: python3 scripts/test_wave_months.py
"""
import csv
import html
import io
import json
import math
import pathlib
import re
import subprocess
import sys

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
import add_sunset_faq as A  # noqa: E402
import add_wave_app as P  # noqa: E402
import add_wave_faq as Q  # noqa: E402
import build_hawaii_pages as H  # noqa: E402
import build_season_pages as S  # noqa: E402
import build_shore_pages as C  # noqa: E402
import live_map as L  # noqa: E402
import wave_months as W  # noqa: E402

ROOT = pathlib.Path(__file__).resolve().parent.parent
# Beaches the model has no water for, and why.
NO_WATER = {("oahu", "hanauma_bay"): "inside a crater", ("maui", "kahului_harbor"): "behind the breakwaters of a harbor"}
MOVED_KM = .3                   # a pin farther than this from the one in the file has another sea in front of it
WINTER, SUMMER = {10, 11, 0, 1, 2, 3}, {4, 5, 6, 7, 8, 9}
FAILS, RAN = [], 0


def ok(cond, msg):
    global RAN
    RAN += 1
    if not cond:
        FAILS.append(msg)


def text(h):
    """what a visitor reads: without the page data, which holds the answers a second time"""
    return re.sub(r"\s+", " ", html.unescape(re.sub(r"<script.*?</script>|<[^>]+>", " ", h, flags=re.S))).strip()


def km(a, b):
    return math.hypot((a[0] - b[0]) * 111.32, (a[1] - b[1]) * 111.32 * math.cos(math.radians(a[0])))


D, BOOK = W.data(), {}
for _, b, island in A.pages():
    BOOK[island, b["id"]] = b


def the_file():
    ok(D["from"] == "2019-08-01", "the years before August 2019 are from another state of the model: see scripts/fetch_wave_months.py")
    ok(D["days"] > 900, f"only {D['days']} days were read")
    for key, b in BOOK.items():
        r = W.at(*key)
        ok(bool(r) != (key in NO_WATER), f"{key}: {'has a record, take it out of NO_WATER' if r else 'no record: run scripts/fetch_wave_months.py'}")
        if r:
            ok(km(r["pin"], (b["lat"], b["lon"])) <= MOVED_KM, f"{key}: its pin moved {km(r['pin'], (b['lat'], b['lon'])):.1f} km: run scripts/fetch_wave_months.py")
            ok(r["side"] == (b.get("swell_side") or b["r"]) and r["side"] in W.SIDES[key[0]], f"{key}: side {r['side']}, and its record says {b['r']}")
    for island, rows in D["beaches"].items():
        ok(not [i for i in rows if (island, i) not in BOOK], f"{island}: the file holds beaches that have no page")
        ok(set(D["sides"][island]) == set(W.SIDES[island]), f"{island}: the sides of the file are not the ones a sentence names")
        for i, r in [*rows.items(), *D["sides"][island].items()]:
            t, o = r["typical"], r["one_in_ten"]
            ok(len(t) == len(o) == 12 and all(.2 <= a <= b <= 20 for a, b in zip(t, o)), f"{island} {i}: a month is missing or out of range")
            (small, s1, s2), (big, b1, b2) = r["small"], r["big"]
            ok(s1 <= b1 and not set(W.months_in(small)) & set(W.months_in(big)), f"{island} {i}: its small and its big months overlap")
            ok(all(min(t[m] for m in W.months_in(run)) - .1 <= day <= max(t[m] for m in W.months_in(run)) + .1 and day <= ten
                   for run, day, ten in (r["small"], r["big"])), f"{island} {i}: the height of its season is none of its months'")


def what_everyone_knows():
    r = lambda island, i: W.at(island, i)                                                                                     # noqa: E731
    for island, i in (("oahu", "sunset_beach"), ("oahu", "waimea_bay"), ("kauai", "hanalei"), ("kauai", "kee"), ("kauai", "polihale"), ("maui", "hookipa"),
                      ("maui", "honolua_bay"), ("hawaii", "kua_bay"), ("hawaii", "hapuna")):
        big, small = set(W.months_in(r(island, i)["big"][0])), set(W.months_in(r(island, i)["small"][0]))
        ok(W.has_season(r(island, i)) and big <= WINTER and {0, 1} <= big and small & SUMMER >= {5, 6, 7}, f"{island} {i}: the big months are {big}, the small ones {small}")
    for island, i in (("oahu", "waikiki"), ("oahu", "ala_moana"), ("kauai", "poipu")):
        big = set(W.months_in(r(island, i)["big"][0]))
        ok(len(big & SUMMER) >= 3 and 0 not in big, f"{island} {i}: a south shore with its big months in {big}")
    ok(max(r("maui", "kamaole_i")["typical"]) <= 1.5, "Kīhei is over 1.5 feet on a typical day")
    ok(min(r("hawaii", "richardson")["typical"]) >= 3, "Hilo lives on the trade wind and is under 3 feet on a typical day")
    ok(max(r("oahu", "sunset_beach")["typical"]) > 2.5 * max(r("oahu", "waikiki")["typical"]), "Sunset Beach in winter is not far over Waikīkī in summer")


BAD = re.compile(r"[\u2012-\u2015]|\b(safe\w*|calm\w*|gentle|good (?:month|time))\b", re.I)


def the_answers():
    for (island, i), b in BOOK.items():
        qa, r = W.answer(b, b["name"], island), W.at(island, i)
        ok(bool(qa) == bool(r and not b.get("park_closed")), f"{island} {i}: {'an answer' if qa else 'no answer'}")
        if not qa:
            continue
        a = qa[1]
        ok(not BAD.search(a), f"{island} {i}: {a}")
        ok(250 <= len(a) <= 780 and a.endswith(W.EVERY.strip()), f"{island} {i}: the answer has {len(a)} characters")
        ok("In the open water about half a mile out" in a and "Big swells can come in any month" in a, f"{island} {i}: does not say where the heights stand")
        ok(("hazard beach" in a) == W.flagged(b, island), f"{island} {i}: the flag of the app and the answer differ")
        if W.has_season(r):
            (small, s1, s2), (big, b1, b2) = r["small"], r["big"]
            ok(a.startswith(f"Smallest {W.span(small)}, biggest {W.span(big)}."), f"{island} {i}: {a[:90]}")
            ok(f"has {W.about(s1)}, and one day in ten goes over {W.feet(s2)}." in a and f"has {W.about(b1)}, and one day in ten goes over {W.feet(b2)}." in a, f"{island} {i}: {a}")
            ok(W.step(b1) > W.step(s1), f"{island} {i}: a season with one height")
        else:
            ok(a.startswith("No month stands out."), f"{island} {i}: {a[:90]}")
    for v, want in ((.2, "under half a foot"), (.3, "half a foot"), (.8, "1 foot"), (1.24, "1 foot"), (1.25, "1.5 feet"), (3.74, "3.5 feet"), (3.75, "4 feet"), (4.4, "4 feet"), (4.5, "5 feet")):
        ok(W.feet(v) == want, f"{v} feet reads {W.feet(v)}")
    ok(W.months_in([10, 2]) == [10, 11, 0, 1, 2] and W.months_in([4, 8]) == [4, 5, 6, 7, 8] and W.months_in([5, 5]) == [5], "months_in")
    ok((W.span([10, 2]), W.span([0, 1]), W.span([11, 0]), W.span([5, 5])) == ("from November to March", "in January and February", "in December and January", "in June"), "span")


def the_beach_pages():
    asked = 0
    for path, b, island in A.pages():
        page = path.read_text(encoding="utf-8")
        ok(Q.put(page, b, island) == page, f"{path.relative_to(ROOT)}: not in step, run scripts/add_wave_faq.py")
        asked += page.count(f"<dt>{Q.STARTS}")
        if W.at(island, b["id"]) and not b.get("park_closed"):
            order = [q for q in re.findall(r"<dt>([^<]+)</dt>", page) if q.startswith(A.ORDER[A.ORDER.index(Q.STARTS):])]
            ok(order and order[0].startswith(Q.STARTS), f"{path.relative_to(ROOT)}: the question on the waves does not come first: {order}")
    ok(asked == sum(1 for (island, i), b in BOOK.items() if W.at(island, i) and not b.get("park_closed")), f"{asked} beach pages have the question")


def the_side_pages():
    seen = 0
    for key, sides in C.SIDES.items():
        app, all_ = S.ISLANDS[key]["app"], S.beaches_for(key)
        name = {b["id"]: S.nm(b) for b in all_}.get
        for side, (_, slug) in sides.items():
            page = text((ROOT / f"{key}/beaches/{slug}.html").read_text(encoding="utf-8"))
            rows, where = [b for b in all_ if b["r"] == side], f"{key}/beaches/{slug}.html: not in step, run scripts/build_shore_pages.py"
            seen += 1
            ok(W.side_year(app, side, name) in page, f"{where}: the year of this side")
            for s in {S.shore(b) for b in rows}:
                on = [b for b in rows if S.shore(b) == s]
                ok(W.halves(app, [b["id"] for b in on]) in page, f"{where}: both halves of the year off the {s} facing beaches")
                ok(s != "south" or W.winter_line(app, on, S.nm).strip() in page, f"{where}: the beaches the State's winter line does not fit")
    ok(seen == 16, f"{seen} pages of one side of an island")


def the_season_pages():
    for key, isl in S.ISLANDS.items():
        for season in ("winter", "summer"):
            f = f"seasons/{key}-beaches-in-{season}.html"
            page = (ROOT / f).read_text(encoding="utf-8")
            line = {re.search(r'class="rnm">(.*?)</span>', a)[1]: text(a) for a in re.findall(r'<a class="row".*?</a>', page, re.S)}
            for b in S.beaches_for(key):
                want, there = S.waves(isl, b, season).strip(" ·"), line.get(html.escape(S.nm(b)), "")
                ok(there and (want in there if want else "Typical" not in there), f"{f}: {b['id']} should read {want or 'no height'}, run scripts/build_season_pages.py")
            if season == "winter":
                south = [b for b in S.beaches_for(key) if S.shore(b) == "south"]
                ok(W.winter_line(isl["app"], south, S.nm).strip() in text(page), f"{f}: the beaches the State's winter line does not fit")


def the_winter_line():
    """"Flat-to-small waves." is the State's winter line for every south facing shore, and some of them have no small season"""
    unfit = {(k, b["id"]) for k, isl in S.ISLANDS.items() for b in S.beaches_for(k) if S.shore(b) == "south" and W.winter_line(isl["app"], [b], S.nm)}
    kau = {("big-island", b["id"]) for b in S.beaches_for("big-island") if b["r"] == "Kaʻū" and S.shore(b) == "south"}
    ok(kau <= unfit and {("oahu", "sandy_beach"), ("kauai", "shipwreck"), ("big-island", "pohoiki")} <= unfit, f"the winter line is said to fit {kau - unfit or 'an open beach'}")
    ok(not unfit & {("oahu", "waikiki"), ("oahu", "ala_moana"), ("kauai", "poipu"), ("maui", "kamaole_i")}, "the winter line is said not to fit a lee shore")
    line = S.SEASONS["winter"]["lines"]["south"]
    guide = "big-island/guide/big-island-surf-season-when-each-shore-is-calm.html"
    for p in (ROOT / "big-island").rglob("*.html"):
        page = text(p.read_text(encoding="utf-8"))
        if re.search(rf"(?<!: ){re.escape(line)}", page) or line.lower().split(" ")[0] in page.lower().replace("flat-to-small waves, areas exposed", ""):
            ok("does not fit" in page, f"{p.relative_to(ROOT)}: repeats the State's winter line, and the south of this island has 4 to 5 feet in winter")
    page, sides = text((ROOT / guide).read_text(encoding="utf-8")), D["sides"]["hawaii"]
    big = {s: sides[s]["big"][0] for s in ("Kona", "Kohala")}
    on = lambda s: W.on_side("hawaii", s, W.months_in(big[s]))                                                                # noqa: E731
    for words in (f"biggest {W.span(big['Kona'])} off Kona and the Kohala Coast alike, and even then a typical day has {on('Kona')} off Kona and {on('Kohala')} off Kohala",
                  f"the open water off Kaʻū has {W.on_side('hawaii', 'Kaʻū', range(12))} on a typical day in winter and in summer alike",
                  f"off Kaʻū a typical day has {W.on_side('hawaii', 'Kaʻū', range(12))} all year"):
        ok(words in page, f"{guide} does not say: {words}")
    ok(big["Kona"] == big["Kohala"], f"the big months of Kona and Kohala differ now: {big}, and {guide} gives one answer for both")
    small = [set(W.months_in(W.at("hawaii", i)["small"][0])) for i in ("hapuna", "kaunaoa", "kua_bay", "makalawena")]
    ok(all({3, 4, 5, 6, 7, 8, 9} <= s for s in small) and "smallest from April to October" in page, f"{guide}: the small months are {small}")


def the_statewide_page():
    page = (ROOT / "hawaii/waves-by-month.html").read_text(encoding="utf-8")
    data = {k: H.beaches(k) for k in H.ORDER}
    bare = L.CSS_RE.sub("", L.BLOCK_RE.sub("", page))                                                  # without what scripts/live_map.py put in
    ok(H.T.DATE_RE.sub("", bare) == H.T.DATE_RE.sub("", H.waves_by_month(data)), "hawaii/waves-by-month.html: not in step, run scripts/build_hawaii_pages.py --only=waves-by-month")
    file = (ROOT / H.WAVE_FILE).read_text(encoding="utf-8")
    ok(file == H.wave_file(data), f"{H.WAVE_FILE}: not in step, run scripts/build_hawaii_pages.py --only=waves-by-month")
    rows = list(csv.DictReader(io.StringIO(file)))
    want = [(k, b, r) for k, b, r in H.in_model(data)]
    ok(len(rows) == len(want) and {r["page"] for r in rows} == {H.SITE + H.ISL[k]["page"](b["id"]) for k, b, _ in want}, f"{H.WAVE_FILE}: {len(rows)} rows for {len(want)} beaches")
    for row, (_, b, r) in zip(rows, want):
        ok([float(v) for k, v in row.items() if k.endswith("_ft")] == [*r["typical"], *r["one_in_ten"]], f"{H.WAVE_FILE}: {row['beach']} is not its record")
    links = re.findall(r'<td><a href="(/[^"]+)">', page)
    ok(len(links) == len(want) == len(set(links)), f"hawaii/waves-by-month.html lists {len(links)} beaches for {len(want)}")
    ld = json.loads(re.search(r'<script type="application/ld\+json">(.*?)</script>', page, re.S)[1])
    (d,) = [n for n in ld["@graph"] if n["@type"] == "Dataset"]
    ok(d["temporalCoverage"] == f"{D['from']}/{D['to']}" and "license" not in d and 50 <= len(d["description"]) <= 5000, "the data on the table file is not the file's")
    ok("PacIOOS" in d["creditText"] and "is funded through the National Oceanic and Atmospheric Administration" in text(page), "the University's own credit line is missing")
    title, desc = re.search(r"<title>(.*?)</title>", page)[1], re.search(r'name="description" content="([^"]*)"', page)[1]
    ok(len(html.unescape(title)) <= 65 and len(html.unescape(desc)) <= 160, f"title {len(title)}, description {len(desc)} characters")
    ok("<loc>https://oceansafety.app/hawaii/waves-by-month</loc>" in (ROOT / "sitemap.xml").read_text(encoding="utf-8"), "the page is not in the sitemap")
    ok(H.SITE + W.PAGE in (ROOT / "llms.txt").read_text(encoding="utf-8"), "the page is not in llms.txt")


def the_app():
    """what waveYear in index.html says of every beach, run as it stands there"""
    page = P.APP.read_text(encoding="utf-8")
    ok(P.app(page) == page, "index.html: the table is not in step, run scripts/add_wave_app.py")
    ok(P.SAID.read_text(encoding="utf-8") == P.said(), f"{P.SAID.name}: not in step, run scripts/add_wave_app.py")
    code = page[page.index("const WAVE_MONTHS={"):page.index("let _QA_ANS")]
    year = json.loads(subprocess.run(["node", "-e", code + "process.stdout.write(JSON.stringify(Object.fromEntries(Object.keys(WAVE_MONTHS).map(i => [i, waveYear(i)]))))"],
                                     capture_output=True, text=True, check=True).stdout)
    rows, ft = list(P.beaches()), lambda v: f"{W.num(v)} ft"                                                                  # noqa: E731
    ok(set(year) == {b["id"] for b, _, _ in rows} and len(year) == len(rows), f"the app has the waves of {len(year)} beaches for {len(rows)} pages")
    for b, island, r in rows:
        said = year.get(b["id"], [])
        if W.has_season(r):
            want = [f"{words} {W.span(run)}: about {ft(day)} on a typical day, over {ft(ten)} on one day in ten."
                    for words, (run, day, ten) in (("The waves are smallest", r["small"]), ("They are biggest", r["big"]))]
        else:
            low, high, w, s = min(r["typical"]), max(r["typical"]), r["winter"][1], r["summer"][1]
            want = ["No month stands out for small or big waves.",
                    f"A typical day has about {ft(low)} all year." if W.step(low) == W.step(high) else f"A typical day has {W.num(low)} to {ft(high)} all year.",
                    f"One day in ten goes over {ft(w)} in winter and {ft(s)} in summer." if W.bigger_half(r) else f"One day in ten goes over {ft(max(w, s))}."]
        ok(said[:-2] == want and "half a mile out" in " ".join(said[-2:]) and not BAD.search(" ".join(said)), f"{island} {b['id']}: the app says {said}, the record {want}")


def by_hand():
    """sentences on the statewide pages that no number is filled into"""
    side = lambda island, s: D["sides"][island][s]                                                                            # noqa: E731
    for island in ("kauai", "maui", "oahu"):
        big, small = (set(W.months_in(side(island, "North Shore")[k][0])) for k in ("big", "small"))
        ok(big <= {10, 11, 0, 1, 2} and {11, 0, 1} <= big and small >= {5, 6, 7}, f"{island}: the big months of the north shore are {sorted(big)}, not November to March")
    for island, s in (("maui", "South Maui"), ("hawaii", "Kohala")):
        ok(sum(v <= 2 for v in side(island, s)["typical"]) >= 9, f"{s} is not small for most of the year")
    # /hawaii/calm-beaches-in-winter: the side with the smaller waves in January, and the places its first sentence names
    for island, s in (("kauai", "South Shore"), ("maui", "South Maui"), ("oahu", "South Shore"), ("hawaii", "Kohala")):
        jan = {k: v["typical"][0] for k, v in D["sides"][island].items()}
        ok(min(jan, key=jan.get) == s, f"{island}: in January {min(jan, key=jan.get)} is smaller than {s}: {jan}")
        lead = next(iter(W.SIDES[island]))
        ok(W.step(max(r["typical"][0] for r in D["beaches"][island].values() if r["side"] == s)) <= W.step(max(r["typical"][0] for r in D["beaches"][island].values() if r["side"] == lead)),
           f"{island}: the highest of {s} is over the highest of {lead} in January")
    small = {(island, r["side"], i) for island, rows in D["beaches"].items() for i, r in rows.items() if r["typical"][0] <= 2}
    ok({("maui", "South Maui", "kamaole_i"), ("maui", "West Maui", "olowalu"), ("maui", "West Maui", "kaanapali"), ("hawaii", "Kohala", "hapuna"),
        ("oahu", "South Shore", "waikiki")} <= small, f"a beach named as one of the smallest in January is not: {sorted(small)}")
    ok({x[:2] for x in small} == {("maui", "South Maui"), ("maui", "West Maui"), ("hawaii", "Kohala"), ("oahu", "South Shore")},
       f"the smallest waves in January are off {sorted({x[:2] for x in small})}")
    ok(D["sides"]["hawaii"]["Kaʻū"]["typical"][0] >= 2 * D["sides"]["hawaii"]["Kohala"]["typical"][0], "Kaʻū is not far over Kohala in January")
    # "the difference is small" between July and January on the south shores
    for island in ("kauai", "oahu"):
        t = side(island, "South Shore")["typical"]
        ok(0 < t[6] - t[0] <= 1.5, f"{island}: the south shore has {t[6]} in July and {t[0]} in January")
    page = text((ROOT / "hawaii/calm-beaches-in-winter.html").read_text(encoding="utf-8"))
    ok("south side of e" not in page and "Kaʻū" in page, "the winter page names the south side of every island again")
    for f, words in ((ROOT / "hawaii/waves-by-month.html", "On the north shores the big months are November to March. In South Maui and on the Kohala Coast the waves are small for most of the year."),
                     (ROOT / "hawaii/calm-beaches-in-winter.html", "In January the smallest waves in Hawaiʻi are off South Maui, West Maui from Olowalu to Kāʻanapali, the Kohala Coast of Hawaiʻi "
                      "Island and Waikīkī. On Kauaʻi the south shore around Poʻipū has the smallest.")):
        ok(words in text(f.read_text(encoding="utf-8")), f"{f.name}: a sentence checked here has other words now: {words}")


for step in (the_file, what_everyone_knows, the_answers, the_beach_pages, the_side_pages, the_season_pages, the_winter_line, the_statewide_page, the_app, by_hand):
    step()
print(f"{RAN} checks, {len(FAILS)} failures")
for f in FAILS[:40]:
    print(" ", f)
sys.exit(bool(FAILS))
