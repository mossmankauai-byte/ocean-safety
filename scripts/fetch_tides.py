#!/usr/bin/env python3
"""Fetch NOAA high and low tide predictions for the eight Hawaii stations the tide pages use.

Writes scripts/data/tides.json. The predictions are NOAA CO-OPS astronomical predictions
(feet above mean lower low water, Hawaii Standard Time). build_hawaii_pages.py reads the
file and prints the next days from it, so run this again before the last date gets close.

    python3 scripts/fetch_tides.py [days]     # default 190 days from today
"""
import datetime, json, sys, time, urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "scripts/data/tides.json"
API = ("https://api.tidesandcurrents.noaa.gov/api/prod/datagetter?product=predictions&station={st}"
       "&begin_date={a}&end_date={b}&datum=MLLW&interval=hilo&time_zone=lst_ldt&units=english&format=json")
# id, NOAA station name, island key, slug, R = harmonic station, S = subordinate (times and heights offset from a reference)
STATIONS = [("1611400", "Nāwiliwili", "kauai", "nawiliwili-kauai", "R"),
            ("1611683", "Hanalei Bay", "kauai", "hanalei-bay-kauai", "S"),
            ("1612340", "Honolulu", "oahu", "honolulu-oahu", "R"),
            ("1612480", "Mokuoloe, Kāneʻohe Bay", "oahu", "kaneohe-bay-oahu", "R"),
            ("1615680", "Kahului", "maui", "kahului-maui", "R"),
            ("1615202", "Mākena", "maui", "makena-maui", "S"),
            ("1617760", "Hilo", "big-island", "hilo-big-island", "R"),
            ("1617433", "Kawaihae", "big-island", "kawaihae-big-island", "R")]


def get(url):
    for n in range(4):
        try:
            with urllib.request.urlopen(url, timeout=40) as r:
                d = json.load(r)
            if "predictions" not in d:      # NOAA sometimes answers 200 with an error body under load
                raise ValueError(str(d)[:120])
            return d
        except Exception as err:
            if n == 3: raise
            print(f"  retry after {err}", file=sys.stderr)
            time.sleep(3 * (n + 1))


def main():
    days = int(sys.argv[1]) if len(sys.argv) > 1 else 190
    hst = datetime.timezone(datetime.timedelta(hours=-10))
    start = datetime.datetime.now(hst).date()
    end = start + datetime.timedelta(days=days)
    out = {"fetched": start.isoformat(), "through": end.isoformat(), "datum": "MLLW", "units": "feet",
           "source": "NOAA CO-OPS tide predictions", "stations": {}}
    for st, name, isl, slug, kind in STATIONS:
        rows, a = [], start
        while a <= end:
            b = min(a + datetime.timedelta(days=30), end)
            d = get(API.format(st=st, a=a.strftime("%Y%m%d"), b=b.strftime("%Y%m%d")))
            if "predictions" not in d:
                raise SystemExit(f"{st} {name}: NOAA returned {d}")
            rows += [[p["t"], round(float(p["v"]), 1), p["type"]] for p in d["predictions"]]
            a = b + datetime.timedelta(days=1)
        out["stations"][st] = {"name": name, "island": isl, "slug": slug, "kind": kind, "hilo": rows}
        print(f"{st} {name}: {len(rows)} highs and lows")
    OUT.write_text(json.dumps(out, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
    print(f"wrote {OUT.relative_to(ROOT)} through {end}")


if __name__ == "__main__":
    main()
