#!/usr/bin/env python3
"""Write the year by month into the guide on the best time to visit an island.

Why: people ask for the cheapest month and the least crowded one, and until Dec 28 2026 our Kauaʻi guide answered from other
websites. It said that prices and crowds peak from December to March. The State's own counts say otherwise: January and
February are among the quiet months, and September had the fewest visitors and the lowest hotel prices of 2025.

What it writes, between <!-- bt:... --> marks, and nothing else on the page:
  * two lines in Quick facts: the quietest and the busiest month, the cheapest and the dearest
  * after the Quick facts box a table of the twelve months, each linked to its page: average high and rain at the island's main
    weather station (NOAA normals, scripts/data/month_weather.json), visitors and the average price of a hotel night (State of
    Hawaiʻi, scripts/data/visitor_months.json), and two question sections answered from the same numbers
An island gets it once it stands in GUIDES and has its numbers in the data file.

    python3 scripts/build_best_time.py            # write
    python3 scripts/build_best_time.py --check    # report only, exit 1 when a page is behind the data
"""
import json
import pathlib
import re
import sys

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
import build_month_weather as W  # noqa: E402

ROOT = pathlib.Path(__file__).resolve().parent.parent
DATA = json.loads((ROOT / "scripts/data/visitor_months.json").read_text(encoding="utf-8"))
GUIDES = {"kauai": "guide/best-time-to-visit-kauai.html"}
FACTS_RE = r'(<div class="facts"><h2>Quick facts</h2><ul>)(.*?)(</ul></div>)'


def thousand(n):
    return f"{round(n, -3):,}"


def join(names):
    return names[0] if len(names) == 1 else f"{', '.join(names[:-1])} and {names[-1]}"


def ranked(values, key=lambda v: v):
    """[(value as shown, [months])] from the lowest up. Months that read the same on the page stand together."""
    out = {}
    for i, v in enumerate(values):
        out.setdefault(key(v), []).append(W.MONTHS[i])
    return sorted(out.items())


def crowds(isl):
    """(quietest first, busiest first) as (visitors to the thousand, months)."""
    r = ranked(DATA["islands"][isl]["visitors"], lambda v: round(v, -3))
    return r, r[::-1]


def prices(isl):
    r = ranked(DATA["islands"][isl]["hotel_usd"])
    return r, r[::-1]


def facts(isl):
    (low, high), (cheap, dear), y = crowds(isl), prices(isl), DATA["year"]
    return (f"<li>Fewest visitors in {y}: {join(low[0][1])}, about {low[0][0]:,}. Most: {join(high[0][1])}, about {high[0][0]:,}.</li>"
            f"<li>Lowest hotel prices in {y}: {join(cheap[0][1])}, ${cheap[0][0]} a night on average. Highest: {join(dear[0][1])}, ${dear[0][0]}.</li>")


def table(isl, I):
    cfg, D, y = W.ISL[isl], DATA["islands"][isl], DATA["year"]
    a = I["areas"][cfg["lead"]]
    th = lambda t: f"<th {W.YTH}>{W.e(t)}</th>"
    rows = "".join(
        f"<tr><td {W.YTD}>{W.month_link(isl, m)}</td>"
        + "".join(f"<td {W.YTD}>{c}</td>" for c in (f"{W.whole(a['tmax'][m])}°F", f"{a['prcp'][m]:.1f} in", thousand(D["visitors"][m]), f"${D['hotel_usd'][m]}"))
        + "</tr>" for m in range(12))
    return (f'<section class="sec"><h2>{W.e(cfg["head"])} by month: weather, visitors and hotel prices</h2>'
            f"{W.YTABLE}<caption {W.CAP}>Each month links to its own page</caption><tr>{th('Month')}{th('High')}{th('Rain')}{th('Visitors')}{th('Hotel night')}</tr>{rows}</table></div>"
            f"<p>High and rain are NOAA's averages for {W.e(a['at'])}, 1991 to 2020. Visitors, to the nearest thousand, and the average price of a "
            f"hotel night are the State of Hawaiʻi's numbers for {y}.</p></section>")


def questions(isl):
    """[(question, answer)], both plain text."""
    cfg, (low, high), (cheap, dear), y = W.ISL[isl], crowds(isl), prices(isl), DATA["year"]
    few = lambda x: f"{join(x[1])} with about {x[0]:,}"
    price = lambda x: f"{join(x[1])} at ${x[0]}"
    pct = DATA["islands"][isl]["rooms_pct"]
    full, empty = max(range(12), key=lambda i: pct[i]), min(range(12), key=lambda i: pct[i])
    return [
        (f"What is the least crowded month on {cfg['name']}?",
         f"{join(low[0][1])}, by the State's count of visitors in {y}: about {low[0][0]:,}. Next came {few(low[1])}, then {few(low[2])}. "
         f"{join(high[0][1])} was the busiest with about {high[0][0]:,}, then {few(high[1])}. Hotels had the most rooms taken in "
         f"{W.MONTHS[full]}, {W.whole(pct[full])} percent, and the fewest in {W.MONTHS[empty]}, {W.whole(pct[empty])} percent."),
        (f"What is the cheapest month to visit {cfg['name']}?",
         f"Hotel rooms cost the least in {join(cheap[0][1])} of {y}: ${cheap[0][0]} a night on average. Next came {price(cheap[1])}. "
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
    h = put(h, "facts", f"<!-- bt:facts -->{facts(isl)}<!-- /bt:facts -->", first_facts)
    return put(h, "year", block(isl, I), first_year)


def main():
    check = "--check" in sys.argv
    weather = json.loads(W.DATA.read_text(encoding="utf-8"))["islands"]
    behind = []
    for isl, rel in GUIDES.items():
        p = ROOT / rel
        h = p.read_text(encoding="utf-8")
        new = page(h, isl, weather[isl])
        if new != h:
            behind.append(rel)
            if not check:
                p.write_text(new, encoding="utf-8")
    print(f"best time guides: {len(GUIDES)} | {'behind the data' if check else 'written'}: {len(behind)}")
    if check and behind:
        sys.exit("run python3 scripts/build_best_time.py: " + ", ".join(behind))


if __name__ == "__main__":
    main()
