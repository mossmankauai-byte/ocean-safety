#!/usr/bin/env python3
"""What is closed by the sea: the words of the four pages /hawaii/beach-closures-<island>, and of "Is <beach> open today?" on every beach page.

People ask Google "kauai beach closures today" and "are beaches open today", and no page answers with today's facts. The counties and
the State publish closures on pages of their own and give no feed, so the lists are read by hand: scripts/data/closures.json holds each
place with who says so and on which day it was read. A beach of ours takes its words from OPEN_NOTES (scripts/build_today_pages.py), so
that its own page and this one say the same.

Four parts of a page go by the day, because a park shuts on certain weekdays and a line can have a last day: the short answer (closed),
the closed parks one by one (parks), the places with set days (days) and the beaches on no list (others). Each stands between marks that
name the day it was written for. scripts/build_hawaii_pages.py writes the pages, and the daily job (closures_now in
scripts/prerender_conditions.py) writes those parts again each morning, together with the surf alerts of the island (alertsNow in
scripts/page_alert.inc.js) and the State's water advisories (scripts/water_now.inc.js), which the browser reads once more when the page
is opened.

"Is <beach> open today?" on the page of a beach (open_today) is answered from the same list: scripts/add_open_today_faq.py writes it, by hand
and in the daily job, because it follows the calendar too.

"Open" is never said of a beach that is on no list: only that we found it on none, and on which day.
Checks: python3 scripts/test_closures.py and python3 scripts/test_open_notes.py
"""
import datetime
import json
import pathlib
import re
import sys

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
import build_today_pages as T  # noqa: E402

ROOT, e = pathlib.Path(__file__).resolve().parents[1], T.e
DATA = json.loads((ROOT / "scripts/data/closures.json").read_text(encoding="utf-8"))
READ = datetime.date.fromisoformat(DATA["read"])
RECS = {(b["island"], b["id"]): b for b in json.loads((ROOT / "netlify/functions/data/beaches.json").read_text(encoding="utf-8"))["beaches"]}
SLUG = {k: f"beach-closures-{'big-island' if k == 'hawaii' else k}" for k in DATA["islands"]}
PAGES = {f"hawaii/{s}.html": k for k, s in SLUG.items()}
PART_RE = re.compile(r"<!-- (closed|parks|days|others):(\d{4}-\d\d-\d\d) -->(.*?)<!-- /\1 -->", re.S)
HEADS = {"closed": "closed", "unsure": "not confirmed open", "part": "open in part", "away": "people are asked to stay away"}
ISLAND = {i: k for k, i in RECS}                                    # the ids of our beaches do not repeat from island to island
LABEL = {b["island_name"]: k for (k, _), b in RECS.items()}


def human(d):
    return f"{d:%B} {d.day}, {d.year}"


def listed(names):
    return names[0] if len(names) == 1 else ", ".join(names[:-1]) + " and " + names[-1]


def out(url, text):
    return f'<a href="{e(url)}" rel="noopener">{e(text)}</a>'


def host(url):
    return re.sub(r"^https?://(www\.)?([^/]+).*", r"\2", url)


def ids(x):
    return x.get("ids") or ([x["id"]] if "id" in x else [])


def holds(x, day):
    """whether an entry still counts on that day"""
    return day.isoformat() <= x.get("until", "9999")


def bare(s):
    return re.sub(r"\s*\([^)]*\)", "", s)


def name(k, x):
    """the name without what stands in brackets, except where two beaches of the island would read the same"""
    full = x.get("name") or RECS[k, x["id"]]["name"]
    return full if "name" in x or sum(bare(b["name"]) == bare(full) for (isl, _), b in RECS.items() if isl == k) > 1 else bare(full)


def linked(k, x):
    """the name, as a link to our page of the beach where we have one"""
    return f'<a href="{RECS[k, x["id"]]["page"].replace(T.SITE, "")}">{e(name(k, x))}</a>' if "id" in x else e(name(k, x))


def words(x, day):
    """what is said of a place on that day: its own text, or the opening line of its beach page. The one lane road is said once, by itself"""
    return x.get("text") or " ".join(t for t, last in T.note_lines(T.OPEN_NOTES[x["id"]]) if day.isoformat() <= (last or "9999") and t != T.ONE_LANE[0])


def shut_on(x, day):
    """whether a place is closed on that day by its own schedule"""
    r = x.get("shut", {})
    return (day.weekday() in r.get("weekdays", ()) or f"{day:%m-%d}" in r.get("dates", ())
            or r.get("nth") == [day.weekday(), (day.day + 6) // 7])


def next_shut(x, day):
    """the next day, from that day on, on which a closing of the month comes back"""
    return next(d for d in (day + datetime.timedelta(n) for n in range(62)) if shut_on(x, d))


def coming(x, day):
    """for a place with a schedule of its own: the next closing of the month, or whether that day is one of its open days. '' without one"""
    r = x.get("shut", {})
    if "nth" in r:
        d = next_shut(x, day)
        return f"The next one is {'today, ' if d == day else ''}{d:%A}, {human(d)}."
    if not r:
        return ""
    if not shut_on(x, day):
        return f"{day:%A}, {human(day)} is an open day."
    d = next(d for d in (day + datetime.timedelta(n) for n in range(1, 62)) if not shut_on(x, d))
    return f"{day:%A}, {human(day)} is a closed day, and the next open one is {d:%A}, {human(d)}."


def now_on(k, day):
    """the entries that count on that day, as (parks, days)"""
    isl = DATA["islands"][k]
    return [x for x in isl["parks"] if holds(x, day)], [x for x in isl["days"] if holds(x, day)]


def named(k, day):
    """our beaches that the short answer names on that day"""
    parks, days = now_on(k, day)
    return {i for x in parks + [x for x in days if x.get("say")] for i in ids(x)}


def on_none(k, day):
    """the other ones: they are on no list of closures we found"""
    said = named(k, day)
    return [b for (isl, i), b in RECS.items() if isl == k and i not in said]


# ── the four parts that go by the day ───────────────────────────────────────
def closed(k, day):
    """The short answer. A line for each kind, the places by name, and how many of our beaches are on no list."""
    parks, days = now_on(k, day)
    some = lambda l: listed([linked(k, x) + (f" ({e(x['say'])})" if x.get("say") else "") for x in l])                       # noqa: E731
    gone, unsure, part, away = ([x for x in parks if x["k"] == kind] for kind in HEADS)
    today, other = ([x for x in days if x.get("say") and shut_on(x, day) == shut] for shut in (True, False))
    rows = [("Closed until further notice", some(gone) if gone else "no beach park on the lists we read")]
    if today:
        rows.append((f"Closed on {day:%A}, {human(day)} by {'their' if len(today) > 1 else 'its'} own schedule", some(today)))
    if unsure:
        rows.append((f"Closed earlier, and we found no word that {'they' if len(unsure) > 1 else 'it'} opened again", some(unsure)))
    if away:
        rows.append(("People are asked to stay away", some(away)))
    if other:
        rows.append(("Open with set days, set hours or a reservation", some(other)))
    if part:
        rows.append(("Open in part", some(part)))
    rows.append((f"On no list of closures we found on {human(READ)}", f'<a href="#others">the other {len(on_none(k, day))} beaches on our map</a>'))
    return '<ul class="list">' + "".join(f"<li><strong>{e(a)}:</strong> {b}.</li>" for a, b in rows) + "</ul>"


def item(k, x, head, text):
    more = f' More: <a href="{x["more"][0]}">{e(x["more"][1])}</a>' if x.get("more") else ""
    if x.get("ids"):                 # several beaches under one name
        more += f" The beaches: {listed([linked(k, {'id': i}) for i in x['ids']])}."
    return f'<li><strong>{linked(k, x)}{head}</strong> {e(text)} Source: {out(x["url"], x["label"])}.{more}</li>'


def group(title, rows):
    return f'<div class="grp"><h2>{e(title)}</h2><ul class="list">{rows}</ul></div>' if rows else ""


def parks(k, day):
    """The closed parks one by one, in the words of the agencies, each with its source."""
    head = lambda x: f": {HEADS[x['k']]}{' ' + x['say'] if x['k'] == 'away' and x.get('say') else ''}."                         # noqa: E731
    return group("Closed or not confirmed open, and who says so", "".join(item(k, x, head(x), words(x, day)) for x in now_on(k, day)[0]))


def days(k, day):
    """The places that are open with set days, a gate or a reservation, and the road that slows the way to some of them."""
    rows = ""
    for x in now_on(k, day)[1]:
        rows += item(k, x, ".", " ".join([words(x, day), coming(x, day) if "nth" in x.get("shut", {}) else ""]).strip())
    behind = DATA["islands"][k].get("road")
    lane, last = T.ONE_LANE
    if behind and day.isoformat() <= last:
        rows += (f"<li><strong>The road past Hanalei.</strong> "
                 f"{e(lane.replace('to get here', 'to get to ' + listed([name(k, {'id': i}) for i in behind])))}</li>")
    return group("Open, with set days, set hours or a reservation", rows)


def others(k, day):
    """Every other beach on our map, by side of the island."""
    by = {}
    for b in on_none(k, day):
        by.setdefault(b["side"], []).append(linked(k, {"id": b["id"]}))
    rows = "".join(f"<li><strong>{e(side)}:</strong> {', '.join(l)}.</li>" for side, l in by.items())
    return (f'<div class="grp" id="others"><h2>The other {sum(map(len, by.values()))} beaches on our map</h2>'
            f'<p class="note">We found none of these on a list of closures on {human(READ)}. That says nothing about the water today, and a lifeguard can close a beach at any hour. '
            f'Each page has its lifeguard hours, its hazards and the waves right now.</p><ul class="list">{rows}</ul></div>')


PARTS = {"closed": closed, "parks": parks, "days": days, "others": others}


def written(which, k, day, old=""):
    """One part between its marks. old, a page that has it: a part whose words are the same keeps the day it was written for, so that a page
    does not change for a new day alone."""
    text = PARTS[which](k, day)
    for m in PART_RE.finditer(old):
        if m[1] == which and m[3] == text:
            return m[0]
    return f"<!-- {which}:{day.isoformat()} -->{text}<!-- /{which} -->"


def for_day(h, k, day):
    """A page of these with its four parts as they stand on that day."""
    return PART_RE.sub(lambda m: written(m[1], k, day, m[0]), h)


# ── "Is <beach> open today?" on the page of a beach ─────────────────────────
ON_THE_WAY = {T.ONE_LANE[0], T.OPEN_NOTES["lumahai"][0]}            # the one lane road slows the way there and closes nothing, so it is said last


def open_today(bid, beach, agency, day):
    """The question and its answer. What speaks of a closing comes first: what an agency says of this place, its own schedule, and that the notices
    held none for it on the day we went through them. No beach is called open. The reader gets the day, who to ask and the page with every closure."""
    k = ISLAND[bid]
    parks, days = now_on(k, day)
    x = next((x for x in parks + days if bid in ids(x)), {})
    lines = [text for text, last in T.note_lines(T.OPEN_NOTES.get(bid) or []) if day.isoformat() <= (last or "9999")]
    says = [s for s in lines if s not in ON_THE_WAY] or ([x["text"]] if "text" in x else [])
    none = "" if x in parks else (f"On {human(READ)} we went through the closure notices of the {'City' if k == 'oahu' else 'County'} and the State, by web search, and found "
                                  f"{'nothing else' if x.get('shut') or x.get('until') else 'none'} in force for {beach}.")
    top = "today's wave height, wind and any National Weather Service alerts are at the top of this page"
    signs = lambda who: f"Read the signs when you arrive,{who} and check {agency} for notices."                                # noqa: E731
    if x.get("k") in ("closed", "unsure", "away"):
        rest = f"{top[0].upper()}{top[1:]}{'' if x['k'] == 'away' else ', and they say nothing about a gate'}. {signs('')}"
    else:
        rest = (f"None of this is a verdict on the water: {top}. Lifeguards can post signs or close a beach at any hour, for high surf, strong currents, a shark or "
                f"brown water, and we found no agency with a live feed of that. {signs(' ask a lifeguard if one is on duty,')}")
    label = RECS[k, bid]["island_name"]
    return (f"Is {beach} open today?",
            " ".join(s for s in (*says, coming(x, day), none, DATA["islands"][k].get("own", {}).get(bid, ""), *(s for s in lines if s in ON_THE_WAY), rest,
                                 f"Every closure we found: {label} beach closures today.") if s))


def short(bid, beach, day):
    """The same answer in a few words, for the box under the title of a beach page: what an agency says of the place, whole, because a
    warning often stands last (or the entry's own `short`), or that we found no notice for it on the day we looked. An entry that has run out since that day is
    named as one for earlier days: it was on the lists then. Then what that does not say, and the page with every closure. No day of a schedule is
    named: Google shows its copy of a page for a week. '' for a park whose record says it is closed, because the box opens with that already."""
    k = ISLAND[bid]
    parks, days = now_on(k, day)
    x = next((x for x in parks + days if bid in ids(x)), {})
    if x.get("k") == "closed":
        return ""
    lines = [text for text, last in T.note_lines(T.OPEN_NOTES.get(bid) or []) if day.isoformat() <= (last or "9999")]
    says = " ".join([s for s in lines if s not in ON_THE_WAY] or ([x["text"]] if "text" in x else []))
    ran_out = lambda last: bool(last) and DATA["read"] <= last < day.isoformat()                                                 # noqa: E731
    before = (any(bid in ids(x) and ran_out(x.get("until")) for l in ("parks", "days") for x in DATA["islands"][k][l])
              or any(ran_out(last) and text not in ON_THE_WAY for text, last in T.note_lines(T.OPEN_NOTES.get(bid) or [])))
    if says:
        what = x.get("short") or says
    else:
        what = (f"We found no {'City' if k == 'oahu' else 'County'} or State closure notice in force for {beach} when we looked on {human(READ)}{', apart from one for earlier days' if before else ''}."
                + "".join(f" {s}" for s in [DATA["islands"][k].get("own", {}).get(bid)] if s))
    water = "" if x.get("k") in ("unsure", "away") else "That says nothing about the water today, and a lifeguard can close a beach at any hour. "
    return f"Closures: {what} {water}Every closure we found: {RECS[k, bid]['island_name']} beach closures today."


def link(text_html):
    """that answer as HTML, with the page of all closures as a link"""
    return re.sub(rf"(?<=Every closure we found: )(({'|'.join(LABEL)}) beach closures today)(?=\.)",
                  lambda m: f'<a href="/hawaii/{SLUG[LABEL[m[2]]]}">{m[1]}</a>', text_html)
