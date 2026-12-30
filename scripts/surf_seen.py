#!/usr/bin/env python3
"""The surf that lifeguards and other observers saw, beach by beach, as the Weather Service passes it on.

Honolulu's Surf Observations (product OMR, office HFO, https://www.weather.gov/hfo/surfreports) come out once a day at
3:15 PM HST and hold what was seen that morning on some 14 to 18 of 33 beaches: the full face of the wave, in feet. Our own
reading is the app's surf at the beach, worked out from a model. Until Dec 29 2026 the pages gave the open sea off the beach in
its place: some 4 ft at Waikīkī on seven mornings on which 0 to 2 were seen.

    read(get)        {"oahu/today/waikiki": {"lo": 0, "hi": 1, "more": False, "at": time}, ...}. get(url) returns parsed JSON.
                     {} when the bulletin could not be read
    parse(text)      the same from the bulletin's text, for tests
    said(one, now)   the words for a page, or "" when it was seen more than a day ago

A row that is not understood is left out, never guessed. The bulletin says of itself that nobody checks its numbers.
"""
import datetime
import re

HST = datetime.timezone(datetime.timedelta(hours=-10))
LIST = "https://api.weather.gov/products/types/OMR/locations/HFO"
PRODUCT = "https://api.weather.gov/products/"
PAGE = ("NWS surf observations", "https://www.weather.gov/hfo/surfreports")

# A name on the form -> our page. Wanini is the old name of ʻAnini. Left out: Salt Pond, whose park is closed, and the outer
# reef of Baldwin, which is not where people swim.
PLACES = {
    "KEE": "today/kee", "HAENA": "today/haena", "HANALEI": "today/hanalei", "ANAHOLA": "today/anahola", "KEALIA": "today/kealia",
    "LYDGATE": "today/lydgate", "POIPU": "today/poipu", "KEKAHA": "today/kekaha", "WANINI": "today/anini",
    "DIAMOND HEAD": "oahu/today/diamond_head_beach", "SUNSET": "oahu/today/sunset_beach", "WAIKIKI": "oahu/today/waikiki",
    "SANDY BEACH": "oahu/today/sandy_beach", "MAKAPUU": "oahu/today/makapuu", "EHUKAI": "oahu/today/ehukai_pipeline", "MAKAHA": "oahu/today/makaha",
    "KANAHA": "maui/today/kanaha", "BALDWIN SHOR": "maui/today/baldwin", "HOOKIPA": "maui/today/hookipa", "KAMAOLE I": "maui/today/kamaole_i",
    "KAMAOLE III": "maui/today/kamaole_iii", "HANAKAOO": "maui/today/hanakaoo", "FLEMING": "maui/today/dt_fleming",
    "RICHARDSONS": "big-island/today/richardson", "HONOLII": "big-island/today/honolii", "PUNALU'U": "big-island/today/punaluu",
    "ISAAC HALE": "big-island/today/pohoiki", "HAPUNA": "big-island/today/hapuna", "KAHALUU": "big-island/today/kahaluu",
    "MAGIC SANDS": "big-island/today/magic_sands", "KUA BAY": "big-island/today/kua_bay",
}
DAY_RE = re.compile(r"^\d{3,4} [AP]M HST [A-Z]{3} ([A-Z]{3}) (\d{1,2}) (\d{4})\s*$", re.M)
ROW_RE = re.compile(r"^([A-Z][A-Z' ]{2,12}?) +(\d{1,2})(\d\d) ([AP]M) +(\d{1,2})(?:-(\d{1,2}))?(\+?)(?= |$)", re.M)


def parse(text):
    head = DAY_RE.search(text)
    if not head:
        return {}
    try:
        day = datetime.datetime.strptime(" ".join(head.groups()), "%b %d %Y")
    except ValueError:
        return {}
    out = {}
    for name, h, m, half, lo, hi, more in ROW_RE.findall(text):
        lo, hi, h, m = int(lo), int(hi or lo), int(h), int(m)
        if name not in PLACES or not 1 <= h <= 12 or m > 59 or not lo <= hi <= 80:
            continue
        out[PLACES[name]] = {"lo": lo, "hi": hi, "more": bool(more),
                             "at": day.replace(hour=h % 12 + (12 if half == "PM" else 0), minute=m, tzinfo=HST)}
    return out


def read(get):
    try:
        out = parse(get(PRODUCT + get(LIST)["@graph"][0]["id"])["productText"])
    except Exception as ex:
        print(f"  NWS surf observations not read: {ex.__class__.__name__}")
        return {}
    if not out:
        print("  NWS surf observations: no beach could be read. When this lasts, the layout has changed and scripts/surf_seen.py needs a look")
    return out


def said(one, now):
    if not one or not datetime.timedelta(0) <= now - one["at"] <= datetime.timedelta(hours=24):
        return ""
    lo, hi, at = one["lo"], one["hi"], one["at"]
    size = "flat (0 ft)" if hi == 0 else (f"{hi} ft" if lo == hi else f"{lo} to {hi} ft") + (" with higher sets," if one["more"] else "")
    return f"Seen at the beach by lifeguards or observers: {size} at {at.strftime('%I:%M %p').lstrip('0')} HST on {at:%A, %B} {at.day}"
