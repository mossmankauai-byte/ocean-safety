#!/usr/bin/env python3
"""Checks for the agency lines in "Is <beach> open today?" (OPEN_NOTES in build_today_pages.py).

Why: that question is what visitors type most, and a line there says a park is closed. It has
to reach the page, say the same in the answer people read and in the data search engines read,
and be gone when it stops being true. A line written with a last day (New Year's Eve gates)
comes off when the daily job runs add_open_today_faq.py: this fails if it is still up two days later.

Run: python3 scripts/test_open_notes.py
"""
import datetime
import html
import json
import pathlib
import re
import sys

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
import add_open_today_faq as A  # noqa: E402
import build_today_pages as T  # noqa: E402

FAILS = []
RAN = 0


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
            ok(not re.search("[\u2013\u2014]", text), f"{bid}: a dash in the line")
            ok(text.endswith("."), f"{bid}: the line has to end with a period, the next sentence follows it")
            ok(not last or re.fullmatch(r"\d{4}-\d\d-\d\d", last), f"{bid}: the last day is not a date: {last}")
    ok(set(T.LIST_NOTES) <= set(T.OPEN_NOTES), f"in LIST_NOTES and not in OPEN_NOTES: {sorted(set(T.LIST_NOTES) - set(T.OPEN_NOTES))}")


def the_pages():
    late = (datetime.date.fromisoformat(T.TODAY) - datetime.timedelta(days=2)).isoformat()
    seen = set()
    for tree in A.TREES:
        for path in sorted((T.ROOT / tree).glob("*.html")):
            if path.name in A.SKIP:
                continue
            page = path.read_text(encoding="utf-8")
            m = A.OPEN_Q.search(page)
            if not m:
                continue
            q, shown = html.unescape(m.group(1)), html.unescape(m.group(3))
            ld = json.loads(A.LD.search(page).group(2))
            data = [x["acceptedAnswer"]["text"] for g in ld["@graph"] if g.get("@type") == "FAQPage" for x in g["mainEntity"] if x["name"] == q]
            where = path.relative_to(T.ROOT)
            ok(data == [shown], f"{where}: the open today answer on the page and in its data differ")
            note = T.OPEN_NOTES.get(path.stem)
            if note is None:
                continue
            seen.add(path.stem)
            stays = " ".join(text for text, last in T.note_lines(note) if not last)
            ok(shown.startswith(stays), f"{where}: the line in OPEN_NOTES is not on the page, run add_open_today_faq.py")
            for text, last in T.note_lines(note):
                ok(not last or last >= late or text not in shown, f"{where}: a line that ended {last} is still up, the daily job did not take it off")
                ok(not last or last < T.TODAY or text in shown, f"{where}: a line in force until {last} is not on the page, run add_open_today_faq.py")
    ok(set(T.OPEN_NOTES) <= seen, f"a line for a beach with no page: {sorted(set(T.OPEN_NOTES) - seen)}")


last_day_rule()
the_lines()
the_pages()
if FAILS:
    print("FAIL\n  " + "\n  ".join(FAILS))
    sys.exit(1)
print(f"open today lines: {RAN} checks passed")
