#!/usr/bin/env python3
"""Pages that answer "is there one map for all of this" and "what is open today".

  /hawaii-map/                       one page that counts every layer of the map, per island
  /<island>/markets/today            farmers markets open today and tomorrow, with the date in the answer
  /<island>/activities/rainy-day     places marked indoors or fine in rain, plus today's markets

Every row links to the live map opened on that exact place. The day pages are rebuilt each
morning by .github/workflows/daily-freshness.yml, and they say the date they were built for,
so a stale copy can be told apart from a fresh one.

Records come from scripts/export_places.mjs and netlify/functions/data/*.json. Nothing here
calls the network, names a paid offer or gives a verdict on a beach.

  python3 scripts/build_map_pages.py            write the pages and add them to the sitemap
  python3 scripts/build_map_pages.py --check    build in memory and run the house rule check
"""
import datetime
import json
import pathlib
import sys

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
import build_today_pages as T  # noqa: E402
import build_season_pages as S  # noqa: E402
import build_shore_pages as SH  # noqa: E402
import build_place_pages as PP  # noqa: E402

ROOT, SITE, e = T.ROOT, T.SITE, T.e
DATA_KEY = SH.DATA_KEY
DAYS = PP.DAYS
# The day in Hawaiʻi (UTC minus 10, no daylight time), not the day on the build machine.
NOW = datetime.datetime.now(datetime.timezone.utc) - datetime.timedelta(hours=10)
DAY = NOW.date()
STAMP = DAY.isoformat()


def long_day(d):
    return f"{DAYS[(d.weekday() + 1) % 7]}, {d.strftime('%B')} {d.day}"


def dow(d):
    return (d.weekday() + 1) % 7


def hours(p):
    w = PP.hm(p["start_min"])
    return w + (f" to {PP.hm(p['end_min'])}" if p.get("end_min") else "")


def shell(title, desc, url, og, ld, style, crumb, body, cta, more):
    return T.HEAD.format(title=e(title), desc=e(desc), url=url, og=e(og), ld=ld, style=style, robots="") + f"""<body>
<div class="wrap">
<header class="top"><a href="/"><span class="logo">≈</span><span class="brand">Ocean Safe<small>Hawaiʻi</small></span></a></header>
<nav class="crumb">{crumb}</nav>
{body}
{cta}
<footer>
<p><strong>Ocean Safe</strong> is a free, no-login ocean guide for Hawaiʻi visitors. We describe conditions and patterns and don't certify any beach as safe. Hours and prices change, so check with the place before you go.</p>
<p style="margin-top:8px">{more}</p>
</footer>
</div>
</body>
</html>
"""


def graph(name, url, qa, items=None):
    g = [{"@type": "CollectionPage", "name": name, "url": url, "dateModified": STAMP,
          "isPartOf": {"@type": "WebSite", "name": "Ocean Safe", "url": SITE + "/"}},
         {"@type": "FAQPage", "mainEntity": [
             {"@type": "Question", "name": q, "acceptedAnswer": {"@type": "Answer", "text": a}} for q, a in qa]}]
    if items:
        g.insert(1, {"@type": "ItemList", "itemListElement": [
            {"@type": "ListItem", "position": n + 1, "name": nm, "url": u} for n, (nm, u) in enumerate(items)]})
    return json.dumps({"@context": "https://schema.org", "@graph": g}, ensure_ascii=False)


def updated():
    return f'<p class="upd">Written for {long_day(DAY)}, {DAY.year}, Hawaiʻi time</p>'


def market_row(key, p, isl):
    where = ", ".join(x for x in [PP.field(p, "address"), T.clean(p.get("r") or "")] if x)
    return (f'<a class="row" href="/?island={isl["app"]}&amp;market={p["id"]}"><span class="rdot rn"></span><span class="rmain">'
            f'<span class="rnm">{e(T.clean(p["name"]))}</span><span class="rd">{e(hours(p))}{" · " + e(where) if where else ""}</span>'
            f'</span><span class="rarrow">→</span></a>')


def said(items):
    return "; ".join(f"{T.clean(p['name'])} ({hours(p)})" for p in items)


def markets_today(key, markets, style):
    isl = S.ISLANDS[key]
    lab = isl["label"]
    url = f"{SITE}/{key}/markets/today"
    by = {d: sorted([p for p in markets if int(p["day"]) == d], key=lambda p: int(p["start_min"])) for d in range(7)}
    today, tomorrow = by[dow(DAY)], by[(dow(DAY) + 1) % 7]
    tname, mname = DAYS[dow(DAY)], DAYS[(dow(DAY) + 1) % 7]
    nxt = next(((DAYS[(dow(DAY) + k) % 7], by[(dow(DAY) + k) % 7]) for k in range(1, 8) if by[(dow(DAY) + k) % 7]), None)
    n = len(today)
    if n:
        answer = (f"{n} {lab} farmers market{'s are' if n > 1 else ' is'} open today, {long_day(DAY)}, in Ocean Safe's records: {said(today)}.")
    else:
        answer = f"No {lab} farmers market in Ocean Safe's records is open today, {long_day(DAY)}."
        if nxt: answer += f" The next ones are on {nxt[0]}: {said(nxt[1])}."
    h1 = f"{lab} farmers markets open today: {long_day(DAY)}"
    body = f'<h1>{e(h1)}</h1>\n<p class="lede">{e(answer)} Tap a market to open it on the live map.</p>\n{updated()}\n'
    if today:
        body += f'<div class="grp"><h2>Open today, {e(tname)}</h2>{"".join(market_row(key, p, isl) for p in today)}</div>\n'
    if tomorrow:
        body += f'<div class="grp"><h2>Tomorrow, {e(mname)}</h2>{"".join(market_row(key, p, isl) for p in tomorrow)}</div>\n'
    rest = [(DAYS[(dow(DAY) + k) % 7], by[(dow(DAY) + k) % 7]) for k in range(2, 7) if by[(dow(DAY) + k) % 7]]
    for name, items in rest:
        body += f'<div class="grp"><h2>{e(name)}</h2>{"".join(market_row(key, p, isl) for p in items)}</div>\n'
    qa = [(f"What farmers markets are open on {lab} today?", answer),
          (f"What farmers markets are open on {lab} tomorrow?",
           (f"Tomorrow, {mname}: {said(tomorrow)}." if tomorrow else f"None in Ocean Safe's records tomorrow, {mname}.")),
          (f"Is there a map of {lab} farmers markets?",
           f"Yes. The free Ocean Safe map shows every market next to the beaches and trails: {SITE}/?island={isl['app']} . "
           "Each market on this page links to the map opened on that market.")]
    body += '<p class="note">Days and hours are from Ocean Safe\'s records. Markets close on some holidays and in bad weather, so check with the market before you drive.</p>\n'
    body += SH.faq_block(qa)
    title = f"{lab} farmers markets open today, {long_day(DAY)} | Ocean Safe"
    desc = answer if len(answer) < 300 else answer[:297].rsplit(" ", 1)[0] + "..."
    crumb = f'<a href="/">Home</a> &rsaquo; <a href="/{key}/markets/">{e(lab)} farmers markets</a> &rsaquo; Open today'
    cta = (f'<a class="cta" href="/?island={isl["app"]}">Open the {e(lab)} map in Ocean Safe →'
           '<small>Markets, beaches, trails and today\'s conditions on one map. Free, no signup</small></a>')
    more = (f'More for {e(lab)}: <a href="/{key}/markets/">all farmers markets</a> &middot; <a href="/{key}/activities/rainy-day">rainy day ideas</a>'
            f' &middot; <a href="/{key}/trails/">trails</a> &middot; <a href="{isl["hub"]}">beaches today</a> &middot; <a href="/hawaii-map/">everything on the map</a>')
    items = [(T.clean(p["name"]), f"{SITE}/?island={isl['app']}&market={p['id']}") for p in today + tomorrow]
    return url, shell(title, desc, url, h1, graph(h1, url, qa, items), style, crumb, body, cta, more)


def rain_ok(p):
    tags = p.get("tags") or []
    return "rain_ok" in tags or "indoor" in tags


def rainy_day(key, acts, markets, style):
    isl = S.ISLANDS[key]
    lab = isl["label"]
    url = f"{SITE}/{key}/activities/rainy-day"
    picks = [p for p in acts if rain_ok(p)]
    names = ", ".join(T.clean(p["name"]) for p in picks)
    n = len(picks)
    answer = (f"{n} place{'s' if n != 1 else ''} on {lab} in Ocean Safe's records {'are' if n != 1 else 'is'} marked indoors or fine in rain: {names}."
              if n else f"Ocean Safe has no {lab} place marked indoors or fine in rain yet.")
    h1 = f"What to do on {lab} when it rains"
    rows = ""
    for p in picks:
        sub = " · ".join(x for x in [PP.KIND.get(p.get("type"), ""), PP.field(p, "price"), PP.field(p, "hours")] if x)
        rows += (f'<a class="row" href="/?island={isl["app"]}&amp;act={p["id"]}"><span class="rdot rn"></span><span class="rmain">'
                 f'<span class="rnm">{e(T.clean(p["name"]))}</span><span class="rd">{e(sub)}</span></span><span class="rarrow">→</span></a>')
    today = sorted([p for p in markets if int(p["day"]) == dow(DAY)], key=lambda p: int(p["start_min"]))
    body = f'<h1>{e(h1)}</h1>\n<p class="lede">{e(answer)} Tap a place to open it on the live map.</p>\n{updated()}\n'
    if rows:
        body += f'<div class="grp"><h2>Indoors or fine in rain</h2>{rows}</div>\n'
    if today:
        body += (f'<div class="grp"><h2>Farmers markets open today, {e(DAYS[dow(DAY)])}</h2>{"".join(market_row(key, p, isl) for p in today)}'
                 '<p class="note">Some markets close in bad weather. Check with the market before you drive.</p></div>\n')
    body += (f'<div class="grp"><h2>Before you swim after rain</h2><p class="note">Heavy rain can push brown water out of stream mouths. '
             'Lifeguards and park staff post warning signs, or close the water, for brown water. '
             f'<a href="{isl["hub"]}">See today\'s readings for each {e(lab)} beach</a>, which include yesterday\'s rain.</p></div>\n')
    qa = [(f"What can you do on {lab} when it rains?", answer),
          (f"Is there a map of rainy day places on {lab}?",
           f"Yes. Each place on this page opens on the free Ocean Safe map, next to the beaches and trails: {SITE}/?island={isl['app']} .")]
    if today:
        qa.append((f"Are any {lab} farmers markets open today?", f"Today, {long_day(DAY)}: {said(today)}. Some markets close in bad weather."))
    body += SH.faq_block(qa)
    title = f"{h1}: {n} places on one map | Ocean Safe"
    desc = answer if len(answer) < 300 else answer[:297].rsplit(" ", 1)[0] + "..."
    crumb = f'<a href="/">Home</a> &rsaquo; <a href="/{key}/activities/">{e(lab)} family activities</a> &rsaquo; Rainy day'
    cta = (f'<a class="cta" href="/?island={isl["app"]}">Open the {e(lab)} map in Ocean Safe →'
           '<small>Things to do, markets, beaches and today\'s conditions on one map. Free, no signup</small></a>')
    more = (f'More for {e(lab)}: <a href="/{key}/activities/">all family activities</a> &middot; <a href="/{key}/markets/today">markets open today</a>'
            f' &middot; <a href="/{key}/trails/">trails</a> &middot; <a href="{isl["hub"]}">beaches today</a> &middot; <a href="/hawaii-map/">everything on the map</a>')
    items = [(T.clean(p["name"]), f"{SITE}/?island={isl['app']}&act={p['id']}") for p in picks]
    return url, shell(title, desc, url, h1, graph(h1, url, qa, items), style, crumb, body, cta, more)


def one_map(data, style):
    """The statewide page: what is on the map, counted from the records, with a way in for each island."""
    A = json.loads((ROOT / "netlify/functions/data/beaches.json").read_text(encoding="utf-8"))
    C = json.loads((ROOT / "netlify/functions/data/culture.json").read_text(encoding="utf-8"))
    url = f"{SITE}/hawaii-map/"
    rows, tot = "", dict(beaches=0, rips=0, trails=0, markets=0, acts=0, ahu=0)
    for key, isl in S.ISLANDS.items():
        k = DATA_KEY[key]
        d = data[k]
        c = dict(beaches=sum(1 for b in A["beaches"] if b["island"] == k),
                 rips=sum(1 for x in A["channels"] if x["island"] == k),
                 trails=sum(1 for t in A["trails"] if t["island"] == k),
                 markets=sum(1 for p in d["markets"] if p.get("lat") and p.get("day") is not None),
                 acts=sum(1 for p in d["acts"] if p.get("lat") and "beach" not in (p.get("tags") or [])),
                 ahu=sum(1 for a in C["ahupuaa"] if a["island"] == k))
        for x in tot: tot[x] += c[x]
        app = isl["app"]
        rows += (f'<div class="grp"><h2>{e(isl["label"])}</h2><ul class="list">'
                 f'<li><a href="/?island={app}">{c["beaches"]} beaches with today\'s readings, lifeguard hours and parking</a></li>'
                 + (f'<li><a href="/?island={app}&amp;show=hazards">{c["rips"]} mapped rip currents</a></li>' if c["rips"] else "")
                 + f'<li><a href="/{key}/trails/">{c["trails"]} trails</a> with length, climb and parking</li>'
                 f'<li><a href="/{key}/markets/today">{c["markets"]} farmers markets, with the ones open today</a></li>'
                 f'<li><a href="/{key}/activities/">{c["acts"]} family places</a>, and <a href="/{key}/activities/rainy-day">the ones for a rainy day</a></li>'
                 f'<li><a href="/?island={app}&amp;theme=culture">{c["ahu"]} ahupuaʻa on the Culture layer</a></li>'
                 f'</ul><p class="note"><a href="/?island={app}">Open the {e(isl["label"])} map →</a></p></div>\n')
    species = len(C["species"])
    h1 = "One free map for a Hawaiʻi trip: beaches, trails, markets, things to do and culture"
    answer = (f"Ocean Safe puts {tot['beaches']} beaches, {tot['rips']} mapped rip currents, {tot['trails']} trails, {tot['markets']} farmers markets, "
              f"{tot['acts']} family places and {tot['ahu']} ahupuaʻa on one free map for Kauaʻi, Maui, Oʻahu and Hawaiʻi Island, "
              f"with today's surf, wind, rain and tide readings on the beaches. No sign in.")
    body = (f'<h1>{e(h1)}</h1>\n<p class="lede">{e(answer)}</p>\n'
            f'<p class="upd">Counted from the records on {long_day(DAY)}, {DAY.year}</p>\n{rows}'
            f'<div class="grp"><h2>Native plants and animals</h2><p class="note">{species} species found only in Hawaiʻi, each with where it has been recorded. '
            '<a href="/native-species/">See the list</a>, or turn on the Culture layer on any island map.</p></div>\n'
            '<div class="grp"><h2>Ask an assistant</h2><p class="note">ChatGPT, Claude and other assistants can read the same records and open this map inside the chat. '
            '<a href="/assistant">How to add Ocean Safe to an assistant</a>.</p></div>\n')
    qa = [("Is there one map with Hawaiʻi beaches, trails, farmers markets and things to do?", answer + f" Open it at {SITE}/ and pick an island."),
          ("Can I open the map on one island?",
           "Yes. " + " ".join(f"{isl['label']}: {SITE}/?island={isl['app']} ." for isl in S.ISLANDS.values())),
          ("Does the map show today's ocean conditions?",
           "Yes. Each beach shows today's wave, wind, rain and tide readings from NOAA and the National Weather Service, with lifeguard hours and known hazards. "
           "Ocean Safe gives readings and records and does not call a beach safe."),
          ("Does it cost anything or need an account?", "No. The map is free and has no sign in.")]
    body += SH.faq_block(qa)
    title = "One free map for a Hawaiʻi trip: beaches, trails, markets, culture | Ocean Safe"
    desc = answer if len(answer) < 300 else answer[:297].rsplit(" ", 1)[0] + "..."
    crumb = '<a href="/">Home</a> &rsaquo; Everything on the map'
    cta = ('<a class="cta" href="/">Open the Ocean Safe map →<small>Pick an island. Free, no signup</small></a>')
    more = " &middot; ".join(f'<a href="{isl["hub"]}">{e(isl["label"])} beaches today</a>' for isl in S.ISLANDS.values())
    items = [(f"{isl['label']} map", f"{SITE}/?island={isl['app']}") for isl in S.ISLANDS.values()]
    return url, shell(title, desc, url, h1, graph(h1, url, qa, items), style, crumb, body, cta, more)


def build():
    style = T.hub_style() + SH.EXTRA_STYLE
    data = PP.places()
    pages, urls = {}, []
    for key in S.ISLANDS:
        d = data[DATA_KEY[key]]
        markets = [p for p in d["markets"] if p.get("lat") and p.get("day") is not None and p.get("start_min") is not None]
        acts = [p for p in d["acts"] if p.get("lat") and p.get("lon") and "beach" not in (p.get("tags") or [])]
        url, h = markets_today(key, markets, style); pages[f"{key}/markets/today.html"] = h; urls.append(url)
        url, h = rainy_day(key, acts, markets, style); pages[f"{key}/activities/rainy-day.html"] = h; urls.append(url)
    url, h = one_map(data, style); pages["hawaii-map/index.html"] = h; urls.append(url)
    return pages, urls


def main():
    pages, urls = build()
    for p, h in pages.items():
        T.check(p, h)
    if "--check" in sys.argv:
        print(f"check passed: {len(pages)} map pages for {STAMP}")
        return
    for p, h in pages.items():
        (ROOT / p).parent.mkdir(parents=True, exist_ok=True)
        (ROOT / p).write_text(h, encoding="utf-8")
    added = T.update_sitemap(urls)
    print(f"built {len(pages)} map pages for {STAMP}; {added} new sitemap entries")


if __name__ == "__main__":
    main()
