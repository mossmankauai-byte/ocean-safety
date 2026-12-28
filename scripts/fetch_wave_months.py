#!/usr/bin/env python3
"""Build scripts/data/wave_months.json: how high the sea stands off each beach in each month of the year.

Why: people ask when the waves are small at Hanalei, or whether they can get in the water in January, and until Dec 28 2026
83 of our 154 beach pages did not say a word about it. The one site we found that prints wave statistics by month reads a
point 31 km out at sea and rates it for surfers.

Source: the University of Hawaiʻi's nearshore wave model (SWAN, run by the Pacific Islands Ocean Observing System, PacIOOS),
read from its public data server at noon in Hawaiʻi, two days in five. It has the significant wave height every hour on a
grid of about 500 meters, and it knows how swell bends around the islands and which of them stand in its way. Its terms: "The
data may be used and redistributed for free but is not intended for legal use, since it may contain inaccuracies."

Why it starts in August 2019: the model goes back to 2016, but in the second week of July 2019 it changed. Before that the
shores that live on the trade wind stood at a third of what they have since: Hilo at 1.2 to 1.7 feet on a typical winter day,
then 4.4 to 5.4, and the north shore of Maui at 1.8 to 2.6, then 4.9 to 5.4. From 2020 on the years agree with one another.

Which water belongs to a beach: every point of the grid 0.4 to 1.3 km from its pin that lies in a direction in which its
coast looks at the open sea (measure in scripts/test_facing.py). Closer in, at some 30 beaches, the points lie in shallows
where the waves have broken already, and the big days come out small: 2.4 feet at Wailua where half a mile out has 5.6.
So the number is no promise about the water at the sand: a reef or a point takes height off, and a long swell can break
higher than it stands out there. The pages say so.

For each beach and month the file holds the height of a typical day (the middle one of all the days read) and the height that
one day in ten goes over, both in feet, and for the smaller and the bigger part of the year the same two numbers over all
its days. For each side of an island it holds the same, from the middle one of its beaches on each day. The side of a beach is
the one whose sea it has: swell_side where its record has one, else r.
scripts/wave_months.py reads it and holds the words.

Run: python3 scripts/fetch_wave_months.py --cache DIR       numpy and netCDF4 needed; about an hour with an empty folder
     python3 scripts/fetch_wave_months.py --cache DIR --no-fetch     work it out again from what is there
It is not part of the daily job. Run it again to add a year, or after a beach is added or moved, then the builders that
scripts/wave_months.py names.
"""
import argparse
import datetime
import itertools
import json
import math
import pathlib
import subprocess
import sys
import time

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
import test_facing as F  # noqa: E402

ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT = ROOT / "scripts/data/wave_months.json"
ERDDAP = "https://pae-paha.pacioos.hawaii.edu/erddap/griddap"
SETS = {"kauai": "swan_kauai", "maui": "swan_maui", "oahu": "swan_oahu", "hawaii": "swan_bigi"}
ABOUT = {k: f"https://www.pacioos.hawaii.edu/waves/model-{v}/" for k, v in
         {"kauai": "kauai", "maui": "maui", "oahu": "oahu", "hawaii": "hawaiiisland"}.items()}
FROM, LAST = datetime.date(2019, 8, 1), 2026     # the first day that counts, and the last year
STARTS = (3, 5)                 # two rows of days, from January 3 and from January 5
STEP = 120                      # hours between two readings of a row: one day in five
NEAR, FAR = .4, 1.3             # kilometers from the pin: past the shallows where waves have broken already, and no farther
M_TO_FT = 3.28084


def fetch(folder):
    """One file for each island, year and row of days. ERDDAP often drops the first request, so ask up to four times."""
    folder.mkdir(parents=True, exist_ok=True)
    for year, start, (key, name) in itertools.product(range(FROM.year, LAST + 1), STARTS, SETS.items()):
        f = folder / f"{key}_{year}_{start}.nc"
        if not f.exists():
            last = min(datetime.date(year, 12, 31), datetime.date.today() - datetime.timedelta(days=3))
            part = folder / f"{f.name}.part"
            for _ in range(4):
                subprocess.run(["curl", "-sS", "-g", "-m", "280", "-o", str(part),
                                f"{ERDDAP}/{name}.nc?shgt%5B({year}-01-{start:02}T22:00:00Z):{STEP}:({last}T22:00:00Z)%5D%5B(0.0)%5D%5B%5D%5B%5D"], check=False)
                if part.exists() and part.read_bytes()[:3] == b"CDF":
                    part.rename(f)
                    break
                time.sleep(6)
            print(f.name, "ok" if f.exists() else "FAILED", flush=True)


def records():
    """the four islands' beach records, {island: [record, ...]}"""
    return {k: v["beaches"] for k, v in json.loads(F.node("-e", F.NODE % json.dumps({"beaches": "B"})).stdout).items()}


def water(b, land, lat, lon, wet, np):
    """the points of the grid that belong to a beach, as a mask over the grid"""
    spot = F.measure(land, b)[1] if b["id"] not in F.ON_FILL else None
    look = [d for d in range(0, 360, 5) if spot and F.open_sea(land, spot, d)] or [(b["facing"] + d) % 360 for d in range(-40, 41, 5)]
    east = (lon[None, :] - b["lon"]) * math.cos(math.radians(b["lat"])) * 111.32
    north = (lat[:, None] - b["lat"]) * 111.32
    away, way = np.hypot(east, north), np.degrees(np.arctan2(east, north)) % 360
    return wet & (away >= NEAR) & (away <= FAR) & (np.abs((way[..., None] - np.array(look) + 540) % 360 - 180).min(-1) <= 12)


def run(at, good):
    """the months in a row around one of them that are good too, as [first, last]"""
    a = b = at
    while b - a < 11 and good[(a - 1) % 12]:
        a -= 1
    while b - a < 11 and good[(b + 1) % 12]:
        b += 1
    return [a % 12, b % 12]


def two(feet, np):
    """[the middle day, the height one day in ten goes over]"""
    return [round(float(np.median(feet)), 1), round(float(np.percentile(feet, 90)), 1)]


def summary(feet, month, np):
    """a beach by month, and the smaller and the bigger part of its year. Which months those are goes by a middle height in which the
    month before and the month after count a quarter each, so that a tenth of a foot more in one month does not cut a season in two."""
    raw = [float(np.median(feet[month == m])) for m in range(12)]
    mid = [(raw[m - 1] + 2 * raw[m] + raw[(m + 1) % 12]) / 4 for m in range(12)]
    low, high = min(mid), max(mid)
    span = high - low
    small, big = run(mid.index(low), [x <= low + .3 * span for x in mid]), run(mid.index(high), [x >= high - .4 * span for x in mid])
    inside = lambda r: np.isin(month, [m % 12 for m in range(r[0], r[1] + (13 if r[1] < r[0] else 1))])              # noqa: E731
    winter = np.isin(month, [10, 11, 0, 1, 2, 3])
    over = lambda days: two(feet[days], np)                                                                          # noqa: E731
    by = [over(month == m) for m in range(12)]
    return {"typical": [x[0] for x in by], "one_in_ten": [x[1] for x in by], "small": [small, *over(inside(small))],
            "big": [big, *over(inside(big))], "winter": over(winter), "summer": over(~winter)}


def work_out(folder):
    import netCDF4
    import numpy as np
    out, sides, days, first, last = {}, {}, set(), [], []
    for key, beaches in records().items():
        feet, when = [], []
        for year, start in itertools.product(range(FROM.year, LAST + 1), STARTS):
            with netCDF4.Dataset(folder / f"{key}_{year}_{start}.nc") as d:
                feet.append(np.ma.filled(d["shgt"][:, 0].astype("f4"), np.nan) * M_TO_FT)
                when.append(np.asarray(d["time"][:]))
                lat, lon = np.asarray(d["latitude"][:]), np.asarray(d["longitude"][:]) - 360
        feet, when = np.concatenate(feet), np.concatenate(when)
        hst = np.array([datetime.datetime.fromtimestamp(int(t) - 36000, datetime.timezone.utc).date() for t in when])
        share = np.isfinite(feet).mean((1, 2))
        use = (hst >= FROM) & (share >= .98 * np.median(share))      # and no day with a hole in it: Maui has some, late in 2019
        feet, hst = feet[use], hst[use]
        month = np.array([t.month - 1 for t in hst])
        days.add(len(hst)), first.append(min(hst)), last.append(max(hst))
        wet, land, out[key], shores = np.isfinite(feet).mean(0) > .95, F.outlines(key), {}, {}
        for b in beaches:
            mask = water(b, land, lat, lon, wet, np)
            if mask.sum() < 3:                                       # inside a harbor or a crater: the sea outside says nothing about it
                print(f"{key} {b['id']}: only {int(mask.sum())} points of the grid, left out")
                continue
            line, side = np.nanmedian(feet[:, mask], axis=1), b.get("swell_side") or b["r"]      # Pololū is in Kohala and has the sea of Hilo
            shores.setdefault(side, []).append(line)
            out[key][b["id"]] = {"side": side, "pin": [b["lat"], b["lon"]], "points": int(mask.sum()), **summary(line, month, np)}
        sides[key] = {r: {"beaches": len(lines), **summary(np.median(lines, axis=0), month, np)} for r, lines in shores.items()}
        print(key, len(hst), "days", len(out[key]), "beaches", flush=True)
    return {"_why": "The height of the sea off each beach by month. scripts/fetch_wave_months.py says how it was worked out, scripts/wave_months.py how it is said.",
            "source": "University of Hawaiʻi, Pacific Islands Ocean Observing System (PacIOOS), SWAN regional wave models",
            "source_url": ABOUT, "read": (datetime.datetime.now(datetime.timezone.utc) - datetime.timedelta(hours=10)).date().isoformat(),
            "from": min(first).isoformat(), "to": max(last).isoformat(), "days": min(days),
            "unit": "feet of significant wave height, 0.4 to 1.3 km off the beach", "sides": sides, "beaches": out}


def main():
    p = argparse.ArgumentParser()
    p.add_argument("--cache", required=True, help="folder for the downloaded files, about 900 MB")
    p.add_argument("--no-fetch", action="store_true")
    a = p.parse_args()
    folder = pathlib.Path(a.cache)
    if not a.no_fetch:
        fetch(folder)
    data = work_out(folder)
    head = {k: v for k, v in data.items() if k != "beaches"}
    lines = [f" {json.dumps(k)}: {json.dumps(v, ensure_ascii=False)}" for k, v in head.items()]
    isl = [f"  {json.dumps(k)}: {{\n" + ",\n".join(f"   {json.dumps(b)}: {json.dumps(r)}" for b, r in v.items()) + "\n  }" for k, v in data["beaches"].items()]
    OUT.write_text("{\n" + ",\n".join(lines) + ',\n "beaches": {\n' + ",\n".join(isl) + "\n }\n}\n", encoding="utf-8")
    print("written", OUT.relative_to(ROOT))


if __name__ == "__main__":
    main()
