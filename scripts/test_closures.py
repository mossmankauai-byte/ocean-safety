#!/usr/bin/env python3
"""Checks for the four pages on closed beaches (/hawaii/beach-closures-<island>, scripts/closures.py).

Why: a page that says what is closed today does harm the day it is wrong, and it is read by hand from the pages of four counties and the
State. So this holds it to what the rest of the site says (a park closed on its card, a line in OPEN_NOTES, a trail with a notice), to
its own rules (every entry with a source, the words of the page equal to the list they come from) and to the calendar: a park that shuts
on certain days is closed on those and on no other, and a line with a last day is gone after it. It fails too when the list has not been
read for two months.

Run: python3 scripts/test_closures.py
"""
import datetime
import html
import json
import pathlib
import re
import sys

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
import build_today_pages as T  # noqa: E402
import closures as C  # noqa: E402
import prerender_conditions as P  # noqa: E402

ROOT = T.ROOT
DAY = datetime.date
FAILS = []
RAN = 0
MOST = 60           # days after which the list has to be read again


def ok(cond, msg):
    global RAN
    RAN += 1
    if not cond:
        FAILS.append(msg)


def text(h):
    return re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]+>", " ", h))).replace(" .", ".").replace(" ,", ",").strip()


def page(rel):
    return (ROOT / rel).read_text(encoding="utf-8")


def the_list():
    """scripts/data/closures.json by itself."""
    today = datetime.datetime.now(P.HST).date()
    ok(C.READ <= today, f"closures.json was read on {C.READ}, which is not over yet")
    ok((today - C.READ).days <= MOST, f"The closures were last read on {C.human(C.READ)}. Read the lists again (the addresses are under post in "
       "scripts/data/closures.json), change what changed, set read to the day, then run python3 scripts/build_hawaii_pages.py --only=beach-closures and python3 scripts/live_map.py")
    for k, isl in C.DATA["islands"].items():
        for x in isl["parks"] + isl["days"]:
            who = f"closures.json, {k}, {x.get('name') or x.get('id')}"
            ok(x["url"].startswith("https://") and x["label"], f"{who}: no source")
            ok(all((k, i) in C.RECS for i in C.ids(x)), f"{who}: not one of our beaches")
            ok(x.get("text") or x.get("id") in T.OPEN_NOTES, f"{who}: no words, here or in OPEN_NOTES")
            ok("name" in x or "id" in x, f"{who}: no name")
            ok("until" not in x or DAY.fromisoformat(x["until"]) >= C.READ, f"{who}: its last day was over when the list was read")
            ok("more" not in x or (ROOT / (x["more"][0].strip("/") + ".html")).is_file(), f"{who}: {x.get('more')} is no page of ours")
            r = x.get("shut", {})
            ok(set(r) <= {"weekdays", "dates", "nth"} and all(d in range(7) for d in r.get("weekdays", ())) and all(re.fullmatch(r"\d\d-\d\d", d) for d in r.get("dates", ()))
               and ("nth" not in r or (len(r["nth"]) == 2 and r["nth"][0] in range(7) and r["nth"][1] in range(1, 6))), f"{who}: a rule nobody reads: {r}")
        ok(all(x["k"] in C.HEADS for x in isl["parks"]), f"{k}: a kind of closure nobody reads")
        ok(all(x["url"].startswith("https://") and x["label"] and x["text"] for x in isl["past"] + isl["post"]), f"{k}: an earlier closure or an office without its source")
        said = [i for x in isl["parks"] + isl["days"] for i in C.ids(x)]
        ok(len(said) == len(set(said)), f"{k}: a beach stands on the list twice: {sorted(i for i in said if said.count(i) > 1)}")
        for bid, line in isl.get("own", {}).items():
            ok((k, bid) in C.RECS and bid not in said and bid not in T.OPEN_NOTES, f"{k}: the line for the page of {bid} (own) is for no beach of ours, or for one that has a line already")
            ok(line.endswith(".") and not re.search("[\u2012-\u2015]", line), f"{k}: the line for the page of {bid} needs a period at its end and no dash")


def the_rest_of_the_site():
    """What our records and the beach pages say is closed stands on the page of its island, and the other way round."""
    for (isl, bid), b in C.RECS.items():
        here = C.DATA["islands"][isl]
        entry = next((x for x in here["parks"] if x.get("id") == bid), None)
        ok(bool(b.get("park_closed")) == (bool(entry) and entry["k"] == "closed"), f"{isl} {bid}: closed on {'its card' if b.get('park_closed') else 'the page of closures'} and not on "
           f"{'the page of closures' if b.get('park_closed') else 'its card (park_closed)'}")
        if bid in T.OPEN_NOTES and T.open_note(bid, C.READ.isoformat()):
            ok(any(bid in C.ids(x) for x in here["parks"] + here["days"]) or bid in here.get("road", ()), f"{isl} {bid}: its page has a notice (OPEN_NOTES) that the page of closures does not know")
    trails = json.loads(page("netlify/functions/data/beaches.json"))["trails"]
    for rel, k in C.PAGES.items():
        h, folder = page(rel), rel.split("closures-")[1][:-5]
        links = {m for m in re.findall(rf'href="/{folder}/trails/([\w-]+)"', h)}
        want = {t["id"].replace("_", "-") for t in trails if t["island"] == k and t.get("status") in ("closed", "partial")}
        ok(links == want, f"{rel}: closed trails {sorted(links)}, our records have {sorted(want)}. Run python3 scripts/build_hawaii_pages.py --only=beach-closures")


def the_pages():
    ok(set(C.PAGES) == set(P.CLOSED) and all(P.CLOSED[f] == k for f, k in C.PAGES.items()), "the daily job and scripts/closures.py do not agree on the pages")
    job = re.search(r"git add (.*)", page(".github/workflows/daily-freshness.yml"))[1].split()
    site = page("sitemap.xml")
    for rel, k in C.PAGES.items():
        h, where = page(rel), "/" + rel[:-5]
        ok(rel in job, f"{rel} is written by the daily job and not committed by it")
        ok(f"<loc>https://oceansafety.app{where}</loc>" in site, f"{where} is not in the sitemap")
        parts = {m[1]: (DAY.fromisoformat(m[2]), m[3]) for m in C.PART_RE.finditer(h)}
        ok(set(parts) == set(C.PARTS), f"{rel}: the parts that go by the day are {sorted(parts)}")
        for which, (day, was) in parts.items():
            ok(was == C.PARTS[which](k, day), f"{rel}: the part {which} is not what the list says for {day}. Run python3 scripts/build_hawaii_pages.py --only=beach-closures and python3 scripts/live_map.py")
        ok(h.count('id="alerts-now"') == h.count('id="water-now"') == h.count("<!--/closures-now-->") == h.count('id="live-map"') == 1, f"{rel}: the surf alerts, the water advisories or the map are missing")
        ok(h.index('id="alerts-now"') < h.index('id="water-now"') < h.index('id="live-map"') < h.index("<!-- parks:"), f"{rel}: its parts stand in another order")
        said, all_ = text(h[h.index("<h1"):h.index('class="cta"')]), {i for isl, i in C.RECS if isl == k}
        linked = set(re.findall(r'href="/(?:[\w-]+/)?today/(\w+)"', "".join(t for _, t in parts.values())))
        ok(linked == all_, f"{rel}: our beaches {sorted(all_ ^ linked)} are missing or not ours")
        ok(C.human(C.READ) in said and not re.search(r"\bis open (?:today|now)\b", said.split("Questions visitors ask")[0].replace("Is it open today?", "")), f"{rel}: calls a beach open, or does not name the day the lists were read")
        ok(not re.search(r"\b(?:un)?safe(?:ly|r|st)?\b|undefined|None\b", said), f"{rel}: {re.search(r'.{30}(?:safe|undefined|None).{30}', said)}")
        ok("That says nothing about the water today" in said and "Read the signs when you get there" in said, f"{rel}: lost the words on what the list does not say")
        for a in set(re.findall(r'href="(/[^"?#]*)"', h)):
            f = a.strip("/")
            ok(not f or any((ROOT / x).is_file() for x in (f, f + ".html", f + "/index.html")), f"{rel}: links to {a}, which is no page")
        desc = P.LEAD_RE.sub("", html.unescape(re.search(r'<meta name="description" content="([^"]*)"', h)[1]), count=1)
        ok(len(desc) <= 160 and desc.startswith(f"As of {C.human(C.READ)}: ") and len(html.unescape(re.search(r"<title>(.*?)</title>", h)[1])) <= 65, f"{rel}: its title or its search description: {desc}")
        for x in C.DATA["islands"][k]["parks"]:
            ok(f'href="{T.e(x["url"])}"' in parts["parks"][1], f"{rel}: {C.name(k, x)} without its source")


def the_calendar():
    """The parts that go by the day, on days chosen for it."""
    on = lambda k, which, *d: text(C.PARTS[which](k, DAY(*d)))          # noqa: E731
    line = lambda k, *d: next((x for x in re.findall(r"<li>(.*?)</li>", C.closed(k, DAY(*d))) if "own schedule" in x), "")   # noqa: E731
    isl = C.DATA["islands"]
    has = lambda k, i: any(i in C.ids(x) for x in isl[k]["days"])       # noqa: E731
    if has("oahu", "hanauma_bay"):
        for d, shut in (((2026, 12, 28), 1), ((2026, 12, 29), 1), ((2026, 12, 30), 0), ((2026, 12, 31), 0), ((2027, 1, 1), 1), ((2027, 1, 2), 0), ((2027, 12, 25), 1)):
            ok(("hanauma_bay" in line("oahu", *d)) == bool(shut), f"Hanauma Bay on {DAY(*d):%A %Y-%m-%d}: {text(line('oahu', *d)) or 'open'}")
        ok(on("oahu", "closed", 2026, 12, 28).count("Closed on Monday, December 28, 2026 by its own schedule") == 1, on("oahu", "closed", 2026, 12, 28))
    if has("kauai", "mahaulepu"):
        for d, shut in (((2026, 12, 28), 0), ((2026, 12, 29), 1), ((2027, 1, 1), 1), ((2027, 1, 2), 0), ((2027, 1, 3), 0)):
            ok(("mahaulepu" in line("kauai", *d)) == bool(shut), f"Māhāʻulepū on {DAY(*d):%A}: {text(line('kauai', *d)) or 'open'}")
    if has("hawaii", "kahaluu") and has("hawaii", "pohoiki"):
        for d, who in (((2027, 1, 7), "kahaluu"), ((2027, 1, 14), ""), ((2027, 1, 21), "pohoiki"), ((2027, 1, 28), ""), ((2027, 2, 4), "kahaluu"), ((2027, 2, 18), "pohoiki"), ((2027, 1, 8), "")):
            ok({i for i in ("kahaluu", "pohoiki") if i in line("hawaii", *d)} == ({who} if who else set()), f"Thursday closings on {DAY(*d)}: {text(line('hawaii', *d))}")
        said = on("hawaii", "days", 2027, 1, 7)
        ok("The next one is today, Thursday, January 7, 2027." in said and "The next one is Thursday, January 21, 2027." in said, said)
        ok("The next one is Thursday, February 4, 2027." in on("hawaii", "days", 2027, 1, 8), on("hawaii", "days", 2027, 1, 8))
    for k, x in ((k, x) for k in isl for x in isl[k]["parks"] + isl[k]["days"] if x.get("until")):
        last = DAY.fromisoformat(x["until"])
        which = "parks" if x in isl[k]["parks"] else "days"
        a, b = (text(C.PARTS[which](k, d)) for d in (last, last + datetime.timedelta(1)))
        ok(C.name(k, x) in a and C.name(k, x) not in b, f"{k}: {C.name(k, x)} on {last} and the day after")
        ok(all(i in C.others(k, last + datetime.timedelta(1)) for i in C.ids(x)), f"{k}: after its last day {C.name(k, x)} is not among the other beaches")
    lane = DAY.fromisoformat(T.ONE_LANE[1])
    ok(("one lane" in text(C.days("kauai", lane))) and "one lane" not in text(C.days("kauai", lane + datetime.timedelta(1))), "the one lane road past Hanalei")
    for k in isl:                                                        # what is on no list and what is named add up, on every day of a year
        for n in range(0, 366, 5):
            d = C.READ + datetime.timedelta(n)
            ok(len(C.named(k, d)) + len(C.on_none(k, d)) == sum(i == k for i, _ in C.RECS), f"{k} {d}: beaches do not add up")


def the_daily_job():
    """closures_now: a new day changes the parts whose words change, a check that failed leaves its part alone, nothing new leaves the page alone."""
    rel, k = "hawaii/beach-closures-oahu.html", "oahu"
    h, at = page(rel), lambda s: datetime.datetime.fromisoformat(s + "-10:00")
    days = {c.get("name"): c for c in json.loads(page("tests/nws/cases.json"))}
    descs = lambda x: [m[3] for m in P.DESC_RE.finditer(x)]             # noqa: E731
    now = at("2026-12-29T05:00:00")                                      # a Tuesday
    water = lambda *l: P.water_words(now, {k: {"at": now.isoformat(), "island": k, "rivers": {}, "tests": {}, "adv": list(l), "more": []}})["pages"][k]   # noqa: E731
    calm = P.closures_now(h, k, [], water(), now)
    ok("Closed on Tuesday, December 29, 2026 by its own schedule" in text(calm), "the short answer does not follow the day")
    ok("Updated December 29, 2026" in calm and '"dateModified": "2026-12-29"' in calm.replace('":"', '": "'), "a page that changed keeps its old day")
    ok("NWS" not in "".join(descs(calm)) and "No High Surf Advisory or High Surf Warning was in effect at our 40 beaches on Oʻahu" in text(calm), descs(calm)[0])
    ok("No water advisory was open on Oʻahu" in text(calm), "that no advisory is open is not said with its time")
    bare = re.sub(r"<p[^>]*data-nosnippet[^>]*>.*?</p>", "", calm, flags=re.S)
    ok("No High Surf" not in text(bare) and "No water advisory" not in text(bare), "a search preview can quote that there is none")
    ok(P.closures_now(calm, k, [], water(), now) == calm, "running again changes the page")
    ok(P.closures_now(calm, k, None, None, now) == calm, "a day on which nothing could be read changes the page")
    next_ = P.closures_now(calm, k, None, None, at("2026-12-30T05:00:00"))
    ok("by its own schedule" not in text(next_) and "Updated December 30, 2026" in next_ and P.NOW_RE.search(next_)[0] == P.NOW_RE.search(calm)[0], "Wednesday: the bay is open again, and the alerts keep the time they were read")
    marks = {m[1]: m[2] for m in C.PART_RE.finditer(next_)}
    ok(marks["closed"] == "2026-12-30" and marks["others"] == {m[1]: m[2] for m in C.PART_RE.finditer(h)}["others"], f"a part whose words are the same changes its day: {marks}")
    f = days["follows"]
    surf = P.closures_now(h, k, f["features"], water({"type": "brown", "place": "Haleʻiwa <b>Beach</b>", "posted": "2026-12-26", "wide": False, "beaches": ["haleiwa_alii"]}), at(f["now"][:19]))
    said = text(surf)
    ok("High Surf Advisory until Sun Dec 27, 11:59 PM, then a High Surf Warning until Mon Dec 28, 11:59 PM for north facing shores. " in said and "Kauaʻi and" not in text(P.NOW_RE.search(surf)[0]), text(P.NOW_RE.search(surf)[0])[:300])
    ok("Haleʻiwa &lt;b&gt;Beach&lt;/b&gt;" in surf and "Haleʻiwa <b>" not in surf, "a name from the State's list is read as markup, or not there")
    ok(all(d.startswith("Dec 27: NWS High Surf Advisory until Sun Dec 27, 11:59 PM, then a High Surf Warning until Mon Dec 28, 11:59 PM (read 8:00 AM HST). As of ") for d in descs(surf)) and len(descs(surf)) == 3, descs(surf)[0])
    big = json.loads(page("tests/nws/big.json"))[0]
    wave = P.closures_now(surf, k, big["features"], None, at(big["now"][:19]))
    ok("a National Weather Service Tsunami Warning was in effect for Oʻahu." in text(wave) and all(d.startswith("As of ") for d in descs(wave)), descs(wave)[0])
    T.check(rel, surf)


if __name__ == "__main__":
    for part in (the_list, the_rest_of_the_site, the_pages, the_calendar, the_daily_job):
        part()
    print(f"closed beaches: {RAN} checks, {len(FAILS)} failures")
    if FAILS:
        sys.exit("\n".join(FAILS[:25]))
