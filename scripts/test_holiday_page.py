#!/usr/bin/env python3
"""Checks for /hawaii/open-on-holidays (scripts/holiday_page.py, scripts/data/holiday_facts.json, scripts/data/hours_read.json).

Why: the page sends people out on the days on which most places keep other hours, and it turns by itself, from New Year's Day to the calendar
of the year, to Thanksgiving, to Christmas Day. So the page is built here for the days on which it turns, and each cell is held to the data by a
reading of its own. The days off are held to the lists of the State and the federal government, typed in by hand. And the shops change
their hours from year to year: from the middle of October this fails until they have been read again.

Run: python3 scripts/test_holiday_page.py        About 2 seconds. Needs node.
"""
import datetime
import html
import json
import pathlib
import re
import sys

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
import build_hawaii_pages as H  # noqa: E402
import holiday_page as HP  # noqa: E402
import prerender_conditions as P  # noqa: E402

ROOT = H.ROOT
D = datetime.date
TODAY = datetime.datetime.now(P.HST).date()
load = lambda f: json.loads((ROOT / "scripts/data" / f).read_text(encoding="utf-8"))       # noqa: E731
FACTS, HOURS, CLOSURES, SUN = load("holiday_facts.json"), load("hours_read.json"), load("closures.json"), load("sunrise_dates.json")
KEYS = {"New Year's Day": "new_year", "Thanksgiving": "thanksgiving", "Christmas Day": "christmas"}
FOLDER = {"kauai": "kauai", "maui": "maui", "oahu": "oahu", "big-island": "hawaii"}
LABEL = {"kauai": "Kauaʻi", "maui": "Maui", "oahu": "Oʻahu", "big-island": "Hawaiʻi Island"}
MONTHS = {m: i + 1 for i, m in enumerate("Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec".split())}
# The day the page is built for, and the holiday it is then about. None is the calendar of the year.
DAYS = [("2026-12-28", ("New Year's Day", "2027-01-01")), ("2026-12-31", ("New Year's Day", "2027-01-01")), ("2027-01-01", ("New Year's Day", "2027-01-01")),
        ("2027-01-02", None), ("2027-02-01", None), ("2027-10-10", None), ("2027-10-11", ("Thanksgiving", "2027-11-25")), ("2027-11-24", ("Thanksgiving", "2027-11-25")),
        ("2027-11-25", ("Thanksgiving", "2027-11-25")), ("2027-11-26", ("Christmas Day", "2027-12-25")), ("2027-12-25", ("Christmas Day", "2027-12-25")),
        ("2027-12-26", ("New Year's Day", "2028-01-01")), ("2028-01-02", None), ("2028-11-10", ("Thanksgiving", "2028-11-23"))]
FAILS, RAN = [], 0


def ok(cond, msg):
    global RAN
    RAN += 1
    if not cond: FAILS.append(msg)


def text(h):
    return re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]+>", " ", re.sub(r"<(script|style)\b.*?</\1>", " ", h, flags=re.S)))).strip()


def tight(h):
    """the text of a piece of a page without the blank that a tag leaves before a comma"""
    return re.sub(r" ([.,;:)])", r"\1", text(h)).replace("( ", "(")


def part(h, name):
    """the block of the page with this id, or nothing"""
    m = re.search(rf'<div class="grp" id="{name}">(.*?)</div>', h, re.S)
    return m[1] if m else ""


def hour(t):
    """7am, 6:45pm or noon as a number"""
    if t == "noon": return 12
    m = re.fullmatch(r"(\d+)(?::(\d\d))?(am|pm)", t)
    return int(m[1]) % 12 + (12 if m[3] == "pm" else 0) + int(m[2] or 0) / 60


def span(s):
    m = re.fullmatch(r"(\S+) to (\S+)", s)
    return [hour(m[1]), hour(m[2])] if m else None


def rows_of(block):
    """[[cell, ...]] of the table in a block, the heads first"""
    return [[c for c in re.findall(r"<t[dh][^>]*>(.*?)</t[dh]>", r, re.S)] for r in re.findall(r"<tr>(.*?)</tr>", block, re.S)]


# ── what the data says of a place on a day, read here without opening_hours.py ──
OFF = {g: {d for y in FACTS["official"][g].values() if isinstance(y, list) for d in y} for g in ("state", "federal")}


def data_says(x, key, d):
    """closed, open, ask, short, noon or [from, to] on a day, by its date first, then by the name of the holiday, then by the days off of the two governments"""
    on = x.get("on", {})
    if d.isoformat() in on: return on[d.isoformat()]
    group = next((on[g] for g in OFF if g in on and (d.isoformat() in OFF[g] or key in KEYS.values())), None)
    if key in on: return "ask" if key.endswith("_eve") and group == "closed" else on[key]
    return group or ("open" if x.get("all_year") else "ask")


def right(cell, x, p, key, d):
    """whether the words of the cell are what the data says"""
    v, week = data_says(x, key, d), (p.get("week") or [None] * 7)[(d.weekday() + 1) % 7]
    if v in ("open", "ask") and week == []: return cell == "Closed"
    if isinstance(v, list): return span(cell) == v
    if v == "open": return cell == "Open" or bool(week) and len(week) == 1 and span(cell) == week[0]
    return cell == {"closed": "Closed", "ask": "Ask", "short": "Closes early", "noon": "Until noon"}[v]


def right_fact(cell, v):
    return span(cell) == v if isinstance(v, list) else cell == {"closed": "Closed", "ask": "Ask", "open": "Open"}.get(v, v)


# ── one day ─────────────────────────────────────────────────────────────────
SEEN = {"cells": 0, "hours": 0, "lists": 0, "answers": 0, "eves": 0, "shops": 0, "jellyfish": 0, "markets": 0}


def heads(block, who):
    """[(the holiday's key, its date)] of the columns, in their order"""
    out = []
    for h in rows_of(block)[0][1:]:
        m = re.fullmatch(r"(.+) ([A-Z][a-z]{2}) (\d+), (\d{4})", text(h))
        out.append((KEYS[m[1]], D(int(m[4]), MONTHS[m[2]], int(m[3]))))
    ok(sorted(k for k, _ in out) == sorted(KEYS.values()), f"{who}: a table without one of the three holidays")
    return out


def the_sights(h, day, who, cards):
    """Each place of an island once, in the table or in one of the lists under it, and each cell as the data has it."""
    table = {}
    for k, app in FOLDER.items():
        b = part(h, k); cols = heads(b, f"{who} {k}"); seen = []
        for first, *cells in rows_of(b)[1:]:
            href, name = re.search(r'<a href="(.*?)"', first)[1], text(first); cells = [text(c) for c in cells]
            table[k, name] = dict(zip((q for q, _ in cols), cells))
            fact = next((f for f in FACTS["places"][app] if f["name"] == name), None)
            if fact:
                ok(html.unescape(href) == fact["link"], f"{who}: {name} links to {href}")
                for (q, _), c in zip(cols, cells): ok(right_fact(c, fact[q]), f"{who}: {name}, {q}: the page says {c}, and holiday_facts.json {fact[q]}")
            else:
                i = href.rsplit("/", 1)[1].replace("-", "_"); seen.append(i); x, p = HOURS[app][i], cards[app][i]
                for (q, d), c in zip(cols, cells): ok(right(c, x, p, q, d), f"{who}: {name}, {q} ({d}): the page says {c}, and the data {data_says(x, q, d)}, the card {p['hours']}")
                ok(any(data_says(x, q, d) != "ask" for q, d in cols), f"{who}: {name} stands in the table and says nothing of the three days")
            SEEN["cells"] += len(cells); SEEN["hours"] += sum(bool(span(c)) for c in cells)
        ok({f["name"] for f in FACTS["places"][app]} <= {n for a, n in table if a == k}, f"{who} {k}: a place of holiday_facts.json is missing")
        # the lists under the table
        shops = {s.get("act") for s in FACTS["shops"]}
        for note in re.findall(r'<p class="note">(.*?)</p>', b, re.S):
            ids = [u.replace("-", "_") for u in re.findall(rf'href="/{k}/activities/([\w-]+)"', note)]; says = text(note)
            if not ids or says.startswith(tuple(f["name"] for f in FACTS["places"][app])): continue
            seen += ids; SEEN["lists"] += len(ids)
            for i in ids:
                x, p = HOURS[app][i], cards[app][i]
                ok(all(data_says(x, q, d) == "ask" for q, d in cols), f"{who}: {i} says something of the three days and stands in the list: {says[:60]}")
                d = cols[0][1]
                if says.startswith("Closed that day anyway"):
                    ok(p["week"][(d.weekday() + 1) % 7] == [] if " of the month" not in says else x.get("nth") == [(d.weekday() + 1) % 7, (d.day - 1) // 7 + 1], f"{who}: {i} is not closed on {d}: {p['hours']}")
                elif says.startswith("Parks and lookouts"): ok(x.get("park"), f"{who}: {i} was not checked against the notices of the agencies")
                else: ok(says.startswith("We found nothing"), f"{who}: a list with an opening we do not know: {says[:60]}")
        want = {i for i, x in HOURS[app].items() if not x.get("show") and i not in shops}
        ok(sorted(seen) == sorted(want), f"{who} {k}: missing or twice: {sorted(want ^ set(seen)) or [i for i in seen if seen.count(i) > 1]}")
    return table


def the_shops(h, who):
    b = part(h, "shops"); cols = heads(b, f"{who} shops"); rows = rows_of(b)[1:]
    ok(len(rows) == len(FACTS["shops"]), f"{who}: {len(rows)} shops, and the file has {len(FACTS['shops'])}")
    for s, (first, *cells) in zip(FACTS["shops"], rows):
        ok(text(first).startswith(s["name"]), f"{who}: {text(first)} stands where {s['name']} should"); SEEN["shops"] += 1
        for (q, _), c in zip(cols, cells): ok(right_fact(text(c), s[q]), f"{who}: {s['name']}, {q}: the page says {text(c)}, and the file {s[q]}")
        ok(all(html.escape(u, quote=False) in html.unescape(b).replace("&", "&amp;") for _, u in s["srcs"]), f"{who}: {s['name']} does not name where it was read")


def the_words(h, day, lead, who, table):
    """Title, opening lines, the questions and the parts that belong to the day."""
    title, desc, h1 = (html.unescape(re.search(r, h, re.S)[1]) for r in (r"<title>(.*?)</title>", r'name="description" content="(.*?)"', r"<h1[^>]*>(.*?)</h1>"))
    lede = text(re.search(r'<p class="lede"[^>]*>(.*?)</p>', h, re.S)[1])
    ok(len(title) <= 65 and len(desc) <= 160, f"{who}: title {len(title)}, description {len(desc)} characters")
    graph = json.loads(re.search(r'<script type="application/ld\+json">(.*?)</script>', h, re.S)[1]); graph = graph.get("@graph", [graph])
    qa = [(q["name"], q["acceptedAnswer"]["text"]) for g in graph if g["@type"] == "FAQPage" for q in g["mainEntity"]]
    page = [(text(q), tight(a)) for q, a in re.findall(r"<dt>(.*?)</dt>\s*<dd>(.*?)</dd>", h, re.S)]
    ok(len(qa) >= 9 and [(q, re.sub(r"\s+", " ", a)) for q, a in qa] == page, f"{who}: the answers in the data for Google are not those on the page")
    SEEN["answers"] += len(qa); qa = dict(qa)
    ok("lock their gates early" not in str(qa) or day < D(2027, 1, 1), f"{who}: the parks that closed early on December 31, 2026 are still in an answer")
    # The day behind "Updated" is the day this check runs, also on the page of a later day.
    ok(day < D(2027, 1, 5) or "December 31, 2026" not in re.sub(r"Updated \w+ \d+, \d{4}", "", text(h)), f"{who}: December 31, 2026 is over")
    if not lead:
        year = day.year
        ok(all(str(year) in s for s in (title, desc, h1, lede)), f"{who}: the page does not name the year {year}: {title}")
        ok(not any(part(h, i) for i in ("day-before", "sunrise", "markets", "offices")), f"{who}: a part that belongs to the days before a holiday")
        n = len({x for y in (year, year + 1) for x in FACTS["official"]["state"].get(str(y), []) if x.startswith(str(year))})
        if str(year + 1) in FACTS["official"]["state"]: ok(f"have {n} days off" in lede, f"{who}: the State's lists have {n} days off in {year}, and the page: {lede[:90]}")
        return
    name, d = lead[0], D.fromisoformat(lead[1]); key = KEYS[name]; long = f"{d:%A}, {d:%B} {d.day}"
    ok(all(name in s for s in (title, desc, h1, lede)) and all(str(d.year) in s for s in (title, h1, lede)) and long in lede and long in desc, f"{who}: the page is not about {name}, {d}: {title} / {lede[:80]}")
    ok(heads(part(h, "oahu"), who)[0] == (key, d), f"{who}: {name} is not the first column")
    ok(bool(part(h, "day-before")) == (day < d) and bool(part(h, "sunrise")) == (key == "new_year"), f"{who}: a part is missing or stands on the wrong day")
    # The names in the opening lines and in the two first answers: closed is closed in the table, open is open there, and what we do not know is in neither.
    m = re.search(r"(?:Closed that day: (.*?)\. )?(?:Open: (.*?)\. )?([^.]*)\.$", lede); closed, up = m[1] or "", m[2] or ""
    for (k, n), cells in table.items():
        c = cells[key]
        for names, bad in ((closed, c != "Closed"), (up, c in ("Closed", "Ask"))):
            for x in re.split(r", | and ", names):
                if x and n.startswith(x.removeprefix("the ")): ok(not bad, f"{who}: the opening lines name {x} there, and the table says {c}")
    seg = lambda a: {k: s for k, s in zip(FOLDER, re.split("|".join(f"{LABEL[k]}: " for k in FOLDER), a)[1:])}        # noqa: E731
    shut, op = qa[f"What is closed on {name} in Hawaiʻi?"], qa[f"What is open on {name} in Hawaiʻi?"]
    ok(all(f"{LABEL[k]}: " in op for k in FOLDER), f"{who}: an island is missing in the answer on what is open")
    where = {w: {k: next((s.split(f"{LABEL[j]}: ")[0] for j in FOLDER for s in a.split(f"{LABEL[k]}: ")[1:2]), "") for k in FOLDER} for w, a in (("closed", shut), ("open", op))}
    for w, a in (("closed", shut), ("open", op)):
        cut = re.split("(" + "|".join(f"{LABEL[k]}: " for k in FOLDER) + ")", a); at = {cut[i]: cut[i + 1] for i in range(1, len(cut) - 1, 2)}
        for (k, n), cells in table.items():
            c = cells[key]; there = n in at.get(f"{LABEL[k]}: ", "")
            ok(there == ((c == "Closed") if w == "closed" else c not in ("Closed", "Ask")), f"{who}: {n} is {c} in the table, and the answer on what is {w} {'names' if there else 'leaves out'} it")
    # Supermarkets: the same words close the opening lines and stand in both answers.
    for s in FACTS["shops"]:
        if not s.get("food") and s["name"] != "Costco": continue
        for one in s.get("say", s["name"]).split(", "):
            said = re.search(rf"[^.]*\b{re.escape(one)}\b[^.]*\.", m[3] + "."); v = s[key]
            if not said: ok(v == "ask", f"{who}: {one} is {v}, and the opening lines leave it out"); continue
            clause = next(c for c in re.split(r"(?<=open), and |(?<=open), |(?<=closed), ", said[0]) if one in c)
            ok(clause.rstrip(".").endswith("closed" if v == "closed" else "open") and ("some " in clause) == (v == "Some stores"), f"{who}: {one} is {v}, and the page says: {clause}")
    ok("Ask" not in op and "market" not in op.lower().replace("whole foods market", ""), f"{who}: a farmers market or a place we know nothing of is called open")


def the_markets(h, lead, who):
    """Every market of ours with a regular day on that weekday, and never a word that it is open."""
    b, d = part(h, "markets"), D.fromisoformat(lead[1]); says = text(b); dow = (d.weekday() + 1) % 7
    ok("open" not in says.lower() and "ask the market first" in says and f"{d:%A}" in says, f"{who}: {says[:140]}")
    want = {f"/{k}/markets/{m['id'].replace('_', '-')}" for k, app in FOLDER.items() for m in HP.exported()[app]["markets"]
            if dow in (m.get("days") or [m["day"]]) or dow in [x for a in m.get("also") or [] for x in (a.get("days") or [a.get("day")])]}
    got = set(re.findall(r'href="(/[\w-]+/markets/[\w-]+)"', b)); SEEN["markets"] += len(got)
    ok(got == want, f"{who}: markets on a {d:%A}: {sorted(got ^ want)}")


def the_offices(h, lead, who):
    """A holiday on a weekend: the day off that the page names is in the lists of both governments."""
    says, d = text(part(h, "offices")), D.fromisoformat(lead[1]); off = d - datetime.timedelta(1) if d.weekday() == 5 else d + datetime.timedelta(1) if d.weekday() == 6 else d
    ok(off.isoformat() in OFF["federal"] & OFF["state"], f"{off} is not in the lists of the State and the federal government")
    if off == d: ok(f"closed on {d:%A}, {d:%B} {d.day}," in says, f"{who}: {says[:140]}")
    else: ok(f"{off:%A} {'before' if off < d else 'after'} off, {off:%B} {off.day}." in says, f"{who}: {says[:140]}")


def the_day_before(h, day, lead, who, cards):
    """A place that closes early or stays shut on the day before stands there with its hours, and no other does."""
    if not lead or day >= D.fromisoformat(lead[1]): return
    eve = D.fromisoformat(lead[1]) - datetime.timedelta(1); key = {"new_year": "new_years_eve", "christmas": "christmas_eve", "thanksgiving": "before_thanksgiving"}[KEYS[lead[0]]]
    said = {}
    for li in re.findall(r"<li>(.*?)</li>", part(h, "day-before"), re.S):
        for href, name, says in re.findall(r'<a href="(.*?)"[^>]*>(.*?)</a>, ([^;<]*?)(?=;|\.?$)', li, re.S): said[html.unescape(href)] = says.rstrip(".")
    ok(f"{eve:%A}, {eve:%B} {eve.day}" in text(part(h, "day-before")), f"{who}: the day before is {eve}")
    for k, app in FOLDER.items():
        for i, x in HOURS[app].items():
            v, href = data_says({q: y for q, y in x.items() if q != "all_year"}, key, eve), f"/{k}/activities/{i.replace('_', '-')}"
            week = (cards[app][i].get("week") or [None] * 7)[(eve.weekday() + 1) % 7]
            if v in ("open", "ask") or x.get("show") or week == []:
                ok(href not in said, f"{who}: {i} stands under the day before, and the data has {v}"); continue
            got = said.get(href); SEEN["eves"] += 1
            ok(got and (span(got) == v if isinstance(v, list) else got == {"closed": "closed", "noon": "until noon", "short": "closes early"}[v]), f"{who}: {i} on {eve}: the page says {got}, and the data {v}")
        for f in FACTS["places"][app]:
            if key in f.get("eves", {}): ok(said.get(f["link"]) == f["eves"][key], f"{who}: {f['name']} on {eve}: {said.get(f['link'])}")
        gates = [x for x in CLOSURES["islands"][app].get("days", []) if x.get("until") == eve.isoformat()]
        ok(bool(gates) == (f"/hawaii/beach-closures-{k}" in said), f"{who}: the parks that lock their gates early on {eve} ({k})")


# ── the calendar, the sunrise, the jellyfish ────────────────────────────────
def the_calendar(h, year, who):
    """The days off and who has them, against the lists as the two governments print them."""
    got = {"federal": set(), "state": set()}
    for off, name, has in rows_of(part(h, "calendar"))[1:]:
        m = re.fullmatch(r"([A-Z][a-z]{2}) ([A-Z][a-z]{2}) (\d+)(?:, (\d{4}))?", text(off)); d = D(int(m[4] or year), MONTHS[m[2]], int(m[3]))
        ok(f"{d:%a}" == m[1], f"{who}: {text(off)} is a {d:%A}")
        for g in got:
            if text(has) in ("Both", f"{g.title()} only"): got[g].add(d.isoformat())
        real = re.search(r"The day itself is (\w+), (\w+) (\d+)\.", text(name))
        ok(not real or real[1] in ("Saturday", "Sunday"), f"{who}: {text(name)}")
    for g, days in got.items():
        want = {x for x in FACTS["official"][g][str(year)]} | {x for x in FACTS["official"][g].get(str(year + 1), []) if x.startswith(str(year))}
        ok(days == want, f"{who}: the {g} days off differ from the official list: {sorted(days ^ want)}")


def the_sunrise(h, who):
    """The beaches named for January 1 are those where the sun comes up over the water on that day, and none carries a hazard mark."""
    beaches = {b["page"].replace("https://oceansafety.app", ""): b for b in json.loads((ROOT / "netlify/functions/data/beaches.json").read_text(encoding="utf-8"))["beaches"]}
    named = [u for u in re.findall(r'href="(/[^"]+)"', part(h, "sunrise")) if u in beaches]
    ok(len(named) >= 5, f"{who}: only {len(named)} beaches for the first sunrise")
    for u in named:
        b = beaches[u]; first = next((s for s in SUN[b["island"]][b["id"]]["days"] or [] if s[1] <= 1 <= s[2] or s[1] > s[2] and 1 <= s[2]), None)
        line = next(text(li) for li in re.findall(r"<li>(.*?)</li>", part(h, "sunrise"), re.S) if f'href="{u}"' in li); far = {"maui": "Maui", "molokai": "Molokaʻi"}.get(first and first[0])
        ok(first and (first[0] == "ocean" or far and re.search(rf"behind [^.]*{far}[^.]*, far off on the horizon", line)) and not b["hazard_only"], f"{who}: {b['name']} for the first sunrise: {first}, hazard mark {b['hazard_only']}")


def the_jellyfish(h, lead, who):
    """The same stretch of days as the calendar page prints, when the holiday falls into one."""
    d = D.fromisoformat(lead[1]); cal = (ROOT / "hawaii/box-jellyfish-calendar.html").read_text(encoding="utf-8")
    m = re.search(r"falls into the days after a full moon .*?, ([A-Z]\w+) (\d+)(?:, (\d{4}))? to (?:([A-Z]\w+) )?(\d+), (\d{4})", text(part(h, "beaches")))
    inside = None                                # what the calendar says: the last cell of a row is "Thu Dec 31, 2026 to Mon Jan 4", and the year of the page goes without saying
    year = int(re.search(r"<h2>Dates for (\d{4})", cal)[1])
    for cell in re.findall(r"<td>([^<]*)</td></tr>", cal):
        got = re.fullmatch(r"\w{3} (\w{3}) (\d+)(?:, (\d{4}))? to \w{3} (\w{3}) (\d+)(?:, (\d{4}))?", cell)
        if not got: continue
        a, z = D(int(got[3] or year), MONTHS[got[1]], int(got[2])), D(int(got[6] or year), MONTHS[got[4]], int(got[5]))
        if a <= d <= z: inside = a, z
    if d.year != year: return
    said = m and (datetime.datetime.strptime(f"{m[1]} {m[2]} {m[3] or m[6]}", "%B %d %Y").date(), datetime.datetime.strptime(f"{m[4] or m[1]} {m[5]} {m[6]}", "%B %d %Y").date())
    ok(said == inside, f"{who}: the box jellyfish days around {d} are {inside} on their own page, and {said} here"); SEEN["jellyfish"] += bool(inside)


# ── the page as it stands, and the age of the facts ─────────────────────────
def on_disk():
    f = ROOT / f"hawaii/{HP.SLUG}.html"; h = f.read_text(encoding="utf-8")
    m = re.search(r"Updated ([A-Z]\w+ \d+, \d{4})", text(h)); day = datetime.datetime.strptime(m[1], "%B %d, %Y").date()
    ok(any(H.T.same_text(h, HP.page(d, H.shell)) for d in (day, TODAY)), f"{f.relative_to(ROOT)} is behind its data: python3 scripts/build_hawaii_pages.py --only={HP.SLUG}, then python3 scripts/live_map.py")
    ok("live-map" in h, f"{f.relative_to(ROOT)} has lost its live map: python3 scripts/live_map.py")


def the_fixed_sentences():
    """Some answers are written once and not from the data: they hold while the data says so."""
    three, fact = list(KEYS.values()), {f["name"]: f for v in FACTS["places"].values() for f in v}
    ok(all(next(s for s in FACTS["shops"] if s["name"] == "Costco")[k] == "closed" for k in three), "Costco no longer closes on all three days: change its answer in questions() of scripts/holiday_page.py")
    ok(all(fact[n][k] == "closed" for n in ("Battleship Missouri Memorial", "Pearl Harbor Aviation Museum") for k in three), "the Battleship Missouri or the Aviation Museum opens on one of the three days: change the answer on Pearl Harbor")
    ok(all(fact[n][k] == "Day and night" for n in ("Hawaiʻi Volcanoes National Park", "Haleakalā National Park") for k in three), "the answer on the national parks says day and night")
    ok(all(HOURS["oahu"]["diamond_head"]["on"].get(k) == "closed" for k in ("new_year", "christmas")), "the answer on Diamond Head says closed on both days")
    other = [str(x)[:60] for v in CLOSURES["islands"].values() for x in v.get("days", []) if set(x.get("shut", {}).get("dates", ())) & {"01-01", "12-25"} and "hanauma_bay" not in str(x)]
    ok(not other, f"another beach shuts for a holiday: {other}. The page says it is Hanauma Bay alone")


def the_cell():
    """The hours of the weekday the holiday falls on. No card with other hours on some days says "open" of a holiday today, so here is one that is made up."""
    p = {"hours": "9am to 4pm Mon to Fri, 10am to 2pm Sat, closed Sun", "week": [[]] + [[[9, 16]]] * 5 + [[[10, 14]]]}
    for d, want in ((D(2027, 12, 25), "10am to 2pm"), (D(2027, 1, 1), "9am to 4pm")): ok(HP.cell("open", p, d) == want, f"open on {d:%A} with \"{p['hours']}\": {HP.cell('open', p, d)}")
    ok(HP.cell("open", {**p, "hours": "About 9am to 4pm Mon to Fri"}, D(2027, 1, 1)) == "Open", "hours that are not exact are printed as if they were")


def the_facts():
    read = D.fromisoformat(FACTS["read"])
    ok(TODAY < D(TODAY.year, 10, 15) or read >= D(TODAY.year, 10, 1), f"the shops, buses and places of holiday_facts.json were read on {read}: read them again for this winter, then change `read`")
    ok(read <= TODAY, "holiday_facts.json was read in the future")
    for x in [p for v in FACTS["places"].values() for p in v] + FACTS["buses"]: ok(x["src"].startswith("https://") and x["label"], f"{x['name']} does not say where it was read")
    for s in FACTS["shops"]: ok(s["srcs"] and all(u.startswith("https://") and w for w, u in s["srcs"]), f"{s['name']} does not say where it was read")
    # What two files say of one place is the same.
    bay = next(x for x in CLOSURES["islands"]["oahu"]["days"] if "hanauma_bay" in str(x) and "shut" in x)["shut"]["dates"]; fact = next(f for f in FACTS["places"]["oahu"] if f["name"] == "Hanauma Bay")
    ok(all((fact[k] == "closed") == (md in bay) for k, md in (("christmas", "12-25"), ("new_year", "01-01"))), f"Hanauma Bay closes on {bay} by closures.json, and holiday_facts.json has {fact}")
    for s in FACTS["shops"]:
        if "act" not in s: continue
        app, x = next((a, HOURS[a][s["act"]]) for a in FOLDER.values() if s["act"] in HOURS[a])
        for k, d in (("new_year", D(read.year + 1, 1, 1)), ("thanksgiving", HP.OH.HOLIDAYS["thanksgiving"][2](read.year + 1)), ("christmas", D(read.year + 1, 12, 25))):
            v = data_says(x, k, d); ok(v == "ask" and not isinstance(s[k], list) and s[k] not in ("open", "closed") or v == s[k], f"{s['name']}, {k}: {s[k]} here, and {v} in hours_read.json")


def main():
    the_facts()
    the_fixed_sentences()
    the_cell()
    cards = {a: {p["id"]: p for p in v["acts"]} for a, v in HP.exported().items()}
    for day, lead in DAYS:
        d = D.fromisoformat(day); h = HP.page(d, H.shell); who = f"the page of {day}"
        H.T.check(who, h)
        table = the_sights(h, d, who, cards)
        the_shops(h, who)
        the_words(h, d, lead, who, table)
        the_day_before(h, d, lead, who, cards)
        year = D.fromisoformat(lead[1]).year if lead else d.year
        if str(year) in FACTS["official"]["state"]: the_calendar(h, year, who)
        if lead: the_jellyfish(h, lead, who); the_markets(h, lead, who); the_offices(h, lead, who)
        if lead and lead[0] == "New Year's Day": the_sunrise(h, who)
    on_disk()
    for what, least in (("cells", 1500), ("hours", 280), ("lists", 500), ("answers", 140), ("eves", 36), ("shops", 180), ("jellyfish", 3), ("markets", 50)): ok(SEEN[what] >= least, f"only {SEEN[what]} of \"{what}\" were read, too few to prove much")
    print(f"{len(DAYS)} days: " + ", ".join(f"{v} {k}" for k, v in SEEN.items()))
    if FAILS:
        print("\n".join(FAILS[:40]))
        sys.exit(f"FAIL: {len(FAILS)} of {RAN} checks")
    print(f"PASS: {RAN} checks")


if __name__ == "__main__":
    main()
