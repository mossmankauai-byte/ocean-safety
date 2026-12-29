#!/usr/bin/env python3
"""The Kauaʻi lists in /best/ whose places were read again at each place's own website.

Why: these pages were written in June 2026 and said "verified open as of 2026-06-13". Hurricane Lowell damaged the
south shore in September 2026, and on Dec 26 2026 two places they ranked (RumFire Poipu Beach, The Beach House)
said on their own websites that they were closed. The same pages were also the most shown lists in search while
naming only one to three places.

How a page is made
  * scripts/data/kauai_lists.json holds each page's rows. Every fact in a row was read on the day the row names,
    at the source it names: the day in `checked` at the top of the file, or up to the page's own `checked` where a
    page was read later. A place with no website of its own was checked at its Google Maps listing, and the row says so.
    A fact that comes from our June note says that too.
  * The page says what it is ordered by (best/DELIVERY.yml). Kauaʻi lists may name a pick.
  * A row whose place has a record on the map carries data-place, and links the map card. `kind` says which list the
    record is in: food (the default: restaurants, trucks, bars and coffee, shops and groceries), hike, beach, act or
    market. When every row of a list is one kind of food, hike or act record, its live map shows exactly those places
    (scripts/live_map.py). `also` names the records of the same business's other shops, for the live map alone.
    `map: false` holds that link while the card still says something the place's website no longer does.
  * A row with no `src` of its own is filled in from its map card, so the list and the card cannot disagree: the phone, the hours
    and the website are the card's, and `places` in the file holds what the card has no field for (the town, the address as the card's own
    words give it, what the place is in a few words, where its hours were read and on which day). A row with a `text` says what the
    place has for that list ("Garlic shrimp, $21.99"), one without says what the card says. The other shops in `also` are named
    with their own address and hours. `vote` is the place's rank in the magazine's vote for that dish.
  * On a page about one town (`town`) a row in that town does not repeat its name. `order` sorts the rows by the cards'
    hours: "opens" by the time a place opens, "closes" from the latest closing. `open` stops the build when a row is not
    what the page is about: {"days": [0, 1], "at": 18} for open at 6 pm on Sunday and on Monday, {"past": 21} for open after
    9 pm. With `"all": true` it also stops when the map holds one more such place.
  * The opening lines may ask the cards who is open: {by 8} is every row open at 8 am on most days, {past 21}
    every row open after 9 pm on some night, {Sun 18} every row open at 6 pm on Sunday. Up to eight are named, more are counted.
    {map} counts the places on the whole map whose hours we know, {map 18} those open at 6 pm on some day, and {map 18 Sun}
    those of them that are not open at that hour on Sunday.
  * The days and hours of a market are not typed here: the builder reads them from its record, so the list, the map and
    the market's own page cannot disagree.
  * A trail row follows its record: a trail the State lists as closed is never a row, and a row for one that is
    partly open says so.
  * A place in `closed` is never a row on any page in /best/. The page that used to rank it says so in its
    opening lines instead. The one exception is the page about them: a page with `rows_from: "closed"` has no rows of
    its own and lists every entry of `closed` that carries `where` and `text`, each with who says it is closed and,
    in `instead`, open places near it, which are also what its live map shows.
  * The questions block in the page's data is dropped: its text named the old first pick, and nothing on the
    page showed it.

A post-processor: it rewrites the page's data block, title line, opening lines and rows in place, leaves the
rest alone (the live map block stays where scripts/live_map.py put it) and is safe to run twice. The search
title and description of each page are in scripts/data/ctr_meta_overrides.json, and this script applies them
to its own pages the way scripts/ctr_page_meta.py does, so one run leaves a page whole. It also names each list
on best/index.html the way the list names itself, and moves the page's day in sitemap.xml up to the day in `checked`.

A new list starts as a copy of a finished list page with the address changed in its head and its data block. Then add its
row to best/index.html, its line to sitemap.xml, a link to it from at least one other list, its entry to the two data files,
and run this script, scripts/build_page_cards.py (it draws the share picture), scripts/live_map.py and
scripts/build_llms_lists.py.

Usage: python3 scripts/build_kauai_lists.py [--check]
Test:  python3 scripts/test_kauai_lists.py
"""
import argparse
import datetime
import html
import json
import pathlib
import re
import subprocess
import sys
import unicodedata
import urllib.parse

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
import beach_access as BA  # noqa: E402
import ctr_page_meta as meta  # noqa: E402
import market_times as times  # noqa: E402

ROOT = pathlib.Path(__file__).resolve().parent.parent
DATA = ROOT / "scripts/data/kauai_lists.json"
INDEX = ROOT / "best/index.html"
SITEMAP = ROOT / "sitemap.xml"
SITE = "https://oceansafety.app"
e = lambda s: html.escape(str(s), quote=True)

LD_RE = re.compile(r'(<script type="application/ld\+json">)(.*?)(</script>)', re.S)
H1_RE = re.compile(r"<h1>.*?</h1>", re.S)
TWO_WORDS = re.compile(r"Ocean[\s\u00a0]+Safe(?!ty)")   # the name is one word; scripts/one_name.py reads this file too
CRUMB_RE = re.compile(r'(<nav class="crumb">[^\n]*&rsaquo; )[^<]*(</nav>)')
INTRO_RE = re.compile(r'<p class="intro">.*?</p>', re.S)
# How today looks for the trips on a list (scripts/build_tour_day_pages.py)
TODAY_PAGE = {"na-pali-coast-boat": ("na-pali-boat-conditions-today", "How the sea looks today for a Nā Pali boat trip"), "na-pali-boat-tours": ("na-pali-boat-conditions-today", "How the sea looks today for a Nā Pali boat trip"),
              "best-helicopter-tour": ("kauai-helicopter-weather-today", "How the weather looks today for a flight")}


def today_link(path):
    return next((f' <a href="/kauai/tours/{u}">{e(say)}</a>.' for words, (u, say) in TODAY_PAGE.items() if words in str(path)), "")


NOTE_STYLE = 'font-size:12px;color:var(--mute);margin:-6px 0 16px'
NOTE_RE = re.compile(r'<p style="' + re.escape(NOTE_STYLE) + r'">.*?</p>', re.S)
ROW_START = '<div class="pick"'
RECORDS = {"food": ("FOODS", "FOOD_TRUCKS", "DRINKS", "LOCAL_CRAFTS", "GROCERIES"), "hike": ("HIKES",), "beach": ("B",), "act": ("ACTS",),
           "market": ("FMARKETS",)}   # by the word the app opens them with
DAYS = {"Mon": "Monday", "Tue": "Tuesday", "Wed": "Wednesday", "Thu": "Thursday", "Fri": "Friday", "Sat": "Saturday", "Sun": "Sunday"}
WEEKDAYS = ["Sun", *list(DAYS)[:-1]]   # as the app counts them: 0 is Sunday
WHO = re.compile(r"\{(by|past|" + "|".join(DAYS) + r") ([\d.]+)\}")
MAP = re.compile(r"\{map(?: ([\d.]+)((?: (?:" + "|".join(DAYS) + r"))*))?\}")
VOTE_PAGE = "https://www.hawaiimagazine.com/2026-readers-choices-awards-kauai/"
DASH = re.compile("[\u2012\u2013\u2014\u2015]")
# An ʻokina typed as an apostrophe in a Hawaiian place name.
PLAIN_OKINA = re.compile(r"Kaua'i|Po'ip|Kapa'a|Lihu'e|Līhu'e|O'ahu|Hawai'i|Kaumuali'i|'Ele'ele")


def load():
    d = json.loads(DATA.read_text(encoding="utf-8"))
    for day in (d["checked"], *(p["checked"] for p in d["pages"].values() if "checked" in p)):
        datetime.date.fromisoformat(day)
    cards = food_cards()
    for path, page in d["pages"].items():
        if page.get("rows_from") == "closed":
            page["rows"] = [closed_row(c) for c in d["closed"] if c.get("where")]
        elif any("src" not in r for r in page["rows"]):
            page["rows"] = filled(path, page, d["places"], cards)
            page["intro"] = told(page["intro"], page["rows"], cards)
    return d


def food_cards():
    """The Kauaʻi restaurants, food trucks and bars on the map, by id, with the hours of each weekday as the app reads them."""
    out = subprocess.run(["node", str(ROOT / "scripts/export_kauai_food.mjs")], capture_output=True, text=True, check=True).stdout
    return json.loads(out)


def filled(path, page, places, cards):
    """The rows of a page that takes its facts from the map cards, in the page's order."""
    rows = page["rows"]
    for i in {i for r in rows if "src" not in r for i in (r["id"], *r.get("also", []))}:
        for held, what in ((cards, "card on the Kauaʻi map"), (places, "entry in `places`")):
            if i not in held:
                sys.exit(f"{path}: {i} has no {what}")
    if "open" in page:
        rule = page["open"]
        fits = lambda card: all(rule["at"] in card["open"][day] for day in rule["days"]) if "days" in rule else late(card, rule["past"])
        for card in (cards[r["id"]] for r in rows):
            if not fits(card):
                sys.exit(f'{path}: {card["name"]} does not keep the hours this page is about: {card["hours"]}')
        more = [card["name"] for i, card in cards.items() if fits(card) and i not in {r["id"] for r in rows}]
        if rule.get("all") and more:
            sys.exit(f"{path}: these keep the hours this page is about and are not on it: {more}")
    if page.get("order") == "opens":
        rows = sorted(rows, key=lambda r: (min((day[0] for day in cards[r["id"]]["open"] if day), default=24), closes(cards[r["id"]])[0]))
    elif page.get("order") == "closes":
        rows = sorted(rows, key=lambda r: closes(cards[r["id"]]), reverse=True)
    return [r if "src" in r else full_row(r, places, cards, page.get("town")) for r in rows]


def closes(card):
    """The latest hour a place is open, and on how many days it is: 21.5 is 9:30 pm, 26 is 2 am. A bar that stays open after the
    kitchen counts, where the card says so ("bar until 10pm")."""
    ends = [day[-1] + 1 for day in card["open"] if day]
    last = max([*ends, *(int(h) + int(m or 0) / 60 + 12 for h, m in re.findall(r"\buntil (\d{1,2})(?::(\d\d))?pm", card.get("hours", "")))], default=0)
    return last, sum(end == last for end in ends) or len(ends)


def late(card, hour):
    """Open after this hour on some night."""
    return closes(card)[0] > hour and sure(card)


def sure(card):
    """Whether a page may say who is open from these hours. Not for a truck that closes when the food is gone, nor for a
    place whose listings differ on the days."""
    return not re.search(r"sold out|differ on the days", card.get("hours", ""))


def told(text, rows, cards):
    """An opening paragraph with who is open, and how many, filled in from the cards."""
    def many(m):
        if not m[1]:
            return str(sum(any(c["open"]) for c in cards.values()))
        hour, off = float(m[1]), [WEEKDAYS.index(day) for day in m[2].split()]
        return str(sum(any(hour in day for day in c["open"]) and not any(hour in c["open"][day] for day in off) for c in cards.values()))

    def who(m):
        what, hour = m[1], float(m[2])
        fits = {"by": lambda c: sum(hour in day for day in c["open"]) >= 4, "past": lambda c: late(c, hour)}.get(
            what, lambda c: hour in c["open"][WEEKDAYS.index(what)])
        names = [r["name"] for r in rows if sure(cards[r["id"]]) and fits(cards[r["id"]])]
        if len(names) > 8:
            return f"{len(names)} of the {len(rows)}"
        return " and ".join([*([", ".join(names[:-1])] if names[1:] else []), *names[-1:]]) or "none of them"
    return WHO.sub(who, MAP.sub(many, text))


def full_row(row, places, cards, town):
    """A row with its facts from the cards. On a page about one town (`town`) only a place in another town says where it is."""
    ids = [row["id"], *row.get("also", [])]
    card, at = cards[row["id"]], places[row["id"]]
    towns = list(dict.fromkeys(places[i]["town"] for i in ids))
    if "text" in row:
        said = [facts(i, places, cards) for i in ids]
        text = " ".join([row["text"], *(said if len(ids) == 1 else (f'{places[i]["town"]}: {s}' for i, s in zip(ids, said)))])
        where = " and ".join([", ".join(towns[:-1]), towns[-1]]) if len(towns) > 1 else f'{at["town"]}, {card["r"]}'
    else:
        text = " ".join([spaced(card["tip"]), *([f'Phone {card["phone"]}.'] if card.get("phone") else []), hours(card)])
        where = at["what"] if at["town"] == town else f'{at["what"]} · {at["town"]}'
    read = {}
    for i in ids:
        read.setdefault(places[i]["read"], {})[places[i].get("from", "its listings")] = True
    read = ", and from ".join(f'{" and from ".join(where_from)}, checked {short_date(day)}' for day, where_from in read.items())
    name = row.get("name", card["name"])
    out = {**row, "name": name, "where": row.get("where", where), "text": text,
           "src": " ".join([*([row["vote"]] if "vote" in row else []), f"Hours from {read}."])}
    if card.get("website"):
        out.update(site=card["website"], site_label=site_name(card["website"]))
    else:
        out["maps_q"] = plain(f"{name}, Kauai" if len(ids) > 1 else f'{name}, {at["at"]}, {at["town"]}')
        if "vote" in row:
            out.update(site=VOTE_PAGE, site_label=site_name(VOTE_PAGE))
    return out


def facts(i, places, cards):
    """Where a place is, its phone and its hours."""
    return places[i]["at"] + (f', phone {cards[i]["phone"]}' if cards[i].get("phone") else "") + ". " + hours(cards[i])


def hours(card):
    """A card's hours in full words: 11am to 8pm Thu to Mon is Open 11 am to 8 pm Thursday to Monday."""
    s = re.sub(r"\b(" + "|".join(DAYS) + r")\b", lambda m: DAYS[m[1]], spaced(card["hours"]))
    return ("Open " if s[0].isdigit() else "") + s + "."


def spaced(s):
    return re.sub(r"(?<=\d)([ap]m)\b", r" \1", s)


def plain(s):
    """A Hawaiian name in the letters a map search takes: Kūhiō is Kuhio."""
    return "".join(c for c in unicodedata.normalize("NFD", s) if not unicodedata.combining(c)).replace("ʻ", "")


def site_name(url):
    return urllib.parse.urlparse(url).netloc.removeprefix("www.")


def closed_row(c):
    return {"name": c["name"], "where": c["where"], "text": c["text"], "src": f"{c['by']}, read {short_date(c['read'])}.",
            "site": c["source"], "site_label": c["source_label"], "instead": c["instead"]}


def short_date(iso):
    d = datetime.date.fromisoformat(iso)
    return f"{d:%b} {d.day}, {d.year}"


def day_of(d, page):
    """The day a page's newest rows were read."""
    return page.get("checked", d["checked"])


def map_ids():
    """The ids of the Kauaʻi records by kind: what ?food=, ?hike=, ?beach=, ?act= and ?market= open in the app."""
    ix = (ROOT / "index.html").read_text(encoding="utf-8")
    ids = {}
    for kind, names in RECORDS.items():
        ids[kind] = set()
        for name in names:
            i = ix.index(f"let {name}=[")
            ids[kind].update(re.findall(r"""\{"?id"?:['"]([\w-]+)['"]""", ix[i:ix.index("\n];", i)]))
    return ids


def kind_of(row):
    return row.get("kind", "food")


def trail_status():
    """Kauaʻi trails with a closure or a notice on their record, by id."""
    rows = json.loads((ROOT / "netlify/functions/data/beaches.json").read_text(encoding="utf-8"))["trails"]
    return {t["id"]: t["status"] for t in rows if t["island"] == "kauai" and t.get("status")}


def market_records():
    """The Kauaʻi farmers markets on the map, by id."""
    out = subprocess.run(["node", str(ROOT / "scripts/export_places.mjs")], capture_output=True, text=True, check=True).stdout
    return {m["id"]: m for m in json.loads(out)["kauai"]["markets"]}


def with_hours(page, markets):
    """The page with each market row's days and hours in front of its town."""
    said = lambda r: times.when(markets[r["id"]]).replace(":00 ", " ")
    rows = [{**r, "where": f'{said(r)} · {r["where"]}'} if kind_of(r) == "market" else r for r in page["rows"]]
    return {**page, "rows": rows}


def on_map(row):
    return bool(row.get("id")) and row.get("map", True)


def pins(row):
    """The places the live map shows for a row: its own record and the other shops of the same business, or, for a place
    that is closed, the open places near it."""
    return [row["id"], *row.get("also", [])] if on_map(row) else [p["id"] for p in row.get("instead", [])]


def links(row):
    out = []
    if row.get("site"):
        out.append(f'<a href="{e(row["site"])}" target="_blank" rel="noopener">{e(row["site_label"])} ↗</a>')
    if row.get("maps_q"):
        q = urllib.parse.quote_plus(row["maps_q"])
        out.append(f'<a href="https://www.google.com/maps/search/?api=1&amp;query={q}" target="_blank" rel="noopener">Google Maps ↗</a>')
    if on_map(row):
        out.append(f'<a href="/?island=kauai&amp;{kind_of(row)}={e(row["id"])}">Open in OceanSafe →</a>')
    out += [f'<a href="/?island=kauai&amp;food={e(p["id"])}">Open nearby: {e(p["name"])} →</a>' for p in row.get("instead", [])]
    return out


def row_html(n, row):
    place = f' data-place="{e(row["id"])}"' if row.get("id") else ""
    pills = links(row)
    return (f'<div class="pick"{place}><div class="pick-h"><span class="pick-rank">{n}</span>'
            f'<span class="pick-name">{e(row["name"])}</span></div>'
            f'<div class="pick-meta">{e(row["where"])}</div>'
            f'<div class="pick-why">{e(row["text"])} {e(row["src"])}</div>'
            + (f'<div class="pick-links">{"".join(pills)}</div>' if pills else "") + "</div>")


def check_data(d, ids):
    """Stop on anything a page must never carry."""
    problems = []
    closed = [re.compile(c["match"], re.I) for c in d["closed"]]
    trails = trail_status()
    for path, page in d["pages"].items():
        about_closed = page.get("rows_from") == "closed"
        if not (ROOT / f"{path}.html").is_file():
            problems.append(f"{path}: no such page")
        if day_of(d, page) < d["checked"]:
            problems.append(f"{path}: its day is before the day the whole file was read")
        if len(page["rows"]) < 2:
            problems.append(f"{path}: fewer than two places is not a list")
        for row in page["rows"]:
            who = f'{path}: {row.get("name", "?")}'
            for f in ("name", "where", "text", "src"):
                if not row.get(f):
                    problems.append(f"{who}: no {f}")
            if any(c.search(row.get("name", "")) for c in closed) != about_closed:
                problems.append(f"{who}: " + ("its own pattern in `closed` does not find it" if about_closed else "a closed place is a row"))
            if kind_of(row) not in RECORDS:
                problems.append(f'{who}: no such kind {row["kind"]}')
            elif row.get("id") and row["id"] not in ids[kind_of(row)]:
                problems.append(f'{who}: no {kind_of(row)} record {row["id"]} on the Kauaʻi map')
            for i in [*row.get("also", []), *(p["id"] for p in row.get("instead", []))]:
                if i not in ids[kind_of(row)]:
                    problems.append(f"{who}: no {kind_of(row)} record {i} on the Kauaʻi map")
            for p in row.get("instead", []):
                if any(c.search(p["name"]) for c in closed):
                    problems.append(f"{who}: sends people to {p['name']}, which is closed")
            if kind_of(row) == "market" and not row.get("id"):
                problems.append(f"{who}: a market row needs its record, which holds the days and hours")
            if kind_of(row) == "hike" and trails.get(row.get("id")) == "closed":
                problems.append(f"{who}: the State lists this trail as closed")
            if kind_of(row) == "hike" and trails.get(row.get("id")) == "partial" and "open only" not in row["text"].lower():
                problems.append(f"{who}: part of this trail is closed and the row does not say so")
            if row.get("map") is False and not row.get("map_note"):
                problems.append(f"{who}: the map link is held with no reason")
            if row.get("site") and (not row["site"].startswith("https://") or not row.get("site_label")):
                problems.append(f"{who}: the website needs https and a label")
            if not links(row):
                problems.append(f"{who}: nothing to open")
        text = json.dumps(page, ensure_ascii=False)
        if DASH.search(text):
            problems.append(f"{path}: a dash in the copy")
        if PLAIN_OKINA.search(text):
            problems.append(f"{path}: an ʻokina typed as an apostrophe")
        if TWO_WORDS.search(text):
            problems.append(f"{path}: the name is OceanSafe, one word")
        if re.search(r"\bsafe\b", page["intro"] + page["note"], re.I):
            problems.append(f"{path}: nothing here is called safe")
    if problems:
        sys.exit("kauai_lists.json:\n  " + "\n  ".join(problems))


def one(rx, h, new, path, what):
    if len(rx.findall(h)) != 1:
        sys.exit(f"{path}: expected one {what}, found {len(rx.findall(h))}")
    return rx.sub(lambda _: new, h, count=1)


def data_block(raw, page, path, checked):
    g = json.loads(raw)
    graph = [n for n in g["@graph"] if n.get("@type") != "FAQPage"]
    kinds = [n.get("@type") for n in graph]
    if kinds != ["WebPage", "BreadcrumbList", "ItemList"]:
        sys.exit(f"{path}: the page's data holds {kinds}, not a page, its path and a list")
    web, crumbs, items = graph
    web["name"] = items["name"] = page["h1"]
    if page.get("crumb"):
        crumbs["itemListElement"][-1]["name"] = page["crumb"]
    web["dateModified"] = checked
    items["numberOfItems"] = len(page["rows"])
    items["itemListElement"] = [{"@type": "ListItem", "position": i, "name": r["name"]} for i, r in enumerate(page["rows"], 1)]
    g["@graph"] = graph
    return json.dumps(g, ensure_ascii=False)


def titled(h, path, over):
    """The search title and description, as scripts/ctr_page_meta.py would set them."""
    v = over.get(path)
    if not v:
        sys.exit(f"{path}: no title and description in ctr_meta_overrides.json")
    h = meta.TITLE_RE.sub(lambda _: f"<title>{e(v['title'])}</title>", h, count=1)
    h = meta.OGT_RE.sub(lambda m: m.group(1) + e(v["title"]) + m.group(2), h)
    return meta.DESC_RE.sub(lambda m: m.group(1) + e(v["desc"]) + m.group(2), h)


def build(h, page, path, checked, over):
    h = titled(h, path, over)
    m = LD_RE.search(h)
    if not m or len(LD_RE.findall(h)) != 1:
        sys.exit(f"{path}: expected one data block")
    h = h[:m.start(2)] + data_block(m.group(2), page, path, checked) + h[m.end(2):]
    h = one(H1_RE, h, f'<h1>{e(page["h1"])}</h1>', path, "title line")
    if page.get("crumb"):
        m = CRUMB_RE.search(h)
        if not m or len(CRUMB_RE.findall(h)) != 1:
            sys.exit(f"{path}: expected one path line")
        h = h[:m.end(1)] + e(page["crumb"]) + h[m.start(2):]
    h = one(INTRO_RE, h, f'<p class="intro">{e(page["intro"])}</p>', path, "opening paragraph")
    h = one(NOTE_RE, h, f'<p style="{NOTE_STYLE}">{BA.list_link(e(page["note"]))}{today_link(path)}</p>', path, "line under the opening paragraph")
    lines = h.split("\n")
    rows = [i for i, line in enumerate(lines) if line.startswith(ROW_START)]
    if not rows or rows != list(range(rows[0], rows[-1] + 1)):
        sys.exit(f"{path}: the rows are not one run of lines")
    lines[rows[0]:rows[-1] + 1] = [row_html(n, r) for n, r in enumerate(page["rows"], 1)]
    return "\n".join(lines)


def index_page(d):
    """best/index.html with each list named the way the list names itself."""
    h = INDEX.read_text(encoding="utf-8")
    for path, page in d["pages"].items():
        rx = re.compile(rf'(<a class="row" href="/{re.escape(path)}"><span class="nm">)[^<]*(</span>)')
        if len(rx.findall(h)) != 1:
            sys.exit(f"best/index.html: expected one link to {path}")
        h = rx.sub(lambda m: m.group(1) + html.escape(page["h1"], quote=False) + m.group(2), h)
    return h


def sitemap(d):
    """sitemap.xml with no list dated before the day its places were read. A later day stays."""
    x = SITEMAP.read_text(encoding="utf-8")
    for path, page in d["pages"].items():
        rx = re.compile(rf"(<loc>{re.escape(SITE)}/{re.escape(path)}</loc>\s*<lastmod>)([^<]*)(</lastmod>)")
        if len(rx.findall(x)) != 1:
            sys.exit(f"sitemap.xml: expected one entry for {path}")
        x = rx.sub(lambda m: m.group(1) + max(m.group(2), day_of(d, page)) + m.group(3), x)
    return x


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--check", action="store_true", help="write nothing and exit 1 if a page would change")
    args = ap.parse_args()
    d = load()
    check_data(d, map_ids())
    over = json.loads(meta.DATA.read_text(encoding="utf-8"))
    markets = market_records()
    built = {ROOT / f"{path}.html": build((ROOT / f"{path}.html").read_text(encoding="utf-8"), with_hours(page, markets), path, day_of(d, page), over)
             for path, page in d["pages"].items()}
    built.update({INDEX: index_page(d), SITEMAP: sitemap(d)})
    changed = 0
    for p, new in built.items():
        if new != p.read_text(encoding="utf-8"):
            changed += 1
            if args.check:
                print(f"would change: {p.relative_to(ROOT)}")
            else:
                p.write_text(new, encoding="utf-8")
    print(f'{len(d["pages"])} Kauaʻi lists | {"would change" if args.check else "changed"}: {changed}')
    sys.exit(1 if args.check and changed else 0)


if __name__ == "__main__":
    main()
