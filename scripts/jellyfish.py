#!/usr/bin/env python3
"""Box jellyfish in Hawaiʻi: the days after each full moon, the days when warnings went up, and what to do about a sting.

Everything our pages say of them is written here, once:

  scripts/build_shore_pages.py    the calendar of each island, /<island>/beaches/box-jellyfish-calendar-<island>, and its .ics file
  scripts/build_hawaii_pages.py   /hawaii/box-jellyfish-calendar, and its table file with every warning, hawaii/box-jellyfish-signs.csv
  scripts/add_jelly_faq.py        "Are there box jellyfish at <beach>?" on the pages of the beaches that a warning named
                                  (scripts/build_today_pages.py writes the same answer when it builds a page)

The days are worked out from the moon (Meeus, Astronomical Algorithms, chapter 49), the same way as in netlify/functions/mcp.mjs.
The warnings are scripts/data/jellyfish_signs.json: 61 times since 2018 that lifeguards put up signs, a county closed a beach or told
people to stay out, each with the news report or county release that says so. No agency keeps such a list, so they were found by web
search. To add one, put it in the file with its first day, move `read` when the search was a new look at everything, and run the
builders above.

What the words keep to:
- A day on the calendar is a pattern, not a forecast and not a sighting. A day that is not on it is never called free of them.
- An island without a report gets "we found none", and that this proves nothing.
- First aid says what the University of Hawaiʻi found for the sting of Hawaiʻi's own box jellyfish and what Honolulu's lifeguards do:
  vinegar, tweezers, heat, never scraping, never ice. Until Dec 28 2026 our four calendars said to scrape with a card, which those tests
  found makes the sting worse, and our own video already said the opposite. How long, how hot and whether to rinse with seawater is left
  out, because the sources differ: the American Red Cross names other minutes than the university, and prefers seawater.
- A study read through web search is not called read.

After a change here or in the list: python3 scripts/build_shore_pages.py, python3 scripts/build_hawaii_pages.py --only=box-jellyfish-calendar,
python3 scripts/add_jelly_faq.py, python3 scripts/live_map.py, python3 scripts/build_page_cards.py --no-draw, then python3 scripts/test_jelly_pages.py.
The daily job runs the first three, because the next days change with the date.
"""
import collections
import csv
import datetime
import functools
import html
import io
import json
import math
import pathlib

ROOT = pathlib.Path(__file__).resolve().parent.parent
SITE = "https://oceansafety.app"
DATA = json.loads((ROOT / "scripts/data/jellyfish_signs.json").read_text(encoding="utf-8"))
READ = datetime.date.fromisoformat(DATA["read"])
FILE = "hawaii/box-jellyfish-signs.csv"
PAGE = "/hawaii/box-jellyfish-calendar"
FIRST, OFTEN, LAST = 8, 10, 12          # days after a full moon: the first of a window, the last on which they come most often, the last
SHOWN = 16                              # rows of the table of warnings on an island's page; the file has them all
LABEL = {"kauai": "Kauaʻi", "maui": "Maui", "oahu": "Oʻahu", "hawaii": "Hawaiʻi Island"}
# How a sentence names the sides of an island where they come in (JELLY_SIDES in scripts/build_shore_pages.py).
SIDE = {"South Shore": "the South Shore", "West Side": "the West Side", "Leeward": "the Leeward side", "Kohala": "the Kohala Coast"}

AQUARIUM = "https://www.waikikiaquarium.org/interact/box-jellyfish-calendar/"
STATE = "https://oceansafety.hawaii.gov/understanding-beach-warning-signs/"
COUNTS = "https://journals.plos.org/plosone/article?id=10.1371/journal.pone.0077039"
WORSE = "https://www.hawaii.edu/news/2017/03/20/uh-researchers-current-jellyfish-sting-recommendations-can-worsen-stings/"
HEAT = "https://www.hawaii.edu/news/2016/01/19/new-experiments-determine-effective-treatments-for-box-jelly-stings/"
GUARDS = "https://www.khon2.com/local-news/box-jellyfish-advisory-disrupts-waikiki-beachgoers/"
e = html.escape


# ── full moons, Meeus chapter 49, the same as netlify/functions/mcp.mjs ─────
def full_moon(k):
    t = k / 1236.85
    r = math.pi / 180
    E = 1 - 0.002516 * t - 0.0000074 * t * t
    M = (2.5534 + 29.1053567 * k - 0.0000014 * t * t) * r
    Mp = (201.5643 + 385.81693528 * k + 0.0107582 * t * t) * r
    F = (160.7108 + 390.67050284 * k - 0.0016118 * t * t) * r
    Om = (124.7746 - 1.56375588 * k + 0.0020672 * t * t) * r
    s = math.sin
    jde = (2451550.09766 + 29.530588861 * k + 0.00015437 * t * t
           - 0.40614 * s(Mp) + 0.17302 * E * s(M) + 0.01614 * s(2 * Mp) + 0.01043 * s(2 * F)
           + 0.00734 * E * s(Mp - M) - 0.00515 * E * s(Mp + M) + 0.00209 * E * E * s(2 * M)
           - 0.00111 * s(Mp - 2 * F) - 0.00057 * s(Mp + 2 * F) + 0.00056 * E * s(2 * Mp + M)
           - 0.00042 * s(3 * Mp) + 0.00042 * E * s(M + 2 * F) + 0.00038 * E * s(M - 2 * F)
           - 0.00024 * E * s(2 * Mp - M) - 0.00017 * s(Om))
    utc = datetime.datetime(1970, 1, 1) + datetime.timedelta(days=jde - 2440587.5, seconds=-72)
    return (utc - datetime.timedelta(hours=10)).date()          # Hawaiʻi time


def moon_no(day):
    """the k of the last new moon on or before a day, to the day; a full moon sits at k + 0.5"""
    return math.floor((day - datetime.date(2000, 1, 6)).days / 29.530588861)


def windows(start, months=12):
    """the full moons of the windows from a day on (the one that is running included) for a year"""
    d0 = datetime.date.fromisoformat(start)
    k = moon_no(d0) - 1.5
    out = []
    while True:
        m = full_moon(k)
        k += 1
        if m + days(LAST) < d0:
            continue
        if m > d0 + days(30.5 * months):
            return out
        out.append(m)


def moon_before(day):
    """the full moon on or before a day"""
    k = moon_no(day) + 1.5
    while full_moon(k) > day:
        k -= 1
    return full_moon(k)


# ── words for days ──────────────────────────────────────────────────────────
def days(n):
    return datetime.timedelta(days=n)


def fmt(d):
    return f"{d.strftime('%a')} {d.strftime('%b')} {d.day}"


def human(d):
    return f"{d.strftime('%B')} {d.day}, {d.year}"


def listed(names):
    return names[0] if len(names) == 1 else ", ".join(names[:-1]) + " and " + names[-1]


def stretch(a, z):
    """December 31, 2026 to January 4, 2027; January 30 to February 3, 2027; June 26 to 30, 2027"""
    if a.year != z.year:
        return f"{human(a)} to {human(z)}"
    return f"{a.strftime('%B')} {a.day} to {z.day if a.month == z.month else z.strftime('%B') + ' ' + str(z.day)}, {z.year}"


def span(moons):
    """The year or years a calendar is named for: the one its first window ends in, and the next one too once three windows end in it."""
    ends = [(m + days(LAST)).year for m in moons]
    return f"{ends[0]} and {ends[0] + 1}" if ends.count(ends[0] + 1) > 2 else f"{ends[0]}"


def when(moons, today):
    """the window that is running, or the next one"""
    a, z = moons[0] + days(FIRST), moons[0] + days(LAST)
    return f"Those days are now: {stretch(a, z)}" if a <= today else f"The next days to expect them are {stretch(a, z)}"


def describe(place, moons, today, *tails):
    """The search description: 160 characters, so it ends with the first of `tails` that fits."""
    a, z = moons[0] + days(FIRST), moons[0] + days(LAST)
    say = (f"Box jellyfish days {place}, {span(moons)}: 8 to 12 days after each full moon. "
           + (f"Now: to {z:%b} {z.day}. " if a <= today else f"Next: {a:%b} {a.day} to {z:%b} {z.day}. "))
    return say + next((t for t in tails if len(say + t) <= 160), tails[-1])


def table(moons):
    """The windows as a table. A day of another year than the first one in the title names its year."""
    year = (moons[0] + days(LAST)).year
    day = lambda d: fmt(d) + (f", {d.year}" if d.year != year else "")                                                       # noqa: E731
    return ('<table class="rd"><tr><th>Full moon</th><th>Most often</th><th>Can come</th></tr>'
            + "".join(f"<tr><td>{day(m)}</td><td>{day(m + days(FIRST))} to {day(m + days(OFTEN))}</td>"
                      f"<td>{day(m + days(FIRST))} to {day(m + days(LAST))}</td></tr>" for m in moons) + "</table>")


def sides(names):
    """the sides of an island in a sentence"""
    return listed([SIDE.get(s, s) for s in names])


# ── the warnings ────────────────────────────────────────────────────────────
@functools.lru_cache(maxsize=None)
def warnings(island):
    """the warnings of an island, the newest first, each with its day, its full moon and the days between the two"""
    out = []
    for r in DATA["signs"][island]:
        day = datetime.date.fromisoformat(r["day"])
        moon = moon_before(day)
        out.append({**r, "day": day, "moon": moon, "after": (day - moon).days, "closed": r.get("closed", []), "also": r.get("also", "")})
    return sorted(out, key=lambda r: r["day"], reverse=True)


def in_time(rows):
    return [r for r in rows if FIRST <= r["after"] <= LAST]


def spread(rows):
    """8 to 11 days after a full moon"""
    n = sorted(r["after"] for r in rows)
    return (f"{n[0]}" if n[0] == n[-1] else f"{n[0]} {'or' if n[-1] - n[0] == 1 else 'to'} {n[-1]}") + " days after a full moon"


def how_many(rows, of=""):
    """All 16; Both; 43 of them, or 43 of the 44: how many of some warnings came in the window"""
    n, on = len(rows), len(in_time(rows))
    return f"{on} of {of or 'them'}" if on < n else "Both" if n == 2 else f"All {n}"


def where(r):
    """the places of one warning, as a row of the table names them"""
    return ", ".join(a + (" (closed)" if a in r["closed"] else "") for a in r["at"])


def said(island):
    """what the warnings of an island show, in two or three sentences"""
    rows, label = warnings(island), LABEL[island]
    look = "We searched news reports and county releases"
    if not rows:
        return (f"{look} from 2018 on and found no warning for box jellyfish on {label}. That is no proof that there were none: "
                "a sign can go up without a news report.")
    if len(rows) == 1:
        r = rows[0]
        return (f"{look} from 2018 on and found one warning for box jellyfish on {label}: on {human(r['day'])}, {r['after']} days after the full moon, "
                f"at {listed(r['at'])}. That is no proof that there were no others: a sign can go up without a news report.")
    n, on = len(rows), in_time(rows)
    by = collections.Counter(r["after"] for r in on)
    late = "".join(f" The other one was at {listed(r['at'])} on {human(r['day'])}, {r['after']} days after." if len(rows) - len(on) == 1
                   else f" One was at {listed(r['at'])} on {human(r['day'])}, {r['after']} days after." for r in rows if r not in on)
    return (f"{look} and found {n} times since {rows[-1]['day']:%B %Y} that a warning for box jellyfish went up on {label}. "
            f"{how_many(rows)} came {spread(on)}: "
            + listed([f"{by[k]} on day {k}" for k in sorted(by)]) + f".{late}")


def short(island):
    """the same in one sentence, for the opening lines and the search description. '' where there are too few to say so."""
    rows, label = warnings(island), LABEL[island]
    if len(rows) < 2:
        return ""
    of = f"the {len(rows)} warnings we found on {label} since {rows[-1]['day'].year}"
    return (f"All {of[4:]}" if len(in_time(rows)) == len(rows) else how_many(rows, of)) + f" came {spread(in_time(rows))}."


def places(island):
    """On Oʻahu the warnings we found since 2018 name Waikīkī 40 times, Ala Moana 22 times ... '' without a report."""
    rows, on = warnings(island), f"On {LABEL[island]} the"
    if not rows:
        return ""
    if len(rows) == 1:
        return f"{on} one warning we found was at {listed(rows[0]['at'])}, on {human(rows[0]['day'])}."
    n = collections.Counter(a for r in rows for a in r["at"] if a in DATA["places"][island])
    more = [f"{a} {'twice' if k == 2 else f'{k} times'}" for a, k in n.most_common() if k > 1]
    once = [a for a, k in n.most_common() if k == 1]
    if once:
        more.append(f"{listed(once)} once" + (" each" if len(once) > 1 else ""))
    return f"{on} warnings we found since {rows[-1]['day'].year} name " + (more[0] if len(more) == 1 else ", ".join(more[:-1]) + " and " + more[-1]) + "."


def warnings_block(island):
    """the section of an island's calendar with the days on which warnings went up"""
    rows, label = warnings(island), LABEL[island]
    out = f'<div class="grp"><h2>Days when warnings went up on {e(label)}</h2><p>{e(said(island))}</p>'
    if len(rows) > 1:
        out += ('<table class="rd"><tr><th>First day</th><th>Where</th><th>Days after the full moon</th></tr>'
                + "".join(f'<tr><td><a href="{e(r["url"])}" rel="noopener">{fmt(r["day"])}, {r["day"].year}</a></td><td>{e(where(r))}</td><td>{r["after"]}</td></tr>'
                          for r in rows[:SHOWN]) + "</table>")
    link = f'<a href="{PAGE}">All four islands, with every warning as a table file</a>'
    if not rows:
        return out + f'<p class="note">Searched on {human(READ)}. {link}.</p></div>'
    if len(rows) == 1:
        r = rows[0]
        return out + (f'<p class="note">Found by web search on {human(READ)}: <a href="{e(r["url"])}" rel="noopener">the report</a>'
                      + (f' and <a href="{e(r["also"])}" rel="noopener">a second one</a>' if r["also"] else "") + f". {link}.</p></div>")
    return out + ('<p class="note">Each day links to its report. ' + (f"These are the latest {SHOWN}. " if len(rows) > SHOWN else "")
                  + f"We found them by web search on {human(READ)}, and the list is not complete: a sign can go up without a news report. {link}.</p></div>")


def by_day_table():
    """the statewide table: how many warnings came on which day after the full moon, by island"""
    keys = sorted((k for k in LABEL if warnings(k)), key=lambda k: -len(warnings(k)))
    n = {k: collections.Counter(r["after"] for r in warnings(k)) for k in keys}
    trs = "".join(f"<tr><td>Day {d}</td>" + "".join(f"<td>{n[k][d]}</td>" for k in keys) + f"<td>{sum(n[k][d] for k in keys)}</td></tr>"
                  for d in sorted(set().union(*n.values())))
    return ('<table class="rd"><tr><th>After the full moon</th>' + "".join(f"<th>{e(LABEL[k])}</th>" for k in keys) + f"<th>All</th></tr>{trs}"
            "<tr><td>Warnings</td>" + "".join(f"<td>{len(warnings(k))}</td>" for k in keys) + f"<td>{sum(len(warnings(k)) for k in keys)}</td></tr></table>")


def every():
    """every warning of the four islands, the newest first"""
    return sorted(((k, r) for k in LABEL for r in warnings(k)), key=lambda x: (x[1]["day"], x[0]), reverse=True)


def table_file():
    out = io.StringIO()
    w = csv.writer(out, lineterminator="\n")
    w.writerow(["first_day", "island", "where", "closed", "full_moon", "days_after_full_moon", "source", "second_source"])
    for k, r in every():
        w.writerow([r["day"], LABEL[k], "; ".join(r["at"]), "; ".join(r["closed"]), r["moon"], r["after"], r["url"], r["also"]])
    return out.getvalue()


def dataset(today):
    """the table file for search engines (schema.org Dataset)"""
    rows = [r for _, r in every()]
    return {"@type": "Dataset", "name": "Days when warnings for box jellyfish went up in Hawaiʻi",
            "description": (f"{len(rows)} times since {rows[-1]['day'].year} that a sign for box jellyfish went up at a beach in Hawaiʻi, a beach was closed for them or people "
                            "were told to stay out: the first day, the island, the beaches, the full moon before it, the days between the two, and the news report or "
                            "county release that says so."),
            "url": SITE + PAGE, "isAccessibleForFree": True, "creator": {"@type": "Organization", "name": "OceanSafe", "url": SITE + "/"}, "dateModified": today,
            "temporalCoverage": f"{rows[-1]['day']}/{rows[0]['day']}", "spatialCoverage": {"@type": "Place", "name": "Hawaiʻi"},
            "measurementTechnique": "Read in news reports and county releases found by web search. The full moon is worked out in Hawaiʻi time.",
            "variableMeasured": [{"@type": "PropertyValue", "name": "Days between the full moon and the warning", "unitText": "days"}],
            "distribution": [{"@type": "DataDownload", "encodingFormat": "text/csv", "contentUrl": f"{SITE}/{FILE}"}]}


# ── first aid, season, time of day ──────────────────────────────────────────
HELP = ("Call 911 for trouble breathing, chest pain or a sting over a big area of skin. Get medical help at once for muscle cramps or spasms, "
        "or for pain that does not stop.")
STUNG = ("What do I do if a box jellyfish stings me?",
         "Get out of the water and tell a lifeguard. Rinse the sting with vinegar, lift off any tentacle that is left with tweezers, then use heat: a hot pack, "
         "or hot water that does not burn the skin. Do not scrape the skin and do not put ice on it: in tests at the University of Hawaiʻi both made the sting of "
         f"Hawaiʻi's box jellyfish worse. {HELP}")
SEASON = ("Is there a box jellyfish season in Hawaiʻi?",
          "None that the counts show. University of Hawaiʻi researchers counted the box jellyfish on the beach at Waikīkī after 173 full moons in a row, from 1998 to "
          "2011, and found no season in the numbers. How many come does change a lot: from 5 to 2,365 after one full moon. So any month can bring them, on the days "
          "after its full moon.")
HOUR = ("What time of day do box jellyfish come?",
        "At Waikīkī, University of Hawaiʻi researchers found them coming to the beach in the early morning, while the tide was going out. That does not clear the "
        "rest of the day: the Waikīkī Aquarium says that its dates are estimates and that jellyfish may be there on any day.")


def first_aid_block():
    return ('<div class="grp"><h2>If a box jellyfish stings you</h2><ul class="list">'
            "<li>Get out of the water and tell a lifeguard.</li>"
            "<li>Rinse the sting with vinegar. It keeps the stinging cells that are left on the skin from firing.</li>"
            "<li>Lift off any tentacle that is left with tweezers. Do not scrape it off with a card.</li>"
            "<li>Then use heat: a hot pack, or hot water that does not burn the skin. No ice.</li>"
            f"<li>{e(HELP)}</li></ul>"
            '<p class="note">University of Hawaiʻi researchers tested this on the sting of Hawaiʻi\'s own box jellyfish: '
            f'<a href="{WORSE}" rel="noopener">scraping and ice made it worse</a>, and <a href="{HEAT}" rel="noopener">heat made the venom weaker</a>. '
            f'Honolulu\'s lifeguards <a href="{GUARDS}" rel="noopener">treat stings with vinegar and hot packs</a>. '
            "A jellyfish that lies on the sand can still sting.</p></div>")


def today_qa(island, moons, today):
    """Nobody we know of lists the signs as they go up, and people ask for today's."""
    rows, label = warnings(island), LABEL[island]
    last = (f"The last warning on {label} that we found in the news is from {human(rows[0]['day'])}, at {listed(rows[0]['at'])} (searched on {human(READ)})." if rows
            else f"We found no warning on {label} in the news from 2018 on (searched on {human(READ)}).")
    return (f"Is there a box jellyfish warning on {label} today?",
            f"We know of no live list of these warnings. Lifeguards put up signs at the beach, so look for them and ask at the tower. {when(moons, today)}. {last}")


def sources():
    """the lines under "Where this comes from" that every calendar shares"""
    return (f'<li>The 8 to 12 day pattern: the <a href="{AQUARIUM}" rel="noopener">Waikīkī Aquarium</a> marks days 8, 9 and 10 after the full moon as high and days 7 and 11 as '
            f'low. The State\'s <a href="{STATE}" rel="noopener">Hawaiʻi Ocean Safety</a> site says 9 to 10 days, on south and leeward shores.</li>'
            f'<li>The counts at Waikīkī: <a href="{COUNTS}" rel="noopener">a study in PLoS ONE, 2013</a>.</li>'
            f"<li>We looked these up by web search on {human(READ)}.</li>")


# ── "Are there box jellyfish at <beach>?" on the page of a beach ────────────
STARTS = "Are there box jellyfish at "


def page(island):
    key = "big-island" if island == "hawaii" else island
    return f"/{key}/beaches/box-jellyfish-calendar-{key}"


def more(island):
    return f" All the dates, and what to do about a sting: {LABEL[island]} box jellyfish calendar."


def link(text_html):
    """an answer as HTML, with the name of the calendar as a link"""
    for k, label in LABEL.items():
        text_html = text_html.replace(more(k), f' All the dates, and what to do about a sting: <a href="{page(k)}">{label} box jellyfish calendar</a>.')
    return text_html


def answer(b, name, island, today):
    """(question, answer) for a beach that a warning named, else None. A park that is closed gets none."""
    place = next((p for p, ids in DATA["places"][island].items() if b["id"] in ids), None)
    if not place or b.get("park_closed"):
        return None
    rows = [r for r in warnings(island) if place in r["at"]]
    on, n = in_time(rows), len(rows)
    if n == 1:
        found = f"We found one report of a warning for them at {place}, from {human(rows[0]['day'])}, {rows[0]['after']} days after a full moon."
    else:
        found = f"We found {n} reports of warnings for them at {place} since {rows[-1]['day']:%B %Y}, the last from {human(rows[0]['day'])}. "
        off = [r["after"] for r in rows if r not in on]
        found += (f"{how_many(rows)} came {spread(on)}"
                  + (f", the other {'one' if len(off) == 1 else f'{len(off)}'} {listed([str(x) for x in sorted(off)])} days after." if off else "."))
    shut = sorted(r["day"] for r in rows if place in r["closed"])
    if shut:
        found += f" {place} was closed for them on {listed([human(d) for d in shut])}."
    return (f"{STARTS}{name}?",
            f"They can come on any day, most often 8 to 12 days after a full moon. {when(windows(str(today)), today)}. {found} "
            f"Look for signs at the beach and ask the lifeguard.{more(island)}")
