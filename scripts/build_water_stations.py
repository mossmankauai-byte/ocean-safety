#!/usr/bin/env python3
"""Which State water testing stations speak for which beach.

Writes netlify/functions/data/water-stations.json, read by netlify/functions/water.mjs. A beach gets the
stations of the State Clean Water Branch within 600 m of its pin that have published an enterococcus
test since 2023. The pins it was built from are kept in the file, so scripts/test_pins.py can tell when
a pin moved and the table did not follow. Run it after a beach pin moved or a beach was added:

    node scripts/build_assistant_data.mjs && python3 scripts/build_water_stations.py && node tests/water/run.mjs

The State's answers carry staff names and emails. Only the station's id, its name and the day of its last
test are kept."""
import datetime, json, math, pathlib, re, time, urllib.request
from concurrent.futures import ThreadPoolExecutor

ROOT = pathlib.Path(__file__).resolve().parent.parent
DATA = ROOT / "netlify/functions/data"
OUT = DATA / "water-stations.json"
API = "https://eha-cloud.doh.hawaii.gov/cwb/api"
STATE_ISLAND = {"kauai": 2, "oahu": 3, "maui": 6, "hawaii": 8}
NEAR_KM = 0.6
SINCE = "2023-01-01"
ENTEROCOCCUS = 9
# Kawailoa Beach is the next beach along the same bay and its station is 640 m from the pin.
BY_HAND = {"mahaulepu": [170]}


# The State's names carry its own notes on the sampling point. The app shows the name in a sentence.
TIDY = [
    (r"[\u2018\u2019]", "\u02bb"),
    (r"(Kamaole Beach) #(\d).*", r"\1 \2"),
    (r"\s+(?:Pt\.\s*\d+|Sta\. \S+|Shoreline|Middle of Lot|#\d+$)", ""),
    (r"\s+\((?:\d|LG Tower|Snorkeling Spot|Beach Access \d+)\)|\s+- Showers", ""),
    (r"\s+- Beach$", " Beach"),
    (r"\s+- (.+)$", r" (\1)"),
    (r"\bPt\.$", "Point"),
]


def tidy(name):
    for a, b in TIDY:
        name = re.sub(a, b, name.strip())
    return name


def get(path):
    """The State's server drops a connection now and then, so three tries."""
    req = urllib.request.Request(API + path, headers={"Accept": "application/json"})
    for wait in (2, 5, None):
        try:
            with urllib.request.urlopen(req, timeout=60) as r:
                return json.load(r)
        except OSError:
            if wait is None:
                raise
            time.sleep(wait)


def km(a, b, c, d):
    h = math.sin(math.radians(c - a) / 2) ** 2 + math.cos(math.radians(a)) * math.cos(math.radians(c)) * math.sin(math.radians(d - b) / 2) ** 2
    return 6371 * 2 * math.asin(math.sqrt(h))


def beaches():
    return json.loads((DATA / "beaches.json").read_text(encoding="utf-8"))["beaches"]


def pins():
    """{beach id: [lat, lon]} as the records have them now"""
    return {b["id"]: [b["lat"], b["lon"]] for b in beaches()}


def stations(island):
    """[(id, name, lat, lon)]: a station's point is on its first location"""
    out = []
    for s in get(f"/stations?islandId={STATE_ISLAND[island]}&take=500")["list"]:
        for place in s.get("locations") or []:
            m = re.match(r"POINT \((-?[\d.]+) (-?[\d.]+)\)", place.get("geometry") or "")
            if m:
                out.append((s["id"], tidy(s["name"]), float(m[2]), float(m[1])))
                break
    return out


def last_test(sid):
    """the day of the last published enterococcus test, or None"""
    rows = get(f"/sample-test-results?contaminantId={ENTEROCOCCUS}&stationId={sid}&sampleDateAfter={SINCE}")["list"]
    days = [((r.get("sampleTest") or {}).get("sample") or {}).get("sampleDate") or "" for r in rows]
    return max((d[:10] for d in days if re.match(r"\d{4}-\d\d-\d\d", d)), default=None)


def build():
    name, near = {}, {}
    for island in STATE_ISLAND:
        here = stations(island)
        name.update({sid: n for sid, n, _, _ in here})
        for b in beaches():
            if b["island"] != island:
                continue
            hits = sorted((km(b["lat"], b["lon"], la, lo), sid) for sid, _, la, lo in here)
            near[b["id"]] = [sid for d, sid in hits if d <= NEAR_KM] + BY_HAND.get(b["id"], [])
    wanted = sorted({sid for ids in near.values() for sid in ids})
    with ThreadPoolExecutor(4) as pool:
        last = dict(zip(wanted, pool.map(last_test, wanted)))
    table = {b: [sid for sid in ids if last[sid]] for b, ids in near.items()}
    table = {b: ids for b, ids in table.items() if ids}
    used = sorted({sid for ids in table.values() for sid in ids})
    today = datetime.datetime.now(datetime.timezone(datetime.timedelta(hours=-10))).date()
    return {
        "about": f"State Clean Water Branch monitoring stations within 600 m of each beach pin, and the day of the last published enterococcus test per station as of {today}. Built by scripts/build_water_stations.py. Source: eha-cloud.doh.hawaii.gov/cwb",
        "pins": pins(),
        "beaches": table,
        "stations": {str(sid): {"name": name[sid], "last": last[sid]} for sid in used},
    }


if __name__ == "__main__":
    new = build()
    lines = ",\n".join(f"{json.dumps(k)}: {json.dumps(v, ensure_ascii=False, separators=(',', ':'))}" for k, v in new.items())
    OUT.write_text("{" + lines + "}\n", encoding="utf-8")
    print(f"{len(new['beaches'])} beaches with a station, {len(new['stations'])} stations")
