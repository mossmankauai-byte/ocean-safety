#!/usr/bin/env python3
"""Checks for "Is <beach> open today?" on the beach pages (open_today in scripts/closures.py, OPEN_NOTES in build_today_pages.py).

Why: that question is what visitors type most, and the answer says that a park is closed, or that we found no closure on a
certain day. It has to be the one the lists give, on every beach page, the same in the text people read and in the data
search engines read, and it has to change when a line ends or a day with a closed gate comes. The daily job writes it
(add_open_today_faq.py), so an answer may be up to two days old here, and this fails when it is older.

Run: python3 scripts/test_open_notes.py
"""
import datetime
import html
import json
import pathlib
import re
import sys

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
import ctr_beach_meta as M  # noqa: E402
import add_open_today_faq as A  # noqa: E402
import build_today_pages as T  # noqa: E402
import closures as C  # noqa: E402

FAILS = []
RAN = 0
DAY = datetime.date


def ok(cond, msg):
    global RAN
    RAN += 1
    if not cond:
        FAILS.append(msg)


def last_day_rule():
    text = "The gates lock at 5:00 PM."
    T.OPEN_NOTES["_test"] = (text, "2026-12-31")
    try:
        ok(T.open_note("_test", "2026-12-26") == text, "a line with a last day is missing before that day")
        ok(T.open_note("_test", "2026-12-31") == text, "a line with a last day is missing on that day")
        ok(T.open_note("_test", "2027-01-01") == "", "a line with a last day is still given the day after")
        ok(T.open_note("_nobody") == "", "a beach with no line gets one")
        T.OPEN_NOTES["_test"] = ["The gate has set hours.", (text, "2026-12-31")]
        ok(T.open_note("_test", "2026-12-31") == f"The gate has set hours. {text}", "of two lines one is missing while both are in force")
        ok(T.open_note("_test", "2027-01-01") == "The gate has set hours.", "of two lines the one with a last day does not come off alone")
    finally:
        del T.OPEN_NOTES["_test"]


def the_lines():
    for bid, note in T.OPEN_NOTES.items():
        for text, last in T.note_lines(note):
            ok(not re.search("[\u2012-\u2015]", text), f"{bid}: a dash in the line")
            ok(text.endswith("."), f"{bid}: the line has to end with a period, the next sentence follows it")
            ok(not last or re.fullmatch(r"\d{4}-\d\d-\d\d", last), f"{bid}: the last day is not a date: {last}")
    ok(set(T.LIST_NOTES) <= set(T.OPEN_NOTES), f"in LIST_NOTES and not in OPEN_NOTES: {sorted(set(T.LIST_NOTES) - set(T.OPEN_NOTES))}")


def the_answer():
    """What the answer holds, for every beach, on a week of days and on the days on which something ends."""
    today = DAY.fromisoformat(T.TODAY)
    ends = {DAY.fromisoformat(x) + datetime.timedelta(n) for x in ("2026-12-31", "2027-01-31", T.ONE_LANE[1]) for n in (0, 1)}
    none = f"On {C.human(C.READ)} we went through the closure notices of the "
    for (k, bid), b in C.RECS.items():
        isl = C.DATA["islands"][k]
        for day in sorted({today + datetime.timedelta(n) for n in range(7)} | {d for d in ends if d >= today}):
            q, a = C.open_today(bid, b["name"], "the County", day)
            parks, days = C.now_on(k, day)
            shut, own = next((x for x in parks if bid in C.ids(x)), None), isl.get("own", {}).get(bid, "")
            who = f"{bid} on {day}"
            ok(q == f"Is {b['name']} open today?" and a.endswith(f"Every closure we found: {b['island_name']} beach closures today."), f"{who}: {q} {a[-80:]}")
            ok((none in a) == (shut is None), f"{who}: says that we found no closure at a place that has one, or does not say it: {a[:200]}")
            for text, last in T.note_lines(T.OPEN_NOTES.get(bid) or []):
                ok((text in a) == (not last or day.isoformat() <= last), f"{who}: the line '{text[:50]}' is there after its last day, or missing before it")
            ok(own in a, f"{who}: its own line is missing")
            ok("this page cannot confirm" not in a and not re.search(r"\b(?:un)?safe\b|None\b(?! of this)|  |\.\.", a), f"{who}: {a[:200]}")
            plain = a if shut or bid in T.OPEN_NOTES or any(bid in C.ids(x) for x in days) else ""
            ok(plain or not re.search(r"\bis (?:an )?open\b", a), f"{who}: calls a beach open that no schedule calls so")
    said = lambda bid, *d: C.open_today(bid, "it", "the County", DAY(*d))[1]     # noqa: E731
    for bid, d, line in (("hanauma_bay", (2026, 12, 28), "Monday, December 28, 2026 is a closed day, and the next open one is Wednesday, December 30, 2026."),
                         ("hanauma_bay", (2026, 12, 30), "Wednesday, December 30, 2026 is an open day."),
                         ("hanauma_bay", (2027, 1, 1), "Friday, January 1, 2027 is a closed day, and the next open one is Saturday, January 2, 2027."),
                         ("mahaulepu", (2026, 12, 28), "Monday, December 28, 2026 is an open day."),
                         ("mahaulepu", (2026, 12, 29), "Tuesday, December 29, 2026 is a closed day, and the next open one is Saturday, January 2, 2027."),
                         ("kahaluu", (2027, 1, 7), "The next one is today, Thursday, January 7, 2027."),
                         ("pohoiki", (2027, 1, 7), "The next one is Thursday, January 21, 2027.")):
        if any(bid in C.ids(x) and x.get("shut") for isl in C.DATA["islands"].values() for x in isl["days"]):
            ok(line in said(bid, *d), f"{bid} on {DAY(*d)}: {said(bid, *d)}")
    ok(C.link("Every closure we found: Hawaiʻi Island beach closures today.") == 'Every closure we found: <a href="/hawaii/beach-closures-big-island">Hawaiʻi Island beach closures today</a>.', "the link to the page of all closures")


def the_pages():
    today, seen = DAY.fromisoformat(T.TODAY), set()
    for path, agency in A.pages():
        page, where = path.read_text(encoding="utf-8"), path.relative_to(T.ROOT)
        asked = A.OPEN_Q.findall(page)
        ok(len(asked) == 1, f"{where}: asks {len(asked)} times whether it is open today")
        if len(asked) != 1:
            continue
        seen.add(path.stem)
        q, name, shown = asked[0]
        data = [x["acceptedAnswer"]["text"] for g in json.loads(A.LD.search(page)[2])["@graph"] if g.get("@type") == "FAQPage" for x in g["mainEntity"] if x["name"] == html.unescape(q)]
        ok(data == [html.unescape(re.sub(r"<[^>]+>", "", shown))], f"{where}: the open today answer on the page and in its data differ")
        want = [A.shown(C.open_today(path.stem, html.unescape(name), agency, today - datetime.timedelta(n))[1]) for n in range(3)]
        ok(shown in want, f"{where}: the open today answer is not the one the lists give. Run python3 scripts/add_open_today_faq.py")
        box, days = A.BOX.search(page), [today - datetime.timedelta(n) for n in range(3)]
        ok(box, f"{where}: no box under the title")
        inside = A.BOX_LINE.findall(box[0]) if box else []
        shorts = [C.short(path.stem, html.unescape(name), d) for d in days]
        ok(any(inside == ([f'<p style="margin:0 0 4px"><span id="closures-line">{A.shown(s)}</span></p>'] if s else []) for s in shorts),
           f"{where}: the closures line in the box is not the one the lists give. Run python3 scripts/add_open_today_faq.py")
        ok(inside or "Park closed until further notice" in (box[0] if box else ""), f"{where}: the box says nothing of closures")
        ok(not inside or box[0].index("closures-line") > box[0].index("Today at a glance"), f"{where}: the closures line stands above the alerts")
        to = re.search(r'<a href="(/hawaii/beach-closures-[\w-]+)">', shown)
        ok(to and (T.ROOT / (to[1].strip("/") + ".html")).is_file(), f"{where}: no link to the page of all closures")
    ok(seen == set(C.ISLAND), f"beaches without a page, or pages without a beach: {sorted(seen ^ set(C.ISLAND))}")
    ok(set(T.OPEN_NOTES) <= seen, f"a line for a beach with no page: {sorted(set(T.OPEN_NOTES) - seen)}")


def the_short_line():
    """The few words in the box: a warning is never cut off, and a page that found no closure says at once that this is no word on the water."""
    for bid, k in C.ISLAND.items():
        s = C.short(bid, "X Beach", DAY.fromisoformat(T.TODAY))
        x = next((x for l in C.now_on(k, DAY.fromisoformat(T.TODAY)) for x in l if bid in C.ids(x)), {})
        ok(bool(s) != (x.get("k") == "closed"), f"{bid}: a line in the box of a closed park, or none elsewhere")
        ok(not s or x.get("k") in ("unsure", "away") or "says nothing about the water" in s, f"{bid}: {s}")
        ok(not re.search(r"\bsafe\b", s, re.I), f"{bid}: {s}")
    if C.DATA["read"] == "2026-12-28":        # a notice that has run out since the lists were read is not denied
        for bid, d in (("hapuna", DAY(2027, 1, 1)), ("spencer", DAY(2027, 2, 1))):
            ok("apart from one for earlier days" in C.short(bid, "X", d), f"{bid} on {d}: {C.short(bid, 'X', d)}")
        ok("apart from" not in C.short("hanalei", "X", DAY(2027, 2, 1)), "hanalei had no notice that ran out")
    ok("Do not attempt it." in C.short("kaihalulu_red_sand", "X", DAY(2026, 12, 29)), "the box of Kaihalulu lost its warning")
    ok("do not go around it" in C.short("queens_bath", "X", DAY(2026, 12, 29)), "the box of Queen's Bath lost its warning")


def the_titles():
    """A page that is marked as no swimming beach offers no swimming in a title that names closures."""
    for (tree, stem), kind in M.ASKED.items():
        page = (T.ROOT / tree / f"{stem}.html").read_text(encoding="utf-8")
        ok(not re.search(r'"category": ?"noswim"|⚠ Not a swimming beach', page) or kind == "hazard", f"{tree}/{stem}: its title offers swimming")
        title = html.unescape(re.search(r"<title>(.*?)</title>", page)[1])
        ok("Closures" in title and ("Swim" in title) == (kind != "hazard"), f"{tree}/{stem}: {title}")


the_titles()
last_day_rule()
the_lines()
the_short_line()
the_answer()
the_pages()
if FAILS:
    print(f"open today answers: {len(FAILS)} of {RAN} checks failed\n  " + "\n  ".join(FAILS[:25]))
    sys.exit(1)
print(f"open today answers: {RAN} checks passed")
