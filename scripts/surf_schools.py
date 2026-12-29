#!/usr/bin/env python3
"""The words for the surf schools: which of them teach at which beach, for how much, from what age, and what a beginner asks.

The facts are scripts/data/surf_schools.json, read at each school's own website through web search on the day in `read`. This file
holds how they are said, once, for every page that says it:

  scripts/build_best_pages.py      /<island>/best/<island>-beginner-surf-beaches on all four islands
  scripts/build_hawaii_pages.py    /hawaii/beginner-surf-beaches, the four islands side by side
  this file, run by itself         netlify/functions/data/surf_lessons.json, for what ChatGPT and Claude get from netlify/functions/mcp.mjs:
                                   the line of each beach where people learn, and of each break that is not for a first lesson

What the words keep to:
- A price, an age or a rule is what the school's own website lists, with the day we read it. Where it lists none, the page says "Not listed".
- Every number in a sentence is worked out from the file: the range of prices, the youngest age, how many schools there are.
- The schools stand in alphabetical order within a part of the island. It is no ranking, and OceanSafe earns nothing from the links.
- Nobody is said to hold a permit. A State or County rule is told as a rule, with its day.
- A beach where people learn is not called a good or an easy one to get in at. The row gives the lifeguard, the hazard and the waves.
- The height of the waves comes from scripts/wave_months.py and stands for the open water half a mile out.

To change a school: read its website again, change its line, then run scripts/surf_schools.py (this file), scripts/build_best_pages.py,
scripts/build_hawaii_pages.py --only=beginner-surf-beaches, scripts/live_map.py and scripts/test_surf_schools.py. The check fails 400 days
after `read`: then go through all of them again, and look for closed ones (the name with yelp.com as the only site).

    python3 scripts/surf_schools.py            # write the file for the connector
    python3 scripts/surf_schools.py --check    # report only, exit 1 if it would change
"""
import datetime
import functools
import html
import json
import pathlib
import sys

import wave_months as W

ROOT = pathlib.Path(__file__).resolve().parent.parent
FILE = ROOT / "scripts/data/surf_schools.json"
SAID = ROOT / "netlify/functions/data/surf_lessons.json"
ISLANDS = ("kauai", "oahu", "maui", "hawaii")        # the app's names, in the order of the statewide page
PLACE = {"kauai": "Kauaʻi", "oahu": "Oʻahu", "maui": "Maui", "hawaii": "the Big Island"}
e = html.escape

# Where the prices of an island part, as (how a sentence names the place, the areas of the table that belong to it).
PARTS = {
    "kauai": (("at Poʻipū and Kalapakī", ("Poʻipū", "Kalapakī Beach, Līhuʻe")), ("in Hanalei", ("Hanalei",))),
    "oahu": (("in Waikīkī", ("Waikīkī",)), ("on the North Shore", ("North Shore",))),
    "maui": (("in Kīhei", ("Kīhei",)), ("on the west side", ("West Maui",))),
    "hawaii": (("at Kahaluʻu Bay", ("Kahaluʻu Bay, Kailua-Kona",)),),
}
# The rule that a State agency or a county has for lessons, as a sentence, and where it was read.
RULE = {
    "kauai": ("In Hanalei Bay the State allows an instructor no more than four students at a time.",
              "Lessons in Hanalei Bay", "Hawaiʻi Administrative Rules 13-256-39, State of Hawaiʻi",
              "https://dlnr.hawaii.gov/dobor/files/2025/04/13-256_250402.pdf"),
    "oahu": ("", "Instructors in Waikīkī", "State Department of Land and Natural Resources, October 27, 2022",
             "https://dlnr.hawaii.gov/blog/2022/10/27/nr22-161/"),
    "maui": ("", "Sundays and holidays at Maui County's beach parks", "Maui Now, December 5, 2019",
             "https://mauinow.com/2019/12/05/new-ban-on-maui-commercial-ocean-recreation-activities-prohibited-on-sundays-and-holidays/"),
    "hawaii": ("In Kahaluʻu Bay the State's rule of 2022 allows each school four students in the water at a time.",
               "Lessons in Kahaluʻu Bay", "State Department of Land and Natural Resources, November 10, 2022",
               "https://dlnr.hawaii.gov/blog/2022/11/10/nr22-171/"),
}
STYLE = ("table.sch td{vertical-align:top}table.sch tr.s td{border-bottom:0;padding-bottom:2px}table.sch tr.m td{padding-top:0;font-size:13px;color:#33403f}"
         "table.sch th.ar{font-size:13px;text-transform:none;letter-spacing:0;color:var(--ocean);background:#fdf6e6}"
         "table.sch th:nth-child(n+2),table.sch tr.s td:nth-child(n+2){padding-left:4px}\n")


@functools.cache
def data():
    return json.loads(FILE.read_text(encoding="utf-8"))


def schools(app):
    return data()[app]["schools"]


def also(app):
    return data()[app]["also"]


def found(app):
    """every school of an island that we found, with prices or without"""
    return schools(app) + also(app)


def human(iso):
    d = datetime.date.fromisoformat(iso)
    return f"{d:%B} {d.day}, {d.year}"


def listed(words, word="and"):
    words = list(words)
    return words[0] if len(words) == 1 else f"{', '.join(words[:-1])} {word} {words[-1]}"


def names(rows):
    return listed(x["name"] for x in rows)


def end(s):
    """a sentence with one full stop behind it, also after a name that ends in one (Hanalei Surf Co.)"""
    return s if s.endswith(".") else s + "."


# ---- one school ----

def money(v):
    return f"${v:,}"


def price(s, kind):
    """what the table says of the price of one place in a group ("group") or of one person alone ("alone")"""
    v = s[kind]
    if v in ("own", "ask"):
        return "Own party only" if v == "own" else "Not listed"
    return ("from " if kind in s.get("from", ()) else "") + listed(map(money, v), "or")


def hours(m):
    return f"{m // 60} hour{'s' if m > 60 else ''}" if m % 60 == 0 else f"{m} minutes"


def between(a, b, word):
    """"60 or 90 minutes", "1 or 2 hours", "90 minutes to 2 hours" for two lengths in minutes"""
    if b < 120:
        return f"{a} {word} {b} minutes"
    return f"{a // 60 if a % 60 == b % 60 == 0 else hours(a)} {word} {hours(b)}"


def length(s):
    """"90 minutes", "1 or 2 hours" where each length has its price, "2 to 3 hours" where the school gives a range. '' when it says nothing"""
    m = s["min"]
    if not m or len(m) == 1:
        return hours(m[0]) if m else ""
    return between(*m, "or" if any(isinstance(s[k], list) and len(s[k]) == 2 for k in ("group", "alone")) else "to")


def ages(s):
    a, alone = s["age"], s.get("alone_age")
    if a is None:
        return "Not listed"
    return ("All ages" if a == 0 else f"{a} and up") + ("" if alone is None else "; private all ages" if alone == 0 else f"; private from {alone}")


def swims(s):
    """what the school asks of a swimmer, as a sentence, or '' when its website says nothing"""
    return "" if s["swim"] is None else "You have to know how to swim." if s["swim"] is True else f"The school {s['swim']}."


def more(s):
    """the line under a school in the table"""
    first = ", ".join(x for x in (s.get("place", ""), length(s)) if x)
    days = s.get("days", "")
    return " ".join(x for x in (
        end(W.cap(first)) if first else "",
        f"Your own party: {s['together']}." if s.get("together") else "",
        f"At most {s['per']} students to an instructor." if s.get("per") else "",
        swims(s), end(W.cap(days)) if days else "", s.get("say", "")) if x)


def table(app):
    """the schools that list a price, by part of the island"""
    out, area = [], None
    for s in schools(app):
        if s["area"] != area:
            area = s["area"]
            out.append(f'<tr><th class="ar" colspan="4" scope="colgroup">{e(area)}</th></tr>')
        out.append(f'<tr class="s"><td><a href="{e(s["url"])}" target="_blank" rel="noopener"><strong>{e(s["name"])}</strong></a></td><td>{e(price(s, "group"))}</td>'
                   f'<td>{e(price(s, "alone"))}</td><td>{e(ages(s))}</td></tr><tr class="m"><td colspan="4">{e(more(s))}</td></tr>')
    return ('<table class="rd sch"><tbody><tr><th>School</th><th>Group, each</th><th>Private, alone</th><th>Ages</th></tr>' + "".join(out) + "</tbody></table>")


def also_line(app):
    """the schools whose website gives no price, or more than one, with links"""
    rows = [f'<a href="{e(x["url"])}" target="_blank" rel="noopener">{e(x["name"])}</a> ({e(x["say"])})' for x in also(app)]
    return f"Also teaching, with no clear price on the website: {listed(rows)}." if rows else ""


def note():
    return (f"Prices and ages are what each school's own website lists, read {human(data()['read'])}, through web search. They change, and at several schools tax or a "
            "fee comes on top, so check before you book. The schools stand in alphabetical order for each part of the island. This is no ranking, and "
            "OceanSafe earns nothing from these links.")


def section(app, links=()):
    """the block of the page with the table. links: (address, name) of other pages of ours that a beginner wants"""
    see = " &middot; ".join(f'<a href="{u}">{e(n)}</a>' for u, n in links)
    see = f'<p class="note">See also: {see}.</p>' if links else ""
    line = also_line(app)
    return (f'<div class="grp"><h2>Surf schools on {e(PLACE[app])}: prices and ages</h2>{table(app)}'
            + (f'<p class="note">{line}</p>' if line else "") + f'<p class="note">{e(note())}</p>{see}</div>')


# ---- an island ----

def prices(app, kind, areas=None):
    """the prices of the schools of an island, or of some parts of it: all of them for a place in a group, the lowest of each school for
    one person alone, because a longer lesson, or the high season, costs more"""
    rows = [s for s in schools(app) if (areas is None or s["area"] in areas) and isinstance(s[kind], list)]
    return [v for s in rows for v in (s[kind] if kind == "group" else s[kind][:1])]


def spread(values):
    a, b = min(values), max(values)
    return money(a) if a == b else f"{money(a)} to {money(b)}"


def in_groups(app):
    """"$90 to $99 at Poʻipū and Kalapakī and $140 to $175 in Hanalei", or the two prices alone where all lessons are in one place"""
    parts = PARTS[app]
    return spread(prices(app, "group")) if len(parts) == 1 else listed(f"{spread(prices(app, 'group', areas))} {where}" for where, areas in parts)


def alone_from(app):
    return f"a private lesson for one person starts at {spread(prices(app, 'alone'))}, depending on the school"


def lengths(app):
    m = [x for s in schools(app) for x in s["min"] or ()]
    return hours(m[0]) if min(m) == max(m) else between(min(m), max(m), "to")


def takes_groups(s):
    return s["group"] != "own"


def by_age(rows, field):
    """[(age, [school, ...]), ...] from the youngest on, for the schools that give one"""
    out = {}
    for s in rows:
        if s.get(field):
            out.setdefault(s[field], []).append(s)
    return sorted(out.items())


def youngest(app):
    """the lowest age at which a school of the island takes a child into a group that is open to others, 0 for all ages"""
    return min(s["age"] for s in schools(app) if takes_groups(s) and s["age"] is not None)


def teach_at(app, bid):
    """the schools that teach at one of our beaches, with prices or without, by name"""
    return sorted((s for s in found(app) if bid in s["at"]), key=lambda s: s["name"].casefold())


def spot(app, bid):
    """what a row says of a beach where people learn"""
    rows = teach_at(app, bid)
    return data()[app]["spots"][bid].format(schools=names(rows) if rows else "", teach="teach" if len(rows) > 1 else "teaches", n=len(rows), all=len(found(app)))


def wave(app, bid):
    """the waves off a beach through the year, in few words: "about 2 feet from May to September and about 4 feet from November to March", or
    "2.5 to 3.5 feet in every month". '' when the model has no water there"""
    r = W.at(app, bid)
    if not r:
        return ""
    if W.has_season(r):
        (small, s1, _), (big, b1, _) = r["small"], r["big"]
        return f"{W.about(s1)} {W.span(small)} and {W.about(b1)} {W.span(big)}"
    return f"{W.spread(r['typical'])} in every month"


def wave_line(app, bid):
    w = wave(app, bid)
    return f"Waves on a typical day, in the open water half a mile out: {w}." if w else ""


def not_first(app, name_of, page_of):
    """the breaks that are not for a first lesson, in the words of their records. A plain list with links and no rows: the live map and the
    checks take the rows of a page for the places it is about"""
    items = "".join(f'<li><a href="{page_of(i)}">{e(name_of(i))}</a>: {e(say)}</li>' for i, say in data()[app]["not_first"].items())
    return f'<div class="grp"><h2>Not for a first lesson</h2><ul class="list">{items}</ul></div>'


def desc(app):
    """the search description, 160 characters at most"""
    n, g, a = len(schools(app)), min(prices(app, "group")), min(prices(app, "alone"))
    return (f"Where beginners surf on {PLACE[app]}, whether there is a lifeguard, and what {n} surf schools charge: from {money(g)} in a group, {money(a)} alone. "
            "Ages and waves too.")


LEDE = {
    "kauai": "The {n} surf schools we found on Kauaʻi teach at three beaches: in Hanalei Bay on the north shore, in front of the hotels at Poʻipū on the south shore, and "
             "at Kalapakī Beach in Līhuʻe.",
    "oahu": "Most of Oʻahu's surf schools teach in Waikīkī: {most} of the {n} we found. On the North Shore lessons are at Puaʻena Point by Haleʻiwa, at Chun's Reef and at "
            "Turtle Bay.",
    "maui": "People learn to surf on Maui in Kīhei, at Cove Park and in front of Kalama Park, and along the highway on the west side, at Ukumehame, Launiupoko and "
            "Guardrails. One school teaches in Lahaina again since August 2026.",
    "hawaii": "Surf lessons on the Big Island are at Kahaluʻu Bay in Kailua-Kona, where {most} of the {n} surf schools we found teach.",
}


# On two islands one beach has most of the schools, and the sentences give the number.
MOST = {"oahu": "waikiki", "hawaii": "kahaluu"}


def counted(text, app):
    return text.format(n=len(found(app)), most=len(teach_at(app, MOST[app])) if app in MOST else 0)


def lede(app, guards):
    """the first lines of the page: where, how much, and the lifeguards (a sentence from the builder, which knows the records)"""
    return f"{counted(LEDE[app], app)} A place in a group lesson costs {in_groups(app)}, and {alone_from(app)}. {guards}"


WHERE = {
    "kauai": "In Hanalei Bay on the north shore, in front of the hotels at Poʻipū on the south shore, and at Kalapakī Beach in Līhuʻe on the east side. All {n} surf schools "
             "we found on Kauaʻi teach at one of these three.",
    "oahu": "Mostly in Waikīkī, at the breaks called Canoes and Queens: {most} of the {n} surf schools we found teach there. On the North Shore lessons are at Puaʻena Point "
            "by Haleʻiwa, at Chun's Reef and at Turtle Bay, by the waves of the day. White Plains Beach in Kalaeloa has gentle longboard waves, and no school for visitors that "
            "we found.",
    "maui": "In Kīhei at Cove Park and in front of Kalama Park, and on the west side along the highway: at Ukumehame, where the break is called Thousand Peaks, at Launiupoko, and "
            "at Guardrails near mile marker 19. One school teaches at the Breakwall in Lahaina again since August 2026.",
    "hawaii": "At Kahaluʻu Bay in Kailua-Kona: {most} of the {n} surf schools we found teach there or start beside the bay. Honoliʻi, the surf break by Hilo, is for surfers "
              "who know it.",
}


def cost(app):
    return (f"A place in a group lesson costs {in_groups(app)}, and {alone_from(app)}. That is what the websites of {len(schools(app))} schools listed on "
            f"{human(data()['read'])}. A lesson takes {lengths(app)}, and tax or a fee can come on top.")


def children(app):
    """from what age, worked out from the schools for all ages, those that take groups, and those that give a child an instructor alone"""
    every, groups = [s for s in schools(app) if s["age"] == 0], [s for s in schools(app) if takes_groups(s)]
    alone, said = [f"from {a} at {names(rows)}" for a, rows in by_age(schools(app), "alone_age")], [f"{a} ({names(rows)})" for a, rows in by_age(groups, "age")]
    out = ["It goes by the school."] + ([f"{names(every)} {'take' if len(every) > 1 else 'takes'} all ages."] if every else [])
    out.append(f"{'At the others the' if every else 'The'} youngest age for a group lesson {f'is {said[0]}' if len(said) == 1 else f'runs from {said[0]} to {said[-1]}'}.")
    any_age = [s for s in schools(app) if s.get("alone_age") == 0]
    if any_age:
        alone.append(f"at any age at {names(any_age)}")
    if alone:
        out.append(f"Younger children take a private lesson: {end(listed(alone))}")
    return " ".join(out + ["The table on this page has the age at each school."])


def swimmers(app):
    yes, other = [s for s in schools(app) if s["swim"] is True], [s for s in schools(app) if isinstance(s["swim"], str)]
    silent = len(schools(app)) - len(yes) - len(other)
    return " ".join(x for x in (
        f"Yes, by the websites of {names(yes)}.", *(f"{s['name']} {s['swim']}." for s in other),
        f"{'The website of one other school does' if silent == 1 else f'The websites of {silent} others do'} not say, so ask before you book." if silent else "") if x)


def students(app):
    ladder = by_age(schools(app), "per")
    return " ".join(x for x in ("By the schools' websites, at most " + end(listed(f"{n} at {names(rows)}" for n, rows in ladder)), RULE[app][0],
                                "Ask before you book how many it will be in the water.") if x)


def waves(app, rows, name_of):
    """the year at each beach where people learn"""
    said = [f"{name_of(b)}: {wave(app, b['id'])}." for b in rows if wave(app, b["id"])]
    return (" ".join(said) + f" That is a typical day in the open water about half a mile out. {W.source()}. It is no forecast: a school picks the break by the waves of the "
            "day, so ask where it goes and whether it moves or cancels when the surf is up.")


def special(app):
    """what only this island is asked"""
    rows = schools(app)
    if app == "kauai":
        own = {k: spread(prices(app, "group", (k,))) for k in ("Hanalei", "Poʻipū")}
        return ("Hanalei or Poʻipū for a first surf lesson?",
                f"In Hanalei the waves go by the season: a typical day has {wave(app, 'hanalei')}, in the open water half a mile out. At Poʻipū it has {wave(app, 'poipu')}. "
                f"A place in a group costs {own['Hanalei']} in Hanalei and {own['Poʻipū']} at Poʻipū. Both beaches have lifeguards every day, but at Poʻipū the towers stand at the "
                "beach park, about a third of a mile from the lessons.")
    if app == "oahu":
        return ("Do surf instructors in Waikīkī need a license?",
                "Not a certificate of their own any more: the State ended the one for surf instructors in Waikīkī, known as the blue card, on October 27, 2022. It said then that "
                "its permits for businesses stay, so ask the school whether it has one, and what training its instructors have in first aid.")
    if app == "maui":
        week, daily = [s for s in rows if s.get("days") == "Monday to Saturday"], [s for s in rows if s.get("days") == "daily"]
        return ("Can you take a surf lesson on Maui on a Sunday?",
                f"At some schools. {names(week)} teach from Monday to Saturday. {names(daily)} list lessons on every day of the week. Since January 1, 2020 Maui County allows no "
                "commercial ocean activity at its beach parks on Sundays and holidays, and we found no word of a change.")
    return ("Can you learn to surf in Hilo?",
            "Tour sites sell a lesson that starts in Hilo, from $80 for one hour, and we found no website of the school itself (December 2026). Honoliʻi, the surf break "
            "on that side, has a rocky bottom, rip currents and a river mouth, and is for surfers who know it.")


def questions(app, rows, name_of, guards):
    """[(question, answer)] for the page of an island. rows: the beaches of its list. guards: where there are lifeguards, with hours, from the builder"""
    where = PLACE[app]
    return [
        (f"Where do beginners surf on {where}?", counted(WHERE[app], app)),
        (f"How much is a surf lesson on {where}?", cost(app)),
        (f"From what age can children take a surf lesson on {where}?", children(app)),
        ("Do you have to know how to swim for a surf lesson?", swimmers(app)),
        ("How many students does one surf instructor have?", students(app)),
        (f"Are there lifeguards where people learn to surf on {where}?", guards + TOWERS.get(app, "")),
        (f"How big are the waves where people learn to surf on {where}?", waves(app, rows, name_of)),
        special(app),
    ]


# What the lifeguard answer adds where the lessons are not in front of a tower.
TOWERS = {"kauai": " At Poʻipū the towers stand at the beach park, about a third of a mile from the lessons."}
DAY = """<li>Ask the school which break it goes to that day, and whether it moves or cancels when the surf is up.</li>
<li>Tell the instructor if you are not a strong swimmer.</li>
<li>Stay clear of swimmers and of other boards.</li>
"""


def sources(app):
    _, what, who, url = RULE[app]
    return (f"<li>Where each school teaches, its prices and its ages: the school's own website, read {human(data()['read'])}, through web search.</li>\n"
            f'<li>{e(what)}: <a href="{e(url)}" rel="noopener">{e(who)}</a>.</li>\n'
            f'<li>Waves by month: the University of Hawaiʻi\'s wave model (PacIOOS), {W.years()}, on <a href="{W.PAGE}">our page of every beach</a>.</li>\n')


def hub_line(app, rows):
    """the row of the list on the hub of an island's lists"""
    return (f"{len(rows)} {'beach' if len(rows) == 1 else 'beaches'} where people learn, and {len(schools(app))} surf schools with their prices and ages")


# ---- the connector ----

def slug(app):
    """the page of an island that has its schools"""
    k = "big-island" if app == "hawaii" else app
    return f"/{k}/best/{k}-beginner-surf-beaches"


def said():
    """what the assistant connector says, as the text of its file"""
    return json.dumps({
        "_why": "Written by scripts/surf_schools.py from scripts/data/surf_schools.json, never by hand.",
        "read": data()["read"],
        "lessons": {i: spot(app, i) for app in ISLANDS for i in data()[app]["spots"]},
        "not_first": {i: say for app in ISLANDS for i, say in data()[app]["not_first"].items()},
        "schools": {app: {"page": f"https://oceansafety.app{slug(app)}", "schools": len(found(app)),
                          "group_lesson": spread(prices(app, "group")), "private_lesson_from": spread(prices(app, "alone"))} for app in ISLANDS},
    }, ensure_ascii=False, indent=1) + "\n"


def main():
    old = SAID.read_text(encoding="utf-8") if SAID.exists() else ""
    if old == said():
        print("surf_lessons.json: up to date")
    elif "--check" in sys.argv:
        raise SystemExit("surf_lessons.json is behind scripts/data/surf_schools.json: run python3 scripts/surf_schools.py")
    else:
        SAID.write_text(said(), encoding="utf-8")
        print("surf_lessons.json: written")


if __name__ == "__main__":
    main()
