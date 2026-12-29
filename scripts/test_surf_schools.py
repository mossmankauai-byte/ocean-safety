#!/usr/bin/env python3
"""Checks for the pages on where to learn to surf: /<island>/best/<island>-beginner-surf-beaches and /hawaii/beginner-surf-beaches.

Why: the pages print what 35 surf schools ask for a lesson and from what age they take a child, and people book by them. So the table of
each page is read back from the page and held to scripts/data/surf_schools.json, number by number, without the functions that wrote it
(scripts/surf_schools.py). Every other dollar on a page has to be in the file too, and so do the counts and the ranges in the sentences.
The file itself is held to our records: a school teaches at a beach of ours that is on the list of its island, and a break that is not for
a first lesson is on none. Prices and ages are of one day: the check says so 300 days after it and fails after 400.

Run: python3 scripts/test_surf_schools.py
"""
import datetime
import html
import json
import pathlib
import re
import sys

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
import build_best_pages as B  # noqa: E402
import surf_schools as SS  # noqa: E402

ROOT = pathlib.Path(__file__).resolve().parent.parent
DATA = json.loads((ROOT / "scripts/data/surf_schools.json").read_text(encoding="utf-8"))
APP = {"kauai": "kauai", "maui": "maui", "oahu": "oahu", "big-island": "hawaii"}      # the folder of the pages, the name in the file
LABEL = {"kauai": "Kauaʻi", "maui": "Maui", "oahu": "Oʻahu", "big-island": "Big Island"}
NEEDED = {"name", "url", "area", "at", "min", "group", "alone", "age", "swim"}
FIELDS = NEEDED | {"place", "from", "together", "alone_age", "per", "days", "say", "note"}
# The parts of an island whose prices a sentence gives apart, by the headings of the table.
PARTS = {"kauai": (("Poʻipū", "Kalapakī Beach, Līhuʻe"), ("Hanalei",)), "oahu": (("Waikīkī",), ("North Shore",)), "maui": (("Kīhei",), ("West Maui",)),
         "hawaii": (("Kahaluʻu Bay, Kailua-Kona",),)}
# Places that the first lines and the first answer name by hand: a school of the file has to teach at each.
NAMED = {"kauai": ("Hanalei", "Poʻipū", "Kalapakī"), "oahu": ("Waikīkī", "Puaʻena Point", "Chun's Reef", "Turtle Bay"),
         "maui": ("Kīhei", "Ukumehame", "Guardrails", "Lahaina"), "hawaii": ("Kahaluʻu Bay",)}
MOST = {"oahu": "waikiki", "hawaii": "kahaluu"}     # "12 of the 17 surf schools we found teach there"
NEXT_DOOR = {"haleiwa_beach_park"}                  # the schools teach at Puaʻena Point beside it, so its own record names no surfing
HILO = {80}                                         # what tour sites ask for the lesson in Hilo, in the last answer of that page
WARN, MOST_DAYS = 300, 400
FAILS = []
RAN = 0


def ok(cond, msg):
    global RAN
    RAN += 1
    if not cond:
        FAILS.append(msg)


def text(h):
    return re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]+>", " ", h))).replace(" .", ".").replace(" ,", ",").strip()


def money(s):
    return [int(x.replace(",", "")) for x in re.findall(r"\$(\d[\d,]*)", s)]


def every(app):
    return DATA[app]["schools"] + DATA[app]["also"]


def human(iso):
    d = datetime.date.fromisoformat(iso)
    return f"{d:%B} {d.day}, {d.year}"


def order(name):
    return re.sub("[ʻ'‘’]", "", name).casefold()


def dollars(s):
    """every price that the file holds for a school"""
    return {v for k in ("group", "alone") if isinstance(s[k], list) for v in s[k]} | set(money(s.get("together", "") + " " + s.get("say", "")))


def span(values):
    return f"${min(values)} to ${max(values)}" if min(values) < max(values) else f"${min(values)}"


def the_file():
    read, today = datetime.date.fromisoformat(DATA["read"]), datetime.datetime.now(datetime.timezone(datetime.timedelta(hours=-10))).date()
    old = (today - read).days
    ok(old >= 0, f"surf_schools.json was read on {read}, which is not over yet")
    ok(old <= MOST_DAYS, f"The surf schools were last read on {human(DATA['read'])}. Read each school's website again, look for closed ones, change the file and `read`, "
       "then run what the head of scripts/surf_schools.py names")
    if WARN < old <= MOST_DAYS:
        print(f"note: the surf schools were read {old} days ago, and this check fails after {MOST_DAYS}")
    ok(set(DATA) == {"_why", "read", *APP.values()}, "an island is missing, or a key nobody reads")
    for app in APP.values():
        isl, names = DATA[app], [x["name"] for x in every(app)]
        ok(set(isl) == {"spots", "not_first", "schools", "also"}, f"{app}: a key is missing, or nobody reads it")
        ok(len(names) == len(set(names)), f"{app}: a school stands twice")
        areas = [s["area"] for s in isl["schools"]]
        ok(areas == sorted(areas, key=areas.index) and set(areas) == {a for part in PARTS[app] for a in part}, f"{app}: the areas are not in one piece each, or one is not in PARTS")
        for a in set(areas):
            said = [order(s["name"]) for s in isl["schools"] if s["area"] == a]
            ok(said == sorted(said), f"{app}, {a}: the page says that the schools stand in alphabetical order, and they do not")
        for s in isl["schools"]:
            who, m, age, alone_age = f"{app}, {s['name']}", s["min"], s["age"], s.get("alone_age")
            ok(NEEDED <= set(s) <= FIELDS, f"{who}: a field is missing or unknown: {sorted(set(s) ^ NEEDED)}")
            ok(s["url"].startswith("https://"), f"{who}: its address is not https")
            ok(m is None or (len(m) in (1, 2) and m == sorted(m) and all(45 <= x <= 240 for x in m)), f"{who}: a lesson of {m} minutes")
            ok(s["group"] in ("own", "ask") or isinstance(s["group"], list), f"{who}: group is {s['group']}")
            for kind, low, high in (("group", 50, 250), ("alone", 75, 700)):
                v = s[kind] if isinstance(s[kind], list) else []
                ok(v == sorted(v) and len(v) <= 2 and all(isinstance(x, int) and low <= x <= high for x in v), f"{who}: {kind} costs {s[kind]}")
                ok(len(v) < 2 or (m and len(m) == 2) or "season" in s.get("say", ""), f"{who}: two prices for {kind}, and no word of what makes the difference")
            ok(isinstance(s["alone"], list), f"{who}: a school without a price for one person belongs into also")
            ok(not isinstance(s["group"], list) or s["group"][0] < s["alone"][0], f"{who}: a place in a group costs more than a lesson alone")
            ok(all(75 <= x <= 700 for x in money(s.get("together", ""))), f"{who}: a price for a party that cannot be: {s.get('together')}")
            ok(set(s.get("from", ())) <= {"group", "alone"} and all(isinstance(s[k], list) and len(s[k]) == 1 for k in s.get("from", ())), f"{who}: from {s.get('from')}")
            ok(age is None or 0 <= age <= 18, f"{who}: age {age}")
            ok(alone_age is None or (age and 0 <= alone_age < age), f"{who}: from {alone_age} alone and from {age} in a group")
            ok("per" not in s or 1 <= s["per"] <= 8, f"{who}: {s.get('per')} students for one instructor")
            ok(s["swim"] in (True, None) or isinstance(s["swim"], str), f"{who}: swim is {s['swim']}")
            ok(s.get("say", ".").endswith(".") and not any(str(s[k]).endswith(".") for k in ("together", "days", "place", "swim") if s.get(k)), f"{who}: a full stop too many or too few")
        for x in isl["also"]:
            ok(set(x) == {"name", "url", "at", "say"} and x["url"].startswith("http"), f"{app}, {x['name']}: a field is missing or unknown")
            ok(not money(x["say"]), f"{app}, {x['name']}: has a price, so it belongs into schools")


def the_records():
    """The beaches of the file are ours, and the list of each island holds those where people learn and none of the others."""
    for key, app in APP.items():
        recs, isl, learn = {b["id"]: b for b in B.S.beaches_for(key)}, DATA[app], set(B.LEARN[key])
        taught = {i for s in every(app) for i in s["at"]}
        ok(taught | learn | set(isl["not_first"]) <= set(recs), f"{app}: not one of our beaches: {sorted((taught | learn | set(isl['not_first'])) - set(recs))}")
        ok(taught <= learn, f"{app}: a school teaches at {sorted(taught - learn)}, and the list (LEARN in scripts/build_best_pages.py) does not hold it")
        ok(set(isl["spots"]) == learn, f"{app}: the beaches with a line (spots) are not those of the list: {sorted(set(isl['spots']) ^ learn)}")
        ok(not learn & set(isl["not_first"]), f"{app}: on the list and not for a first lesson: {sorted(learn & set(isl['not_first']))}")
        for i in learn:
            b, line = recs.get(i, {}), isl["spots"].get(i, "")
            ok("{schools}" in line or "{n}" in line if i in taught else "no surf school" in line or any(s["name"] in line for s in every(app)),
               f"{app}, {i}: its line names no school, and does not say that we found none")
            ok("surf" in b.get("intents", ()) or i in NEXT_DOOR, f"{app}, {i}: people learn to surf there, and its record does not name surfing")
            ok(not b.get("park_closed"), f"{app}, {i}: the park is closed, and the list sends beginners there")
        for i in isl["not_first"]:
            b = recs.get(i, {})
            ok(b.get("warning_only") or not B.T.guarded(b) or b.get("danger") or b.get("caution"), f"{app}, {i}: not for a first lesson, and its record holds no hazard")


def minutes(s):
    """the length of a lesson as a page writes it, back in minutes: "90 minutes to 2 hours" is [90, 120]"""
    m = re.search(r"\b(\d+)(?: (minutes|hours?))?(?: (?:or|to) (\d+))? (minutes|hours?)\b", s)
    if not m:
        return None
    a, one, b, two = m.groups()
    unit = lambda n, u: int(n) * (60 if u.startswith("hour") else 1)  # noqa: E731
    return [unit(a, one or two)] + ([unit(b, two)] if b else [])


def the_table(app, h, where):
    """the table read back from the page"""
    found = re.search(r'<table class="rd sch">(.*?)</table>', h, re.S)
    ok(found, f"{where}: no table of the schools")
    if not found:
        return
    area, rows = None, []
    for cls, body in re.findall(r'<tr(?: class="([sm])")?>(.*?)</tr>', found[1], re.S):
        if cls == "s":
            rows.append([area, body, ""])
        elif cls == "m":
            rows[-1][2] = text(body)
        elif 'class="ar"' in body:
            area = text(body)
    want = DATA[app]["schools"]
    ok([text(re.search(r"<strong>(.*?)</strong>", r[1])[1]) for r in rows] == [s["name"] for s in want], f"{where}: the schools of the table are not those of the file")
    for (area, body, under), s in zip(rows, want):
        who, c, age, alone = f"{where}, {s['name']}", [text(x) for x in re.findall(r"<td[^>]*>(.*?)</td>", body, re.S)], s["age"], s.get("alone_age")
        ok(area == s["area"], f"{who}: stands under {area}")
        ok(f'<a href="{html.escape(s["url"])}" target="_blank" rel="noopener">' in body, f"{who}: its link is not {s['url']}")
        for cell, kind in ((c[1], "group"), (c[2], "alone")):
            v = s[kind]
            ok(money(cell) == v if isinstance(v, list) else cell == {"own": "Own party only", "ask": "Not listed"}[v], f"{who}: {kind} reads {cell!r}, and the file has {v}")
            ok(cell.startswith("from ") == (kind in s.get("from", ())), f"{who}: {kind} reads {cell!r}, from or not")
        ok([int(x) for x in re.findall(r"\d+", c[3])] == [x for x in (age, alone) if x], f"{who}: ages read {c[3]!r}, and the file has {age} and {alone}")
        ok(("Not listed" in c[3]) == (age is None) and ("All ages" in c[3]) == (age == 0) and ("private all ages" in c[3]) == (alone == 0), f"{who}: ages read {c[3]!r}")
        ok(sorted(money(under)) == sorted(money(s.get("together", "") + " " + s.get("say", ""))), f"{who}: the prices under it are not those of the file: {under!r}")
        lead = under.split("Your own party")[0].split("At most")[0]
        ok(minutes(lead.replace(s.get("place", "\0"), "")) == s["min"], f"{who}: the length reads {lead!r}, and the file has {s['min']}")
        ok(s.get("place", "") in under and s.get("say", "") in under and s.get("together", "") in under, f"{who}: a fact of the file is not in the table")
        ok([int(x) for x in re.findall(r"At most (\d+) students", under)] == ([s["per"]] if "per" in s else []), f"{who}: students for one instructor: {under!r}")
        ok(("You have to know how to swim" in under) == (s["swim"] is True) and (not isinstance(s["swim"], str) or s["swim"] in under), f"{who}: what it asks of a swimmer: {under!r}")
        ok(s.get("days", "").casefold() in under.casefold() and ("daily" in under.casefold()) == (s.get("days") == "daily"), f"{who}: its days: {under!r}")
        ok("note" not in s or s["note"] not in text(h), f"{who}: a note for ourselves is on the page")


def answers(h):
    """question: answer, as the page's data for search engines has them"""
    out = {}
    for block in re.findall(r'<script type="application/ld\+json">(.*?)</script>', h, re.S):
        d = json.loads(block)
        for x in d if isinstance(d, list) else [d]:
            for g in x.get("@graph", [x]):
                if g.get("@type") == "FAQPage":
                    out.update({q["name"]: q["acceptedAnswer"]["text"] for q in g["mainEntity"]})
    return out


def the_pages():
    for key, app in APP.items():
        rel = f"{key}/best/{key}-beginner-surf-beaches.html"
        h = (ROOT / rel).read_text(encoding="utf-8")
        t, isl, rows = text(re.sub(r"<(script|style)\b.*?</\1>", " ", h, flags=re.S)), DATA[app], every(app)
        lede, qa = text(re.search(r'<p class="lede">(.*?)</p>', h, re.S)[1]), answers(h)
        hub = B.S.ISLANDS[key]["hub"].strip("/")
        ok(sorted(re.findall(rf'<a class="row" href="/{hub}/([a-z0-9_]+)"', h)) == sorted(B.LEARN[key]), f"{rel}: its beaches are not those of LEARN")
        the_table(app, h, rel)
        for x in isl["also"]:
            ok(h.count(f'<a href="{html.escape(x["url"])}" target="_blank" rel="noopener">{html.escape(x["name"])}</a> ({html.escape(x["say"])})') == 1, f"{rel}: {x['name']} is not named once, with its link")
        allowed = {v for s in isl["schools"] for v in dollars(s)} | (HILO if app == "hawaii" else set())
        ok(set(money(html.unescape(h))) <= allowed, f"{rel}: a price that the file does not have: {sorted(set(money(html.unescape(h))) - allowed)}")
        ok(f"read {human(DATA['read'])}" in t, f"{rel}: does not say on which day the prices were read")
        # the ranges and counts in the sentences
        ranges = [span([v for s in isl["schools"] if s["area"] in part and isinstance(s["group"], list) for v in s["group"]]) for part in PARTS[app]]
        private = span([s["alone"][0] for s in isl["schools"]])
        cost = next((a for q, a in qa.items() if q.startswith("How much is a surf lesson")), "")
        for name, said in (("the first lines", lede), ("the answer on the price", cost)):
            ok(all(x in said for x in ranges) and f"starts at {private}" in said, f"{rel}: {name} should give {ranges} and {private}: {said[:260]!r}")
        ok(f"{len(isl['schools'])} schools listed on {human(DATA['read'])}" in cost, f"{rel}: how many schools list a price, and when: {cost!r}")
        numbers = {len(rows), len(isl["schools"])}
        ok({int(n) for n in re.findall(r"\b(\d+) surf schools\b", t)} <= numbers, f"{rel}: a number of surf schools that is neither {numbers}")
        most = (len([s for s in rows if MOST[app] in s["at"]]), len(rows)) if app in MOST else None
        ok({(int(a), int(b)) for a, b in re.findall(r"\b(\d+) of the (\d+) (?:surf schools )?we found", t)} == ({most} if most else set()), f"{rel}: how many of the schools teach at one beach")
        # the ages in the answer for parents
        ages = next((a for q, a in qa.items() if q.startswith("From what age can children")), "")
        young = sorted({s["age"] for s in isl["schools"] if s["group"] != "own" and s["age"]})
        first = re.search(r"youngest age for a group lesson (?:is|runs from) (\d+) \(([^)]*)\)(?: to (\d+) \(([^)]*)\))?", ages)
        ok(first and int(first[1]) == young[0] and int(first[3] or first[1]) == young[-1], f"{rel}: the youngest ages in a group are {young}: {ages!r}")
        for s in isl["schools"]:
            ok(s["age"] != 0 or s["name"] in ages.split("take")[0], f"{rel}: {s['name']} takes all ages, and the answer for parents does not say so")
            if s.get("alone_age"):
                ok(re.search(rf"from {s['alone_age']} at [^0-9]*{re.escape(s['name'])}", ages), f"{rel}: {s['name']} teaches a child of {s['alone_age']} alone, and the answer for parents does not say so")
        # places named by hand, and the breaks to stay away from
        taught = " ".join(" ".join((s.get("area", ""), s.get("place", ""), s["say"] if "say" in s else "", B.LEARN[key][0] if s["at"] else "")) for s in rows)
        for place in NAMED[app]:
            ok(place in lede and place in taught, f"{rel}: the first lines name {place}, and no school teaches there" if place in lede else f"{rel}: {place} is not in the first lines")
        block = re.search(r"<h2>Not for a first lesson</h2>(.*?)</div>", h, re.S)
        ok(block and re.findall(r'href="/[^"]*/([a-z0-9_]+)"', block[1]) == list(isl["not_first"]) and all(html.escape(x) in block[1] for x in isl["not_first"].values()),
           f"{rel}: the breaks that are not for a first lesson are not those of the file")
        if app == "kauai":
            ok(all(s["at"] for s in rows), f"{rel}: says that all schools teach at one of three beaches")
        if app == "maui":
            ok(sum("Lahaina" in s.get("place", "") for s in isl["schools"]) == 1, f"{rel}: says that one school teaches in Lahaina")
            sunday = next((a for q, a in qa.items() if "Sunday" in q), "")
            for s in isl["schools"]:
                part = sunday.split("teach from Monday to Saturday")
                ok((s["name"] in part[0]) == (s.get("days") == "Monday to Saturday") and (s["name"] in part[-1]) == (s.get("days") == "daily"), f"{rel}: {s['name']} in the answer on Sundays")


def the_four():
    """The page with all four islands side by side."""
    rel = "hawaii/beginner-surf-beaches.html"
    h = (ROOT / rel).read_text(encoding="utf-8")
    t, listed, found = text(re.sub(r"<(script|style)\b.*?</\1>", " ", h, flags=re.S)), sum(len(DATA[a]["schools"]) for a in APP.values()), sum(len(every(a)) for a in APP.values())
    rows = [[text(c) for c in re.findall(r"<td[^>]*>(.*?)</td>", r, re.S)] for r in re.findall(r"<tr>(<td.*?)</tr>", re.search(r'<table class="rd">(.*?)</table>', h, re.S)[1], re.S)]
    want = []
    for key, app in APP.items():
        s = DATA[app]["schools"]
        young = min(x["age"] for x in s if x["group"] != "own" and x["age"] is not None)
        want.append([f"{LABEL[key]} {len(every(app))} schools", span([v for x in s if isinstance(x["group"], list) for v in x["group"]]), span([x["alone"][0] for x in s]), str(young or "All ages")])
        ok(f'href="/{key}/best/{key}-beginner-surf-beaches"' in h, f"{rel}: no link to the page of {LABEL[key]}")
        hub = B.S.ISLANDS[key]["hub"].strip("/")
        ok(set(re.findall(rf'<a class="row" href="/{hub}/([a-z0-9_]+)"', h)) == set(B.LEARN[key]), f"{rel}: the beaches of {LABEL[key]} are not those of its own page")
    ok(rows == want, f"{rel}: the table reads {rows}, and the file gives {want}")
    ok(f"the websites of {found} surf schools" in t and f"the {listed} schools that list a price" in t, f"{rel}: {found} schools, {listed} with a price")
    allowed = {v for a in APP.values() for s in DATA[a]["schools"] for v in dollars(s)}
    ok(set(money(html.unescape(h))) <= allowed, f"{rel}: a price that the file does not have: {sorted(set(money(html.unescape(h))) - allowed)}")


def the_connector():
    """What ChatGPT and Claude get (netlify/functions/data/surf_lessons.json) is of the same day as the pages."""
    said = json.loads(SS.SAID.read_text(encoding="utf-8"))
    ok(SS.SAID.read_text(encoding="utf-8") == SS.said(), "surf_lessons.json is behind scripts/data/surf_schools.json: run python3 scripts/surf_schools.py")
    ok(set(said["lessons"]) == {i for ids in B.LEARN.values() for i in ids}, "surf_lessons.json: its beaches are not those of the four lists")
    for app, x in said["schools"].items():
        rel = x["page"].removeprefix("https://oceansafety.app/") + ".html"
        ok((ROOT / rel).is_file(), f"surf_lessons.json: {rel} is no page of ours")
        ok(x["schools"] == len(every(app)) and set(money(x["group_lesson"] + x["private_lesson_from"])) <= {v for s in DATA[app]["schools"] for v in dollars(s)}, f"surf_lessons.json, {app}: {x}")


def main():
    for part in (the_file, the_records, the_pages, the_four, the_connector):
        part()
    for f in FAILS[:40]:
        print("FAIL", f)
    if FAILS:
        raise SystemExit(f"{len(FAILS)} of {RAN} checks failed")
    print(f"PASS: {RAN} checks. {sum(len(every(a)) for a in APP.values())} surf schools read on {human(DATA['read'])}, five pages")


if __name__ == "__main__":
    main()
