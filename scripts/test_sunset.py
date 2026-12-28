#!/usr/bin/env python3
"""A page that says the sun sets into the ocean here has to be right about the day, the hour and the beach.

Why: until Dec 27 2026 the four sunset lists named the beaches that face west by their record. That left out Waikīkī and
Poʻipū, where the sun goes into the ocean all winter, and it held beaches where a headland hides the sun for months. The
days are now worked out (scripts/sunset_months.py) and kept in scripts/data/sunset_dates.json, and five kinds of page
read them: the island list, the page of each beach, the month pages, the Kauaʻi sunset list and the live map on them.

- the file holds every beach on the map, at the pin it has now, with the days the script gives today,
- the clock agrees with sunset times that the Navy and the almanacs print,
- views anyone can check from the sand come out right: Kekaha sees the sun behind Niʻihau, Hanalei only in summer,
- the island list, the beach pages and the month pages say what the file says,
- a closed park, and a ledge that waves sweep people off, is on no page as a place to watch from,
- the hours of parks and lifeguards stand for beaches that exist.

After a pin moves: python3 scripts/sunset_months.py --write, then the builders named in CLAUDE.md.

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
import build_season_pages as S  # noqa: E402
import build_today_pages as T  # noqa: E402
import sunset_months as M  # noqa: E402

# Printed sunset times, read December 26 2026: Honolulu, Līhuʻe and Lahaina on the days the sun sets earliest, latest or turns.
PRINTED = [("Honolulu", 21.307, -157.858, 12, 21, 17, 55), ("Honolulu", 21.307, -157.858, 6, 20, 19, 16),
           ("Līhuʻe", 21.981, -159.371, 12, 21, 18, 0), ("Līhuʻe", 21.981, -159.371, 6, 21, 19, 24), ("Lahaina", 20.878, -156.683, 6, 14, 19, 8)]
# (island, beach, month, what the sun goes down into in the middle of it)
VIEWS = [("kauai", "kekaha", 3, "ocean"), ("kauai", "kekaha", 2, "niihau"), ("kauai", "kekaha", 6, "land"), ("kauai", "hanalei", 6, "ocean"),
         ("kauai", "hanalei", 12, "land"), ("kauai", "poipu", 12, "ocean"), ("kauai", "poipu", 6, "land"), ("kauai", "kee", 6, "ocean"),
         ("oahu", "waikiki", 1, "ocean"), ("oahu", "waikiki", 6, "land"), ("oahu", "sunset_beach", 6, "ocean"), ("oahu", "sunset_beach", 12, "land"),
         ("maui", "kaanapali", 12, "lanai"), ("maui", "kaanapali", 6, "molokai"), ("maui", "kamaole_iii", 12, "ocean"), ("maui", "kamaole_iii", 4, "lanai"), ("hawaii", "hapuna", 6, "ocean"),
         ("hawaii", "hapuna", 12, "ocean"), ("hawaii", "magic_sands", 3, "ocean")]
NEVER = [("kauai", "kealia"), ("kauai", "lydgate"), ("oahu", "lanikai"), ("oahu", "hanauma_bay"), ("maui", "hamoa"), ("hawaii", "punaluu")]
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


def test_the_file_is_what_the_script_gives():
    kept, now = M.load(), M.work_out()
    for i in M.ISLANDS:
        ok(set(kept[i]) == set(M.pins(i)), f"{i}: sunset_dates.json and the map hold different beaches: {sorted(set(kept[i]) ^ set(M.pins(i)))}")
        for b, r in now[i].items():
            ok(kept[i].get(b) == r, f"{i} {b}: the days or the pin changed. Run python3 scripts/sunset_months.py --write")


def test_the_clock():
    for place, lat, lon, m, d, h, mm in PRINTED:
        got = M.clock(day(m, d), lat, lon)
        ok(abs(got - h * 60 - mm) <= 1, f"{place} {m}/{d}: {M.hour(got)}, printed {h - 12}:{mm:02d}pm")
    for isl, cfg in W.ISL.items():                          # the month pages also give the day length, from another equation
        for m in range(12):
            said, (_, lat, lon) = W.sun(*cfg["sun"][1:], m + 1)[1], cfg["sun"]
            h, mm = map(int, said.split(" ")[0].split(":"))
            ok(abs(M.clock(day(m + 1), lat, lon) - (h + 12) * 60 - mm) <= 2, f"{isl} {W.MONTHS[m]}: the month page says {said}, the clock {M.hour(M.clock(day(m + 1), lat, lon))}")


def test_views_people_know():
    for i, b, m, what in VIEWS:
        got = M.each_day(M.load(i)[b]["days"])[day(m) - 1]
        ok(got == what, f"{i} {b} in mid {W.MONTHS[m - 1]}: {got}, not {what}")
    for i, b in NEVER:
        ok(M.seen(M.load(i)[b])[0] == 0, f"{i} {b} faces away from every sunset and has {M.seen(M.load(i)[b])[0]} days")


def test_the_words():
    """The sentence of a beach gives the same days as its runs, and never a verdict."""
    for i in M.ISLANDS:
        for b, r in M.load(i).items():
            if not M.seen(r)[0]:
                continue
            said = M.sentence(r)
            kinds = {k for k, *_ in M.smooth(r["days"])}
            ok(("into the ocean" in said) == ("ocean" in kinds), f"{i} {b}: {said}")
            ok("behind the land" in said or "land" not in kinds, f"{i} {b} leaves out the land: {said}")
            ok(not re.search(r"\bsafe|[\u2012-\u2015]", said), f"{i} {b}: {said}")
    known = {(i, b) for i in M.ISLANDS for b in M.load(i)}
    ok(set(M.GATES) <= known and set(M.BOOK) <= known, "a park hour in sunset_months.py names a beach that is not on the map")
    ok(all(any(b == x for _, x in known) for b in M.NOT_AT_DUSK), "NOT_AT_DUSK names a beach that is not on the map")


def test_the_island_lists():
    for k, isl in S.ISLANDS.items():
        rows = B.sunset_rows(k)
        page = (T.ROOT / f"{k}/best/{k}-sunset-beaches.html").read_text(encoding="utf-8")
        listed = re.findall(r'<a class="row" href="/(?:[\w-]+/)?today/([\w-]+)"', page)
        ok(listed == [b["id"] for b in rows], f"{k}: the list on the page and the file differ: {sorted(set(listed) ^ {b['id'] for b in rows})}")
        flat = text(page)
        for b in rows:
            ok(M.sentence(B.sun_at(k, b)) in flat, f"{k} {b['id']}: the row does not give the days of the file")
            ok(not b.get("park_closed") and b["id"] not in M.NOT_AT_DUSK, f"{k} {b['id']} is no place to send people at dusk")
        for m in range(1, 13):
            at = M.hour(M.clock(day(m), *M.load(isl["app"])[B.SUNSET[k]["at"][1]]["pin"]), full=True)
            ok(re.search(rf"<td>{W.MONTHS[m - 1]}</td><td>[^<]*</td><td>{re.escape(at)}</td>", page), f"{k}: the table has no {at} for {W.MONTHS[m - 1]} 15")
        view = re.search(r'data-view="([^"]*)"', page)
        pins = re.search(r"pins=([\w,]+)", view[1]) if view else None
        ok(pins and set(pins[1].split(",")) == set(listed), f"{k}: the live map does not open on the beaches of the list. Run scripts/live_map.py")


def test_the_beach_pages():
    asked = 0
    for path, b, island in A.pages():
        page = path.read_text(encoding="utf-8")
        ok(A.put(page, b, island) == page, f"{path.relative_to(T.ROOT)}: run python3 scripts/add_sunset_faq.py")
        asked += f"<dt>{A.STARTS}" in page
    ok(asked == sum(len(B.sunset_rows(k)) for k in S.ISLANDS), f"{asked} beach pages answer the question, the four lists hold {sum(len(B.sunset_rows(k)) for k in S.ISLANDS)}")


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
