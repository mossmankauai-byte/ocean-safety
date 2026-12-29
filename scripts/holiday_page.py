#!/usr/bin/env python3
"""What is open on New Year's Day, Thanksgiving and Christmas Day: the data and the words of /hawaii/open-on-holidays.

One page for the four islands, made from what we have read anyway. The parks, gardens and museums come from their cards and from
scripts/data/hours_read.json, through scripts/opening_hours.py, so that this page and the page of each place say the same. Places without a
card, the big shops and the buses are in scripts/data/holiday_facts.json, each with where it was read. Beach closures come from
scripts/closures.py, the days of box jellyfish from scripts/jellyfish.py, the first sunrise of the year from scripts/sunrise_months.py.

The page turns by itself, which is why the daily job builds it and why every function takes the day. From NEAR days before one of the three
until the day is over, that day has the title, the opening lines and the first column. For the rest of the year the page opens with the
holidays of the year, on which offices close.

Nothing read about a day means "Ask", never open. No market and no restaurant is called open: we have not read what they do.

Check: python3 scripts/test_holiday_page.py
"""
import datetime
import json
import pathlib
import re
import subprocess
import sys
import unicodedata

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
import build_best_pages as B  # noqa: E402
import build_near_pages as N  # noqa: E402
import build_season_pages as S  # noqa: E402
import build_today_pages as T  # noqa: E402
import closures as C  # noqa: E402
import jellyfish as J  # noqa: E402
import market_times as MT  # noqa: E402
import opening_hours as OH  # noqa: E402
import sunrise_months as SM  # noqa: E402

ROOT, SITE, e = T.ROOT, T.SITE, T.e
FACTS = json.loads((ROOT / "scripts/data/holiday_facts.json").read_text(encoding="utf-8"))
SHUT = json.loads((ROOT / "scripts/data/places_closed.json").read_text(encoding="utf-8"))
READ = datetime.date.fromisoformat(FACTS["read"])
SLUG = "open-on-holidays"
NEAR = 45                                        # so many days ahead the page is about the next of the three
ISLANDS = {"kauai": "kauai", "maui": "maui", "oahu": "oahu", "hawaii": "big-island"}       # the island in the records, its folder
EVE = {"new_year": "new_years_eve", "christmas": "christmas_eve", "thanksgiving": "before_thanksgiving"}
GROUP = {"federal": "Federal", "state": "State"}
# The places most people ask about, in the order of a sentence, by their id or by their name in holiday_facts.json.
FAME = [("oahu", "diamond_head", "Diamond Head"), ("oahu", "Hanauma Bay", "Hanauma Bay"), ("oahu", "pearl_harbor", "Pearl Harbor"),
        ("oahu", "bishop_museum", "Bishop Museum"), ("oahu", "iolani_palace", "ʻIolani Palace"),
        ("oahu", "polynesian_cultural_center", "the Polynesian Cultural Center"), ("oahu", "kualoa_ranch", "Kualoa Ranch"),
        ("hawaii", "Hawaiʻi Volcanoes National Park", "Hawaiʻi Volcanoes National Park"), ("maui", "Haleakalā National Park", "Haleakalā National Park"),
        ("oahu", "honolulu_zoo", "the Honolulu Zoo"), ("oahu", "waikiki_aquarium", "the Waikīkī Aquarium"),
        ("oahu", "dole_plantation", "the Dole Plantation"), ("maui", "maui_ocean_center", "Maui Ocean Center")]
# Four columns have to fit a phone of 360 px: fixed widths, and "Thanksgiving" is the longest word that a column of days holds.
STYLE = ("table.hol{table-layout:fixed}table.hol td,table.hol th{padding:7px 3px 7px 7px;font-size:13px;vertical-align:top}table.hol th{font-size:clamp(10px,2.9vw,11.5px);text-transform:none;letter-spacing:0}"
         "table.hol th:first-child{width:29%}table.hol.day td:nth-child(2){font-weight:600}table.hol.cal th:nth-child(2){width:48%}\n")


# ── the days ────────────────────────────────────────────────────────────────
def coming(today):
    """[(which of the three, its next date)], the soonest first. The day itself still counts."""
    out = []
    for k in OH.BIG:
        d = OH.HOLIDAYS[k][2](today.year)
        out.append((k, d if d >= today else OH.HOLIDAYS[k][2](today.year + 1)))
    return sorted(out, key=lambda x: x[1])


def near(today):
    """the one of the three the page is about, or None in the rest of the year"""
    k, d = coming(today)[0]
    return (k, d) if (d - today).days <= NEAR else None


def long_day(d):
    return f"{OH.DAYS[d.weekday()]}, {d:%B} {d.day}"


def short_day(d, year=True):
    return f"{d:%a} {d:%b} {d.day}{f', {d.year}' if year else ''}"


# ── the places ──────────────────────────────────────────────────────────────
_EXPORT = {}


def exported():
    """The activity and market cards with their hours read into days and times, by the app's own reader."""
    if not _EXPORT: _EXPORT.update(json.loads(subprocess.check_output(["node", str(ROOT / "scripts/export_places.mjs")])))
    return _EXPORT


def value(app, p, x, d):
    """closed, open, ask, short, noon or [from, to] for a place with a card, on one of the three days"""
    return OH.special(p, x, d, d)[d][1]


def says(x, k, d):
    """what the place itself says of the day (not what its regular week would make of it), or None"""
    on = x.get("on", {})
    v = on.get(d.isoformat()) or on.get(k) or next((on[g] for g in OH.GROUPS if g in on and k in OH.GROUPS[g]), None) or ("open" if x.get("all_year") else None)
    return None if v == "ask" else v


def is_open(v):
    return v not in ("closed", "ask")


def hours(v):
    return f"{OH.clock(v[0])} to {OH.clock(v[1])}"


def cell(v, p=None, d=None):
    """What stands in the table: the hours where the card has exact ones for that weekday"""
    if isinstance(v, (list, tuple)): return hours(v)
    if v == "open" and p and OH.exact(p): return hours(OH.from_monday(p["week"])[d.weekday()][0])
    return {"closed": "Closed", "ask": "Ask", "open": "Open", "short": "Closes early", "noon": "Until noon"}.get(v, v)


def page_of(app, pid, kind="activities"):
    return f"/{ISLANDS[app]}/{kind}/{pid.replace('_', '-')}"


def island(app, days):
    """(the rows, the other places by what we know of them) for one island. A row is a place that says something of at least one of the three."""
    rows, rest = [], {"week": [], "nth": [], "park": [], "ask": []}
    in_shops = {s.get("act") for s in FACTS["shops"]}
    for p in exported()[app]["acts"]:
        x = OH.entry(app, p["id"])
        if not x or x.get("show") or p["id"] in in_shops: continue
        one = {"id": p["id"], "name": N.F.name_of(p["name"]), "link": page_of(app, p["id"]), "tel": OH.phone(p, x),
               "v": {k: value(app, p, x, d) for k, d in days}}
        one["cells"] = {k: cell(one["v"][k], p, d) for k, d in days}
        if any(says(x, k, d) for k, d in days): rows.append(one)
        elif one["v"][days[0][0]] == "closed": rest["week" if OH.from_monday(p.get("week"))[days[0][1].weekday()] == [] else "nth"].append(one)
        else: rest["park" if x.get("park") else "ask"].append(one)
    for f in FACTS["places"][app]:
        rows.append({"id": f["name"], "name": f["name"], "link": f["link"], "tel": "", "fact": f, "v": {k: f[k] for k, _ in days}, "cells": {k: cell(f[k]) for k, _ in days}})
    first = days[0][0]
    return (sorted(rows, key=lambda r: ({"closed": 1, "ask": 2}.get(r["v"][first], 0) if isinstance(r["v"][first], str) else 0, plain(r["name"]))),
            {w: sorted(v, key=lambda r: plain(r["name"])) for w, v in rest.items()})


def plain(s):
    """for the order of names: without ʻokina and kahakō"""
    return "".join(c for c in unicodedata.normalize("NFD", s) if c.isalnum() or c == " ").lower()


def nth(d):
    """the first Saturday of the month"""
    return f"{['first', 'second', 'third', 'fourth', 'fifth'][(d.day - 1) // 7]} {OH.DAYS[d.weekday()]} of the month"


def link(href, text):
    away = "" if href.startswith("/") else ' rel="noopener"'
    return f'<a href="{e(href)}"{away}>{e(text)}</a>'


def named(rows, tel=False):
    """the names of places as links in a sentence, with the number to call where we have one"""
    if tel and any(r["tel"] for r in rows): return "; ".join(link(r["link"], r["name"]) + (f", {r['tel']}" if r["tel"] else "") for r in rows)
    return C.listed([link(r["link"], r["name"]) for r in rows])


def head(days):
    return "<tr><th></th>" + "".join(f"<th>{e(OH.called(k))}<br>{d:%b} {d.day}, {d.year}</th>" for k, d in days) + "</tr>"


def table(rows, days):
    """`rows` as [(the first cell in HTML, {holiday: words})]"""
    return ('<table class="rd hol day"><tbody>' + head(days) + "".join(f"<tr><td>{first}</td>" + "".join(f"<td>{e(cells[k])}</td>" for k, _ in days) + "</tr>" for first, cells in rows)
            + "</tbody></table>")


def island_block(app, days, on):
    rows, rest = island(app, days)
    out = f'<div class="grp" id="{ISLANDS[app]}"><h2>{e(J.LABEL[app])}: sights and parks</h2>'
    out += table([(link(r["link"], r["name"]), r["cells"]) for r in rows], days)
    said = [f'{link(r["link"], r["name"])}: {e(r["fact"]["note"])} ({link(r["fact"]["src"], r["fact"]["label"])}).' for r in rows if r.get("fact", {}).get("note")]
    if said: out += f'<p class="note">{" ".join(said)}</p>'
    if on and rest["week"]: out += f'<p class="note">Closed that day anyway, because it is a {OH.DAYS[days[0][1].weekday()]}: {named(rest["week"])}.</p>'
    if on and rest["nth"]: out += f'<p class="note">Closed that day anyway, because it is the {nth(days[0][1])}: {named(rest["nth"])}.</p>'
    if not on: rest["ask"] = sorted(rest["ask"] + rest["week"] + rest["nth"], key=lambda r: plain(r["name"]))
    if rest["park"]:
        out += (f'<p class="note">Parks and lookouts for which we found no holiday closing in the notices of the {"City" if app == "oahu" else "County"} and the State on '
                f'{C.human(C.READ)}: {named(rest["park"])}.</p>')
    if rest["ask"]: out += f'<p class="note">We found nothing about the three days for these, so call or look at their website: {named(rest["ask"], tel=True)}.</p>'
    for x in SHUT.get(app, []):
        if x["state"] == "for_now" and x.get("card") and x["name"].split()[0] not in out: out += f'<p class="note">{e(x["line"])}</p>'
    return out + "</div>"


# ── shops, buses ────────────────────────────────────────────────────────────
def shops_block(days):
    rows = [(e(s["name"]) + (f'<br><span class="rd">{e(s["where"])}</span>' if s.get("where") else ""), {k: cell(s[k]) for k, _ in days}) for s in FACTS["shops"]]
    notes = "".join(f'<li><strong>{e(s["name"])}:</strong> {e(s["note"])} Read at: {", ".join(link(u, w) for w, u in s["srcs"])}.</li>' for s in FACTS["shops"])
    return (f'<div class="grp" id="shops"><h2>Supermarkets, shops and malls</h2>{table(rows, days)}'
            '<p class="note">Open means open in most stores, often with shorter hours. Look up your store before you drive.</p>'
            f'<ul class="list">{notes}</ul>'
            f'<p class="note">We found no holiday hours for {C.listed(FACTS["malls_ask"])}. Their shops and restaurants keep hours of their own.</p></div>')


def bus_block():
    return ('<div class="grp" id="buses"><h2>Buses and the rail</h2><ul class="list">'
            + "".join(f'<li><strong>{e(b["name"])}:</strong> {e(b["say"])}. Read at: {link(b["src"], b["label"])}.</li>' for b in FACTS["buses"]) + "</ul></div>")


# ── beaches ─────────────────────────────────────────────────────────────────
def jelly_window(d):
    """(first, last) of the stretch of box jellyfish days that holds the day, or None"""
    for m in J.windows((d - datetime.timedelta(45)).isoformat(), months=3):
        a, z = m + J.days(J.FIRST), m + J.days(J.LAST)
        if a <= d <= z: return a, z
    return None


def beach_block(days, on):
    k, d = days[0]
    name = OH.called(k)
    pages = " &middot; ".join(link(f"/hawaii/{C.SLUG[a]}", J.LABEL[a]) for a in ISLANDS)
    out = ('<div class="grp" id="beaches"><h2>Beaches and lifeguards</h2><ul class="list">'
           f'<li>In the notices of the four counties and the State we found one beach that shuts for a holiday: {link("/oahu/today/hanauma_bay", "Hanauma Bay")}, on Christmas Day and '
           f'New Year\'s Day. Beach parks that are closed for other reasons: {pages}.</li>'
           f'<li>{link("/oahu/today/bellows", "Bellows")} on Oʻahu is open to the public on weekends and holidays only '
           f'({link("https://www.honolulu.gov/dpr/dpr-news/bellows-closure-in-july/", "City Parks")}).</li>'
           f'<li>Honolulu says that its lifeguard towers are staffed 365 days a year ({link("https://emergencyservices.honolulu.gov/kahe-point-tower-saves-lives-in-first-month-of-service/", "City release of 2023")}). '
           f'Hawaiʻi County puts lifeguards at Spencer, Onekahakaha, Leleiwi and Carlsmith on weekends and holidays ({link("https://www.parks.hawaiicounty.gov/administration/frequently-asked-questions-faqs", "County Parks")}). '
           f'Kauaʻi and Maui name no other hours for a holiday. The hours at each beach: {link("/hawaii/lifeguarded-beaches", "lifeguarded beaches")}.</li>')
    if on and (w := jelly_window(d)):
        out += (f'<li>{e(name)} falls into the days after a full moon on which box jellyfish most often come in, {J.stretch(*w)}, above all on south facing shores of Oʻahu. '
                f'Look for the signs and ask the lifeguard: {link(J.PAGE, "box jellyfish calendar")}.</li>')
    return out + (f'<li>From November to April the biggest waves come from the north and northwest. Read the alerts that morning: {link("/hawaii/high-surf-warning-today", "high surf warnings today")}.</li></ul></div>')


def sunrise_block(d):
    """The first sunrise of the year: where the sun comes up over the water, without the beaches that carry a hazard mark"""
    said = []
    for app, k in ISLANDS.items():
        sea = B.sun_into(k, B.sun_rows(k, SM), 1, SM).get("ocean", [])
        rows = [b for b in sea if not B.warn(b)]
        page = link(f"/{k}/best/{k}-sunrise-beaches", "sunrise beaches")
        if not rows:
            none = "the beaches where it does all carry a hazard warning" if sea else "it does so at none of the beaches on our list"
            said.append(f'<li><strong>{e(J.LABEL[app])}:</strong> {none}. All {page}.</li>')
            continue
        pins = SM.load(app)
        at = sorted(SM.clock(1, *pins[b["id"]]["pin"]) for b in rows)
        early, late = SM.M.hour(at[0], True), SM.M.hour(at[-1], True)
        far = [name for i, name in SM.FAR.items() if any(SM.M.into(pins[b["id"]])[0] == i for b in rows)]
        said.append(f'<li><strong>{e(J.LABEL[app])}, {early}{"" if early == late else f" to {late}"}:</strong> {C.listed([link(S.ISLANDS[k]["page"](b["id"]), S.nm(b)) for b in rows])}. '
                    + (f"It can come up behind {' or '.join(far)}, far off on the horizon. " if far else "") + f"All {page}.</li>")
    return (f'<div class="grp" id="sunrise"><h2>The first sunrise of {d.year}</h2><p class="note">Where the sun comes up over the water on January 1, worked out from the outline and the heights of the islands. '
            f'Clouds can still hide it. No lifeguard is on duty at that hour, so watch from the sand.</p><ul class="list">{"".join(said)}</ul></div>')


# ── markets, the day before ─────────────────────────────────────────────────
def markets(app, d):
    """the farmers markets with a regular day on the date's weekday"""
    dow = (d.weekday() + 1) % 7
    return [(p, MT.on(p, dow)) for p in exported()[app]["markets"] if MT.on(p, dow)]


def market_block(k, d):
    rows = ""
    for app in ISLANDS:
        got = sorted(markets(app, d), key=lambda x: (x[1][0], x[0]["name"]))
        said = [link(page_of(app, p["id"], "markets"), N.F.name_of(p["name"])) + ", " + MT.span(*at).replace(":00 ", " ") for p, at in got]
        if said: rows += f'<li><strong>{e(J.LABEL[app])}:</strong> {"; ".join(said)}.</li>'
    none = [J.LABEL[a] for a in ISLANDS if not markets(a, d)]
    return (f'<div class="grp" id="markets"><h2>Farmers markets</h2><p class="note">These have a regular day on a {OH.DAYS[d.weekday()]}. We have not read what they do on {e(OH.called(k))}, so ask the market first.</p>'
            f'<ul class="list">{rows}</ul>' + (f'<p class="note">On {C.listed(none)} our map has none with a regular day on a {OH.DAYS[d.weekday()]}.</p>' if none else "") + "</div>")


def day_before(k, d):
    """[(island, name, link, what it does)] on the day before, from the cards and the closures table"""
    eve, out = d - datetime.timedelta(1), []
    for app in ISLANDS:
        for p in exported()[app]["acts"]:
            x = OH.entry(app, p["id"])
            if not x or x.get("show"): continue
            v = OH.special(p, x, eve, eve).get(eve, ("", ""))[1]
            if not v or v in ("open", "ask") or OH.from_monday(p.get("week"))[eve.weekday()] == []: continue
            out.append((app, N.F.name_of(p["name"]), page_of(app, p["id"]), {"closed": "closed", "noon": "until noon", "short": "closes early"}.get(v) if isinstance(v, str) else hours(v)))
        out += [(app, f["name"], f["link"], f["eves"][EVE[k]]) for f in FACTS["places"][app] if EVE[k] in f.get("eves", {})]
        for x in C.DATA["islands"][app].get("days", []):
            if x.get("until") == eve.isoformat(): out.append((app, x["name"], f"/hawaii/{C.SLUG[app]}", x["say"].split(" on ")[0]))
    return out


def eve_block(k, d):
    eve, got = d - datetime.timedelta(1), day_before(k, d)
    if not got: return ""
    rows = ""
    for app in ISLANDS:
        mine = [x for x in got if x[0] == app]
        if mine: rows += f'<li><strong>{e(J.LABEL[app])}:</strong> ' + "; ".join(f"{link(h, n)}, {e(w)}" for _, n, h, w in mine) + ".</li>"
    return (f'<div class="grp" id="day-before"><h2>The day before, {long_day(eve)}</h2><p class="note">These close early or stay shut on the day before, by their own websites. The others gave no other hours.</p>'
            f'<ul class="list">{rows}</ul></div>')


# ── the holidays of the year ────────────────────────────────────────────────
def day_off(k, y):
    """(the day off, the holiday itself) for a holiday in year y, or None in a year that has none"""
    d = OH.HOLIDAYS[k][2](y)
    return (OH.observed(d), d) if d else None


def who(k):
    return tuple(g for g in GROUP if k in OH.GROUPS[g])


def calendar(year):
    """[(the day off, [holidays by key and year], who)] for one year, New Year's Day of the next one too when its day off falls into this one"""
    got = {}
    for y in (year, year + 1):
        for k in OH.HOLIDAYS:
            if not who(k) or not day_off(k, y): continue
            off, _ = day_off(k, y)
            if off.year == year or (y == year and k == "new_year"): got.setdefault((off, who(k)), []).append((k, y))
    return [(off, ks, w) for (off, w), ks in sorted(got.items())]


def smaller():
    """[(island, card, the smaller holidays on which it closes, in words)] for the places on our map that name one, by name"""
    out = []
    for app in ISLANDS:
        for p in exported()[app]["acts"]:
            on = (OH.entry(app, p["id"]) or {}).get("on", {})
            groups = [GROUP[g] if g == "state" else g for g in ("state", "federal") if on.get(g) == "closed"]
            keys = [k for k in OH.HOLIDAYS if on.get(k) == "closed" and k not in OH.BIG and k not in EVE.values()]
            days = [OH.HOLIDAYS[k][0] for k in sorted(keys, key=lambda k: OH.HOLIDAYS[k][2](READ.year + 1))]
            if groups: out.append((app, p, f"every {' and '.join(groups)} holiday"))
            elif days: out.append((app, p, C.listed(days)))
    return sorted(out, key=lambda x: plain(N.F.name_of(x[1]["name"])))


def calendar_rows(year):
    """[(the day off, the names, the holiday itself where that is another day, who has it)]"""
    return [(off, C.listed([OH.called(k) + (f" {y}" if y != year else "") for k, y in ks]), [d for k, y in ks for d in [day_off(k, y)[1]] if d != off], w) for off, ks, w in calendar(year)]


def calendar_block(year):
    rows = "".join(f'<tr><td>{short_day(off, off.year != year)}</td><td><strong>{e(names)}</strong>' + (f"<br>The day itself is {long_day(real[0])}." if real else "")
                   + f'</td><td>{"Both" if len(w) == 2 else GROUP[w[0]] + " only"}</td></tr>' for off, names, real, w in calendar_rows(year))
    shut = "".join(f'<li>{link(page_of(a, p["id"]), N.F.name_of(p["name"]))}, {e(J.LABEL[a])}: {e(says)}.</li>' for a, p, says in smaller())
    return (f'<div class="grp" id="calendar"><h2>State and federal holidays in {year}</h2><table class="rd hol cal"><tbody><tr><th>Day off</th><th>Holiday</th><th>Who has it</th></tr>{rows}</tbody></table>'
            f'<p class="note">From the lists of the {link(FACTS["official"]["federal"]["src"], FACTS["official"]["federal"]["label"])} and the {link(FACTS["official"]["state"]["src"], FACTS["official"]["state"]["label"])}. '
            f'These places on our map close on smaller holidays too. Where the day itself falls on a weekend, ask which of the two days it is.</p><ul class="list">{shut}</ul></div>')


def offices(k, d):
    """what offices, post and banks do, in one or two sentences"""
    off = OH.observed(d)
    if off == d: return f"State, county and federal offices and the post offices are closed on {long_day(d)}, and so are most banks."
    way = "Friday before" if off < d else "Monday after"
    return (f"{OH.called(k)} is a {OH.DAYS[d.weekday()]}, so State, county and federal offices have the {way} off, {off:%B} {off.day}. "
            + ("The post offices and the Federal Reserve Banks stay open that Friday." if off < d else "The post offices and most banks close that Monday too."))


def office_block(k, d):
    return (f'<div class="grp" id="offices"><h2>Offices, post and banks</h2><p class="note">{e(offices(k, d))} Read at: {link("https://about.usps.com/newsroom/events/", "Postal Service")}, '
            f'{link("https://www.frbservices.org/about/holiday-schedules/", "Federal Reserve")}.</p></div>')


# ── the opening lines and the questions ─────────────────────────────────────
def famous(k, days):
    """(closed, open) among the places most people ask about"""
    at = {(app, r["id"]): r["v"] for app in ISLANDS for r in island(app, days)[0]}
    shut = [say for app, i, say in FAME if at[app, i][k] == "closed"]
    up = [say for app, i, say in FAME if is_open(at[app, i][k])]
    return shut, up


def shop(name):
    return next(s for s in FACTS["shops"] if s["name"] == name)


def stores(k):
    """(open, closed) supermarkets, by the names of a sentence"""
    food = [s for s in FACTS["shops"] if s.get("food")]
    say = lambda s: s.get("say", s["name"])       # noqa: E731
    return [say(s) for s in food if s[k] == "open" or isinstance(s[k], list)], [say(s) for s in food if s[k] == "closed"]


def are(names):
    return f"{C.listed(names)} {'is' if len(names) == 1 and ',' not in names[0] and not names[0].endswith('Stores') else 'are'}"


def groceries(k):
    """which supermarkets are open and which are closed, in a sentence"""
    up, shut = stores(k)
    some = [s["name"] for s in FACTS["shops"] if s.get("food") and s[k] == "Some stores"]
    shut += ["Costco"] if shop("Costco")[k] == "closed" else []
    out = ([f"{are(up)} open"] if up else []) + ([f"some {C.listed(some)} stores are open"] if some else []) + ([f"{are(shut)} closed"] if shut else [])
    return out[0] + "." if len(out) == 1 else ", ".join(out[:-1]) + f", and {out[-1]}."


def other_shops(k):
    """the shops that are no supermarkets and open on the day"""
    up = [s["name"] for s in FACTS["shops"] if not s.get("food") and (s[k] == "open" or isinstance(s[k], list))]
    return f" {are(up)} open too." if up else ""


def closed_by_island(k, days):
    out = []
    for app in ISLANDS:
        names = [r["name"] for r in island(app, days)[0] if r["v"][k] == "closed"]
        if names: out.append(f"{J.LABEL[app]}: {C.listed(names)}.")
    return " ".join(out)


def open_by_island(k, days):
    out = []
    for app in ISLANDS:
        names = [r["name"] for r in island(app, days)[0] if is_open(r["v"][k])]
        if names: out.append(f"{J.LABEL[app]}: {C.listed(names)}.")
    return " ".join(out)


def questions(days, on, today):
    k, d = days[0]
    name, first = OH.called(k), f"{OH.called(k)}, {long_day(d)}, {d.year}" if on else OH.called(k)
    year = d.year
    row = {(app, r["id"]): r for app in ISLANDS for r in island(app, days)[0]}
    early = on and k == "new_year" and today < d and any(x.get("until") == (d - datetime.timedelta(1)).isoformat() for a in ISLANDS for x in C.DATA["islands"][a].get("days", []))
    say = lambda v: "closed" if v == "Closed" else f"open from {v}" if re.match(r"[\dn]", v) else {"Ask": "not named", "Open": "open", "Day and night": "open day and night"}.get(v, v.lower())  # noqa: E731

    def three(app, pid):
        r = row[app, pid]["cells"]
        if len(set(r.values())) == 1: return say(r[k]) + " on New Year's Day, Thanksgiving and Christmas Day"
        return C.listed([f"{say(r[q])} on {OH.called(q)}" for q, _ in days])
    states = [(off, n) for off, n, _, w in calendar_rows(year) if "state" in w and off.year == year]
    ql = [(f"What is closed on {name} in Hawaiʻi?", f"{'On ' + first + ', these' if on else 'These'} are closed by their own websites or their agency. {closed_by_island(k, days)} In supermarkets and shops: {groceries(k)}"),
          (f"What is open on {name} in Hawaiʻi?", f"{open_by_island(k, days)} {groceries(k)}{other_shops(k)} Hours can be shorter than on other days.")]
    if k != "christmas": ql.append(("What is open on Christmas Day in Hawaiʻi?", f"{open_by_island('christmas', days)} {groceries('christmas')}{other_shops('christmas')}"))
    ql += [("Is Diamond Head open on Christmas Day and New Year's Day?", "No. The State closes Diamond Head State Monument on both days. "
            "We found no holiday closing for the other state parks" + (", but some of them lock their gates early on December 31." if early else ".")),
           ("Is Hanauma Bay open on New Year's Day?", "No. The City closes Hanauma Bay on Christmas Day and New Year's Day, and every Monday and Tuesday. (808) 768-6861 is the number to ask."),
           ("Is Pearl Harbor open on holidays?", f"The Pearl Harbor National Memorial is {three('oahu', 'pearl_harbor')}. The Battleship Missouri and the Aviation Museum close on the same three days."),
           ("Are the national parks in Hawaiʻi open on holidays?", "Hawaiʻi Volcanoes and Haleakalā are open day and night, holidays included. At Hawaiʻi Volcanoes the Kīlauea Visitor Center is "
            f"{three('hawaii', 'hi_kilauea_visitor_center')}. Puʻuhonua o Hōnaunau is {three('hawaii', 'hi_puuhonua_honaunau')}."),
           ("Is Costco open on New Year's Day in Hawaiʻi?", "No. Every Costco closes on New Year's Day, Thanksgiving and Christmas Day."),
           ("Do the buses run on holidays in Hawaiʻi?", "Yes, most do. TheBus on Oʻahu runs its Sunday schedule on New Year's Day, Thanksgiving and Christmas Day, and Skyline keeps the same schedule every day. "
            "Maui Bus runs every route on holidays. The Kauaʻi Bus runs on most holidays, and Hele-On on Hawaiʻi Island runs some routes on County holidays."),
           ("Are the beaches open on holidays, and are there lifeguards?", "In the notices of the counties and the State we found one beach that shuts for a holiday, Hanauma Bay. Honolulu says that its towers are staffed 365 days a year. "
            "Hawaiʻi County puts lifeguards at three beaches in Hilo on weekends and holidays. The other counties name no other hours for a holiday."),
           (f"What are the State holidays in Hawaiʻi in {year}?", "The days off are " + "; ".join(f"{long_day(off)}, {n}" for off, n in states) + ".")]
    return ql


def words(today):
    """(title, description, h1, opening lines) for the day"""
    days, on = coming(today), near(today)
    k, d = days[0]
    if not on:
        y = d.year
        shut = famous("christmas", days)[0]
        return (OH.first_fit([f"Hawaiʻi State Holidays {y}: Dates, and What Is Open or Closed"]),
                f"State and federal holidays in Hawaiʻi in {y}, and what is open on Thanksgiving, Christmas Day and New Year's Day: sights, supermarkets, buses and beaches.",
                f"Hawaiʻi State holidays {y}: the dates, and what is open or closed",
                f"State offices in Hawaiʻi have {len([1 for r in calendar(y) if 'state' in r[2] and r[0].year == y])} days off for holidays in {y}, and most sights and shops stay open on them. "
                f"The days to plan for are Thanksgiving, Christmas Day and New Year's Day. On Christmas Day {C.listed(shut)} are closed.")
    name = OH.called(k)
    shut, up = famous(k, days)
    year = d.year
    lines = f"{name} {year} is {long_day(d)}. " + (f"Closed that day: {C.listed(shut)}. " if shut else "") + (f"Open: {C.listed(up)}. " if up else "") + groceries(k)
    return (OH.first_fit([f"What's Open on {name} {year} in Hawaiʻi, Island by Island", f"What's Open on {name} {year} in Hawaiʻi"]),
            f"{name} is {long_day(d)}. Which sights, supermarkets, shops and buses are open or closed on Kauaʻi, Maui, Oʻahu and Hawaiʻi Island.",
            f"What is open on {name} {year} in Hawaiʻi", lines)


def jump(html_text):
    """one line of links to the parts of the page, in the order they stand in"""
    says = {"kauai": "Kauaʻi", "maui": "Maui", "oahu": "Oʻahu", "big-island": "Hawaiʻi Island", "shops": "Shops", "buses": "Buses", "beaches": "Beaches", "sunrise": "First sunrise",
            "markets": "Farmers markets", "day-before": "The day before", "offices": "Post and banks", "calendar": "State holidays"}
    return '<p class="note">On this page: ' + " &middot; ".join(f'<a href="#{i}">{says[i]}</a>' for i in re.findall(r'<div class="grp" id="([\w-]+)">', html_text) if i in says) + "</p>"


def body(today):
    days, on = coming(today), near(today)
    k, d = days[0]
    ask = '<p class="note">Closed, open and the hours are what each place or its agency says. Ask means that we found nothing about that day.</p>'
    places = [island_block(app, days, on) for app in ISLANDS]
    places[0] = places[0].replace("</h2>", "</h2>" + ask, 1)
    parts = []
    if not on: parts.append(calendar_block(d.year))
    parts += places + [shops_block(days), bus_block(), beach_block(days, on)]
    if on:
        if k == "new_year": parts.append(sunrise_block(d))
        parts.append(market_block(k, d))
        if today < d: parts.append(eve_block(k, d))
        parts += [office_block(k, d), calendar_block(d.year)]
    parts.append(f'<div class="grp" id="sources"><h2>Where this comes from</h2><p class="note">The parks, gardens and museums from their own websites, read through web search on {C.human(READ)}. '
                 "Each name opens our page on the place, with its hours, its price and where they were read. The shops from their own pages and from news reports, linked above, some of them for the holidays of 2026. "
                 "We did not look up restaurants one by one, and small shops keep hours of their own. A place can change its hours on short notice, so call before you drive far.</p></div>")
    out = "\n".join(p for p in parts if p)
    return jump(out) + "\n" + out


def items(today):
    """(name, address) of every sight in the tables that has a page of ours, for the list in the page's data"""
    days, out = coming(today), {}
    for app in ISLANDS:
        for r in island(app, days)[0]:
            if r["link"].startswith("/"): out.setdefault(SITE + r["link"], f"{r['name']}, {J.LABEL[app]}")
    return [(n, u) for u, n in out.items()]


def page(today, shell):
    title, desc, h1, lines = words(today)
    days, on = coming(today), near(today)
    return shell(SLUG, title, desc, h1, "Open on holidays", e(lines), body(today), questions(days, on, today), items(today), style=STYLE)
