#!/usr/bin/env python3
"""Write the year by month into the guide on the best time to visit an island.

Why: people ask for the cheapest month and the least crowded one. Until Dec 28 2026 our Kauaʻi guide answered from other
websites, which said that prices and crowds peak from December to March, and the guides for the other three islands did not
answer at all. By the State's own numbers September had the fewest visitors on an average day of 2025 on every island but
Oʻahu (there it was October), and a hotel night cost the least in September and the most in December on all four.

A crowd is measured by the visitors on the island on an average day ('per_day'), never by how many came in the month: February
is short and winter visitors stay longer, so by arrivals it reads as one of the quiet months, which it is not.

What it writes, between <!-- bt:... --> marks, and nothing else on the page:
  * two lines in Quick facts: the quietest and the busiest month, the cheapest and the dearest
  * three lines at the end of the Sources fold: where the State's numbers stand, and how and when they were read
  * after the Quick facts box a table of the twelve months, each linked to its page: the weather at one station (on the Big Island
    the rain at two, because Kona and Hilo have nothing in common; NOAA normals, scripts/data/month_weather.json), visitors on an
    average day and the average price of a hotel night (State of Hawaiʻi, scripts/data/visitor_months.json), and two question
    sections answered from the same numbers
The rest of a guide is written by hand. A sentence there that calls a month quiet, busy, cheap or expensive has to agree with
the table: both runs read those sentences and stop at one that does not.

The same numbers for all four islands side by side stand on /hawaii/best-time-to-visit-hawaii, which build_hawaii_pages.py writes
(best_time). Both runs compare its two tables with the data.

    python3 scripts/build_best_time.py            # write
    python3 scripts/build_best_time.py --check    # report only, exit 1 when a page is behind the data
"""
import datetime
import html
import json
import pathlib
import re
import sys

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
import build_month_weather as W  # noqa: E402

ROOT = pathlib.Path(__file__).resolve().parent.parent
DATA = json.loads((ROOT / "scripts/data/visitor_months.json").read_text(encoding="utf-8"))
# cols: (column head, field, index into the island's areas in month_weather.json). where: which station that is, in words.
GUIDES = {
    "kauai": dict(file="guide/best-time-to-visit-kauai.html", cols=[("High", "tmax", 0), ("Rain", "prcp", 0)],
                  where="High and rain are NOAA's averages for Līhuʻe Airport, 1991 to 2020."),
    "maui": dict(file="maui/guide/best-time-to-visit-maui.html", cols=[("High", "tmax", 0), ("Rain", "prcp", 0)],
                 where="High and rain are NOAA's averages for Kahului Airport, 1991 to 2020."),
    "oahu": dict(file="oahu/guide/best-time-to-visit-oahu.html", cols=[("High", "tmax", 0), ("Rain", "prcp", 0)],
                 where="High and rain are NOAA's averages for its station in Waikīkī, 1991 to 2020."),
    "hawaii": dict(file="big-island/guide/best-time-to-visit-the-big-island.html", cols=[("Kona rain", "prcp", 0), ("Hilo rain", "prcp", 4)],
                   where="Rain is NOAA's average for Kona Airport, on the dry shoreline north of Kailua-Kona, and for Hilo Airport, 1991 to 2020.",
                   highs=[(0, "at Kona Airport"), (4, "in Hilo")]),
}
STATEWIDE = "hawaii/best-time-to-visit-hawaii.html"      # the same numbers for all four islands, by best_time() in build_hawaii_pages.py
FACTS_RE = r'(<div class="facts"><h2>Quick facts</h2><ul>)(.*?)(</ul></div>)'
SOURCES_RE = r'<details class="src"><summary>Sources</summary><ul>.*?(</ul>)'
# What a sentence written by hand may say of a month: the words, the numbers it goes by, and how many of the months at that end count
SAYS = [(r"fewer people|fewest visitors|quieter|least crowded", "per_day", False, 4),
        (r"busiest|most visitors|most crowded|biggest crowds", "per_day", True, 3),
        (r"lower hotel prices|lowest hotel prices|hotels cost the least|cheapest", "hotel_usd", False, 5),
        (r"most expensive|highest hotel prices", "hotel_usd", True, 3)]


def thousand(n):
    return f"{round(n, -3):,}"


def number(shown):
    """the number behind "90,000" or "$384", so that the lowest and the highest of a table are found by what it shows"""
    return int(shown.strip("$").replace(",", ""))


def join(names):
    return names[0] if len(names) == 1 else f"{', '.join(names[:-1])} and {names[-1]}"


def ranked(values, key=lambda v: v):
    """[(value as shown, [months])] from the lowest up. Months that read the same on the page stand together."""
    out = {}
    for i, v in enumerate(values):
        out.setdefault(key(v), []).append(W.MONTHS[i])
    return sorted(out.items())


def crowds(isl):
    """(quietest first, busiest first) as (visitors on an average day to the thousand, months)."""
    r = ranked(DATA["islands"][isl]["per_day"], lambda v: round(v, -3))
    return r, r[::-1]


def prices(isl):
    r = ranked(DATA["islands"][isl]["hotel_usd"])
    return r, r[::-1]


def hotel_area(isl):
    """' in Maui County' where the State's hotel numbers stand for more than the island, else nothing"""
    area = DATA["islands"][isl].get("hotel_area")
    return f" in {area}" if area else ""


def facts(isl):
    (low, high), (cheap, dear), y = crowds(isl), prices(isl), DATA["year"]
    return (f"<li>Fewest visitors in {y}: {join(low[0][1])}, about {low[0][0]:,} on an average day. Most: {join(high[0][1])}, about {high[0][0]:,}.</li>"
            f"<li>Lowest hotel prices{hotel_area(isl)} in {y}: {join(cheap[0][1])}, ${cheap[0][0]} a night on average. Highest: {join(dear[0][1])}, ${dear[0][0]}.</li>")


def sources():
    S, day = DATA["sources"], datetime.date.fromisoformat(DATA["read"])
    link = lambda u: f'<li><a href="{W.e(u)}" target="_blank" rel="noopener nofollow">{W.e(u.split("://", 1)[1][:70])}</a></li>'
    return (f"{link(S['per_day'])}{link(S['hotel'])}<li>Visitors a day and hotel prices: the State's monthly reports on {DATA['year']}, with its corrected "
            f"counts where it has published them, read through web search on {day:%B} {day.day}, {day.year}.</li>")


def cell(field, v):
    return f"{W.whole(v)}°F" if field == "tmax" else f"{v:.1f} in"


def small_print(isl, I):
    """what the numbers of the table are"""
    cfg, G, y = W.ISL[isl], GUIDES[isl], DATA["year"]
    out = G["where"]
    if G.get("highs"):
        out += " Highs run " + " and ".join(
            f"from {W.whole(min(I['areas'][a]['tmax']))} to {W.whole(max(I['areas'][a]['tmax']))}°F {at}" for a, at in G["highs"]) + "."
    out += (f' Every side of the island: <a href="/{W.YEAR[isl]["file"][:-5]}">{W.e(cfg["head"])} weather by month</a>. '
            f"Visitors a day, to the nearest thousand, are the people who flew to Hawaiʻi and were on {W.e(cfg['name'])} on an average day. That "
            f"number and the average price of a hotel night{hotel_area(isl)} are the State of Hawaiʻi's for {y}.")
    first = [W.MONTHS[m - 1] for m in DATA["first_counts"]]
    if first:
        out += f" For {join(first)} the visitor number is its first count, which it corrects later."
    return out + f' All four islands side by side: <a href="/{STATEWIDE[:-5]}">best time to visit Hawaiʻi</a>.'


def table(isl, I):
    cfg, D, cols = W.ISL[isl], DATA["islands"][isl], GUIDES[isl]["cols"]
    th = lambda t: f"<th {W.YTH}>{W.e(t)}</th>"
    rows = "".join(
        f"<tr><td {W.YTD}>{W.month_link(isl, m)}</td>"
        + "".join(f"<td {W.YTD}>{c}</td>" for c in [cell(f, I["areas"][a][f][m]) for _, f, a in cols] + [thousand(D["per_day"][m]), f"${D['hotel_usd'][m]}"])
        + "</tr>" for m in range(12))
    what = "weather" if any(f == "tmax" for _, f, _ in cols) else "rain"
    return (f'<section class="sec"><h2>{W.e(cfg["head"])} by month: {what}, visitors and hotel prices</h2>'
            f"{W.YTABLE}<caption {W.CAP}>Each month links to its own page</caption><tr>{th('Month')}{''.join(th(h) for h, _, _ in cols)}{th('Visitors a day')}{th('Hotel night')}</tr>{rows}</table></div>"
            f"<p>{small_print(isl, I)}</p></section>")


def questions(isl):
    """[(question, answer)], both plain text."""
    cfg, (low, high), (cheap, dear), y = W.ISL[isl], crowds(isl), prices(isl), DATA["year"]
    few = lambda x: f"{join(x[1])} with about {x[0]:,}"
    price = lambda x: f"{join(x[1])} at ${x[0]}"
    pct = DATA["islands"][isl]["rooms_pct"]
    full, empty = max(range(12), key=lambda i: pct[i]), min(range(12), key=lambda i: pct[i])
    return [
        (f"What is the least crowded month on {cfg['name']}?",
         f"{join(low[0][1])}, by the State's numbers for {y}: about {low[0][0]:,} visitors on the island on an average day. Next came "
         f"{few(low[1])}, then {few(low[2])}. "
         f"{join(high[0][1])} was the busiest with about {high[0][0]:,}, then {few(high[1])}. Hotels had the most rooms taken in "
         f"{W.MONTHS[full]}, {W.whole(pct[full])} percent, and the fewest in {W.MONTHS[empty]}, {W.whole(pct[empty])} percent."),
        (f"What is the cheapest month to visit {cfg['name']}?",
         f"Hotel rooms{hotel_area(isl)} cost the least in {join(cheap[0][1])} of {y}: ${cheap[0][0]} a night on average. Next came {price(cheap[1])}. "
         f"{join(dear[0][1])} was the most expensive month at ${dear[0][0]}, then {price(dear[1])} and {price(dear[2])}. An average for a whole "
         f"month hides the weeks inside it, so ask for the price of your own dates, with fees and tax."),
    ]


def block(isl, I):
    qs = "".join(f'<section class="sec"><h2>{W.e(q)}</h2><p>{W.e(a)}</p></section>' for q, a in questions(isl))
    return f"<!-- bt:year -->{table(isl, I)}{qs}<!-- /bt:year -->"


def page(h, isl, I):
    def put(s, name, text, first):
        rx = re.compile(rf"<!-- bt:{name} -->.*?<!-- /bt:{name} -->", re.S)
        return rx.sub(lambda _: text, s, count=1) if rx.search(s) else first(s)

    def first_facts(s):
        x = W.must(FACTS_RE, s, "Quick facts box", re.S)
        return s[:x.start(2)] + f"<!-- bt:facts -->{facts(isl)}<!-- /bt:facts -->" + s[x.start(2):]

    def first_year(s):
        x = W.must(FACTS_RE, s, "Quick facts box", re.S)
        return s[:x.end()] + "\n" + block(isl, I) + s[x.end():]

    def first_sources(s):
        x = W.must(SOURCES_RE, s, "Sources fold", re.S)
        return s[:x.start(1)] + f"<!-- bt:sources -->{sources()}<!-- /bt:sources -->" + s[x.start(1):]
    h = put(h, "facts", f"<!-- bt:facts -->{facts(isl)}<!-- /bt:facts -->", first_facts)
    h = put(h, "sources", f"<!-- bt:sources -->{sources()}<!-- /bt:sources -->", first_sources)
    return put(h, "year", block(isl, I), first_year)


def by_hand(h, isl):
    """the sentences outside our marks, and the parts of the search description, that name a month the numbers do not bear out"""
    desc = html.unescape(W.must(r'<meta name="description" content="([^"]*)"', h, "search description").group(1))
    text = re.sub(r"<!-- bt:(\w+) -->.*?<!-- /bt:\1 -->|<(script|style)\b.*?</\2>", "\n", h, flags=re.S)
    text = html.unescape(re.sub(r"</?(?:a|b|strong|em)\b[^>]*>", "", text))
    wrong = []
    for s in re.split(r"(?<=[.!?])\s+|<[^>]+>|\n", text) + desc.split(", "):
        for words, field, top, n in SAYS:
            v = DATA["islands"][isl][field]
            edge = sorted(v, reverse=top)[n - 1]
            for m in re.findall("|".join(W.MONTHS), s) if re.search(words, s, re.I) else []:
                x = v[W.MONTHS.index(m)]
                if x < edge if top else x > edge:
                    wrong.append(f"{m} ({x:,}) in: {s.strip()}")
    return wrong


def statewide_behind():
    """the months whose numbers in the two tables of the statewide page are not those of the data"""
    isl = [DATA["islands"][k] for k in ("kauai", "maui", "oahu", "hawaii")]
    rows = [[html.unescape(re.sub(r"<[^>]+>", "", c)) for c in re.findall(r"<td[^>]*>(.*?)</td>", r, re.S)]
            for r in re.findall(r"<tr>(.*?)</tr>", (ROOT / STATEWIDE).read_text(encoding="utf-8"), re.S)]
    old = []
    for m, month in enumerate(W.MONTHS):
        want = [[thousand(i["per_day"][m]) for i in isl] + [thousand(DATA["state"]["per_day"][m])], [f"${i['hotel_usd'][m]}" for i in isl]]
        if [r[1:] for r in rows if r and r[0] == month][:2] != want:
            old.append(month)
    return old


def main():
    check = "--check" in sys.argv
    weather = json.loads(W.DATA.read_text(encoding="utf-8"))["islands"]
    behind, wrong = [], []
    for isl, G in GUIDES.items():
        rel = G["file"]
        p = ROOT / rel
        h = p.read_text(encoding="utf-8")
        new = page(h, isl, weather[isl])
        wrong += [f"{rel}: {w}" for w in by_hand(new, isl)]
        if new != h:
            behind.append(rel)
            if not check:
                p.write_text(new, encoding="utf-8")
    print(f"best time guides: {len(GUIDES)} | {'behind the data' if check else 'written'}: {len(behind)}")
    if wrong:
        sys.exit("a sentence written by hand disagrees with the State's numbers:\n  " + "\n  ".join(wrong))
    if check and behind:
        sys.exit("run python3 scripts/build_best_time.py: " + ", ".join(behind))
    old = statewide_behind()
    if old:
        (sys.exit if check else print)(f"{STATEWIDE} is behind the data ({', '.join(old)}): run python3 scripts/build_hawaii_pages.py --only=best-time")


if __name__ == "__main__":
    main()
