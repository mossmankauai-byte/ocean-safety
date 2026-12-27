#!/usr/bin/env python3
"""Beach list pages: each list is one stated fact from the beach records.

Pages at /<island>/best/<slug>, plus a hub at /<island>/best/. They answer the list
searches visitors make before a trip ("oahu beaches with lifeguards", "waikiki beach
conditions today") with the beaches whose own record carries the fact.

How a page is made
  * Every list is defined by one fact read from data/<island>.js: the lifeguard
    field, a reef or breakwater in front, a listed activity, the direction the
    beach faces, or the place. The page says what the fact is in its first lines.
  * Oahu and Maui records have not had a local human review, so these pages state
    facts and never a judgment: no "best", no kid flag, never "safe".
  * Lifeguard hours and hazard lines go through the today builder's helpers
    (T.lg_text, T.clean), which reword verdicts and drop incident counts.
  * The winter line for north and west facing beaches is quoted from the State
    of Hawaii surf seasons page, through the season builder.
  * The same banned word check as the beach pages runs on every page.

Usage:
    python3 scripts/build_best_pages.py            # write pages and sitemap
    python3 scripts/build_best_pages.py --check    # build in memory, write nothing
"""
import datetime
import collections
import re
import json
import pathlib
import sys

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
import build_today_pages as T  # noqa: E402
from title_fit import fit  # noqa: E402
import build_season_pages as S  # noqa: E402
import prerender_conditions as P  # noqa: E402

ROOT, SITE, TODAY, e = T.ROOT, T.SITE, T.TODAY, T.e
WAIKIKI = ("waikiki", "kuhio_beach", "duke_kahanamoku", "fort_derussy", "grays_beach", "queens_surf", "kaimana")


def full(b):
    return b.get("lg") == "full_time"


def warn(b):
    return bool(b.get("warning_only"))


def does(b, intent):
    return intent in b.get("intents", [])


def island_lists(k, lab):
    """The five lists every island gets. Each is defined by one fact from the beach records."""
    return [
        dict(slug=f"{k}-beaches-with-lifeguards",
             h1=f"{lab} beaches with lifeguards",
             title=f"{lab} beaches with lifeguards: every tower and its hours",
             short="With a lifeguard tower",
             fact="have a county lifeguard tower listed in their record, full time or part of the year",
             pick=lambda b: T.guarded(b),
             order=lambda b: (not full(b), b["r"], S.nm(b))),
        dict(slug=f"{k}-beaches-for-kids-and-toddlers",
             h1=f"{lab} beaches for kids and toddlers: lifeguard tower and a reef in front",
             title=f"{lab} beaches for kids and toddlers: a full time lifeguard and a reef in front",
             short="Lifeguard tower and a reef in front",
             fact=("have a full time county lifeguard tower, a reef, breakwater or bay in front of the sand, "
                   "and no hazard warning in the app"),
             pick=lambda b: full(b) and T.sheltered(b) and not warn(b),
             order=lambda b: (b["r"], S.nm(b))),
        dict(slug=f"{k}-snorkeling-beaches",
             h1=f"{lab} snorkeling beaches",
             title=f"{lab} snorkeling beaches: lifeguard hours and the hazard at each",
             short="Listed for snorkeling",
             fact="list snorkeling as an activity in their record",
             pick=lambda b: does(b, "snorkel"),
             order=lambda b: (not T.guarded(b), warn(b), S.nm(b))),
        dict(slug=f"{k}-swimming-beaches",
             h1=f"{lab} swimming beaches with a full time lifeguard",
             title=f"{lab} swimming beaches with a full time lifeguard and no hazard warning",
             short="Swimming, full time lifeguard",
             fact="list swimming as an activity, have a full time county lifeguard tower and carry no hazard warning in the app",
             pick=lambda b: does(b, "swim") and full(b) and not warn(b),
             order=lambda b: (b["r"], S.nm(b))),
        dict(slug=f"{k}-sunset-beaches",
             h1=f"{lab} sunset beaches: the ones that face west",
             title=f"{lab} sunset beaches: which beaches face west",
             short="Faces west",
             fact=("face west, between southwest and northwest by the direction in their record. "
                   "That is the side of the sky where the sun sets all year in Hawaiʻi"),
             pick=lambda b: S.shore(b) == "west",
             order=lambda b: (not T.guarded(b), S.nm(b))),
    ]


def text(b):
    return f"{b.get('tip') or ''} {b.get('danger') or ''}"


def activity_lists(k, lab):
    """Lists by what people want to do. A list is built only on an island with three or more beaches that meet the fact."""
    ids = LEARN.get(k, ())
    out = []
    if len(ids) >= 3:
        out.append(dict(slug=f"{k}-beginner-surf-beaches",
                        h1=f"{lab} beginner surf beaches",
                        title=f"{lab} beginner surf beaches: where people learn, lifeguard hours and the hazard at each",
                        short="Beginner surf",
                        fact="have a record that names a beginner or learn to surf break",
                        pick=lambda b: b["id"] in ids,
                        order=lambda b: (warn(b), not T.guarded(b), S.nm(b)), say="surf"))
    if k != "big-island":
        out.append(dict(slug=f"{k}-boogie-boarding-beaches",
                        h1=f"{lab} boogie boarding beaches, and what the shorebreak does at each",
                        title=f"{lab} boogie boarding beaches: the shorebreak, lifeguards and hazards at each",
                        short="Boogie boarding and bodysurfing",
                        fact="have a record that names boogie boarding or bodysurfing. Several of those records say it is for experienced riders only",
                        pick=lambda b: bool(BOARD.search(text(b))),
                        order=lambda b: (warn(b), not T.guarded(b), S.nm(b)), say="board"))
    if k != "maui":
        out.append(dict(slug=f"{k}-tide-pools",
                        h1=f"{lab} tide pools: beaches with pools to look in",
                        title=f"{lab} tide pools: which beaches have them, lifeguards and the hazard at each",
                        short="Tide pools",
                        fact="list tide pools in their record",
                        pick=lambda b: does(b, "tidepools"),
                        order=lambda b: (warn(b), not T.guarded(b), S.nm(b)), say="pools"))
    if k == "big-island":
        out.append(dict(slug="big-island-black-sand-beaches",
                        h1="Big Island black sand beaches, and the green one",
                        title="Big Island black sand beaches: Punaluʻu, Pohoiki, Kehena, Pololū and the green sand beach",
                        short="Black and green sand",
                        fact="have a record that names black or green sand. All of them carry a hazard warning, so these are places to see, not to swim",
                        pick=lambda b: b["id"] in SAND,
                        order=lambda b: (SAND.index(b["id"])), say="sand"))
    return out


# Beaches whose own record names a beginner or learn to surf break (read Dec 21 2026).
LEARN = {"maui": ("launiupoko", "ukumehame", "kihei_cove_park"), "oahu": ("waikiki", "white_plains", "chuns_reef")}
SAND = ("punaluu", "pohoiki", "kehena", "pololu", "papakolea")
BOARD = re.compile(r"body ?board|boogie|body ?surf", re.I)
SAY = {"surf": re.compile(r"beginner|learn|lesson|longboard", re.I), "board": BOARD,
       "pools": re.compile(r"tide ?pool|\bpools?\b|ponds?", re.I), "sand": re.compile(r"black.sand|green.sand|youngest", re.I)}


def said(b, kind):
    """The record's own sentence about the activity, cleaned for a page. Empty when it has none fit to print."""
    lines = [x for x in T.SENT.split(T.clean(b.get("tip") or "") + " " + T.clean(b.get("danger") or ""))
             if SAY[kind].search(x) and not DEATHS.search(x) and not re.search(r"\bsafe|\bbest\b|injur|spin(?:e|al)|necks?\b", x, re.I)]
    if not lines and kind == "pools":       # listed for tide pools, but no sentence says more: use the record's first line
        lines = [x for x in T.SENT.split(T.clean(b.get("tip") or "")) if not DEATHS.search(x) and not re.search(r"\b(safe|best\b)", x, re.I)][:1]
    return T.end(T.sentences(" ".join(lines), 230)) if lines else ""


# One entry per page. `fact` is the sentence that defines the list; `pick` applies it.
LISTS = {
    "oahu": island_lists("oahu", "Oʻahu") + activity_lists("oahu", "Oʻahu") + [
        dict(slug="waikiki-beaches",
             h1="Waikīkī beaches: conditions today and lifeguard hours",
             title="Waikīkī beach conditions today: each Waikīkī beach, its lifeguard hours and the hazard",
             short="Waikīkī",
             fact="are on the Waikīkī shore, from Fort DeRussy to Kaimana",
             pick=lambda b: b["id"] in WAIKIKI,
             order=lambda b: WAIKIKI.index(b["id"])),
    ],
    "maui": island_lists("maui", "Maui") + activity_lists("maui", "Maui"),
    "kauai": island_lists("kauai", "Kauaʻi") + activity_lists("kauai", "Kauaʻi"),
    "big-island": island_lists("big-island", "Hawaiʻi Island") + activity_lists("big-island", "Hawaiʻi Island"),
}

ISLANDS = {k: S.ISLANDS[k] for k in LISTS}
AGENCY = {**{k: (v["agency"], v["agency_url"]) for k, v in T.ISLANDS.items()},
          "kauai": ("Kauaʻi Ocean Safety Bureau", "https://www.kauai.gov/Government/Departments-Agencies/Fire-Department/Ocean-Safety-Bureau"),
          "big-island": ("Hawaiʻi County Ocean Safety", "")}
# Kauaʻi records are kept by hand on island. The others carry the note until someone local has gone through them.
REVIEWED = {"kauai"}
NOTE = re.compile(r"\s*\([^()]*\b(?:draft|WRONG|verify)\b[^()]*\)", re.I)


def lg(b):
    """Lifeguard hours from the record, minus the editing notes some hand kept records carry."""
    return re.sub(r"~\s*", "about ", NOTE.sub("", T.lg_text(b))).strip()


def has_page(key, b):
    return (ROOT / (S.ISLANDS[key]["page"](b["id"]).lstrip("/") + ".html")).exists()


def members(key, beaches, L):
    """The beaches on a list. One whose park is closed by the agency that runs it (park_closed on the record) is on none."""
    return sorted([b for b in beaches if L["pick"](b) and not b.get("park_closed")], key=L["order"])


def left_out(beaches, L):
    """A line for the beaches a list would hold if their park were open, with who closed it and when. '' when there are none."""
    shut = [b for b in beaches if L["pick"](b) and b.get("park_closed")]
    said = "; ".join(f"{S.nm(b)} ({P.shut_words(b)})" for b in shut)
    lines = [f"Left out while the park is closed until further notice: {said}."] if shut else []
    if L["slug"].endswith("-beaches-with-lifeguards"):      # a tower on the State list that nobody staffs for now
        lines += [x for x in (T.tower_shut(beaches),) if x]
    return " ".join(lines)


def lists_for(key, beaches):
    """{beach id: [(short label, url path)]}, for the link back on each today page."""
    out = {}
    for L in LISTS.get(key, []):
        for b in members(key, beaches, L):
            out.setdefault(b["id"], []).append((L["h1"].split(":")[0], f"/{key}/best/{L['slug']}"))
    return out


def names(rows):
    out = [S.nm(b) for b in rows]
    return ", ".join(out[:-1]) + " and " + out[-1] if len(out) > 1 else (out[0] if out else "")


DEATHS = re.compile(r"\b(drown\w*|die[sd]?|death\w*|fatal\w*|killed|rescue\w*)\b", re.I)


def hazard(b):
    """The record's hazard line through T.clean, minus any sentence about deaths: a list row states the hazard, not a toll."""
    text = " ".join(x for x in T.SENT.split(T.clean(b.get("danger") or b.get("tip"))) if not DEATHS.search(x) and not re.search(r"\bsafe", x, re.I))
    return T.end(T.sentences(text, 170)) if text.strip() else "See the beach page."


def human(iso):
    d = datetime.date.fromisoformat(iso)
    return f"{d.strftime('%B')} {d.day}, {d.year}"


def hours_summary(rows):
    n = collections.Counter(lg(b) for b in rows)
    common = max(n, key=lambda t: (n[t], t == "8am to 6:30pm daily"))   # a tie keeps the City's standard hours first
    same = [b for b in rows if lg(b) == common]
    other = [b for b in rows if lg(b) != common]
    s = (f"All {len(rows)} with a lifeguard tower list {common}." if not other
         else f"{len(same)} of the {len(rows)} with a lifeguard tower list {common}.")
    plain = {re.sub(r"\s*\([^()]*\)", "", lg(b)).rstrip(".") for b in rows}      # hours without the source or tower note
    if other and len(plain) == 1:                  # same hours at every tower: one plain sentence, not a split list
        return f"All {len(rows)} with a lifeguard tower list {plain.pop()}."
    if other:
        s += " The others: " + "; ".join(f"{S.nm(b)}, {lg(b).rstrip('.')}" for b in other) + "."
    return s


def faqs(key, isl, L, rows, all_b):
    lab = isl["label"]
    n = len(rows)
    out = [(f"Which {lab} beaches does this list include?" if L["slug"] != "waikiki-beaches" else "Which beaches are on Waikīkī?",
            f"{n} {lab} beaches in OceanSafe's records {L['fact']}: {names(rows)}. "
            "That is a fact from the beach records, not a recommendation.")]
    guarded = [b for b in rows if T.guarded(b)]
    if guarded:
        out.append((f"What are the lifeguard hours at these beaches?",
                    hours_summary(guarded) + f" Hours come from {AGENCY[key][0]} and the State list, and can change. "
                    "Check the tower when you arrive."))
    north = [b for b in rows if S.shore(b) == "north"]
    west = [b for b in rows if S.shore(b) == "west"]
    if north:
        out.append((f"Is the {lab} north shore rough in winter?",
                    f"The State of Hawaiʻi's winter line for north facing shores, November through April, is "
                    f"\"{S.SEASONS['winter']['lines']['north']}\" On this list that applies to {names(north)}. "
                    + ("The National Weather Service Honolulu issues a High Surf Advisory for north facing shores at 15 foot faces."
                       if key == "oahu" else "Read the National Weather Service Honolulu surf forecast before you go.")))
    if west:
        out.append((f"Do west facing {lab} beaches get big surf in winter?",
                    f"The State of Hawaiʻi's winter line for west facing shores, November through April, is "
                    f"\"{S.SEASONS['winter']['lines']['west']}\" On this list that applies to {names(west)}. "
                    "Read the National Weather Service Honolulu surf forecast before you go."))
    if L["slug"] == f"{key}-beaches-for-kids-and-toddlers":
        out.append(("Does OceanSafe rank beaches for children?",
                    "No. This list only shows beaches whose record has a full time lifeguard tower, a reef, breakwater or bay in "
                    "front, and no hazard warning. Conditions change by the hour, so read today's numbers on the beach pages, "
                    "swim near the tower and keep small children within arm's reach."))
    if L["slug"] == f"{key}-snorkeling-beaches":
        hb = [b for b in rows if b["id"] == "hanauma_bay"]
        sc = [b for b in rows if b["id"] == "sharks_cove"]
        if hb and sc:
            out.append(("Hanauma Bay or Sharks Cove?",
                        f"The records differ on three facts. Hanauma Bay: {lg(hb[0]).rstrip('.')}; it faces south. "
                        f"Sharks Cove: {lg(sc[0]).rstrip('.')}; it faces north, so the State's winter surf line applies. "
                        "Both carry a hazard warning in the app. Read today's wave height for each before you choose."))
    if L.get("say") == "surf":
        out.append((f"Where do beginners surf on {lab}?",
                    " ".join(f"{S.nm(b)}: {said(b, 'surf')}" for b in rows if said(b, "surf"))
                    + " Take a lesson, stay clear of swimmers and other boards, and check the wave height first."))
    if L.get("say") == "board":
        out.append((f"Is shorebreak a problem for boogie boarding on {lab}?",
                    "Yes. Shorebreak is a wave that breaks right on the sand, and it can throw a rider onto the bottom even when it looks small. "
                    f"{sum(1 for b in rows if warn(b))} of the {n} beaches here carry a hazard warning in the app. Ask the lifeguard before you go in."))
    if L.get("say") == "pools":
        out.append(("What tide is right for tide pools?",
                    "Low tide, on a day with small surf. Check the tide time and the wave height the same morning. Waves can wash over the "
                    "rocks without warning, so keep facing the ocean and stay off wet, dark rock. Look, and leave the animals where they are."))
    if L.get("say") == "sand":
        out.append(("Can you swim at the Big Island's black sand beaches?",
                    "All five here carry a hazard warning in the app for strong currents, shorebreak or both. None has a lifeguard on duty for now: "
                    "the County station at Punaluʻu is closed (December 2026). Read each one's hazard line and go for the sand and the view."))
        out.append(("Can you take black sand home?",
                    "No. Hawaiʻi law (HRS 171-58.5 and 205A-44) prohibits taking sand from the shoreline, apart from narrow exceptions."))
    if L["slug"] == "waikiki-beaches":
        out.append(("What are Waikīkī water conditions today?",
                    "Each Waikīkī beach has its own page with today's wave height, wind, UV and rain for that spot. "
                    "Tap a beach above. For surf advisories, read the National Weather Service Honolulu forecast."))
    if L["slug"] == f"{key}-sunset-beaches":
        tagged = [b for b in all_b if does(b, "sunset") and not L["pick"](b)]
        out.append(("Why are some sunset spots not on this list?",
                    f"This list only uses the direction in the record. {len(tagged)} other {lab} records list sunsets as an "
                    "activity but face south or north, so the sun sets to one side rather than straight out over the water."))
    return out


def page(key, isl, L, rows, all_b, style):
    show = "snorkel" if L["slug"].endswith("snorkeling-beaches") else "swim" if L["slug"].endswith("swimming-beaches") else ""
    map_li = (f'<li><a href="/?island={isl["app"]}&amp;show={show}">{e(isl["label"])} map with the {show} filter on</a></li>' if show else "")
    map_li += "".join(f'<li><a href="/?island={isl["app"]}&amp;beach={b["id"]}">{e(S.nm(b))}: conditions today</a></li>' for b in rows)
    map_html = ('<div class="grp"><h2>Beach conditions today for each one</h2>'
                '<p class="note">Each link opens the free OceanSafe map on that exact beach, with today\'s readings. No sign in.</p>'
                f'<ul class="list">{map_li}</ul></div>') if map_li else ""
    lab = isl["label"]
    url = f"{SITE}/{key}/best/{L['slug']}"
    qa = faqs(key, isl, L, rows, all_b)
    title = f"{L['title']} | OceanSafe"
    desc = (f"{len(rows)} {lab} beaches {L['fact'].split('. ')[0]}. Lifeguard hours and the known hazard for each, "
            "with today's conditions one tap away. Facts from the beach records, not a ranking.")
    og = L["h1"]
    ld = {"@context": "https://schema.org", "@graph": [
        {"@type": "CollectionPage", "name": og, "url": url, "dateModified": TODAY,
         "isPartOf": {"@type": "WebSite", "name": "OceanSafe", "url": SITE + "/"},
         "about": {"@type": "Place", "name": f"{lab}, Hawaiʻi"}},
        {"@type": "BreadcrumbList", "itemListElement": [
            {"@type": "ListItem", "position": 1, "name": "Home", "item": SITE + "/"},
            {"@type": "ListItem", "position": 2, "name": f"{lab} beach lists", "item": f"{SITE}/{key}/best/"},
            {"@type": "ListItem", "position": 3, "name": og, "item": url}]},
        {"@type": "ItemList", "itemListElement": [
            {"@type": "ListItem", "position": n + 1, "name": S.nm(b), "url": f"{SITE}{isl['page'](b['id'])}"}
            for n, b in enumerate(rows)]},
        {"@type": "FAQPage", "mainEntity": [
            {"@type": "Question", "name": q, "acceptedAnswer": {"@type": "Answer", "text": a}} for q, a in qa]}]}

    items = ""
    for b in rows:
        sh = S.shore(b)
        bits = [T.clean(b["r"]), lg(b)]
        if T.sheltered(b): bits.append("Reef or breakwater in front")
        if sh in ("north", "west"): bits.append(f"{sh.capitalize()} facing: big surf is common in winter")
        line = f'<span class="rd">{e(" · ".join(bits))}</span>'
        about = said(b, L["say"]) if L.get("say") else ""
        if about: line += f'<span class="rd" style="display:block;margin-top:3px">{e(about)}</span>'
        if warn(b): line += f'<span class="rd hz">Hazard warning: {e(hazard(b))}</span>'
        if b["id"] in T.LIST_NOTES: line += f'<span class="rd hz">{e(T.LIST_NOTES[b["id"]])}</span>'
        items += (f'<a class="row" href="{isl["page"](b["id"])}"><span class="rdot {"ra" if warn(b) else "rn"}"></span>'
                  f'<span class="rmain"><span class="rnm">{e(S.nm(b))}</span>{line}</span><span class="rarrow">→</span></a>')
    winter = ""
    shores = [s for s in ("north", "west") if any(S.shore(b) == s for b in rows)]
    if shores:
        winter = ('<div class="grp"><h2>In winter, November through April</h2>'
                  + "".join(f'<blockquote class="q">{e(S.SHORE_LABEL[s])}: {e(S.SEASONS["winter"]["lines"][s])}'
                            f'<cite>Hawaiʻi Ocean Safety, State of Hawaiʻi</cite></blockquote>' for s in shores)
                  + f'<p class="note">More in <a href="/seasons/{key}-beaches-in-winter">{e(lab)} beaches in winter</a>.</p></div>')
    faq_html = ('<section class="faq grp"><h2>Questions visitors ask</h2><dl>'
                + "".join(f"<dt>{e(q)}</dt><dd>{e(a)}</dd>" for q, a in qa) + "</dl></section>")
    agency_html = (f'<a href="{AGENCY[key][1]}" rel="noopener">{e(AGENCY[key][0])}</a>' if AGENCY[key][1] else e(AGENCY[key][0]))
    review_note = ("Check the lifeguard tower and posted signs when you arrive." if key in REVIEWED else
                   f"{e(lab)} records have not had a local human review yet, so check the lifeguard tower and posted signs when you arrive.")
    others = " &middot; ".join(f'<a href="/{key}/best/{o["slug"]}">{e(o["h1"].split(":")[0])}</a>'
                               for o in LISTS[key] if o["slug"] != L["slug"])
    left = left_out(all_b, L)
    left_html = f'<p class="note">{e(left)}</p>\n' if left else ""
    return T.HEAD.format(title=e(fit(title)), desc=e(desc), url=url, og=e(og), ld=json.dumps(ld, ensure_ascii=False),
                         style=style, robots="") + f"""<body>
<div class="wrap">
<header class="top"><a href="/?island={isl['app']}"><img class="logo" src="/icons/logo-128.webp" width="42" height="42" alt=""><span class="brand">OceanSafe<small>{e(lab)} Beach Lists</small></span></a></header>
<nav class="crumb"><a href="/">Home</a> &rsaquo; <a href="/{key}/best/">{e(lab)} beach lists</a> &rsaquo; {e(L['short'])}</nav>
<h1>{e(L['h1'])}</h1>
<p class="lede">{len(rows)} {e(lab)} beaches in OceanSafe's records {e(L['fact'])}: {e(names(rows))}. Each one links to its page with today's wave height, wind and lifeguard hours.</p>
<p class="upd">Updated {human(TODAY)}</p>
<p class="note">These are facts from the beach records, not a recommendation or a ranking. {review_note}</p>
{left_html}<div class="legend">
  <span><span class="sw" style="background:#0f4c5c"></span> Beach page</span>
  <span><span class="sw a"></span> Carries a hazard warning in the app</span>
</div>
<div class="grp">{items}</div>
{winter}
<div class="grp"><h2>On the day you go</h2>
<ul class="list">
<li>Read the <a href="https://www.weather.gov/hfo/" rel="noopener">National Weather Service Honolulu</a> surf forecast and look for an advisory or warning.</li>
<li>Swim near a lifeguard tower and ask the guards where to get in.</li>
<li>Watch the water for a few full minutes before you go in.</li>
</ul></div>
{map_html}
{faq_html}
<a class="cta" href="/?island={isl['app']}">See {e(lab)} beaches live in OceanSafe →<small>Today's conditions for all {len(all_b)} {e(lab)} beaches in the app. Free, no signup</small></a>
<div class="grp"><h2>Where this comes from</h2><ul class="list">
<li>Lifeguard towers and hours: {agency_html} and the State of Hawaiʻi <a href="{T.STATE_LIST}" rel="noopener">list of lifeguarded beaches</a>.</li>
<li>Winter surf lines: <a href="{S.STATE_SEASONS}" rel="noopener">Hawaiʻi's Surf Seasons</a>, Hawaiʻi Ocean Safety, State of Hawaiʻi.</li>
<li>Activities, the direction a beach faces, reefs in front and hazard warnings: OceanSafe's own beach records.</li>
</ul></div>
<footer>
<p><strong>OceanSafe</strong> is a free, no-login ocean guide for Hawaiʻi visitors. We describe conditions and patterns and don't certify any beach as safe. Always follow posted signs, county lifeguards, and <a href="https://www.weather.gov/hfo/" rel="noopener">weather.gov</a>.</p>
<p style="margin-top:8px">More {e(lab)} lists: {others} &middot; <a href="{isl['hub']}">{e(lab)} beaches today</a> &middot; <a href="/seasons/{key}-beaches-in-winter">{e(lab)} in winter</a></p>
</footer>
</div>
</body>
</html>
"""


def hub(key, isl, made, style):
    lab = isl["label"]
    url = f"{SITE}/{key}/best/"
    ld = {"@context": "https://schema.org", "@graph": [
        {"@type": "CollectionPage", "name": f"{lab} beach lists", "url": url, "dateModified": TODAY,
         "isPartOf": {"@type": "WebSite", "name": "OceanSafe", "url": SITE + "/"}},
        {"@type": "ItemList", "itemListElement": [
            {"@type": "ListItem", "position": n + 1, "name": L["h1"], "url": f"{SITE}/{key}/best/{L['slug']}"}
            for n, (L, _) in enumerate(made)]}]}
    rows = "".join(f'<a class="row" href="/{key}/best/{L["slug"]}"><span class="rdot rn"></span><span class="rmain">'
                   f'<span class="rnm">{e(L["h1"])}</span><span class="rd">{len(r)} {e(lab)} records that {e(L["fact"].split(". ")[0])}</span></span>'
                   '<span class="rarrow">→</span></a>' for L, r in made)
    return T.HEAD.format(title=e(f"{lab} beach lists: lifeguards, snorkeling, swimming, sunsets" + (" and Waikīkī" if key == "oahu" else "") + " | OceanSafe"),
                         desc=e(f"{lab} beaches grouped by one fact from the beach records: lifeguard towers, a reef in front, "
                                "snorkeling, swimming, which way they face. Not a ranking."),
                         url=url, og=e(f"{lab} beach lists"), ld=json.dumps(ld, ensure_ascii=False), style=style, robots="") + f"""<body>
<div class="wrap">
<header class="top"><a href="/?island={isl['app']}"><img class="logo" src="/icons/logo-128.webp" width="42" height="42" alt=""><span class="brand">OceanSafe<small>{e(lab)} Beach Lists</small></span></a></header>
<h1>{e(lab)} beach lists</h1>
<p class="lede">Each list groups {e(lab)} beaches by one fact from their record, such as a lifeguard tower or a reef in front. They are not a ranking. Every row links to a page with today's conditions.</p>
<p class="upd">Updated {human(TODAY)}</p>
<div class="grp">{rows}</div>
<footer><p><strong>OceanSafe</strong> is a free, no-login ocean guide for Hawaiʻi visitors. We don't certify any beach as safe. Always follow posted signs, county lifeguards, and <a href="https://www.weather.gov/hfo/" rel="noopener">weather.gov</a>.</p>
<p style="margin-top:8px"><a href="{isl['hub']}">{e(lab)} beaches today</a> &middot; <a href="/seasons/">Beaches by season</a></p></footer>
</div>
</body>
</html>
"""


EXTRA_STYLE = S.EXTRA_STYLE + (".upd{font-size:13px;font-weight:600;color:#0f4c5c;margin-top:8px}"
                               ".rd.hz{display:block;color:#92400e;margin-top:3px}\n")


def build():
    """{path: html} for every list page and hub, and the URLs for the sitemap."""
    style = T.hub_style() + EXTRA_STYLE
    pages, urls = {}, []
    for key, isl in ISLANDS.items():
        beaches = [b for b in S.beaches_for(key) if isinstance(b.get("lat"), (int, float)) and has_page(key, b)]
        made = []
        for L in LISTS[key]:
            rows = members(key, beaches, L)
            if not rows: sys.exit(f"{key}/{L['slug']}: no beach meets the fact")
            pages[f"{key}/best/{L['slug']}.html"] = page(key, ISLANDS[key], L, rows, beaches, style)
            urls.append(f"{SITE}/{key}/best/{L['slug']}")
            made.append((L, rows))
        pages[f"{key}/best/index.html"] = hub(key, isl, made, style)
        urls.append(f"{SITE}/{key}/best/")
    return pages, urls


def link_today_pages():
    """Rewrite the "On these lists" chips on each Maui and Oʻahu beach page, leaving the rest of the page alone."""
    n = 0
    for key, isl in T.ISLANDS.items():
        for bid, links in lists_for(key, [b for b in S.beaches_for(key) if isinstance(b.get("lat"), (int, float))]).items():
            p = ROOT / key / "today" / f"{bid}.html"
            if not p.exists():
                continue
            old = p.read_text(encoding="utf-8")
            block = (f'<div class="crosslinks">\n  <div class="lbl">On these {T.e(isl["label"])} beach lists</div>\n  <div class="chips">'
                     + "".join(f'<a class="chip" href="{u}">{T.e(t)}</a>' for t, u in links) + "</div>\n</div>\n")
            bare = re.sub(r'<div class="crosslinks">\n  <div class="lbl">On these [^<]*</div>\n.*?</div>\n</div>\n', "", old, flags=re.S)
            new = re.sub(r'(<div class="crosslinks">\n  <div class="lbl">More [^<]*</div>\n.*?</div>\n</div>\n)',
                         lambda m: m[1] + block, bare, count=1, flags=re.S)
            assert block in new, f"{p}: no place for the list chips"
            if new != old:
                p.write_text(new, encoding="utf-8")
                n += 1
    return n


def main():
    write = "--check" not in sys.argv
    pages, urls = build()
    for p, h in pages.items():
        T.check(p, h)
    if write:
        for p, h in pages.items():
            (ROOT / p).parent.mkdir(parents=True, exist_ok=True)
            T.write_page(ROOT / p, h)
        added = T.update_sitemap(urls)
        print(f"built {len(pages)} list pages; {added} new sitemap entries; {link_today_pages()} beach pages relinked")
    else:
        print(f"check passed: {len(pages)} list pages")


if __name__ == "__main__":
    main()
