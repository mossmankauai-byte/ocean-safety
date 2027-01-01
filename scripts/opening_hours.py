#!/usr/bin/env python3
"""Is this place open today? The words of it for the page of a park, a garden, a museum or a show (scripts/build_place_pages.py).

People ask Google "is ... open today" more than anything else we get clicks for, and until Dec 28 2026 no activity page answered: each gave
"hours and price" in one line, and said nothing of Christmas or New Year's Day. The hours are the card's own, read into days and times by the
app's _readHours (`week` in the output of scripts/export_places.mjs). Where and when they were read, and what a place does on a holiday, is in
scripts/data/hours_read.json, together with a reason for each page that does not ask.

A page cannot know the day it is read on. So the text says on which days a place is open "by its regular hours", and assets/open-today.js
adds one sentence for today, by the clock in Hawaiʻi. It gets the hours by weekday and every day to come that is not a regular one from here
(attributes), so that no rule stands twice. On Thanksgiving, Christmas Day and New Year's Day a place whose holidays we have not read is never
called open. "Open now" is never said: a storm or work can close a place, and nobody tells us.

Check: python3 scripts/test_opening_hours.py
"""
import datetime
import json
import pathlib
import re
import sys

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
import build_today_pages as T  # noqa: E402
import closures as C  # noqa: E402

DATA = json.loads((pathlib.Path(__file__).resolve().parent / "data/hours_read.json").read_text(encoding="utf-8"))
ISLANDS = ("kauai", "maui", "oahu", "hawaii")
DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"]
SHORT = {d[:3]: d for d in DAYS}
# A text with one of these gives no exact time for each day: the page then says only whether the day is an open one.
LOOSE = re.compile(r"\b(sunset|sunrise|about|summer|enter|leave|shuttles?)\b", re.I)


# ── holidays ────────────────────────────────────────────────────────────────
def nth(y, month, day, n):
    """the nth weekday (0 is Monday) of a month, the last one with n = 0"""
    if n:
        first = datetime.date(y, month, 1)
        return first + datetime.timedelta((day - first.weekday()) % 7 + 7 * (n - 1))
    last = datetime.date(y + month // 12, month % 12 + 1, 1) - datetime.timedelta(1)
    return last - datetime.timedelta((last.weekday() - day) % 7)


def easter(y):
    a, b, c = y % 19, y // 100, y % 100
    h = (19 * a + b - b // 4 - (b - (b + 8) // 25 + 1) // 3 + 15) % 30
    k = (32 + 2 * (b % 4) + 2 * (c // 4) - h - c % 4) % 7
    m = (a + 11 * h + 22 * k) // 451
    return datetime.date(y, (h + k - 7 * m + 114) // 31, (h + k - 7 * m + 114) % 31 + 1)


def fixed(month, day):
    return lambda y: datetime.date(y, month, day)


# The name in a sentence, the name the page gives the day itself, and when it is. In the order in which a visitor asks: the winter first.
HOLIDAYS = {
    "before_thanksgiving": ("the day before Thanksgiving", "", lambda y: nth(y, 11, 3, 4) - datetime.timedelta(1)),
    "thanksgiving": ("Thanksgiving", "", lambda y: nth(y, 11, 3, 4)),
    "kuokoa": ("Lā Kūʻokoʻa (November 28)", "Lā Kūʻokoʻa", fixed(11, 28)),
    "marathon": ("Honolulu Marathon Sunday", "", lambda y: nth(y, 12, 6, 2)),
    "christmas_eve": ("December 24", "Christmas Eve", fixed(12, 24)),
    "christmas": ("Christmas Day", "", fixed(12, 25)),
    "new_years_eve": ("December 31", "New Year's Eve", fixed(12, 31)),
    "new_year": ("New Year's Day", "", fixed(1, 1)),
    "mlk": ("Martin Luther King Jr. Day", "", lambda y: nth(y, 1, 0, 3)),
    "presidents": ("Presidents' Day", "", lambda y: nth(y, 2, 0, 3)),
    "kuhio": ("Prince Kūhiō Day", "", fixed(3, 26)),
    "good_friday": ("Good Friday", "", lambda y: easter(y) - datetime.timedelta(2)),
    "memorial": ("Memorial Day", "", lambda y: nth(y, 5, 0, 0)),
    "kamehameha": ("King Kamehameha Day", "", fixed(6, 11)),
    "juneteenth": ("Juneteenth", "", fixed(6, 19)),
    "july4": ("July 4", "Independence Day", fixed(7, 4)),
    "statehood": ("Statehood Day", "", lambda y: nth(y, 8, 4, 3)),
    "labor": ("Labor Day", "", lambda y: nth(y, 9, 0, 1)),
    "columbus": ("Columbus Day", "", lambda y: nth(y, 10, 0, 2)),
    "election": ("General Election Day", "", lambda y: None if y % 2 else nth(y, 11, 0, 1) + datetime.timedelta(1)),     # in even years only
    "veterans": ("Veterans Day", "", fixed(11, 11)),
}
# Read on Dec 28 2026: opm.gov (federal holidays) and dhrd.hawaii.gov (State holidays 2027 and 2028).
GROUPS = {"federal": "new_year mlk presidents memorial juneteenth july4 labor columbus veterans thanksgiving christmas".split(),
          "state": "new_year mlk presidents kuhio good_friday memorial kamehameha july4 statehood labor election veterans thanksgiving christmas".split()}
BIG = ("thanksgiving", "christmas", "new_year")
ISO = re.compile(r"\d{4}-\d\d-\d\d")


def observed(d):
    """the day off for a holiday that falls on a weekend"""
    return d + datetime.timedelta({5: -1, 6: 1}.get(d.weekday(), 0))


def called(k):
    """what the day itself is called: Christmas Eve, where a sentence about the year says December 24"""
    return HOLIDAYS[k][1] or HOLIDAYS[k][0]


def big_day(d):
    """'New Year's Day', 'Christmas Day' or 'Thanksgiving' when it is one of them, else nothing"""
    return next((called(k) for k in BIG if HOLIDAYS[k][2](d.year) == d), "")


def day_name(d):
    return next((called(k) for k, h in HOLIDAYS.items() if h[2](d.year) == d), C.human(d))


# ── one place ───────────────────────────────────────────────────────────────
def entry(island, pid):
    return DATA[island].get(pid)


def read_on(x):
    return datetime.date.fromisoformat(x.get("read") or DATA["read"])


def from_monday(week):
    """`week` of a place starts on Sunday, as the app's does. Here it starts on Monday, as Python's does."""
    return week[1:] + week[:1] if week else [None] * 7


def clock(t):
    h, m = divmod(round(t * 60), 60)
    return "noon" if (h, m) == (12, 0) else "midnight" if (h % 24, m) == (0, 0) else f"{h % 12 or 12}{f':{m:02d}' if m else ''}{'am' if h % 24 < 12 else 'pm'}"


def exact(p):
    """whether the card gives one opening and one closing time for each open day"""
    w = from_monday(p.get("week"))
    return any(w) and all(d is not None and len(d) < 2 for d in w) and not LOOSE.search(p["hours"])


def some(x):
    """the weekdays (0 is Monday) on which the place opens now and then, or on which its own pages differ"""
    return {(d + 6) % 7 for d in x.get("some", ())}


def open_days(p):
    return [d for d, h in enumerate(from_monday(p.get("week"))) if h != []]


def say_days(ds, also=False):
    """'every day', 'every day but Monday', 'from Friday to Monday', 'on Wednesday and Sunday only'. `also`: more days follow."""
    if len(ds) == 7: return "every day"
    if len(ds) == 6 and not also: return f"every day but {DAYS[next(d for d in range(7) if d not in ds)]}"
    start = [d for d in ds if (d - 1) % 7 not in ds]
    if len(start) == 1 and len(ds) > 2: return f"from {DAYS[start[0]]} to {DAYS[(start[0] + len(ds) - 1) % 7]}"
    return f"on {C.listed([DAYS[d] for d in ds])}" + (" only" if len(ds) < 4 and not also else "")


def regular(p, x):
    """(the days on which it is open, ', and on some Mondays' for those on which it opens now and then)"""
    ds = [d for d in sorted(some(x)) if d not in open_days(p)]
    return say_days(open_days(p), bool(ds)), f", and on some {C.listed([DAYS[d] + 's' for d in ds])}" if ds else ""


def nights(p):
    """'Mondays and Wednesdays', for a show"""
    return C.listed([DAYS[d] + "s" for d in open_days(p)])


# ── the days that are not regular ones ──────────────────────────────────────
def special(p, x, first, last):
    """{day: (its name, value)} from `first` to `last`: closed, open, ask, short, noon or [from, to].
    Nothing read about one of the three big holidays means ask, never open."""
    out, on, w = {}, x.get("on", {}), from_monday(p.get("week"))

    def put(d, name, v):
        if first <= d <= last: out[d] = (name, "closed" if w[d.weekday()] == [] and v in ("open", "ask") else v)
    for y in range(first.year, last.year + 2):       # the year after too: New Year's Day on a Saturday has its day off on December 31
        for k in BIG: put(HOLIDAYS[k][2](y), called(k), "open" if x.get("all_year") else "ask")
        for group, keys in GROUPS.items():
            for k in keys if group in on else ():
                d = HOLIDAYS[k][2](y)
                for day, name in ((observed(d), f"the holiday for {called(k)}"), (d, called(k))) if d else (): put(day, name, on[group])
        if "nth" in x:
            wd, n = (x["nth"][0] + 6) % 7, x["nth"][1]
            for m in range(1, 13): put(nth(y, m, wd, n), f"the {['first', 'second', 'third', 'fourth'][n - 1]} {DAYS[wd]} of the month", "closed")
        for k, v in on.items():
            if k not in HOLIDAYS: continue
            d = HOLIDAYS[k][2](y)
            # December 24 or 31 as the day off for the holiday after it: "closed on State holidays" and "until noon on Christmas Eve" cannot both hold.
            # An early end is one for an open day: on a Sunday a garden that is shut on Sundays does not close at noon.
            if k.endswith("_eve") and w[d.weekday()] == []: v = "closed"
            put(d, *((out[d][0], "ask") if k.endswith("_eve") and out.get(d, ("", ""))[1] == "closed" else (called(k), v)))
    for k, v in on.items():
        if ISO.fullmatch(k): put(datetime.date.fromisoformat(k), day_name(datetime.date.fromisoformat(k)), v)
    return dict(sorted(out.items()))


CODE = {"closed": 0, "open": 1, "ask": 2, "short": "early", "noon": "at noon"}


def live(p, x, today):
    """The two attributes that assets/open-today.js reads, or None where it has nothing to say. By weekday from Sunday on: 0 closed, 1 open,
    2 not known, or the hours. By date, through the end of next year: the name of the day and the same, or a word for an early end."""
    if not x or x.get("show") or x.get("lead") or x.get("set") is False or not p.get("week"): return None
    ex, now = exact(p), some(x)
    week = [2 if (d + 6) % 7 in now or h is None else 0 if h == [] else h[0] if ex or len(h) == 1 and not LOOSE.search(p["hours"]) else 1 for d, h in enumerate(p["week"])]
    if all(v == 2 for v in week): return None
    days = special(p, x, today, datetime.date(today.year + 1, 12, 31))
    return week, {d.isoformat(): [n, CODE[v] if isinstance(v, str) else v] for d, (n, v) in days.items()}


# ── the sentences ───────────────────────────────────────────────────────────
def phone(p, x):
    """the number on the card, or the one we read with the hours"""
    return re.sub(r"^(\d{3})-", r"(\1) ", p.get("phone") or (x or {}).get("tel") or "")


def when(x):
    """a show is on some nights, the free hula at the Coconut Marketplace on some days"""
    return "days" if x.get("by_day") else "nights"


def source(island, name, x):
    """Where and when the hours were read, and for a park what our reading of the closure notices found."""
    what = f"these {when(x)}" if x.get("show") else "these hours" if x.get("set", True) else "that"
    read = f"read {what} at {x['at']}" if x.get("at") else ""
    found = (f"went through the closure notices of the {'City' if island == 'oahu' else 'County'} and the State, and found "
             f"{'nothing else' if x.get('part') else 'none'} in force for {name}") if x.get("park") else ""
    if read and found and read_on(x) == C.READ: return f" On {C.human(C.READ)}, through web search, we {read}. We also {found}."
    return "".join(f" On {C.human(d)}, through web search, we {t}." for d, t in ((read_on(x), read), (C.READ, found)) if t)


def answer(island, p, x, name, hours):
    """'Is ... open today?', or for a show 'On which nights is ...?'"""
    tel, host, where = phone(p, x), x.get("at"), source(island, name, x)
    if x.get("show"):
        return f"By its calendar it is on {nights(p)}. Hours: {hours}.{where} The days can change, so look there again{f' or call {tel}' if tel else ''} before you go."
    if x.get("lead"): first = x["lead"]
    elif x.get("set", True): first = f"By its regular hours {name} is open {''.join(regular(p, x))}."
    elif re.search(r"daylight|sunrise", hours, re.I): first = f"OceanSafe's record has {name} open during daylight hours."
    else: first = f"OceanSafe's record gives no closing hours for {name}."
    again = (f" Look{'' if x.get('park') else ' there'} again{f' or call {tel}' if tel else ''} before you go, because a holiday, a storm or work can close it for a day." if host else
             f" A storm or work can close it for a day{f': {tel} is the number to ask' if tel else ''}.")
    return (first + (f" Hours: {hours}." if x.get("set", True) and hours and not x.get("lead") else "") + (f" {x['say']}" if x.get("say") else "") + where + again
            + (f" More on closures and how to check: {T.SITE}/{x['guide']} ." if x.get("guide") else ""))


def question(name, x):
    if not x.get("show"): return f"Is {name} open today?"
    return f"On which {when(x)} is {name}?"


def big_days(x, on):
    """what we know of the three big holidays, by name"""
    out = {}
    for k in BIG:
        v = on.get(k) or next((on[g] for g in GROUPS if g in on and k in GROUPS[g]), None) or ("open" if x.get("all_year") else None)
        v = v or next((h for d, h in on.items() if ISO.fullmatch(d) and HOLIDAYS[k][2](int(d[:4])).isoformat() == d), None)
        if v and v != "ask": out[k] = v
    return out


# The last sentence of an answer on the holidays: on the page its end is a link to the page for all four islands (scripts/holiday_page.py).
PAGE, PAGE_NAME = "/hawaii/open-on-holidays", "what is open on holidays in Hawaiʻi"
OTHERS = f"Other sights, shops and buses: {PAGE_NAME}."


def link(text_html):
    """an answer as HTML, with the name of that page as a link"""
    return text_html.replace(OTHERS, OTHERS.replace(PAGE_NAME, f'<a href="{PAGE}">{PAGE_NAME}</a>'))


def holidays(p, x, name, today):
    """(question, answer) on the holidays, or None when a place says nothing of them."""
    if x.get("off"): return f"Is {name} open on holidays?", f"{x['off']} {OTHERS}"
    on = {k: v for k, v in x.get("on", {}).items() if not ISO.fullmatch(k) or k >= today.isoformat()}
    known = big_days(x, on)
    if not known: return None
    ask = [k for k in ("christmas", "new_year") if k in known] or ["thanksgiving"]
    vals = [known[k] for k in ask]
    word = "No. " if all(v == "closed" for v in vals) else "Yes. " if "closed" not in vals else ""
    names = lambda ks: C.listed([C.human(datetime.date.fromisoformat(k)) if ISO.fullmatch(k) else HOLIDAYS[k][0] for k in ks])       # noqa: E731
    order = sorted((k for k in on if k not in GROUPS), key=lambda k: list(HOLIDAYS).index(k) if k in HOLIDAYS else 99)
    starts = {h[0][0] for h in from_monday(p.get("week")) if h}
    parts = []
    groups = [g for g in GROUPS if on.get(g) == "closed"]
    if groups: parts.append(f"it is closed on {C.listed([{'state': 'State'}.get(g, g) for g in groups])} holidays")
    shut = [k for k in order if on[k] == "closed"]
    if shut: parts.append(f"it is closed on {names(shut)}")
    same = [k for k in order if on[k] == "open"]
    if same: parts.append(f"{'' if shut else 'it is '}open for its regular hours on {names(same)}")
    head = "Its website says that it is open every day of the year." if x.get("all_year") else "By its website " + " and ".join(parts) + "." if parts else ""
    rest, done = [], []
    for k in order:
        v = on[k]
        if v in ("closed", "open", "ask") or v in done: continue
        done.append(v)
        how = {"noon": "closes at noon", "short": "closes early"}.get(v) if isinstance(v, str) else None
        if not how: how = f"closes at {clock(v[1])}" if starts == {v[0]} else f"is open from {clock(v[0])} to {clock(v[1])}"
        rest.append(f"On {names([j for j in order if on[j] == v])} it {how}.")
    if rest and not head: rest[0] = f"By its website, {rest[0][0].lower()}{rest[0][1:]}"
    if "christmas" in known and "new_year" not in known: rest.append("We found nothing there on New Year's Day.")
    return f"Is {name} open on {names(ask)}?", word + " ".join([head] * bool(head) + rest + [OTHERS])


def cost(name, price):
    free = re.fullmatch(r"Free(?: entry| to stroll)?", price)
    return (f"What does {name} cost?",
            "It is free, by OceanSafe's record." if free else f"{price}, by OceanSafe's record. Prices change, so check before you go.")


def names_it(name, lab):
    """whether the name of a place holds that of its island: Kauai Museum, Maui Ocean Center"""
    return lab.replace("ʻ", "") in name.replace("ʻ", "")


def lede(p, x, name, lab):
    """The opening sentence. The one for today goes behind it in the browser."""
    if x and x.get("show"): return f"{name} is on {lab}, on {nights(p)} by its calendar."
    if not x or x.get("lead") or x.get("set") is False: return f"{name} is on {lab}."
    days, more = regular(p, x)
    return f"{name}{'' if names_it(name, lab) else f' on {lab}'} is open {days} by its regular hours{more}."


def title(name, lab, x, price):
    """'Is ... Open Today? Maui Hours, Price and Map', as much of it as fits in the 65 characters Google shows.
    None for a page that keeps its title: one without set hours, or one whose question a guide of ours answers."""
    if not x or x.get("guide") or x.get("set") is False: return None
    bare = x.get("called") or re.sub(r"\s*\([^)]*\)", "", name)
    if x.get("show"): return first_fit([f"{bare}: Which {w}, Hours{r}" for w in (when(x).title(),) for r in (", Price and Map", " and Map", "")])
    more = ("Hours, Price and Map", "Hours and Price", "Hours") if price and not price.startswith("Free") else ("Hours and Map", "Hours")
    return first_fit([f"Is {bare} Open Today? {t}" for m in more for t in ([] if names_it(bare, lab) else [f"{lab} {m}"]) + [m]] + [f"Is {bare} Open Today?"])


def first_fit(tries):
    return next((t for t in tries if len(t) <= 65), tries[-1])


# ── for machines ────────────────────────────────────────────────────────────
def at(t):
    """10.5 as 10:30"""
    return f"{int(t) % 24:02d}:{round(t % 1 * 60):02d}"


def spec(p, x):
    """schema.org openingHoursSpecification, only where the card gives one opening and one closing time for each open day"""
    if not x or x.get("show") or x.get("lead") or x.get("set") is False or not p.get("week") or some(x) - {d for d in range(7) if d not in open_days(p)} or not exact(p): return None
    groups = {}
    for d, h in enumerate(from_monday(p["week"])):
        if h: groups.setdefault(tuple(h[0]), []).append(DAYS[d])
    return [{"@type": "OpeningHoursSpecification", "dayOfWeek": ds, "opens": at(a), "closes": at(b)} for (a, b), ds in groups.items()]


def holiday_spec(p, x, today):
    """The same for each day of the next twelve months on which the place says that it is closed or keeps other hours.
    A day that is closed anyway, or one that it says nothing clear of, is left out. Closed is 00:00 to 00:00, as Google asks for."""
    w, out = from_monday(p["week"]), []
    for d, (_, v) in special(p, x, today, today + datetime.timedelta(365)).items():
        reg = w[d.weekday()]
        if v == "noon" and reg: v = [reg[0][0], 12]
        if v == "closed" and reg: v = [0, 0]
        if isinstance(v, list): out.append({"@type": "OpeningHoursSpecification", "validFrom": d.isoformat(), "validThrough": d.isoformat(), "opens": at(v[0]), "closes": at(v[1])})
    return out


def is_free(price):
    """True, False, or None when the price does not say so in its first word"""
    return True if re.fullmatch(r"Free(?: entry| to stroll)?", price) else False if re.match(r"(?:From |About )?\$", price) else None


def facts(p, x, price, today):
    """What the structured data of a page says of its place beyond its name and where it is."""
    out, regular_week = {}, spec(p, x)
    if regular_week:
        out["openingHoursSpecification"] = regular_week
        days = holiday_spec(p, x, today)
        if days: out["specialOpeningHoursSpecification"] = days
    if is_free(price) is not None: out["isAccessibleForFree"] = is_free(price)
    if phone(p, x): out["telephone"] = phone(p, x)
    return out
