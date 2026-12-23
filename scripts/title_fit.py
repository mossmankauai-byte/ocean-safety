#!/usr/bin/env python3
"""Keep search titles inside the width Google shows (65 characters).

Why: 996 of the pages in sitemap.xml had a title longer than 65 characters, so
the end of it was cut off in the result. Most ran long only because of the
" | Ocean Safe" ending, which Google shows on its own line anyway.

fit(title) leaves a title of 65 or fewer alone. Otherwise it drops the brand
ending and, if the title is still long, tries the shorter endings in LADDER for
that kind of page, longest first. It never cuts a place name and never adds a
claim that was not in the title, so a few long names stay a little over.

Builders that the daily job runs call fit() themselves. For the rest:
  python3 scripts/title_fit.py [--dry-run]     rewrites <title> on every page in sitemap.xml
Idempotent.
"""
import html
import pathlib
import re
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
MAX = 65
BRAND = re.compile(r" \| Ocean ?Safe$")
LADDER = [(re.compile(p), alts) for p, alts in [
    (r": moku, size, streams and native species$", [": moku, streams and native species", ": moku and streams"]),
    (r"^(Ahupuaʻa of .+?: all \d+ by moku), with size, streams and native species$", [r"\1, with streams and species", r"\1"]),
    (r": where it has been seen in Hawaiʻi and what it is$", [": where it has been seen in Hawaiʻi", ": sightings in Hawaiʻi"]),
    (r"^Native plants and animals to look for on (.+): (\d+) species found only in Hawaiʻi$",
     [r"Native plants and animals on \1: \2 found only in Hawaiʻi", r"Native plants and animals on \1: \2 endemic species"]),
    (r": length, climb, parking and trail map$", [": length, climb and trail map", ": trail map"]),
    (r", parking and map$", [""]),
    (r": hours, price and map$", [": hours and map", ""]),
    (r": तैराकी, लाइफ़गार्ड, ख़तरे और पार्किंग$", [": तैराकी, लाइफ़गार्ड और ख़तरे", ": लाइफ़गार्ड और ख़तरे"]),
    (r": (\d+) Places, Hours and Prices$", [r": \1 Places and Hours", r": \1 Places"]),
    (r"^(Stroller and wheelchair accessible things to do on .+): \d+ Places$", [r"\1"]),
    (r": Beaches, Lifeguards, Food and Things to Do$", [": Beaches, Food and Things to Do"]),
    (r": Food, Trails, Things to Do and the Closest Beaches$", [": Food, Trails and the Closest Beaches"]),
    (r"^(.+ beaches in \w+) \([^)]+\): which shores are rough and which are calmer$",
     [r"\1: which shores are rough and which are calmer", r"\1: rough and calmer shores"]),
    (r"^Box jellyfish calendar (.+), (.+): dates by full moon and the beaches they reach$",
     [r"Box jellyfish calendar \1, \2: dates by full moon", r"\2 box jellyfish calendar \1, by full moon"]),
    (r": where they run at each beach, and what to do$", [": where they run and what to do"]),
    (r": surf, lifeguards and hazards by beach$", [": surf, lifeguards and hazards", ": surf and lifeguards"]),
    (r": Beaches, Weather by Month and Which to Pick$", [": Beaches and Weather by Month"]),
    (r", lifeguard hours and the hazard at each$", [" and lifeguard hours"]),
    (r": lifeguard hours and the hazard at each$", [": lifeguards and hazards"]),
    (r", lifeguards and the hazard at each$", [" and lifeguards"]),
    (r": the shorebreak, lifeguards and hazards at each$", [": shorebreak, lifeguards and hazards", ": shorebreak and lifeguards"]),
    (r" with a full time lifeguard and no hazard warning$", [": full time lifeguard, no hazard warning"]),
    (r", हवाई द्वीप \(बिग आइलैंड\):", [", बिग आइलैंड:"]),
    (r"(: Beaches and Things to Do Near Each Town) and Airport$", [r"\1"]),
    (r": playgrounds, gardens, wildlife and towns$", [": playgrounds, gardens and wildlife"]),
    (r": length, climb, parking and a live map for each$", [": length, climb and a live map for each"]),
    (r"(beach lists: lifeguards, snorkeling, swimming), sunsets( and Waikīkī)?$", [r"\1\2"]),
    (r": rip currents, box jellyfish, each side$", [": rip currents and box jellyfish"]),
    (r": Itineraries, Seasons, Wildlife & Logistics$", [": Itineraries, Seasons and Wildlife"]),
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
