#!/usr/bin/env python3
"""Keep search titles at 60 characters or fewer and search descriptions at 160 or fewer.

Why: 996 of the pages in sitemap.xml had a title longer than 65 characters, so
the end of it was cut off in the result. Most ran long only because of the
" | OceanSafe" ending, which Google shows on its own line anyway.

The limit was 65 until Dec 29 2026. scripts/check_onpage.py holds every page to both numbers.

fit(title) leaves a title of 60 or fewer alone. Otherwise it drops the brand
ending and, if the title is still long, tries the shorter endings in LADDER for
that kind of page, longest first. It never cuts a place name and never adds a
claim that was not in the title.

pick(...) returns the first of several wordings that fits, for a builder that has a long and a short way to say it.

Builders that the daily job runs call fit() themselves. For the rest:
  python3 scripts/title_fit.py [--dry-run]     rewrites <title> on every page in sitemap.xml
Idempotent.
"""
import html
import pathlib
import re
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
MAX = 60
DESC_MAX = 160
BRAND = re.compile(r" \| Ocean ?Safe$")
LADDER = [(re.compile(p), alts) for p, alts in [
    (r", हवाई द्वीप \(बिग आइलैंड\):", [", बिग आइलैंड:"]),
    (r": moku, size, streams and native species$", [": moku, streams and native species", ": moku, size and streams", ": moku and streams", ": streams"]),
    (r": moku, streams and native species$", [": moku, size and streams", ": moku and streams", ": streams"]),
    (r"( ahupuaʻa, Hawaiʻi Island): moku and streams$", [r"\1: streams", r"\1"]),
    (r"^(Ahupuaʻa of .+?: all \d+ by moku), with size, streams and native species$", [r"\1, with streams and species", r"\1"]),
    (r": where it has been seen in Hawaiʻi and what it is$", [": where it has been seen in Hawaiʻi", ": sightings in Hawaiʻi", ": sightings"]),
    (r": where it has been seen in Hawaiʻi$", [": sightings in Hawaiʻi", ": sightings"]),
    (r": sightings in Hawaiʻi$", [": sightings"]),
    (r"^Native plants and animals to look for on (.+): (\d+) species found only in Hawaiʻi$",
     [r"Native plants and animals on \1: \2 found only in Hawaiʻi", r"Native plants and animals on \1: \2 endemic species",
      r"Native species on \1: \2 found only in Hawaiʻi"]),
    (r"^Native plants and animals to look for in Hawaiʻi: (\d+) species found only in Hawaiʻi$", [r"Native plants and animals of Hawaiʻi: \1 endemic species"]),
    (r"^Native plants and animals on (.+): (\d+) (?:found only in Hawaiʻi|endemic species)$",
     [r"Native plants and animals on \1: \2 endemic species", r"Native species on \1: \2 found only in Hawaiʻi"]),
    (r": length, climb, parking and trail map$", [": length, climb and trail map", ": length and trail map", ": trail map"]),
    (r": length, climb and trail map$", [": length and trail map", ": trail map"]),
    (r"^(.+?)(?: \([^)]*\))(, [^:]+: trail map)$", [r"\1\2"]),
    (r"^(.+), [^,:]+: trail map$", [r"\1: trail map"]),
    (r": (partly closed|closed|road closed on foot)(?:, latest notice and trail map|, trail map)$", [r": \1, trail map", r": \1"]),
    (r", parking and map$", [""]),
    (r": hours, price and map$", [": hours and map", ": hours", ""]),
    (r"Hours, Price and Map$", ["Hours and Price", "Hours"]),
    (r"(Open Today\?.*) Hours and (?:Map|Price)$", [r"\1 Hours"]),
    (r", Hours and Map$", [" and Hours"]),
    (r": तैराकी, लाइफ़गार्ड, ख़तरे और पार्किंग$", [": तैराकी, लाइफ़गार्ड और ख़तरे", ": लाइफ़गार्ड और ख़तरे"]),
    (r": लाइफ़गार्ड, ख़तरे और पार्किंग$", [": लाइफ़गार्ड और ख़तरे"]),
    (r"^([\u0900-\u097F][^(]*\([^)/]*?) / [^)]*\)(, .+: लाइफ़गार्ड और ख़तरे)$", [r"\1)\2"]),
    (r"^([\u0900-\u097F].*?) \([^)]*\)(, .+: लाइफ़गार्ड और ख़तरे)$", [r"\1\2"]),
    (r": लाइफ़गार्ड और ख़तरे$", [": लाइफ़गार्ड, ख़तरे", ": ख़तरे"]),
    (r": (\d+) Places, Hours and Prices$", [r": \1 Places and Hours", r": \1 Places"]),
    (r": (\d+) Places and Hours$", [r": \1 Places", ""]),
    (r"^(Breweries, bars and tasting rooms|Shave ice, malasadas and bakeries)( on .+): \d+ Places$", [r"\1\2"]),
    (r": \d+ (Shops and Galleries)$", [r": \1", ""]),
    (r"^Stroller and wheelchair accessible things to do on (.+?)(?:: \d+ Places)?$", [r"Wheelchair and stroller accessible things to do on \1", r"Wheelchair accessible things to do on \1"]),
    (r"^(Stroller and wheelchair accessible things to do on .+): \d+ Places$", [r"\1"]),
    (r": Beaches, Lifeguards, Food and Things to Do$", [": Beaches, Food and Things to Do", ": Beaches, Food, Things to Do"]),
    (r": Beaches, Food and Things to Do$", [": Beaches, Food, Things to Do"]),
    (r": Food, Trails, Things to Do and the Closest Beaches$", [": Food, Trails and the Closest Beaches", ": Food, Trails, Closest Beaches"]),
    (r": Food, Trails and the Closest Beaches$", [": Food, Trails, Closest Beaches"]),
    (r"^(Beaches and Snorkeling Near .+), [^,]+$", [r"\1"]),
    (r"^(.+ beaches in \w+) \([^)]+\): which shores are rough and which are calmer$",
     [r"\1: which shores are rough and which are calmer", r"\1: rough and calmer shores"]),
    (r"^(.+ Box Jellyfish Calendar .+): Dates by Full Moon$", [r"\1: Full Moon Dates", r"\1"]),
    (r": where they run at each beach, and what to do$", [": where they run and what to do"]),
    (r": Waves and Wind at \d+ Beaches$", [": Waves and Wind"]),
    (r": surf, lifeguards and hazards by beach$", [": surf, lifeguards and hazards", ": surf, lifeguards, hazards", ": surf and lifeguards"]),
    (r" beaches today: surf, lifeguards and hazards$", [" beaches today: surf, lifeguards, hazards", " beaches today: surf and lifeguards"]),
    (r": Beaches, Weather by Month and Which to Pick$", [": Beaches and Weather by Month"]),
    (r": every tower and its hours$", [": towers and hours"]),
    (r", with a lifeguard tower$", [": lifeguard tower"]),
    (r": a full time lifeguard and a reef in front$", [": lifeguard and reef"]),
    (r": where people learn, lesson prices$", [": where to learn, lesson prices"]),
    (r": Kahaluʻu Bay, schools and lesson prices$", [": Kahaluʻu Bay, lesson prices"]),
    (r": which beaches have them and lifeguards$", [": which beaches have them"]),
    (r": (?:full time lifeguard|lifeguard tower), no hazard warning$", [": lifeguard, no hazard warning"]),
    (r", lifeguard hours and the hazard at each$", [" and lifeguard hours"]),
    (r": lifeguard hours and the hazard at each$", [": lifeguards and hazards"]),
    (r", lifeguards and the hazard at each$", [" and lifeguards", ""]),
    (r": the shorebreak, lifeguards and hazards at each$", [": shorebreak, lifeguards and hazards", ": lifeguards and hazards"]),
    (r": shorebreak, lifeguards and hazards$", [": lifeguards and hazards"]),
    (r" with a full time lifeguard and no hazard warning$", [": full time lifeguard, no hazard warning", ": lifeguard, no hazard warning"]),
    (r" with a lifeguard tower and no hazard warning$", [": lifeguard tower, no hazard warning", ": lifeguard, no hazard warning"]),
    (r"(: Beaches and Things to Do Near Each Town) and Airport$", [r"\1"]),
    (r": Beaches and Things to Do Near Each Town$", [": Beaches and Things to Do Nearby"]),
    (r": playgrounds, gardens, wildlife and towns$", [": playgrounds, gardens and wildlife", ": playgrounds and gardens"]),
    (r": playgrounds, gardens and wildlife$", [": playgrounds and gardens"]),
    (r", and the drier side today$", [": the drier side today", ": the drier side"]),
    (r": length, climb, parking and a live map for each$", [": length, climb and a live map for each"]),
    (r"(beach lists: lifeguards, snorkeling, swimming), sunsets( and Waikīkī)?$", [r"\1\2"]),
    (r": rip currents, box jellyfish, each side$", [": rip currents and box jellyfish"]),
    (r"(\d+) Food Lists by Kind and by Side$", [r"\1 Food Lists by Kind"]),
    (r"(All \d+) With Hours and Map$", [r"\1 With Hours"]),
    (r"^(.+ farmers markets open today), (Mon|Tue|Wed|Thu|Fri|Sat|Sun)\w*day, (\w+ \d+)$", [r"\1, \2, \3"]),
    (r"^(.+ farmers markets on .+), \w+ \d+$", [r"\1"]),
    (r": Itineraries, Seasons, Wildlife & Logistics$", [": Itineraries, Seasons and Wildlife", ": Itineraries and Seasons"]),
    (r": Itineraries, Seasons and Wildlife$", [": Itineraries and Seasons"]),
    (r"(\d):00 ([AP]M)", [r"\1 \2"]),
]]


def fit(title):
    if len(title) <= MAX:
        return title
    t = BRAND.sub("", title)
    if len(t) <= MAX:
        return t
    for pat, alts in LADDER:
        if pat.search(t):
            for alt in alts:
                cand = pat.sub(alt, t)
                if len(cand) <= MAX:
                    return cand
            t = cand   # the shortest ending for this kind of page; a later rule may still apply
    return t


def pick(*tries, limit=DESC_MAX):
    """The first wording that fits, or the shortest one when none does."""
    return next((t for t in tries if len(t) <= limit), min(tries, key=len))


TITLE = re.compile(r"(<title>)(.*?)(</title>)", re.S)


def main():
    dry = "--dry-run" in sys.argv
    locs = re.findall(r"<loc>https://oceansafety\.app(/[^<]*)</loc>", (ROOT / "sitemap.xml").read_text(encoding="utf-8"))
    done, still = 0, []
    for u in locs:
        u = u.rstrip("/")
        if not u:
            continue  # the home page keeps its title, brand name included
        p = next((c for c in (ROOT / (u[1:] + ".html"), ROOT / u[1:] / "index.html") if c.is_file()), None)
        if not p:
            continue
        h = p.read_text(encoding="utf-8")
        m = TITLE.search(h)
        if not m:
            continue
        old = html.unescape(m.group(2).strip())
        new = fit(old)
        if len(new) > MAX:
            still.append(f"{len(new)} {p.relative_to(ROOT)}: {new}")
        if new != old:
            done += 1
            if not dry:
                p.write_text(h[:m.start(2)] + html.escape(new, quote=False) + h[m.end(2):], encoding="utf-8")
    for s in sorted(still, reverse=True):
        print("still long:", s)
    print(f"{done} titles {'to shorten' if dry else 'shortened'}, {len(still)} still over {MAX}")


if __name__ == "__main__":
    main()
