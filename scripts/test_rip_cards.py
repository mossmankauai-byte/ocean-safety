#!/usr/bin/env python3
"""A rip current card has to put the current where it is, point the way it runs, and read in three languages.

Why: until Dec 26 2026 the ʻAnini card put the channel at the east end and told people to stay west of it. The channel
is at the west end, so the card sent them to it. Seven more cards on Kauaʻi, Maui and Oʻahu had an arrow over land or
a pin on it, one named a reef channel no source has, and four of the ten kinds of current printed their code
("point_current") on the card. A visitor reads this card at the water's edge.

This reads the cards in the records (CHANNELS in index.html, channels in data/*.js):

- the card belongs to a beach on its island, and its pin is within a mile and a half of that beach,
- the arrow points out to sea: less than 90 degrees from the way the beach faces,
- the kind of current has a label on the card, in English, Japanese and Hindi,
- the text and the rule exist in Japanese and Hindi, and the record says where they were read (source_notes),
- lifeguard hours given on a card are the hours on the beach's own record,
- the island's rip current page and the beach's own page name the current as the card does.

The arrow is checked against the way the beach faces, not against the coastline. Before changing a pin or an arrow, draw
it on a map with the shore: the old ʻAnini pin was on land, in line with a gap that is not there.

Run: python3 scripts/test_rip_cards.py
"""
import html
import json
import math
import pathlib
import re
import subprocess
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
FOLDER = {"kauai": "today", "maui": "maui/today", "oahu": "oahu/today", "hawaii": "big-island/today"}
PAGES = {"kauai": "kauai/beaches/kauai-rip-currents.html", "maui": "maui/beaches/maui-rip-currents.html",
         "oahu": "oahu/beaches/oahu-rip-currents.html", "hawaii": "big-island/beaches/big-island-rip-currents.html"}
# These run along the shore or between two islets, not straight out from the sand.
ALONG = {"lanikai_mokulua_channel"}
MILES = 1.5
SHIFT = re.compile(r"(\d{1,2})(?::(\d\d))?\s?(am|pm) to (\d{1,2})(?::(\d\d))?\s?(am|pm)", re.I)
# Every record as the app reads it, and the two translation tables.
READ = r"""
const fs=require('fs'),vm=require('vm');const stub=new Proxy({},{get:()=>()=>null});const out={};
for(const k of ['maui','oahu','hawaii']){const c={ISLANDS:{[k]:{}},RULES:stub};c.window=c;vm.createContext(c);
  vm.runInContext(fs.readFileSync(`data/${k}.js`,'utf8'),c);const d=c.ISLANDS[k].data;out[k]={beaches:d.beaches,channels:d.channels}}
const ix=fs.readFileSync('index.html','utf8');
const grab=n=>{const i=ix.indexOf(`let ${n}=[`),j=ix.indexOf('\n];',i)+2;return vm.runInNewContext('('+ix.slice(i+n.length+5,j)+')')};
out.kauai={beaches:grab('B'),channels:grab('CHANNELS')};
const said={};for(const l of ['ja','hi']){const c={I18N:{}};c.window=c;vm.createContext(c);vm.runInContext(fs.readFileSync(`data/i18n-${l}.js`,'utf8'),c);said[l]=c.I18N[l]}
const labels=vm.runInNewContext('('+/const typeLabel=(\{[^}]*\})/.exec(ix)[1]+')');
process.stdout.write(JSON.stringify({records:out,said,labels}));
"""

FAILS = []
RAN = 0


def ok(cond, msg):
    global RAN
    RAN += 1
    if not cond:
        FAILS.append(msg)


def miles(a, b):
    ky, kx = 69.05, 69.17 * math.cos(math.radians(a["lat"]))
    return math.hypot((a["lat"] - b["lat"]) * ky, (a["lon"] - b["lon"]) * kx)


def turn(a, b):
    return abs((a - b + 180) % 360 - 180)


def hours(text):
    """The first shift in a text, as minutes after midnight, or None."""
    m = SHIFT.search((text or "").replace("\u2013", " to ").replace("  ", " "))
    if not m:
        return None
    at = lambda h, n, half: (int(h) % 12 + (12 if half.lower() == "pm" else 0)) * 60 + int(n or 0)
    return at(m[1], m[2], m[3]), at(m[4], m[5], m[6])


def text(path):
    return re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]+>", " ", path.read_text(encoding="utf-8")))) if path.exists() else ""


def main():
    r = subprocess.run(["node", "-e", READ], cwd=ROOT, capture_output=True, text=True)
    if r.returncode:
        sys.exit("the records could not be read: " + r.stderr.strip()[-400:])
    d = json.loads(r.stdout)
    seen = 0
    for island, rec in d["records"].items():
        beaches = {b["id"]: b for b in rec["beaches"]}
        rip_page = text(ROOT / PAGES[island])
        ok(rip_page, f"{PAGES[island]}: not there")
        for c in rec["channels"]:
            seen += 1
            who = f"{island}/{c['id']}"
            b = beaches.get(c["beach_id"])
            ok(b, f"{who}: belongs to {c['beach_id']!r}, which is no beach on this island")
            if not b:
                continue
            far = miles(c, b)
            ok(far <= MILES, f"{who}: the pin is {far:.1f} miles from {b['name']}")
            off = turn(c["dir_deg"], b.get("facing", 0))
            ok(off < 90 or c["id"] in ALONG, f"{who}: the arrow points {c['dir_deg']} and {b['name']} faces {b.get('facing')}: that is back over the land")
            label = d["labels"].get(c["type"])
            ok(label, f"{who}: the card has no label for {c['type']!r} (typeLabel in openChannelSheet, index.html)")
            ok(len((c.get("source_notes") or "").strip()) > 20, f"{who}: no source_notes, so nobody can check it again")
            for lang, said in d["said"].items():
                for what, line in (("the label", label), ("desc", c["desc"]), ("rule", c["rule"])):
                    ok(not line or said.get(line), f"{who}: {what} has no {lang} in data/i18n-{lang}.js")
            for what in ("desc", "rule"):
                on_card, on_record = hours(c[what]), hours(b.get("lg_hours"))
                if on_card and b.get("lg") in ("full_time", "seasonal_active"):
                    ok(on_card == on_record, f"{who}: {what} gives other lifeguard hours than the record of {b['name']}: {b.get('lg_hours')}")
            name = re.sub(r"\s+", " ", c["name"].replace("&amp;", "&").replace(" \u2014 ", ", ").replace("\u2014", ", "))
            ok(name in rip_page, f"{PAGES[island]}: does not name {name!r}, rebuild it (scripts/build_shore_pages.py)")
            page = text(ROOT / FOLDER[island] / f"{c['beach_id']}.html")
            if f"Are there rip currents at {b['name']}?" in page:
                names = [re.sub(r"\s+", " ", x["name"]) for x in rec["channels"] if x["beach_id"] == c["beach_id"]]
                ok(any(n in page for n in names), f"{FOLDER[island]}/{c['beach_id']}.html: names a current no card has, rebuild it (scripts/build_today_pages.py)")
    ok(seen >= 27, f"only {seen} cards were read: the records changed shape, so this check reads nothing")
    for f in FAILS[:40]:
        print("FAIL", f)
    if len(FAILS) > 40:
        print(f"... and {len(FAILS) - 40} more")
    print(f"{'FAIL' if FAILS else 'PASS'} · {RAN} checks on {seen} cards, {len(FAILS)} failed")
    return 1 if FAILS else 0


if __name__ == "__main__":
    sys.exit(main())
