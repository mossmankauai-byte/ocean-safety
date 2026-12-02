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
  * Every fact in the table comes from the two beach records. The season line for
    each shore is quoted from the State of Hawaii surf seasons page, and advisory
    sizes from the National Weather Service Honolulu table (both via the season builder).
  * The "Pick A when" and "Pick B when" lines are written by hand for each pair
    and restate facts in the records. They never say a beach is calm today.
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
YEAR = TODAY[:4]
ISLANDS = S.ISLANDS
UNCHECKED = {"oahu": "Oʻahu", "maui": "Maui", "big-island": "Hawaiʻi Island"}   # records not yet checked in person
COMPASS = ["north", "northeast", "east", "southeast", "south", "southwest", "west", "northwest"]
LLMS_LINE = ("- Beach vs beach, two beaches side by side with lifeguards, hazards, parking and today's readings: "
             "https://oceansafety.app/compare/")

# island, beach id A, beach id B, the names as people type them, then the hand written lines.
PAIRS = [
    dict(island="kauai", a="poipu", b="hanalei", qa="Poipu Beach", qb="Hanalei Bay",
         angle="One faces south and one faces north, so the two usually trade places between winter and summer.",
         pick_a=["It is November through April, when the State's line for south facing shores is the milder one.",
                 "You want a reef in front of the swim area and a sandy entry.",
                 "You hope to see Hawaiian monk seals on the sand. Give them 50 feet of space."],
         pick_b=["It is May through October, when the State's line for north facing shores is the milder one.",
                 "You want a 2 mile crescent of sand for a long walk and a sunset.",
                 "You are ready to follow the lifeguard flags. The bay is open to the north with no reef in front, and the river mouth turns the water brown after rain."]),
    dict(island="kauai", a="hanalei", b="tunnels", qa="Hanalei Bay", qb="Tunnels Beach",
         angle="Both sit on the north shore a few miles apart. The difference is a lifeguard tower and sand at one, a snorkel reef and no lifeguard at the other.",
         pick_a=["You want a county lifeguard tower, on duty 8am to 6pm daily.",
                 "You want sand, room to walk and a sunset more than a reef.",
                 "You can reach the Black Pot Beach lot early. It fills by 8am on weekends."],
         pick_b=["It is a flat summer day and snorkeling over the reef is the plan.",
                 "You are comfortable with no lifeguard on site. The closest tower is at Hāʻena.",
                 "You do not mind a walk in. Roadside parking is limited."]),
    dict(island="kauai", a="anini", b="tunnels", qa="Anini Beach", qb="Tunnels",
         angle="Both are north shore reef beaches for snorkeling. One has a county lifeguard tower and one does not.",
         pick_a=["You want a county lifeguard tower, on duty 9am to 5:30pm daily.",
                 "You want a shallow lagoon behind a long reef. The record says the snorkeling is best at mid to high tide.",
                 "You are with children. The record carries the family tag for this beach."],
         pick_b=["It is a flat summer day. The record calls this the best snorkel on the north shore in summer.",
                 "You are comfortable with no lifeguard on site and you know to stay out in winter, when the channels become exit rips.",
                 "You want photographs with the mountains behind the reef."]),
    dict(island="oahu", a="hanauma_bay", b="sharks_cove", qa="Hanauma Bay", qb="Sharks Cove",
         angle="One is a managed south shore preserve with lifeguards and a reservation. The other is a north shore lava cove for flat summer days only.",
         pick_a=["It is winter. Hanauma faces south, and the State's winter line for south facing shores is the milder one.",
                 "You want a sandy entry and lifeguards on duty, and you will stay inside the inner reef.",
                 "You can book ahead. Visitors from out of state need an online reservation, and the bay is closed Monday and Tuesday."],
         pick_b=["It is a flat, calm summer morning. The record says summer conditions only.",
                 "You are steady on a sharp lava rock entry and want tide pools as well as snorkeling.",
                 "You want no booking. Parking is a roadside lot across Kamehameha Highway."]),
    dict(island="oahu", a="lanikai", b="kailua_beach_park", qa="Lanikai", qb="Kailua Beach",
         angle="They are neighbors on the windward side. Kailua has the lifeguard towers and the parking lot. Lanikai has neither.",
         pick_a=["You want reef protected shallows on a fair weather day and you will stay in the shallows.",
                 "You are fine with no lifeguard and with street parking only. Read the posted signs, tow zones are enforced.",
                 "You will not paddle out toward the Mokulua islands unless you are an experienced open water paddler in calm conditions."],
         pick_b=["You want a county lifeguard tower, on duty 8am to 6:30pm daily.",
                 "You want a large county parking lot. It fills by mid morning on weekends.",
                 "You are swimming with family and will stay near a tower. Trade wind chop and a corner rip near the canal mouth pick up on windy afternoons."]),
    dict(island="oahu", a="sharks_cove", b="three_tables", qa="Sharks Cove", qb="Three Tables",
         angle="They share one roadside lot and one rule: flat summer days only. The entry is what differs.",
         pick_a=["You want tide pools as well as snorkeling.",
                 "You want to be nearest the new lifeguard tower. Do not rely on a lifeguard being present.",
                 "You are steady on a sharp lava rock entry."],
         pick_b=["You want a sandy beach to enter from. The reef tables show at low tide.",
                 "You want easy summer snorkeling a short walk along the shore from the same lot.",
                 "You know there is no dedicated lifeguard at this spot."]),
    dict(island="maui", a="kapalua_bay", b="napili_bay", qa="Kapalua Bay", qb="Napili Bay",
         angle="Two West Maui bays side by side, both without a lifeguard and both open to the southwest. Parking and the entry are the real differences.",
         pick_a=["You want a public parking lot with restrooms. It is small and fills very early, so arrive before 9am.",
                 "You want reef right off the sand, sheltered by two rocky points.",
                 "You are with children and the morning is flat. The record carries the family tag, and there is no lifeguard."],
         pick_b=["You are staying within walking distance. There is no dedicated lot, only beach access paths between the condos.",
                 "You want morning snorkeling at the rocky points, where green sea turtles are often seen.",
                 "You will enter near the rocks. A shorebreak can form at the center when a south or west swell runs."]),
    dict(island="maui", a="kaanapali", b="wailea", qa="Kaanapali Beach", qb="Wailea Beach",
         angle="One is West Maui and one is South Maui, and most people choose by where they are staying. Neither has a county lifeguard on the main beach.",
         pick_a=["You want a long beach to walk at sunset.",
                 "You will swim in the south or central stretch on a calm day and stay away from the Black Rock point, where the currents are strong.",
                 "You want a guarded tower within reach. The nearest is Hanakaʻōʻō at the south end."],
         pick_b=["You want the paved Wailea coastal walk, which links this beach to Ulua and Polo.",
                 "You are there for the sunset and photographs more than a swim.",
                 "You will get in only when the water is flat, close to shore and never alone. Rip currents here are hard to see."]),
    dict(island="maui", a="honolua_bay", b="kapalua_bay", qa="Honolua Bay", qb="Kapalua Bay",
         angle="Both are West Maui snorkel bays a short drive apart. Honolua is a summer only spot with a boulder entry. Kapalua is a sandy cove with a parking lot.",
         pick_a=["It is a calm, flat summer day. In winter this bay is a big wave surf break and swimmers stay out.",
                 "You are a confident snorkeler, fine with a rocky boulder entry and no facilities.",
                 "You do not mind a 5 to 10 minute walk through forest from roadside parking."],
         pick_b=["You want a sandy entry, restrooms and a parking lot.",
                 "You are with children. The record carries the family tag, and there is no lifeguard.",
                 "It is winter. Check for a south or west swell first, because it can wrap straight into the cove."]),
    dict(island="big-island", a="hapuna", b="kaunaoa", qa="Hapuna Beach", qb="Mauna Kea Beach",
         angle="They sit next to each other on the Kohala coast and take the same northwest winter swell. Hāpuna has the lifeguard tower.",
         pick_a=["You want a county lifeguard tower, on duty 9:30am to 4:45pm daily.",
                 "You want a half mile of white sand and a state park lot.",
                 "You will check the flags and ask the tower before going in. The shorebreak here dumps onto a flat sand shelf."],
         pick_b=["You want a crescent bay in front of the Mauna Kea Beach Hotel on a calm summer day.",
                 "You can arrive early. A limited number of free public parking passes are issued at the gate each day.",
                 "You are comfortable judging the water yourself. There is no lifeguard."]),
    dict(island="big-island", a="kua_bay", b="hapuna", qa="Kua Bay", qb="Hapuna Beach",
         angle="Both are white sand beaches with a heavy shorebreak when surf is up. Hāpuna has confirmed daily lifeguards. At Kua Bay the staffing is not confirmed.",
         pick_a=["It is a summer day with small surf and you want white sand and clear water in a small cove.",
                 "You will treat the beach as unguarded. Lifeguard staffing here is not confirmed on the State list.",
                 "You can arrive before mid morning. The state park lot fills and gate hours apply."],
         pick_b=["You want a county lifeguard tower, on duty 9:30am to 4:45pm daily.",
                 "You want a half mile of sand with room to spread out.",
                 "You will stay out of the shorebreak on any swell and ask the tower first."]),
    dict(island="big-island", a="hapuna", b="spencer", qa="Hapuna Beach", qb="Spencer Beach",
         angle="Both are lifeguarded Kohala coast beaches a few miles apart. Spencer sits behind an offshore reef and Hāpuna is open to the swell.",
         pick_a=["You want a half mile of white sand.",
                 "You want lifeguards on duty 9:30am to 4:45pm daily and you will ask them before going in.",
                 "Surf is small. On any swell the shorebreak here is powerful."],
         pick_b=["You are with young children or first time snorkelers. The record calls it the most protected swimming on the Kohala coast.",
                 "You want parking that usually has space, with restrooms and showers.",
                 "You will check the tower on a weekday. Some sources report lifeguards on weekends and holidays only."]),
]


# ── small helpers ───────────────────────────────────────────────────────────
def slug(p):
    def s(x): return re.sub(r"[^a-z0-9]+", "-", x.lower()).strip("-")
    return f"{s(p['qa'])}-vs-{s(p['qb'])}"


def miles(a, b):
    la, lo, lb, lp = map(math.radians, (a["lat"], a["lon"], b["lat"], b["lon"]))
    h = math.sin((lb - la) / 2) ** 2 + math.cos(la) * math.cos(lb) * math.sin((lp - lo) / 2) ** 2
    return 3958.8 * 2 * math.asin(math.sqrt(h))


def faces(b):
    return COMPASS[int(((float(b.get("facing", 180)) % 360) + 22.5) // 45) % 8]


def nm(b):
    return S.nm(b)


def fact(s, limit=280):
    """Record text for a page: cleaned, no parentheses asides, no prices, a few sentences."""
    s = T.clean(s or "")
    s = re.sub(r"\s*\([^()]*\)", "", s)
    s = " ".join("Entry and parking fees apply for visitors from out of state." if "$" in x else x for x in T.SENT.split(s))
    s = re.sub(r"\b(\w+) is safer\b", r"\1 is the gentler end", s)
    return T.end(T.sentences(s, limit)) if s else ""


def lg(b):
    return fact(T.lg_text(b), 400)


def staffed(b):
    """A tower the record states plainly. Records that say staffing is unconfirmed do not count."""
    return T.guarded(b) and not re.search(r"unconfirmed|don.t rely|not guaranteed", b.get("lg_hours") or "", re.I)


def tags(b):
    return ", ".join(T.INTENT.get(i, i) for i in b.get("intents", [])) or "Not tagged"


def yes(v):
    return "Yes" if v else "No"


def date_words():
    d = datetime.date.fromisoformat(TODAY)
    return f"{d.strftime('%B')} {d.day}, {d.year}"


def rows(isl_key, a, b):
    isl = ISLANDS[isl_key]
    def season(x, s):
        return f"\"{S.SEASONS[s]['lines'][S.shore(x)]}\""
    def adv(x):
        lo, hi = S.nws(isl_key, S.shore(x))
        return f"Advisory at {lo} foot wave faces, warning at {hi} feet"
    return [
        ("Area", T.clean(a["r"]), T.clean(b["r"])),
        ("Faces", faces(a).capitalize(), faces(b).capitalize()),
        ("Lifeguard", lg(a), lg(b)),
        ("Reef in front", yes(a.get("reef")), yes(b.get("reef"))),
        ("Sandy entry", yes(a.get("sandy")), yes(b.get("sandy"))),
        ("Stream reaches the beach", yes(a.get("stream")), yes(b.get("stream"))),
    ] + ([("Marked as a warning only spot in the app",
           "Yes" if a.get("warning_only") else "Not marked. That says nothing about today's water.",
           "Yes" if b.get("warning_only") else "Not marked. That says nothing about today's water.")]
         if a.get("warning_only") or b.get("warning_only") else []) + [
        ("Tagged for", tags(a), tags(b)),
        ("Usual water temperature", f"About {a.get('water_temp')}°F", f"About {b.get('water_temp')}°F"),
        ("State's winter line for this shore", season(a, "winter"), season(b, "winter")),
        ("State's summer line for this shore", season(a, "summer"), season(b, "summer")),
        ("High surf sizes for this shore", adv(a), adv(b)),
        ("Parking", fact(a.get("parking")), fact(b.get("parking"))),
        ("Today's page", f'<a href="{isl["page"](a["id"])}">{e(nm(a))} today</a>', f'<a href="{isl["page"](b["id"])}">{e(nm(b))} today</a>'),
    ]


def verdict(p, isl_key, a, b):
    d = miles(a, b)
    apart = f"about {d:.0f} miles apart" if d >= 1.5 else "less than 2 miles apart"
    la, lb = staffed(a), staffed(b)
    if la and lb: guard = "Both have a county lifeguard tower in the record."
    elif la or lb: guard = f"{nm(a if la else b)} has a county lifeguard tower in the record and {nm(b if la else a)} does not have confirmed lifeguard cover."
    else: guard = "Neither has confirmed county lifeguard cover on the beach."
    return (f"{nm(a)} faces {faces(a)} and {nm(b)} faces {faces(b)}, {apart} in a straight line on {ISLANDS[isl_key]['label']}. "
            f"{guard} {p['angle']}")


def faqs(p, isl_key, a, b):
    A, B, isl = nm(a), nm(b), ISLANDS[isl_key]
    out = []
    sa, sb = S.shore(a), S.shore(b)
    W, Su = S.SEASONS["winter"], S.SEASONS["summer"]
    out.append((f"Which is calmer, {p['qa']} or {p['qb']}?",
                f"It changes with the season and the day, so Ocean Safe does not name one. {A} is on a {sa} facing shore. The State of Hawaiʻi's "
                f"line for {sa} facing shores in winter ({W['months']}) is \"{W['lines'][sa]}\" and in summer ({Su['months']}) \"{Su['lines'][sa]}\" "
                + (f"{B} is on a {sb} facing shore: winter \"{W['lines'][sb]}\" and summer \"{Su['lines'][sb]}\" " if sb != sa
                   else f"{B} is on the same shore, so the same lines apply. ")
                + "That is the usual pattern, not a forecast. Today's wave height and wind are on the two beach pages."))
    out.append((f"Is there a lifeguard at {p['qa']} and {p['qb']}?",
                f"{A}: {lg(a)} {B}: {lg(b)} Hours come from the county ocean safety office and the State list and can change. "
                "Swim near a tower when there is one and ask the guards about the day's currents."))
    sn_a, sn_b = "snorkel" in a.get("intents", []), "snorkel" in b.get("intents", [])
    if sn_a or sn_b:
        both = [x for x, ok in ((A, sn_a), (B, sn_b)) if ok]
        tip = " ".join(fact(x.get("tip"), 200) for x, ok in ((a, sn_a), (b, sn_b)) if ok)
        out.append((f"Is {p['qa']} or {p['qb']} better for snorkeling?",
                    f"Ocean Safe tags {' and '.join(both)} for snorkeling" + ("" if len(both) == 2 else f", and does not tag {B if sn_a else A} for it")
                    + f". {tip} Visibility drops when surf, wind or runoff pick up, so read today's numbers first."))
    if a.get("kid") or b.get("kid"):
        k = [x for x, ok in ((A, a.get("kid")), (B, b.get("kid"))) if ok]
        out.append((f"Is {p['qa']} or {p['qb']} better for kids?",
                    f"The family tag in Ocean Safe's records is on {' and '.join(k)}" + ("" if len(k) == 2 else f", not on {B if a.get('kid') else A}")
                    + ". The tag describes the beach, not the day. Lifeguards: " + f"{A}: {lg(a)} {B}: {lg(b)} "
                    "Read today's numbers and keep children within arm's reach."))
    d = miles(a, b)
    out.append((f"How far apart are {p['qa']} and {p['qb']}?",
                f"About {d:.1f} miles in a straight line, measured between the two beach records. The drive is longer than that. "
                f"{A} is in {T.clean(a['r'])} and {B} is in {T.clean(b['r'])} on {isl['label']}."))
    if a.get("parking") and b.get("parking"):
        out.append((f"Where do you park at {p['qa']} and {p['qb']}?", f"{A}: {fact(a['parking'])} {B}: {fact(b['parking'])}"))
    return out


READINGS = ('<div id="cmp-readings" data-a="{pa}" data-b="{pb}"><p class="note">Today\'s wave height and wind are on the two beach pages: '
            '<a href="{pa}">{na}</a> and <a href="{pb}">{nb}</a>.</p></div><!--/cmp-readings-->')

EXTRA_STYLE = (S.EXTRA_STYLE +
               "\n.picks{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-top:10px}@media(max-width:560px){.picks{grid-template-columns:1fr}}"
               "\n.pick{background:#fff;border:1px solid var(--border);border-top:4px solid #0f4c5c;border-radius:12px;padding:12px 14px}"
               "\n.pick h3{font-size:15px;margin-bottom:4px}.pick ul{font-size:14px;color:#33403f;padding-left:18px}.pick li{margin-top:6px}"
               "\ntable.rd{table-layout:fixed;width:100%}table.rd td,table.rd th{vertical-align:top;overflow-wrap:anywhere}table.rd td:first-child{font-weight:600;width:26%}"
               "\n.upd{font-size:12.5px;color:var(--mute);margin-top:6px}.hz{font-size:14.5px;color:#33403f;margin-top:8px}\n")


def compare_page(p, beaches, style, others):
    key = p["island"]
    isl, a, b = ISLANDS[key], beaches[p["a"]], beaches[p["b"]]
    A, B = nm(a), nm(b)
    pa, pb = isl["page"](a["id"]), isl["page"](b["id"])
    url = f"{SITE}/compare/{slug(p)}"
    title = f"{p['qa']} vs {p['qb']} ({YEAR}): lifeguards, hazards, parking | Ocean Safe"
    if len(title) > 80:
        title = f"{p['qa']} vs {p['qb']} ({YEAR}): lifeguards, hazards, parking"
    v = verdict(p, key, a, b)
    desc = f"{p['qa']} vs {p['qb']} on {isl['label']}: lifeguard hours, reef, hazards, parking and the usual season pattern for both, with today's readings."
    og = f"{A} vs {B}"
    qa = faqs(p, key, a, b)
    ld = {"@context": "https://schema.org", "@graph": [
        {"@type": "Article", "headline": f"{p['qa']} vs {p['qb']}", "name": og, "url": url, "dateModified": TODAY, "datePublished": TODAY,
         "author": {"@type": "Organization", "name": "Ocean Safe", "url": SITE + "/"},
         "publisher": {"@type": "Organization", "name": "Ocean Safe", "url": SITE + "/"},
         "isPartOf": {"@type": "WebSite", "name": "Ocean Safe", "url": SITE + "/"},
         "about": [{"@type": "Place", "name": A}, {"@type": "Place", "name": B}]},
        {"@type": "BreadcrumbList", "itemListElement": [
            {"@type": "ListItem", "position": 1, "name": "Home", "item": SITE + "/"},
            {"@type": "ListItem", "position": 2, "name": "Beach vs beach", "item": f"{SITE}/compare/"},
            {"@type": "ListItem", "position": 3, "name": og, "item": url}]},
        {"@type": "FAQPage", "mainEntity": [
            {"@type": "Question", "name": q, "acceptedAnswer": {"@type": "Answer", "text": t}} for q, t in qa]}]}
    table = ('<table class="rd"><tr><th></th><th>' + e(A) + "</th><th>" + e(B) + "</th></tr>"
             + "".join(f"<tr><td>{e(k)}</td><td>{x if x.startswith('<a ') else e(x)}</td><td>{y if y.startswith('<a ') else e(y)}</td></tr>"
                       for k, x, y in rows(key, a, b)) + "</table>")
    def pick(name, items):
        return f'<div class="pick"><h3>Pick {e(name)} when</h3><ul>' + "".join(f"<li>{e(i)}</li>" for i in items) + "</ul></div>"
    hz = "".join(f'<p class="hz"><strong>{e(nm(x))}.</strong> {e(fact(x.get("danger") or x.get("tip"), 320))}</p>' for x in (a, b))
    unchecked = (f'<p class="note">Ocean Safe\'s {e(UNCHECKED[key])} beach records are compiled from county, State and published sources '
                 "and have not yet been checked in person. Our Kauaʻi records have.</p>" if key in UNCHECKED else "")
    faq_html = ('<section class="faq grp"><h2>Questions visitors ask</h2><dl>'
                + "".join(f"<dt>{e(q)}</dt><dd>{e(t)}</dd>" for q, t in qa) + "</dl></section>")
    same = [o for o in others if o["island"] == key and o is not p]
    rest = [o for o in others if o["island"] != key][:4]
    more = "".join(f'<a class="row" href="/compare/{slug(o)}"><span class="rdot rn"></span><span class="rmain"><span class="rnm">'
                   f'{e(o["qa"])} vs {e(o["qb"])}</span><span class="rd">{e(ISLANDS[o["island"]]["label"])}</span></span>'
                   '<span class="rarrow">→</span></a>' for o in same + rest)
    return T.HEAD.format(title=e(title), desc=e(desc), url=url, og=e(og), ld=json.dumps(ld, ensure_ascii=False), style=style, robots="") + f"""<body>
<div class="wrap">
<header class="top"><a href="/?island={isl['app']}"><span class="logo">≈</span><span class="brand">Ocean Safe<small>{e(isl['label'])} Beach vs Beach</small></span></a></header>
<nav class="crumb"><a href="/">Home</a> &rsaquo; <a href="/compare/">Beach vs beach</a> &rsaquo; {e(og)}</nav>
<h1>{e(A)} vs {e(B)}</h1>
<p class="lede">{e(v)}</p>
<p class="upd">Updated {date_words()} by Ocean Safe. Lifeguard hours, parking rules and access change, so check the links under "Where this comes from".</p>
<div class="grp"><h2>Today at both beaches</h2>
{READINGS.format(pa=pa, pb=pb, na=e(A), nb=e(B))}
</div>
<div class="grp"><h2>Which one to pick</h2>
<div class="picks">{pick(A, p['pick_a'])}{pick(B, p['pick_b'])}</div>
<p class="note">These lines restate the two beach records. They are not a forecast and not a verdict on today. Ask a lifeguard on the day.</p>
</div>
<div class="grp"><h2>Side by side</h2>
{table}
{unchecked}
</div>
<div class="grp"><h2>Known hazards</h2>
{hz}
</div>
<div class="grp"><h2>On the day you go</h2>
<ul class="list">
<li>Read the <a href="{T.NWS}" rel="noopener">National Weather Service Honolulu</a> surf forecast for the shore you picked, and look for an advisory or warning.</li>
<li>Pick a beach with a lifeguard tower and ask the guards where to get in.</li>
<li>Watch the water for a few full minutes before you go in. If in doubt, stay out.</li>
</ul></div>
{faq_html}
<a class="cta" href="/?island={isl['app']}">See both beaches live in Ocean Safe →<small>Today's conditions for {e(isl['label'])} beaches. Free, no signup</small></a>
<div class="grp"><h2>More beach vs beach</h2>{more}</div>
<div class="grp"><h2>Where this comes from</h2><ul class="list">
<li>Lifeguard towers and hours: the county ocean safety office and the State's <a href="{T.STATE_LIST}" rel="noopener">list of lifeguarded beaches</a>.</li>
<li>Season lines by shore: <a href="{S.STATE_SEASONS}" rel="noopener">Hawaiʻi's Surf Seasons</a>, Hawaiʻi Ocean Safety, State of Hawaiʻi.</li>
<li>Advisory and warning sizes: <a href="{S.NWS_SURF}" rel="noopener">High Surf Advisory and Warning criteria</a>, National Weather Service Honolulu.</li>
<li>Reef, entry, stream, parking and hazards: Ocean Safe's own record for <a href="{pa}">{e(A)}</a> and <a href="{pb}">{e(B)}</a>.</li>
<li>Distance: straight line between the two beach records.</li>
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
    ld = {"@context": "https://schema.org", "@graph": [
        {"@type": "CollectionPage", "name": "Hawaiʻi beach vs beach", "url": url, "dateModified": TODAY,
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
                         desc="Two Hawaiʻi beaches side by side: lifeguard hours, reef, hazards, parking, the usual season pattern "
                              "and today's readings. Kauaʻi, Oʻahu, Maui and Hawaiʻi Island.",
                         url=url, og="Hawaiʻi beach vs beach", ld=json.dumps(ld, ensure_ascii=False), style=style, robots="") + f"""<body>
<div class="wrap">
<header class="top"><a href="/"><span class="logo">≈</span><span class="brand">Ocean Safe<small>Beach vs Beach</small></span></a></header>
<nav class="crumb"><a href="/">Home</a> &rsaquo; Beach vs beach</nav>
<h1>Hawaiʻi beach vs beach</h1>
<p class="lede">A page here puts two beaches side by side: lifeguard hours, reef, hazards, parking, and what the State says that shore usually does in winter and summer, with today's wave height and wind for both. {len(PAIRS)} pairs so far, {len(PAIRS) // 4} on each island. We compare facts and don't certify any beach as safe.</p>
<p class="upd">Updated {date_words()} by Ocean Safe.</p>
{groups}
<div class="grp"><h2>Before you pick</h2>
<ul class="list">
<li>The usual pattern by shore is on <a href="/seasons/">beaches by season</a>.</li>
<li>Today's readings by island: <a href="/today/">Kauaʻi</a>, <a href="/oahu/today/">Oʻahu</a>, <a href="/maui/today/">Maui</a>, <a href="/big-island/today/">Hawaiʻi Island</a>.</li>
<li>For advisories and warnings, read the <a href="{T.NWS}" rel="noopener">National Weather Service Honolulu</a>. On the sand, ask a lifeguard.</li>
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
            cache[key] = {b["id"]: b for b in S.beaches_for(key)}
        for bid in (p["a"], p["b"]):
            if bid not in cache[key]:
                raise ValueError(f"{slug(p)}: no beach record '{bid}' on {key}")
        path = f"compare/{slug(p)}.html"
        if path in pages:
            raise ValueError(f"{path}: two pairs make the same page")
        pages[path] = compare_page(p, cache[key], style, PAIRS)
        urls.append(f"{SITE}/compare/{slug(p)}")
    pages["compare/index.html"] = hub(style)
    urls.append(f"{SITE}/compare/")
    for path, page in pages.items():
        T.check(path, page)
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
