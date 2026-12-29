#!/usr/bin/env python3
"""Every word our pages say of beach wheelchairs and beach mats, from scripts/data/beach_access.json.

  scripts/build_hawaii_pages.py    /hawaii/wheelchair-accessible-beaches, the four islands on one page
  scripts/build_today_pages.py     "Can you get on the sand with a wheelchair at ...?" on the pages of the beaches with a chair or a mat
  scripts/add_access_faq.py        the same question on the pages kept by hand, on all four islands

A chair is something an agency lists, never something we saw: each line names who says it, and sends people to the phone. A park that
is closed (park_closed) is on no list. To change a line: read the agency's page again, change the file and its day, then run
build_hawaii_pages.py --only=wheelchair, add_access_faq.py, live_map.py and test_beach_access.py, which fails 200 days after the reading.
"""
import functools
import html
import json
import pathlib

ROOT = pathlib.Path(__file__).resolve().parent.parent
STARTS = "Can you get on the sand with a wheelchair at "
PAGE = "/hawaii/wheelchair-accessible-beaches"
MORE = " More beaches with a chair or a mat are on our page on wheelchair accessible beaches."


@functools.lru_cache
def data():
    return json.loads((ROOT / "scripts/data/beach_access.json").read_text(encoding="utf-8"))


def of(island):
    return [r for r in data()["beaches"] if r["island"] == island]


def answer(b, name, island):
    """(question, answer) for a beach where an agency lists a chair or a mat, else None"""
    r = next((r for r in of(island) if r["id"] == b["id"]), None)
    if not r or b.get("park_closed") or not (r.get("chair") or r.get("mat")):
        return None
    yes = {"lent": "Yes, with a beach wheelchair. ", None: "Part of the way, on a mat. "}.get(r.get("chair"), "")
    tail = " Bring a second person: the City asks for one to come along with the chair." if r["island"] == "oahu" and r.get("chair") else ""
    return f"{STARTS}{name}?", yes + " ".join(x for x in (r["say"], r.get("how")) if x) + tail + MORE


def link(text_html):
    """an answer as HTML, with the name of the page as a link"""
    return text_html.replace("our page on wheelchair accessible beaches", f'our page on <a href="{PAGE}">wheelchair accessible beaches</a>')


def list_link(text_html):
    """the same link in a line under a list"""
    return text_html.replace("see wheelchair accessible beaches.", f'see <a href="{PAGE}">wheelchair accessible beaches</a>.')


def sources(keys):
    s = data()["sources"]
    return " &middot; ".join(f'<a href="{html.escape(s[k]["url"])}" rel="noopener">{html.escape(s[k]["name"])}</a>' for k in keys)
