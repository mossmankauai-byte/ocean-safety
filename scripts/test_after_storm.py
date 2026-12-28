#!/usr/bin/env python3
"""Checks for the page on what is open after Hurricane Lowell (guide/kauai-after-hurricane-lowell).

Why: the page names each beach park, trail and restaurant that is still closed, and our records hold the same closures for the
map. The day one opens again somebody changes the record, and this fails until the page says so too. It works the other way as
well: a new closure on Kauaʻi that the page does not name fails here.

It also holds the one lane stretch of the highway past Hanalei to its date. The sentence stands on seven cards and does not come
off by itself, so from two weeks after the day the State gave, this fails until somebody looks at the State's page again.

Run: python3 scripts/test_after_storm.py
"""
import datetime
import html
import json
import pathlib
import re
import sys

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
import build_today_pages as T  # noqa: E402

ROOT = pathlib.Path(__file__).resolve().parent.parent
SLUG = "kauai-after-hurricane-lowell"
RECORDS = json.loads((ROOT / "netlify/functions/data/beaches.json").read_text(encoding="utf-8"))
LISTS = json.loads((ROOT / "scripts/data/kauai_lists.json").read_text(encoding="utf-8"))
ONE_LANE_BEACHES = ("kee", "haena", "tunnels", "wainiha", "lumahai")
FAILS = []
RAN = 0


def ok(cond, msg):
    global RAN
    RAN += 1
    if not cond:
        FAILS.append(msg)


def words(h):
    return re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]+>", "", h))).strip()


def closures():
    """{name on the page: what our records say of it today, "" when they hold no closure any more}."""
    beach = {b["id"]: b for b in RECORDS["beaches"] if b["island"] == "kauai"}
    trail = {t["id"]: t for t in RECORDS["trails"] if t["island"] == "kauai"}
    out = {"Salt Pond Park": "closed" if beach["salt_pond"].get("park_closed") else ""}
    for name, bid in (("Polihale State Park", "polihale"), ("Hanamāʻulu Beach Park", "hanamaulu")):
        out[name] = "closed" if T.open_note(bid) else ""
    for name, tid in (("Kuilau Ridge", "kuilau"), ("ʻŌkolehao", "okolehao"), ("ʻAwaʻawapuhi", "awaawapuhi"), ("Kukui", "kukui"),
                      ("Sleeping Giant", "sleeping_giant"), ("Canyon Trail", "canyon")):
        out[name] = trail[tid].get("status") or ""
    known = {"kuilau", "okolehao", "awaawapuhi", "kukui", "sleeping_giant", "canyon"}
    for t in trail.values():
        ok(not t.get("status") or t["id"] in known, f"{t['name']} has a notice on its card ({t.get('status')}) and is not on /guide/{SLUG}")
    for b in beach.values():
        ok(not b.get("park_closed") or b["id"] == "salt_pond", f"{b['name']} is closed on its card and not on /guide/{SLUG}")
    return out


def the_page():
    h = (ROOT / f"guide/{SLUG}.html").read_text(encoding="utf-8")
    guide = next(g for g in json.loads((ROOT / "scripts/data/guide_content_kauai.json").read_text(encoding="utf-8")) if g["slug"] == SLUG)
    for s in guide["sections"]:
        ok(s["body"] in h, f"the section \"{s['h2']}\" is not the same on the page and in guide_content_kauai.json")
    rows = [words(x) for x in re.findall(r"<li>(.*?)</li>", next(s["body"] for s in guide["sections"] if "still closed" in s["h2"]), re.S)]
    for name, now in closures().items():
        here = [r for r in rows if name in r]
        if now:
            ok(here, f"{name} is {now} by our records and not in the list of what is still closed")
            ok(now != "closed" or any("clos" in r or "locked" in r for r in here), f"{name}: the page does not say that it is closed")
        else:
            ok(not here, f"{name} has no closure in our records any more: take it out of the list, the quick facts and the search description of /guide/{SLUG}")
    shut = " ".join(p["name"] for p in LISTS["closed"])
    text = words(" ".join(s["body"] for s in guide["sections"]))
    for name in ("The Beach House", "RumFire"):
        ok((name in text) == (name in shut), f"{name}: the page and the list of closed restaurants (kauai_lists.json) do not agree")


def one_lane():
    text, last = T.ONE_LANE
    late = (datetime.date.fromisoformat(last) + datetime.timedelta(days=14)).isoformat()
    app = (ROOT / "index.html").read_text(encoding="utf-8")
    cards = len(re.findall(r"(?:one lane near Lumahaʻi|one lane near here) until June 2027", app))
    if T.TODAY > late:
        ok(not cards, f"the highway past Hanalei was to be back to two lanes by {last}. Look at the State's roadwork page. Then take the sentence off "
           f"the {cards} cards that still have it, with its Japanese and Hindi, or move the date (ONE_LANE in build_today_pages.py)")
        return
    ok(cards == 7, f"the one lane stretch past Hanalei stands on {cards} cards, not on 7")
    for bid in ONE_LANE_BEACHES:
        h = words((ROOT / f"today/{bid}.html").read_text(encoding="utf-8"))
        ok("one lane" in h and "June 2027" in h, f"today/{bid}: the page does not name the one lane stretch")


if (ROOT / f"guide/{SLUG}.html").exists():          # the page goes once nothing is closed any more
    the_page()
one_lane()
print(f"after the storm: {RAN} checks, {len(FAILS)} failures")
if FAILS:
    sys.exit("\n".join(FAILS))
