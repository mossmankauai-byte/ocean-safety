#!/usr/bin/env python3
"""Build scripts/data/month_weather.json: the public records behind the "<island> weather in <month>" pages.

Why: Search Console (28 days to 24 Dec 2026) showed the 48 month pages 3,166 times, mostly for searches
such as "big island weather in august", and they got 5 clicks from about place 10. Each page held one or
two airport readings. This pulls the record for every side of each island, so that
scripts/build_month_weather.py can write the answer those searches ask for.

Two public sources, each named on the page:
  * NOAA NCEI U.S. Climate Normals 1991 to 2020, monthly, by station (public bucket noaa-normals-pds):
    average high, average low, rainfall, and days with 0.01 inch of rain or more. A value NOAA marks as
    estimated from only a few years (completeness flag E) is kept and marked est, never passed off as
    a standard normal.
  * NOAA Coral Reef Watch CoralTemp daily 5 km sea surface temperature, 2003 to 2025, read from the
    PacIOOS ERDDAP (dataset dhw_5km), one day in seven, at one open water point a few miles off each
    shore. Years before 2003 are left out: that part of the record carries a research only licence.

Wave height is left out on purpose. The open ocean height from a wave model does not tell one shore from
another in summer, when a long south swell looks small offshore and still breaks hard, so a table of it
would read as a verdict it cannot give.

Run: python3 scripts/fetch_month_weather.py [--cache DIR]
Takes about ten minutes with an empty cache. It is not part of the daily job. Run it again when NOAA
issues new normals or to add a year to the sea temperature record, then run scripts/build_month_weather.py.
"""
import argparse
import csv
import datetime
import json
import math
import pathlib
import subprocess

ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT = ROOT / "scripts/data/month_weather.json"
NORMALS = "https://noaa-normals-pds.s3.amazonaws.com/normals-monthly/1991-2020/access/{st}.csv"
ERDDAP = "https://pae-paha.pacioos.hawaii.edu/erddap/griddap"
SST_YEARS = (2003, 2025)
SST_BOX = (22.6, 18.6, -160.4, -154.6)      # north, south, west, east
M_TO_FT = 3.28084

# One row per area a visitor would name. station: the GHCN id of the NOAA normals station.
# label: how the page names the area. at: the station's own place, shown in brackets when it adds something.
ISLANDS = {
    "kauai": {
        "areas": [
            ("USW00022536", "Līhuʻe and the east side", "Līhuʻe Airport"),
            ("USC00518165", "North shore", "Princeville"),
            ("USC00515710", "South shore", "Māhāʻulepū, next to Poʻipū"),
            ("USC00515864", "Southwest coast", "Makaweli, west of Hanapēpē"),
            ("USW00022501", "West side", "Barking Sands, past Kekaha"),
            ("USC00513099", "Kōkeʻe, above Waimea Canyon", "3,600 feet up"),
        ],
        "shores": [
            ("north", "North shore", "off Hanalei", 22.35, -159.50),
            ("east", "East side", "off Kapaʻa", 22.05, -159.20),
            ("south", "South shore", "off Poʻipū", 21.75, -159.45),
            ("west", "West side", "off Kekaha", 22.05, -159.90),
        ],
    },
    "oahu": {
        "areas": [
            ("USC00519397", "Waikīkī", ""),
            ("USW00022521", "Honolulu", "airport"),
            ("USC00513117", "Windward side", "Kāneʻohe"),
            ("USC00519603", "North Shore", "Waimea Valley"),
            ("USW00022551", "Ko Olina and ʻEwa", "Kalaeloa Airport"),
            ("USC00515758", "Waiʻanae coast", "Mākaha"),
        ],
        "shores": [
            ("north", "North Shore", "off Waimea Bay", 21.75, -158.10),
            ("east", "Windward side", "off Kailua", 21.45, -157.60),
            ("south", "South shore", "off Waikīkī", 21.15, -157.85),
            ("west", "Leeward coast", "off Waiʻanae", 21.45, -158.35),
        ],
    },
    "maui": {
        "areas": [
            ("USW00022516", "Kahului and central Maui", "airport"),
            ("USC00513317", "Kapalua and Nāpili", "West Maui"),
            ("USC00518407", "Kāʻanapali", "Puʻukoliʻi, 400 feet up the slope"),
            ("USC00514489", "Kīhei", ""),
            ("USC00515842", "Wailea and Mākena", "station at Mākena"),
            ("USC00517000", "Hāna side", "Kīpahulu"),
            ("USC00515000", "Kula, upcountry", "3,100 feet up"),
            ("USC00511004", "Haleakalā park headquarters", "7,000 feet up"),
        ],
        "shores": [
            ("north", "North shore", "off Pāʻia", 21.05, -156.35),
            ("west", "West Maui", "off Kāʻanapali", 20.95, -156.75),
            ("south", "South Maui", "off Wailea", 20.60, -156.50),
            ("east", "East Maui", "off Hāna", 20.75, -155.90),
        ],
    },
    "hawaii": {
        "areas": [
            ("USW00021510", "Kona coast", "Kona Airport"),
            ("USC00518422", "Kohala Coast", "Puʻukoholā, by Kawaihae"),
            ("USC00519144", "Waikoloa Beach", ""),
            ("USC00518552", "South Kona", "Hōnaunau, by Two Step"),
            ("USW00021504", "Hilo", "airport"),
            ("USC00511303", "Volcano", "park headquarters, 4,000 feet up"),
            ("USC00518600", "Kaʻū coast", "Punaluʻu"),
        ],
        "shores": [
            ("kona", "Kona coast", "off Kailua-Kona", 19.60, -156.15),
            ("kohala", "Kohala Coast", "off Hāpuna", 20.00, -155.95),
            ("hilo", "Hilo side", "off Hilo", 19.80, -154.95),
            ("kau", "Kaʻū coast", "off Punaluʻu", 19.05, -155.45),
        ],
    },
}


def fetch(url, dest, tries=4, timeout=900):
    """Download url to dest unless it is already there. curl is used so the proxy settings of the machine apply."""
    if dest.exists() and dest.stat().st_size > 200:
        return dest
    tmp = dest.with_suffix(dest.suffix + ".tmp")
    for _ in range(tries):
        r = subprocess.run(["curl", "-sS", "-g", "-m", str(timeout), "-o", str(tmp), "-w", "%{http_code}", url],
                           capture_output=True, text=True)
        if r.stdout.strip() == "200" and tmp.exists() and tmp.stat().st_size > 200:
            tmp.replace(dest)
            return dest
    raise SystemExit(f"could not read {url}: {r.stdout} {r.stderr.strip()}")


def num(v):
    try:
        v = float(v)
    except (TypeError, ValueError):
        return None
    return None if v <= -7777 or math.isnan(v) else v


def normals(st, cache):
    """Twelve months of normals for one station. Each value is a number, or None when NOAA has none.
    est lists the fields NOAA marks E: estimated from two or more years and nearby stations."""
    rows = sorted(csv.DictReader(fetch(NORMALS.format(st=st), cache / f"{st}.csv").open(encoding="utf-8")),
                  key=lambda x: int(x["month"]))
    if len(rows) != 12:
        raise SystemExit(f"{st}: {len(rows)} months in the normals file")
    fields = {"tmax": "MLY-TMAX-NORMAL", "tmin": "MLY-TMIN-NORMAL", "prcp": "MLY-PRCP-NORMAL", "days": "MLY-PRCP-AVGNDS-GE001HI"}
    out, est = {}, []
    for k, col in fields.items():
        vals = [num(x.get(col)) for x in rows]
        out[k] = vals if all(v is not None for v in vals) else None
        if out[k] and any((x.get("comp_flag_" + col) or "").strip() == "E" for x in rows):
            est.append(k)
    out["est"] = est
    out["noaa_name"] = rows[0]["NAME"].strip()
    out["elev_ft"] = round(float(rows[0]["ELEVATION"]) * M_TO_FT)
    return out


def month_of(stamp):
    return int(stamp[5:7]) - 1


def sst_all(points, cache):
    """Monthly mean sea surface temperature in °F for each (name, lat, lon), from the ocean cell nearest the point."""
    n, s, w, e = SST_BOX
    sums = {name: [[0.0, 0] for _ in range(12)] for name, _, _ in points}
    cell = {}
    for y in range(SST_YEARS[0], SST_YEARS[1] + 1, 2):
        y2 = min(y + 1, SST_YEARS[1])
        url = (f"{ERDDAP}/dhw_5km.csv?CRW_SST[({y}-01-01T12:00:00Z):7:({y2}-12-31T12:00:00Z)]"
               f"[({n}):2:({s})][({w}):2:({e})]")
        with fetch(url, cache / f"sst_{y}.csv", timeout=600).open(encoding="utf-8") as f:
            rd = csv.reader(f)
            next(rd), next(rd)
            rows = [(t, float(la), float(lo), num(v)) for t, la, lo, v in rd]
        if not cell:                                   # the ocean cell nearest each point, fixed from the first day
            first = rows[0][0]
            sea = [(la, lo) for t, la, lo, v in rows if t == first and v is not None]
            for name, la0, lo0 in points:
                cell[name] = min(sea, key=lambda c: (c[0] - la0) ** 2 + ((c[1] - lo0) * math.cos(math.radians(la0))) ** 2)
            want = {}
            for name, c in cell.items():
                want.setdefault(c, []).append(name)
        for t, la, lo, v in rows:
            if v is not None and (la, lo) in want:
                for name in want[(la, lo)]:
                    a = sums[name][month_of(t)]
                    a[0] += v
                    a[1] += 1
    out = {}
    for name, months in sums.items():
        if min(c for _, c in months) < 50:
            raise SystemExit(f"{name}: too few sea temperature values")
        out[name] = {"sst_f": [round(t / c * 9 / 5 + 32, 2) for t, c in months], "n": sum(c for _, c in months),
                     "cell": [round(cell[name][0], 3), round(cell[name][1], 3)]}
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--cache", default=str(ROOT / ".cache-month-weather"), help="folder for the downloaded records")
    cache = pathlib.Path(ap.parse_args().cache)
    cache.mkdir(parents=True, exist_ok=True)
    points = [(f"{isl}_{k}", la, lo) for isl, d in ISLANDS.items() for k, _, _, la, lo in d["shores"]]
    sst = sst_all(points, cache)
    data = {
        "_about": "Built by scripts/fetch_month_weather.py. Do not edit by hand: change the script and run it again.",
        "built": datetime.datetime.now(datetime.timezone(datetime.timedelta(hours=-10))).date().isoformat(),    # today in Hawaiʻi
        "sources": {
            "normals": {"name": "NOAA NCEI U.S. Climate Normals 1991 to 2020", "url": "https://www.ncei.noaa.gov/access/us-climate-normals/"},
            "sst": {"name": "NOAA Coral Reef Watch CoralTemp sea surface temperature", "years": list(SST_YEARS),
                    "url": "https://coralreefwatch.noaa.gov/product/5km/index_5km_sst.php"},
        },
        "islands": {},
    }
    for isl, d in ISLANDS.items():
        areas = []
        for st, label, at in d["areas"]:
            areas.append({"station": st, "label": label, "at": at, **normals(st, cache)})
        shores = []
        for k, label, off, la, lo in d["shores"]:
            name = f"{isl}_{k}"
            shores.append({"key": k, "label": label, "off": off, "lat": la, "lon": lo,
                           "sst_f": sst[name]["sst_f"], "sst_cell": sst[name]["cell"], "sst_days": sst[name]["n"]})
        data["islands"][isl] = {"areas": areas, "shores": shores}
    OUT.write_text(json.dumps(data, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    print(f"wrote {OUT.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
