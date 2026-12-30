#!/usr/bin/env python3
"""The eight pages that say how today and the next days look for a boat trip or a helicopter flight, two for each island:

  /kauai/tours/na-pali-boat-conditions-today      /kauai/tours/kauai-helicopter-weather-today      and so on (PAGES in tour_day.mjs)

People type "na pali coast conditions" or "maui helicopter tour weather today" and Google answers with buoys and airport weather
(first pages read Dec 28 2026). These pages give the call the app makes for the same trip, and the numbers behind it.

The answer at the top comes from scripts/tour_day.mjs, which takes the rules off the tour cards and the functions out of index.html.
This script reads the forecast from our own server and writes the answer into the page. The browser writes it again when the page is
opened (assets/tour-day.js). When the forecast cannot be read the answer that stands in the page is kept: it has its date.

    python3 scripts/build_tour_day_pages.py            # read the forecast, write the pages. The daily job runs this
    python3 scripts/build_tour_day_pages.py --offline  # keep the answers that stand in the pages
    python3 scripts/build_tour_day_pages.py --check    # write nothing, fail when a page is behind its limits, its records or its words

Rules of these pages. They say how the weather looks and never that a boat or a flight is running. They call no trip safe, count no
crashes and rank no company. The limits are ours and are called that. A tour stands under the forecast, only while it has a good day
in it, with what we earn said above it, and none does under an alert for the whole island.
"""
import datetime
import hashlib
import json
import pathlib
import re
import subprocess
import sys
import urllib.request
from html import unescape

import build_shore_pages as SH
import wave_months as W
from title_fit import pick

T, S, e = SH.T, SH.S, SH.e
ROOT, SITE, TODAY = SH.ROOT, SH.SITE, SH.TODAY
NOW_RE = re.compile(r'<section class="grp" id="tour-now".*?</section><!--/tour-now-->', re.S)
BOOK_RE = re.compile(r'<section class="grp" id="tour-book">.*?</section><!--/tour-book-->', re.S)
DESC_RE = re.compile(r'(<meta (?:name="description"|property="og:description"|name="twitter:description") content=")([^"]*)(")')
MONTHS = W.MONTHS
V = hashlib.sha256((ROOT / "assets/tour-day.js").read_bytes()).hexdigest()[:8]
CSS = (".td-c{background:#fff;border:1.5px solid #d9d2bd;border-radius:16px;padding:15px 16px 13px;margin:4px 0 8px}.td-c-yes{background:#eefbf2;border-color:#86c79d}.td-c-maybe{background:#fff8e1;border-color:#e3b85a}.td-c-no{background:#fff1f0;border-color:#e2a09b}"
       ".td-v{display:flex;align-items:center;gap:10px;margin:0 0 4px;font-size:34px;line-height:1.1}.td-v img{margin-left:auto}.td-v .td-i{width:36px;height:36px}.td-i{width:22px;height:22px;flex:none}"
       ".td-c-yes .td-v,.td-r-yes{color:#14532d}.td-c-maybe .td-v,.td-r-maybe{color:#78350f}.td-c-no .td-v,.td-r-no{color:#7f1d1d}.td-r{display:flex;gap:9px;align-items:flex-start;font-size:17px;line-height:1.35;margin:9px 0}"
       ".td-a{font-size:17px;line-height:1.4;margin:0 0 6px;color:#1c2b2a}.td-p{font-size:15.5px;line-height:1.5;margin:0 0 8px;color:#33403f}.td-d{font-weight:600;margin:10px 0 0}.td-s{font-size:13px;line-height:1.5;color:#5b6b6a;margin:0 0 8px}"
       ".td-w{background:#fffbeb;border-left:4px solid #d97706;border-radius:8px;padding:10px 13px;color:#713f12}"
       ".td-k{display:flex;align-items:center;gap:12px;margin:8px 0 2px}.td-k svg{width:46%;max-width:190px;height:auto;flex:none}.td-k p{margin:0;font-size:14px;line-height:1.4;color:#33403f}.td-k b{display:block;font-size:19px;color:#1c2b2a}"
       ".td-g{margin:11px 0 0;max-width:520px}.td-g p{display:flex;justify-content:space-between;margin:0 0 3px;font-size:14.5px;color:#1c2b2a}.td-z{position:relative;display:flex;height:12px}.td-z i{height:12px}.td-z i:first-child{border-radius:6px 0 0 6px}.td-z i:nth-last-child(2){border-radius:0 6px 6px 0}"
       ".td-zy{background:#7cc896}.td-zm{background:#f2c14e}.td-zn{background:#dc7a72}.td-z u{position:absolute;top:-4px;width:6px;height:20px;margin-left:-3px;border-radius:3px;background:#1c2b2a;border:1.5px solid #fff}"
       ".td-e{position:relative;height:18px;font-size:11.5px;color:#5b6b6a}.td-e span,.td-e b{position:absolute;top:3px;white-space:nowrap;transform:translateX(-50%)}.td-e b{color:#1c2b2a}"
       ".td-q{background:#fff;border:1px solid #e5e7eb;border-radius:14px;padding:12px 8px 10px;margin:0 0 10px}.td-q h3{font-size:16px;margin:0 6px 3px;color:#1c2b2a}.td-q>.td-s{margin:0 6px 8px}"
       ".td-w7{display:flex;list-style:none;margin:0;padding:0}.td-w7 li{flex:1;min-width:0;text-align:center;margin:0;padding:0;font-size:13px;line-height:1.35;color:#1c2b2a}.td-w7 b,.td-w7 small,.td-w7 em,.td-w7 strong{display:block;font-style:normal}.td-w7 small{font-size:11.5px;color:#5b6b6a}"
       ".td-w7 strong{font-size:12.5px;border-radius:7px;margin:2px 2px 1px;padding:2px 0}.td-w7 img{margin:3px auto 0;display:block}.td-u{position:relative;display:flex;align-items:flex-end;justify-content:center;height:74px;margin:7px 0 4px;border-bottom:1.5px solid #9aa8a6}.td-u .td-i{margin-bottom:26px;color:#78350f}"
       ".td-v7{width:58%;max-width:44px;border-radius:5px 5px 0 0}.td-o{position:absolute;left:0;right:0;border-top:1.5px dashed #8b9896}"
       ".td-l-yes .td-v7{background:#3f9d62}.td-l-maybe .td-v7{background:#e0a21b}.td-l-no .td-v7{background:#c0483f}.td-l-yes strong{background:#dcfce7;color:#14532d}.td-l-maybe strong{background:#fef3c7;color:#78350f}.td-l-no strong{background:#fee2e2;color:#7f1d1d}"
       ".td-h{display:grid;grid-template-columns:repeat(4,1fr);gap:7px;list-style:none;margin:0 0 10px;padding:0}.td-h li{background:#fff;border:1px solid #e5e7eb;border-radius:12px;margin:0;padding:9px 6px;text-align:center;font-size:14px;line-height:1.35}.td-h b,.td-h span,.td-h small{display:block}.td-h b{font-size:13.5px}.td-h small{font-size:12.5px;color:#5b6b6a}.td-h img{display:block;margin:3px auto}"
       "@media(max-width:480px){.td-h{grid-template-columns:repeat(2,1fr)}}"
       ".td-f{background:#fff;border:1px solid #e5e7eb;border-radius:12px;margin:0 0 10px;padding:0 12px}.td-f summary{cursor:pointer;padding:12px 0;font-weight:600;font-size:15px;color:#0b485b}.td-f .note{margin:0 0 12px}"
       ".td-t{width:100%;border-collapse:collapse;font-size:14px;margin:0 0 10px}"
       ".td-t th,.td-t td{text-align:left;vertical-align:top;padding:8px 5px;border-bottom:1px solid #e5e7eb}.td-t th{font-size:12.5px;color:#5b6b6a}"
       ".td-t small,.td-l small{display:block;font-size:12.5px;line-height:1.45;color:#5b6b6a;margin-top:3px}.td-7 td{font-variant-numeric:tabular-nums}"
       ".td-b{display:inline-block;border-radius:999px;padding:2px 9px;font-size:12.5px;line-height:1.5}.td-y{background:#dcfce7;color:#14532d}.td-m{background:#fef3c7;color:#78350f}.td-n{background:#fee2e2;color:#7f1d1d}"
       "#tour-now h2{font-size:18px;margin:20px 0 7px}\n")

# What each page says besides the forecast. sea: beaches of ours by the route, for the months with small and big waves (wave_months.json).
# rain: the station by the airport (NOAA normals, month_weather.json). links: pages of ours on the same coast or for a day on land.
PAGE = {
    "/kauai/tours/na-pali-boat-conditions-today": dict(
        key="kauai", name="Nā Pali Coast boat conditions", h1="Nā Pali Coast boat tour conditions today",
        title="Nā Pali Coast Conditions Today for Boat Tours: Sea and Wind",
        desc="How the sea looks off the Nā Pali Coast for a boat tour, today and the days ahead: waves, wind and alerts.", tail="Waves, wind and surf alerts, today and the days ahead.",
        sea=[("polihale", "off Polihale, where the cliffs begin on the west side"), ("kee", "off Keʻe, at the north end")], trip="a Nā Pali Coast boat trip", coast="the Nā Pali Coast",
        more=["Boats go out along this coast from the west side all year. From Hanalei they go in the calmer months, about March to October, because winter swell comes from the north.",
              "Most of the coast has no road. When the sea is too big, the cliffs can still be seen from the lookouts at Kōkeʻe and from the air."],
        links=[("/best/best-na-pali-coast-boat-tour-kauai", "Nā Pali boat tours: catamaran or raft, five companies"), ("/best/best-na-pali-boat-tours-on-the-west-side", "Nā Pali boats by harbor"),
               ("/today/polihale", "Polihale Beach today"), ("/today/kee", "Keʻe Beach today"), ("/best/best-na-pali-view-hike-without-backpacking", "Nā Pali views from a trail"),
               ("/kauai/tours/kauai-helicopter-weather-today", "Kauaʻi helicopter weather today")]),
    "/maui/tours/maui-boat-conditions-today": dict(
        key="maui", name="Maui boat tour conditions", h1="Maui boat tour conditions today: Molokini, Lānaʻi and West Maui",
        title="Maui Boat Tour Conditions Today: Molokini and Lānaʻi",
        desc="How the sea looks for a boat trip on Maui, today and the days ahead: Molokini, Lānaʻi, the Kāʻanapali sunset sail and kayaks at Mākena.", tail="Today and the days ahead.",
        sea=[("big_beach_makena", "off Mākena, across from Molokini"), ("kaanapali", "off Kāʻanapali")], trip="a boat trip to Molokini", coast="South and West Maui",
        more=["The wind here is read at Kahului, on the side the trade winds blow through. A boat in the lee of the West Maui mountains or Haleakalā can have less of it.",
              "This page does not say how clear the water is. Nobody measures that daily."],
        links=[("/maui/beaches/maui-snorkel-conditions-today", "Maui snorkel conditions today"), ("/maui/today/makena_landing", "Mākena Landing today"), ("/maui/today/kaanapali", "Kāʻanapali Beach today"),
               ("/hawaii/waves-by-month", "Waves by month at every beach"), ("/maui/tours/maui-helicopter-weather-today", "Maui helicopter weather today")]),
    "/oahu/tours/oahu-boat-conditions-today": dict(
        key="oahu", name="Oʻahu boat tour conditions", h1="Oʻahu boat tour conditions today: Waikīkī, Ko Olina, Kāneʻohe Bay and Haleʻiwa",
        title="Oʻahu Boat Tour Conditions Today: Waikīkī and Ko Olina",
        desc="How the sea looks for a boat trip on Oʻahu, today and the days ahead, on four coasts: Waikīkī, Ko Olina, Kāneʻohe Bay and Haleʻiwa.", tail="Today and the days ahead.",
        sea=[("waikiki", "off Waikīkī"), ("ko_olina_lagoon", "off Ko Olina"), ("haleiwa_alii", "off Haleʻiwa")], trip="a boat trip off Waikīkī", coast="Oʻahu",
        more=["Each coast has its own sea. A north swell that closes the North Shore to boats can leave Waikīkī with small waves on the same day.",
              "The snorkel boat from Haleʻiwa that our map lists runs from May 1 to October 31. Its column stays here in winter, because other boats use that harbor."],
        links=[("/oahu/beaches/oahu-snorkel-conditions-today", "Oʻahu snorkel conditions today"), ("/oahu/today/waikiki", "Waikīkī Beach today"), ("/oahu/today/haleiwa_alii", "Haleʻiwa Aliʻi Beach today"),
               ("/hawaii/waves-by-month", "Waves by month at every beach"), ("/oahu/tours/oahu-helicopter-weather-today", "Oʻahu helicopter weather today")]),
    "/big-island/tours/kona-boat-conditions-today": dict(
        key="big-island", name="Kona boat tour conditions", h1="Kona boat tour conditions today: snorkel cruises, manta rays, sunset sails",
        title="Kona Boat Tour Conditions Today: Manta Rays, Snorkel, Sails",
        desc="How the sea looks off Kona for a boat trip, today and the days ahead: Kealakekua snorkel cruises, manta ray nights, sunset sails and whales.", tail="Snorkel cruises, manta ray nights and sunset sails, today and the days ahead.",
        sea=[("kealakekua_manini", "off Kealakekua Bay"), ("old_kona_airport", "off Kailua-Kona")], trip="a snorkel cruise off Kona", coast="the Kona coast",
        more=["All four trips go out on the same water, so their days are often alike. They differ in how much wind we think each one takes.",
              "The numbers for the manta ray trip are the highest of the whole day, and that boat goes out after dark. Ask the company about the evening."],
        links=[("/big-island/guide/manta-ray-night-snorkel-big-island", "Manta ray night snorkel: what to know"), ("/big-island/beaches/big-island-snorkel-conditions-today", "Snorkel conditions today"),
               ("/big-island/beaches/kona-beaches", "Kona beaches"), ("/hawaii/waves-by-month", "Waves by month at every beach"), ("/big-island/tours/big-island-helicopter-weather-today", "Helicopter weather today")]),
    "/kauai/tours/kauai-helicopter-weather-today": dict(
        key="kauai", name="Kauaʻi helicopter tour weather", h1="Kauaʻi helicopter tour weather today",
        title="Kauaʻi Helicopter Tour Weather Today: Wind, Cloud, Rain",
        desc="How the weather at Līhuʻe looks for a helicopter tour of Kauaʻi, today and the days ahead: wind, cloud and rain, by the hour and by the day.", tail="Wind, cloud and rain, by the hour and by the day.",
        rain=[("USW00022536", "Līhuʻe Airport")], base="Līhuʻe",
        more=["The forecast is read at Līhuʻe, where the flights start. The middle of the island has its own weather: the mountains are often in cloud while the coast is clear."],
        links=[("/best/best-helicopter-tour-kauai", "Kauaʻi helicopter tours: five companies compared"), ("/best/best-helicopter-tours-on-the-east-side", "Check in, weight and age rules"),
               ("/guide/is-waimea-canyon-open-today", "Waimea Canyon today"), ("/kauai/tours/na-pali-boat-conditions-today", "Nā Pali Coast boat conditions today")]),
    "/maui/tours/maui-helicopter-weather-today": dict(
        key="maui", name="Maui helicopter tour weather", h1="Maui helicopter tour weather today",
        title="Maui Helicopter Tour Weather Today: Wind, Cloud and Rain",
        desc="How the weather at Kahului looks for a helicopter tour of Maui, today and the days ahead: wind, cloud and rain, by the hour and by the day.", tail="Wind, cloud and rain, by the hour and by the day.",
        rain=[("USW00022516", "Kahului Airport")], base="Kahului",
        more=["The forecast is read at Kahului, by the airport. The Hāna side and the West Maui mountains get more rain and cloud than it does.",
              "Our map lists no helicopter tour on Maui, so there is none to book here."],
        links=[("/maui/tours/maui-boat-conditions-today", "Maui boat tour conditions today"), ("/maui/guide/is-haleakala-summit-open-today", "Haleakalā summit today"), ("/things-to-do-maui", "Things to do on Maui")]),
    "/oahu/tours/oahu-helicopter-weather-today": dict(
        key="oahu", name="Oʻahu helicopter tour weather", h1="Oʻahu helicopter tour weather today",
        title="Oʻahu Helicopter Tour Weather Today: Wind, Cloud and Rain",
        desc="How the weather at Honolulu looks for a helicopter tour of Oʻahu, today and the days ahead: wind, cloud and rain, by the hour and by the day.", tail="Wind, cloud and rain, by the hour and by the day.",
        rain=[("USW00022521", "Honolulu Airport")], base="Honolulu",
        more=["The forecast is read at Honolulu, where the flights start. The windward side, across the mountains, gets more rain and cloud."],
        links=[("/oahu/tours/oahu-boat-conditions-today", "Oʻahu boat tour conditions today"), ("/oahu/guide/is-diamond-head-open-today", "Diamond Head today"), ("/things-to-do-oahu", "Things to do on Oʻahu")]),
    "/big-island/tours/big-island-helicopter-weather-today": dict(
        key="big-island", name="Hawaiʻi Island helicopter tour weather", h1="Big Island helicopter tour weather today: Hilo and Kona",
        title="Big Island Helicopter Tour Weather Today: Hilo and Kona",
        desc="How the weather looks for a helicopter tour of the Big Island, today and the days ahead: wind, cloud and rain at Hilo and on the Kona side.", tail="Wind, cloud and rain at Hilo and on the Kona side.",
        rain=[("USW00021504", "Hilo Airport"), ("USW00021510", "Kona Airport")], base="Hilo or Kona",
        more=["Hilo and Kona are read apart, because one can have rain while the other is dry. Flights over the volcano also pass through the weather at 4,000 feet, which neither of the two shows."],
        links=[("/big-island/tours/kona-boat-conditions-today", "Kona boat tour conditions today"), ("/big-island/guide/is-hawaii-volcanoes-national-park-open-today", "Hawaiʻi Volcanoes National Park today"), ("/things-to-do-big-island", "Things to do on the Big Island")]),
}
SAY = {"windAbove": "wind over {} mph", "bigSurf": "a sea over {} feet", "rainActive": "rain over {} inches in the day", "cloudAbove": "cloud over {}%", "brown": "brown water in the forecast"}


def config():
    r = subprocess.run(["node", str(ROOT / "scripts/tour_day.mjs"), "--pages"], check=True, capture_output=True, text=True)
    return json.loads(r.stdout)


def limits(t):
    """the limits of one trip as (mixed, rough), in words, off the rules of its card"""
    out = {"maybe": [], "no": []}
    for name, args, level, _ in t["rules"]:
        a = f"{args[0] / 25.4:.1f}" if name == "rainActive" else str(args[0]) if args else ""
        out[level].append(SAY[name].format(a))
    return [", ".join(out[k]) or "none" for k in ("maybe", "no")]


def rain_normals(key, rows):
    """(a sentence for each airport, the source)"""
    areas = json.loads((ROOT / "scripts/data/month_weather.json").read_text(encoding="utf-8"))["islands"][S.ISLANDS[key]["app"]]["areas"]
    out = []
    for station, name in rows:
        a = next(x for x in areas if x["station"] == station)
        order = sorted(range(12), key=lambda m: a["prcp"][m])
        dry, wet = sorted(order[:3]), order[-1]
        out.append(f"At {name}, {W.series([MONTHS[m] for m in dry], 'and')} are the driest months, with {min(a['prcp'][m] for m in dry):.1f} to {max(a['prcp'][m] for m in dry):.1f} inches of rain each. "
                   f"{MONTHS[wet]} is the wettest, with {a['prcp'][wet]:.1f} inches.")
    return " ".join(out) + " These are NOAA's averages for 1991 to 2020."


def questions(P, page, boat):
    rows = page["rows"]
    air = "flight" if not boat else "trip"
    lim = [limits(r["tour"]) for r in rows]
    qa = [(f"What are {P['name']} like today?" if boat else f"Is the weather good for a helicopter tour {'from ' + P['base']} today?",
           f"The top of this page says it for today, or for tomorrow once it is 5 PM in Hawaiʻi, and the bars under it for the days ahead. It is a forecast. Whether a {'boat goes out' if boat else 'flight goes'} is up to the company, so call it on the morning of the {air}.")]
    if boat:
        t, (mixed, rough) = rows[0], lim[0]
        qa.append((f"How big can the waves be for {P['trip']}?",
                   f"We call a day mixed at {mixed.replace(', ', ' or ')}, and rough at {rough.replace(', ', ' or ')}. Those are OceanSafe's own limits, not a rule of the Coast Guard or of any company. A captain can turn back on a smaller sea and go out on a bigger one."))
        isl = S.ISLANDS[P["key"]]["app"]
        qa.append((f"When are the waves smallest off {P['coast']}?",
                   " ".join(f"{W.cap(where)}: {W.when(W.at(isl, b))[0].lower() + W.when(W.at(isl, b))[1:]}" for b, where in P["sea"]) + f" {W.source()}."))
    else:
        mixed, rough = lim[0]
        qa.append(("What weather cancels a helicopter tour?",
                   f"Wind, rain and low cloud do, and the pilot decides. We call a day mixed at {mixed.replace(', ', ' or ')}, and poor at {rough.replace(', ', ' or ')}. Those are OceanSafe's own limits, not the rules of any company."))
        qa.append((f"Which months are the driest for a helicopter tour from {P['base']}?", rain_normals(P["key"], P["rain"])))
    qa.append((f"Is the morning or the afternoon better for a {'boat trip' if boat else 'flight'}?",
               "It differs from day to day. The part by the hour gives the wind, the rain and the cloud of the day in four parts, so you can compare them before you pick a time."))
    qa.append((f"What happens if the company cancels my {air}?",
               f"Each company has its own rule. Ask before you pay whether you get your money back, another day or another route. Book early in your stay, so that there is a day left to move it to."))
    return qa


def body(P, page, now, book):
    boat = page["kind"] == "boat"
    rows = "".join(f"<tr><td>{e(r['name'])}</td><td>{e(W.cap(m))}</td><td>{e(W.cap(n))}</td></tr>" for r in page["rows"] for m, n in [limits(r["tour"])])
    qa = questions(P, page, boat)
    links = "".join(f'<li><a href="{u}">{e(t)}</a></li>' for u, t in P["links"])
    for u, _ in P["links"]:
        if u not in PAGE and not (ROOT / f"{u[1:]}.html").exists():
            sys.exit(f"build_tour_day_pages: no page {u}")
    notes = "".join(f"<p class=\"note\">{e(x)}</p>" for x in P["more"])
    return f"""<h1>{e(P['h1'])}</h1>
{now}
{book}
<div class="grp"><details class="td-f"><summary>How we call a day: our limits</summary><table class="td-t"><tr><th>{'Trip' if boat else 'Flights'}</th><th>Mixed</th><th>{'Rough' if boat else 'Poor'}</th></tr>{rows}</table>
<p class="note">Below those limits a day is called good, unless the National Weather Service has an alert out {'for that coast' if boat else 'that covers the place the flight starts'}. The limits are ours. {'The sea is the highest wave height of the day in the forecast, off the coast the boat runs along.' if boat else 'Wind, rain and cloud are those of the whole day.'} Our free map uses the same limits for the tours on it.</p></details>
{notes}</div>
<div class="grp"><h2>More for this trip</h2><ul class="list">{links}</ul></div>
{SH.faq_block(qa)}""", qa


def fetch(points):
    def get(q):
        for _ in range(3):
            try:
                req = urllib.request.Request(f"{SITE}/api/wx?{q}", headers={"User-Agent": "oceansafe-daily"})
                with urllib.request.urlopen(req, timeout=25) as r:
                    return json.loads(r.read())
            except Exception as ex:
                said = ex.__class__.__name__
        print(f"  not read: {q}: {said}")
        return None
    return {k: get(q) for k, q in points.items()}, get("k=alerts")


def answers(px, alerts, now):
    r = subprocess.run(["node", str(ROOT / "scripts/tour_day.mjs")], check=True, capture_output=True, text=True,
                       input=json.dumps({"now": now.isoformat(), "px": px, "alerts": alerts}))
    return json.loads(r.stdout)


def render(url, page, got, old, day):
    P = PAGE[url]
    if got:
        now = f'<section class="grp" id="tour-now" data-day="{day}">{got["html"]}</section><!--/tour-now-->'
        book = f'<section class="grp" id="tour-book">{got["book"]}</section><!--/tour-book-->'
        lead = got["lead"]
    else:
        a, b, d = NOW_RE.search(old), BOOK_RE.search(old), DESC_RE.search(old)
        now = a[0] if a else '<section class="grp" id="tour-now" data-day=""><p class="td-p">Reading the forecast.</p></section><!--/tour-now-->'
        book = b[0] if b else '<section class="grp" id="tour-book"></section><!--/tour-book-->'
        # what stands before the fixed text; a page with a long day in front holds the day alone (see the end of this function)
        lead = next((d[2][:len(d[2]) - len(e(x))] for x in (P["desc"], P["tail"]) if d[2].endswith(e(x))), d[2] + " ") if d else ""
    html, qa = body(P, page, now, book)
    key, full = P["key"], SITE + url
    lab = S.ISLANDS[key]["label"]
    ld = SH.ld_for(P["name"], full, lab, [], qa, key, P["name"])
    out = SH.shell(key, P["title"], P["desc"], full, P["h1"], ld, T.hub_style() + SH.EXTRA_STYLE + CSS, P["name"], html + f'\n<script src="/assets/tour-day.js?v={V}" defer></script>')
    out = out.replace(f"{e(lab)} Beaches by Shore</small>", f"{e(lab)} tours and weather</small>")
    # A dated start of the search description. None under an alert for the whole island (tour_day.inc.js).
    # In 160 characters: the day, then as much of the fixed text as fits beside it.
    said = e(pick(*(unescape(lead) + x for x in (P["desc"], P["tail"])), unescape(lead).strip()))
    return DESC_RE.sub(lambda m: m[1] + (said if m[1].startswith('<meta name="description"') else m[2]) + m[3], out) if lead else out


def main():
    check, offline = "--check" in sys.argv, "--offline" in sys.argv
    conf, now = config(), datetime.datetime.now(datetime.timezone.utc)
    if set(conf["pages"]) != set(PAGE):
        sys.exit("build_tour_day_pages: PAGE and the pages in tour_day.mjs differ")
    got = {} if check or offline else answers(*fetch(conf["points"]), now)
    day, behind, wrote = (now - datetime.timedelta(hours=10)).date().isoformat(), [], 0
    for url, page in conf["pages"].items():
        p = ROOT / f"{url[1:]}.html"
        old = p.read_text(encoding="utf-8") if p.exists() else ""
        new = render(url, page, got.get(url), old, day)
        T.check(f"{url[1:]}.html", new)
        if check:
            if not T.same_text(old, new):
                behind.append(url)
            continue
        p.parent.mkdir(parents=True, exist_ok=True)
        wrote += T.write_page(p, new)
    if check:
        print("behind their data, run python3 scripts/build_tour_day_pages.py: " + ", ".join(behind) if behind else f"{len(PAGE)} tour day pages match their limits and records")
        sys.exit(bool(behind))
    added = T.update_sitemap([SITE + u for u in PAGE])
    print(f"{wrote} of {len(PAGE)} tour day pages written, {len(got)} with a new forecast, {added} new sitemap entries")


if __name__ == "__main__":
    main()
