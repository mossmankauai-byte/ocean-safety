#!/usr/bin/env python3
"""What does the sun come up out of, seen from a given beach, and on which days of the year?

A sunrise is a sunset in a mirror. Turn the map around so that east is west, and the shore, the islands on the horizon and the way of the sun
are those of a sunset. So this file turns the map around and lets scripts/sunset_months.py look: the same spots along the beach, the same
rule that at least half of them have to see the sun over the water, the same words. Three things are its own:
  * the islands on the horizon. From Oʻahu that is Molokaʻi, and in December Haleakalā and the mountains of West Maui, 160 km away. From
    Kauaʻi all of Oʻahu lies under the horizon, and Hawaiʻi Island stands too far south for a sunrise seen from Maui.
  * the islets close to the shore: Nā Mokulua off Lanikai, Mānana (Rabbit Island) off Makapuʻu, Mokoliʻi off Kualoa, ʻĀlau off Hāna. So near
    a beach they stand in another direction from each end of it, so each spot looks for itself.
  * the gates. Many beach parks open after the sun is up. GATES holds the hour, by the agency that runs the park.
Trees and buildings are not in it, and neither are clouds, which often stand on the horizon at dawn.

--write puts the days for every beach on the map in scripts/data/sunrise_dates.json, with the pin they were worked out from.
scripts/build_best_pages.py (the sunrise list of each island) and sun_qa in scripts/build_today_pages.py (the question on each beach page)
read that file, and scripts/test_sunset.py fails when a pin has moved since.

Run: python3 scripts/sunrise_months.py [kauai|maui|oahu|hawaii ...]    print the days
     python3 scripts/sunrise_months.py --write                         write them for all four islands
"""
import datetime
import functools
import json
import math
import re
import sys

import sunset_months as M

WORD, DOES = "sunrise", "comes up over the water"
DATA = M.ROOT / "scripts/data/sunrise_dates.json"
HORIZON = {"oahu": ("molokai", "maui")}
ISLETS = {"oahu": ("mokulua", "manana", "kaohikaipu", "mokumanu", "mokolii", "mokuauia"), "maui": ("alau",)}
M.NAMES |= {"maui": "Maui", "mokulua": "the Mokulua islands", "manana": "Mānana (Rabbit Island)", "kaohikaipu": "Kāohikaipu",
            "mokumanu": "Moku Manu", "mokolii": "Mokoliʻi", "mokuauia": "Mokuʻauia (Goat Island)", "alau": "ʻĀlau Island"}
FAR = {"molokai": "Molokaʻi", "maui": "Maui"}         # on the horizon of Oʻahu, 40 to 160 km away
# Where to stand, when that is not at the pin: at Keālia the pin is by the tower at the north end, behind a point, and the beach goes south.
STAND = {("kauai", "kealia"): (22.0958, -159.3062)}
# Two islands of one name with a gap that the sun comes up in, and what the places on the beach are called from north to south.
GAPS = {("oahu", "lanikai"): "mokulua"}
PLACES = ("the north end", "the middle", "the south end")

# When the park, the lot or the road in opens, read December 28, 2026 through web search: the City's list of closure hours
# (honolulu.gov/dpr/park-closure-hours), its notice on Kailua, its camping site and rules (Waimānalo Bay, Bellows), the Navy's page on White
# Plains, Maui County's page on Hāna Beach Park, State Parks on Waiʻānapanapa, Hawaiʻi County's parks page ("generally 7 a.m. - 8 p.m.", and
# Isaac Hale and Honoliʻi by name) and Grove Farm's home page. Kauaʻi County posts the hours at each park, and we found them nowhere else.
# Minutes after midnight.
GATES = {
    ("kauai", "mahaulepu"): ("Grove Farm's website gives {} as the hour the road in opens", 8 * 60),
    ("maui", "hana_bay"): ("The County opens the park at {}", 7 * 60),
    ("maui", "waianapanapa"): ("The State opens the park at {}, and visitors need a reservation", 7 * 60),
    ("oahu", "bellows"): ("It is open to the public on weekends and holidays only, from {}", 6 * 60),
    ("oahu", "diamond_head_beach"): ("The City opens the park at {}", 5 * 60),
    ("oahu", "kailua_beach_park"): ("The City opens the park at {}", 4 * 60),
    ("oahu", "kalama_beach"): ("The City opens the parking lot at {}", 7 * 60),
    ("oahu", "kualoa"): ("The City opens the parking lot at {}", 7 * 60),
    ("oahu", "waialae_kahala"): ("The City opens the park at {}", 5 * 60),
    ("oahu", "waimanalo_bay"): ("The City opens the gates at {}", 6 * 60),
    ("oahu", "white_plains"): ("The Navy's page for the beach gives hours from {} to 4:30pm", 9 * 60),
    **{("hawaii", b): ("The County opens the park at {}", 7 * 60) for b in ("honolii", "pohoiki")},
    **{("hawaii", b): ("The County says that its parks generally open at {}", 7 * 60) for b in ("onekahakaha", "punaluu", "whittington")},
}
SHUT = "the way in or the lot is closed at sunrise"
HIDDEN = "The sun rises {}, and shows later here, over the land."
# Never offered as a sunrise spot, though the view is there: places that nobody should walk to in the dark, and one that is not open in time.
NEVER = {
    "queens_bath": "Queen's Bath is left out on purpose. Waves have swept people off its lava ledge, and the way down is a steep, muddy trail in the dark.",
    "kaihalulu_red_sand": "Kaihalulu (Red Sand Beach) is left out on purpose. The only way in is a narrow trail across a crumbling cliff.",
    "papakolea": "Papakōlea, the green sand beach, is left out on purpose. It is a walk of about 2.5 miles over open ground in the dark.",
    "south_point": "South Point is left out on purpose. It is a line of cliffs, and the edge is hard to see in the dark.",
    "kehena": "Kehena is left out on purpose. The way down is a steep, slick trail.",
    "hanauma_bay": "Hanauma Bay is left out because the first visitors are let in at 6:45am, watch a film and then walk down.",
}
# Open to the public on weekends and holidays only.
WEEKENDS = {("oahu", "bellows")}
NOTES = {
    ("kauai", "kealia"): "By the lifeguard tower at the north end a point hides it from mid March to late September.",
    ("maui", "koki"): "ʻĀlau Island stands due east of the beach, so in March and from mid September to mid October it comes up behind the island, seen "
                      "from the middle of the sand.",
    ("hawaii", "pololu"): "The lookout at the end of the road has the view too, without the steep trail in the dark.",
}
# Where on the island it does, for a beach that never sees it: the shore, two beaches there, and a sentence more.
ELSEWHERE = {"kauai": ("on the east side", {"lydgate": "Lydgate", "kapaa_beach_park": "Kapaʻa"}),
             "maui": ("around Hāna", {"koki": "Koki Beach", "hamoa": "Hāmoa"}),
             "oahu": ("on the windward side", {"lanikai": "Lanikai", "waimanalo_bay": "Waimānalo Bay"}),
             "hawaii": ("on the windward side", {"pololu": "Pololū Valley"})}
ALSO = {"hawaii": " The County's beach parks around Hilo and in Puna open at 7am, after sunrise all year."}


def heights(island, which):
    """the islands or islets in front of this one, east and west turned around: {id: (size of a cell in degrees, [(lat, -lon, meters), ...])}"""
    data = json.loads((M.ROOT / "scripts/data/neighbor_heights.json").read_text(encoding="utf-8"))["islands"]
    out = {}
    for i in which.get(island, ()):
        d = data[i]
        out[i] = d["cell"], [(la, -lo, m) for la, lo, m in M.cells(d)]
    return out


def mirror(outline):
    return [[(-x, y) for x, y in ring] for ring in outline]


def looks(islets, here, lat, lon):
    """for each spot: the islet that stands in each direction of M.LOOK, or ''"""
    kx = 111_320 * math.cos(math.radians(lat))
    return [M.horizon(islets, lat + y / 110_750, lon + x / kx) for x, y in here]


def sun(day):
    """how far north of the equator the sun stands at sunrise in Hawaiʻi on a day of 2027, and how far a sundial is ahead of the clock.
    M.sun is for the hour of a sunset, half a day later"""
    return M.sun(day - .4955)


def clock(day, lat, lon, low=0.833):
    """the time of sunrise in Hawaiʻi, in minutes after midnight. low=6 gives the time it is light enough to see your way"""
    north, ahead = sun(day)
    n, b = math.radians(north), math.radians(lat)
    half = math.degrees(math.acos((math.sin(math.radians(-low)) - math.sin(b) * math.sin(n)) / (math.cos(b) * math.cos(n))))
    return 720 - 4 * half - 4 * (lon + 150) - ahead


def days(outline, islands, islets, lat, lon, two=None):
    """What sunset_months.days gives, for the sunrise. The outline, the islands and the islets come turned around, the pin does not. two is
    the name of a pair of islets: then gap holds, for each of PLACES, the days on which the sun comes up between them"""
    seen = M.clear(outline, lat, -lon)
    if seen is None:
        return {"days": None, "part": [], "most": 0}
    here = sorted(M.beach(outline, lat, -lon)[1], key=lambda spot: -spot[1])
    there, near = M.horizon(islands, lat, -lon), looks(islets, here, lat, -lon)
    at = [round(2 * (M.toward(sun(d)[0], lat) - 240)) for d in range(1, 366)]
    what = []
    for k in at:
        by = {i: sum(spot[k] == i for spot in near) / len(here) for i in islets}
        islet = max(by, key=by.get, default=None)
        what.append("land" if seen[k] < .5 else islet if islet and by[islet] >= seen[k] / 2 else there[k] or "ocean")
    out = {"days": M.runs_of(what), **M.some(seen[k] for k in at)}
    if two:
        out["gap"] = [[r[1:] for r in M.runs_of([between(near[n], k, two) for k in at]) if r[0]] for n in (0, len(here) // 2, -1)]
    return out


def between(spot, k, two):
    """whether direction k is open and has the same islet on both sides of it"""
    return not spot[k] and two in spot[:k] and two in spot[k:]


def sentence(r):
    """What the sun comes up out of through the year at a beach, in words. The islands far off get a line of their own: seen from Oʻahu they
    come and go all winter. The days in the gap between two islets of one name count as theirs."""
    each = M.each_day(r["days"])
    runs = M.runs_of(["ocean" if w in FAR else w for w in each])
    for i, run in enumerate(runs):
        before, after = runs[i - 1][0], runs[(i + 1) % len(runs)][0]
        if before == after and before not in ("ocean", "land") and M.length(run) < 21:
            run[0] = before
    runs = M.smooth(M.runs_of(M.each_day(runs)))
    far = [w if w in FAR and now == "ocean" else "" for w, now in zip(each, M.each_day(runs))]
    who = [name for i, name in FAR.items() if any(w == i and M.length((w, a, z)) >= M.SHORT for w, a, z in M.runs_of(far))]
    says = M.sentence({**r, "days": runs}, "rises", "over the water" if who else "out of the ocean")
    if not who:
        return says
    rest = max((x for x in M.runs_of(far) if not x[0]), key=M.length)          # the longest time without them: the winter is what is left
    return f"{says} {M.first_up(M.span(rest[2] % 365 + 1, (rest[1] - 2) % 365 + 1))} it can come up behind {' or '.join(who)}, far off on the horizon."


def into(r):
    """what the sun comes up out of on each day of the year, without the short runs. The islands far off count as the ocean"""
    return ["ocean" if w in FAR else w for w in M.into(r)]


def about(island, beach):
    """what is said of the view from a beach"""
    r = load(island)[beach]
    gap = f"Between the two islands it comes up {seen_from(r['gap'][1])}, seen from the middle of the beach." if "gap" in r else ""
    return " ".join(x for x in (sentence(r), gap, NOTES.get((island, beach), "")) if x)


def seen_from(runs):
    return M.listed([M.span(*r) for r in runs])


@functools.cache
def load(island=None):
    data = json.loads(DATA.read_text(encoding="utf-8"))
    return data[island] if island else {i: data[i] for i in M.ISLANDS}


def elsewhere(island):
    return M.elsewhere(island, ELSEWHERE, load) + ALSO.get(island, "")


def all_dates(island):
    return M.all_dates(island, WORD)


# ── the clock ───────────────────────────────────────────────────────────────
def ends(pin):
    """((minutes, day) of the earliest sunrise of the year, the same of the latest)"""
    return M.ends(pin, clock)


def up_before(at, pin):
    """the days on which the sun is up before an hour, in words: 'all year', 'from mid May to early July' or ''"""
    return M.on(lambda d: round(clock(d, *pin)) < at)


def closed(island, beach, day):
    """True when the park a beach is in has not opened yet as the sun comes up on this day of the year, or is shut on most days of the week"""
    return (island, beach) in WEEKENDS or round(clock(day, *load(island)[beach]["pin"])) < GATES.get((island, beach), ("", 0))[1]


def shut_out(island, beach):
    return M.shut_out(island, beach, load, closed)


def gate(island, beach):
    """When the park a beach is in opens, set against the sunrise there. '' where no agency gives an hour."""
    if (island, beach) not in GATES:
        return ""
    words, at = GATES[island, beach]
    early = up_before(at, load(island)[beach]["pin"])
    return words.format(M.hour(at)) + (", before sunrise all year." if not early else ", after sunrise all year." if early == "all year" else
                                       f". {M.first_up(early)} the sun is up before that.")


def guards(island, beach, hours):
    """When the lifeguards start, set against the sunrise. hours: what the record gives, '' for a beach without a tower"""
    m = re.match(r"(\d+)(?::(\d\d))?am to [\d:]+pm daily", hours)
    if not m:
        return "No lifeguard is on duty at that hour, so stay out of the water."
    at = int(m[1]) * 60 + int(m[2] or 0)
    if up_before(at, load(island)[beach]["pin"]) != "all year":
        sys.exit(f"{island} {beach}: the tower opens at {M.hour(at)}, before sunrise on some days. Give guards() words for that.")
    return f"The lifeguards start at {M.hour(at)}, after sunrise all year. Stay out of the water until they do."


def one(job):
    island, beach, pin = job
    at = STAND.get((island, beach), pin)
    got = days(mirror(M.rings(island)), heights(island, HORIZON), heights(island, ISLETS), *at, GAPS.get((island, beach)))
    return island, beach, {"pin": list(pin), **got}


def work_out(islands=M.ISLANDS):
    return M.work_out(islands, one)


def main():
    if "--write" in sys.argv:
        about = ("What the sun comes up out of at each beach, from the first to the last day of the year (1 is January 1). Written by "
                 "python3 scripts/sunrise_months.py --write, never by hand. days is null for a pin with no water within 250 m. part is "
                 "the days on which only part of the beach sees the sun over the water, and most the largest share of it that does on any day. "
                 "gap is when the sun comes up between two islets, from the north end, the middle and the south end of the beach.")
        M.save(DATA, about, work_out())
        return
    start = datetime.date(2027, 1, 1)
    for island, beaches in work_out([a for a in sys.argv[1:] if a in M.ISLANDS] or M.ISLANDS).items():
        for b, r in beaches.items():
            print(f"{island} {b:28}", ", ".join(f"{what} {start + datetime.timedelta(a - 1):%b %-d} to {start + datetime.timedelta(z - 1):%b %-d}"
                                               for what, a, z in r["days"]) if r["days"] else "no water near the pin")


if __name__ == "__main__":
    main()
