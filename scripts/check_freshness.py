#!/usr/bin/env python3
"""Is the newest reading on the four island hubs older than it should be?

Each hub (/today/, /oahu/today/, /maui/today/, /big-island/today/) carries the record its answer is
written from (script id="calm-data"), with the time of the reading in it. This reads that time off
the served pages (or off disk with --local) and exits 1 when the newest one is older than --max-hours.
Run by .github/workflows/freshness-watch.yml.
With --local it also exits 1 when a beach page still holds the loading line, so the daily
job does not skip a beach page that was added after the last reading.

  python3 scripts/check_freshness.py                  # served pages, 12 hour limit
  python3 scripts/check_freshness.py --local          # the files in this checkout
  python3 scripts/check_freshness.py --max-hours 0    # forced alert, to test the alarm
"""
import argparse
import datetime
import json
import pathlib
import re
import sys
import urllib.request

ROOT = pathlib.Path(__file__).resolve().parent.parent
HST = datetime.timezone(datetime.timedelta(hours=-10))
HUBS = ("today", "oahu/today", "maui/today", "big-island/today")
RECORD = re.compile(r'<script type="application/json" id="calm-data">(.*?)</script>', re.S)

LOADING = '<div id="cond-body"><div class="cond-loading"'     # what a new beach page ships with until its first reading


def unread_pages(root):
    """Beach pages on disk that have never been given a reading."""
    return [f"/{hub}/{p.stem}" for hub in HUBS for p in sorted((root / hub).glob("*.html"))
            if LOADING in p.read_text(encoding="utf-8")]


def read_time(html):
    m = RECORD.search(html)
    at = json.loads(m.group(1)).get("at") if m else None      # milliseconds, absent when the feed gave no time
    return datetime.datetime.fromtimestamp(at / 1000, HST) if at else None


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--max-hours", type=float, default=12)
    ap.add_argument("--base", default="https://oceansafety.app")
    ap.add_argument("--local", action="store_true", help="read the hub files in this checkout, not the served pages")
    ap.add_argument("--now", help="pretend it is this time, ISO with offset. For tests.")
    args = ap.parse_args()
    now = datetime.datetime.fromisoformat(args.now) if args.now else datetime.datetime.now(HST)
    times = []
    for hub in HUBS:
        try:
            if args.local:
                html = (ROOT / hub / "index.html").read_text(encoding="utf-8")
            else:
                req = urllib.request.Request(f"{args.base}/{hub}/", headers={"User-Agent": "OceanSafe-freshness/1.0"})
                html = urllib.request.urlopen(req, timeout=30).read().decode("utf-8", "replace")
        except Exception as ex:
            print(f"  /{hub}/ could not be read: {ex.__class__.__name__}")
            continue
        t = read_time(html)
        print(f"  /{hub}/ reading time: {t.strftime('%Y-%m-%d %H:%M HST') if t else 'none on the page'}")
        if t:
            times.append(t)
    if not times:
        sys.exit("STALE: no hub page carries a reading time.")
    age = (now - max(times)).total_seconds() / 3600
    print(f"newest reading is {age:.1f} hours old, limit {args.max_hours:g}")
    if age > args.max_hours:
        sys.exit(f"STALE: the newest reading is {age:.1f} hours old.")
    blank = unread_pages(ROOT) if args.local else []
    if blank:
        sys.exit(f"STALE: {len(blank)} beach pages have no reading yet: {', '.join(blank)}")
    print("ok: readings are fresh")


if __name__ == "__main__":
    main()
