#!/usr/bin/env python3
"""A page that says the sun sets into the ocean here, or comes up out of it, has to be right about the day, the hour and the beach.

Why: until Dec 27 2026 the four sunset lists named the beaches that face west by their record. That left out Waikīkī and
Poʻipū, where the sun goes into the ocean all winter, and it held beaches where a headland hides the sun for months. The
days are now worked out (scripts/sunset_months.py, and scripts/sunrise_months.py for the other end of the day) and kept in
scripts/data/sunset_dates.json and sunrise_dates.json. Five kinds of page read them: the two lists of each island, the page of
each beach, the month pages, the Kauaʻi sunset list and the live map on them.

- each file holds every beach on the map, at the pin it has now, with the days its script gives today,
- the clock agrees with the times that the Navy, the State and the almanacs print,
- views anyone can check from the sand come out right: Kekaha sees the sun set behind Niʻihau, Lanikai sees it rise behind Nā Mokulua,
- the island lists, the beach pages and the month pages say what the files say, and what is said of a whole shore holds for each beach on it,
- a closed park, and a ledge that waves sweep people off, is on no page as a place to watch from,
- a beach whose park is shut at that hour stands under a heading that says so,
- the hours of parks and lifeguards stand for beaches that exist.

After a pin moves: python3 scripts/sunset_months.py --write, python3 scripts/sunrise_months.py --write, then the builders named in CLAUDE.md.

Run: python3 scripts/test_sunset.py
"""
import datetime
import html
import pathlib
import re
import sys

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
import add_sunset_faq as A  # noqa: E402
import build_best_pages as B  # noqa: E402
import build_month_weather as W  # noqa: E402
from build_near_pages import miles  # noqa: E402
import build_season_pages as S  # noqa: E402
import build_today_pages as T  # noqa: E402
import sunrise_months as R  # noqa: E402
import sunset_months as M  # noqa: E402

TOWNS = {"Hilo": (19.724, -155.09), "Kahului": (20.889, -156.47), "Honolulu": (21.307, -157.858), "Līhuʻe": (21.981, -159.371), "Lahaina": (20.878, -156.683)}
# Printed times, (town, month, day, "h:mm"). The sunsets were read December 26, 2026. The sunrises are the State of Hawaiʻi Data Book's, table
# 5.44 of its 1999 edition, from the U.S. Naval Observatory (files.hawaii.gov/dbedt/economic/databook/1999-individual/05/054499.pdf), read
# December 28, 2026 through web search.
PRINTED = {
    M: [("Honolulu", 12, 21, "17:55"), ("Honolulu", 6, 20, "19:16"), ("Līhuʻe", 12, 21, "18:00"), ("Līhuʻe", 6, 21, "19:24"), ("Lahaina", 6, 14, "19:08")],
    R: [(town, m, d, at) for (m, d), row in {(3, 20): ("6:24", "6:30", "6:35", "6:41"), (6, 20): ("5:43", "5:46", "5:50", "5:55"),
                                             (9, 22): ("6:09", "6:15", "6:20", "6:26"), (12, 21): ("6:50", "6:58", "7:05", "7:12")}.items()
        for town, at in zip(("Hilo", "Kahului", "Honolulu", "Līhuʻe"), row)]}
# (island, beach, month, what the sun goes down into, or comes up out of, in the middle of it)
VIEWS = {
    M: [("kauai", "kekaha", 3, "ocean"), ("kauai", "kekaha", 2, "niihau"), ("kauai", "kekaha", 6, "land"), ("kauai", "hanalei", 6, "ocean"),
        ("kauai", "hanalei", 12, "land"), ("kauai", "poipu", 12, "ocean"), ("kauai", "poipu", 6, "land"), ("kauai", "kee", 6, "ocean"),
        ("oahu", "waikiki", 1, "ocean"), ("oahu", "waikiki", 6, "land"), ("oahu", "sunset_beach", 6, "ocean"), ("oahu", "sunset_beach", 12, "land"),
        ("maui", "kaanapali", 12, "lanai"), ("maui", "kaanapali", 6, "molokai"), ("maui", "kamaole_iii", 12, "ocean"), ("maui", "kamaole_iii", 4, "lanai"),
        ("hawaii", "hapuna", 6, "ocean"), ("hawaii", "hapuna", 12, "ocean"), ("hawaii", "magic_sands", 3, "ocean")],
    R: [("kauai", "kapaa_beach_park", 6, "ocean"), ("kauai", "kapaa_beach_park", 12, "ocean"), ("kauai", "anini", 6, "ocean"), ("kauai", "anini", 12, "land"),
        ("kauai", "shipwreck", 12, "ocean"), ("kauai", "shipwreck", 6, "land"), ("oahu", "lanikai", 3, "mokulua"), ("oahu", "lanikai", 2, "ocean"),
        ("oahu", "waimanalo_bay", 2, "manana"), ("oahu", "waimanalo_bay", 6, "ocean"), ("oahu", "makapuu", 6, "ocean"), ("oahu", "makapuu", 12, "land"),
        ("oahu", "diamond_head_beach", 6, "land"), ("maui", "koki", 6, "ocean"), ("maui", "koki", 12, "ocean"), ("hawaii", "pololu", 6, "ocean")]}
NEVER = {M: [("kauai", "kealia"), ("kauai", "lydgate"), ("oahu", "lanikai"), ("oahu", "hanauma_bay"), ("maui", "hamoa"), ("hawaii", "punaluu")],
         R: [("kauai", "kekaha"), ("kauai", "hanalei"), ("kauai", "poipu"), ("oahu", "waikiki"), ("oahu", "sunset_beach"), ("hawaii", "hapuna")]}
# Where a sunrise list says that the land is in the way all year: a beach, or every beach of an area. Pololū is the one of Kohala that faces it.
SHORES = {"kauai": ("poipu", "hanalei"), "maui": ("West Maui", "South Maui"), "oahu": ("waikiki", "kuhio_beach"), "big-island": ("Kona", "Kohala")}
# Parks that are shut as the sun comes up on most days, or are not: the City opens the lot at Kualoa at 7am, and the sun is up before that but in winter.
SHUT = {("oahu", "kualoa", 6): True, ("oahu", "kualoa", 1): False, ("oahu", "waimanalo_bay", 6): True, ("oahu", "waimanalo_bay", 12): False,
        ("oahu", "kailua_beach_park", 6): False, ("oahu", "bellows", 1): True, ("oahu", "bellows", 6): True, ("maui", "hana_bay", 6): True,
        ("maui", "koki", 6): False, ("kauai", "lydgate", 6): False, ("hawaii", "honolii", 6): True}
FAILS, RAN = [], 0


def ok(cond, msg):
    global RAN
    RAN += 1
    if not cond:
        FAILS.append(msg)


def text(h):
    return re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]+>", " ", h)))


def day(month, d=15):
    return datetime.date(2027, month, d).timetuple().tm_yday


def minutes(at):
    h, m = map(int, at.split(":"))
    return h * 60 + m


def days_seen(m, island, beach):
    return M.seen(m.load(island)[beach])[0]


def test_the_files_are_what_the_scripts_give():
    for m in (M, R):
        kept, now, name = m.load(), m.work_out(), m.DATA.name
        for i in M.ISLANDS:
            ok(set(kept[i]) == set(M.pins(i)), f"{i}: {name} and the map hold different beaches: {sorted(set(kept[i]) ^ set(M.pins(i)))}")
            for b, r in now[i].items():
                ok(kept[i].get(b) == r, f"{i} {b}: the days or the pin changed. Run python3 scripts/{m.__name__}.py --write")


def test_the_clock():
    for m, printed in PRINTED.items():
        for town, month, d, at in printed:
            got = m.clock(day(month, d), *TOWNS[town])
            ok(abs(got - minutes(at)) <= 1, f"{m.WORD} in {town} on {month}/{d}: {M.hour(got)}, printed {at}")
    for isl, cfg in W.ISL.items():                          # the month pages give both and the day length, from another equation
        for n in range(12):
            _, lat, lon = cfg["sun"]
            up, down, _ = W.sun(lat, lon, n + 1)
            ok(abs(M.clock(day(n + 1), lat, lon) - 720 - minutes(down.split()[0])) <= 2, f"{isl} {W.MONTHS[n]}: the month page says {down}, the clock {M.hour(M.clock(day(n + 1), lat, lon))}")
            ok(abs(R.clock(day(n + 1), lat, lon) - minutes(up.split()[0])) <= 2, f"{isl} {W.MONTHS[n]}: the month page says {up}, the clock {M.hour(R.clock(day(n + 1), lat, lon))}")


def test_views_people_know():
    for m, views in VIEWS.items():
        for i, b, month, what in views:
            got = M.each_day(m.load(i)[b]["days"])[day(month) - 1]
            ok(got == what or what == "ocean" and got in getattr(m, "FAR", ()), f"{m.WORD} at {i} {b} in mid {W.MONTHS[month - 1]}: {got}, not {what}")
    for m, beaches in NEVER.items():
        for i, b in beaches:
            ok(days_seen(m, i, b) == 0, f"{i} {b} faces away from every {m.WORD} and has {days_seen(m, i, b)} days")


def test_the_words():
    """The sentence of a beach gives the same days as its runs, and never a verdict."""
    for m, over in ((M, ("into the ocean",)), (R, ("out of the ocean", "over the water"))):
        for i in M.ISLANDS:
            for b, r in m.load(i).items():
                if not M.seen(r)[0]:
                    continue
                said, kinds = m.sentence(r), set(m.into(r))
                ok(any(w in said for w in over) == ("ocean" in kinds), f"{i} {b}: {said}")
                ok(("behind the land" in said) == ("land" in kinds), f"{i} {b} is wrong about the land: {said}")
                ok(all(M.NAMES[k] in said for k in kinds - {"ocean", "land"}), f"{i} {b} leaves out an island: {said}")
                ok(not re.search(r"\bsafe|[\u2012-\u2015]", m.about(i, b)), f"{i} {b}: {m.about(i, b)}")


def test_names_stand_for_beaches_on_the_map():
    known = {(i, b) for i in M.ISLANDS for b in M.load(i)}
    for name, table in (("GATES and BOOK of sunset_months.py", {*M.GATES, *M.BOOK}),
                        ("GATES, WEEKENDS, NOTES, STAND and GAPS of sunrise_months.py", {*R.GATES, *R.WEEKENDS, *R.NOTES, *R.STAND, *R.GAPS}),
                        ("ELSEWHERE", {(i, b) for m in (M, R) for i, (_, beaches) in m.ELSEWHERE.items() for b in beaches})):
        ok(table <= known, f"{name}: {sorted(table - known)} is not on the map")
    for m in (M, R):
        ok(all(any(b == x for _, x in known) for b in m.NEVER), f"NEVER of {m.__name__}.py names a beach that is not on the map")


def test_the_notes_on_one_beach():
    """Two notes of sunrise_months.py give days of their own: Keālia seen from its pin by the tower, and Koki from the middle of the sand."""
    def view(island, at):
        outline, (lat, lon) = R.mirror(M.rings(island)), at
        here = sorted(M.beach(outline, lat, -lon)[1], key=lambda spot: -spot[1])
        way = lambda d: round(2 * (M.toward(R.sun(d)[0], lat) - 240))                                                          # noqa: E731
        return M.clear(outline, lat, -lon), R.looks(R.heights(island, R.ISLETS), here, lat, -lon)[len(here) // 2], way
    seen, _, way = view("kauai", M.pins("kauai")["kealia"])
    hidden = M.on(lambda d: seen[way(d)] < .5)
    ok(hidden and hidden in R.NOTES["kauai", "kealia"], f"kealia: the point hides the sunrise {hidden}")
    _, near, way = view("maui", M.pins("maui")["koki"])
    behind = M.on(lambda d: near[way(d)] == "alau")
    ok(behind and behind in R.NOTES["maui", "koki"], f"koki: the sun comes up behind the island {behind}")


def test_the_parks_that_are_shut():
    for (i, b, month), shut in SHUT.items():
        ok(R.closed(i, b, day(month)) == shut, f"{i} {b} in mid {W.MONTHS[month - 1]}: closed at sunrise is {not shut}, not {shut}")


def test_the_island_lists():
    for m in (M, R):
        for k, isl in S.ISLANDS.items():
            rows, name = B.sun_rows(k, m), f"{k}-{m.WORD}-beaches"
            page = (T.ROOT / f"{k}/best/{name}.html").read_text(encoding="utf-8")
            listed = re.findall(r'<a class="row" href="/(?:[\w-]+/)?today/([\w-]+)"', page)
            ok(listed == [b["id"] for b in rows], f"{name}: the list on the page and the file differ: {sorted(set(listed) ^ {b['id'] for b in rows})}")
            ok({b["id"] for b in rows} == {b["id"] for b in S.beaches_for(k) if B.has_page(k, b) and not b.get("park_closed") and b["id"] not in m.NEVER
                                           and days_seen(m, isl["app"], b["id"])}, f"{name}: the list does not hold every beach with a view, or holds one more")
            flat, last = text(page), page.find(f"<h2>The view is there, but on most days {m.SHUT}</h2>")
            shut = [b["id"] for b in rows if m.shut_out(isl["app"], b["id"])]
            ok((last > 0) == bool(shut), f"{name}: the heading for parks that are shut at that hour and the rows do not agree")
            for b in rows:
                ok(f"{m.about(isl['app'], b['id'])} {m.gate(isl['app'], b['id'])}".strip() in flat, f"{name}: the row of {b['id']} does not give the days and the gate of the file")
                ok(not shut or (page.find(f'today/{b["id"]}"><span class="rdot') > last) == (b["id"] in shut), f"{name}: {b['id']} stands in the wrong group")
            pin = m.load(isl["app"])[B.SUN[m]["page"][k]["at"][1]]["pin"]
            for n, month in enumerate(W.MONTHS, 1):
                first, mid = (M.hour(m.clock(day(n, d), *pin), full=True) for d in (1, 15))
                ok(f"<td>{month}</td><td>{first}</td><td>{mid}</td>" in page, f"{name}: the table has no {first} and {mid} for {month}")
            view = re.search(r'data-view="([^"]*)"', page)
            pins = re.search(r"pins=([\w,]+)", view[1]) if view else None
            ok(pins and set(pins[1].split(",")) == set(listed), f"{name}: the live map does not open on the beaches of the list. Run scripts/live_map.py")


def test_what_is_said_of_a_whole_shore():
    for k, areas in SHORES.items():
        app = S.ISLANDS[k]["app"]
        shore = [b for b in S.beaches_for(k) if b["id"] in areas or b["r"] in areas]
        ok(all(any(a in (b["id"], b["r"]) for b in shore) for a in areas), f"{k}: no beach of ours is at {' or '.join(areas)}")
        for b in shore:
            ok(b["id"] == "pololu" or not days_seen(R, app, b["id"]), f"{k} {b['id']} sees the sunrise, and the list says that nothing there does")
    pins = M.pins("oahu")
    near = min((b["id"] for b in B.sun_rows("oahu", R)), key=lambda b: miles(*pins["waikiki"], *pins[b]))
    ok(near == "diamond_head_beach", f"the beach on the sunrise list nearest to Waikīkī is {near}")


def test_the_beach_pages():
    pages = [(path, path.read_text(encoding="utf-8"), b, island) for path, b, island in A.pages()]
    for path, page, b, island in pages:
        ok(A.put(page, b, island) == page, f"{path.relative_to(T.ROOT)}: run python3 scripts/add_sunset_faq.py")
    for starts, m in A.SUNS.items():
        answer = {b["id"]: text(page.split(f"<dt>{starts}")[1].split("<dd>")[1].split("</dd>")[0]) for _, page, b, _ in pages if f"<dt>{starts}" in page}
        want = {b["id"] for *_, b, _ in pages if not b.get("park_closed") and b["id"] not in m.NEVER}
        ok(set(answer) == want, f"the question on the {m.WORD} is on the wrong beach pages: {sorted(set(answer) ^ want)}")
        listed = {b["id"] for k in S.ISLANDS for b in B.sun_rows(k, m)}
        said = {b for b, a in answer.items() if not a.startswith(("No. ", "From most of the beach, no. "))}
        ok(said == listed, f"a page and the {m.WORD} list of its island do not agree on {sorted(said ^ listed)}")


def test_the_month_pages():
    for isl, m, path in W.targets():
        q, answer, _ = W.sunset(isl, m)
        ok(f"<h2>{html.escape(q, quote=False)}</h2><p>{answer}</p>" in path.read_text(encoding="utf-8"), f"{path.relative_to(T.ROOT)}: run python3 scripts/build_month_weather.py")


if __name__ == "__main__":
    for name, fn in list(globals().items()):
        if name.startswith("test_"):
            fn()
    print("\n".join(FAILS[:40]))
    print(f"{'FAIL' if FAILS else 'PASS'} · {RAN} checks, {len(FAILS)} failed")
    sys.exit(bool(FAILS))
