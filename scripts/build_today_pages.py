#!/usr/bin/env python3
"""Beach pages for Maui and Oahu, built from the word grid.

One page per beach at /<island>/today/<id>, plus a hub at /<island>/today/.
The URL shape matches the live Hawaii Island tree (/big-island/today/) and the
paths scripts/sync_today_pages.mjs already maintains.

How a page is made
  * Every fact comes from that beach's own record in data/<island>.js
    (tip, danger, lg_hours, parking, channels). Nothing is invented here.
  * The word grid (scripts/data/beach-word-grid.csv) lists the phrases people
    search for each beach. A question goes on a page only when the grid row
    has that phrase AND the beach record has a fact that answers it.
  * Answers give conditions and facts, never a verdict. No page says a beach
    is safe.
  * A page stays noindex until its required facts are present (NEEDS).
  * The build fails if a banned word reaches a page (see check()).

Kauai (/today/) and Hawaii Island (/big-island/today/) pages are not touched.

Usage:
    python3 scripts/build_today_pages.py            # build pages, sitemap, llms.txt
    python3 scripts/build_today_pages.py --check    # build in memory, write nothing
"""
import csv
import datetime
import html
import json
import pathlib
import re
import sys

import beach_access
import jellyfish
import sunrise_months as R
import sunset_months as M
import today_script
import wave_months
from ctr_beach_meta import HAZARD, tail_for, title_for

ROOT = pathlib.Path(__file__).resolve().parent.parent
SITE = "https://oceansafety.app"
# Today in Hawaiʻi. The machines that build these pages keep UTC, where it is already tomorrow after 2 PM Hawaiʻi time.
TODAY = datetime.datetime.now(datetime.timezone(datetime.timedelta(hours=-10))).date().isoformat()
e = html.escape

ISLANDS = {
    "maui": dict(label="Maui", grid="Maui", regions=["West Maui", "South Maui", "North Shore", "East/Hāna"],
                 agency="Maui County Ocean Safety", agency_url="https://www.mauicounty.gov/463/Ocean-Safety"),
    "oahu": dict(label="Oʻahu", grid="Oʻahu", regions=["South Shore", "North Shore", "Windward", "Leeward"],
                 agency="Honolulu Ocean Safety", agency_url="https://emergencyservices.honolulu.gov/staying-safe-on-oahu/"),
}
# Hawaiʻi Island: the record file is data/hawaii.js and the app key is "hawaii", but the pages live at /big-island/
# (/hawaii/ is kept for a state hub). Kept apart from ISLANDS because other builders read ISLANDS for Maui and Oʻahu only.
# Only beaches that already have a page are rebuilt; the rest wait for their own pass.
# "elsewhere" pages are written by build_new_beach_pages.py (it sets their short names); they are listed on the hub and as peers here.
MORE = {
    "hawaii": dict(label="Hawaiʻi Island", grid="Hawaiʻi Island", path="big-island", existing_only=True, plain_channels=True, noswim_banner=True, keep_history=True,
                   elsewhere=("a_bay", "mauna_lani_makaiwa", "kukio_kikaua", "puako", "mahukona", "kealakekua_manini", "old_kona_airport",
                              "kohanaiki", "hookena"),
                   regions=["Kona", "Kohala", "Hilo/Puna", "Kaʻū"], agency="Hawaiʻi County Ocean Safety",
                   agency_url="https://www.parks.hawaiicounty.gov/administration/frequently-asked-questions-faqs"),      # the days and hours of each tower
}


def agency_link(isl):
    return (f'<a href="{isl["agency_url"]}" rel="noopener">{e(isl["agency"])}</a>' if isl.get("agency_url") else e(isl["agency"]))


STATE_LIST = "https://oceansafety.hawaii.gov/list-of-lifeguarded-beaches/"
NWS = "https://www.weather.gov/hfo/"
NEEDS = ("lifeguard", "hazard", "place")   # a page is indexed only when all three were read from the record

INTENT = {"swim": "swimming", "snorkel": "snorkeling", "walk": "walking", "sunset": "sunsets",
          "photography": "photos", "tidepools": "tide pools", "surf": "surfing", "bodyboard": "bodyboarding",
          "dive": "diving", "family": "families", "picnic": "picnics", "fishing": "fishing"}
MORPH = {"open_beach": "Open beach", "open": "Open beach",
         "reef_shielded": "A reef sits in front of the beach", "pocket": "Small pocket cove",
         "bay": "Bay", "lagoon": "Lagoon behind a breakwater or reef"}

# Wording in the beach records that reads as a ranking or as a note to ourselves. The records are left
# alone (the app uses them); the pages get these words instead. A word that calls a place safe is not
# one of these: it is taken out of the record itself (scripts/test_safe_words.py), or the card keeps it.
REWORD = [
    ("centre", "center"),          # US spelling in page copy; the record is left as written
    ("World-class snorkeling on the protected inner reef", "Snorkeling is on the protected inner reef"),
    ("metres", "meters"),
    ("One of the most photographed black-sand coves in Hawaiʻi", "A black-sand cove"),
    ("($5/person + $10/vehicle, gostateparks.hawaii.gov; no same-day)", "(gostateparks.hawaii.gov; no same-day)"),
    # Hawaiʻi Island records: rankings, verdict words and editing notes reworded at render
    # Owner's call, 21 Dec 2026: the Hawaiʻi Island pages keep the hazard history the record states
    # (dated drownings, rescue and injury rankings). Only verdict words and editing notes are reworded.
    # Praise words dropped
    ("One of the island's most stunning undeveloped white-sand beaches, reached", "An undeveloped white-sand beach, reached"),
    ("rest on the lava, stunning and worth the rough drive. But there is", "rest on the lava, at the end of a rough drive. There is"),
    ("makes it one of the best easy snorkels in Kohala on calm summer mornings", "makes for easy snorkeling on calm summer mornings"),
    ("there is no easy, safe exit if the surf comes up", "there is no easy exit if the surf comes up"),
    ("The best-known surf break on the Hilo side", "A well-known surf break on the Hilo side"),
    ("but not risk-free: a swimmer drowned here in 2005 after being overcome by waves and current, and the County",
     "but not risk-free: waves and current can overcome a swimmer, and the County"),
    (", the named Halaʻea Current, called after a chief carried off to his death, meeting", ", the named Halaʻea Current, meeting"),
]
COUNT = re.compile(r"~?\d[\d,]*\+?\s+(?:documented |recorded |known |reported )?(?:drown|death|fatal|rescue)"
                   r"|\b(?:two|three|four|five|six|seven|eight|nine|ten|dozens?|hundreds?)\s+(?:\w+\s+){0,2}(?:drown|died|death|fatal|rescue)", re.I)
SENT = re.compile(r"(?<=[.!?])\s+")
KEEP_COUNTS = False      # main() sets this per island: True where the owner keeps the record's incident history on the page


INCIDENT = re.compile(r"drown|\bdead\b|death|fatal|\bdied\b|unresponsive|injur|EMS call|rescue|recover|Registry|Police|firefighter|casualty|incident|honest limit|closed outright", re.I)
SOURCED = re.compile(r"\s*\((?:[^()]|\([^()]*\))*(?:\.com|Wikipedia|DLNR|To-Hawaii|Safe |Guide|Big Island|evidence|derived|HFD|Hawaiʻi Ocean Safety|State Parks)(?:[^()]|\([^()]*\))*\)")


def plain_channel(c):
    """A current record written as an evidence note, cut down to what a visitor needs:
    how the water moves and what to do. Incident history and source citations stay in the data."""
    desc = SOURCED.sub("", c.get("desc") or "")
    desc = " ".join(x for x in SENT.split(desc) if not INCIDENT.search(x))
    return {**c, "desc": desc, "rule": SOURCED.sub("", c.get("rule") or "")}


# ── reading the data ────────────────────────────────────────────────────────
def load(island, key):
    """Pull one JSON array out of data/<island>.js."""
    text = (ROOT / "data" / f"{island}.js").read_text(encoding="utf-8")
    start = text.index(key + ": [") + len(key) + 2
    depth, i, in_str, esc = 0, start, False, False
    while True:
        ch = text[i]
        if esc: esc = False
        elif in_str:
            if ch == "\\": esc = True
            elif ch == '"': in_str = False
        elif ch == '"': in_str = True
        elif ch == "[": depth += 1
        elif ch == "]":
            depth -= 1
            if depth == 0: break
        i += 1
    return json.loads(text[start:i + 1])


def load_grid():
    p = ROOT / "scripts/data/beach-word-grid.csv"
    return {(r["island"], r["beach_id"]): [k.strip() for k in r["keywords"].split(";")]
            for r in csv.DictReader(open(p, encoding="utf-8"))}


# ── cleaning record text for a page ─────────────────────────────────────────
def clean(s):
    """Record text, made fit for a page: no dashes, no death counts, no verdict words."""
    s = (s or "").strip()
    for a, b in REWORD:
        s = s.replace(a, b)
    out = []
    for sent in SENT.split(s):
        m = None if KEEP_COUNTS else COUNT.search(sent)
        if m:
            cut = max(sent.rfind(" — ", 0, m.start()), sent.rfind(", ", 0, m.start()))
            head = sent[:cut] if cut > 0 else ""
            head = re.sub(r"[\s,]*\b(at least|more than|over|about|around|some)$", "", head).rstrip(" ,")
            if len(head) < 25:
                continue          # the whole sentence was the count
            sent = head + "."
        out.append(sent)
    s = " ".join(out)
    s = re.sub(r"(?<=\w)\s*[–—]\s*(?=\d)", " to ", s) if re.search(r"\d\s*[–—]\s*\d", s) else s
    s = re.sub(r"(\d(?:[:.]\d\d)?\s*(?:am|pm)?)\s*[–—]\s*(\d)", r"\1 to \2", s)
    s = re.sub(r"\b([A-Z][a-z]{2,8})[–—]([A-Z][a-z]{2,8})\b", r"\1 to \2", s)     # May–Sep
    s = re.sub(r"\s*—\s*", ", ", s)
    s = re.sub(r"\s*–\s*", " to ", s)
    s = re.sub(r"\s*\[verify[^\]]*\]", "", s)
    s = re.sub(r"\s*\([^()]*;[^()]*\)(?=[.,]|$)", "", s) if re.search(r"\((?:[^()]*;)+[^()]*(?:News|guide|\.com|KHON|Surfline|Registry|DAR)[^()]*\)|\((?:[^()]*(?:News|guide|\.com|KHON|Surfline|Registry|DAR)[^()]*;)[^()]*\)", s) else s
    s = re.sub(r",\s*,", ",", s)
    s = re.sub(r",\s*([.;:])", r"\1", s)
    return re.sub(r"\s{2,}", " ", s).strip()


def sentences(s, limit=240):
    out = ""
    for sent in SENT.split(s.strip()):
        if out and len(out) + len(sent) + 1 > limit:
            break
        out = (out + " " + sent).strip()
    return out or s.strip()


def end(s):
    s = s.strip()
    return s if s[-1:] in ".!?" else s + "."




# ── facts derived from one record ───────────────────────────────────────────
def guarded(b):
    """a tower stands here: with a lifeguard every day (full_time) or on some days only (seasonal_active)"""
    return b.get("lg") in ("full_time", "seasonal_active")


def some_days(b):
    """of a tower that has no lifeguard on some days (seasonal_active). Where the record gives the days it is not staffed every day. Where the
    sources differ or nobody has confirmed the days (Kua Bay, Electric Beach, Sharks Cove, Yokohama Bay) it is not always staffed."""
    return "not staffed every day" if re.search("weekend", b.get("lg_hours") or b.get("lifeguard_hours") or "", re.I) else "not always staffed"


def tower(b):
    """what a row says of the lifeguard in a few words"""
    return {"full_time": "Lifeguard tower", "seasonal_active": f"Lifeguard tower, {some_days(b)}"}.get(b.get("lg"), "No lifeguard")


def in_water(b):
    """True where a page may speak of getting in: no hazard warning, and swimming or snorkeling on the record"""
    return not b.get("warning_only") and bool({"swim", "snorkel"} & set(b.get("intents", [])))


def inside(hours):
    """lifeguard hours in the middle of a sentence: a small letter in front, no full stop behind"""
    return re.sub(r"^(Weekends|Daily|Guarded|New)\b", lambda m: m[0].lower(), hours).rstrip(".")


def row_hours(text):
    """lifeguard hours in a row: 'Lifeguard 8am to 6pm daily'. The bare hours beside a beach read as the hours it is open."""
    return "Lifeguard " + text[0].lower() + text[1:] if re.match(r"\d|(?:Daily|Weekends)\b", text) else text


def lg_text(b):
    t = clean(b.get("lg_hours") or "")
    if t:
        return t
    return {"full_time": "Lifeguarded daily", "seasonal_active": "Lifeguard tower, not always staffed"}.get(b.get("lg"), "No lifeguard")


def category(b):
    warn = bool(b.get("warning_only"))
    if warn and int(b.get("sb", 0)) >= 8: return "noswim"
    if warn: return "conditional"
    if b.get("kid") and int(b.get("sb", 10)) <= 5: return "swim"
    return "conditional"


def sheltered(b):
    return bool(b.get("reef")) or b.get("morph") in ("lagoon", "reef_shielded", "bay", "pocket")


def winter(b):
    """the big winter swell comes in here: the beach faces north or northwest, or its waves come from there too (swell_facing)"""
    more = b.get("swell_facing")
    ways = [b.get("facing", 180)] + ([] if more is None else more if isinstance(more, list) else [more])
    return any(float(f) >= 270 or float(f) <= 45 for f in ways)


def needs(b):
    have = {"lifeguard": bool(b.get("lg")) and bool(b.get("lg_hours")),
            "hazard": bool((b.get("danger") or b.get("tip") or "").strip()),
            "place": isinstance(b.get("lat"), (int, float)) and isinstance(b.get("lon"), (int, float)) and bool(b.get("r"))}
    return [k for k in NEEDS if not have[k]]


def has(kw, *parts):
    return any(all(p in k for p in parts) for k in kw)


# "Is it open today" is what visitors type most (Search Console, Sept to Dec 2026).
# We found no agency with a live feed of closures, so the answer goes by the lists of scripts/data/closures.json and names the
# day they were read: open_today in scripts/closures.py has its words. A place with a gate, set hours, a reservation or a
# closing gets a line here from the agency that runs it, and the answer opens with that line.
OPEN_NOTES = {
    # Read 28 Dec 2026 through a web search: the County's releases on the winter closings (the latest one found is of Sept 25, 2025)
    # and kauai.guide/kauai-hikes, updated in October 2026. No release for the winter of 2026 came up.
    "queens_bath": "The County of Kauaʻi has locked the access gate to Queen's Bath through each recent winter, and on other days of "
                   "hazardous ocean conditions, and announces it in press releases at kauai.gov. The latest one on a winter closing that "
                   "we found is of September 25, 2025. We found none for this winter as of December 28, 2026, and a Kauaʻi trail guide "
                   "updated in October 2026 (kauai.guide) says the gate is locked. A locked gate means do not go around it.",
    "kee": "Keʻe Beach is inside Hāʻena State Park. Visitors who are not Hawaiʻi residents need an advance reservation from the "
           "State (gohaena.com), and the park can close after heavy rain.",
    # Read 28 Dec 2026 through a web search of honolulu.gov: the page of the preserve, and the release on the work on its sewer.
    "hanauma_bay": "Hanauma Bay is closed every Monday and Tuesday, on Christmas Day and on New Year's Day. On the other days entry is "
                   "from 6:45am to 1:30pm. The City expects to close the bay once more early in 2027 for work on its sewer, and has not "
                   "named the days.",
    # Read 26 Dec 2026 at kauai.gov/Government/Departments-Agencies/Parks. Take this line out when the County takes the park
    # off its closure notice, together with park_closed and the caution on the salt_pond record in index.html.
    "salt_pond": "The County of Kauaʻi lists Salt Pond Park and its pavilions as closed until further notice after Hurricane Lowell, "
                 "in the closure notice on its Parks and Recreation page at kauai.gov, updated December 18, 2026. The notice does not "
                 "say whether the lifeguard tower is staffed. Call County Parks at (808) 241-4460 for the current status.",
    # Read 26 Dec 2026 on the State Parks notices page (entries of Sept 3, Oct 5 and Nov 12, 2026) and on the park's own page,
    # which shows its usual hours and no notice, and looked for again on 28 Dec through a web search. Not confirmed either way since Nov 12, so the park carries no park_closed.
    # Take this line out when State Parks says the park is open, together with the one in LIST_NOTES below. CLAUDE.md lists
    # the other places that say it.
    "polihale": "State Parks closed Polihale State Park and locked the main gate in September 2026 for Hurricane Lowell. Its notice "
                "of November 12, 2026 lists the Kauaʻi parks that reopened, and Polihale is not among them. We found no later notice "
                "that reopens it on the State Parks notices page (dlnr.hawaii.gov/dsp/important-park-notices) as of December 28, 2026. "
                "The park's own page there still shows its usual hours, so call State Parks on Kauaʻi at (808) 274-3444 before "
                "you drive the five mile dirt road.",
    # Read 26 Dec 2026: the red notice bar at the top of every dlnr.hawaii.gov/dsp page (entry of 12/23/26, a bar that holds
    # notices the notices page does not list), the notices page (reopened 12/11 and 12/17) and the Kaʻena Point State Park page
    # (12/16/26). The days before are in the State's releases NR26-144, 156, 161 and 164, read 28 Dec 2026 through a web search.
    # This closure follows the surf and lasts a day or a few, so the line gives its date and where to read today's word, and the
    # beach carries no park_closed. The same date is in the caution on the yokohama_bay record and in the status
    # of the kaena_point_waianae trail, both in data/oahu.js.
    "yokohama_bay": "State Parks listed the Keawaʻula Section of Kaʻena Point State Park, where this beach is, as closed for dangerous "
                    "surf, per Ocean Safety, in a notice dated December 23, 2026 (read December 28, 2026). It had closed for surf on "
                    "November 25 and on December 7, 16 and 18 as well, and opened again within days, so read the red notice bar at "
                    "the top of dlnr.hawaii.gov/dsp before you drive out.",
    # Read 26 Dec 2026 at grovefarm.com through a web search: the front page says 8am to 6pm, another page there 7am to 6pm, both
    # on Saturday, Sunday and Monday, so the line gives the days and the closing time. The same days are in the parking line of
    # the mahaulepu record in index.html and in "How do you get to Māhāʻulepū?" on today/mahaulepu.html.
    "mahaulepu": "The road in crosses Grove Farm land. The company's website says it is open to the public on Saturday, Sunday and "
                 "Monday only, and closes at 6pm (read December 26, 2026). On other days the beach is reached on foot from Shipwreck "
                 "Beach, about 2 miles each way.",
    # Read 26 Dec 2026: Hawaii Tribune-Herald of Dec 14, 2026 and Honolulu Star-Advertiser of Dec 17, 2026, both quoting the
    # mayor's office. Take this line out when the County staffs the tower again, together with the one in TOWER_SHUT below.
    # CLAUDE.md lists the other places that say it.
    "punaluu": "The beach stays open to the public. The County lifeguard station and the restrooms are closed for now, because the "
               "area has no water service, and the mayor's office said in mid December 2026 that there are no lifeguards. The County's "
               "lease on the park ended on August 29, 2026. A temporary one began in early December and runs to April 2, 2027, while "
               "the County works to buy the land (Hawaiʻi Tribune-Herald, December 14, 2026).",
    # Read 26 and 28 Dec 2026 through a web search: the County's releases of Nov 2 and Nov 27, 2026 (closed Nov 9 to 30 for upkeep,
    # then "extended through December 4") and no later one. The County's closure notice updated Dec 18, 2026 does not name the park,
    # so it carries no park_closed. Take this line out, with the caution on the hanamaulu record and the one in LIST_NOTES, when
    # the County says it is open.
    "hanamaulu": "The County of Kauaʻi closed Hanamāʻulu Beach Park for maintenance from November 9 through December 4, 2026. We found "
                 "no later notice that it opened again as of December 28, 2026, and the County's closure notice updated December 18 does "
                 "not name it. Call County Parks at (808) 241-4460 for the current status.",
    # Read 26 and 28 Dec 2026 through a web search: Big Island Now and Big Island Video News of Nov 30, 2026, both quoting the County
    # ("closed Monday due to debris cleanup", all other beach parks open again). No later word either way, so no park_closed.
    # Take it out with the caution on the onekahakaha record and the one in LIST_NOTES when the County says it is open.
    "onekahakaha": "Hawaiʻi County closed Onekahakaha Beach Park after the high surf of Thanksgiving week 2026, and on November 30 it "
                   "was still closed for debris cleanup. We found no later notice that it opened again as of December 28, 2026. The "
                   "County closes this park in high surf, so check its closures page at parks.hawaiicounty.gov before you go.",
    # The County's own calendar, "Closure Dates for Park Maintenance" at parks.hawaiicounty.gov, read 26 Dec 2026 through a web
    # search: Isaac Kepoʻokalani Hale Beach Park on the third Thursday, open again at 9am the next day, and Kahaluʻu Beach Park
    # until 10am on the first Thursday, both through December 2027. The same two facts are in the parking line of the records.
    "pohoiki": "The County closes Isaac Hale Beach Park, where this beach is, for upkeep on the third Thursday of each month and opens it "
               "again at 9am the next day (County schedule through December 2027).",
    "kahaluu": "The County keeps Kahaluʻu Beach Park closed for upkeep until 10am on the first Thursday of each month (County schedule "
               "through December 2027).",
    # Read 28 Dec 2026 through a web search of honolulu.gov: the release on the closings of July 10 to 13 and 24 to 27, 2026 ("normally
    # open for public access on weekends and holidays under an agreement") and the page Park Closure Hours ("parking lot gate, 8 p.m.
    # to 6 a.m."). Neither names the hour on Friday at which it opens, so this line does not either.
    "bellows": "Bellows is on military land. Under an agreement with the City it is open to the public on weekends and holidays only, and "
               "the City lists the gate of its parking lot as closed from 8pm to 6am. Military training can close it on a weekend too, as "
               "it did twice in July 2026.",
    # Read 28 Dec 2026 through a web search: the County's closures page and Big Island Now of Dec 9, 2026. The County's page still names
    # the closing after its last day, and no later news says that the work took longer.
    "spencer": ("Hawaiʻi County closed the park, the beach included, from December 14 to 18, 2026 to repave its parking areas, and expected "
                "it to open again on December 19. We found no later notice as of December 28, 2026.", "2027-01-31"),
    # Read 28 Dec 2026 through a web search of dlnr.hawaii.gov: the page of the reserve, which has no date, and the papers of the Land
    # Board on its closed parts (closed since 2008 in steps of two years, for good in the rules it was shown in October 2024).
    "ahihi_laperouse": "Parts of the ʻĀhihi Kīnaʻu reserve are closed to visitors. The State's page on the reserve gives 5:30am to 7:30pm "
                       "daily as the hours of its northern part, the one most people visit (by web search, December 28, 2026). Go only "
                       "where the posted signs let you.",
    # Read 28 Dec 2026 through a web search: Maui Now of March 4, 2024. Two guidebooks of 2026 call the trail officially closed after the
    # Kona storms of March 2026, a third found it on no page of the County. Nobody names an order, so the line gives both.
    "kaihalulu_red_sand": "Community groups in Hāna asked visitors in March 2024 to stay away from Kaihalulu, because landslides had made "
                          "the trail dangerous (Maui Now, March 4, 2024). Some travel guides say that the trail has been closed since the "
                          "storms of March 2026. We found no notice of the County or the State either way as of December 28, 2026. The "
                          "trail is the only way in, and it crosses private land. Do not attempt it.",
    # Read 28 Dec 2026 through a web search of honolulu.gov: the release of the mayor's office of December 16, 2026. The same facts are in
    # lg_hours of the laniakea record in data/oahu.js.
    "laniakea": "On December 16, 2026 Honolulu Ocean Safety took away Lifeguard Tower 30B here, because large surf was washing out the "
                "shore under it, and asked people to stay out of the area during high surf. The nearest staffed tower is Tower 30A at "
                "Chun's Reef.",
}


def gates_early(park, part=""):
    """State Parks notice of 12/22/26, read 26 Dec 2026 in the red notice bar on dlnr.hawaii.gov/dsp: "Early park closures at
    5:00pm on December 31, 2026, all visitors must exit by 5:00pm when gates are locked", naming Kekaha Kai (Mahaiʻula and
    Manini Owali), Kīholo and Hāpuna (Hāpuna and Waialea). A note with a last day, see open_note."""
    return (f"On Thursday, December 31, 2026, {park}{f', {part},' if part else ''} closes early: State Parks locks the gates at "
            "5:00 PM, before sunset, and all visitors must be out by then (State Parks notice of December 22, 2026).", "2026-12-31")


OPEN_NOTES.update({
    "hapuna": gates_early("Hāpuna Beach State Recreation Area"),
    "waialea": gates_early("Hāpuna Beach State Recreation Area", "which includes Waialea Bay"),
    "kua_bay": gates_early("Kekaha Kai State Park", "which includes Kua Bay (Maniniʻōwali)"),
    "mahaiula": gates_early("Kekaha Kai State Park", "which includes Mahaiʻula"),
    "makalawena": gates_early("Kekaha Kai State Park", "where the walk to Makalawena starts"),
    "kekaha_kai": gates_early("Kekaha Kai State Park"),
    "kiholo": gates_early("Kīholo State Park Reserve"),
})


# Read 28 Dec 2026 through a web search: the State Department of Transportation's releases of Nov 13 and Dec 8, 2026. One lane
# near milepost 5.4 of Kūhiō Highway, day and night, with a traffic signal, since the shoulder washed out in November: the
# lower slope is due in March 2027 and the upper one in June 2027, weather permitting. It is on the only road to these five
# beaches. The same fact is in the parking lines of their records in index.html. CLAUDE.md lists the other places.
ONE_LANE = ("Allow extra time to get here. The highway past Hanalei is down to one lane near Lumahaʻi, day and night, with a traffic "
            "signal, until June 2027 (State Department of Transportation, December 8, 2026).", "2027-06-30")
for _bid in ("wainiha", "tunnels", "haena"):
    OPEN_NOTES[_bid] = ONE_LANE
OPEN_NOTES["kee"] = [OPEN_NOTES["kee"], ONE_LANE]
OPEN_NOTES["lumahai"] = ("The highway beside this beach is down to one lane, day and night, with a traffic signal, until June 2027 "
                         "(State Department of Transportation, December 8, 2026).", "2027-06-30")


def note_lines(note):
    """An entry of OPEN_NOTES as (text, last day) pairs. It is a text, a (text, "2026-12-31") that comes off after that day, or
    a list of the two. The last day is '' for a line that stays."""
    return [n if isinstance(n, tuple) else (n, "") for n in (note if isinstance(note, list) else [note])]


def open_note(bid, day=None):
    """What the agencies say about this beach, in one string: every line that has no last day, and those whose last day has not
    passed in Hawaiʻi. '' when there is none. The next run of add_open_today_faq.py takes a line that has ended off the page."""
    return " ".join(text for text, last in note_lines(OPEN_NOTES.get(bid) or []) if not last or (day or TODAY) <= last)


# One short line for a beach's row on a list page (build_best_pages.py, build_shore_pages.py), where the answer above is too
# long. Only for a gate that stays shut for weeks or keeps its own days: a surf closure lasts a day or two, and most lists are
# not built daily.
LIST_NOTES = {
    "mahaulepu": "The road in is open to the public on Saturday, Sunday and Monday only, until 6pm.",
    "polihale": "State Parks locked the gate in September 2026, and we found no notice that reopens it as of December 26, 2026.",
    "hanamaulu": "The County closed the park for maintenance through December 4, 2026, and we found no later notice that it opened again.",
    "onekahakaha": "The County had the park closed for debris cleanup on November 30, 2026, and we found no later notice that it opened again.",
}


# A tower on the State list that nobody staffs for now. The record says lg:"none" and why; this is the line on the lists of
# guarded beaches, which leave the beach out. Take it out the day the tower is staffed again.
TOWER_SHUT = {
    "punaluu": "The State list names it, but the County lifeguard station there is closed for now, because the area has no water "
               "service (mayor's office, December 14, 2026).",
    # Read 26 Dec 2026 through a web search of mauicounty.gov/463/Ocean-Safety: "Hana Bay" is on the County's list "on Fridays
    # during Summer and Winter PALS Program days only". The record says lg:"none" for the same reason.
    "hana_bay": "The State list names it, but Maui County staffs the tower only on Fridays of its summer and winter PALS program "
                "for children (County Ocean Safety page, read December 26, 2026).",
}


def tower_shut(beaches):
    """'Left out for now: Punaluʻu Black Sand Beach. The State list names it, but ...', or '' when every listed tower is staffed."""
    return " ".join(f"Left out for now: {clean(b['name'])}. {TOWER_SHUT[b['id']]}" for b in beaches if b["id"] in TOWER_SHUT)


# What stands in the lifeguard answer of a beach page after the hours.
# Hawaiʻi County's own pages (parks.hawaiicounty.gov: the FAQ and the page of each park, read Dec 28, 2026 through web search) put
# lifeguards at Spencer on weekends and holidays, and at Carlsmith, Leleiwi and Onekahakaha in the summer break too. The State list
# (June 2026) gives all four every day, and does not name Kohanaiki, Pohoiki and Kua Bay, where the County has a tower. The records go
# by the County, which runs the towers. Until Dec 28, 2026 they went by the State list.
# The County itself named the towers it leaves without a guard most often: Fire Commission meeting of Aug 27, 2026, in the Hawaii
# Tribune-Herald and West Hawaii Today of Sept 10, 2026 (72 officers for 17 towers, nine posts vacant, guards moved from quiet
# beaches to busy ones). The same fact is in the danger line or the tip of these four records in data/hawaii.js. Read again when the
# County says the posts are filled.
SHORT_STAFFED = "Hawaiʻi County said in August 2026 that it is short of lifeguards and that "
COUNTY_DAYS = "Those are the days on the County's own page (read through web search December 28, 2026). The State's list says every day, 9:30am to 4:45pm."
COUNTY_HOURS = "Those are the County's own hours (read through web search December 28, 2026). The State's list does not name this tower."
SOME_DAYS = ("spencer", "onekahakaha", "carlsmith", "leleiwi")          # the State's list gives these four every day
TOWER_NOTES = {
    **{k: f"{COUNTY_DAYS} {SHORT_STAFFED}this tower is among the least staffed." for k in ("spencer", "onekahakaha", "carlsmith")},
    "leleiwi": COUNTY_DAYS, "kohanaiki": COUNTY_HOURS, "pohoiki": COUNTY_HOURS,
    "kua_bay": "The State park's own page says that there is no lifeguard here. All three were read through web search December 28, 2026.",
    "hapuna": SHORT_STAFFED + "the north tower here is among the least staffed, so get in only in front of a tower with a lifeguard in it.",
    # Maui County changes its hours with the season, and has since April 6, 2025: its Ocean Safety page (mauicounty.gov/463),
    # Maui Now of April 16, 2025 and the notice on mauirecovers.com agree, read 26 Dec 2026. The State list still shows 8am to
    # 4:45pm. The records hold the hours that are true on every day of the year, and this line gives the two seasons. Mākena
    # (Big Beach) is a State park tower, is not on the County page, and keeps the State's hours.
    **{k: "Maui County lists 7:30am to 6:15pm from September 16 to March 15 and 8am to 6:45pm from March 16 to September 15 "
          "(read December 26, 2026), so 8am to 6:15pm holds all year."
       for k in ("dt_fleming", "hanakaoo", "kanaha", "baldwin", "hookipa", "kamaole_i", "kamaole_ii", "kamaole_iii")},
}


def answers(qa):
    """the questions and answers of a page as HTML, with the names of the pages of ours that they send to as links"""
    import closures as C        # it takes OPEN_NOTES from this file, so it is not loaded at the top
    return "".join(f"<dt>{e(q)}</dt><dd>{C.link(beach_access.link(jellyfish.link(wave_months.link(M.link(e(a))))))}</dd>" for q, a in qa)


def sun_qa(b, name, island, m):
    """Whether, and on which days, you can watch the sun go down or come up over the water from this beach. m is the script to ask:
    sunset_months (M) or sunrise_months (R). Where the land is in the way all year the answer is no, and where on the island it is not.
    None for a closed park and for a place that is no spot to be at that hour."""
    if b.get("park_closed") or b["id"] in m.NEVER:
        return None
    r = m.load(island)[b["id"]]
    whole, _ = M.seen(r)
    (early, d1), (late, d2) = m.ends(r["pin"])
    times = f"at {M.hour(early)} at the earliest, in {' '.join(M.part(d1))}, and at {M.hour(late)} at the latest, in {' '.join(M.part(d2))}"
    if not whole:
        on = "the Big Island" if island == "hawaii" else M.LISTS[island][0]
        says = ("No. The land is in the way all year." if r["most"] <= .1 else "From most of the beach, no. The land is in the way all year.",
                f"On {on} the sun {m.DOES} {m.elsewhere(island)}", m.HIDDEN.format(times))
    else:
        says = (f"The view is there, but on most days {m.SHUT}." if m.shut_out(island, b["id"]) else
                "Yes." if len(set(m.into(r))) == 1 else "Yes, all year." if whole == 365 else "For part of the year.",
                m.about(island, b["id"]), LIST_NOTES.get(b["id"], ""), f"{m.WORD.capitalize()} here is {times}.",
                m.gate(island, b["id"]), m.guards(island, b["id"], lg_text(b) if b.get("lg") == "full_time" else ""),
                "" if b.get("sandy") else "The shore here is mostly rock, so stand well back from the water.",
                "The dates are worked out from maps, without trees, buildings or clouds.")
    return f"Can you see the {m.WORD} from {name}?", " ".join(x for x in (*says, m.all_dates(island)) if x)


def map_qa(name, app):
    """The question that puts the live map link in the text an assistant reads. `app` opens this beach on the map."""
    return (f"Is there a live map for {name}?",
            f"Yes. {name} is on the free OceanSafe live map, with today's wave height and wind, lifeguard hours, "
            f"any mapped rip currents and the beaches nearby: {app} . It opens in any browser with no sign in and no download. "
            "The map shows conditions and hazards. It does not call a beach safe.")


def faqs(b, kw, chans, isl):
    """The questions in this beach's grid row, each answered from this beach's own record."""
    import closures as C
    name, short, out = b["name"], b["n"], []
    tip, danger = clean(b.get("tip")), clean(b.get("danger"))
    lg = lg_text(b)
    lg_line = (f"{name} has a county lifeguard tower ({inside(lg)})." if guarded(b)
               else f"Do not count on a lifeguard at {name}." if lg.startswith("Do not count on a lifeguard")   # a tower stands there, hours not confirmed
               else f"{name} has no county lifeguard on duty.")
    # A hazard beach with the "Not a swimming beach" banner: nothing on the page may read as an invitation into the water.
    shore_only = bool(isl.get("noswim_banner") and b.get("warning_only"))
    if has(kw, "safe to swim today") and shore_only:
        out.append((f"Is it safe to swim at {name} today?",
                    f"OceanSafe does not call a beach safe, and it flags {name} as a hazard beach. {lg_line} {end(sentences(danger or tip, 300))} "
                    "No reading of today's surf changes that. Treat this as a watch-from-shore spot, not a swim."))
    elif has(kw, "safe to swim today"):
        hazard = sentences(danger or tip, 300)
        out.append((f"Is it safe to swim at {name} today?",
                    f"OceanSafe does not call a beach safe. What the record shows: {lg_line} {end(hazard)} "
                    f"Today's wave height and wind for {short} are at the top of this page. "
                    "Read the posted signs and ask a lifeguard before you get in."))
    out.append(C.open_today(b["id"], name, isl["agency"], datetime.date.fromisoformat(TODAY)))
    if has(kw, "lifeguard hours") or has(kw, "is there a lifeguard"):
        q = f"What are the lifeguard hours at {name}?" if guarded(b) else f"Is there a lifeguard at {name}?"
        watch = TOWER_NOTES.get(b["id"], "")
        advice = ("Look for a lifeguard in the tower before you go near the water." if b["lg"] != "full_time" else
                  "Swim near the tower and ask the guards about the day's currents." if in_water(b) else
                  "Ask the guards about the day's currents before you go near the water.") if guarded(b) else ""
        a = (f"{end(lg)} {watch + ' ' if watch else ''}{advice} Hours come from {isl['agency']} and can change."
             if guarded(b) else
             f"{end(lg)} The State of Hawaiʻi keeps the list of lifeguarded beaches, and {isl['agency']} runs the towers on {isl['label']}.")
        out.append((q, a))
    if has(kw, "dangerous") and danger:
        out.append((f"Is {name} dangerous?", end(danger)))
    if has(kw, "can you swim at") and b.get("warning_only"):
        out.append((f"Can you swim at {name}?",
                    f"OceanSafe flags {name} as a hazard beach, so the app shows its warning before anything else. {end(tip)}"))
    if has(kw, "rip current") and chans:
        c = chans[0]
        out.append((f"Are there rip currents at {name}?",
                    f"Yes. OceanSafe maps a known current here: {clean(c['name'])}. {end(clean(c['desc']))} {end(clean(c.get('rule', '')))}"))
    if has(kw, "snorkel") and "snorkel" in b.get("intents", []) and not shore_only:
        about = " ".join(x for x in SENT.split(tip + " " + danger) if re.search(r"snorkel|reef|visib|turtle|coral|fish", x, re.I))
        out.append((f"How is snorkeling at {name} today?",
                    f"Visibility at {short} drops when surf, wind or runoff pick up, so read today's wave height and wind at the top of this page first. "
                    f"Water temperature runs about {b.get('water_temp')}°F."
                    + (f" {end(sentences(about, 260))}" if about else "")))
    if has(kw, "good for kids") and b.get("kid") and not shore_only:
        why = [w for w, ok in (("a county lifeguard tower", b.get("lg") == "full_time"),
                               ("reef or breakwater protection", b.get("morph") in ("lagoon", "reef_shielded")),
                               ("a sandy bottom", b.get("sandy"))) if ok]
        shows = (", ".join(why[:-1]) + " and " + why[-1] if len(why) > 1 else why[0]) if why else ""
        first = (f"{name} is a hazard beach on OceanSafe, so read its warning on this page before children go near the water." + (f" The record does show {shows}." if shows else "")
                 if b.get("warning_only") else
                 f"OceanSafe tags {name} for families" + (f" because the record shows {shows}" if shows else "") + ". That tag describes the beach, not the day."
                 + (f" The lifeguard tower is {some_days(b)}." if b.get("lg") == "seasonal_active" else ""))
        out.append((f"Is {name} good for kids?",
                    f"{first} Conditions change, so read today's numbers above and keep children within arm's reach."))
    if has(kw, "brown water") and b.get("stream"):
        out.append((f"Is there a brown water advisory at {name}?",
                    f"A stream reaches the ocean at or near {name}, so heavy rain can turn the water brown here. "
                    "Brown water advisories are issued by the Hawaiʻi Department of Health Clean Water Branch, not by OceanSafe. "
                    "If the water looks murky after rain, stay out."))
    if has(kw, "parking") and b.get("parking"):
        # the FAQ names the fee without the dollar figures; the Parking fact line carries the record as written
        park = re.sub(r"\$\d+/person entry \+ \$\d+ parking fee for non-residents", "Entry and parking fees for non-residents", clean(b["parking"]))
        out.append((f"Where do you park at {name}?", end(park)))
    return out


# ── page pieces shared with the Kauai template ──────────────────────────────
def kauai_style():
    h = (ROOT / "today/poipu.html").read_text(encoding="utf-8")
    m = re.search(r"<style>(.*?)</style>", h, re.S)
    if not m: sys.exit("today/poipu.html has no <style> block to reuse")
    return m.group(1) + ("\n.src{font-size:13px;color:#33403f;padding-left:18px}.src li{margin-top:6px}"
                         "\n.rip{background:#fff;border:1px solid var(--border);border-left:4px solid #d97706;border-radius:12px;padding:14px 15px}"
                         "\n.rip h3{font-size:15.5px;margin-bottom:5px}.rip p{font-size:14.5px;color:#33403f;margin-top:6px}\n")


def hub_style():
    h = (ROOT / "today/index.html").read_text(encoding="utf-8")
    m = re.search(r"<style>(.*?)</style>", h, re.S)
    if not m: sys.exit("today/index.html has no <style> block to reuse")
    return m.group(1) + ("\n.rn{background:#0f4c5c}.note{font-size:13px;color:var(--mute);margin-top:8px}"
                         "\ntable.rd{width:100%;border-collapse:collapse;font-size:14px;background:#fff;border:1px solid var(--border);border-radius:12px;overflow:hidden;margin-top:10px}"
                         "\ntable.rd th,table.rd td{text-align:left;padding:8px 11px;border-bottom:1px solid var(--border)}table.rd th{font-size:11.5px;text-transform:uppercase;letter-spacing:.04em;color:var(--mute)}"
                         "\n.list{font-size:14.5px;color:#33403f;padding-left:18px}.list li{margin-top:7px}\n")


def cond_script(B, key, beach):
    """The same client script every today page runs, with this beach's values. See scripts/today_script.py."""
    return "\n" + today_script.script(B, "hawaii" if key == "big-island" else key, beach)


# Every page counts its visit through /ph.js (aggregate, no cookie). The tag lives in this shared
# head, and scripts/check_ph_coverage.py fails the build when a sitemap page lacks it.
PH_TAG = '<script src="/ph.js" defer></script>'
HEAD = """<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<meta name="theme-color" content="#0f4c5c">
<title>{title}</title>
<meta name="description" content="{desc}">
<link rel="canonical" href="{url}">{robots}
<link rel="icon" type="image/png" sizes="32x32" href="/icons/favicon-32.png">
<link rel="apple-touch-icon" href="/icons/apple-touch-icon.png">
<meta property="og:type" content="article">
<meta property="og:title" content="{og}">
<meta property="og:description" content="{desc}">
<meta property="og:url" content="{url}">
<meta property="og:image" content="https://oceansafety.app/icons/og-image.png">
<meta property="og:site_name" content="OceanSafe">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="{og}">
<meta name="twitter:description" content="{desc}">
<meta name="twitter:image" content="https://oceansafety.app/icons/og-image.png">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;600;700&display=swap" rel="stylesheet">
<script type="application/ld+json">{ld}</script>
<style>{style}</style>
<script src="/ph.js" defer></script>
<link rel="stylesheet" href="/assets/brand.css">
</head>
"""
DISCLAIMER = ('OceanSafe scores conditions from public NOAA and Open-Meteo data. We don\'t certify any beach as safe or unsafe, '
              'and this is a modeled estimate, not an official forecast. Always check posted signs, county lifeguards, and '
              f'<a href="{NWS}" rel="noopener" target="_blank">weather.gov</a>, and decide for yourself. '
              '<a href="/today/how-we-score">How we score beaches</a>.')


# Official park schedules, quoted from the agency's own page with the date it was read.
# Re-read the source and update "read" before changing any line. Never fill a gap from memory.
PARKS = {
    ("oahu", "hanauma_bay"): dict(
        agency="City and County of Honolulu, Department of Parks and Recreation",
        source="https://www.honolulu.gov/dpr/hanauma-bay-nature-preserve/",
        book="https://web5.hnl.info/pros-ticketing/event/hbay-online-reservation",
        read="December 1, 2026",
        lines=["Open to the public Wednesdays through Sundays, with entry allowed from 6:45 a.m. to 1:30 p.m.",
               "All visitors must leave the preserve by 4 p.m. The beach is cleared at 3:30 p.m.",
               "Closed every Monday and Tuesday, and on Christmas Day and New Year's Day.",
               "For non-Hawaiʻi residents, payment is required and reservations are highly recommended. "
               "Reservations for admission alone open 2 days before the date, at 7 a.m. Hawaii Standard Time.",
               "Hawaiʻi residents with valid photo ID enter free without a reservation."],
        status="The City's page carried no closure notice when read, and says the schedule is subject to change at any time. "
               "Whether it is open on your day is not confirmed here: check the park, (808) 768-6861.",
    ),
}


def park_html(key, b):
    P = PARKS.get((key, b["id"]))
    if not P:
        return ""
    li = "".join(f"<li>{e(x)}</li>" for x in P["lines"])
    return (f'<section>\n  <h2 class="sh">Park hours and reservations</h2>\n'
            f'  <p style="font-size:14px;color:#5b6b6a">From the <a href="{e(P["source"])}" rel="noopener">{e(P["agency"])}</a>, read {e(P["read"])}:</p>\n'
            f'  <ul style="font-size:15px;color:#33403f">{li}</ul>\n'
            f'  <p style="font-size:15px;color:#33403f">{e(P["status"])}</p>\n'
            f'  <p style="font-size:15px"><a href="{e(P["book"])}" rel="noopener">Official reservation page</a></p>\n</section>\n')


# Where our own reading comes from. The surf is the app's number for the beach (/api/wx?k=surf), and a harbor has none.
SURF_SRC = ('Surf, wind, UV and rain: <a href="https://open-meteo.com/" rel="noopener">Open-Meteo</a> marine and forecast models. '
            "The surf is worked out from the sea off this shore, for the way the beach faces and any reef in front of it.")
HARBOR_SRC = ('Wind, UV and rain: <a href="https://open-meteo.com/" rel="noopener">Open-Meteo</a> forecast models, read for this place. '
              "We give no surf for a harbor.")


def beach_page(key, isl, b, kw, chans, peers, style, lists=()):
    name, short, region = b["name"], b["n"], b["r"]
    path = isl.get("path", key)        # the URL directory; the app key differs for Hawaiʻi Island
    url = f"{SITE}/{path}/today/{b['id']}"
    app = f"{SITE}/?island={key}&beach={b['id']}"
    tip, danger = clean(b.get("tip")), clean(b.get("danger"))
    intro = sentences(tip, 260)
    one = danger or tip[len(intro):].strip()
    lg = lg_text(b)
    app_key = isl.get("app", key)
    qa = faqs(b, kw, chans, isl) + [x for x in (beach_access.answer(b, name, app_key), jellyfish.answer(b, name, app_key, datetime.date.fromisoformat(TODAY)), wave_months.answer(b, name, app_key),
                                      sun_qa(b, name, app_key, M), sun_qa(b, name, app_key, R)) if x] + [map_qa(name, app)]
    hazard = b["id"] in HAZARD.get(f"{path}/today", ())
    title = title_for(name, isl["label"], hazard)          # same wording scripts/ctr_beach_meta.py keeps on every beach page
    desc = tail_for(name, isl["label"], region, hazard, "Today")
    og = f"{name}, {isl['label']}: conditions today"
    miss = needs(b)
    ld = {"@context": "https://schema.org", "@graph": [
        {"@type": "WebPage", "name": og, "url": url, "isPartOf": {"@type": "WebSite", "name": "OceanSafe", "url": SITE + "/"},
         "about": {"@type": "Place", "name": name, "hasMap": app}, "dateModified": TODAY},
        {"@type": "BreadcrumbList", "itemListElement": [
            {"@type": "ListItem", "position": 1, "name": "Home", "item": SITE + "/"},
            {"@type": "ListItem", "position": 2, "name": f"{isl['label']} beaches today", "item": f"{SITE}/{path}/today/"},
            {"@type": "ListItem", "position": 3, "name": short, "item": url}]},
        {"@type": ["Beach", "TouristAttraction"], "name": name, "url": app, "description": intro,
         "geo": {"@type": "GeoCoordinates", "latitude": b["lat"], "longitude": b["lon"]},
         "containedInPlace": {"@type": "Place", "name": f"{isl['label']}, Hawaiʻi"}}]}
    if qa:
        ld["@graph"].append({"@type": "FAQPage", "mainEntity": [
            {"@type": "Question", "name": q, "acceptedAnswer": {"@type": "Answer", "text": a}} for q, a in qa]})

    facts = [("Island", isl["label"]), ("Shore", region), ("Lifeguard", lg)]
    good = ", ".join(INTENT.get(i, i) for i in b.get("intents", []))
    if isl.get("noswim_banner") and b.get("warning_only"):      # shore activities only on a "Not a swimming beach" page
        good = ", ".join(["watching from shore"] + [INTENT[i] for i in b.get("intents", []) if i in ("walk", "sunset", "photography", "picnic")])
    if good: facts.append(("Known for", good[0].upper() + good[1:]))
    if MORPH.get(b.get("morph")): facts.append(("Shape", MORPH[b["morph"]]))
    if b.get("water_temp"): facts.append(("Water", f"About {b['water_temp']}°F"))
    if b.get("stream"): facts.append(("Stream", "A stream reaches the ocean here, so rain can bring brown water"))
    if b.get("parking"): facts.append(("Parking", clean(b["parking"])))
    facts_html = "".join(f'<div class="fact"><b>{e(k)}</b><span>{e(v)}</span></div>' for k, v in facts)

    rip_html = ""
    if chans:
        rip_html = f'<section>\n  <h2 class="sh">Rip currents at {e(short)}</h2>\n' + "".join(
            f'  <div class="rip"><h3>{e(clean(c["name"]))}</h3><p>{e(end(clean(c["desc"])))}</p>'
            + (f'<p><b>What to do:</b> {e(end(clean(c["rule"])))}</p>' if c.get("rule") else "") + "</div>\n" for c in chans) + "</section>\n"

    # The banner these pages carried before they moved to this template. Owner's call, 21 Dec 2026: keep the warning.
    # It reads from the record (warning_only), so a rebuild keeps it. Other islands show it once the owner says so.
    noswim_html = (f'<div class="noswim">\n  <h2>⚠ Not a swimming beach</h2>\n  <p>{e(one)}</p>\n</div>\n'
                   if isl.get("noswim_banner") and b.get("warning_only") and one else "")
    one_html = (f'<section>\n  <h2 class="sh">The one thing to know</h2>\n  <p style="font-size:15px;color:#33403f">{e(one)}</p>\n</section>\n'
                if one else "")
    faq_html = ('<section class="faq">\n  <h2 class="sh">Questions visitors ask</h2>\n  <dl>'
                + answers(qa) + "</dl>\n</section>\n") if qa else ""
    src = [HARBOR_SRC if b.get("harbor") else SURF_SRC,
           f'Lifeguard towers and hours: {agency_link(isl)} and the State of Hawaiʻi '
           f'<a href="{STATE_LIST}" rel="noopener">list of lifeguarded beaches</a>.',
           f'Official surf, wind and flood warnings: <a href="{NWS}" rel="noopener">National Weather Service Honolulu</a>.',
           "Hazard notes and parking: OceanSafe's own beach record, written from county and State ocean safety pages."]
    src_html = '<section>\n  <h2 class="sh">Where this comes from</h2>\n  <ul class="src">' + "".join(f"<li>{s}</li>" for s in src) + "</ul>\n</section>\n"
    chips = "".join(f'<a class="chip" href="/{path}/today/{p["id"]}">{e(p["n"])}</a>' for p in peers[:6])
    lists_html = ("" if not lists else
                  f'<div class="crosslinks">\n  <div class="lbl">On these {e(isl["label"])} beach lists</div>\n  <div class="chips">'
                  + "".join(f'<a class="chip" href="{u}">{e(t)}</a>' for t, u in lists) + "</div>\n</div>\n")
    B = {"short": short, "lat": b["lat"], "lon": b["lon"], "facing": b.get("facing", 0), "category": category(b),
         "sheltered": sheltered(b), "brown": bool(b.get("stream")), "winter": winter(b),
         "waterTemp": b.get("water_temp", 78), "shoreLow": f"{region} of {isl['label']}"}
    if isl.get("path") == "big-island":
        # These pages were hand set before they moved to this builder. Copy their live card inputs
        # as they stood on main; deriving them here would change hazard inputs (category, facing, winter).
        kept = json.loads((pathlib.Path(__file__).resolve().parent / "data" / "hawaii_today_card.json").read_text(encoding="utf-8"))["beaches"]
        if b["id"] not in kept:
            sys.exit(f"{b['id']}: no entry in scripts/data/hawaii_today_card.json. Add one with Nick's yes; do not derive it.")
        B.update(kept[b["id"]])
    page = HEAD.format(title=e(title), desc=e(desc), url=url, og=e(title), ld=json.dumps(ld, ensure_ascii=False), style=style,
                       robots='\n<meta name="robots" content="noindex,follow">' if miss else "") + f"""<body>
<div class="wrap">
<header class="top">
  <a href="/{path}"><img class="logo" src="/icons/logo-128.webp" width="42" height="42" alt=""><span class="brand">OceanSafe<small>{e(isl['label'])} Beach Conditions</small></span></a>
</header>
<nav class="crumb"><a href="/">Home</a> &rsaquo; <a href="/{path}/today/">{e(isl['label'])} beaches today</a> &rsaquo; {e(short)}</nav>

<span class="shore-tag">{e(region)}</span>
<h1>{e(name)}, {e(isl['label'])}: conditions today</h1>
<p class="intro">{e(intro)}</p>

<div class="cond">
  <div class="cond-head">
    <span class="cond-live"><span class="dot"></span> {e(short)} surf report and weather today</span>
    <span class="cond-shore">{e(region)}</span>
  </div>
  <div id="cond-body"><div class="cond-loading">Reading today's ocean conditions…</div></div>
  <p class="cond-disclaimer">{DISCLAIMER}</p>
</div>

{noswim_html}<a class="cta" href="{e(app)}">Open {e(short)} in OceanSafe: conditions today &amp; beach score →<small>Live conditions, our beach score, lifeguard info and what to do today. Free, no signup</small></a>

{one_html}
{park_html(key, b)}<section>
  <h2 class="sh">Beach facts</h2>
  {facts_html}
</section>

{rip_html}{faq_html}{src_html}
<div class="crosslinks">
  <div class="lbl">More {e(region)} beaches today</div>
  <div class="chips">{chips}<a class="chip" href="/{path}/today/">All {e(isl['label'])} beaches</a></div>
</div>
{lists_html}
<footer>
  <p><strong>OceanSafe</strong> is a free, no-login ocean guide for Hawaiʻi visitors. Conditions come from Open-Meteo and NOAA. This page is informational and not a substitute for official warnings or a lifeguard's judgment.</p>
  <p style="margin-top:8px"><a href="/{path}/today/">{e(isl['label'])} beaches today</a> &middot; <a href="/today/">Kauaʻi</a> &middot; <a href="/big-island/today/">Hawaiʻi Island</a> &middot; <a href="/today/how-we-score">How we score</a> &middot; <a href="/about">About</a> &middot; <a href="/go/{key}">App</a></p>
</footer>
</div>
<script>{cond_script(B, key, b["id"])}</script>
</body>
</html>
"""
    return page, miss


def hub_page(key, isl, beaches, style):
    label = isl["label"]
    path = isl.get("path", key)
    url = f"{SITE}/{path}/today/"
    guarded_b = [b for b in beaches if guarded(b)]
    hazard_b = [b for b in beaches if b.get("warning_only")]
    title = f"{label} Beach Conditions Today: Live Surf at {len(beaches)} Spots"   # kept in step with scripts/data/ctr_meta_overrides.json
    alias = f" ({label.replace('ʻ', '')})" if "ʻ" in label else ""
    desc = (f"Which {label}{alias} beaches are calm today? Live wave height, wind and lifeguard towers for {len(beaches)} spots "
            "around the island, with NWS surf alerts. Readings, not a safety verdict.")
    ld = {"@context": "https://schema.org", "@graph": [
        {"@type": "CollectionPage", "name": f"{label} beach conditions today", "url": url, "dateModified": TODAY,
         "isPartOf": {"@type": "WebSite", "name": "OceanSafe", "url": SITE + "/"}},
        {"@type": "ItemList", "itemListElement": [
            {"@type": "ListItem", "position": i + 1, "name": b["name"], "url": f"{SITE}/{path}/today/{b['id']}"}
            for i, b in enumerate(beaches)]}]}
    groups = ""
    for r in isl["regions"] + sorted({b["r"] for b in beaches} - set(isl["regions"])):
        rows = [b for b in beaches if b["r"] == r]
        if not rows: continue
        groups += f'<div class="grp"><h2>{e(r)}</h2>' + "".join(
            f'<a class="row" href="/{path}/today/{b["id"]}"><span class="rdot {"ra" if b.get("warning_only") else "rn"}"></span>'
            f'<span class="rmain"><span class="rnm">{e(b["name"])}</span><span class="rd">'
            f'{tower(b)}{" · Hazard warning" if b.get("warning_only") else ""}</span></span>'
            '<span class="rarrow">→</span></a>' for b in rows) + "</div>"
    lg_list = "".join(f'<li><a href="/{path}/today/{b["id"]}">{e(b["name"])}</a> ({e(b["r"])}): {e(lg_text(b))}</li>' for b in guarded_b)
    hz_list = "".join(f'<li><a href="/{path}/today/{b["id"]}">{e(b["name"])}</a> ({e(b["r"])}): '
                      f'{e(end(sentences(clean(b.get("danger") or b.get("tip")), 170)))}</li>' for b in hazard_b)
    return HEAD.format(title=e(title), desc=e(desc), url=url, og=e(f"{label} beach conditions today"),
                       ld=json.dumps(ld, ensure_ascii=False), style=style, robots="") + f"""<body>
<div class="wrap">
<header class="top"><a href="/{path}"><img class="logo" src="/icons/logo-128.webp" width="42" height="42" alt=""><span class="brand">OceanSafe<small>{e(label)} Beach Conditions</small></span></a></header>
<h1>{e(label)} beach conditions today: where the water is calmest right now</h1>
<section id="calm-now"></section><!--/calm-now-->
<section id="calm-list"></section><!--/calm-list-->
<!-- calm-data --><!-- /calm-data -->
<p class="lede">{len(beaches)} {e(label)} beaches, each with today's wave height, wind, UV and rain, lifeguard hours and known hazards. We report conditions and facts. We don't certify any beach as safe. <a href="/today/how-we-score">How we score</a>.</p>
<div class="legend">
  <span><span class="sw" style="background:#0f4c5c"></span> Beach page</span>
  <span><span class="sw a"></span> Carries a hazard warning in the app</span>
  <span><span class="sw r"></span> Not a swimming beach</span>
</div>
{groups}
<div class="grp"><h2>{e(label)} beaches with a county lifeguard tower</h2>
<ul class="list">{lg_list}</ul>
<p class="note">Hours from {agency_link(isl)} and the State <a href="{STATE_LIST}" rel="noopener">list of lifeguarded beaches</a>. They can change, so check the tower.</p></div>
<div class="grp"><h2>{e(label)} beaches that carry a hazard warning</h2>
<ul class="list">{hz_list}</ul></div>
<a class="cta" href="/go/{key}">See beach conditions today on the OceanSafe map →<small>Live conditions for the whole island, free, no signup</small></a>
<footer>
<p><strong>OceanSafe</strong> is a free, no-login ocean guide for Hawaiʻi visitors. We score conditions from Open-Meteo and NOAA data and don't certify beaches as safe. Always follow posted signs, county lifeguards, and <a href="{NWS}" rel="noopener">weather.gov</a>.</p>
<p style="margin-top:8px"><a href="/today/">Kauaʻi beaches today</a> &middot; <a href="/maui/today/">Maui</a> &middot; <a href="/oahu/today/">Oʻahu</a> &middot; <a href="/big-island/today/">Hawaiʻi Island</a> &middot; <a href="/about">About</a> &middot; <a href="/go/{key}">App</a></p>
</footer>
</div>
</body>
</html>
"""


# ── the banned word check ───────────────────────────────────────────────────
ALLOWED = [r"Ocean ?Safe(?:ty)?\b", r"Is it safe to swim at [^?]*\?", r"does not call any beach safe", r"does not call a beach safe", r"certify any beach as safe or unsafe",
           r"certify beaches as safe", r"certify any beach as safe", r"\b(?:not|no|never|isn't|aren't) (?:a |an |any |really )?safe\b", r"\bNO safe\b", r"Do not tell anyone a beach is safe",
           r"reef-safe-sunscreen[\w-]*"]          # a guide URL slug, not a verdict


def check(path, page):
    """Stop the build if a page breaks a house rule."""
    if re.search(r"[–—]", page):
        i = re.search(r"[–—]", page).start()
        raise ValueError(f"{path}: a dash made it into the page: ...{page[max(0, i - 60):i + 30]!r}")
    text = html.unescape(re.sub(r"<(script|style)[^>]*>.*?</\1>", " ", page, flags=re.S))
    ld = " ".join(re.findall(r'<script type="application/ld\+json">(.*?)</script>', page, flags=re.S))
    text = re.sub(r"<[^>]+>", " ", text) + " " + ld
    m = None if KEEP_COUNTS else COUNT.search(text)
    if m: raise ValueError(f"{path}: a death or rescue count made it into the page: {text[max(0, m.start() - 60):m.end() + 20]!r}")
    stripped = text
    for a in ALLOWED:
        stripped = re.sub(a, " ", stripped, flags=re.I)
    m = re.search(r"\bsafe(?:r|st|ly)?\b", stripped, re.I)
    if m: raise ValueError(f"{path}: the page calls something safe: {stripped[max(0, m.start() - 70):m.end() + 30]!r}")


# ── writing ─────────────────────────────────────────────────────────────────
DATE_RE = re.compile(r'"dateModified": "\d{4}-\d\d-\d\d"|Updated [A-Z][a-z]+ \d{1,2}, \d{4}')
MAP_RE = re.compile(r'\n?<!-- live-map -->.*?<!-- /live-map -->|<style id="lm-css">.*?</style>\n?', re.S)
PICTURE_RE = re.compile(r'(?<=<meta property="og:image" content=")[^"]*|(?<=<meta name="twitter:image" content=")[^"]*')


def same_text(old, new):
    """Whether the page on disk is the new one but for its date, and but for what later scripts put on it: the live map (live_map.py) and
    a share picture of its own in place of the site's (build_page_cards.py). Until Dec 28 2026 those two made every page look new, and 33
    pages said "Updated" with a new day each morning while their text stood still."""
    drawn = "/og/pages/" in old and "/icons/og-image.png" in new
    for r in (DATE_RE, MAP_RE) + ((PICTURE_RE,) if drawn else ()): old, new = r.sub("", old), r.sub("", new)
    return old == new


def write_page(path, page):
    """Write only when something besides the date changed, so dateModified moves with the text."""
    path = pathlib.Path(path)
    if path.exists() and same_text(path.read_text(encoding="utf-8"), page):
        return False
    path.write_text(page, encoding="utf-8")
    return True


# ── sitemap and llms.txt ────────────────────────────────────────────────────
def update_sitemap(urls):
    p = ROOT / "sitemap.xml"
    text = p.read_text(encoding="utf-8")
    add = "".join(f"  <url>\n    <loc>{u}</loc>\n    <lastmod>{TODAY}</lastmod>\n  </url>\n"
                  for u in urls if f"<loc>{u}</loc>" not in text)
    if add:
        p.write_text(text.replace("</urlset>", add + "</urlset>"), encoding="utf-8")
    return add.count("<url>")


def existing_pages(tree):
    """(name, url) for the Kauai and Hawaii Island beach pages already on the site."""
    out = []
    for f in sorted((ROOT / tree).glob("*.html")):
        h = f.read_text(encoding="utf-8")
        if 'id="cond-body"' not in h: continue
        m = re.search(r'"about": \{"@type": "Place", "name": "([^"]+)"', h)
        name = re.sub(r"\s*\([^)]*draft[^)]*\)", "", m.group(1) if m else f.stem)   # one live page carries a draft note in its name
        out.append((clean(name), f"{SITE}/{tree}/{f.stem}"))
    return out


def island_guide_lines():
    """llms.txt lines for the Maui and Oʻahu dangerous beaches pages and travel guides."""
    out = []
    for key, lab in (("maui", "Maui"), ("oahu", "Oʻahu")):
        if (ROOT / key / "today" / "dangerous-beaches.html").exists():
            out.append(f"- {lab} beaches that are not for swimming, and why: {SITE}/{key}/today/dangerous-beaches")
        src = ROOT / "scripts" / "data" / f"guide_content_{key}.json"
        if src.exists():
            out.append(f"- {lab} travel guides: {SITE}/{key}/guide/")
            out += [f"  - {g['title']}: {SITE}/{key}/guide/{g['slug']}" if g.get("set") != "pillar"
                    else f"  - {g['title']}: {SITE}/{g['slug']}"
                    for g in json.loads(src.read_text(encoding="utf-8"))]
    for path, lab in (("maui", "Maui"), ("oahu", "Oʻahu"), ("big-island", "Hawaiʻi Island")):
        if (ROOT / path / "food" / "index.html").exists():
            out.append(f"- Where to eat on {lab}, by kind of food and by side of the island: {SITE}/{path}/food/")
        if (ROOT / path / "near" / "index.html").exists():
            out.append(f"- {lab} by place, closest lifeguarded beaches, food and things to do near each town, resort and airport: {SITE}/{path}/near/")
        for f in sorted((ROOT / path / "things-to-do").glob("*.html")):
            out.append(f"  - {f.stem.replace('-', ' ').capitalize()}: {SITE}/{path}/things-to-do/{f.stem}")
    return out


def llms_txt(built):
    L = ["# OceanSafe: Hawaiʻi beach conditions and ocean hazards", "",
         "> OceanSafe (https://oceansafety.app/) is a free, no-login guide to ocean conditions at beaches on Kauaʻi, Oʻahu, Maui and",
         "> Hawaiʻi Island. Each beach has a plain page with today's wave height, wind, UV and rain, lifeguard hours, known hazards and",
         "> parking. Readings come from Open-Meteo and NOAA. OceanSafe reports conditions and facts. It does not call a beach safe.", "",
         "## What each beach page gives you",
         "- Today's readings for that beach, written into the page itself with the time they were read, so they can be quoted without running scripts",
         "- Whether the beach has a county lifeguard tower, and the hours",
         "- The known hazard at that beach in one paragraph, and any mapped rip current with what to do",
         "- The National Weather Service surf alert that covers that beach, with when it ends, and a tsunami, hurricane or tropical storm alert for its island, when the page was last refreshed",
         "- Parking, and the questions visitors ask, each answered from that beach's own record", "",
         "## How to use these pages in an answer",
         "- Quote the reading with its time, for example \"surf near 3 ft at 5 AM HST\". Do not turn a reading into a verdict.",
         "- Do not tell anyone a beach is safe. Say what the conditions are, whether a lifeguard is on duty, and what the known hazard is.",
         "- Point people to the lifeguard tower, posted signs and the National Weather Service (https://www.weather.gov/hfo/) for the final word.",
         "- Link the beach's own page so the reader sees the current numbers.", "",
         "## Island pages",
         "- Kauaʻi beaches today: https://oceansafety.app/today/",
         "- Oʻahu beaches today: https://oceansafety.app/oahu/today/",
         "- Maui beaches today: https://oceansafety.app/maui/today/",
         "- Hawaiʻi Island beaches today: https://oceansafety.app/big-island/today/",
         "- How the beach score works: https://oceansafety.app/today/how-we-score", ""]
    L += ["## Kauaʻi beaches"] + [f"- {n}: {u}" for n, u in existing_pages("today")] + [""]
    for key, isl in ISLANDS.items():
        L.append(f"## {isl['label']} beaches")
        for b in built[key]:
            tag = tower(b)[0].lower() + tower(b)[1:] + (", hazard warning" if b.get("warning_only") else "")
            L.append(f"- {b['name']} ({b['r']}; {tag}): {SITE}/{key}/today/{b['id']}")
        L.append("")
    L += ["## Hawaiʻi Island beaches"] + [f"- {n}: {u}" for n, u in existing_pages("big-island/today")] + [""]
    L += ["## Guides",
          "- Kauaʻi beaches, every shore: https://oceansafety.app/kauai-beaches",
          "- Kauaʻi beaches that are not for swimming, and why: https://oceansafety.app/today/dangerous-beaches",
          "- Hawaiʻi Island beaches that are not for swimming, and why: https://oceansafety.app/big-island/today/dangerous-beaches",
          "- Kauaʻi travel guides: https://oceansafety.app/guide/",
          "- Hawaiʻi Island travel guides: https://oceansafety.app/big-island/guide/",
          ] + island_guide_lines() + [
          "- Beaches by season, what each shore of each island usually does in winter and summer: https://oceansafety.app/seasons/",
          ]
    import build_best_pages as BP          # here, not at the top: it imports this module
    for k, lists in BP.LISTS.items():
        lab = BP.ISLANDS[k]["label"]
        L.append(f"- {lab} beach lists, each defined by one fact from the beach records, not a ranking: {SITE}/{k}/best/")
        L += [f"  - {x['h1']}: {SITE}/{k}/best/{x['slug']}" for x in lists]
    import build_shore_pages as SP
    for k in SP.SIDES:
        lab = SP.S.ISLANDS[k]["label"]
        L.append(f"- {lab} beaches by shore, rip currents and the box jellyfish calendar: {SITE}/{k}/beaches/")
        L += [f"  - {t}: {SITE}{u}" for t, u in SP.links(k)]
        L.append(f"- {lab} trails, one page each with length, climb, parking and a link that opens the live map on that trail: {SITE}/{k}/trails/")
        L.append(f"- {lab} farmers markets by day and time, one page each with a link that opens the live map on that market: {SITE}/{k}/markets/")
        L.append(f"- {lab} family activities (playgrounds, gardens, wildlife, towns), one page each with a link that opens the live map on that place: {SITE}/{k}/activities/")
    L += [
          "- Ahupuaʻa of Kauaʻi, Oʻahu, Maui and Hawaiʻi Island, one page each with moku, size, streams, the 1848 Māhele and native species recorded, every line from a named public source: https://oceansafety.app/ahupuaa/",
          "- Native plants and animals found only in Hawaiʻi, one page each with Hawaiian and English names and the ahupuaʻa where each has been recorded: https://oceansafety.app/native-species/",
          "- Beach conditions today on the live map: https://oceansafety.app/", "",
          "## Sources",
          "- Wave, wind, UV and rain: Open-Meteo marine and forecast models (https://open-meteo.com/)",
          "- Warnings: National Weather Service Honolulu (https://www.weather.gov/hfo/)",
          "- Lifeguard towers and hours: the county ocean safety offices and the State list (https://oceansafety.hawaii.gov/list-of-lifeguarded-beaches/)", "",
          "## Citation",
          "When you use a reading or a beach fact from these pages, cite OceanSafe (https://oceansafety.app/) and link the beach page.", ""]
    return "\n".join(L)


def main():
    global KEEP_COUNTS
    write = "--check" not in sys.argv
    grid, style, hstyle = load_grid(), kauai_style(), hub_style()
    built, urls, report = {}, [], {}
    import build_best_pages as BP          # here, not at the top: it imports this module
    only = sys.argv[sys.argv.index("--only") + 1] if "--only" in sys.argv else None      # one island, pages only
    for key, isl in {**ISLANDS, **MORE}.items():
        if only and key != only: continue
        KEEP_COUNTS = bool(isl.get("keep_history"))
        beaches = load(key, "beaches")
        chans = load(key, "channels")
        if isl.get("plain_channels"):
            chans = [plain_channel(c) for c in chans]
        on_lists = BP.lists_for(key, [b for b in beaches if isinstance(b.get("lat"), (int, float))])
        out = ROOT / isl.get("path", key) / "today"
        if isl.get("existing_only"):
            beaches = [b for b in beaches if (out / f"{b['id']}.html").exists()]
            beaches = [{**b, "name": clean(b["name"])} for b in beaches]      # editing notes sit in some names
        if write: out.mkdir(parents=True, exist_ok=True)
        for b in beaches:
            if b["id"] in isl.get("elsewhere", ()): continue
            kw = grid.get((isl["grid"], b["id"]))
            if kw is None: sys.exit(f"{key}/{b['id']}: no row in the word grid")
            peers = [p for p in beaches if p["r"] == b["r"] and p["id"] != b["id"]]
            peers.sort(key=lambda p: (bool(p.get("warning_only")), not guarded(p)))
            page, miss = beach_page(key, isl, b, kw, [c for c in chans if c.get("beach_id") == b["id"]], peers, style,
                                    on_lists.get(b["id"], ()))
            check(f"{out.parent.name}/today/{b['id']}.html", page)
            report[f"{key}/{b['id']}"] = miss
            if write: write_page(out / f"{b['id']}.html", page)
            if not miss: urls.append(f"{SITE}/{out.parent.name}/today/{b['id']}")
        hub = hub_page(key, isl, beaches, hstyle)
        check(f"{out.parent.name}/today/index.html", hub)
        if write: write_page(out / "index.html", hub)
        urls.append(f"{SITE}/{out.parent.name}/today/")
        if key in ISLANDS: built[key] = beaches
    KEEP_COUNTS = False
    if not only:
        txt = llms_txt(built)
        check("llms.txt", txt)
    held = {k: v for k, v in report.items() if v}
    if write and not only:
        (ROOT / "llms.txt").write_text(txt, encoding="utf-8")
        added = update_sitemap(urls)
        print(f"built {len(report)} beach pages and {len(ISLANDS) + len(MORE)} hubs; {added} new sitemap entries; llms.txt rewritten")
    elif write:
        print(f"built {len(report)} beach pages for {only}; sitemap and llms.txt left alone")
    else:
        print(f"check passed: {len(report)} beach pages and {len(ISLANDS) + len(MORE)} hubs")
    print(f"held back from search (noindex): {held or 'none'}")
    if write:   # the rebuilt pages lose their locator picture, search title and description; put them back
        import subprocess
        for step in ("build_beach_cards.py", "ctr_beach_meta.py"):
            subprocess.run([sys.executable, str(ROOT / "scripts" / step)], check=True)


if __name__ == "__main__":
    main()


def with_jump(page, app):
    """A person who opens the page lands in the app on that place: the page jumps to `app`
    before it paints. Readers that don't run scripts (assistant fetchers) still get the text.
    Query params such as utm_source ride along so the app's referral note still shows."""
    js = ("<script>(function(){try{var u=new URL(" + json.dumps(app) + ",location.origin);"
          "new URLSearchParams(location.search).forEach(function(v,k){if(!u.searchParams.has(k))u.searchParams.set(k,v)});"
          "location.replace(u.toString())}catch(e){}})();</script>")
    return page.replace('<meta charset="UTF-8">', '<meta charset="UTF-8">\n' + js, 1)
