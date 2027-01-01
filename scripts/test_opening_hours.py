#!/usr/bin/env python3
"""Checks for "Is ... open today?" on the pages of parks, gardens, museums and shows (scripts/opening_hours.py, scripts/data/hours_read.json,
assets/open-today.js), and for the farmers market pages on a holiday.

Why: a page that calls a place open on a day it is shut sends people to a locked gate, and the hours of a place stand in five places: on its
card, in the words of its page, in what the browser adds for today, in the data for Google, and in the day plan of the app. So this holds the
five to one another on every day from today to the end of next year, and the holidays to the official lists.

Run: python3 scripts/test_opening_hours.py        About 10 seconds. Needs node.
"""
import datetime
import html
import json
import pathlib
import re
import subprocess
import sys

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
import build_map_pages as MP  # noqa: E402
import build_place_pages as PP  # noqa: E402
import opening_hours as OH  # noqa: E402
import prerender_conditions as P  # noqa: E402

ROOT = PP.ROOT
D = datetime.date
TODAY = datetime.datetime.now(P.HST).date()
END = D(TODAY.year + 1, 12, 31)
AHEAD = 60          # days: the pages have to know the holidays this far ahead
OLD = 120           # days after which the hours of a place should be read again: printed, no failure
FOLDER = {v: k for k, v in PP.DATA_KEY.items()}
DOW = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"]
FAILS = []
RAN = 0


def ok(cond, msg):
    global RAN
    RAN += 1
    if not cond: FAILS.append(msg)


def text(h):
    return re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]+>", " ", h))).strip()


def days_to(first, last):
    return [first + datetime.timedelta(i) for i in range((last - first).days + 1)]


def node(code, data):
    """run a piece of node with `data` on its input, and read what it prints"""
    r = subprocess.run(["node", "-e", code], input=json.dumps(data), capture_output=True, text=True, cwd=ROOT)
    if r.returncode: sys.exit(f"node: {r.stderr[:600]}")
    return json.loads(r.stdout)


# ── the calendar ────────────────────────────────────────────────────────────
def the_calendar():
    """2027 as the federal and the State government give it, typed from their lists: opm.gov, and dhrd.hawaii.gov for the State."""
    for group, days in (("federal", "01-01 01-18 02-15 05-31 06-18 07-05 09-06 10-11 11-11 11-25 12-24"),
                        ("state", "01-01 01-18 02-15 03-26 05-31 06-11 07-05 08-20 09-06 11-11 11-25 12-24")):
        got = sorted({OH.observed(d).isoformat()[5:] for k in OH.GROUPS[group] if (d := OH.HOLIDAYS[k][2](2027))})      # an election is every other year
        ok(got == days.split(), f"the {group} holidays of 2027 are {' '.join(got)}, and the official list has {days}")
    for d, name in (("2026-11-26", "Thanksgiving"), ("2026-12-25", "Christmas Day"), ("2027-01-01", "New Year's Day"), ("2027-11-25", "Thanksgiving"), ("2028-11-23", "Thanksgiving"),
                    ("2027-11-18", ""), ("2026-12-24", ""), ("2026-12-31", ""), ("2027-07-04", "")):
        ok(OH.big_day(D.fromisoformat(d)) == name, f"{d} is {OH.big_day(D.fromisoformat(d)) or 'no big holiday'}, not {name or 'a day like others'}")
    ok(OH.HOLIDAYS["marathon"][2](2026) == D(2026, 12, 13) and OH.HOLIDAYS["good_friday"][2](2028) == D(2028, 4, 14), "Marathon Sunday 2026 or Good Friday 2028 is on another day")


# ── the file ────────────────────────────────────────────────────────────────
KNOWN = {"read", "at", "tel", "park", "part", "on", "nth", "some", "all_year", "off", "lead", "say", "guide", "called", "show", "by_day", "set"}


def the_file(places):
    leave = OH.DATA["leave"]
    every = {p["id"]: (k, p) for k in OH.ISLANDS for p in places[k]["acts"]}
    ok(set(leave) <= set(every), f"hours_read.json leaves out places the map does not have: {', '.join(sorted(set(leave) - set(every)))}")
    ok(all(leave.values()), "hours_read.json leaves out a place without a reason")
    old = []
    for k in OH.ISLANDS:
        for i, x in OH.DATA[k].items():
            who = f"hours_read.json, {k}, {i}"
            if every.get(i, ("",))[0] != k:
                ok(False, f"{who}: not on the map of this island"); continue
            p = every[i][1]
            ok(i not in leave, f"{who}: it stands under leave too")
            ok(not p.get("shut"), f"{who}: the place is closed for now, so take it out of this file until it opens")
            ok(set(x) <= KNOWN, f"{who}: a field that nothing reads: {', '.join(set(x) - KNOWN)}")
            ok(OH.read_on(x) <= TODAY, f"{who}: read on {OH.read_on(x)}, which is not over yet")
            if (TODAY - OH.read_on(x)).days > OLD: old.append(f"{i} ({OH.read_on(x)})")
            ok(x.get("at") or x.get("park") and x.get("set") is False, f"{who}: no word on where its hours were read")
            ok("//" not in x.get("at", ""), f"{who}: `at` is the name of a website, not an address")
            for h, v in x.get("on", {}).items():
                ok(h in OH.HOLIDAYS or h in OH.GROUPS or OH.ISO.fullmatch(h), f"{who}: {h} is no holiday and no date")
                ok(v in ("closed", "open", "short", "ask", "noon") or isinstance(v, list) and len(v) == 2 and 0 <= v[0] < v[1] <= 24, f"{who}: {v} on {h}")
            ok(set(x.get("some", ())) <= set(range(7)) and (0 <= x["nth"][0] < 7 and 1 <= x["nth"][1] <= 4 if "nth" in x else True), f"{who}: some or nth holds no weekday")
            ok("guide" not in x or (ROOT / (x["guide"] + ".html")).is_file(), f"{who}: {x.get('guide')} is no page of ours")
            ok(not (p.get("phone") and x.get("tel")) or re.sub(r"\D", "", p["phone"]) == re.sub(r"\D", "", x["tel"]), f"{who}: its phone is {x.get('tel')} here and {p.get('phone')} on its card")
    for i, (k, p) in every.items():
        ok(p.get("shut") or i in OH.DATA[k] or i in leave or "beach" in (p.get("tags") or []), f"{i} ({k}) is a new place: read its hours and holidays into scripts/data/hours_read.json, or say under leave why its page does not ask")
    if old: print(f"Hours read more than {OLD} days ago, to read again: {', '.join(old)}")
    return every


# ── the pages ───────────────────────────────────────────────────────────────
# When the card of a place is shut, by the app's own reader of its hours, day by day: closed on that weekday, on the first one of a month, or
# on a holiday that the card names. The rule stands in index.html and is taken from there, the same way export_places.mjs takes _readHours.
CARD = r"""
const fs = require('fs'), vm = require('vm'), ix = fs.readFileSync('index.html', 'utf8'), { hours, dates } = JSON.parse(fs.readFileSync(0));
const at = ix.indexOf("var _DOW=['sun'"), end = ix.indexOf('\n', ix.indexOf('function _bigHoliday(day){', at));
const f = vm.runInNewContext(`${ix.slice(at, end)};({ _readHours, _firstShut, _holidayShut })`), wd = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'], out = {};
for (const [id, h] of Object.entries(hours)) {
  const r = f._readHours(h), on = wd.map((d) => !r.shut.includes(d) && (!r.said.length || r.said.some((c) => c.every || c.days.includes(d)))), day = (d) => new Date(d + 'T12:00:00Z');
  out[id] = dates.map((d) => (f._holidayShut(h, day(d)) ? 'h' : f._firstShut(h, day(d)) ? 'n' : on[day(d).getUTCDay()] ? '.' : 'w')).join('');
}
process.stdout.write(JSON.stringify(out));
"""
# What the browser adds behind the opening sentence, day by day.
SAY = r"""
const { say } = require('./assets/open-today.js'), { pages, dates } = JSON.parse(require('fs').readFileSync(0)), out = {};
for (const [id, [week, days]] of Object.entries(pages)) out[id] = dates.map((d) => {
  const [first, last] = ['00:01', '23:59'].map((t) => say(week, days, Date.parse(`${d}T${t}:00-10:00`)));      // the first minute of the day in Hawaiʻi and the last
  return first === last ? first : `${first} At midnight: ${last}`;
});
process.stdout.write(JSON.stringify(out));
"""


def read_days(s):
    """'every day but Monday', 'from Friday to Monday', 'on Wednesday and Sunday only' as weekdays from Sunday (0) on. Read here a second way."""
    if s.startswith("every day"): return {d for d in range(7) if DOW[d] not in s}
    m = re.match(r"from (\w+) to (\w+)$", s)
    if m:
        a, z = DOW.index(m[1]), DOW.index(m[2])
        return {(a + k) % 7 for k in range((z - a) % 7 + 1)}
    return {d for d in range(7) if DOW[d] in s}


def hm(t):
    """'8:30am', 'noon' as hours"""
    if t in ("noon", "midnight"): return 12 if t == "noon" else 24
    m = re.fullmatch(r"(\d{1,2})(?::(\d\d))?([ap])m", t)
    return int(m[1]) % 12 + int(m[2] or 0) / 60 + (12 if m[3] == "p" else 0)


def kind(s):
    """what a sentence of the browser says of the day: closed, ask, open, [from, to] or nothing"""
    if not s: return ""
    if s.endswith("is closed."): return "closed"
    if "may be closed or keep other hours" in s: return "ask"
    m = re.search(r"(\S+) to (\S+?)\.$", s)
    return [hm(m[1]), hm(m[2])] if m else "early" if " closes " in s else "open"


# A day off that the card leaves out, with the reason.
NOT_ON_CARD = {("waikiki_aquarium", "Honolulu Marathon Sunday"),     # one Sunday in December: a card that named it would lose its bar with the hours on all other days
               # The app's _publicHoliday leaves these two out, and the card of the palace does not name November 28. All three first fall on an open day in 2028.
               ("maui_nui_garden", "Good Friday"), ("maui_nui_garden", "General Election Day"), ("iolani_palace", "Lā Kūʻokoʻa")}


def name_of(days, d):
    return days.get(d.isoformat(), ("",))[0]


def page_of(k, i):
    return ROOT / FOLDER[k] / "activities" / f"{i.replace('_', '-')}.html"


def the_pages(places, every):
    ids = {i for k in OH.ISLANDS for i in OH.DATA[k]}
    dates = days_to(TODAY, D(END.year + 1, 1, 2))
    card = node(CARD, {"hours": {i: every[i][1]["hours"] for i in ids if every[i][1].get("hours")}, "dates": [d.isoformat() for d in dates]})
    live, seen = {}, {"closed": 0, "ask": 0, "open": 0, "hours": 0, "early": 0, "asks": 0, "said": 0, "spec": 0, "special": 0}
    for i, (k, p) in every.items():
        f, x = page_of(k, i), OH.entry(k, i)
        if not f.is_file():
            ok("beach" in (p.get("tags") or []), f"{i} has no page"); continue
        h = f.read_text(encoding="utf-8"); who = f"{f.relative_to(ROOT)}"
        title, h1 = (html.unescape(re.search(t, h, re.S)[1]) for t in (r"<title>(.*?)</title>", r"<h1>(.*?)</h1>"))
        graph = json.loads(re.search(r'<script type="application/ld\+json">(.*?)</script>', h, re.S)[1])["@graph"]
        qa = [(q["name"], q["acceptedAnswer"]["text"]) for g in graph if g["@type"] == "FAQPage" for q in g["mainEntity"]]
        about = next(g["about"] for g in graph if g["@type"] == "WebPage")
        ok(len(title) <= 65, f"{who}: its title has {len(title)} characters")
        if p.get("shut"):
            ok(qa[0][1].startswith("No, by what we read"), f"{who}: closed for now, and its first answer is {qa[0][1][:80]}"); continue
        if not x:
            ok('id="open-today"' not in h and not re.search(r"open today", h1 + qa[0][0], re.I), f"{who}: it asks whether the place is open today, and hours_read.json has nothing on it"); continue
        seen["asks"] += 1
        ok(re.match(r"Is .* open today\?$|On which (nights|days) is .*\?$", qa[0][0]), f"{who}: its first question is {qa[0][0]}")
        ok(f">{html.escape(qa[0][0], quote=False)}<" in h.replace("&#x27;", "'").replace("&#39;", "'"), f"{who}: the first question stands in the data for Google and not on the page")
        if "Open Today" in title or h1.startswith("Is "): ok("Open Today" in title and h1.startswith("Is ") and not x.get("guide"), f"{who}: title and heading do not ask the same: {title} / {h1}")
        week = p.get("week") or [None] * 7
        # The days in words, in the opening sentence and in the answer.
        lede = text(re.search(r'<p class="lede">(.*?)</p>', h, re.S)[1])
        for said in (re.match(r".*? is open ((?:every day|from|on)\b.*?) by its regular hours", lede), re.match(r"By its regular hours .*? is open ((?:every day|from|on)\b.*?)\. ", qa[0][1])):
            if not said: continue
            seen["said"] += 1
            ok(read_days(re.sub(r", and on some .*", "", said[1])) == {d for d in range(7) if week[d] != []}, f"{who}: \"{said[0].strip()}\", and its card says {p['hours']}")
        if x.get("set", True) and not x.get("lead"): ok(f"Hours: {T_clean(p['hours'])}" in qa[0][1], f"{who}: the answer does not give the hours of the card, {p['hours']}")
        # The data for Google: a time for a weekday is the card's time, and a day without one is a day it is closed.
        spec = about.get("openingHoursSpecification")
        if spec:
            seen["spec"] += 1
            got = {DOW.index(d): [hm24(s["opens"]), hm24(s["closes"])] for s in spec for d in s["dayOfWeek"]}
            ok(got == {d: week[d][0] for d in range(7) if week[d]}, f"{who}: the data for Google has other hours than the card, {p['hours']}")
        m = re.search(r'<span id="open-today" data-week="(.*?)" data-days="(.*?)">', h)
        if m: live[i] = (json.loads(html.unescape(m[1])), json.loads(html.unescape(m[2])))
        ok(bool(m) == ('src="/assets/open-today.js"' in h), f"{who}: the hours for today without their script, or the other way round")
        ok(bool(m) or x.get("show") or x.get("lead") or x.get("set") is False or not any(week), f"{who}: it has set hours, and nothing for the browser to say of today")
        if m and not spec: continue
        special = {s["validFrom"]: [hm24(s["opens"]), hm24(s["closes"])] for s in about.get("specialOpeningHoursSpecification", ())}
        for d, v in special.items():
            seen["special"] += 1
            day = live[i][1].get(d)
            ok(day and (day[1] == 0 if v == [0, 0] else day[1] == v or day[1] == "at noon" and v[1] == 12), f"{who}: the data for Google has {v} on {d}, and the page {day}")
    lines = node(SAY, {"pages": live, "dates": [d.isoformat() for d in dates]})
    for i, (_, days) in live.items():
        k, p = every[i]; x = OH.DATA[k][i]; who = f"{FOLDER[k]}/activities/{i.replace('_', '-')}"
        last = D.fromisoformat(list(days)[-1])
        ok(last.year >= (TODAY + datetime.timedelta(AHEAD)).year, f"{who}: its holidays end with {last}. Build the activity pages again: python3 scripts/build_place_pages.py, then python3 scripts/live_map.py")
        for n, d in enumerate(dates):
            s, c, at = lines[i][n], card[i][n], f"{who} on {d}"
            if d.year > last.year:
                ok(not s, f"{at}: the page knows no holidays of that year, and says: {s}"); continue
            v, big = kind(s), OH.big_day(d)
            seen["hours" if isinstance(v, list) else v or "ask"] += 1
            # The card is shut: closed that weekday, or by name on that day. Then the page never sends anyone there. It says nothing on a weekday
            # on which the place opens now and then. "Closed on federal holidays" counts as every public holiday on the card, and as those on the page.
            now_and_then = c == "w" and (d.weekday() + 1) % 7 in x.get("some", ())
            if c != "." and not (c == "h" and re.search(r"Closed (?:on|most) [\w ]*holidays", p["hours"])): ok(v in ("closed", "ask") or now_and_then and not s, f"{at}: the card says {p['hours']}, and the page: {s}")
            # And the other way round: a day on which the page says it is closed is one the day plan leaves out.
            if v == "closed" and (i, name_of(days, d)) not in NOT_ON_CARD: ok(c != ".", f"{at}: {s} The card does not say so, so the day plan can send people there: {p['hours']}")
            if big:
                ok(big in s or v == "closed" or not s and all(w == 2 for w in live[i][0]), f"{at}: it is {big}, and the page says: {s}")
                known = OH.big_days(x, {h: o for h, o in x.get("on", {}).items() if not OH.ISO.fullmatch(h) or h == d.isoformat()})
                if c != "w" and not known: ok(v == "ask" or v == "closed" and c != ".", f"{at}: nothing was read about {big}, and the page says: {s}")
            elif v not in ("", "closed", "ask", "open", "early") and d.isoformat() not in days: ok([v] == week_of(p, d), f"{at}: {s} The card says {p['hours']}")
    for what, least in (("asks", 75), ("said", 90), ("spec", 35), ("special", 80), ("closed", 2500), ("ask", 100), ("open", 1500), ("hours", 8000), ("early", 2)):
        ok(seen[what] >= least, f"only {seen[what]} of \"{what}\" were read, too few to prove much")
    return seen


def T_clean(s):
    return PP.T.clean(s)


def hm24(s):
    h, m = s.split(":")
    return int(h) + int(m) / 60


def week_of(p, d):
    return (p.get("week") or [None] * 7)[(d.weekday() + 1) % 7]


# ── one day read by hand ────────────────────────────────────────────────────
def by_hand(every):
    """What a visitor reads on a few days, word for word."""
    want = {("diamond_head", "2027-01-01"): "Today is New Year's Day, and it is closed.",
            ("diamond_head", "2027-01-02"): "Today, Saturday, that is 6am to 6pm.",
            ("maui_ocean_center", "2027-12-25"): "Today is Christmas Day, and it is open from 9am to 4pm.",
            ("honolulu_zoo", "2027-01-01"): "Today is New Year's Day, and it keeps its regular hours: 9am to 4pm.",
            ("hi_panaewa_zoo", "2027-01-07"): "Today is the first Thursday of the month, and it is closed.",
            ("kauai_museum", "2027-01-01"): "Today is New Year's Day, and it may be closed or keep other hours, so check with them first.",
            ("kauai_museum", "2027-01-03"): "Today, Sunday, it is closed.",
            ("maui_nui_garden", "2027-06-11"): "Today is King Kamehameha Day, and it is closed.",
            ("hi_mokupapapa_center", "2027-07-05"): "Today is the holiday for Independence Day, and it is closed."}
    pages = {}
    for i, _ in want:
        k = every[i][0]
        if OH.entry(k, i) and not every[i][1].get("shut"): pages[i] = OH.live(every[i][1], OH.entry(k, i), D(2026, 12, 28))
    dates = sorted({d for _, d in want})
    got = node(SAY, {"pages": pages, "dates": dates})
    for (i, d), s in want.items():
        if i in pages: ok(got[i][dates.index(d)] == s, f"{i} on {d}: \"{got[i][dates.index(d)]}\", not \"{s}\"")


# ── closed for now, and the markets ─────────────────────────────────────────
def closed_for_now():
    """A page kept by hand that names a place which is closed for now says so within a few words of its name."""
    for l in json.loads((ROOT / "scripts/data/places_closed.json").read_text(encoding="utf-8")).values():
        for x in l if isinstance(l, list) else ():
            for rel in x.get("pages", ()):
                t = text((ROOT / rel).read_text(encoding="utf-8")); near = [t[max(0, m.start() - 160):m.end() + 260] for m in re.finditer(re.escape(x.get("called") or x["name"]), t)]
                ok(near, f"{rel} no longer names {x['name']}: take it out of pages in places_closed.json")
                ok(any("closed" in n for n in near), f"{rel} names {x['name']} and does not say that it is closed for now")


def markets(places):
    """The two pages of each island that name today's farmers markets, as the daily job writes them on a holiday, on the day before and on a regular day."""
    keep = MP.DAY, MP.BIG, MP.EVE, MP.ELSE, MP.STAMP
    n = 0
    for d in map(D.fromisoformat, ("2026-11-26", "2026-12-25", "2027-01-01", "2026-12-31", "2026-12-29", "2027-01-08")):
        big, eve = OH.big_day(d), OH.big_day(d + datetime.timedelta(1))
        MP.DAY, MP.STAMP, (MP.BIG, MP.EVE, MP.ELSE) = d, d.isoformat(), MP.holiday(d)
        for key in PP.DATA_KEY:
            it = places[PP.DATA_KEY[key]]
            for fn, a in ((MP.markets_today, (key, it["markets"], "")), (MP.rainy_day, (key, it["acts"], it["markets"], ""))):
                url, h = fn(*a); t = text(re.sub(r"<script.*?</script>|<style.*?</style>", " ", h, flags=re.S)); who = f"{url} on {d}"; title, desc = (html.unescape(re.search(r, h)[1]) for r in (r"<title>(.*?)</title>", r'name="description" content="(.*?)"'))
                on = MP.on_day(it["markets"], MP.dow(d)); n += len(on)
                ok(len(desc) <= 160 or fn is MP.rainy_day, f"{who}: its description has {len(desc)} characters")
                if big and on: ok(big in t and not re.search(r"markets? (?:is|are) open today|Open today,|markets open today,", t), f"{who}: a market is called open on {big}")
                if big: ok("open today" not in (title + desc if fn is MP.markets_today else "").lower() or not on, f"{who}: title or description call a market open on {big}: {title} / {desc}")
                else: ok("regular day" not in t and " is " + "New Year's Day, when some" not in desc, f"{who}: a day like others is treated as a holiday")
                ok((f'<a href="{OH.PAGE}">' in h) == bool(big or eve), f"{who}: the way to the page on the holidays {'is missing' if big or eve else 'stands there on a day like others'}")
                if eve and fn is MP.markets_today and MP.on_day(it["markets"], (MP.dow(d) + 1) % 7): ok(f"That is {eve}, when some markets stay shut." in t, f"{who}: tomorrow is {eve}, and the page does not say so")
    MP.DAY, MP.BIG, MP.EVE, MP.ELSE, MP.STAMP = keep
    ok(n > 20, f"only {n} markets on the days read")


def main():
    places = PP.places()
    the_calendar()
    every = the_file(places)
    seen = the_pages(places, every)
    by_hand(every)
    closed_for_now()
    markets(places)
    print(f"{seen['asks']} pages, {(END - TODAY).days + 1} days: closed {seen['closed']}, ask first {seen['ask']}, open {seen['open']}, with hours {seen['hours']}, an early end {seen['early']}")
    if FAILS:
        print("\n".join(FAILS[:40]))
        sys.exit(f"FAIL: {len(FAILS)} of {RAN} checks")
    print(f"PASS: {RAN} checks")


if __name__ == "__main__":
    main()
