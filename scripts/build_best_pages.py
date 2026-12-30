#!/usr/bin/env python3
"""Beach list pages: each list is one stated fact from the beach records.

Pages at /<island>/best/<slug>, plus a hub at /<island>/best/. They answer the list
searches visitors make before a trip ("oahu beaches with lifeguards", "waikiki beach
conditions today") with the beaches whose own record carries the fact.

How a page is made
  * Every list is defined by one fact read from data/<island>.js: the lifeguard
    field, a reef or breakwater in front, a listed activity, the direction the
    beach faces, or the place. The page says what the fact is in its first lines.
  * The lists for beginner surfers hold the beaches where a surf school teaches, or
    whose record names a beginner break (LEARN). What a lesson costs, from what age,
    and every other word on the schools is in scripts/surf_schools.py.
  * Oahu and Maui records have not had a local human review, so these pages state
    facts and never a judgment: no "best", never "safe". The app's mark for kids
    only leaves a beach out: a list for kids holds none whose card says that it is
    not one of our family beaches.
  * Lifeguard hours and hazard lines go through the today builder's helpers
    (T.lg_text, T.clean), which reword verdicts and drop incident counts.
  * The winter line for north and west facing beaches is quoted from the State
    of Hawaii surf seasons page, through the season builder.
  * The same banned word check as the beach pages runs on every page.

Usage:
    python3 scripts/build_best_pages.py            # write pages and sitemap
    python3 scripts/build_best_pages.py --check    # build in memory, write nothing
"""
import datetime
import collections
import re
import json
import pathlib
import sys

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
import build_today_pages as T  # noqa: E402
from title_fit import fit, pick  # noqa: E402
import build_season_pages as S  # noqa: E402
import prerender_conditions as P  # noqa: E402
import sunrise_months as R  # noqa: E402
import sunset_months as M  # noqa: E402
import surf_schools as SS  # noqa: E402

ROOT, SITE, TODAY, e = T.ROOT, T.SITE, T.TODAY, T.e
WAIKIKI = ("waikiki", "kuhio_beach", "duke_kahanamoku", "fort_derussy", "grays_beach", "queens_surf", "kaimana")


def full(b):
    return b.get("lg") == "full_time"


def warn(b):
    return bool(b.get("warning_only"))


def does(b, intent):
    return intent in b.get("intents", [])


def some_days(L, rows):
    """for a list that asks for a lifeguard tower: how many of its towers are not staffed every day ('' when all are)"""
    n = len(rows) - sum(map(full, rows))
    return f"{n} of these {len(rows)} towers {'is' if n == 1 else 'are'} not staffed every day: the row of each beach gives its days. " if L.get("tower") and n else ""


def daily(k):
    """', 7 of them as staffed every day', counted from the records"""
    rows = [b for b in S.beaches_for(k) if T.guarded(b) and not b.get("park_closed")]
    n = sum(map(full, rows))
    return " as staffed every day" if n == len(rows) else f", {n} of them as staffed every day"


def island_lists(k, lab):
    """The lists every island gets. Each is defined by one fact from the beach records."""
    # The lists for kids and for swimming hold beaches with a lifeguard every day. On Hawaiʻi Island the County staffs most of those towers
    # on weekends, holidays and in the summer break only (TOWER_NOTES in build_today_pages.py): there both take every tower and say so.
    some = k == "big-island"
    guard, tower = (T.guarded, "a county lifeguard tower") if some else (full, "a full time county lifeguard tower")
    return [
        dict(slug=f"{k}-beaches-with-lifeguards",
             h1=f"{lab} beaches with lifeguards",
             title=f"{lab} beaches with lifeguards: every tower and its hours",
             short="With a lifeguard tower",
             fact="have a county lifeguard tower listed in their record" + daily(k),
             brief="have a county lifeguard tower listed in their record",
             pick=lambda b: T.guarded(b),
             order=lambda b: (not full(b), b["r"], S.nm(b))),
        dict(slug=f"{k}-beaches-for-kids-and-toddlers",
             h1=f"{lab} beaches for kids and toddlers: lifeguard tower and a reef in front",
             title=f"{lab} beaches for kids and toddlers" + (", with a lifeguard tower" if some else ": a full time lifeguard and a reef in front"),
             short="Lifeguard tower and a reef in front",
             fact=f"have {tower}, a reef, breakwater or bay in front, the mark for kids in the app and no hazard warning there", tower=True,
             brief=f"for kids with {tower.replace('county ', '')}, a reef, breakwater or bay in front and no hazard warning",
             pick=lambda b: guard(b) and T.sheltered(b) and not warn(b) and bool(b.get("kid")),
             order=lambda b: (b["r"], S.nm(b))),
        dict(slug=f"{k}-snorkeling-beaches",
             h1=f"{lab} snorkeling beaches",
             title=f"{lab} snorkeling beaches: lifeguard hours and the hazard at each",
             short="Listed for snorkeling",
             fact="list snorkeling as an activity in their record",
             pick=lambda b: does(b, "snorkel"),
             order=lambda b: (not T.guarded(b), warn(b), S.nm(b))),
        dict(slug=f"{k}-swimming-beaches",
             h1=f"{lab} swimming beaches with a {'lifeguard tower' if some else 'full time lifeguard'}",
             title=f"{lab} swimming beaches with a {'lifeguard tower' if some else 'full time lifeguard'} and no hazard warning",
             short=f"Swimming, {'lifeguard tower' if some else 'full time lifeguard'}",
             fact=f"list swimming as an activity, have {tower} and carry no hazard warning in the app", tower=True,
             brief=f"listed for swimming with {tower.replace('county ', '')} and no hazard warning",
             pick=lambda b: does(b, "swim") and guard(b) and not warn(b),
             order=lambda b: (b["r"], S.nm(b))),
        sun_list(k, M),
        sun_list(k, R),
    ]


# ── the lists of sunsets and sunrises ───────────────────────────────────────
# The days come from scripts/data/sunset_dates.json and sunrise_dates.json (scripts/sunset_months.py and sunrise_months.py): what the sun goes
# down into, or comes up out of, at each beach through the year. A beach is on its island's list when that is water, or an island across the
# water, on some days at least. One whose park is closed at that hour on most of those days comes last, under a heading of its own. `at` is the
# place that the times on the page are for. The functions below take the script they ask as m: M for the sunset, R for the sunrise.
SUNSET = {
    "maui": dict(h1="Maui sunset beaches by month: into the ocean, or behind Lānaʻi and Molokaʻi",
                 title="Maui sunset beaches by month, with sunset times", name="Maui", at=("Kāʻanapali", "kaanapali"),
                 or_behind=", or behind Lānaʻi or Molokaʻi"),
    "oahu": dict(h1="Oʻahu sunset beaches by month: where the sun sets into the ocean",
                 title="Oʻahu sunset beaches by month, with sunset times", name="Oʻahu", at=("Waikīkī", "waikiki"), or_behind=""),
    "kauai": dict(h1="Kauaʻi sunset times by month, and the beaches where the sun sets into the ocean",
                  title="Kauaʻi sunset times by month, and which beaches see it", name="Kauaʻi", at=("Poʻipū", "poipu"),
                  or_behind=", or behind Niʻihau"),
    "big-island": dict(h1="Big Island sunset beaches by month: where the sun sets into the ocean",
                       title="Big Island sunset beaches by month, with sunset times", name="Big Island",
                       at=("Kailua-Kona", "kamakahonu"), or_behind=""),
}
SUNRISE = {
    "maui": dict(h1="Maui sunrise beaches by month: where the sun comes up out of the ocean",
                 title="Maui sunrise beaches by month, with sunrise times", name="Maui", at=("Hāna", "hana_bay")),
    "oahu": dict(h1="Oʻahu sunrise beaches by month, and when the sun rises between the Mokulua islands",
                 title="Oʻahu sunrise beaches by month, with sunrise times", name="Oʻahu", at=("Lanikai", "lanikai")),
    "kauai": dict(h1="Kauaʻi sunrise beaches by month: where the sun comes up out of the ocean",
                  title="Kauaʻi sunrise beaches by month, with sunrise times", name="Kauaʻi", at=("Kapaʻa", "kapaa_beach_park")),
    "big-island": dict(h1="Big Island sunrise beaches by month: where the sun comes up out of the ocean",
                       title="Big Island sunrise beaches by month, with sunrise times", name="Big Island", at=("Hilo", "onekahakaha")),
}
# The words that differ between the two.
SUN = {M: dict(page=SUNSET, does="sets", over="sets into the ocean", behind="goes down behind", rise="set into the ocean",
               dark="It is dark about 25 minutes after sunset.", shut="the park closes before the sun is down that month",
               none="None of these beaches has the view at an hour when it is open."),
       R: dict(page=SUNRISE, does="rises", over="comes up over the water", behind="comes up behind", rise="rise out of the ocean",
               dark="It gets light about 25 minutes before sunrise.", shut="the way in or the lot is closed at sunrise on most days that month",
               none="None of the beaches here that are open at sunrise has the view then.")}
DEC, JUN = 349, 166                 # December 15 and June 15


def sun_at(k, b, m=M):
    return m.load(S.ISLANDS[k]["app"]).get(b["id"])


def sun_list(k, m):
    p, app = SUN[m]["page"][k], S.ISLANDS[k]["app"]
    return dict(slug=f"{k}-{m.WORD}-beaches", h1=p["h1"], title=p["title"], short=f"{m.WORD.capitalize()} by month",
                fact=f"look out over the water at {m.WORD} for at least part of the year",
                pick=lambda b: M.seen(sun_at(k, b, m))[0] > 0 and b["id"] not in m.NEVER,
                order=lambda b: (m.shut_out(app, b["id"]), warn(b), *(-n for n in M.seen(sun_at(k, b, m))), S.nm(b)),
                line=lambda b: " ".join(x for x in (m.about(app, b["id"]), m.gate(app, b["id"])) if x), sun=m)


def sun_ends(k, m=M):
    """the earliest and the latest sunset (sunrise) of the year at the place the island's times are for"""
    return m.ends(m.load(S.ISLANDS[k]["app"])[SUN[m]["page"][k]["at"][1]]["pin"])


def sun_table(k, m):
    place, bid = SUN[m]["page"][k]["at"]
    pin = m.load(S.ISLANDS[k]["app"])[bid]["pin"]
    at = lambda month, d: M.hour(m.clock(datetime.date(2027, month, d).timetuple().tm_yday, *pin), full=True)  # noqa: E731
    rows = "".join(f"<tr><td>{datetime.date(2027, n, 1):%B}</td><td>{at(n, 1)}</td><td>{at(n, 15)}</td></tr>" for n in range(1, 13))
    return (f'<div class="grp"><h2>{m.WORD.capitalize()} times at {e(place)}, by month</h2><table class="rd"><tbody>'
            f"<tr><th>Month</th><th>On the 1st</th><th>On the 15th</th></tr>{rows}</tbody></table>"
            f'<p class="note">Hawaiʻi has no daylight saving time. {SUN[m]["dark"]} Worked out with the method of '
            "NOAA's solar calculator, and right to about a minute in any year.</p></div>")


def sun_rows(k, m=M):
    """the beaches on this island's sunset (sunrise) list, in the list's order"""
    return members(k, [b for b in S.beaches_for(k) if has_page(k, b)], sun_list(k, m))


def sun_into(k, rows, day, m=M):
    """{what the sun goes down into, or comes up out of, on a day of the year: the beaches}, the ocean first, then the islands on the horizon,
    then "shut" (the park is closed at that hour) and the land last"""
    by, app = {}, S.ISLANDS[k]["app"]
    for b in rows:
        into = m.into(sun_at(k, b, m))[day - 1]
        by.setdefault("shut" if into != "land" and m.closed(app, b["id"], day) else into, []).append(b)
    return {w: by[w] for w in sorted(by, key=lambda w: (w != "ocean", w == "shut", w == "land"))}


SAID = {"spencer": "Spencer Beach", "magic_sands": "Magic Sands",       # beaches whose full name does not shorten well
        "diamond_head_beach": "Diamond Head Beach Park"}


def brief(rows):
    """the names in a sentence, without the words every park shares: Kamaʻole III, Big Beach, Hanakaʻōʻō"""
    return M.listed([SAID.get(b["id"]) or re.sub(r"\s*\([^)]*\)", "", S.nm(b)).replace(" Beach Park", "") for b in rows])


def sun_faqs(key, lab, rows, all_b, m):
    app, say, sun = S.ISLANDS[key]["app"], SUN[m], m.WORD
    place = say["page"][key]["at"][0]
    here = "the Big Island" if key == "big-island" else lab
    (early, d1), (late, d2) = sun_ends(key, m)
    shut = [b for b in rows if m.shut_out(app, b["id"])]
    year = [b for b in rows if b not in shut and M.seen(sun_at(key, b, m))[0] == 365]
    rest = [b for b in rows if b not in shut and b not in year]
    where = [f"The sun {m.DOES} all year at {brief(year)}."] if year else []
    if rest:
        where.append(f"It does for part of the year at {brief(rest)}." if year else f"The sun {m.DOES} for part of the year at {brief(rest)}.")
    if shut:
        where.append(f"The view is there too at {brief(shut)}, but on most days {m.SHUT}.")
    where += ["The dates are in each row of this page.", "That is worked out from the map, not a recommendation."]
    where += [f"Check before you drive to {brief([b])}. {T.LIST_NOTES[b['id']]}" for b in rows if b["id"] in T.LIST_NOTES]
    out = [(f"Where can you see the {sun} on {here}?", " ".join(where)),
           (f"What time is {sun} on {here}?",
            f"At {place} the earliest {sun} of the year is at {M.hour(early)}, in {' '.join(M.part(d1))}, and the latest at {M.hour(late)}, "
            f"in {' '.join(M.part(d2))}. Hawaiʻi has no daylight saving time. {say['dark']}")]
    if m is R:
        out += sunrise_asked(key, rows)
    for month, day in (("December", DEC), ("June", JUN)):
        by = sun_into(key, rows, day, m)
        says = [f"In the middle of {month} the sun {say['over']} at {brief(by['ocean'])}."] if by.get("ocean") else []
        says += [f"It {say['behind']} {M.NAMES[w]} at {brief(by[w])}." for w in by if w not in ("ocean", "shut", "land")]
        says = says or [say["none"]]
        if by.get("shut"):
            says.append(f"At {brief(by['shut'])} {say['shut']}.")
        if by.get("land"):
            says.append(f"At {brief(by['land'])} the land is in the way that month.")
        out.append((f"Where on {here} does the sun {say['rise']} in {month}?", " ".join(says)))
    others = [b for b in all_b if does(b, sun) and not M.seen(sun_at(key, b, m))[0]]
    out.append((f"Why are some {sun} spots not on this list?",
                f"This list needs a view over the water to the sun itself, from at least half of the beach. At the other {lab} beaches on our map the land "
                "is in the way all year" + (f", also at {brief(others)}, where people go for the colors in the sky." if others else ".")
                + "".join(f" {t}" for b, t in m.NEVER.items() if any(x["id"] == b for x in all_b))))
    return out


def dated(first, last):
    """'February 11 to 26', from two days of the year"""
    a, z = (datetime.date(2027, 1, 1) + datetime.timedelta(d - 1) for d in (first, last))
    return f"{a:%B} {a.day} to {z.day}" if a.month == z.month else f"{a:%B} {a.day} to {z:%B} {z.day}"


def sunrise_asked(key, rows):
    """The questions on a sunrise that belong to one island. The facts from an agency were read through web search on December 28, 2026, and the
    links to them are in SUNRISE_FROM."""
    app = S.ISLANDS[key]["app"]
    towers = [int(m[1]) * 60 + int(m[2] or 0) for b in rows if T.guarded(b) for m in [re.search(r"(\d+)(?::(\d\d))? ?am", lg(b))]]
    swim = (f"No lifeguard is on duty then. The towers at these beaches start at {M.hour(min(towers))} or later, after sunrise all year." if towers else
            "None of these beaches has a lifeguard tower that is staffed every day.")
    swim = ("Can you swim at sunrise?", swim + " The State of Hawaiʻi also advises staying out of the water at dawn, dusk and night, when some sharks come "
            "inshore to feed. Watch from the sand, and get in later, at a beach with a lifeguard on duty.")
    if key == "kauai":
        return [("Can you see the sunrise from Poʻipū or Hanalei?",
                 "From most of Poʻipū Beach and from Hanalei Bay, no. The land is in the way all year. Near Poʻipū the beach with the view is Shipwreck Beach, "
                 f"in front of the Grand Hyatt. {R.about(app, 'shipwreck')} On the north shore it is ʻAnini. {R.about(app, 'anini')}"),
                ("Is there a place on Kauaʻi named for the sunrise?",
                 "Yes. Hikinaakalā, the heiau at the north end of Lydgate Beach Park, means the rising sun. State Parks says that dawn was celebrated there for "
                 "centuries with prayers and chants. It is a sacred place, so look from outside its walls."), swim]
    if key == "maui":
        return [("Can you see the sunrise from Kāʻanapali, Kīhei or Wailea?",
                 "No. On the west and south shores the island is in the way all year, and the sun comes up over the mountains, later than the times on this page. "
                 "The beaches here are around Hāna, at the end of a long and winding road, so this is a sunrise for people who stay there."),
                ("Do you need a reservation for the sunrise on Haleakalā?",
                 "Yes, for every vehicle that enters the national park between 3am and 7am. It costs $1 at recreation.gov, on top of the entrance fee. Reservations "
                 "open at 7am, 60 days ahead and again two days ahead."), swim]
    if key == "oahu":
        north, middle, south = ([dated(*r) for r in runs] for runs in R.load(app)["lanikai"]["gap"])
        pin = R.load(app)["diamond_head_beach"]["pin"]
        climb = M.on(lambda d: R.clock(d, *pin) >= 6 * 60 + 45)
        latest = R.ends(R.load(app)["makapuu"]["pin"])[1][0]
        return [("When does the sun rise between the Mokulua islands?",
                 f"Seen from the middle of Lanikai Beach, about {M.listed(middle)}. From the north end of the beach it is about {M.listed(north)}, and from the south "
                 f"end about {M.listed(south)}. Worked out from maps, and right to a few days."),
                ("Can you see the sunrise from Waikīkī?",
                 "No. The land is in the way all year. The nearest beach on this list is Diamond Head Beach Park, below the lighthouse. "
                 f"{R.about(app, 'diamond_head_beach')} {R.gate(app, 'diamond_head_beach')}"),
                ("Can you hike Diamond Head or Makapuʻu for the sunrise?",
                 "Diamond Head in winter, Makapuʻu at no time of the year. The State opens Diamond Head at 6am, visitors from out of state need a reservation, and "
                 f"the summit is 0.8 miles up the trail. {M.first_up(climb)} the sun rises after 6:45am, which leaves time for the climb. The park is closed on "
                 "December 25 and January 1. The State opens the gate to the Makapuʻu lighthouse trail at 7am. The sun is up by "
                 f"{M.hour(latest)} all year, too soon for the walk to the top."), swim]
    return [("Can you see the sunrise from Kona or Waikoloa?",
             "No. On the west side of the island the land is in the way all year, and the sun comes up over the mountains, later than the times on this page."),
            ("Can you watch the sunrise from Mauna Kea?",
             "Yes. The University of Hawaiʻi at Hilo, which looks after the mountain, keeps the summit open to visitors from 30 minutes before sunrise to 30 minutes "
             "after sunset. Above the Visitor Information Station only vehicles with four-wheel or all-wheel drive are allowed, and the road closes for snow, "
             "ice and wind."), swim]


def text(b):
    return f"{b.get('tip') or ''} {b.get('danger') or ''}"


def activity_lists(k, lab):
    """Lists by what people want to do. A list is built only on an island with three or more beaches that meet the fact, but for the one for
    beginner surfers: on Hawaiʻi Island every school that we found teaches in one bay, and that is the answer."""
    ids, big = LEARN[k], k == "big-island"
    out = [dict(slug=f"{k}-beginner-surf-beaches",
                h1="Big Island beginner surf: Kahaluʻu Bay, the schools and what a lesson costs" if big
                else f"{lab} beginner surf beaches: where the schools teach, and what a lesson costs",
                title="Big Island beginner surf: Kahaluʻu Bay, schools and lesson prices" if big
                else f"{lab} beginner surf beaches: where people learn, lesson prices",
                short="Beginner surf",
                fact="are where people learn to surf",
                pick=lambda b: b["id"] in ids,
                order=lambda b: (warn(b), not T.guarded(b), S.nm(b)), surf=S.ISLANDS[k]["app"])]
    if k != "big-island":
        out.append(dict(slug=f"{k}-boogie-boarding-beaches",
                        h1=f"{lab} boogie boarding beaches, and what the shorebreak does at each",
                        title=f"{lab} boogie boarding beaches: the shorebreak, lifeguards and hazards at each",
                        short="Boogie boarding and bodysurfing",
                        fact="have a record that names boogie boarding or bodysurfing. Several of those records say it is for experienced riders only",
                        pick=lambda b: bool(BOARD.search(text(b))),
                        order=lambda b: (warn(b), not T.guarded(b), S.nm(b)), say="board"))
    if k != "maui":
        out.append(dict(slug=f"{k}-tide-pools",
                        h1=f"{lab} tide pools: beaches with pools to look in",
                        title=f"{lab} tide pools: which beaches have them, lifeguards and the hazard at each",
                        short="Tide pools",
                        fact="list tide pools in their record",
                        pick=lambda b: does(b, "tidepools"),
                        order=lambda b: (warn(b), not T.guarded(b), S.nm(b)), say="pools"))
    if k == "big-island":
        out.append(dict(slug="big-island-black-sand-beaches",
                        h1="Big Island black sand beaches, and the green one",
                        title="Big Island black sand beaches: Punaluʻu, Pohoiki and more",
                        short="Black and green sand",
                        fact="have a record that names black or green sand. All of them carry a hazard warning, so these are places to see, not to swim",
                        pick=lambda b: b["id"] in SAND,
                        order=lambda b: (SAND.index(b["id"])), say="sand"))
    return out


# Where people learn to surf: a surf school teaches at the beach (scripts/data/surf_schools.json, read Dec 28 2026), or its own record
# names a beginner break (White Plains, Launiupoko).
LEARN = {"kauai": ("hanalei", "poipu", "kalapaki"), "maui": ("launiupoko", "ukumehame", "kihei_cove_park"),
         "oahu": ("waikiki", "white_plains", "chuns_reef", "haleiwa_beach_park"), "big-island": ("kahaluu",)}
SAND = ("punaluu", "pohoiki", "kehena", "pololu", "papakolea")
BOARD = re.compile(r"body ?board|boogie|body ?surf", re.I)
SAY = {"board": BOARD,
       "pools": re.compile(r"tide ?pool|\bpools?\b|ponds?", re.I), "sand": re.compile(r"black.sand|green.sand|youngest", re.I)}


def said(b, kind):
    """The record's own sentence about the activity, cleaned for a page. Empty when it has none fit to print."""
    lines = [x for x in T.SENT.split(T.clean(b.get("tip") or "") + " " + T.clean(b.get("danger") or ""))
             if SAY[kind].search(x) and not DEATHS.search(x) and not re.search(r"\bsafe|\bbest\b|injur|spin(?:e|al)|necks?\b", x, re.I)]
    if not lines and kind == "pools":       # listed for tide pools, but no sentence says more: use the record's first line
        lines = [x for x in T.SENT.split(T.clean(b.get("tip") or "")) if not DEATHS.search(x) and not re.search(r"\b(safe|best\b)", x, re.I)]
        # a row without the line "Hazard warning" says what the surf does there, when the tip tells it
        lines = (([x for x in lines if re.search(r"\bsurf\b", x)] if not warn(b) else []) or lines)[:1]
    return T.end(T.sentences(" ".join(lines), 230)) if lines else ""


# One entry per page. `fact` is the sentence that defines the list; `pick` applies it.
LISTS = {
    "oahu": island_lists("oahu", "Oʻahu") + activity_lists("oahu", "Oʻahu") + [
        dict(slug="waikiki-beaches",
             h1="Waikīkī beaches: conditions today and lifeguard hours",
             title="Waikīkī beach conditions today: lifeguard hours and hazards",
             short="Waikīkī",
             fact="are on the Waikīkī shore, from Fort DeRussy to Kaimana",
             pick=lambda b: b["id"] in WAIKIKI,
             order=lambda b: WAIKIKI.index(b["id"])),
    ],
    "maui": island_lists("maui", "Maui") + activity_lists("maui", "Maui"),
    "kauai": island_lists("kauai", "Kauaʻi") + activity_lists("kauai", "Kauaʻi"),
    "big-island": island_lists("big-island", "Hawaiʻi Island") + activity_lists("big-island", "Hawaiʻi Island"),
}

ISLANDS = {k: S.ISLANDS[k] for k in LISTS}
AGENCY = {**{k: (v["agency"], v["agency_url"]) for k, v in T.ISLANDS.items()},
          "kauai": ("Kauaʻi Ocean Safety Bureau", "https://www.kauai.gov/Government/Departments-Agencies/Fire-Department/Ocean-Safety-Bureau"),
          "big-island": (T.MORE["hawaii"]["agency"], T.MORE["hawaii"]["agency_url"])}
# Kauaʻi records are kept by hand on island. The others carry the note until someone local has gone through them.
REVIEWED = {"kauai"}
NOTE = re.compile(r"\s*\([^()]*\b(?:draft|WRONG|verify)\b[^()]*\)", re.I)


def lg(b):
    """Lifeguard hours from the record, minus the editing notes some hand kept records carry."""
    return re.sub(r"~\s*", "about ", NOTE.sub("", T.lg_text(b))).strip()


def has_page(key, b):
    return (ROOT / (S.ISLANDS[key]["page"](b["id"]).lstrip("/") + ".html")).exists()


def members(key, beaches, L):
    """The beaches on a list. One whose park is closed by the agency that runs it (park_closed on the record) is on none."""
    return sorted([b for b in beaches if L["pick"](b) and not b.get("park_closed")], key=L["order"])


def left_out(beaches, L):
    """A line for the beaches a list would hold if their park were open, with who closed it and when. '' when there are none."""
    shut = [b for b in beaches if L["pick"](b) and b.get("park_closed")]
    said = "; ".join(f"{S.nm(b)} ({P.shut_words(b)})" for b in shut)
    lines = [f"Left out while the park is closed until further notice: {said}."] if shut else []
    if L["slug"].endswith("-beaches-with-lifeguards"):      # a tower on the State list that nobody staffs for now
        lines += [x for x in (T.tower_shut(beaches),) if x]
    return " ".join(lines)


def lists_for(key, beaches):
    """{beach id: [(short label, url path)]}, for the link back on each today page."""
    out = {}
    for L in LISTS.get(key, []):
        for b in members(key, beaches, L):
            out.setdefault(b["id"], []).append((L["h1"].split(":")[0], f"/{key}/best/{L['slug']}"))
    return out


def names(rows):
    out = [S.nm(b) for b in rows]
    return ", ".join(out[:-1]) + " and " + out[-1] if len(out) > 1 else (out[0] if out else "")


DEATHS = re.compile(r"\b(drown\w*|die[sd]?|death\w*|fatal\w*|killed|rescue\w*)\b", re.I)


def hazard(b):
    """The record's hazard line through T.clean, minus any sentence about deaths: a list row states the hazard, not a toll."""
    for field in ("danger", "tip"):
        text = " ".join(x for x in T.SENT.split(T.clean(b.get(field) or "")) if not DEATHS.search(x) and not re.search(r"\bsafe", x, re.I))
        if text.strip():
            return T.end(T.sentences(text, 170))
    return "See the beach page."


def human(iso):
    d = datetime.date.fromisoformat(iso)
    return f"{d.strftime('%B')} {d.day}, {d.year}"


def hours_summary(rows):
    every = "The one with a lifeguard tower lists" if len(rows) == 1 else f"{'Both' if len(rows) == 2 else f'All {len(rows)}'} with a lifeguard tower list"
    n = collections.Counter(lg(b) for b in rows)
    common = max(n, key=lambda t: (n[t], t == "8am to 6:30pm daily"))   # a tie keeps the City's standard hours first
    same = [b for b in rows if lg(b) == common]
    other = [b for b in rows if lg(b) != common]
    s = (f"{every} {T.inside(common)}." if not other
         else f"{len(same)} of the {len(rows)} with a lifeguard tower list {T.inside(common)}.")
    plain = {re.sub(r"\s*\([^()]*\)", "", lg(b)).rstrip(".") for b in rows}      # hours without the source or tower note
    if other and len(plain) == 1:                  # same hours at every tower: one plain sentence, not a split list
        return f"{every} {plain.pop()}."
    if other and len(same) == 1:                   # no two alike
        return f"{len(rows)} of these beaches have a lifeguard tower: " + "; ".join(f"{S.nm(b)}, {T.inside(lg(b))}" for b in rows) + "."
    if other:
        s += f" The other{'s' if len(other) > 1 else ''}: " + "; ".join(f"{S.nm(b)}, {T.inside(lg(b))}" for b in other) + "."
    return s


# What else of ours somebody who learns to surf wants: (address, name).
SURF_MORE = {k: ((f"/{g}/{k}-surf-season-when-each-shore-is-calm", f"{lab} surf season by shore"),
                 ("/hawaii/waves-by-month", "Waves by month at every beach"),
                 (f"/{k}/beaches/box-jellyfish-calendar-{k}", f"{lab} box jellyfish days"))
             for k, g, lab in (("kauai", "guide", "Kauaʻi"), ("maui", "maui/guide", "Maui"), ("oahu", "oahu/guide", "Oʻahu"),
                               ("big-island", "big-island/guide", "Big Island"))}


def surf_guards(rows, full_answer=False):
    """where people learn: which beach has lifeguards every day, and at which not to count on one, by the records. One sentence for the first
    lines of the page, or the answer to the question with the hours and, from the record, where the nearest tower is"""
    daily = [b for b in rows if full(b)]
    unsure = [b for b in rows if not full(b) and lg(b).startswith("Do not count on a lifeguard")]
    none = [b for b in rows if b not in daily and b not in unsure]
    has = lambda some, verb: f"{names(some)} {verb if len(some) > 1 else 'has'}"  # noqa: E731
    if not daily and not unsure:
        out = "None of these beaches has a lifeguard."
    else:
        out = ". ".join(x for x in (f"{has(daily, 'have')} lifeguards every day" if daily else "", f"{has(none, 'have')} none" if none else "",
                                    f"Do not count on one at {names(unsure)}" if unsure else "") if x) + "."
    if not full_answer:
        return out
    hours = {}
    for b in daily:
        hours.setdefault(re.sub(r"\s*\([^()]*\)", "", T.inside(lg(b))).rstrip("."), []).append(b)
    near = [(b, m[0]) for b in rows for m in [re.search(r"Nearest towers? (?:is|are) [^.]*\.", lg(b))] if m]
    return " ".join((out, *(f"The hours at {names(some)}: {h}." for h, some in hours.items()),
                     *(f"{S.nm(b)}: {s[0].lower()}{s[1:]}" for b, s in near), "Hours can change, so check the tower when you arrive."))


def faqs(key, isl, L, rows, all_b):
    lab = isl["label"]
    n = len(rows)
    if L.get("surf"):
        return SS.questions(L["surf"], rows, S.nm, surf_guards(rows, True))
    out = sun_faqs(key, lab, rows, all_b, L["sun"]) if L.get("sun") else [
        (f"Which {lab} beaches does this list include?" if L["slug"] != "waikiki-beaches" else "Which beaches are on Waikīkī?",
         f"{n} {lab} beaches in OceanSafe's records {L['fact']}: {names(rows)}. "
         "That is a fact from the beach records, not a recommendation.")]
    guarded = [b for b in rows if T.guarded(b)]
    if guarded:
        differ = [b for b in guarded if key == "big-island" and b["id"] in T.SOME_DAYS]
        out.append((f"What are the lifeguard hours at these beaches?",
                    hours_summary(guarded) + f" Hours come from {AGENCY[key][0]}{' and' if key == 'big-island' else ' and the State list, and'} can change. "
                    + (f"The State's list differs: it gives {names(differ)} for every day. " if differ else "") + "Check the tower when you arrive."))
    north = [b for b in rows if S.shore(b) == "north"]
    west = [b for b in rows if S.shore(b) == "west"]
    if north:
        out.append((f"Is the {lab} north shore rough in winter?",
                    f"The State of Hawaiʻi's winter line for north facing shores, November through April, is "
                    f"\"{S.SEASONS['winter']['lines']['north']}\" On this list that applies to {names(north)}. "
                    + ("The National Weather Service Honolulu issues a High Surf Advisory for north facing shores at 15 foot faces."
                       if key == "oahu" else "Read the National Weather Service Honolulu surf forecast before you go.")))
    if west:
        out.append((f"Do west facing {lab} beaches get big surf in winter?",
                    f"The State of Hawaiʻi's winter line for west facing shores, November through April, is "
                    f"\"{S.SEASONS['winter']['lines']['west']}\" On this list that applies to {names(west)}. "
                    "Read the National Weather Service Honolulu surf forecast before you go."))
    if L["slug"] == f"{key}-beaches-for-kids-and-toddlers":
        out.append(("Does OceanSafe rank beaches for children?",
                    f"No. This list only shows beaches that {L['fact']}. {some_days(L, rows)}Conditions change by the hour, so read "
                    "today's numbers on the beach pages, swim near a tower with a lifeguard in it and keep small children within arm's reach."))
    if L["slug"] == f"{key}-snorkeling-beaches":
        hb = [b for b in rows if b["id"] == "hanauma_bay"]
        sc = [b for b in rows if b["id"] == "sharks_cove"]
        if hb and sc:
            out.append(("Hanauma Bay or Sharks Cove?",
                        f"The records differ on three facts. Hanauma Bay: {lg(hb[0]).rstrip('.')}; it faces south. "
                        f"Sharks Cove: {lg(sc[0]).rstrip('.')}; it faces north, so the State's winter surf line applies. "
                        "Both carry a hazard warning in the app. Read today's wave height for each before you choose."))
    if L.get("say") == "board":
        out.append((f"Is shorebreak a problem for boogie boarding on {lab}?",
                    "Yes. Shorebreak is a wave that breaks right on the sand, and it can throw a rider onto the bottom even when it looks small. "
                    f"{sum(1 for b in rows if warn(b))} of the {n} beaches here carry a hazard warning in the app. Ask the lifeguard before you go in."))
    if L.get("say") == "pools":
        out.append(("What tide is right for tide pools?",
                    "Low tide, on a day with small surf. Check the tide time and the wave height the same morning. Waves can wash over the "
                    "rocks without warning, so keep facing the ocean and stay off wet, dark rock. Look, and leave the animals where they are."))
    if L.get("say") == "sand":
        out.append(("Can you swim at the Big Island's black sand beaches?",
                    "All five here carry a hazard warning in the app for strong currents, shorebreak or both. "
                    f"{names(guarded)} has a county lifeguard tower ({lg(guarded[0])}). The County station at Punaluʻu is closed for now (December 2026), and "
                    "the other three have none. Read each one's hazard line and go for the sand and the view."))
        out.append(("Can you take black sand home?",
                    "No. Hawaiʻi law (HRS 171-58.5 and 205A-44) prohibits taking sand from the shoreline, apart from narrow exceptions."))
    if L["slug"] == "waikiki-beaches":
        out.append(("What are Waikīkī water conditions today?",
                    "Each Waikīkī beach has its own page with today's wave height, wind, UV and rain for that spot. "
                    "Tap a beach above. For surf advisories, read the National Weather Service Honolulu forecast."))
    return out


DAY_YOU_GO = """<li>Swim near a lifeguard tower and ask the guards where to get in.</li>
<li>Watch the water for a few full minutes before you go in.</li>
"""
SUN_DAY = {M: """<li>Watch from dry sand, not from wet rock, and keep facing the ocean.</li>
<li>Be out of the water before the sun is down. In summer every lifeguard tower closes before sunset.</li>
<li>Bring a light if the way back to the car is a trail.</li>
""", R: """<li>Be there 25 minutes before sunrise, when it gets light.</li>
<li>Watch from dry sand, not from wet rock, and keep facing the ocean.</li>
<li>Stay out of the water at dawn. No lifeguard is on duty yet, and it is an hour that <a href="https://dlnr.hawaii.gov/sharks/shark-safety/safety-tips/" rel="noopener">the State's shark safety tips</a> advise against.</li>
<li>Bring a light if the way from the car is a trail.</li>
"""}
SUN_FROM = {M: """<li>Sunset dates: worked out from the outline of the island (the State's map of land divisions) and the height of the islands on the horizon (US Geological Survey elevation model, from PacIOOS). A day counts when at least half of the beach sees the sun go down over the water. Trees, buildings and clouds are not in it.</li>
<li>Closing times of parks: Hawaiʻi State Parks and Hawaiʻi County, read December 26, 2026.</li>
""", R: """<li>Sunrise dates: worked out from the outline of the island (the State's map of land divisions) and the height of the islands on the horizon (US Geological Survey elevation model, and for the islets close to shore a 50 meter grid by the Hawaiʻi Mapping Research Group, both from PacIOOS). A day counts when at least half of the beach sees the sun come up over the water. Trees, buildings and clouds are not in it.</li>
"""}
# Where the hours and the answers of sunrise_asked() were read, December 28, 2026, through web search.
SUNRISE_FROM = {
    "kauai": 'Hikinaakalā: <a href="https://dlnr.hawaii.gov/dsp/files/2019/05/Hikinaakala-Brochure.pdf" rel="noopener">Hawaiʻi State Parks</a> and the <a href="https://www.nps.gov/places/wailua-complex-of-heiaus.htm" rel="noopener">National Park Service</a>. Kauaʻi County posts the hours of its beach parks at each park, and we found no list of them.',
    "maui": 'Opening times: <a href="https://www.mauicounty.gov/facilities/facility/details/hana-bay-beach-park-150" rel="noopener">Maui County</a> and <a href="https://dlnr.hawaii.gov/dsp/parks/maui/waianapanapa-state-park/" rel="noopener">Hawaiʻi State Parks</a>. Haleakalā: the <a href="https://www.nps.gov/hale/planyourvisit/haleakala-sunrise-reservations-faq.htm" rel="noopener">National Park Service</a>. We found no hours for Koki Beach and Hāmoa.',
    "oahu": 'Opening times: the <a href="https://www.honolulu.gov/dpr/park-closure-hours/" rel="noopener">City and County of Honolulu</a>, and State Parks for <a href="https://dlnr.hawaii.gov/dsp/parks/oahu/diamond-head-state-monument/" rel="noopener">Diamond Head</a> and <a href="https://dlnr.hawaii.gov/dsp/parks/oahu/kaiwi-state-scenic-shoreline/" rel="noopener">Makapuʻu</a>. The City says that its parks are typically closed from 10pm to 5am, and we found no hours by name for Sandy Beach, Makapuʻu Beach Park and Pounders.',
    "big-island": 'Opening times: <a href="https://www.parks.hawaiicounty.gov/administration/frequently-asked-questions-faqs" rel="noopener">Hawaiʻi County</a>. Mauna Kea: the <a href="https://hilo.hawaii.edu/maunakea/visitor-information/public-safety" rel="noopener">University of Hawaiʻi at Hilo</a>. We found no hours for the lookout at Pololū.',
}
# What else of ours a reader of a sunrise page wants: (address, name).
SUNRISE_MORE = {
    "kauai": (),
    "maui": (("/maui/guide/haleakala-sunrise-reservations", "Haleakalā sunrise reservations"),),
    "oahu": (("/oahu/trails/lanikai-pillbox", "Lanikai Pillbox trail"), ("/oahu/guide/diamond-head-reservations", "Diamond Head reservations")),
    "big-island": (("/big-island/guide/mauna-kea-summit-and-stargazing", "Mauna Kea summit"),),
}


def sun_more(key, m):
    """under the times: the other end of the day, and what else we have on it"""
    n = R if m is M else M
    links = [(f"/{key}/best/{key}-{n.WORD}-beaches", f"{SUN[n]['page'][key]['name']} {n.WORD} beaches by month"), *(SUNRISE_MORE[key] if m is R else ())]
    return '<p class="note">See also: ' + " &middot; ".join(f'<a href="{u}">{e(name)}</a>' for u, name in links) + ".</p>"


def page(key, isl, L, rows, all_b, style):
    show = "snorkel" if L["slug"].endswith("snorkeling-beaches") else "swim" if L["slug"].endswith("swimming-beaches") else ""
    map_li = (f'<li><a href="/?island={isl["app"]}&amp;show={show}">{e(isl["label"])} map with the {show} filter on</a></li>' if show else "")
    map_li += "".join(f'<li><a href="/?island={isl["app"]}&amp;beach={b["id"]}">{e(S.nm(b))}: conditions today</a></li>' for b in rows)
    map_html = ('<div class="grp"><h2>Beach conditions today for each one</h2>'
                '<p class="note">Each link opens the free OceanSafe map on that exact beach, with today\'s readings. No sign in.</p>'
                f'<ul class="list">{map_li}</ul></div>') if map_li else ""
    lab = isl["label"]
    url = f"{SITE}/{key}/best/{L['slug']}"
    qa = faqs(key, isl, L, rows, all_b)
    title = f"{L['title']} | OceanSafe"
    what = f"{len(rows)} {lab} beaches {L['fact'].split('. ')[0]}."
    ends = (" Lifeguard hours and the known hazard for each, with today's conditions one tap away. Not a ranking.",
            " Lifeguard hours and the known hazard for each. Not a ranking.", " Lifeguard hours and hazards for each. Not a ranking.",
            " The known hazard for each. Not a ranking.", " Not a ranking.", "")
    brief = [what, *([f"{len(rows)} {lab} beaches {L['brief']}."] if L.get("brief") else []), f"{len(rows)} {lab} beaches: {L['short'][0].lower() + L['short'][1:]}."]
    desc = pick(*(w + x for w in brief for x in ends[:4]), *(w + x for w in brief for x in ends[4:]))   # the hazard stays before the detail does
    lede = (f"{len(rows)} {lab} beaches in OceanSafe's records {L['fact']}: {names(rows)}. {some_days(L, rows)}Each one links to its "
            "page with today's wave height, wind and lifeguard hours.")
    times, day_you_go, from_what = "", DAY_YOU_GO, "These are facts from the beach records, not a recommendation or a ranking."
    m = L.get("sun")
    if m:
        p, here = SUN[m]["page"][key], "the Big Island" if key == "big-island" else lab
        (early, _), (late, _) = sun_ends(key, m)
        desc = (f"{p['name']} sunset times by month, and the dates the sun sets into the ocean at each of {len(rows)} beaches{p['or_behind']}. "
                "Lifeguard and gate hours too." if m is M else
                f"{p['name']} sunrise times by month, and the dates the sun comes up over the ocean at each of {len(rows)} beaches. Which parks open in time, too.")
        lede = (f"On {here} the sun {m.DOES} {m.elsewhere(isl['app'])} The rows give the dates for {len(rows)} beaches, most days first. They differ because "
                f"the sun {SUN[m]['does']} farther south in winter and farther north in summer. At {p['at'][0]} it {SUN[m]['does']} between {M.hour(early)} and "
                f"{M.hour(late)} through the year.")
        times, day_you_go = sun_table(key, m) + sun_more(key, m), SUN_DAY[m]
        from_what = f"The {m.WORD} dates are worked out from maps, and the rest is from the beach records. This is not a recommendation or a ranking."
    app = L.get("surf")
    if app:
        by, at = {b["id"]: b for b in all_b}, isl["page"]
        desc, lede = SS.desc(app), SS.lede(app, surf_guards(rows))
        times, day_you_go, style = SS.section(app, SURF_MORE[key]) + SS.not_first(app, lambda i: S.nm(by[i]), at), SS.DAY, style + SS.STYLE
        from_what = "The beaches are from our own records, the schools from their websites. This is not a recommendation or a ranking."
    og = L["h1"]
    ld = {"@context": "https://schema.org", "@graph": [
        {"@type": "CollectionPage", "name": og, "url": url, "dateModified": TODAY,
         "isPartOf": {"@type": "WebSite", "name": "OceanSafe", "url": SITE + "/"},
         "about": {"@type": "Place", "name": f"{lab}, Hawaiʻi"}},
        {"@type": "BreadcrumbList", "itemListElement": [
            {"@type": "ListItem", "position": 1, "name": "Home", "item": SITE + "/"},
            {"@type": "ListItem", "position": 2, "name": f"{lab} beach lists", "item": f"{SITE}/{key}/best/"},
            {"@type": "ListItem", "position": 3, "name": og, "item": url}]},
        {"@type": "ItemList", "itemListElement": [
            {"@type": "ListItem", "position": n + 1, "name": S.nm(b), "url": f"{SITE}{isl['page'](b['id'])}"}
            for n, b in enumerate(rows)]},
        {"@type": "FAQPage", "mainEntity": [
            {"@type": "Question", "name": q, "acceptedAnswer": {"@type": "Answer", "text": a}} for q, a in qa]}]}

    items, last = {False: "", True: ""}, False       # True: the park is closed at sunset (sunrise) on most days
    for b in rows:
        last = bool(m) and m.shut_out(isl["app"], b["id"])
        sh = S.shore(b)
        bits = [T.clean(b["r"]), T.row_hours(lg(b))]
        if T.sheltered(b) and not m: bits.append("Reef or breakwater in front")
        if sh in ("north", "west"): bits.append(f"{sh.capitalize()} facing: big surf is common in winter")
        line = f'<span class="rd">{e(" · ".join(bits))}</span>'
        about = [L["line"](b)] if L.get("line") else [said(b, L["say"])] if L.get("say") else [SS.spot(app, b["id"]), SS.wave_line(app, b["id"])] if app else []
        line += "".join(f'<span class="rd" style="display:block;margin-top:3px">{e(x)}</span>' for x in about if x)
        if warn(b): line += f'<span class="rd hz">Hazard warning: {e(hazard(b))}</span>'
        if b["id"] in T.LIST_NOTES: line += f'<span class="rd hz">{e(T.LIST_NOTES[b["id"]])}</span>'
        items[last] += (f'<a class="row" href="{isl["page"](b["id"])}"><span class="rdot {"ra" if warn(b) else "rn"}"></span>'
                  f'<span class="rmain"><span class="rnm">{e(S.nm(b))}</span>{line}</span><span class="rarrow">→</span></a>')
    shut_html = f'<div class="grp"><h2>The view is there, but on most days {e(m.SHUT)}</h2>{items[True]}</div>\n' if items[True] else ""
    winter = ""
    shores = [s for s in ("north", "west") if any(S.shore(b) == s for b in rows)]
    if shores:
        winter = ('<div class="grp"><h2>In winter, November through April</h2>'
                  + "".join(f'<blockquote class="q">{e(S.SHORE_LABEL[s])}: {e(S.SEASONS["winter"]["lines"][s])}'
                            f'<cite>Hawaiʻi Ocean Safety, State of Hawaiʻi</cite></blockquote>' for s in shores)
                  + f'<p class="note">More in <a href="/seasons/{key}-beaches-in-winter">{e(lab)} beaches in winter</a>.</p></div>')
    faq_html = ('<section class="faq grp"><h2>Questions visitors ask</h2><dl>'
                + "".join(f"<dt>{e(q)}</dt><dd>{e(a)}</dd>" for q, a in qa) + "</dl></section>")
    agency_html = (f'<a href="{AGENCY[key][1]}" rel="noopener">{e(AGENCY[key][0])}</a>' if AGENCY[key][1] else e(AGENCY[key][0]))
    review_note = ("Check the lifeguard tower and posted signs when you arrive." if key in REVIEWED else
                   f"{e(lab)} records have not had a local human review yet, so check the lifeguard tower and posted signs when you arrive.")
    others = " &middot; ".join(f'<a href="/{key}/best/{o["slug"]}">{e(o["h1"].split(":")[0])}</a>'
                               for o in LISTS[key] if o["slug"] != L["slug"])
    left = left_out(all_b, L)
    left_html = f'<p class="note">{e(left)}</p>\n' if left else ""
    # the same towers on paper: the sheet of scripts/build_beach_map_pages.py
    paper = "" if not L["slug"].endswith("-beaches-with-lifeguards") else (
        f'<p class="note">To print: <a href="/{key}/beach-map">a map of {len(all_b)} {e("Big Island" if key == "big-island" else lab)} beaches '
        'on one sheet, lifeguard towers marked</a>.</p>\n')
    return T.HEAD.format(title=e(fit(title.replace("Hawaiʻi Island", "Big Island"))), desc=e(desc), url=url, og=e(og), ld=json.dumps(ld, ensure_ascii=False),
                         style=style, robots="") + f"""<body>
<div class="wrap">
<header class="top"><a href="/?island={isl['app']}"><img class="logo" src="/icons/logo-128.webp" width="42" height="42" alt=""><span class="brand">OceanSafe<small>{e(lab)} Beach Lists</small></span></a></header>
<nav class="crumb"><a href="/">Home</a> &rsaquo; <a href="/{key}/best/">{e(lab)} beach lists</a> &rsaquo; {e(L['short'])}</nav>
<h1>{e(L['h1'])}</h1>
<p class="lede">{e(lede)}</p>
<p class="upd">Updated {human(TODAY)}</p>
<p class="note">{from_what} {review_note}</p>
{left_html}<div class="legend">
  <span><span class="sw" style="background:#0f4c5c"></span> Beach page</span>
  <span><span class="sw a"></span> Carries a hazard warning in the app</span>
</div>
{paper}<div class="grp">{items[False]}</div>
{shut_html}{times}{winter}
<div class="grp"><h2>On the day you go</h2>
<ul class="list">
<li>Read the <a href="https://www.weather.gov/hfo/" rel="noopener">National Weather Service Honolulu</a> surf forecast and look for an advisory or warning.</li>
{day_you_go}</ul></div>
{map_html}
{faq_html}
<a class="cta" href="/?island={isl['app']}">See {e(lab)} beaches live in OceanSafe →<small>Today's conditions for all {len(all_b)} {e(lab)} beaches in the app. Free, no signup</small></a>
<div class="grp"><h2>Where this comes from</h2><ul class="list">
<li>Lifeguard towers and hours: {agency_html} and the State of Hawaiʻi <a href="{T.STATE_LIST}" rel="noopener">list of lifeguarded beaches</a>.</li>
<li>Winter surf lines: <a href="{S.STATE_SEASONS}" rel="noopener">Hawaiʻi's Surf Seasons</a>, Hawaiʻi Ocean Safety, State of Hawaiʻi.</li>
<li>Activities, the direction a beach faces, reefs in front and hazard warnings: OceanSafe's own beach records.</li>
{SS.sources(app) if app else ""}{SUN_FROM[m] if m else ""}{f"<li>{SUNRISE_FROM[key]} All read December 28, 2026, through web search.</li>" + chr(10) if m is R else ""}</ul></div>
<footer>
<p><strong>OceanSafe</strong> is a free, no-login ocean guide for Hawaiʻi visitors. We describe conditions and patterns and don't certify any beach as safe. Always follow posted signs, county lifeguards, and <a href="https://www.weather.gov/hfo/" rel="noopener">weather.gov</a>.</p>
<p style="margin-top:8px">More {e(lab)} lists: {others} &middot; <a href="{isl['hub']}">{e(lab)} beaches today</a> &middot; <a href="/seasons/{key}-beaches-in-winter">{e(lab)} in winter</a></p>
</footer>
</div>
</body>
</html>
"""


HUB_TITLE = {"kauai": "Kauaʻi beach lists: lifeguards, snorkeling, swimming", "maui": "Maui beach lists: lifeguards, snorkeling, swimming, sunsets",
             "oahu": "Oʻahu beach lists: lifeguards, snorkeling and Waikīkī", "big-island": "Big Island beach lists: lifeguards, snorkeling, swimming"}


def hub(key, isl, made, style):
    lab = isl["label"]
    url = f"{SITE}/{key}/best/"
    ld = {"@context": "https://schema.org", "@graph": [
        {"@type": "CollectionPage", "name": f"{lab} beach lists", "url": url, "dateModified": TODAY,
         "isPartOf": {"@type": "WebSite", "name": "OceanSafe", "url": SITE + "/"}},
        {"@type": "ItemList", "itemListElement": [
            {"@type": "ListItem", "position": n + 1, "name": L["h1"], "url": f"{SITE}/{key}/best/{L['slug']}"}
            for n, (L, _) in enumerate(made)]}]}
    rows = "".join(f'<a class="row" href="/{key}/best/{L["slug"]}"><span class="rdot rn"></span><span class="rmain">'
                   f'<span class="rnm">{e(L["h1"])}</span><span class="rd">{e(SS.hub_line(L["surf"], r)) if L.get("surf") else f"""{len(r)} {e(lab)} records that {e(L["fact"].split(". ")[0])}"""}</span></span>'
                   '<span class="rarrow">→</span></a>' for L, r in made)
    return T.HEAD.format(title=e(HUB_TITLE[key]),
                         desc=e(f"{lab} beaches grouped by one fact from the beach records: lifeguard towers, a reef in front, "
                                "snorkeling, swimming, which way they face. Not a ranking."),
                         url=url, og=e(f"{lab} beach lists"), ld=json.dumps(ld, ensure_ascii=False), style=style, robots="") + f"""<body>
<div class="wrap">
<header class="top"><a href="/?island={isl['app']}"><img class="logo" src="/icons/logo-128.webp" width="42" height="42" alt=""><span class="brand">OceanSafe<small>{e(lab)} Beach Lists</small></span></a></header>
<h1>{e(lab)} beach lists</h1>
<p class="lede">Each list groups {e(lab)} beaches by one fact from their record, such as a lifeguard tower or a reef in front. They are not a ranking. Every row links to a page with today's conditions.</p>
<p class="upd">Updated {human(TODAY)}</p>
<div class="grp">{rows}</div>
<footer><p><strong>OceanSafe</strong> is a free, no-login ocean guide for Hawaiʻi visitors. We don't certify any beach as safe. Always follow posted signs, county lifeguards, and <a href="https://www.weather.gov/hfo/" rel="noopener">weather.gov</a>.</p>
<p style="margin-top:8px"><a href="{isl['hub']}">{e(lab)} beaches today</a> &middot; <a href="/seasons/">Beaches by season</a></p></footer>
</div>
</body>
</html>
"""


EXTRA_STYLE = S.EXTRA_STYLE + (".upd{font-size:13px;font-weight:600;color:#0f4c5c;margin-top:8px}"
                               ".rd.hz{display:block;color:#92400e;margin-top:3px}\n")


def build():
    """{path: html} for every list page and hub, and the URLs for the sitemap."""
    style = T.hub_style() + EXTRA_STYLE
    pages, urls = {}, []
    for key, isl in ISLANDS.items():
        beaches = [b for b in S.beaches_for(key) if isinstance(b.get("lat"), (int, float)) and has_page(key, b)]
        made = []
        for L in LISTS[key]:
            rows = members(key, beaches, L)
            if not rows: sys.exit(f"{key}/{L['slug']}: no beach meets the fact")
            pages[f"{key}/best/{L['slug']}.html"] = page(key, ISLANDS[key], L, rows, beaches, style)
            urls.append(f"{SITE}/{key}/best/{L['slug']}")
            made.append((L, rows))
        pages[f"{key}/best/index.html"] = hub(key, isl, made, style)
        urls.append(f"{SITE}/{key}/best/")
    return pages, urls


def link_today_pages():
    """Rewrite the "On these lists" chips on each Maui and Oʻahu beach page, leaving the rest of the page alone."""
    n = 0
    for key, isl in T.ISLANDS.items():
        for bid, links in lists_for(key, [b for b in S.beaches_for(key) if isinstance(b.get("lat"), (int, float))]).items():
            p = ROOT / key / "today" / f"{bid}.html"
            if not p.exists():
                continue
            old = p.read_text(encoding="utf-8")
            block = (f'<div class="crosslinks">\n  <div class="lbl">On these {T.e(isl["label"])} beach lists</div>\n  <div class="chips">'
                     + "".join(f'<a class="chip" href="{u}">{T.e(t)}</a>' for t, u in links) + "</div>\n</div>\n")
            bare = re.sub(r'<div class="crosslinks">\n  <div class="lbl">On these [^<]*</div>\n.*?</div>\n</div>\n', "", old, flags=re.S)
            new = re.sub(r'(<div class="crosslinks">\n  <div class="lbl">More [^<]*</div>\n.*?</div>\n</div>\n)',
                         lambda m: m[1] + block, bare, count=1, flags=re.S)
            assert block in new, f"{p}: no place for the list chips"
            if new != old:
                p.write_text(new, encoding="utf-8")
                n += 1
    return n


def main():
    write = "--check" not in sys.argv
    pages, urls = build()
    for p, h in pages.items():
        T.check(p, h)
    if write:
        for p, h in pages.items():
            (ROOT / p).parent.mkdir(parents=True, exist_ok=True)
            T.write_page(ROOT / p, h)
        added = T.update_sitemap(urls)
        print(f"built {len(pages)} list pages; {added} new sitemap entries; {link_today_pages()} beach pages relinked")
    else:
        print(f"check passed: {len(pages)} list pages")


if __name__ == "__main__":
    main()
