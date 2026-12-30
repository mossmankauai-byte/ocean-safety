#!/usr/bin/env python3
"""Tests for scripts/prerender_conditions.py. No network: an inline fixture stands in for Open-Meteo.

Run: python3 scripts/test_prerender_conditions.py   (or pytest)

Checks: readings are written as static dated text, a missing value is named as
missing, no made up time, no "now" wording, a failed fetch says there is no
reading, dateModified moves only when the text moved, the Weather Service surf
forecast is read right, and the island pages open with the answer it gives.
The wording of that answer has its own test: node tests/calm/run.mjs
"""
import datetime
import json
import pathlib
import re
import shutil
import sys
import tempfile

ROOT = pathlib.Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "scripts"))
import check_freshness as F  # noqa: E402
import prerender_conditions as P  # noqa: E402
import surf_forecast as SF  # noqa: E402
import build_today_pages as T  # noqa: E402
import today_script as S  # noqa: E402

FULL = {"wave": 2.3, "sea": 4.1, "period": 11, "wind": 12, "gust": 18, "dir": 70, "air": 79, "uv": 0, "rain": 0,
        "at": "2026-12-01T05:00", "wave_max": 2.9, "wind_max": 16, "gust_max": 22, "uv_max": 8, "rain_sum": 0.02}
FIXTURE = {"forecast": {"current": {"time": "2026-12-01T05:00", "temperature_2m": 79, "precipitation": 0,
                                    "wind_speed_10m": 12, "wind_gusts_10m": 18, "wind_direction_10m": 70, "uv_index": 0},
                        "daily": {"wind_speed_10m_max": [16], "wind_gusts_10m_max": [22], "uv_index_max": [8],
                                  "precipitation_sum": [0.02]}},
           "surf": [2.3, 2.9, 4.1, 11],
           "alerts": []}
DEC26 = (ROOT / "tests/calm/srf-dec26.txt").read_text()          # issued 4:07 AM, with a header that lost its spacing
JOINED = (ROOT / "tests/calm/srf-dec26-joined.txt").read_text()       # 9:25 PM, no $$ between the two sides of Hawaiʻi Island
GARBLED = (ROOT / "tests/calm/srf-dec26-garbled.txt").read_text()     # 9:10 PM, every part but Kona ran its lines together
DEC25 = (ROOT / "tests/calm/srf-dec25-night.txt").read_text()    # issued 3:15 PM, so its columns start with tonight

MS = lambda t: P.datetime.datetime.fromisoformat(t + ":00-10:00").timestamp() * 1000
NONE = {k: {} for k in ("hanalei", "anini", "tunnels", "kee", "poipu")}      # alerts read, none at these beaches


def text(h):
    return re.sub(r"<[^>]+>", " ", h)


def house_rules(h, where):
    T.check(where, "<html><body>" + h + "</body></html>")


def test_full_reading():
    b = P.block("Waikīkī Beach", FULL, "")
    t = text(b)
    assert "5:00 AM HST on Tuesday, December 1, 2026" in t
    assert "surf near 2.3 ft" in t and "wind 12 mph from the east" in t and "surf up to 2.9 ft" in t
    assert "The open sea off this shore had waves near 4.1 ft about 11 seconds apart." in t      # never as the surf at the beach
    assert "Missing from this reading" not in t
    assert "rewritten a few times a day, not live" in t
    assert not re.search(r"\bright now\b|\bnow\b", t, re.I)
    house_rules(b, "full")


def test_missing_values_are_named():
    c = dict(FULL, sea=None, air=None, uv_max=None)
    t = text(P.block("Waikīkī Beach", c, ""))
    assert "Missing from this reading: the open sea, air temperature, UV index." in t
    assert "°F" not in t and "seconds apart" not in t


def test_a_harbor_has_no_surf():
    """The server leaves out a harbor, because breakwaters stand between it and the open sea. A beach whose sea was not read is another thing."""
    c = P.reading(FIXTURE["forecast"], ())
    t, box = text(P.block("Kahului Harbor", c, "")), text(P.tldr("Kahului Harbor", (ROOT / "maui/today/kahului_harbor.html").read_text(), c, {}))
    for x in (t, box):
        assert P.HARBOR in x and "wind 12 mph" in x and not re.search(r"surf (near|up to)|Missing from|None", x), x
    assert P.reading(FIXTURE["forecast"], None) is None and P.reading(FIXTURE["forecast"], [None] * 4) is None
    me, near = ("a", "A", "/a", (20.8, -156.4), dict(FULL)), ("b", "B", "/b", (20.81, -156.4), c)
    assert P.nearest(me, [me, near]) == [], "a harbor stands among the readings nearby"
    served = json.loads(P.subprocess.run(["node", "--input-type=module", "-e", f"import B from '{ROOT}/netlify/functions/data/beach_surf.mjs';console.log(JSON.stringify(B))"], capture_output=True, text=True, check=True).stdout)
    pages = {k: {p.stem for t, k2 in P.ISLES.items() if k2 == k for p in (ROOT / t).glob("*.html")} for k in served}
    recs = [b["id"] for b in json.loads((ROOT / "netlify/functions/data/beaches.json").read_text())["beaches"]]
    out = [i for i in recs if not any(i in s for s in served.values())]
    assert out == ["kahului_harbor"], f"the server gives no surf for {out}"
    assert all(set(served[k]) <= pages[k] for k in served), "the server names a beach that has no page"

def test_no_made_up_time():
    t = text(P.block("Waikīkī Beach", dict(FULL, at=None), ""))
    assert "at a time the feed did not give" in t
    assert P.stamp(None) is None and P.stamp("not a time") is None


def test_missing_block():
    b = P.missing_block("Waikīkī Beach", "5:00 AM HST on Tuesday, December 1, 2026")
    assert P.COND_RE.search(b), "the next run must still find the card"
    assert "No reading for Waikīkī Beach" in text(b)
    house_rules(b, "missing")


def test_surf_forecast_is_read_by_shore():
    s = SF.parse(DEC26)
    assert s["issued"].isoformat() == "2026-12-26T04:07:00-10:00" and len(s["areas"]) == 5
    assert [(a.day, a.hour, z.day, z.hour) for a, z in s["periods"]] == [(26, 0, 26, 12), (26, 12, 27, 0), (27, 0, 27, 12), (27, 12, 28, 0)]
    kauai = SF.area_for(s, "HIZ029")["rows"]
    assert kauai["north"][0] == (20, 30) and kauai["south"][0] == (2, 4) and kauai["west"][0] == (12, 16)
    night = SF.parse(DEC25)
    assert night["issued"].hour == 15 and [(a.day, a.hour) for a, _ in night["periods"]] == [(25, 12), (26, 0), (26, 6), (26, 12)]
    at = lambda d, h: P.datetime.datetime(2026, 12, d, h, tzinfo=P.HST)
    assert SF.period_at(s, at(26, 9)) == 0 and SF.period_at(s, at(27, 13)) == 3 and SF.period_at(s, at(28, 0)) is None and SF.period_at(None, at(26, 9)) is None
    # Anything it does not know is no forecast, never a guess.
    for bad in ("", None, DEC26.replace("Facing", "Shores"), DEC26.replace("Today", "Later"), DEC26.replace("Sunday", "Friday")):
        assert SF.parse(bad) is None, str(bad)[:60]
    broken = SF.parse(DEC26.replace("20-30", "20 plus"))
    assert "north" not in SF.area_for(broken, "HIZ029")["rows"] and "south" in SF.area_for(broken, "HIZ029")["rows"]

    def down(url):
        raise OSError("down")
    assert SF.read(down) is None


def test_surf_forecast_with_a_part_gone_wrong():
    """Two of the eight bulletins of December 26, 2026 came with a slip in them. Until then the page of Hawaiʻi Island said
    for one of them that the south shore of Kaʻū had 1 to 3 feet, which was Kona's number, and that Kona had none."""
    s = SF.parse(JOINED)
    assert len(s["areas"]) == 5 and s["issued"].isoformat() == "2026-12-26T21:25:00-10:00"
    hilo, kona = SF.area_for(s, "HIZ054")["rows"], SF.area_for(s, "HIZ026")["rows"]
    assert hilo["south"][0] == (3, 5) and "west" not in hilo and kona["south"][0] == (1, 3) and kona["west"][0] == (2, 4) and set(kona) == {"south", "west"}
    assert SF.area_for(SF.parse(JOINED.replace("\nHIZ023", "\nZONE 23")), "HIZ054") is None, "a part with two tables in it is no forecast"
    assert [a["name"] for a in SF.parse(GARBLED)["areas"]] == ["Big Island Leeward"]

    def feed(*texts):
        return lambda url: {"@graph": [{"id": str(i)} for i in range(len(texts))]} if url == SF.LIST else {"productText": texts[int(url.rsplit("/", 1)[1])]}
    s = SF.read(feed(GARBLED, JOINED, DEC26))      # the parts it lost come from the bulletin before it
    assert len(s["areas"]) == 5 and SF.area_for(s, "HIZ029")["rows"]["north"] and s["issued"].isoformat() == "2026-12-26T21:10:00-10:00"
    assert len(SF.read(feed("", JOINED))["areas"]) == 5 and SF.read(feed("", "")) is None
    assert len(SF.read(feed(GARBLED, DEC26))["areas"]) == 1, "a bulletin for other hours fills nothing in"
    asked = []
    SF.read(lambda url: asked.append(url) or feed(JOINED, DEC26)(url))
    assert len(asked) == 2, "a whole bulletin is enough"


def test_surf_forecast_at_a_beach():
    s = SF.parse(DEC26)
    B = S.beaches()
    got = {k: SF.at_beach(s, b) for k, b in B.items()}
    assert all(got.values()), [k for k, v in got.items() if not v]
    now = lambda k: (got[k][0], got[k][1][0])
    assert now(("kauai", "poipu")) == ("south", (2, 4)) and now(("kauai", "hanalei")) == ("north", (20, 30))
    assert now(("oahu", "haleiwa_alii"))[1] == (20, 30) and now(("kauai", "salt_pond"))[1] == (12, 16)
    assert now(("maui", "kapalua_bay"))[0] == "north" and now(("maui", "wahikuli"))[0] == "west", "north swell comes into Kapalua Bay, which faces west"
    ways = lambda isl, i: SF.shores(B[isl, i]["zone"], B[isl, i]["facing"], B[isl, i].get("sf", ()))
    assert ways("hawaii", "kohanaiki") == ways("hawaii", "kahaluu") == ways("oahu", "nanakuli") == {"south", "west"} and ways("kauai", "poipu") == {"south"}
    held = sum(len(re.findall(r"\bswell_facing\"?: ?[\[\d]", (S.ROOT / f).read_text(encoding="utf-8"))) for f in ("index.html", "data/maui.js", "data/oahu.js", "data/hawaii.js"))
    assert held == sum("sf" in b for b in B.values()) > 30 and all(0 <= f < 360 for b in B.values() for f in b.get("sf", ())), held
    for k, b in B.items():                 # a beach between two shores never gets the lower one
        rows = SF.area_for(s, b["zone"])["rows"]
        mine = [r for r in SF.shores(b["zone"], b["facing"], b.get("sf", ())) if r in rows]
        assert got[k][1][0][1] == max(rows[r][0][1] for r in mine or rows), k
    assert SF.at_beach(None, {"zone": "HIZ029", "facing": 0}) is None and SF.at_beach(s, {"zone": "HIZ999", "facing": 0}) is None


def test_forecast_line():
    s, B = SF.parse(DEC26), S.beaches()
    at = lambda d, h: P.datetime.datetime(2026, 12, d, h, tzinfo=P.HST)
    say = lambda k, t, f=s: P.forecast_line(f, B[k], t)
    assert say(("kauai", "hanalei"), at(26, 8)).startswith("NWS surf forecast for north facing shores: 20 to 30 ft Saturday morning, "), say(("kauai", "hanalei"), at(26, 8))
    assert say(("kauai", "poipu"), at(26, 8)).startswith("NWS surf forecast for south facing shores: 2 to 4 ft Saturday morning, 2 to 4 ft Saturday afternoon, ")
    assert " Saturday morning" not in say(("kauai", "poipu"), at(26, 13)) and say(("kauai", "poipu"), at(27, 13)).count(" ft") == 1
    assert "west facing shores on the Kona and Kohala side: " in say(("hawaii", "hapuna"), at(26, 8))
    night = SF.parse(DEC25)
    assert re.search(r": \d+ to \d+ ft Friday night, \d+ to \d+ ft early Saturday, \d+ to \d+ ft Saturday morning$", say(("kauai", "hanalei"), at(25, 18), night)), say(("kauai", "hanalei"), at(25, 18), night)
    assert say(("kauai", "poipu"), at(28, 1)) == "" == P.forecast_line(None, B["kauai", "poipu"], at(26, 8))   # it ran out, or there is none
    assert P.issued(s) == "issued Sat 4:07 AM HST"


def test_snorkel_section():
    fc, tide = "NWS surf forecast for south facing shores: 2 to 4 ft Saturday morning (official: X).", "NOAA tide predictions for Saturday: high 1.9 ft."
    surf = dict(ev="High Surf Warning", now=True, end=True, **{"from": 0, "to": MS("2026-12-27T12:00")})
    assert P.snorkel_now("today", "hanalei", FULL, {}, fc, tide) == ""
    for (tree, stem), (label, *_) in P.SNORKEL.items():
        h = (ROOT / tree / f"{stem}.html").read_text()
        b = P.snorkel_now(tree, stem, FULL, {}, fc, tide)
        t = text(re.sub(r"<style>.*?</style>", "", b))
        assert f"Snorkeling conditions at {label} today" in t and "2 to 4 ft Saturday morning" in t and "surf near 2.3 ft, wind 12 mph" in t and "high 1.9 ft" in t
        assert "we have no reading for it" in t and "alert" not in t.lower(), "a day without an alert must not mention one"
        shown = re.sub(r"<div data-nosnippet>.*?</div></div>", "", b) if "</div></div>" in b else re.sub(r"<div data-nosnippet>.*?</div>.*?</div>", "", b)
        assert not re.search(r"\d (?:ft|mph)|[AP]M", text(shown)), "a dated line is open to previews"
        under = text(re.sub(r"<style>.*?</style>", "", P.snorkel_now(tree, stem, FULL, surf, fc, tide)))
        assert "High Surf Warning in effect until 12:00 PM HST Sunday, December 27" in under and "Stay out of the water" in under and " ft Saturday" not in under and "surf near" not in under
        once = P.with_snorkel(h, b)
        assert once.count('id="snorkel-now"') == 1 and P.with_snorkel(once, b) == once and once.index("<!-- /convert -->") < once.index('id="snorkel-now"')
        house_rules(b, "snorkel section")
    assert "no reading this time" in P.snorkel_now("today", "poipu", None, {}, "", "")


def test_lifeguard_words():
    f = lambda kind, hours: P.tower({"lifeguard": kind, "lifeguard_hours": hours})
    assert f("full_time", "8am to 6:30pm daily") == ("8 AM to 6:30 PM", [], "")
    g, off, some = f("full_time", "6:45am to 4pm, closed Mondays and Tuesdays")
    assert g == "6:45 AM to 4 PM, closed Mon and Tue" and off == [1, 2] and not some
    assert f("seasonal_active", "Weekends 8am to 4pm")[2] == "lifeguard not always there" and f("none", "No lifeguard")[0] == "" == f("none", "")[2]


def _run(tree, files, fixture, *flags):
    """P.main() over a copy of a few pages. Returns their text after the run, as {path: html}."""
    tmp = pathlib.Path(tempfile.mkdtemp())
    try:
        for f, html_ in files.items():
            (tmp / f).parent.mkdir(parents=True, exist_ok=True)
            (tmp / f).write_text(html_)
        for f in ("netlify/functions/data/beaches.json", "assets/calm-now.js"):
            (tmp / f).parent.mkdir(parents=True, exist_ok=True)
            shutil.copy(ROOT / f, tmp / f)
        fx = tmp / "fx.json"
        fx.write_text(json.dumps(fixture))
        old_root, old_argv, old_trees = P.ROOT, sys.argv, P.TREES
        P.ROOT, P.TREES, sys.argv = tmp, {tree: P.TREES[tree]}, ["x", "--fixture", str(fx), *flags]
        try:
            P.main()
        finally:
            P.ROOT, sys.argv, P.TREES = old_root, old_argv, old_trees
        return {f: (tmp / f).read_text() for f in files}
    finally:
        shutil.rmtree(tmp)


def _bulletin(day):
    """The bulletin of Dec 26 moved to another day."""
    return DEC26.replace("Sat Dec 26 2026", day.strftime("%a %b ") + f"{day.day} {day.year}").replace("Sunday", (day + P.datetime.timedelta(days=1)).strftime("%A"))


def _hub(day):
    """The Kauaʻi record as the job builds it, on another day. Never the one in today/index.html for a made up day: that page holds the
    bulletin of its last run, and a check that reads it fails as soon as the bulletin has moved on."""
    recs = P.beach_records()
    spots = [(i, recs[f"/today/{i}"]["name"], {"nws": b, "lat": b["lat"], "lon": b["lon"]}, FULL) for (isl, i), b in S.beaches().items() if isl == "kauai"]
    return P.hub_data("today", "Kauaʻi", spots, SF.parse(_bulletin(day)), recs)


def test_island_page_opens_with_the_answer():
    slot = lambda h: P.CALM_RE.sub(lambda _: P.CALM_SLOT.split("\n")[0], P.CALM_DATA_RE.sub("<!-- calm-data --><!-- /calm-data -->", h))
    files = {f: (ROOT / f).read_text() for f in ("today/index.html", "today/poipu.html", "today/hanalei.html", "today/polihale.html", "kauai/index.html", "kauai-beaches.html")}
    files["today/index.html"] = slot(files["today/index.html"])
    # The forecast in the fixture has to cover the hour the test runs in, so move the bulletin to today.
    today = P.datetime.datetime.now(P.HST)
    srf = _bulletin(today)
    assert SF.period_at(SF.parse(srf), today) is not None
    out = _run("today", files, dict(FIXTURE, features=[], srf=srf))
    hub = out["today/index.html"]
    top = text(P.CALM_RE.search(hub)[0] + P.CALM_LIST_RE.search(hub)[0])
    assert hub.index('<section id="calm-now">') > hub.index("</h1>") and top.index("the lowest surf on Kauaʻi is forecast on south facing shores, 2 to 4 feet") < 120, top[:300]
    assert "Every Kauaʻi beach, lowest surf first" in top and top.index("Poʻipū Beach Park", 400) < top.index("Hanalei Bay") < top.index("Polihale")
    D = json.loads(P.CALM_JSON_RE.search(hub)[1])
    assert D["ok"] and D["al"] == [] and D["alert"] == "" and len(D["b"]) == 3 and D["srf"]["s"] and D["t"] <= today.timestamp() * 1000 + 6e4
    assert re.search(r'<script src="/assets/calm-now\.js\?v=[0-9a-f]{10}" defer></script>', hub) and hub.count('id="cn-css"') == 1
    assert F.read_time(hub).isoformat() == "2026-12-01T05:00:00-10:00", "the freshness alarm reads the time of the reading"
    row = lambda i: text(re.search(rf'<a class="row" href="/today/{i}">.*?</a>', hub)[0])      # the by shore list: facts only, no "calm & protected"
    assert re.sub(r"\s+", " ", row("poipu")).startswith(" Poʻipū Beach Park Lifeguard 8 AM to 6 PM") and "Not a swimming beach" in row("polihale"), row("poipu")
    for f in ("kauai/index.html", "kauai-beaches.html"):          # the landing page and the beach guide: the answer, not the list
        box = P.SUM_RE.search(out[f])[0]
        assert "the lowest surf on Kauaʻi is forecast on south facing shores" in box and "<table" not in box and 'href="/today/"' in box, f
        house_rules(box, f)
    house_rules(P.CALM_RE.search(hub)[0] + P.CALM_LIST_RE.search(hub)[0], "island answer")
    assert _run("today", {**files, **out}, dict(FIXTURE, features=[], srf=srf))["kauai/index.html"] == out["kauai/index.html"], "a second run changes nothing"
    # No forecast and no alerts: the page says so and picks no beach.
    top = text(P.CALM_RE.search(_run("today", files, dict(FIXTURE, features=None))["today/index.html"])[0])
    assert "Surf alerts could not be read" in top and "surf forecast for Kauaʻi could not be read" in top and "with a lifeguard tower:" not in top


def test_a_closed_park():
    """park_closed on the app's record (Salt Pond Park, by the County of Kauaʻi on December 18, 2026, after the hurricane)."""
    rec = {"lifeguard": "full_time", "lifeguard_hours": "8am to 6pm daily", "park_closed": {"by": "County of Kauaʻi", "on": "2026-12-18", "url": "https://x.gov/parks"}}
    assert P.shut_words(rec) == "County of Kauaʻi, December 18" and P.shut_words({}) == ""
    B = {"nws": {"zone": "HIZ031", "facing": 180, "isl": "kauai"}, "lat": 21.9, "lon": -159.6, "category": "swim"}
    D = P.hub_data("today", "kauai", [("salt_pond", "Salt Pond Beach", B, FULL), ("poipu", "Poʻipū Beach Park", B, FULL)], SF.parse(DEC26),
                   {"/today/salt_pond": rec, "/today/poipu": {**rec, "park_closed": None}})
    shut, still = D["b"]
    assert shut["shut"] == "County of Kauaʻi, December 18" and not shut.get("g") and still.get("g") == "8 AM to 6 PM" and "shut" not in still
    page = "".join(f'<a class="row" href="/today/{i}"><span class="rdot rg"></span><span class="rmain"><span class="rnm">x</span><span class="rd">y</span>' for i in ("salt_pond", "poipu"))
    got = P.with_rows(page, D)
    assert "Park closed (County of Kauaʻi, December 18)" in got and got.count("Lifeguard 8 AM to 6 PM") == 1 and got.count('rdot rn') == 2, got
    files = {f: (ROOT / f).read_text() for f in ("today/salt_pond.html", "today/kekaha.html", "today/pakala.html")}
    recs, real = P.beach_records(), P.beach_records
    recs = {k: {**b, "park_closed": rec["park_closed"] if k == "/today/salt_pond" else None} for k, b in recs.items()}
    P.beach_records = lambda: recs
    try:
        out = _run("today", files, dict(FIXTURE, features=[]))
    finally:
        P.beach_records = real
    box = lambda f: re.sub(r"\s+", " ", text(re.search(r'<div class="tldr" id="tldr".*?</div>(?=\s*<)', out[f], re.S)[0])).replace(" ,", ",").strip()
    assert box("today/salt_pond.html").startswith("Park closed until further notice (official: County of Kauaʻi, notice of December 18, 2026)."), box("today/salt_pond.html")[:200]
    assert "Park closed" not in box("today/kekaha.html")
    for f in ("today/kekaha.html", "today/pakala.html"):                 # never offered as the beach nearby
        assert not re.search(r'<a class="alt" href="/today/salt_pond"', out[f]), f"{f}: still offers the closed park"
        near = P.NEAR_RE.search(out[f])
        assert not near or "/today/salt_pond" not in near[0], f"{f}: lists the closed park nearby"
    house_rules(re.search(r'<div class="tldr" id="tldr".*?</div>(?=\s*<)', out["today/salt_pond.html"], re.S)[0], "closed park box")


def test_freshness_alarm_reads_the_record():
    page = lambda rec: f'<script type="application/json" id="calm-data">{json.dumps(rec)}</script>'
    assert F.read_time(page({"at": MS("2026-12-26T05:15")})).strftime("%Y-%m-%d %H:%M") == "2026-12-26 05:15"
    assert F.read_time(page({"n": "Maui"})) is None and F.read_time("<p>nothing</p>") is None


def test_date_moves_only_with_text():
    tmp = pathlib.Path(tempfile.mkdtemp())
    try:
        (tmp / "oahu/today").mkdir(parents=True)
        page = tmp / "oahu/today/waikiki.html"
        shutil.copy(ROOT / "oahu/today/waikiki.html", page)
        h0 = page.read_text()
        h0 = P.MOD_RE.sub(r"\g<1>2000-01-01\g<2>", P.COND_RE.sub(lambda _: P.LOADING, h0, count=1))
        page.write_text(h0)
        fx = tmp / "fx.json"
        fx.write_text(json.dumps(FIXTURE))
        old_root, old_argv, old_trees = P.ROOT, sys.argv, P.TREES
        P.ROOT, P.TREES = tmp, {"oahu/today": P.TREES["oahu/today"]}
        try:
            sys.argv = ["x", "--fixture", str(fx)]
            P.main()
            h1 = page.read_text()
            assert 'data-prerendered="1"' in h1 and "2000-01-01" not in h1
            # same readings again: nothing changes, so the date must not be touched
            h1 = P.MOD_RE.sub(r"\g<1>2000-01-02\g<2>", h1)
            page.write_text(h1)
            P.main()
            assert page.read_text() == h1, "dateModified moved without a text change"
        finally:
            P.ROOT, sys.argv, P.TREES = old_root, old_argv, old_trees
    finally:
        shutil.rmtree(tmp)


def test_dated_description():
    base = "Swimming conditions today: live waves for X. Readings, not a safety verdict."
    tags = ('name="description"', 'property="og:description"', 'name="twitter:description"')
    h = "".join(f'<meta {t} content="{base}">' for t in tags)
    every = lambda x: re.findall(r'content="([^"]*)"', x)
    surf = dict(ev="High Surf Advisory", now=True, end=True, **{"from": MS("2026-12-01T03:00"), "to": MS("2026-12-02T06:00")})
    lead = P.dated_lead("Waimea Bay", FULL, surf)
    assert lead == "Dec 1: NWS High Surf Advisory until Wed 6:00 AM (read 5:00 AM HST). ", lead
    h1 = P.with_desc(h, lead)
    assert every(h1) == [lead + base] * 3                             # the search listing and the previews say the same
    day2 = dict(FULL, at="2026-12-02T05:00")
    h2 = P.with_desc(h1, P.dated_lead("Waimea Bay", day2, dict(surf, ev="High Surf Warning")))    # next day replaces, never stacks
    assert all(x.startswith("Dec 2: NWS High Surf Warning") and "Dec 1" not in x and x.count(base) == 1 for x in every(h2))
    assert P.with_desc(h2, P.dated_lead("Waimea Bay", day2, {})) == h  # nothing to warn of: the page's own description comes back
    old = P.with_desc(h, "Dec 1: waves near 2.3 ft, wind 12 mph, NWS High Surf Advisory until Wed 6:00 AM (read 5:00 AM HST). ")
    assert P.with_desc(old, "") == h                                  # as written before Dec 26: the numbers leave on the next run
    han = lambda at, s: P.dated_lead("Hanauma Bay", dict(FULL, at=at), s)
    assert han("2026-12-20T05:00", {}) == "Dec 20: Sun, open today, entry 6:45 a.m. to 1:30 p.m. (read 5:00 AM HST). "
    assert han("2026-12-22T05:00", {}) == "Dec 22: Tue, closed today (read 5:00 AM HST). " and han("2026-12-25T05:00", {}).startswith("Dec 25: Fri, closed today")
    assert han("2026-12-01T05:00", surf) == "Dec 1: Tue, closed today; NWS High Surf Advisory until Wed 6:00 AM (read 5:00 AM HST). "
    shut = {"by": "County of Kauaʻi", "on": "2026-12-18"}
    assert P.dated_lead("X", FULL, {}, shut) == "Dec 1: Tue, closed today and until further notice by the County of Kauaʻi (read 5:00 AM HST). "
    assert P.dated_lead("X", FULL, surf, shut) == "Dec 1: Tue, closed today and until further notice by the County of Kauaʻi; NWS High Surf Advisory until Wed 6:00 AM (read 5:00 AM HST). "
    assert P.dated_lead("X", FULL, None) == "" and P.dated_lead("X", dict(FULL, at=None), surf) == ""
    for x in (surf, {}, None):
        lead = P.dated_lead("Hanauma Bay", FULL, x)
        assert P.LEAD_RE.match(lead) and not re.search(r"\d(\.\d)? (ft|mph)|\bno\b", lead)   # no wave number, never "no alert"
    house_rules(h1, "dated description")


def _spots():
    r = lambda w: dict(FULL, wave=w)
    return [("hanalei", "Hanalei", "/today/hanalei", (22.2097, -159.5033), r(3.0)),
            ("anini", "ʻAnini", "/today/anini", (22.2232, -159.4523), r(1.0)),
            ("tunnels", "Tunnels", "/today/tunnels", (22.2238, -159.5636), r(2.8)),
            ("kee", "Kēʻē", "/today/kee", (22.2208, -159.5832), r(2.9)),
            ("poipu", "Poʻipū", "/today/poipu", (21.874, -159.4537), r(0.5))]


def test_nearby_kauai_pick_and_guarded_first():
    sp = _spots()
    h = P.nearby_html(sp[0], sp, True, {"kee"}, NONE)
    t = text(h)
    assert t.index("Kēʻē") < t.index("ʻAnini"), "lifeguarded beach goes first"
    assert "Poʻipū" not in t, "only the three nearest"
    assert "ʻAnini read calmer at that time" in t
    house_rules(h, "nearby kauai")
    for out, calm in ((2.9, True), (3.0, False)):                             # the sea outside the reef of the lowest one
        near = [o if o[0] != "anini" else o[:4] + (dict(o[4], outside=out),) for o in sp]
        assert ("calmer" in text(P.nearby_html(sp[0], near, True, {"kee"}, NONE)).lower()) is calm, out
    assert P.reading({"current": {"wind_speed_10m": 5}}, [1.2, 2, 6, 9, 3.4])["outside"] == 3.4 and P.reading({"current": {"wind_speed_10m": 5}}, [1.2, 2, 6, 9])["outside"] is None


def test_nothing_is_calmer_under_an_alert():
    sp, a = _spots(), {"ev": "High Surf Warning"}
    for surf in (dict(NONE, hanalei=a), dict(NONE, anini=a), None):           # this beach, the one suggested, alerts not read
        t = text(P.nearby_html(sp[0], sp, True, {"kee"}, surf))
        assert "calmer" not in t.lower() and re.search(r"Kēʻē\s+\(lifeguard tower\)", t), t
        h = P.with_alt('<a class="alt" href="/today/anini"><span>', "hanalei", surf)
        assert 'style="display:none"' in h and P.with_alt(h, "hanalei", surf) == h
        assert P.with_alt(h, "hanalei", NONE) == '<a class="alt" href="/today/anini"><span>'


def test_surf_alert_is_matched_to_the_beach():
    """The 24 Dec 2026 fault: a north shore page named the west shore's Advisory next to its own Warning."""
    cases = {c["name"]: c for c in json.loads((ROOT / "tests/nws/cases.json").read_text())}
    want = json.loads((ROOT / "tests/nws/expected.json").read_text())
    pages = {f"{isl}/{i}": b for (isl, i), b in S.beaches().items()}
    for name, c in cases.items():
        got = P.surf_cover(c["features"], pages, P.datetime.datetime.fromisoformat(c["now"]))
        assert got is not None and len(got) == 154
        for k, a in got.items():
            isl, i = k.split("/")
            assert (a["ev"] if a and a["now"] else "") == want[name][isl].get(i, ""), f"{name} {k}: {a}"
            n = a.get("next") if a else None                     # the one that follows, and one that starts within 24 hours
            assert (n["ev"] if n else "") == want[name][isl]["_then"].get(i, "").split(" until ")[0], f"{name} {k}: {a}"
            assert (a["ev"] if a and not a["now"] else "") == want[name][isl]["_due"].get(i, "").split(" from ")[0], f"{name} {k}: {a}"
    c = cases["not_started"]
    later = [a for a in P.surf_cover(c["features"], pages, P.datetime.datetime.fromisoformat(c["now"])).values() if a]
    assert later and all(not a["now"] for a in later) and " starts " in P.surf_text(later[0])
    assert P.surf_cover(None, pages, P.datetime.datetime.now(P.HST)) is None
    assert P.surf_cover([{"x": 1}], pages, P.datetime.datetime.now(P.HST)) is None, "an answer that cannot be read is not 'no alert'"


def test_an_alert_names_the_one_that_follows():
    """Dec 27 2026: an Advisory until midnight, a Warning right after it. A page that names the end of the first alone reads
    as if the surf were over. And midnight is said as 11:59 PM or 12:01 AM, because 'midnight Monday' can be either night."""
    c = next(c for c in json.loads((ROOT / "tests/nws/cases.json").read_text()) if c["name"] == "follows")
    pages = {f"{isl}/{i}": b for (isl, i), b in S.beaches().items()}
    got = P.surf_cover(c["features"], pages, P.datetime.datetime.fromisoformat(c["now"]))
    assert P.surf_text(got["kauai/hanalei"]) == ("High Surf Advisory in effect until 11:59 PM HST Sunday, December 27, "
                                                 "then High Surf Warning until 11:59 PM HST Monday, December 28")
    assert P.surf_text(got["kauai/hanalei"], True) == "High Surf Advisory until Sun 11:59 PM, then Warning until Mon 11:59 PM"
    assert P.surf_text(got["kauai/kekaha"]) == "High Surf Advisory starts 12:01 AM HST Monday, December 28"
    assert P.surf_text(got["kauai/kekaha"], True) == "High Surf Advisory from Mon 12:01 AM"
    assert not got["kauai/poipu"]
    two = json.loads(json.dumps(c["features"]))                  # two of one kind in a row read as one that lasts longer
    for f in two:
        f["properties"]["event"] = "High Surf Advisory"
    a = P.surf_cover(two, pages, P.datetime.datetime.fromisoformat(c["now"]))["kauai/hanalei"]
    assert P.surf_text(a, True) == "High Surf Advisory until Mon 11:59 PM", a
    assert P.until("2026-12-28T00:00:00-10:00") == " until 11:59 PM HST Sunday" and P.until("2026-12-28T06:00:00-10:00") == " until 6:00 AM HST Monday"
    lead = P.dated_lead("Hanalei Bay", {"at": "2026-12-27T08:00:00-10:00"}, got["kauai/hanalei"])
    assert lead == "Dec 27: NWS High Surf Advisory until Sun 11:59 PM, then Warning until Mon 11:59 PM (read 8:00 AM HST). ", lead


def test_tsunami_and_storm_alerts_go_by_island():
    """They cover every beach of an island, they are not in a search description, which Google keeps for a week, and where no
    script keeps the words live they carry the time they were read."""
    pages = {f"{isl}/{i}": b for (isl, i), b in S.beaches().items()}
    seen = set()
    for c in json.loads((ROOT / "tests/nws/big.json").read_text()):
        now = P.datetime.datetime.fromisoformat(c["now"])
        got = P.surf_cover(c["features"], pages, now)
        assert got is not None and len(got) == 154
        for k, a in got.items():
            want, isl = c["big"][k.split("/")[0]], k.split("/")[0]
            watch = (a.get("watch") or {}).get("ev", "")
            assert (a.get("ev") if a.get("call") else watch) == want or (want == "" and not watch and not a.get("call")), f"{c['name']} {k}: {a}"
            if not want:
                continue
            line = text(P.alert_text(a))
            assert f"NWS alert: {want} in effect" in line and "(official: " in line, line
            assert ("Leave the shore now." in line) == (want == "Tsunami Warning") and ("Use caution today." in line) == (not a.get("ev")), line
            box = P.tldr("A Beach", "<p></p>", FULL, a)
            assert box.index("NWS alert: ") > box.index("data-nosnippet") and "No NWS" not in box, box
            lead = P.dated_lead("Hanalei Bay", {"at": c["now"]}, a)
            assert not re.search("Tsunami|Hurricane|Tropical", lead) and ("High Surf" in lead) == ("High Surf" in a.get("ev", "")), lead
            assert "calmer" not in text(P.nearby_html(_spots()[0], _spots(), True, {"kee"}, dict(NONE, hanalei=a))).lower()
            sn = text(P.snorkel_now("today", "tunnels", FULL, a, "NWS surf forecast: 1 to 2 ft.", ""))
            assert ("surf near" in sn) == (not a.get("ev")) and (not a.get("call") or f"{want} in effect" in sn and a["call"] in sn), sn
            seen.add(want)
        ans = P.calm_answers(now, {"today": _hub(now)}, c["features"])["today"]
        land, want = text(P.landing_block("Kauaʻi", "today", ans, now)), c["big"]["kauai"]
        assert ans["ev"] == want and (f"a National Weather Service {want} was in effect for Kauaʻi." in land) == bool(want), land
        assert not want or f"When this was read, at {P.stamp(c['now'][:16])}, " in land and f"{want} in effect" not in land, land
        assert ("the lowest surf" in land) == (want not in ("Tsunami Warning", "Tsunami Watch")), land
    assert seen == {"Tsunami Warning", "Tsunami Advisory", "Tsunami Watch", "Hurricane Warning", "Tropical Storm Warning", "Hurricane Watch", "Tropical Storm Watch"}, seen


def test_the_high_surf_page():
    """What the daily job writes into /hawaii/high-surf-warning-today: every alert by island and shore with its beaches and the time it was
    read, and a dated start of the search description, which never holds a tsunami or a storm alert and never says that there is none. A
    check that failed leaves the page alone. tests/nws/pages.mjs compares the same answer with the app, beach by beach."""
    page, at = (ROOT / P.HIGH_SURF).read_text(encoding="utf-8"), P.datetime.datetime.fromisoformat
    days = {c.get("name"): c for c in json.loads((ROOT / "tests/nws/cases.json").read_text())}
    big = json.loads((ROOT / "tests/nws/big.json").read_text())
    now_part = lambda h: P.NOW_RE.search(h)[0]
    words = lambda h: re.sub(r" (?=[,.])", "", re.sub(r"\s+", " ", text(now_part(h))))
    descs = lambda h: [m[3] for m in P.DESC_RE.finditer(h)]
    plain = [P.LEAD_RE.sub("", d, count=1) for d in descs(page)]
    assert len(plain) == 3 and all(len(d) <= 160 and "NWS" not in d for d in plain), plain

    day = P.high_surf_now(page, days["follows"]["features"], at("2026-12-27T08:00:00-10:00"))
    said = words(day)
    assert "read at 8:00 AM on Sunday, December 27, 2026, Hawaiʻi time." in said, said
    assert "High Surf Advisory until Sun Dec 27, 11:59 PM, then a High Surf Warning until Mon Dec 28, 11:59 PM for north facing shores. 12 of our 32 beaches there: " in said, said
    assert 'href="/today/hanalei"' in now_part(day) and 'href="/big-island/today/' in now_part(day) and "None" not in said and "No high" not in said, said
    lead = "Dec 27: NWS High Surf Advisory until Sun Dec 27, 11:59 PM, then a High Surf Warning until Mon Dec 28, 11:59 PM on Kauaʻi, Maui and Oʻahu; "
    assert [d.startswith(lead) and d.endswith("(read 8:00 AM HST). " + p) for d, p in zip(descs(day), plain)] == [True] * 3, descs(day)
    assert '"dateModified": "2026-12-27"' in day.replace('":"', '": "') and "Updated December 27, 2026" in day and P.CALM_CSS in day
    assert P.high_surf_now(day, days["follows"]["features"], at("2026-12-27T08:00:00-10:00")) == day      # running again changes nothing
    house_rules(day, "the high surf page")

    assert P.high_surf_now(day, None, at("2026-12-27T12:00:00-10:00")) == day                              # not read
    none = P.high_surf_now(day, [], at("2026-12-29T06:00:00-10:00"))
    assert re.search(r'<p class="cn-p" data-nosnippet>No High Surf Advisory or High Surf Warning was in effect at our 154 beaches when this was '
                     r"read, at 6:00 AM on Tuesday, December 29, 2026, Hawaiʻi time", now_part(none)), words(none)
    assert descs(none) == plain and "High Surf Advisory until" not in now_part(none) and "/today/" not in now_part(none), descs(none)

    storm = P.high_surf_now(day, big[0]["features"], at(big[0]["now"]))
    said = words(storm)
    assert ("When this was read, at 8:00 AM on Sunday, December 27, 2026, Hawaiʻi time, a National Weather Service Tsunami Warning was in effect for "
            "Kauaʻi, Maui, Oʻahu and Hawaiʻi Island. Before you go near the water, look at what is in effect now") in said, said
    assert "Leave the shore now" not in said and descs(storm) == plain, descs(storm)
    said = words(P.high_surf_now(day, big[3]["features"], at(big[3]["now"])))
    assert "a National Weather Service Tropical Storm Warning and a Hurricane Watch were in effect for Maui." in said and "High Surf Warning until" in said, said
    assert P.high_surf_now("<p>another page</p>", [], at("2026-12-29T06:00:00-10:00")) == "<p>another page</p>"


def test_state_water_advisories():
    """The State's open water advisories on the beach pages, the island page and the four brown water pages. An island whose list was not
    read keeps what its pages have, and that none is open is never said where a search preview can quote it."""
    now = P.datetime.datetime.now(P.HST)
    day = lambda d: f"{d:%B} {d.day}, {d.year}"
    old, new = now - P.datetime.timedelta(days=79), now - P.datetime.timedelta(days=1)
    short = lambda d: f"{d:%b} {d.day}" + (f", {d.year}" if d.year != now.year else "")
    long_ = lambda d: f"{d:%B} {d.day}" + (f", {d.year}" if d.year != now.year else "")
    adv = lambda kind, place, d, *ids: {"type": kind, "place": place, "posted": f"{d:%Y-%m-%d}", "wide": not ids, "beaches": list(ids)}
    kauai = lambda *l, more=(): {"kauai": {"at": now.isoformat(), "island": "kauai", "rivers": {}, "tests": {}, "adv": list(l), "more": list(more)}}
    beaches, brown, maui = ("hanamaulu", "lydgate", "wailua", "hanalei", "poipu", "tunnels"), "hawaii/brown-water-advisory-kauai.html", "hawaii/brown-water-advisory-maui.html"
    files = {f: (ROOT / f).read_text() for f in (*(f"today/{b}.html" for b in beaches), "today/index.html", "kauai/index.html", brown, maui)}
    run = lambda pages, water: _run("today", pages, dict(FIXTURE, features=[], water=water))
    descs = lambda h: [m[3] for m in P.DESC_RE.finditer(h)]
    line = lambda h: [re.sub(r"\s+(?=[).])", "", re.sub(r"\s+", " ", text(x))).strip() for x in P.WATER_LINE_RE.findall(h)]
    box = lambda h, r: re.sub(r"\s+", " ", text(r.search(h)[0]))
    open_ = lambda h: re.sub(r"<p[^>]*data-nosnippet[^>]*>.*?</p>", "", h, flags=re.S)

    quiet = run(files, kauai())                                    # read, and none is open
    for b in beaches:
        h = quiet[f"today/{b}.html"]
        assert line(h) == [] and not any("State" in d and "advisory" in d for d in descs(h)), b
    assert 'class="alt" href="/today/lydgate"' in quiet["today/wailua.html"] and "/today/wailua" in P.NEAR_RE.search(quiet["today/lydgate.html"])[0]
    said = box(quiet[brown], P.WATER_NOW_RE)
    assert "No water advisory was open on Kauaʻi when we read the list" in said and day(now) in said, said
    assert "No water advisory" not in open_(P.WATER_NOW_RE.search(quiet[brown])[0]) and all("Dec" not in d and "advisory at" not in d for d in descs(quiet[brown])), descs(quiet[brown])
    assert quiet[maui] == files[maui], "an island that was not read"

    some = kauai(adv("brown", "Hanamaʻulu Beach", old, "hanamaulu"), adv("sewage", "Lydgate <b>Park</b>", new, "lydgate"), adv("bacteria", "Lydgate", old, "lydgate"), adv("brown", "Wailua", old, "wailua"),
                 more=[{"type": "brown", "place": "Waimea Bay Landing", "posted": f"{new:%Y-%m-%d}"}])
    got = run(quiet, some)
    h = got["today/hanamaulu.html"]
    assert line(h) == [f"State brown water advisory, posted {long_(old)} for Hanamaʻulu Beach and still open on {day(now)} (official: Hawaiʻi Department of Health)."], line(h)
    glance = re.search(r'<div class="tldr" id="tldr".*?<!--/tldr-->', h, re.S)[0]
    assert glance.index('id="water-line"') < glance.index("data-nosnippet") < glance.index("Today at a glance"), "it still reads true next week, so it is open to previews"
    assert [d.startswith(f"Dec 1: State brown water advisory since {short(old)} (read 5:00 AM HST). ") for d in descs(h)] == [True] * 3, descs(h)
    two = line(got["today/lydgate.html"])
    assert len(two) == 1 and f"State sewage spill advisory, posted {long_(new)} for Lydgate &lt;b&gt;Park&lt;/b&gt; and still open" in two[0] and "State bacteria advisory, posted" in two[0], two
    assert descs(got["today/lydgate.html"])[0].startswith(f"Dec 1: State sewage spill advisory since {short(new)}; State bacteria advisory since {short(old)} (read ")
    assert P.LEAD_RE.sub("", descs(h)[0], count=1) == P.LEAD_RE.sub("", descs(quiet["today/hanamaulu.html"])[0], count=1)
    # Nobody is sent to one of them: not as the calmer beach, not among the beaches nearby, not on the island page.
    assert 'class="alt" style="display:none" href="/today/lydgate"' in got["today/wailua.html"] and "/today/wailua" not in P.NEAR_RE.search(got["today/lydgate.html"])[0]
    D = json.loads(P.CALM_JSON_RE.search(got["today/index.html"])[1])
    assert D["wa"]["adv"] == some["kauai"]["adv"] and "rivers" not in D["wa"] and [b["i"] for b in D["b"] if b.get("sm")] == ["hanalei", "hanamaulu", "lydgate", "wailua"], D["b"]
    for f in ("today/index.html", "kauai/index.html"):
        top = box(got[f], P.CALM_RE if f.startswith("today") else P.SUM_RE)
        assert "State brown water advisory at" in top and "Hanamāʻulu Beach Park" in top and "State sewage spill advisory at Lydgate" in top, top
    said = box(got[brown], P.WATER_NOW_RE)
    assert "State brown water advisories at 3 places." in said and "Waimea Bay Landing , posted" in said and f"{day(now)}, Hawaiʻi time" in said and "&lt;b&gt;" in P.WATER_NOW_RE.search(got[brown])[0], said
    assert re.match(rf"{now:%b} {now.day}: State brown water advisory at Waimea Bay Landing, .* and .*, Kauaʻi \(read \d+:\d\d [AP]M HST\)\. ", descs(got[brown])[0]), descs(got[brown])
    assert "No water" not in said and f'"dateModified":"{now:%Y-%m-%d}"' in got[brown].replace('": "', '":"') and got[maui] == files[maui]
    house_rules(glance, "the box of a beach under a State advisory")
    house_rules(got[brown], brown)

    # The next run cannot read the list. What was said stays, with its own day, and nothing is called calmer.
    gone = run(got, {})
    assert line(gone["today/hanamaulu.html"]) == line(h) and line(gone["today/lydgate.html"]) == two and gone[brown] == got[brown]
    assert all('class="alt" href' not in gone[f"today/{b}.html"] and "read calmer" not in gone[f"today/{b}.html"] for b in beaches)
    assert json.loads(P.CALM_JSON_RE.search(gone["today/index.html"])[1])["wa"] == D["wa"] and "State brown water advisory at" in box(gone["today/index.html"], P.CALM_RE)
    # And the one after that finds them lifted.
    done = run(gone, kauai())
    assert all(line(done[f"today/{b}.html"]) == [] and descs(done[f"today/{b}.html"]) == descs(quiet[f"today/{b}.html"]) for b in beaches)
    assert 'class="alt" href="/today/lydgate"' in done["today/wailua.html"] and descs(done[brown]) == descs(quiet[brown])

    # Brown water over the whole island: said at every beach, and it closes those where a stream reaches the sea.
    wide = run(quiet, kauai(adv("brown", "", new)))
    for b in beaches:
        assert line(wide[f"today/{b}.html"]) == [f"State brown water advisory, posted {long_(new)} for the whole island and still open on {day(now)} (official: Hawaiʻi Department of Health)."], b
    assert 'class="alt" style="display:none" href="/today/lydgate"' in wide["today/wailua.html"] and "State brown water advisory for the whole island" in box(wide["today/index.html"], P.CALM_RE)
    assert descs(wide[brown])[0].startswith(f"{now:%b} {now.day}: State brown water advisory for all of Kauaʻi, posted {short(new)} (read "), descs(wide[brown])

    # The snorkel section of a beach page gives no numbers under one that closes the beach.
    fc = "NWS surf forecast for north facing shores: 2 to 4 ft Saturday morning (official: X)."
    foul = {"line": ["State brown water advisory, posted December 1 for Tunnels and still open on December 2, 2026"], "said": [], "out": True}
    shut, some_ = (text(P.snorkel_now("today", "tunnels", FULL, {}, fc, "", w)) for w in (foul, {**foul, "out": False}))
    assert "State brown water advisory, posted December 1" in shut and "Stay out of the water." in shut and " ft Saturday" not in shut and "surf near" not in shut, shut
    assert "2 to 4 ft Saturday" in some_ and "surf near" in some_

    # What this script writes, the daily job also commits.
    job = (ROOT / ".github/workflows/daily-freshness.yml").read_text()
    add = re.search(r"git add (.*)", job)[1].split()
    assert len(P.BROWN) == 4 and all((ROOT / f).exists() and f in add for f in (*P.BROWN, P.HIGH_SURF)), "a page this script writes is not in the git add line of the daily job"


def test_nearby_other_islands_readings_only():
    sp = _spots()
    t = text(P.nearby_html(sp[0], sp, False, {"kee"}))
    assert "calmer" not in t.lower() and "lifeguard tower" not in t
    assert "Nearby beaches, same reading" in t


def test_nearby_no_pick_when_close():
    sp = [x[:4] + (dict(FULL, wave=2.0 + i * 0.1),) for i, x in enumerate(_spots())]
    assert "read calmer" not in P.nearby_html(sp[0], sp, True, set(), NONE)

def test_tide_line():
    st = ("1611400", "Nāwiliwili")
    preds = [("2026-12-21 03:12", 1.94, "H"), ("2026-12-21 09:40", 0.31, "L")]
    t = P.tide_line(st, preds, "2026-12-21")
    assert t.startswith("NOAA tide predictions for Monday, December 21 at the Nāwiliwili station"), t
    assert "high 1.9 ft at 3:12 AM, low 0.3 ft at 9:40 AM" in t, t
    assert t.endswith("Predicted for the station, not measured at the beach."), t
    assert P.tide_line(st, [], "2026-12-21") == "" and P.tide_line(None, preds, "2026-12-21") == ""
    assert "\u2014" not in t and "\u2013" not in t


def test_nearby_never_crosses_a_roadless_stretch():
    r = lambda w: dict(FULL, wave=w)
    sp = [("polihale", "Polihale", "/today/polihale", (22.0829, -159.7646), r(6.0)),
          ("kee", "Keʻe", "/today/kee", (22.2208, -159.5832), r(1.0)),
          ("kekaha", "Kekaha", "/today/kekaha", (21.9694, -159.7178), r(3.0)),
          ("pakala", "Pakalā", "/today/pakala", (21.94, -159.647), r(3.0)),
          ("poipu", "Poʻipū", "/today/poipu", (21.874, -159.4537), r(2.0))]
    for t in (text(P.nearby_html(sp[0], sp, True, {"kee", "kekaha", "poipu"}, NONE)), text(P.near_now(sp[0], sp))):
        assert "Keʻe" not in t and "Kekaha" in t and "Poʻipū" in t, t        # 15 miles in a straight line, around the island by road
    assert "Polihale" not in text(P.near_now(sp[1], sp))


def test_near_now_box_and_titles():
    me = ("a", "A Beach", "", (21.0, -157.0), FULL)
    others = [("b", "B Beach", "/oahu/today/b", (21.01, -157.0), FULL), ("c", "C Beach", "/oahu/today/c", (21.3, -157.0), dict(FULL, wave=0.5)),
              ("d", "D Beach", "/oahu/today/d", (21.1, -157.0), None)]
    box = P.near_now(me, others)
    assert P.NEAR_RE.fullmatch(box), "the box must match its own marker so the next run can replace it"
    t = text(box)
    assert "Readings at nearby beaches" in t and "5:00 AM HST" in t and "not a ranking" in t
    assert t.index("B Beach") < t.index("C Beach") and "D Beach" not in t        # nearest first, no reading no row
    assert "calmer" not in t.lower() and "right now" not in t.lower()
    assert box.count('data-ev="nearby_click"') == 2
    house_rules(box, "near-now")
    assert P.near_now(me, []) == P.NEAR_EMPTY
    # A title never carries a date: Google's copy is often a week old.
    assert P.beach_title("Hanalei Bay") == "Hanalei Bay swimming conditions today: live waves and wind"
    assert P.beach_title("Two Step", noswim=True) == "Two Step today: live waves and wind reading"
    hub = "<title>Maui Beach Conditions Today: Live Surf at 45 Beaches</title>"
    assert P.hub_title(hub.replace("Today:", "Today, Dec 1:")) == hub == P.hub_title(hub)


def test_new_page_without_a_reading_is_not_fresh():
    """A beach page added after the last run must not be skipped by the daily job's "Already fresh?" step."""
    tmp = pathlib.Path(tempfile.mkdtemp())
    try:
        for hub in F.HUBS:
            (tmp / hub).mkdir(parents=True)
        (tmp / "today/read.html").write_text(P.missing_block("X", "5:00 AM HST"))    # asked, no answer: counts as read
        assert F.unread_pages(tmp) == []
        (tmp / "today/moloaa.html").write_text(P.LOADING)
        assert F.unread_pages(tmp) == ["/today/moloaa"]
    finally:
        shutil.rmtree(tmp)
    assert F.unread_pages(ROOT) == [], "a beach page on disk has never been given a reading"


def test_new_beach_builder_leaves_built_pages_alone():
    """Running it again must not put the loading line back or move dateModified."""
    import build_new_beach_pages as N
    tmp = pathlib.Path(tempfile.mkdtemp())
    try:
        for d in ("today", "big-island/today", "scripts/data"):
            shutil.copytree(ROOT / d, tmp / d)
        for f in ("llms.txt", "sitemap.xml"):
            shutil.copy(ROOT / f, tmp / f)
        (tmp / "data").symlink_to(ROOT / "data")
        page, gone = tmp / "today/moloaa.html", tmp / "today/wainiha.html"
        gone.unlink()
        before = {p: p.read_bytes() for d in ("today", "big-island/today") for p in (tmp / d).glob("*.html") if p.name != "index.html"}
        old, old_argv = (N.ROOT, N.GRID, T.ROOT), sys.argv
        N.ROOT, N.GRID, T.ROOT, sys.argv = tmp, tmp / "scripts/data/beach-word-grid.csv", tmp, ["x"]
        try:
            N.main()
        finally:
            (N.ROOT, N.GRID, T.ROOT), sys.argv = old, old_argv
        assert page.exists() and all(p.read_bytes() == b for p, b in before.items()), "a page with a reading was written over"
        assert P.LOADING in gone.read_text(), "a missing page is still built"
    finally:
        shutil.rmtree(tmp)


def test_a_dropped_connection_is_asked_again():
    f, surf = {"current": {"wind_speed_10m": 9, "time": "2026-12-20T05:00"}, "daily": {}}, {"maui": {"time": "2026-12-20T04:45", "b": {f"b{i}": [3.1, 3.4, 5, 9] for i in range(45)}}, "oahu": None}
    points = [(20.0 + i / 100, -156.0, "maui", f"b{i}") for i in range(45)]      # two groups: 40 and 5
    kept, calls, naps = (P.get, P.time.sleep), [], []

    def run(drops):
        calls.clear(); naps.clear()

        def fake(url, timeout=25):
            calls.append(url)
            if len(calls) in drops:
                raise OSError("dropped")
            n = url.split("latitude=")[1].split("&")[0].count(",") + 1
            return [dict(f) for _ in range(n)]
        P.get, P.time.sleep = fake, naps.append
        try:
            return P.fetch_readings(points, surf)
        finally:
            P.get, P.time.sleep = kept

    good = run(())
    assert all(r and r["wave"] == 3.1 and r["at"] == "2026-12-20T04:45" for r in good) and len(calls) == 2 and sum(naps) == 2     # nothing waits on a good run
    assert run((2,)) == good and naps.count(P.RETRY_AFTER[0]) == 1                               # the last call drops once
    assert run((2, 3)) == good and [n for n in naps if n > 1] == list(P.RETRY_AFTER)             # and twice
    out = run((2, 3, 4))
    assert out[:40] == good[:40] and out[40:] == [None] * 5                                      # three times: those beaches have none
    points[0] = points[0][:2] + ("oahu", "b0")                                                   # no surf for that island: no reading, wind or not
    out = run(())
    assert out[0] is None and out[1:] == good[1:]


def test_the_surf_is_asked_for_by_island():
    """One answer of our server for each island. An old one is no answer, one with a gap is asked for again, and what came in the end counts."""
    now, kept, calls, naps = P.datetime.datetime(2026, 12, 20, 6, 0, tzinfo=P.HST), (P.get, P.time.sleep), [], []
    full, gap, dead = {"a": [1.2, 1.4, 4, 8]}, {"a": [1.2, 1.4, 4, 8], "b": [None] * 4}, None

    def run(plan):
        calls.clear(); naps.clear()

        def fake(url, timeout=25):
            k = url.split("island=")[1]
            calls.append(k)
            assert url == P.SITE + "/api/wx?k=surf&island=" + k
            at, b = (plan.get(k) or [("05:45", full)])[min(calls.count(k), len(plan.get(k) or [0])) - 1]
            if b == "drop":
                raise OSError("dropped")
            return {"at": "x", "time": f"2026-12-20T{at}", "b": b} if b else {"at": "x", "b": None}
        P.get, P.time.sleep = fake, naps.append
        try:
            return {k: v and v["b"] for k, v in P.fetch_surf(now).items()}
        finally:
            P.get, P.time.sleep = kept
    every = dict.fromkeys(P.ISLES.values(), full)
    assert run({}) == every and sorted(calls) == sorted(every) and naps == [0]                    # nothing waits on a good run
    assert run({"maui": [("05:45", "drop"), ("05:45", full)]}) == every and calls.count("maui") == 2 and len(calls) == 5
    assert run({"maui": [("05:45", dead), ("03:45", full), ("05:45", full)]}) == every and naps == [0, *P.SURF_AFTER]
    assert run({"maui": [("03:45", full)]}) == dict(every, maui=None) and calls.count("maui") == 3       # older than two hours, three times
    assert run({"oahu": [("05:45", gap)]}) == dict(every, oahu=gap) and calls.count("oahu") == 3          # the gap stays, the rest is used
    assert run({"oahu": [("05:45", gap), ("05:45", "drop")]}) == dict(every, oahu=gap)


def test_the_alerts_are_kept_for_an_outage():
    """The list the job has read goes to scripts/last_alerts.mjs with its time, as it came (tests/nws/last_alerts.mjs has the rest).
    A run on made up data keeps nothing, and a script that fails does not stop the job."""
    feats, now, kept, asked = [{"properties": {"event": "High Surf Warning"}}], P.datetime.datetime(2026, 12, 28, 20, 5, tzinfo=P.HST), P.subprocess.run, []

    def run(cmd, **kw):
        if not str(cmd[-1]).endswith("last_alerts.mjs"):
            return kept(cmd, **kw)
        asked.append((pathlib.Path(cmd[-1]), json.loads(kw["input"])))
        raise P.subprocess.CalledProcessError(1, cmd, stderr="no")
    page = "today/hanalei.html"
    one = {page: (ROOT / page).read_text()}
    # The job as it runs each morning, with these answers of the network in place of the real ones.
    names = ("fetch_surf", "fetch_readings", "fetch_alerts", "fetch_tides", "fetch_water")
    real, read, argv, tree, root = [getattr(P, n) for n in names], SF.read, sys.argv, P.TREES, P.ROOT

    def job(list_, *flags):
        del asked[:]
        tmp = pathlib.Path(tempfile.mkdtemp())
        for f in (page, "netlify/functions/data/beaches.json", "assets/calm-now.js"):
            (tmp / f).parent.mkdir(parents=True, exist_ok=True)
            shutil.copy(ROOT / f, tmp / f)
        P.fetch_surf, P.fetch_readings, P.fetch_alerts = lambda now: {}, lambda pts, surf: [P.reading(FIXTURE["forecast"], FIXTURE["surf"]) for _ in pts], lambda: (None if list_ is None else [], list_)
        P.fetch_tides, P.fetch_water, SF.read = lambda day: {}, lambda: {}, lambda get: None
        P.ROOT, P.TREES, sys.argv = tmp, {"today": tree["today"]}, ["x", *flags]
        try:
            P.main()
        finally:
            shutil.rmtree(tmp)
            P.ROOT, P.TREES, sys.argv, SF.read = root, tree, argv, read
            for n, f in zip(names, real):
                setattr(P, n, f)
        return [x[1]["features"] for x in asked]
    P.subprocess.run = run
    try:
        P.keep_alerts(feats, now)
        assert len(asked) == 1 and asked[0][0].is_file()
        assert asked[0][1] == {"at": "2026-12-28T20:05:00-10:00", "features": feats}
        _run("today", one, dict(FIXTURE, features=feats))
        assert len(asked) == 1, "a run on made up data kept its alerts"
        assert job(feats) == [feats] and job([]) == [[]], "the job does not keep the list it has read"
        assert job(None) == [], "a list that could not be read was kept"
        assert job(feats, "--dry-run") == [], "a dry run kept the list"
    finally:
        P.subprocess.run = kept


def test_tldr_box():
    h = (ROOT / "oahu/today/waikiki.html").read_text()
    c = dict(FULL, at="2026-12-20T05:00")
    box = P.tldr("Waikīkī Beach (Beach Center)", h, c, dict(ev="High Surf Advisory", now=True, end=True, **{"from": 0, "to": MS("2026-12-21T06:00")}), tree="oahu/today")
    assert "Today at a glance" in box and "Sun, Dec 20, read 5:00 AM HST" in box and "NWS surf alert: High Surf Advisory in effect until 6:00 AM HST Monday, December 21 (official: " in box
    assert "Lifeguard: 8am to 6:30pm daily (official: " in box and "City and County of Honolulu Ocean Safety" in box
    assert "Official sources: " in box and "a forecast model" in box and "official: <a href=\"https://open-meteo" not in box
    h1 = P.with_tldr(h, box)
    assert h1.count('id="tldr"') == 1 and h1.index('id="tldr"') > h1.index("</h1>")
    assert P.with_tldr(h1, box) == h1                                 # same box again: nothing moves
    assert P.with_tldr(h1, P.tldr("X", h, dict(c, at="2026-12-21T05:00"), {})).count('id="tldr"') == 1   # next day replaces
    assert "deaths" not in P.one_thing(h) and P.one_thing(h)            # the death sentence is skipped, another is kept
    hb = P.tldr("Hanauma Bay", (ROOT / "oahu/today/hanauma_bay.html").read_text(), dict(c, at="2026-12-22T05:00"), {})
    assert "Hanauma Bay: closed today (official: " in hb and "honolulu.gov/dpr" in hb
    assert "No reading this time" in P.tldr("X", h, None, None, "5:00 AM HST")
    house_rules(box, "tldr box")
    # Google keeps a copy for a week: every dated line is hidden from its previews, the lines that stay true are not.
    # An alert with its end time is the one dated line left open: it still reads true when it is over.
    hide = lambda b: re.search(r"<div data-nosnippet>(.*?)</div>", b, re.S)[1]
    line = "NWS surf forecast for south facing shores: 2 to 4 ft Sunday morning (official: X, issued Sun 4:07 AM HST)."
    open_end = P.tldr("X", h, c, dict(ev="High Surf Warning", now=True, end=False, **{"from": 0, "to": 0}))
    for b in (box, hb, open_end, P.tldr("X", h, c, {}, fc=line), P.tldr("X", h, None, {}, "5:00 AM HST")):
        shown = b.replace(hide(b), "")
        assert not re.search(r"at a glance|surf near|surf forecast for|closed today|No reading|No NWS", shown), shown
        assert "Lifeguard: " in shown and "Know: " in shown and "Lifeguard: " not in hide(b)
    assert "No NWS surf alert in effect" in hide(P.tldr("X", h, c, {})) and "High Surf Warning in effect (official" in hide(open_end)
    # The official word first: the alert, then the forecast, then our own reading.
    full = text(P.tldr("X", h, c, dict(ev="High Surf Advisory", now=True, end=True, **{"from": 0, "to": MS("2026-12-21T06:00")}), fc=line))
    order = [full.index(x) for x in ("NWS surf alert: High Surf Advisory", "Today at a glance", "NWS surf forecast for", "Our reading for this beach: surf near 2.3 ft", "Ours is the sea that reaches this beach", "Lifeguard: ")]
    assert order == sorted(order) and full.strip().startswith("NWS surf alert"), full
    quiet = text(P.tldr("X", h, c, {}, fc=line))
    assert quiet.index("NWS surf forecast for") < quiet.index("No NWS surf alert in effect") < quiet.index("Our reading for this beach")
    assert "The forecast is the full face" not in P.tldr("X", h, c, {})             # nothing to compare without a forecast
    assert "It is the sea that reaches this beach" in P.tldr("X", h, c, {}) and "It is the sea that reaches this beach" not in P.tldr("X", h, c, {}, fc=line)


OMR = """SXHW80 PHFO 290115
OMRHFO

SURF OBSERVATIONS
NATIONAL WEATHER SERVICE HONOLULU HI
315 PM HST MON DEC 28 2026

LOCATION        TIME   SURF HEIGHT DIR   PER                  REMARKS
KEE          1055 AM        25-35+  NW    14
POIPU       
SALT POND    1045 AM           1-2   S    10
WANINI       1255 PM         20-25  NW    14
$$
WAIKIKI      0945 AM           0-1             NE 10-15       CANOES
SANDY BEACH  0940 AM             0            ENE 15-20  SHORE BREAK
MAKAPUU      0945 AM           4-2            ENE 15-20
EHUKAI       0945 AM          HIGH            ENE 15-20
NEW BEACH    0945 AM           2-3            ENE 15-20
"""


def test_what_lifeguards_saw():
    S = P.SEEN
    seen = S.parse(OMR)
    assert sorted(seen) == ["oahu/today/sandy_beach", "oahu/today/waikiki", "today/anini", "today/kee"], sorted(seen)
    assert S.parse("") == {} and S.parse(OMR.replace("DEC 28", "DEC 41")) == {} and S.parse(OMR.replace("315 PM HST MON", "NOON")) == {}
    at = lambda d, hh, m=0: datetime.datetime(2026, 12, d, hh, m, tzinfo=S.HST)
    w = seen["oahu/today/waikiki"]
    assert S.said(w, at(28, 18)) == "Seen at the beach by lifeguards or observers: 0 to 1 ft at 9:45 AM HST on Monday, December 28"
    assert S.said(w, at(29, 9, 45)) and not S.said(w, at(29, 9, 46)) and not S.said(w, at(28, 9)) and S.said(None, at(28, 18)) == ""
    assert "25 to 35 ft with higher sets, at 10:55 AM" in S.said(seen["today/kee"], at(28, 18))
    assert "flat (0 ft) at 9:40 AM" in S.said(seen["oahu/today/sandy_beach"], at(28, 18)) and "at 12:55 PM" in S.said(seen["today/anini"], at(28, 18))
    assert all((ROOT / f"{x}.html").exists() for x in S.PLACES.values()) and len(set(S.PLACES.values())) == len(S.PLACES)
    assert not [x for x in S.PLACES.values() if P.beach_records().get("/" + x, {}).get("park_closed")], "a closed park has a line on what was seen there"
    assert S.read(lambda url: {"@graph": [{"id": "x"}]} if url == S.LIST else {"productText": OMR}) == seen and S.read(lambda url: {}) == {}

    h = (ROOT / "oahu/today/waikiki.html").read_text()
    c, said = dict(FULL, at="2026-12-28T17:00"), S.said(w, at(28, 18))
    box = P.tldr("X", h, c, {}, fc="NWS surf forecast for south facing shores: 1 to 3 ft.", seen=said)
    shown = text(box)
    assert shown.index("NWS surf forecast") < shown.index("Seen at the beach") < shown.index("It can have changed since.") < shown.index("Our reading for this beach")
    assert "Seen at" not in box.replace(re.search(r"<div data-nosnippet>(.*?)</div>", box, re.S)[1], ""), "a dated line is open to previews"
    assert '<p class="seen"' in box and "[data-surf=soon]) .seen{display:none}" in box
    assert "Seen at the beach" in P.tldr("X", h, None, {}, "5:00 AM HST", seen=said)           # it does not hang on the wave model
    h1 = P.with_tldr(h, box)
    assert P.with_tldr(h1, box) == h1 and "Seen at" not in P.with_tldr(h1, P.tldr("X", h, c, {}))
    # Never beside an alert, one that starts soon included, nor when the alerts could not be read.
    for surf in (None, dict(ev="High Surf Advisory", now=True, end=True, **{"from": 0, "to": MS("2026-12-29T06:00")})):
        assert "Seen at" not in P.tldr("X", h, c, surf, seen=said) and "SEEN" not in P.tldr("X", h, c, surf, seen=said)
    house_rules(box, "what was seen")
    for b in (P.block("X", c, ""), P.missing_block("X", "5:00 AM HST")):
        assert b.startswith('<div id="cond-body" data-nosnippet>') and P.COND_RE.fullmatch(b)
    l1 = P.with_sources_ld(h1, "oahu/today", "Waikīkī Beach (Beach Center)")
    assert P.with_sources_ld(l1, "oahu/today", "Waikīkī Beach (Beach Center)") == l1   # running again changes nothing
    ld = json.loads(P.LD_BLOCK.search(l1).group(2))
    page = [n for n in ld.get("@graph", [ld]) if n.get("@type") == "WebPage"][0]
    assert any("weather.gov/hfo" in s.get("url", "") for s in page["isBasedOn"]) and page["citation"]


if __name__ == "__main__":
    fails = 0
    for name, fn in list(globals().items()):
        if name.startswith("test_") and callable(fn):
            try:
                fn()
                print(f"ok   {name}")
            except Exception as err:
                fails += 1
                print(f"FAIL {name}: {err.__class__.__name__} {err}")
    print("all passed" if not fails else f"{fails} failed")
    sys.exit(1 if fails else 0)
