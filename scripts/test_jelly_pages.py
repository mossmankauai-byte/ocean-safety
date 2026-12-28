#!/usr/bin/env python3
"""Checks for the five box jellyfish calendars, their table file and the answer on the beach pages (scripts/jellyfish.py).

Why: until Dec 28 2026 four of our pages told people to scrape a sting with a card, which University of Hawaiʻi tests found makes it
worse. And a calendar is wrong the day after its first window is over. So this holds
- every page, record, dictionary and function of the site to one first aid: nobody is told to scrape a sting or to put ice on it
- the days to the moon: the full moons of two years as an astronomy library gives them (PyEphem, Hawaiʻi time)
- the list of warnings to its rules: a day, a place we know, a report, and no day twice on one island
- the pages, the 18 or so beach pages and the table file to that list and to today
- titles, descriptions and house rules for the pages as they will be built on each day of the next two years
- the daily job to building them and to committing what it built

Run: python3 scripts/test_jelly_pages.py
"""
import datetime
import html
import json
import os
import pathlib
import re
import sys

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
import add_jelly_faq as F  # noqa: E402
import add_sunset_faq as A  # noqa: E402
import build_hawaii_pages as H  # noqa: E402
import build_shore_pages as SH  # noqa: E402
import jellyfish as J  # noqa: E402

ROOT, S, T = J.ROOT, SH.S, SH.T
DAY = datetime.date
TODAY = datetime.datetime.now(datetime.timezone(datetime.timedelta(hours=-10))).date()
# The daily job writes the pages before dawn, so until then yesterday's are right.
DAYS = (TODAY, TODAY - datetime.timedelta(days=1))
MOONS = """2026-12-23 2027-01-22 2027-02-20 2027-03-22 2027-04-20 2027-05-20 2027-06-18 2027-07-18 2027-08-16 2027-09-15 2027-10-15 2027-11-13 2027-12-13
2028-01-11 2028-02-10 2028-03-10 2028-04-09 2028-05-08 2028-06-06 2028-07-06 2028-08-04 2028-09-03 2028-10-03 2028-11-01 2028-12-01 2028-12-31""".split()
ISLANDS = {"kauai": "kauai", "maui": "maui", "oahu": "oahu", "big-island": "hawaii"}       # folder of the pages, name in the records
FAILS = []
RAN = 0


def ok(cond, msg):
    global RAN
    RAN += 1
    if not cond:
        FAILS.append(msg)


def text(h):
    return re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]+>", " ", h))).strip()


def head(h):
    """(title, search description) as a reader sees them"""
    return (html.unescape(re.search(r"<title>(.*?)</title>", h)[1]), html.unescape(re.search(r'<meta name="description" content="([^"]*)"', h)[1]))


def the_moon():
    ok([str(m) for m in J.windows("2026-12-28", 24.3)] == MOONS, "the full moons from December 2026 to December 2028 are not those of the astronomy library")
    for a, z in zip(MOONS, MOONS[1:]):
        a, z = DAY.fromisoformat(a), DAY.fromisoformat(z)
        for n in range((z - a).days):
            day = a + J.days(n)
            ok(J.moon_before(day) == a, f"the full moon before {day} is {a}, not {J.moon_before(day)}")
            first = J.windows(str(day))[0]
            ok(first == (a if n <= J.LAST else z), f"on {day} the next days are those after {first}")
            ok(J.when([first], day).startswith("Those days are now") == (J.FIRST <= n <= J.LAST), f"on {day}, {n} days after a full moon: {J.when([first], day)}")
    for a, z, want in (("2026-12-31", "2027-01-04", "December 31, 2026 to January 4, 2027"), ("2027-01-30", "2027-02-03", "January 30 to February 3, 2027"),
                       ("2027-06-26", "2027-06-30", "June 26 to 30, 2027")):
        ok(J.stretch(DAY.fromisoformat(a), DAY.fromisoformat(z)) == want, f"{a} to {z} reads {J.stretch(DAY.fromisoformat(a), DAY.fromisoformat(z))}")


def the_list():
    """scripts/data/jellyfish_signs.json by itself"""
    known = {(b["island"], b["id"]) for b in json.loads((ROOT / "netlify/functions/data/beaches.json").read_text(encoding="utf-8"))["beaches"]}
    ok(J.READ <= TODAY, f"the list was read on {J.READ}, which is not over yet")
    for k in J.LABEL:
        ids = [i for x in J.DATA["places"][k].values() for i in x]
        ok(len(ids) == len(set(ids)) and all((k, i) in known for i in ids), f"{k}: a place names a beach twice, or one that is not ours")
        rows = J.warnings(k)
        ok(len({r["day"] for r in rows}) == len(rows), f"{k}: two warnings on one day")
        for r in rows:
            who = f"{k}, {r['day']}"
            ok(DAY(2018, 1, 1) <= r["day"] <= J.READ, f"{who}: not between 2018 and the day the list was read")
            ok(r["at"] and all(a in J.DATA["places"][k] or a in J.DATA["shores"] for a in r["at"]), f"{who}: a place that is in neither list: {r['at']}")
            ok(set(r["closed"]) <= set(r["at"]), f"{who}: closed is not among its places")
            ok(r["url"].startswith("https://") and (not r["also"] or r["also"].startswith("https://")), f"{who}: no report")
        named = {a for r in rows for a in r["at"]}
        ok(set(J.DATA["places"][k]) <= named, f"{k}: a place that no warning names: {set(J.DATA['places'][k]) - named}")
    n = [len(J.warnings(k)) for k in J.LABEL]
    csv = (ROOT / J.FILE).read_text(encoding="utf-8")
    ok(csv == J.table_file(), f"{J.FILE} is behind the list: python3 scripts/build_hawaii_pages.py --only=box-jellyfish-calendar")
    ok(csv.count("\n") == sum(n) + 1, f"{J.FILE} holds {csv.count(chr(10)) - 1} warnings, the list {sum(n)}")
    ok(f"/{J.FILE}\n  Content-Type: text/csv; charset=utf-8\n  Link: <{J.SITE}{J.PAGE}>; rel=\"canonical\"" in (ROOT / "_headers").read_text(encoding="utf-8"),
       f"_headers has no rule for {J.FILE}")
    llms = (ROOT / "llms.txt").read_text(encoding="utf-8")
    ok(f"{J.SITE}{J.PAGE}\n" in llms and f"{J.SITE}/{J.FILE}\n" in llms, "llms.txt does not name the page or its table file")


def same_day(h, who, *parts):
    """Every part that goes by the date is on the page as it reads today, or all of them as they read yesterday."""
    ok(any(all(html.escape(str(p(d)), quote=False) in h or str(p(d)) in h for p in parts) for d in DAYS),
       f"{who}: its days are not those of {DAYS[0]}. Run the builders named in scripts/jellyfish.py")


def the_calendars():
    files = {k: f"{k}/beaches/box-jellyfish-calendar-{k}.html" for k in ISLANDS}
    moons = lambda d: J.windows(str(d))                                                                                       # noqa: E731
    for k, rel in {**files, "": "hawaii/box-jellyfish-calendar.html"}.items():
        h = (ROOT / rel).read_text(encoding="utf-8")
        title, desc = head(h)
        h1 = text(re.search(r"<h1>(.*?)</h1>", h, re.S)[1])
        same_day(h, rel, lambda d: J.table(moons(d)), lambda d: J.when(moons(d), d))
        ok(any(f"Calendar {J.span(moons(d))}:" in title and h1.endswith(f"calendar {J.span(moons(d))}") for d in DAYS), f"{rel}: the year in its title or heading is not the one of its days")
        ok(any(J.describe("X", moons(d), d, "").split(": ", 1)[1].strip() in desc for d in DAYS), f"{rel}: the days in its search description are over: {desc}")
        ok(h.count(J.first_aid_block()) == 1, f"{rel}: first aid is not the one of scripts/jellyfish.py")
        ok(h.index("<!--/jelly-dates-->") < h.index("<!-- live-map") < h.index("If a box jellyfish stings you"), f"{rel}: the map stands above the dates, or below first aid")
        ld = re.search(r'<script type="application/ld\+json">(.*?)</script>', h, re.S)[1]
        for q, a in (J.SEASON, J.HOUR, J.STUNG):
            ok(f"<dt>{T.e(q)}</dt>" in h and a in " ".join(x["acceptedAnswer"]["text"] for g in json.loads(ld)["@graph"] if g.get("@type") == "FAQPage" for x in g["mainEntity"]),
               f"{rel}: the answer to {q!r} is missing or is another one in the page data")
        if k:
            isl = ISLANDS[k]
            ok(J.warnings_block(isl) in h, f"{rel}: its warnings are behind the list")
            ok(J.short(isl) in text(h), f"{rel}: its opening lines are behind the list")
            ok(f"box-jellyfish-calendar-{k}.ics" in h and (ROOT / rel.replace(".html", ".ics")).is_file(), f"{rel}: no calendar file")
        else:
            ok(J.by_day_table() in h and f'href="/{J.FILE}"' in h, f"{rel}: its table by day is behind the list, or it does not link the table file")
            ok(json.dumps(J.dataset(json.loads(ld)["@graph"][0]["dateModified"]), ensure_ascii=False) in ld, f"{rel}: the table file is not described in the page data")
            ok(all(f'href="/{x[:-5]}"' in h for x in files.values()), f"{rel}: an island's calendar is not linked")


def the_beaches():
    named = {(k, i) for k in J.LABEL for ids in J.DATA["places"][k].values() for i in ids}
    asked = set()
    for path, b, isl in A.pages():
        h = path.read_text(encoding="utf-8")
        has = re.search(rf"<dt>{J.STARTS}([^<]*)</dt><dd>(.*?)</dd>", h, re.S)
        want = [J.answer(b, html.unescape(A.FIRST.search(h)[1]), isl, d) for d in DAYS] if A.FIRST.search(h) else [None]
        ok(bool(has) == bool(want[0]), f"{path.name}: {'an answer that no warning stands behind, or a closed park with one' if has else 'no answer, though a warning named it'}. "
           "Run python3 scripts/add_jelly_faq.py")
        if not has or not want[0]:
            continue
        asked.add((isl, b["id"]))
        ok(has[2] in [J.link(html.escape(a)) for _, a in want], f"{path.name}: its answer is not the one of today. Run python3 scripts/add_jelly_faq.py")
        ok(F.put(h, b, isl).count(f"<dt>{J.STARTS}") == 1, f"{path.name}: a second run writes the question twice")
        ok(f'href="{J.page(isl)}"' in has[2] and "Look for signs at the beach and ask the lifeguard." in has[2], f"{path.name}: no link, or no word on the signs")
    shut = {(isl, b["id"]) for _, b, isl in A.pages() if b.get("park_closed")}
    ok(asked == named - shut, f"beaches that a warning named and that have no answer: {named - shut - asked}")


def site_files():
    """every page, record, dictionary and function a visitor can meet"""
    for folder, below, names in os.walk(ROOT, followlinks=True):
        below[:] = sorted(d for d in below if not d.startswith(".") and d not in ("tests", "scripts", "node_modules", "vendor"))
        yield from (pathlib.Path(folder, n) for n in sorted(names) if n.endswith((".html", ".js", ".mjs", ".json", ".txt")))


def around(t, words, reach):
    """the stretches of a text around each of some words, joined where they meet"""
    low, spots, out = t.lower(), [], []
    for w in words:
        i = low.find(w)
        while i >= 0:
            spots.append(i)
            i = low.find(w, i + 1)
    for i in sorted(spots):
        if out and i - reach < out[-1][1]:
            out[-1][1] = i + reach
        else:
            out.append([max(i - reach, 0), i + reach])
    return [t[a:z] for a, z in out]


def first_aid():
    """One first aid on the whole site. Every sentence near a sting that speaks of scraping, a card, ice or a home remedy has to be one of ours that says not to."""
    fine = ("Do not scrape it off with a card.", "Do not scrape the skin and do not put ice on it", "scraping and ice made it worse", "No ice.")
    wrong = re.compile(r"scrap|\bcards? to\b|with a card|or a card|gloved|\bice\b|\burin|\bpee\b|tenderi[sz]er|baking soda|\brub\b", re.I)
    seen = 0
    for f in site_files():
        for part in around(f.read_text(encoding="utf-8", errors="ignore"), ("jellyfish", "tentacle", " sting", ">sting", " stung"), 260):
            ours = [(m.start(), m.end()) for x in fine for m in re.finditer(re.escape(x), part)]
            for m in wrong.finditer(part):
                seen += 1
                ok(any(a <= m.start() < z for a, z in ours),
                   f"{f.relative_to(ROOT)}: advice on a sting that the tests contradict: ...{' '.join(part[max(m.start() - 60, 0):m.end() + 60].split())}")
    ok(seen > 20, "the search for wrong first aid found nothing at all to read")
    says = " ".join((J.STUNG[1], J.HELP, text(J.first_aid_block())))
    ok(not re.search(r"\d+\s*(?:minutes|min\b|degrees|°|to \d+ minutes)|seawater|salt water", says), "first aid names minutes, a temperature or seawater, on which the sources differ")
    ok("911" in J.STUNG[1] and "911" in J.first_aid_block() and "vinegar" in J.STUNG[1], "first aid without 911 or vinegar")


def two_years():
    """The pages as they will be built, on the days on which something changes: a window begins, it is over, the year in the title moves."""
    style = T.hub_style() + SH.EXTRA_STYLE
    beaches = {k: [b for b in S.beaches_for(k) if isinstance(b.get("lat"), (int, float)) and SH.has_page(k, b)] for k in ISLANDS}
    was = SH.TODAY, H.TODAY
    turns = sorted({DAY.fromisoformat(m) + J.days(n) for i, m in enumerate(MOONS) for n in ((J.FIRST, J.LAST, J.LAST + 1) if i < 6 else (J.LAST + 1,))}
                   | {DAY(y, 12, d) for y in (2027, 2028) for d in (25, 26, 31)})
    try:
        for day in turns:
            SH.TODAY = H.TODAY = str(day)
            moons = J.windows(str(day))
            ok(12 <= len(moons) <= 13, f"{day}: {len(moons)} windows for a year")
            ends = [(m + J.days(J.LAST)).year for m in moons]
            ok(all(str(y) in J.span(moons) for y in set(ends) if ends.count(y) > 2), f"{day}: the title says {J.span(moons)}, the windows end in {ends}")
            made = {f"{k}, {day}": SH.jelly_page(k, beaches[k], style)[2] for k in ISLANDS}
            made[f"statewide, {day}"] = H.jellyfish()
            for who, h in made.items():
                title, desc = head(h)
                ok(len(title) <= 65, f"{who}: a title of {len(title)}: {title}")
                ok(len(desc) <= 160 and desc.endswith("."), f"{who}: a description of {len(desc)}: {desc}")
                ok(f"Calendar {J.span(moons)}" in title, f"{who}: no year in the title: {title}")
                try:
                    T.check(who, h)
                except ValueError as err:
                    ok(False, str(err))
    finally:
        SH.TODAY, H.TODAY = was


def the_job():
    job = (ROOT / ".github/workflows/daily-freshness.yml").read_text(encoding="utf-8")
    add = re.search(r"git add sitemap\.xml .*", job)[0].split()
    ok(all(x in job for x in ("scripts/build_shore_pages.py", "scripts/add_jelly_faq.py", "--only=box-jellyfish-calendar")), "the daily job does not build the days")
    ok("hawaii/box-jellyfish-calendar.html" in add and J.FILE in add and all(f"{k}/beaches/" in add for k in ISLANDS), "the daily job does not commit what it built")


if __name__ == "__main__":
    for part in (the_moon, the_list, the_calendars, the_beaches, first_aid, two_years, the_job):
        part()
    for f in FAILS[:40]:
        print("FAIL", f)
    print(f"{'FAIL' if FAILS else 'PASS'} · {RAN} checks, {len(FAILS)} failed")
    sys.exit(1 if FAILS else 0)
