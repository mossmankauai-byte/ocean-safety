#!/usr/bin/env python3
"""Compare pages: two beaches side by side, at /compare/<a>-vs-<b>, plus a hub at /compare/.

Why these pages exist: people search "poipu beach vs hanalei bay" and "hanauma bay
vs sharks cove" before a trip. Each page answers with facts from the two beaches'
own records, the State's season line for each shore, and a link to today's page
for each beach.

How a page is made
  * A pair is listed in PAIRS only when people type it (Google suggest, read
    2026-12-01) and both beaches already have a page on this site. No page is
    made for every possible pair.
  * Reef, entry, stream, facing and tags come from the two beach records. The
    lifeguard, hazard and parking lines are written by hand in BEACH below, from
    the record and the official source, because record text is note shorthand
    that leads with praise. Where BEACH differs from the record (see FIXES in
    the comments) the record is the one that is out of date.
  * The season line for each shore is quoted from the State of Hawaii surf
    seasons page, and advisory sizes from the National Weather Service Honolulu
    table (both via the season builder).
  * The "Pick A when" and "Pick B when" lines are written by hand for each pair.
    They never say a beach is calm today.
  * Today's readings are not written here. scripts/prerender_conditions.py fills
    the #cmp-readings block each morning with the same dated readings it writes
    into the two beach pages, and empties it if either reading is missing.
  * No rip score, no shape label and no scoring method on these pages.
  * The same banned word check as the beach pages runs on every page.

It also adds a small "Compare" link block to the beach pages and island hubs that
take part (between <!--cmp--> markers, safe to run again). Run it after
build_today_pages.py, which rewrites the Maui and Oahu pages.

Usage:
    python3 scripts/build_compare_pages.py            # write pages, links, sitemap, llms.txt line
    python3 scripts/build_compare_pages.py --check    # build in memory, write nothing
"""
import collections
import datetime
import json
import math
import pathlib
import re
import sys

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
import build_today_pages as T   # noqa: E402
import build_season_pages as S  # noqa: E402

ROOT, SITE, TODAY, e = T.ROOT, T.SITE, T.TODAY, T.e
PUBLISHED = "2026-12-01"    # first published. Never changes.
REVIEWED = "2026-12-01"     # the facts were last read against their sources. Change by hand when that is done again.
BYLINE = "Ocean Safe"
YEAR = REVIEWED[:4]
ISLANDS = S.ISLANDS
UNCHECKED = {"oahu": "Oʻahu", "maui": "Maui", "big-island": "Hawaiʻi Island"}   # records not yet checked in person
COMPASS = ["north", "northeast", "east", "southeast", "south", "southwest", "west", "northwest"]
LLMS_LINE = ("- Beach vs beach, two beaches side by side with lifeguards, hazards, parking and links to today's readings: "
             "https://oceansafety.app/compare/")
REGION = {"North Shore": "on the North Shore", "South Shore": "on the South Shore", "Windward": "on the windward side",
          "West Maui": "in West Maui", "South Maui": "in South Maui", "Kohala": "on the Kohala coast", "Kona": "on the Kona coast"}

# What each page says about a beach, written by hand from the record and the official source.
#   tower: "yes" a lifeguard tower the State list, the City or a county release states plainly, "unconfirmed", or "no"
#   lg: the lifeguard line.  haz: the hazard line, instruction first. None = the record has no hazard note.
#   park: the parking line.  shore / at: used only where the record is known to be off (see FIXES).
# FIXES the records still need (app data, owner's call):
#   poipu lg_hours says 9am to 5:30pm; the State list shows 8am to 6pm. anini says 9am to 5:30pm and is not on the State
#   list; the County's release of 2026-10-15 gives 8am to 6pm at the new tower.
#   kapalua_bay parking says free; the lot is reported to charge visitors. kaunaoa pass count and fee need a call to the hotel.
#   napili_bay and kailua_beach_park coordinates sit about a mile off the beach.
#   wailea (facing 245, South Maui) is bucketed as a west shore by build_season_pages.shore().
#   hanauma_bay parking says a reservation is required; the City says recommended, with walk in tickets.
#   kaunaoa parking says free; kua_bay parking has no fee note. tunnels parking names the wrong lot.
BEACH = {
    ("kauai", "poipu"): dict(tower="yes", lg="County lifeguards daily. The State list shows 8am to 6pm.", haz="Summer south swells bring surf and stronger currents. The State's summer line for south facing shores reads \"Large swells can arrive frequently.\" Swim between the lifeguard towers, follow the flags and ask the guards where to get in.",
        park="Free lot next to the beach. Busy on weekends, so arrive early."),
    ("kauai", "hanalei"): dict(tower="yes", lg="County lifeguards daily. The State list shows 8am to 6pm.",
        haz="Winter north swell brings big surf and a strong current at the river mouth, and people have drowned here. The bay is open to the north with no reef in front, and the river turns the water brown after rain. Swim near a tower and follow the flags.",
        park="County lots off Weke Road at Black Pot Beach by the pier, at Hanalei Pavilion and at Waiʻoli Beach Park. The State list puts the lifeguard towers at the Pavilion and at Pine Trees, which is Waiʻoli Beach Park. The Black Pot lot is at the river end of the bay and fills by 8am on weekends."),
    ("kauai", "tunnels"): dict(tower="no", lg="No lifeguard. The nearest county tower is at Hāʻena Beach Park.",
        haz="No lifeguard. Winter swell turns the reef channels into strong exit currents, and people have drowned here. Flat summer days only. In winter, or in a north swell at other times, watch from shore.",
        park="Almost no public parking at the beach. Park at the county lot at Hāʻena Beach Park, which fills early, and walk east along the sand. Obey the no parking signs on Kūhiō Highway."),
    ("kauai", "anini"): dict(vg="has a county lifeguard tower installed in October 2026", tower="yes", lg="County lifeguards daily, 8am to 6pm, at a tower the County installed in October 2026. The State list does not show it yet, so check that it is staffed when you arrive.",
        haz="The back channel through the reef is known for strong currents, which get stronger when surf is up, and people have drowned here. Stay inside the reef and away from the channel, swim near the lifeguard tower and ask the guards about the day's currents before you get in.",
        park="Small lot off ʻAnini Road. It fills fast on weekends, so arrive before 8am."),
    ("oahu", "hanauma_bay"): dict(tower="yes", lg="City lifeguards on the beach while the preserve is open. Open Wednesday to Sunday, entry 6:45am to 1:30pm. The beach is cleared at 3:30pm and everyone is out by 4pm. Closed Monday and Tuesday, Christmas Day and New Year's Day. The City also closes it at times for repairs and high surf, so check the City's Hanauma Bay page the day before.",
        haz="The City calls snorkeling one of the most dangerous things visitors do here, and says many drownings and near drownings at Hanauma happen in shallow water close to shore. Strong rip currents run through the reef channels and out the mouth of the bay. Stay inside the inner reef flat, never swim out over or past the reef, snorkel with a buddy, and stay in the areas the lifeguards flag. The State says to avoid Witches' Brew and the Toilet Bowl.",
        park="Paid lot at the preserve, first come first served. A booking does not hold a parking stall. Visitors from out of state pay an entry fee. The City recommends booking online and holds a limited number of walk in tickets."),
    ("oahu", "sharks_cove"): dict(entry="Lava rock", tower="yes", vg="has a City lifeguard tower that opened in 2026",
        lg="Honolulu Ocean Safety opened Tower 28 at Kapoʻo (Shark's Cove) in March 2026. City towers usually run 8am to 6:30pm. Check that it is staffed when you arrive.",
        haz="Flat, calm summer mornings only. The entry is sharp lava rock, and in a winter swell waves wash people onto the rocks. Never get in when waves of any size are breaking. In winter stay out of the water and well back from the wet rocks and tide pools.",
        park="Small lots inside Pūpūkea Beach Park, on the ocean side of Kamehameha Highway. Busy by mid morning in summer."),
    ("oahu", "three_tables"): dict(tower="no", vg="has no lifeguard tower",
        lg="No tower here. The nearest is Tower 28 at Sharks Cove, about a third of a mile away. Coverage is not guaranteed at this spot.",
        haz="Flat, calm summer conditions only, roughly May through September. North swells can arrive by October, and through April they push large surf onto this shore. Rock and reef start close to the sand. If white water is breaking on the outer reef, stay out of the water.",
        park="The same Pūpūkea Beach Park lots as Sharks Cove, a short walk along the shore."),
    ("oahu", "lanikai"): dict(tower="no", lg="No lifeguard. The nearest City towers are at Kailua Beach Park, around the point and out of sight of Lanikai.",
        haz="No lifeguard. The water out toward the Mokulua islands has strong currents that flip kayaks and tire swimmers. Stay in the shallows. Do not paddle, swim or kayak to the islands without a life vest, strong open water ability and settled conditions.",
        park="No lot. Street parking only, on narrow residential streets. On Christmas, New Year and other holiday weekends the City has banned street parking here from 10am to 3pm. Read the posted signs: tow zones are enforced. Walk in on the marked public access paths."),
    ("oahu", "kailua_beach_park"): dict(tower="yes", at=(21.3966, -157.7259), lg="City lifeguards daily, usually 8am to 6:30pm.",
        haz="Trade wind chop and a corner rip near the canal mouth pick up on windy afternoons. Swim near a tower and do not swim alone.",
        park="Large lot at the park. It fills by mid morning on weekends."),
    ("maui", "kapalua_bay"): dict(tower="no", lg="No lifeguard. The nearest county tower is at D.T. Fleming Beach Park.",
        haz="No lifeguard. A swell can wrap straight into the cove, and when it does the water turns dangerous fast. People have drowned here. If surf is breaking at the points or the water looks pushy, stay out, and never snorkel alone.",
        park="Small public lot off Lower Honoapiʻilani Road, with restrooms. Visitors from out of state may be charged for parking, so read the signs at the lot. It fills very early, so arrive before 9am."),
    ("maui", "napili_bay"): dict(tower="no", at=(20.9955, -156.6672), lg="No lifeguard. The nearest county tower is at D.T. Fleming Beach Park.",
        haz="No lifeguard. A swell can wrap in and build a sudden pounding shorebreak with a pull at the center of the bay. On a flat morning, enter near the rocky points and stay close to shore. If surf is breaking, stay out, and never go alone.",
        park="No dedicated lot. A few public access paths run between the condos off Nāpili Place and Hui Drive."),
    ("maui", "kaanapali"): dict(tower="no", lg="No county lifeguard on the resort beach. The nearest county tower is at Hanakaʻōʻō Park, at the far south end.",
        haz="No county lifeguard on the resort beach. Currents near the Black Rock point are strong and hard to see, and snorkelers have drowned here. Swim and snorkel near shore on calm days only, never alone. Surf and shorebreak build in winter.",
        park="A few small public beach access lots off Kāʻanapali Parkway, full by mid morning. The Whalers Village garage and the resort lots charge or validate."),
    ("maui", "wailea"): dict(tower="no", shore="south", lg="No lifeguard. The nearest county towers are at the Kamaʻole beach parks in Kīhei.",
        haz="No lifeguard. The water can look calm, but rip currents form here, including near the south point and on south swells, and people have drowned here. Get in only when it is flat, stay close to shore and never go alone. If a current takes you, do not fight it: float and signal for help.",
        park="Public lot off Wailea Alanui Drive between the Four Seasons and the Grand Wailea. It is limited, so go early."),
    ("maui", "honolua_bay"): dict(entry="Boulders", tower="no", lg="No lifeguard. The nearest county tower is at D.T. Fleming Beach Park.",
        haz="No lifeguard. From October through April this is a big wave surf break with strong currents, and swimmers stay out. The entry is over boulders. Snorkel here only on calm, flat summer days.",
        park="Roadside along Honoapiʻilani Highway near mile marker 32, then a 5 to 10 minute walk through forest. No facilities."),
    ("big-island", "hapuna"): dict(tower="yes", lg="County lifeguards, 9:30am to 4:45pm daily.",
        haz="The shorebreak here is steep and dumps onto shallow sand, and it causes neck and spine injuries. The State park page says waves over 3 feet are for experts and everyone else should stay out of the water and away from the shoreline. Never dive into the shorebreak or turn your back on the waves. Check the flags and ask the tower before going in.",
        park="State park lot off Highway 19. Entry and parking fees apply for visitors from out of state. It fills by mid morning in winter."),
    ("big-island", "kaunaoa"): dict(tower="no", lg="No lifeguard.",
        haz="No lifeguard. In winter, high surf brings a pounding shorebreak and strong rip currents with no one watching. Do not get in when surf is up.",
        park="Public access is through the Mauna Kea Beach Hotel gate, which is reported to hand out a limited number of public parking passes each day. Ask at the gate where public beach parking and the beach path are that day and what it costs. Arrive early: the passes run out."),
    ("big-island", "kua_bay"): dict(tower="unconfirmed", vg="has no confirmed lifeguard",
        lg="Not on the State's list of lifeguarded beaches. A tower has been reported here since 2019, but staffing is not confirmed. Treat this beach as unguarded.",
        haz="Heavy shorebreak that turns punishing in winter, with high surf and strong currents. In winter the sand strips away. Do not assume a lifeguard is on duty. Go in only on calm summer days.",
        park="Paved lot in the Maniniʻōwali section of Kekaha Kai State Park. The State lists entry and parking fees for visitors from out of state as of January 2026. Gate hours apply and the lot fills by mid morning."),
    ("big-island", "spencer"): dict(tower="yes", lg="County lifeguards, 9:30am to 4:45pm daily on the State list. Check that the tower is staffed when you arrive.", haz="The State says swells from the north can wrap around to create high surf on west facing shores. There is a reef offshore, and a reef does not make the water calm. Stay out when surf is up and ask the lifeguard before children get in. If no lifeguard is in the tower, treat the beach as unguarded.",
        park="County park lot off Highway 270 near Puʻukoholā Heiau, usually with space. Restrooms and showers."),
}

# official pages behind a hand written line, linked under "Where this comes from"
SRC = {
    ("kauai", "anini"): ("Kauaʻi County news release on the ʻAnini lifeguard tower", "https://content.govdelivery.com/accounts/HIKAUAICOUNTY/bulletins/42f5df0"),
    ("oahu", "hanauma_bay"): ("Hanauma Bay days, entry times, fees and booking: the City and County of Honolulu", "https://www.honolulu.gov/dpr/hanauma-bay-nature-preserve/"),
    ("big-island", "hapuna"): ("Hāpuna Beach State Recreation Area, Hawaiʻi State Parks", "https://dlnr.hawaii.gov/dsp/parks/hawaii/hapuna-beach-state-recreation-area/"),
    ("big-island", "kua_bay"): ("Kekaha Kai State Park, Hawaiʻi State Parks", "https://dlnr.hawaii.gov/dsp/parks/hawaii/kekaha-kai-kona-coast-state-park/"),
}
OAHU_TOWERS = "https://www.honolulu.gov/hosd/lifeguard-tower-locations/"

# island, beach id A, beach id B, the names as people type them, one sentence on what separates them, then the pick lines.
PAIRS = [
    dict(island="kauai", a="poipu", b="hanalei", qa="Poipu Beach", qb="Hanalei Bay",
         angle="They sit on opposite shores, so the State's usual season pattern for one is the reverse of the other.",
         pick_a=["It is November through April, when the north shore takes the big winter swells. Check today's page before you drive.",
                 "You want reef in front and a sand entry, with county lifeguard towers on the beach.",
                 "You hope to see Hawaiian monk seals on the sand. Stay at least 50 feet back, and 150 feet from a mother with a pup."],
         pick_b=["It is May through October, when the big north swells are less common. Check today's page before you drive.",
                 "You want a long crescent of sand for a walk and a sunset.",
                 "You will swim near a tower and follow the lifeguard flags. The bay is open to the north with no reef in front, and the river turns the water brown after rain."]),
    dict(island="kauai", a="hanalei", b="tunnels", qa="Hanalei Bay", qb="Tunnels Beach",
         angle="Hanalei is a long sand bay and Tunnels is a snorkel reef for flat summer days.",
         pick_a=["You want a county lifeguard tower.",
                 "It is not a winter north swell day, and you will swim near a tower and follow the flags. The bay is open to the north with no reef in front.",
                 "You can reach a Weke Road lot early. The towers are at the Pavilion and Pine Trees, and the Black Pot lot fills by 8am on weekends."],
         pick_b=["It is a flat summer day and you came for a snorkel reef, not a sand bay.",
                 "It is not winter. Winter swell turns the reef channels into strong exit currents, and there is no lifeguard.",
                 "You can park at Hāʻena Beach Park early and walk east along the sand."]),
    dict(island="kauai", a="anini", b="tunnels", qa="Anini Beach", qb="Tunnels",
         angle="Both are north shore reef beaches with channels known for strong currents, and the currents get stronger when surf is up.",
         pick_a=["You want a county lifeguard tower. This one was installed in October 2026, so check that it is staffed.",
                 "Surf is small, and you will stay inside the reef and well away from the channel. When surf is up the channel pulls hard, and people have drowned here.",
                 "You can arrive before 8am on a weekend. The lot is small."],
         pick_b=["It is a flat summer day and you want the outer reef more than a shallow lagoon.",
                 "You accept there is no lifeguard. In winter, or in a north swell at other times, the reef channels become strong exit currents, so watch from shore.",
                 "You want photographs with the mountains behind the reef."]),
    dict(island="oahu", a="hanauma_bay", b="sharks_cove", qa="Hanauma Bay", qb="Sharks Cove",
         angle="Hanauma is a managed preserve closed Monday and Tuesday, and Sharks Cove is a lava rock cove for flat summer days only.",
         pick_a=["It is winter, when the North Shore takes the big swells. The rip currents in the reef channels here run all year, and the City has closed the bay on high surf days.",
                 "You want a sand entry and lifeguards on duty, and you will stay inside the inner reef, close to a tower, with a buddy.",
                 "You can plan ahead. The City recommends booking online, walk in tickets are limited, and the bay is closed Monday and Tuesday and on some other days."],
         pick_b=["It is a flat, calm summer morning. In winter stay out of the water and back from the wet rocks.",
                 "You are steady on a sharp lava rock entry and want tide pools as well as snorkeling.",
                 "You do not want to book ahead. Parking is in the small lots inside Pūpūkea Beach Park."]),
    dict(island="oahu", a="lanikai", b="kailua_beach_park", qa="Lanikai", qb="Kailua Beach",
         angle="Kailua has the parking lot and Lanikai has street parking only.",
         pick_a=["You will stay in the shallows. There is no lifeguard.",
                 "You are fine with street parking only, and with none from 10am to 3pm on the holiday weekends when the City bans it. Read the posted signs: tow zones are enforced.",
                 "You will not paddle out toward the Mokulua islands unless you are an experienced open water paddler with a life vest, in settled conditions."],
         pick_b=["You want a City lifeguard tower.",
                 "You want a large parking lot. It fills by mid morning on weekends.",
                 "You are swimming with family and will stay near a tower. Trade wind chop and a corner rip near the canal mouth pick up on windy afternoons."]),
    dict(island="oahu", a="sharks_cove", b="three_tables", qa="Sharks Cove", qb="Three Tables",
         angle="They share one beach park and one rule: flat summer days only.",
         pick_a=["It is a flat, calm summer day. From October through April stay out of the water at both, and back from the wet rocks.",
                 "On a flat summer day you want tide pools as well as snorkeling, and you are steady on a sharp lava rock entry.",
                 "You want to be nearest the lifeguard tower. Check that it is staffed when you arrive."],
         pick_b=["Same rule as Sharks Cove: flat, calm summer days only. If white water is breaking on the outer reef, stay out of the water.",
                 "You want a sand beach to walk in from. Rock and reef start close in, and the reef tables show at low tide.",
                 "You will check in at the Sharks Cove tower first. There is no tower at Three Tables."]),
    dict(island="maui", a="kapalua_bay", b="napili_bay", qa="Kapalua Bay", qb="Napili Bay",
         angle="Kapalua has a small public lot and Nāpili has none.",
         pick_a=["You want a public parking lot with restrooms. It is small and fills very early, so arrive before 9am.",
                 "You want reef right off the sand, between two rocky points.",
                 "The morning is flat. There is no lifeguard, and a swell can wrap straight into the cove."],
         pick_b=["You are staying within walking distance. There is no dedicated lot, only access paths between the condos.",
                 "You want morning snorkeling at the rocky points, where green sea turtles are often seen.",
                 "The morning is flat and you will enter near the rocks. There is no lifeguard, and a shorebreak can form at the center when a swell wraps in."]),
    dict(island="maui", a="kaanapali", b="wailea", qa="Kaanapali Beach", qb="Wailea Beach",
         angle="One is in West Maui and one is in South Maui, and most visitors choose by where they are staying.",
         pick_a=["You want a long beach to walk at sunset.",
                 "You will swim only on a calm day, near shore and never alone, and stay away from the Black Rock point, where the currents are strong and hard to see.",
                 "You will go to Hanakaʻōʻō Park at the far south end if you want to swim near a county lifeguard. The resort beach has none."],
         pick_b=["You want the paved Wailea coastal walk, which links this beach to Ulua and Polo.",
                 "You are there for the sunset and photographs more than a swim.",
                 "You will get in only when the water is flat, close to shore and never alone. There is no lifeguard and rip currents form here."]),
    dict(island="maui", a="honolua_bay", b="kapalua_bay", qa="Honolua Bay", qb="Kapalua Bay",
         angle="Honolua is a summer only snorkel spot with a boulder entry, and Kapalua is a sandy cove with a parking lot.",
         pick_a=["It is a calm, flat summer day. From October through April this bay is a big wave surf break and swimmers stay out.",
                 "You are a confident snorkeler, fine with a boulder entry, no lifeguard and no facilities.",
                 "You do not mind a 5 to 10 minute walk through forest from roadside parking."],
         pick_b=["You want a sand entry, restrooms and a parking lot.",
                 "The morning is flat and no surf is breaking at the points. There is no lifeguard.",
                 "You know Kapalua can turn rough in winter. A swell can wrap straight into the cove."]),
    dict(island="big-island", a="hapuna", b="kaunaoa", qa="Hapuna Beach", qb="Mauna Kea Beach",
         angle="They sit next to each other on the Kohala coast and take the same northwest winter swell.",
         pick_a=["You want a county lifeguard tower.",
                 "You want a half mile of white sand and a state park lot.",
                 "You will check the flags, ask the tower, and stay out when surf is up. The shorebreak here dumps onto a flat sand shelf."],
         pick_b=["You want a crescent bay in front of the Mauna Kea Beach Hotel on a calm summer day.",
                 "You can arrive early. Public parking passes at the hotel gate are limited and run out.",
                 "You will stay out when surf is up. There is no lifeguard, and winter brings a pounding shorebreak and rip currents."]),
    dict(island="big-island", a="kua_bay", b="hapuna", qa="Kua Bay", qb="Hapuna Beach",
         angle="Both are white sand beaches with a heavy shorebreak when surf is up.",
         pick_a=["It is a summer day with small surf.",
                 "You will treat the beach as unguarded. It is not on the State's list of lifeguarded beaches.",
                 "You can arrive before mid morning. The state park lot fills, gate hours apply, and visitors from out of state pay entry and parking fees."],
         pick_b=["You want a county lifeguard tower.",
                 "You want a half mile of sand with room to spread out.",
                 "You will stay out of the shorebreak when a swell is running and ask the tower first."]),
    dict(island="big-island", a="hapuna", b="spencer", qa="Hapuna Beach", qb="Spencer Beach",
         angle="Hāpuna is a half mile state park beach with a dumping shorebreak, and Spencer is a smaller county beach park.",
         pick_a=["You want a half mile of white sand.",
                 "You will ask the lifeguards before going in.",
                 "Surf is small. When a swell is running the shorebreak here is powerful."],
         pick_b=["Surf is small and you will keep children within arm's reach. A reef offshore does not stop a swell or a current.",
                 "You want parking that usually has space, with restrooms and showers.",
                 "You will check that the tower is staffed when you arrive, follow the flags and stay out when surf is up."]),
]


# ── small helpers ───────────────────────────────────────────────────────────
def slug(p):
    def s(x): return re.sub(r"[^a-z0-9]+", "-", x.lower()).strip("-")
    return f"{s(p['qa'])}-vs-{s(p['qb'])}"


def note(b):
    return BEACH[(b["_isl"], b["id"])]


def miles(a, b):
    (la, lo), (lb, lp) = (note(x).get("at") or (x["lat"], x["lon"]) for x in (a, b))
    la, lo, lb, lp = map(math.radians, (la, lo, lb, lp))
    h = math.sin((lb - la) / 2) ** 2 + math.cos(la) * math.cos(lb) * math.sin((lp - lo) / 2) ** 2
    return 3958.8 * 2 * math.asin(math.sqrt(h))


def apart(a, b):
    """One distance string, used in the verdict and in the distance answer so they cannot disagree."""
    d = miles(a, b)
    return f"{d:.1f} miles" if d < 10 else f"{d:.0f} miles"


def faces(b):
    return COMPASS[int(((float(b.get("facing", 180)) % 360) + 22.5) // 45) % 8]


def shore(b):
    return note(b).get("shore") or S.shore(b)


def nm(b):
    return S.nm(b)


def lg(b):
    return note(b)["lg"]


def tower(b):
    return note(b)["tower"] == "yes"


def hazard(b):
    """The hazard line, written by hand for every beach. It never borrows the record's tip."""
    return note(b)["haz"]


def no_echo(first, second):
    """Drop the opening sentence of the second line when the first line already says it."""
    lead = T.SENT.split(second)[0]
    return second[len(lead):].strip() if first.startswith(lead) or lead in ("No lifeguard.", "No county lifeguard on the resort beach.") and first.startswith("No ") else second


def tags(b):
    return ", ".join(T.INTENT.get(i, i) for i in b.get("intents", [])) or "Nothing listed"


def date_words(iso=None):
    d = datetime.date.fromisoformat(iso or REVIEWED)
    return f"{d.strftime('%B')} {d.day}, {d.year}"


def rows(isl_key, a, b):
    isl = ISLANDS[isl_key]
    def season(x, s):
        return f"\"{S.SEASONS[s]['lines'][shore(x)]}\""
    def adv(x):
        lo, hi = S.nws(isl_key, shore(x))
        return f"Advisory at {lo} foot wave faces, warning at {hi} feet"
    return [
        ("Area", T.clean(a["r"]), T.clean(b["r"])),
        ("Faces", faces(a).capitalize(), faces(b).capitalize()),
        ("Lifeguard", lg(a), lg(b)),
        ("Reef in front", *("Reef" if x.get("reef") else "No reef" for x in (a, b))),
        ("Entry", *(note(x).get("entry") or ("Sand" if x.get("sandy") else "Not sand") for x in (a, b))),
        ("Stream", *("A stream reaches the beach" if x.get("stream") else "No stream in our notes" for x in (a, b))),
        # no "hazard flag" row: printing "not flagged" beside a beach reads as the app clearing it
        ("Listed in the app for", tags(a), tags(b)),
        ("What the State says about this shore in winter", season(a, "winter"), season(b, "winter")),
        ("What the State says about this shore in summer", season(a, "summer"), season(b, "summer")),
        ("High surf sizes for this shore", adv(a), adv(b)),
        ("Parking", note(a)["park"], note(b)["park"]),
        ("Today's page", f'<a href="{isl["page"](a["id"])}">{e(nm(a))} today</a>', f'<a href="{isl["page"](b["id"])}">{e(nm(b))} today</a>'),
    ]


def verdict(p, isl_key, a, b):
    """Three sentences: where they face and how far apart, who has a lifeguard, the one thing that separates them."""
    A, B, d = nm(a), nm(b), apart(a, b)
    where = (f"{A} and {B} both face {faces(a)}" if faces(a) == faces(b) else f"{A} faces {faces(a)} and {B} faces {faces(b)}")
    vg = lambda x: note(x).get("vg") or ("has a lifeguard tower" if tower(x) else "has no lifeguard")
    if tower(a) and tower(b) and not (note(a).get("vg") or note(b).get("vg")): guard = "Both have a lifeguard tower."
    elif note(a)["tower"] == "no" and note(b)["tower"] == "no": guard = "Neither has a lifeguard on the beach."
    else: guard = f"{A} {vg(a)} and {B} {vg(b)}."
    return f"{where}, about {d} apart in a straight line on {ISLANDS[isl_key]['label']}. {guard} {p['angle']}"


def faqs(p, isl_key, a, b):
    A, B, isl = nm(a), nm(b), ISLANDS[isl_key]
    out = []
    sa, sb = shore(a), shore(b)
    W, Su = S.SEASONS["winter"], S.SEASONS["summer"]
    def line(s):
        if W["lines"][s] == Su["lines"][s]:
            return f"The State of Hawaiʻi gives {s} facing shores the same line in both seasons: \"{W['lines'][s]}\""
        return (f"The State of Hawaiʻi's line for {s} facing shores in winter ({W['months']}) is \"{W['lines'][s]}\" "
                f"In summer ({Su['months']}) it is \"{Su['lines'][s]}\"")
    def face(x):
        return (f"{nm(x)} faces {faces(x)}." if faces(x) == shore(x)
                else f"{nm(x)} faces {faces(x)}, which Ocean Safe reads against the State's line for {shore(x)} facing shores.")
    out.append((f"Which is calmer, {p['qa']} or {p['qb']}?",
                f"It changes with the season and the day, so Ocean Safe does not name one. {face(a)} {line(sa)} "
                + (f"{face(b)} {line(sb)} " if sb != sa else f"{B} faces {faces(b)}, so the same line applies. ")
                + "That is the usual pattern, not a forecast. Today's wave height and wind are on the two beach pages."))
    both = f"{A} and {B}: {lg(a)}" if lg(a) == lg(b) else f"{A}: {lg(a)} {B}: {lg(b)}"
    if tower(a) and tower(b):
        lead, tail = "Yes, at both.", "Hours can change. Swim near a tower and ask the guards about the day's currents."
    elif tower(a) or tower(b):
        g, u = (a, b) if tower(a) else (b, a)
        lead = f"Only {nm(g)} has {'confirmed lifeguards' if note(u)['tower'] == 'unconfirmed' else 'a lifeguard tower'}."
        tail = f"Hours can change, so at {nm(g)} swim near the tower and ask the guards about the day's currents. Do not count on a lifeguard at {nm(u)}."
    else:
        lead, tail = "No, at neither.", "For a guarded beach, see the State's list of lifeguarded beaches."
    out.append((f"Is there a lifeguard at {p['qa']} and {p['qb']}?", f"{lead} {both} {tail}"))
    sn = [x for x in (a, b) if "snorkel" in x.get("intents", [])]
    if sn:
        other = [x for x in (a, b) if x not in sn]
        out.append((f"Is {p['qa']} or {p['qb']} better for snorkeling?",
                    f"Ocean Safe lists {' and '.join(nm(x) for x in sn)} for snorkeling" + (f", and does not list {nm(other[0])} for it" if other else "")
                    + ". Read the hazard line first. " + " ".join(f"{nm(x)}: {hazard(x)}" for x in sn)
                    + " Visibility drops when surf, wind or runoff pick up, so read today's numbers before you go."))
    k = [x for x in (a, b) if x.get("kid") and tower(x) and not x.get("warning_only")]
    if k:
        out.append((f"Is {p['qa']} or {p['qb']} better for kids?",
                    "Ocean Safe does not rank beaches for children. Read the hazard lines first. "
                    + " ".join(f"{nm(x)}: {lg(x)} {no_echo(lg(x), hazard(x))}" for x in (a, b))
                    + " Keep children within arm's reach and out of the shorebreak. "
                    + ("Ask a lifeguard before anyone goes in." if tower(a) and tower(b)
                       else f"At {nm(k[0])}, ask a lifeguard before anyone goes in. Do not count on a lifeguard at {nm(b if k[0] is a else a)}.")))
    ra, rb = REGION[a["r"]], REGION[b["r"]]
    out.append((f"How far apart are {p['qa']} and {p['qb']}?",
                f"About {apart(a, b)} in a straight line. " + ("The drive is longer than that. " if miles(a, b) >= 1 else "")
                + (f"Both are {ra} of {isl['label']}." if ra == rb and ra.startswith("on") else f"Both are {ra}." if ra == rb
                   else f"{A} is {ra} and {B} is {rb}.")))
    out.append((f"Where do you park at {p['qa']} and {p['qb']}?", f"{A}: {note(a)['park']} {B}: {note(b)['park']}"))
    return out


READINGS = ('<div id="cmp-readings" data-a="{pa}" data-b="{pb}"><p class="note">Today\'s wave height and wind are on the two beach pages: '
            '<a href="{pa}">{na}</a> and <a href="{pb}">{nb}</a>.</p></div><!--/cmp-readings-->')
READ_RE = re.compile(r'<div id="cmp-readings" data-a="[^"]+" data-b="[^"]+">.*?</div><!--/cmp-readings-->', re.S)

EXTRA_STYLE = (S.EXTRA_STYLE +
               "\n.picks{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-top:10px}@media(max-width:560px){.picks{grid-template-columns:1fr}}"
               "\n.pick{background:#fff;border:1px solid var(--border);border-top:4px solid #0f4c5c;border-radius:12px;padding:12px 14px}"
               "\n.pick h3{font-size:15px;margin-bottom:4px}.pick ul{font-size:14px;color:#33403f;padding-left:18px}.pick li{margin-top:6px}"
               # its own class: the shared ".rd" rule is display:block, which stops a table laying out as one
               "\ntable.cmp{display:table;width:100%;table-layout:fixed;border-collapse:collapse;background:#fff;font-size:14px;color:#33403f;margin-top:8px}"
               "\ntable.cmp th,table.cmp td{padding:8px 10px;border:1px solid var(--border);text-align:left;vertical-align:top;overflow-wrap:break-word;hyphens:none}"
               "\ntable.cmp th{font-size:12.5px;color:var(--mute)}table.cmp th:first-child,table.cmp td:first-child{width:26%;font-weight:600}"
               "\n@media(max-width:420px){table.cmp{font-size:13px}table.cmp th,table.cmp td{padding:7px 7px}}"
               "\n.upd{font-size:12.5px;color:var(--mute);margin-top:6px}.hz{font-size:14.5px;color:#33403f;margin-top:8px}\n")


def ld_json(ld):
    return json.dumps(ld, ensure_ascii=False).replace("</", "<\\/")


def more_pairs(p):
    """This island's other pairs, then the pair in the same slot on each other island, so every page gets links in."""
    by = {}
    for o in PAIRS: by.setdefault(o["island"], []).append(o)
    j = by[p["island"]].index(p)
    same = [o for o in by[p["island"]] if o is not p]
    rest = [v[j % len(v)] for k, v in by.items() if k != p["island"]]
    return same + rest


def compare_page(p, beaches, style, others):
    key = p["island"]
    isl, a, b = ISLANDS[key], beaches[p["a"]], beaches[p["b"]]
    A, B = nm(a), nm(b)
    pa, pb = isl["page"](a["id"]), isl["page"](b["id"])
    url = f"{SITE}/compare/{slug(p)}"
    title = f"{p['qa']} vs {p['qb']} ({YEAR}): lifeguards, hazards, parking | Ocean Safe"
    if len(title) > 80:
        title = f"{p['qa']} vs {p['qb']} ({YEAR}): lifeguards, hazards, parking"
    if len(title) > 80:
        raise ValueError(f"{slug(p)}: title is over 80 characters")
    v = verdict(p, key, a, b)
    desc = f"{p['qa']} vs {p['qb']}, {isl['label']}. {p['angle']} Lifeguards, hazards and parking side by side."
    if len(desc) > 160:
        desc = f"{p['qa']} vs {p['qb']}, {isl['label']}. {p['angle']}"
    if len(desc) > 160:
        raise ValueError(f"{slug(p)}: description is over 160 characters")
    og = f"{A} vs {B}"
    qa = faqs(p, key, a, b)
    ld = {"@context": "https://schema.org", "@graph": [
        {"@type": "Article", "headline": f"{p['qa']} vs {p['qb']}", "name": og, "url": url, "mainEntityOfPage": url,
         "image": f"{SITE}/icons/og-image.png", "dateModified": REVIEWED, "datePublished": PUBLISHED,
         "author": {"@type": "Organization", "name": BYLINE, "url": SITE + "/"},
         "publisher": {"@type": "Organization", "name": "Ocean Safe", "url": SITE + "/"},
         "isPartOf": {"@type": "WebSite", "name": "Ocean Safe", "url": SITE + "/"},
         "about": [{"@type": "Place", "name": A}, {"@type": "Place", "name": B}]},
        {"@type": "BreadcrumbList", "itemListElement": [
            {"@type": "ListItem", "position": 1, "name": "Home", "item": SITE + "/"},
            {"@type": "ListItem", "position": 2, "name": "Beach vs beach", "item": f"{SITE}/compare/"},
            {"@type": "ListItem", "position": 3, "name": og, "item": url}]},
        {"@type": "FAQPage", "mainEntity": [
            {"@type": "Question", "name": q, "acceptedAnswer": {"@type": "Answer", "text": t}} for q, t in qa]}]}
    cell = lambda t: e(t).replace("/", "/<wbr>")      # lets "Inexperienced/novice" wrap at the slash on a phone
    table = ('<table class="cmp"><tr><th></th><th>' + e(A) + "</th><th>" + e(B) + "</th></tr>"
             + "".join(f"<tr><td>{e(k)}</td><td>{x if x.startswith('<a ') else cell(x)}</td><td>{y if y.startswith('<a ') else cell(y)}</td></tr>"
                       for k, x, y in rows(key, a, b)) + "</table>")
    def pick(name, items):
        return f'<div class="pick"><h3>Pick {e(name)} when</h3><ul>' + "".join(f"<li>{e(i)}</li>" for i in items) + "</ul></div>"
    hz = "".join(f'<p class="hz"><strong>{e(nm(x))}.</strong> {e(hazard(x))}</p>' for x in (a, b))
    unchecked = (f'<p class="note">Our {e(UNCHECKED[key])} beach notes are compiled from county, State and published sources '
                 "and have not yet been checked in person. Our Kauaʻi notes have.</p>" if key in UNCHECKED else "")
    state_list = f'<a href="{T.STATE_LIST}" rel="noopener">list of lifeguarded beaches</a>'
    if tower(a) and tower(b):
        ask = "Ask a lifeguard on the day."
        day = "Swim near a lifeguard tower and ask the guards where to get in."
    elif tower(a) or tower(b):
        g, u = (a, b) if tower(a) else (b, a)
        ask = f"Only {e(nm(g))} has a lifeguard to ask. Do not count on one at {e(nm(u))}."
        day = "Swim at a beach with a lifeguard tower and ask the guards where to get in."
    else:
        ask = f"Neither beach has a lifeguard on the sand. For a guarded beach, see the State's {state_list}."
        day = f"Neither of these two has a lifeguard on the sand. To swim near one, pick a beach from the State's {state_list}."
    src = "".join(f'<li><a href="{SRC[(key, x["id"])][1]}" rel="noopener">{e(SRC[(key, x["id"])][0])}</a>.</li>' for x in (a, b) if (key, x["id"]) in SRC)
    towers = (f' and Honolulu Ocean Safety\'s <a href="{OAHU_TOWERS}" rel="noopener">lifeguard tower list</a>' if key == "oahu" else " and the county ocean safety office")
    faq_html = ('<section class="faq grp"><h2>Questions visitors ask</h2><dl>'
                + "".join(f"<dt>{e(q)}</dt><dd>{e(t)}</dd>" for q, t in qa) + "</dl></section>")
    more = "".join(f'<a class="row" href="/compare/{slug(o)}"><span class="rdot rn"></span><span class="rmain"><span class="rnm">'
                   f'{e(o["qa"])} vs {e(o["qb"])}</span><span class="rd">{e(ISLANDS[o["island"]]["label"])}</span></span>'
                   '<span class="rarrow">→</span></a>' for o in more_pairs(p))
    return T.HEAD.format(title=e(title), desc=e(desc), url=url, og=e(og), ld=ld_json(ld), style=style, robots="") + f"""<body>
<div class="wrap">
<header class="top"><a href="/?island={isl['app']}"><span class="logo">≈</span><span class="brand">Ocean Safe<small>{e(isl['label'])} Beach vs Beach</small></span></a></header>
<nav class="crumb"><a href="/">Home</a> &rsaquo; <a href="/compare/">Beach vs beach</a> &rsaquo; {e(og)}</nav>
<h1>{e(A)} vs {e(B)}</h1>
<p class="lede">{e(v)}</p>
<p class="upd">Updated {date_words()} by {e(BYLINE)}. Lifeguard hours, parking rules and access change, so check the links under "Where this comes from".</p>
{unchecked}
<div class="grp"><h2>Known hazards</h2>
{hz}
</div>
<div class="grp"><h2>Which one to pick</h2>
<div class="picks">{pick(A, p['pick_a'])}{pick(B, p['pick_b'])}</div>
<p class="note">These lines describe the two places, not today. {ask}</p>
</div>
<div class="grp"><h2>Readings at both beaches</h2>
{READINGS.format(pa=pa, pb=pb, na=e(A), nb=e(B))}
</div>
<div class="grp"><h2>Side by side</h2>
{table}
<p class="note">A reef, a sand entry or a listing does not make the water calm. Surf below advisory size can still be dangerous.</p>
</div>
<div class="grp"><h2>On the day you go</h2>
<ul class="list">
<li>Read the <a href="{T.NWS}" rel="noopener">National Weather Service Honolulu</a> surf forecast for the shore you picked, and look for an advisory or warning.</li>
<li>{day}</li>
<li>Watch the water for a few full minutes before you go in. If in doubt, stay out.</li>
</ul></div>
{faq_html}
<a class="cta" href="/?island={isl['app']}">See both beaches live in Ocean Safe →<small>Today's conditions for {e(isl['label'])} beaches. Free, no signup</small></a>
<div class="grp"><h2>More beach vs beach</h2>{more}</div>
<div class="grp"><h2>Where this comes from</h2><ul class="list">
<li>Lifeguard towers and hours: the State's <a href="{T.STATE_LIST}" rel="noopener">list of lifeguarded beaches</a>{towers}.</li>
{src}
<li>Season lines by shore: <a href="{S.STATE_SEASONS}" rel="noopener">Hawaiʻi's Surf Seasons</a>, Hawaiʻi Ocean Safety, State of Hawaiʻi.</li>
<li>Advisory and warning sizes: <a href="{S.NWS_SURF}" rel="noopener">High Surf Advisory and Warning criteria</a>, National Weather Service Honolulu.</li>
<li>Reef, entry, stream, parking and hazards: Ocean Safe's own notes for <a href="{pa}">{e(A)}</a> and <a href="{pb}">{e(B)}</a>.</li>
<li>Distance: straight line between the two beaches.</li>
</ul></div>
<footer>
<p><strong>Ocean Safe</strong> is a free, no-login ocean guide for Hawaiʻi visitors. We describe conditions and facts and don't certify any beach as safe. Always follow posted signs, county lifeguards, and <a href="{T.NWS}" rel="noopener">weather.gov</a>.</p>
<p style="margin-top:8px"><a href="{pa}">{e(A)} today</a> &middot; <a href="{pb}">{e(B)} today</a> &middot; <a href="{isl['hub']}">{e(isl['label'])} beaches today</a> &middot; <a href="/seasons/{S.slug(key, 'winter')}">{e(isl['label'])} in winter</a> &middot; <a href="/compare/">More beach vs beach</a></p>
</footer>
</div>
</body>
</html>
"""


def hub(style):
    url = f"{SITE}/compare/"
    items = [(f"{p['qa']} vs {p['qb']}", f"/compare/{slug(p)}", p["island"]) for p in PAIRS]
    per = collections.Counter(p["island"] for p in PAIRS)
    count = (f"{len(PAIRS)} pairs so far, {min(per.values())} on each island." if len(set(per.values())) == 1
             else f"{len(PAIRS)} pairs so far across {len(per)} islands.")
    ld = {"@context": "https://schema.org", "@graph": [
        {"@type": "CollectionPage", "name": "Hawaiʻi beach vs beach", "url": url, "dateModified": REVIEWED,
         "isPartOf": {"@type": "WebSite", "name": "Ocean Safe", "url": SITE + "/"}},
        {"@type": "BreadcrumbList", "itemListElement": [
            {"@type": "ListItem", "position": 1, "name": "Home", "item": SITE + "/"},
            {"@type": "ListItem", "position": 2, "name": "Beach vs beach", "item": url}]},
        {"@type": "ItemList", "itemListElement": [
            {"@type": "ListItem", "position": n + 1, "name": t, "url": SITE + u} for n, (t, u, _) in enumerate(items)]}]}
    groups = ""
    for key, isl in ISLANDS.items():
        rows_ = "".join(f'<a class="row" href="{u}"><span class="rdot rn"></span><span class="rmain"><span class="rnm">{e(t)}</span></span>'
                        '<span class="rarrow">→</span></a>' for t, u, k in items if k == key)
        if rows_:
            groups += f'<div class="grp"><h2>{e(isl["label"])}</h2>{rows_}</div>'
    return T.HEAD.format(title=f"Hawaiʻi beach vs beach ({YEAR}): two beaches side by side | Ocean Safe",
                         desc="Two Hawaiʻi beaches side by side: lifeguards, reef, hazards, parking and the season pattern, "
                              "with links to today's readings on four islands.",
                         url=url, og="Hawaiʻi beach vs beach", ld=ld_json(ld), style=style, robots="") + f"""<body>
<div class="wrap">
<header class="top"><a href="/"><span class="logo">≈</span><span class="brand">Ocean Safe<small>Beach vs Beach</small></span></a></header>
<nav class="crumb"><a href="/">Home</a> &rsaquo; Beach vs beach</nav>
<h1>Hawaiʻi beach vs beach</h1>
<p class="lede">A page here puts two beaches side by side: lifeguards, hazards, reef, parking, and what the State says that shore usually does in winter and summer, with links to today's wave height and wind for both. {count} We compare facts and don't certify any beach as safe.</p>
<p class="upd">Updated {date_words()} by {e(BYLINE)}.</p>
<p class="note">Our Kauaʻi beach notes are checked in person. Our Oʻahu, Maui and Hawaiʻi Island notes are compiled from county, State and published sources and have not yet been checked in person.</p>
{groups}
<div class="grp"><h2>Before you pick</h2>
<ul class="list">
<li>The usual pattern by shore is on <a href="/seasons/">beaches by season</a>.</li>
<li>Today's readings by island: <a href="/today/">Kauaʻi</a>, <a href="/oahu/today/">Oʻahu</a>, <a href="/maui/today/">Maui</a>, <a href="/big-island/today/">Hawaiʻi Island</a>.</li>
<li>For advisories and warnings, read the <a href="{T.NWS}" rel="noopener">National Weather Service Honolulu</a>. At a beach with a tower, ask the lifeguard. Many beaches on these pages have none.</li>
</ul></div>
<a class="cta" href="/">Open the live map in Ocean Safe →<small>Today's conditions for beaches on four islands. Free, no signup</small></a>
<footer><p><strong>Ocean Safe</strong> is a free, no-login ocean guide for Hawaiʻi visitors. We don't certify any beach as safe. Always follow posted signs, county lifeguards, and <a href="{T.NWS}" rel="noopener">weather.gov</a>.</p></footer>
</div>
</body>
</html>
"""


# ── links from the beach pages and island hubs ──────────────────────────────
CMP_RE = re.compile(r"\n?<!--cmp-->.*?<!--/cmp-->", re.S)


def link_block(links):
    return ('\n<!--cmp--><p style="font-size:13.5px;color:#33403f;margin:14px 0 0">Compare: '
            + " &middot; ".join(f'<a href="{u}">{e(t)}</a>' for t, u in links) + "</p><!--/cmp-->")


def link_plan():
    """file on disk -> [(link text, url)] for every beach page and hub that takes part."""
    plan = {}
    for p in PAIRS:
        isl = ISLANDS[p["island"]]
        for bid in (p["a"], p["b"]):
            f = isl["page"](bid).lstrip("/") + ".html"
            plan.setdefault(f, []).append((f"{p['qa']} vs {p['qb']}", f"/compare/{slug(p)}"))
    for isl in ISLANDS.values():
        plan[isl["hub"].lstrip("/") + "index.html"] = [("two beaches side by side", "/compare/")]
    return plan


def apply_links(write):
    n = 0
    for f, links in link_plan().items():
        path = ROOT / f
        if not path.exists():
            raise ValueError(f"{f}: a compare page links from this file but it is not on disk")
        h = path.read_text(encoding="utf-8")
        new = CMP_RE.sub("", h)
        if "<footer>" not in new:
            raise ValueError(f"{f}: no <footer> to put the compare links above")
        new = new.replace("<footer>", link_block(links).lstrip("\n") + "\n<footer>", 1)
        T.check(f, link_block(links))   # only our block: the older Kauai pages were not built under this check
        if new != h:
            n += 1
            if write: path.write_text(new, encoding="utf-8")
    return n


def add_llms(write):
    p = ROOT / "llms.txt"
    text = p.read_text(encoding="utf-8")
    if LLMS_LINE in text:
        return False
    text = re.sub(r"^- Beach vs beach, .*\n", "", text, flags=re.M)   # an older wording of this line
    anchor = "- The live map: https://oceansafety.app/"
    if anchor not in text:
        raise ValueError("llms.txt: the Guides block changed, cannot place the compare line")
    if write: p.write_text(text.replace(anchor, LLMS_LINE + "\n" + anchor, 1), encoding="utf-8")
    return True


def build():
    """Every page as {path: html}, plus the URL list. Raises if a rule is broken."""
    style = T.hub_style() + EXTRA_STYLE
    cache, pages, urls = {}, {}, []
    for p in PAIRS:
        key = p["island"]
        if key not in cache:
            cache[key] = {b["id"]: dict(b, _isl=key) for b in S.beaches_for(key)}
        for bid in (p["a"], p["b"]):
            if bid not in cache[key]:
                raise ValueError(f"{slug(p)}: no beach record '{bid}' on {key}")
            if (key, bid) not in BEACH:
                raise ValueError(f"{slug(p)}: no hand written lines in BEACH for '{bid}' on {key}")
            n = BEACH[(key, bid)]
            if not n.get("haz") or (n["tower"] == "unconfirmed" and not n.get("vg")):
                raise ValueError(f"{key}/{bid}: BEACH needs a hazard line, and a 'vg' phrase when the tower is unconfirmed")
        path = f"compare/{slug(p)}.html"
        if path in pages:
            raise ValueError(f"{path}: two pairs make the same page")
        pages[path] = compare_page(p, cache[key], style, PAIRS)
        urls.append(f"{SITE}/compare/{slug(p)}")
    pages["compare/index.html"] = hub(style)
    urls.append(f"{SITE}/compare/")
    for path, page in pages.items():
        T.check(path, page)
        old = ROOT / path
        if old.exists():                      # a rebuild during the day keeps the readings the daily job wrote
            m = READ_RE.search(old.read_text(encoding="utf-8"))
            tag = READ_RE.search(page)
            if m and tag and m.group(0).split(">")[0] == tag.group(0).split(">")[0]:   # only when it is for the same two beaches
                pages[path] = READ_RE.sub(lambda _: m.group(0), page, count=1)
    return pages, urls


def main():
    write = "--check" not in sys.argv
    pages, urls = build()
    linked = apply_links(write)
    if write:
        (ROOT / "compare").mkdir(exist_ok=True)
        for path, page in pages.items():
            (ROOT / path).write_text(page, encoding="utf-8")
        added = T.update_sitemap(urls)
        llms = add_llms(True)
        print(f"built {len(pages)} compare pages; links placed on {linked} beach pages and hubs; {added} new sitemap entries; "
              f"llms.txt line {'added' if llms else 'already there'}")
    else:
        print(f"check passed: {len(pages)} compare pages; {linked} beach pages and hubs would get links")


if __name__ == "__main__":
    main()
