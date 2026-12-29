#!/usr/bin/env python3
"""Checks for the page and the beach page answers on beach wheelchairs and mats (scripts/beach_access.py).

Why: somebody who drives to a beach for a chair that is out of order has lost the day. So this holds
- the file: every line has a source, a chair to borrow has a phone number or a place, a beach we have a page for, no beach twice
- the statewide page: each beach with its words, no closed park, each source as a link, each phone number from the file
- the beach pages: the question on each beach with a chair or a mat and on no other, word for word in the page and in its data
- the reading: not older than 200 days

Run: python3 scripts/test_beach_access.py
"""
import datetime
import html
import json
import pathlib
import re
import sys

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
import add_access_faq as F  # noqa: E402
import add_sunset_faq as A  # noqa: E402
import beach_access as W  # noqa: E402
import build_hawaii_pages as H  # noqa: E402

FAILS, RAN = [], 0


def ok(cond, msg):
    global RAN
    RAN += 1
    if not cond:
        FAILS.append(msg)


def text(h):
    return re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]+>", " ", h)))


D = W.data()
today = datetime.datetime.now(datetime.timezone(datetime.timedelta(hours=-10))).date()
age = (today - datetime.date.fromisoformat(D["read"])).days
ok(0 <= age <= 200, f"the chairs were read {age} days ago: read each agency's page again and change the file and its day")
ids = [(r["island"], r["id"]) for r in D["beaches"]]
ok(len(ids) == len(set(ids)), "a beach stands twice in the file")
for r in D["beaches"]:
    ok(r["src"] and all(s in D["sources"] for s in r["src"]), f"{r['id']}: no source")
    ok(r.get("chair") in (None, "lent", "asked", "out"), f"{r['id']}: chair {r.get('chair')}")
    if r.get("chair"):
        ok(r.get("phone") in r["say"] + r["how"] and (r["phone"] or "Kiosk" in r["say"]), f"{r['id']}: a chair without its phone number or its place")
    if r.get("chair") in ("asked", "out"):
        ok(r["say"].startswith("Ask first."), f"{r['id']}: the chair may be out of order and the line does not open with it")

path = H.ROOT / (W.PAGE[1:] + ".html")
page = path.read_text(encoding="utf-8")
said, seen = text(page), set()
for file, b, island in A.pages():
    r, h = next((r for r in W.of(island) if r["id"] == b["id"]), None), file.read_text(encoding="utf-8")
    at = file.relative_to(H.ROOT)
    row = f'href="/{str(at)[:-5]}"' in page
    want = bool(r) and not b.get("park_closed")
    ok(row == want, f"{W.PAGE}: {'no row for' if want else 'names'} {at}")
    if r:
        seen.add((island, b["id"]))
    if want:
        ok(r["say"] in said and r.get("how", "") in said, f"{W.PAGE}: the words of {b['id']} differ from the file")
    ask = want and bool(r.get("chair") or r.get("mat"))
    ok(h.count(f"<dt>{W.STARTS}") == int(ask), f"{at}: {h.count('<dt>' + W.STARTS)} questions on wheelchairs, not {int(ask)}")
    ok(F.put(h, b, island) == h, f"{at}: the answer is behind the file: python3 scripts/add_access_faq.py")
    if ask:
        q, a = W.answer(b, html.unescape(A.FIRST.search(h)[1]), island)
        ld = json.loads(A.LD.search(h)[2])
        ok([x["acceptedAnswer"]["text"] for g in ld["@graph"] if g.get("@type") == "FAQPage" for x in g["mainEntity"] if x["name"] == q] == [a], f"{at}: the page's data has another answer")
        ok(f'href="{W.PAGE}"' in h, f"{at}: no link to the page")
        ok(a.startswith("Yes") == (r.get("chair") == "lent"), f"{at}: a yes without a chair to borrow, or the other way round")
ok(seen == set(ids), f"no beach page for {set(ids) - seen}")
for s in {s for r in D["beaches"] for s in r["src"]} | {"accessurf"}:
    ok(html.escape(D["sources"][s]["url"]) in page, f"{W.PAGE}: no link to {s}")
phones = set(re.findall(r"\(808\) \d{3}-\d{4}", said))
ok(phones == {r["phone"] for r in D["beaches"] if r.get("phone")}, f"{W.PAGE}: phone numbers {phones} are not those of the file")
ok(H.build(["wheelchair"])[0][W.PAGE[1:] + ".html"].split("<h1>")[1].split('<p class="upd">')[0] in page, f"{W.PAGE}: behind its builder")
for rel in ("best/stroller-and-wheelchair-accessible-things-to-do-kauai.html", *(f"{i}/things-to-do/stroller-and-wheelchair-accessible-things-to-do-{i}.html" for i in ("maui", "oahu", "big-island")), "llms.txt"):
    ok(W.PAGE in (H.ROOT / rel).read_text(encoding="utf-8"), f"{rel}: no link to {W.PAGE}")

for f in FAILS:
    print("FAIL", f)
print(f"{'FAIL' if FAILS else 'PASS'}: {RAN} checks, {len(FAILS)} failed")
sys.exit(bool(FAILS))
