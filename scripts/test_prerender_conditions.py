#!/usr/bin/env python3
"""Tests for scripts/prerender_conditions.py. No network: an inline fixture stands in for Open-Meteo.

Run: python3 scripts/test_prerender_conditions.py   (or pytest)

Checks: readings are written as static dated text, a missing value is named as
missing, no made up time, no "now" wording, a failed fetch says there is no
reading, and dateModified moves only when the text moved.
"""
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
import build_today_pages as T  # noqa: E402
import today_script as S  # noqa: E402

FULL = {"wave": 2.3, "period": 11, "wind": 12, "gust": 18, "dir": 70, "air": 79, "uv": 0, "rain": 0,
        "at": "2026-12-01T05:00", "wave_max": 2.9, "wind_max": 16, "gust_max": 22, "uv_max": 8, "rain_sum": 0.02}
FIXTURE = {"forecast": {"current": {"time": "2026-12-01T05:00", "temperature_2m": 79, "precipitation": 0,
                                    "wind_speed_10m": 12, "wind_gusts_10m": 18, "wind_direction_10m": 70, "uv_index": 0},
                        "daily": {"wind_speed_10m_max": [16], "wind_gusts_10m_max": [22], "uv_index_max": [8],
                                  "precipitation_sum": [0.02]}},
           "marine": {"current": {"wave_height": 2.3, "wave_period": 11}, "daily": {"wave_height_max": [2.9]}},
           "alerts": []}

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
    assert "waves near 2.3 ft" in t and "wind 12 mph from the east" in t
    assert "Missing from this reading" not in t
    assert "rewritten a few times a day, not live" in t
    assert not re.search(r"\bright now\b|\bnow\b", t, re.I)
    house_rules(b, "full")


def test_missing_values_are_named():
    c = dict(FULL, period=None, air=None, uv_max=None)
    t = text(P.block("Waikīkī Beach", c, ""))
    assert "Missing from this reading: wave period, air temperature, UV index." in t
    assert "°F" not in t


def test_no_made_up_time():
    t = text(P.block("Waikīkī Beach", dict(FULL, at=None), ""))
    assert "at a time the feed did not give" in t
    assert P.stamp(None) is None and P.stamp("not a time") is None


def test_missing_block():
    b = P.missing_block("Waikīkī Beach", "5:00 AM HST on Tuesday, December 1, 2026")
    assert P.COND_RE.search(b), "the next run must still find the card"
    assert "No reading for Waikīkī Beach" in text(b)
    house_rules(b, "missing")


def test_hub_headers():
    h = P.hub_block("Oʻahu", [("Waikīkī Beach", "/oahu/today/waikiki", FULL)], "")
    assert "Waves at reading" in h and "Wind at reading" in h
    assert not re.search(r"\bnow\b", text(h), re.I)
    house_rules(h, "hub")


def test_island_summary_names_no_beach():
    lo, hi = dict(FULL, wave=1.2, wind=4.0), dict(FULL, wave=6.8, wind=17.0)
    rows = [("Waikīkī Beach", "/oahu/today/waikiki", lo), ("Sunset Beach", "/oahu/today/sunset", hi)]
    coasts = [("South Shore", {"/oahu/today/waikiki"}), ("North Shore", {"/oahu/today/sunset"})]
    h = P.summary_block("Oʻahu", rows, coasts, "")
    t = text(h)
    assert "1.2 to 6.8 ft" in t and "4 to 17 mph" in t and "South Shore, 1.2 ft; North Shore, 6.8 ft" in t
    assert "Waikīkī" not in t and "Sunset" not in t, "the summary must not single out a beach"
    assert re.search(r"\b20\d\d\b", t), "the summary carries the date of the reading"
    assert P.summary_block("Oʻahu", [], coasts, "") == P.SUM_EMPTY
    assert P.with_summary("<p>x</p>" + P.HUB_EMPTY, h, '<div id="hub-readings">').count('id="island-summary"') == 1
    assert P.with_summary(P.with_summary(P.SUM_EMPTY, h), h) == h
    house_rules(h, "summary")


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
    base = "Today's wave height for X. Conditions and facts, not a verdict."
    tags = ('name="description"', 'property="og:description"', 'name="twitter:description"')
    h = "".join(f'<meta {t} content="{base}">' for t in tags)
    search = lambda x: re.search(r'<meta name="description" content="([^"]*)"', x)[1]
    previews = lambda x: re.findall(r'<meta (?:property="og|name="twitter):description" content="([^"]*)"', x)
    surf = dict(ev="High Surf Advisory", now=True, end=True, **{"from": MS("2026-12-01T03:00"), "to": MS("2026-12-02T06:00")})
    lead = P.desc_lead("Waimea Bay", "Oʻahu", FULL, surf)
    assert lead == "Dec 1: waves near 2.3 ft, wind 12 mph, NWS High Surf Advisory until Wed 6:00 AM (read 5:00 AM HST). ", lead
    h1 = P.with_desc(h, lead, P.preview_lead("Waimea Bay", FULL, surf))
    # The search listing carries the readings. A link preview carries the alert and no wave or wind number.
    assert search(h1) == lead + base
    assert previews(h1) == ["Dec 1: NWS High Surf Advisory until Wed 6:00 AM (read 5:00 AM HST). " + base] * 2, previews(h1)
    day2 = dict(FULL, at="2026-12-02T05:00")
    h2 = P.with_desc(h1, P.desc_lead("Waimea Bay", "Oʻahu", day2, {}), P.preview_lead("Waimea Bay", day2, {}))   # next day replaces, never stacks
    assert "Dec 1:" not in h2 and search(h2).startswith("Dec 2: waves near") and "alert" not in search(h2) and h2.count(base) == 3
    assert previews(h2) == [base] * 2                                  # nothing to warn of: no dated sentence in a preview
    assert P.with_desc(h2, "", "") == h                               # no reading: the page's own description comes back
    old = P.with_desc(h, lead, lead)                                  # as written before Dec 25: the numbers leave on the next run
    assert previews(P.with_desc(old, lead, "")) == [base] * 2
    assert P.preview_lead("Hanauma Bay", dict(FULL, at="2026-12-20T05:00"), {}) == "Dec 20: Sun, open today, entry 6:45 a.m. to 1:30 p.m. (read 5:00 AM HST). "
    assert P.preview_lead("Hanauma Bay", FULL, surf) == "Dec 1: Tue, closed today; NWS High Surf Advisory until Wed 6:00 AM (read 5:00 AM HST). "
    assert P.preview_lead("X", FULL, None) == "" and P.preview_lead("X", dict(FULL, at=None), surf) == ""
    for x in (surf, {}, None):
        assert not re.search(r"\d(\.\d)? (ft|mph)", P.preview_lead("Hanauma Bay", FULL, x))
    assert "NWS" not in P.desc_lead("X", "Maui", FULL, None)       # alerts not read: say nothing about them
    assert P.desc_lead("X", "Maui", dict(FULL, at=None), {}) == ""    # no time from the feed: no dated line
    assert P.desc_lead("Hanauma Bay", "Oʻahu", dict(FULL, at="2026-12-20T05:00"), {}).startswith("Dec 20 (Sun, open today, entry 6:45 a.m. to 1:30 p.m.): waves")
    assert P.desc_lead("Hanauma Bay", "Oʻahu", dict(FULL, at="2026-12-22T05:00"), {}).startswith("Dec 22 (Tue, closed today): waves")
    assert P.desc_lead("Hanauma Bay", "Oʻahu", dict(FULL, at="2026-12-25T05:00"), {}).startswith("Dec 25 (Fri, closed today)")
    assert P.LEAD_RE.match(P.desc_lead("Hanauma Bay", "Oʻahu", FULL, {}))   # still replaced, never stacked, the next day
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
    c = cases["not_started"]
    later = [a for a in P.surf_cover(c["features"], pages, P.datetime.datetime.fromisoformat(c["now"])).values() if a]
    assert later and all(not a["now"] for a in later) and " starts " in P.surf_text(later[0])
    assert P.surf_cover(None, pages, P.datetime.datetime.now(P.HST)) is None
    assert P.surf_cover([{"x": 1}], pages, P.datetime.datetime.now(P.HST)) is None, "an answer that cannot be read is not 'no alert'"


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
    assert P.beach_title("Hanalei Bay", FULL) == "Hanalei Bay swimming conditions today: Dec 1 reading"
    assert P.beach_title("Two Step", FULL, noswim=True) == "Two Step today: Dec 1 waves and wind reading"
    assert P.beach_title("Hanalei Bay", None) == "Hanalei Bay today: live waves and wind reading"       # no reading, no date
    hub = "<title>Maui Beach Conditions Today: Live Surf at 45 Beaches</title>"
    once = P.hub_title(hub, [("x", "/x", FULL)])
    assert "<title>Maui Beach Conditions Today, Dec 1: Live Surf at 45 Beaches</title>" == once
    assert P.hub_title(once, [("x", "/x", dict(FULL, at="2026-12-02T05:00"))]).count("Dec 2:") == 1
    assert P.hub_title(once, []) == hub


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
    f, m = {"current": {"wind_speed_10m": 9, "time": "2026-12-20T05:00"}, "daily": {}}, {"current": {"wave_height": 3.1}, "daily": {}}
    points = [(20.0 + i / 100, -156.0) for i in range(45)]      # two groups: 40 and 5
    kept, calls, naps = (P.get, P.time.sleep), [], []

    def run(drops):
        calls.clear(); naps.clear()

        def fake(url, timeout=25):
            calls.append(url)
            if len(calls) in drops:
                raise OSError("dropped")
            n = url.split("latitude=")[1].split("&")[0].count(",") + 1
            return [dict(m if "marine" in url else f) for _ in range(n)]
        P.get, P.time.sleep = fake, naps.append
        try:
            return P.fetch_readings(points)
        finally:
            P.get, P.time.sleep = kept

    good = run(())
    assert all(r and r["wave"] == 3.1 for r in good) and len(calls) == 4 and sum(naps) == 2     # nothing waits on a good run
    assert run((4,)) == good and naps.count(P.RETRY_AFTER[0]) == 1                               # the last call drops once
    assert run((3, 5)) == good and [n for n in naps if n > 1] == list(P.RETRY_AFTER)             # and twice
    out = run((3, 4, 5))
    assert out[:40] == good[:40] and out[40:] == [None] * 5                                      # three times: those beaches have none


if __name__ == "__main__":
    fails = 0
    for name, fn in list(globals().items()):
        if name.startswith("test_") and callable(fn):
            try:
                fn()
                print(f"ok   {name}")
            except (AssertionError, ValueError) as err:
                fails += 1
                print(f"FAIL {name}: {err}")
    print("all passed" if not fails else f"{fails} failed")
    sys.exit(1 if fails else 0)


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
    hide = lambda b: re.search(r"<div data-nosnippet>(.*?)</div>", b, re.S)[1]
    for b in (box, hb, P.tldr("X", h, c, {}), P.tldr("X", h, None, {}, "5:00 AM HST")):
        shown = b.replace(hide(b), "")
        assert not re.search(r"at a glance|Waves near|surf alert(?!s)|closed today|No reading", shown), shown
        assert "Lifeguard: " in shown and "Know: " in shown and "Lifeguard: " not in hide(b)
    assert "No NWS surf alert in effect" in hide(P.tldr("X", h, c, {}))
    for b in (P.block("X", c, ""), P.missing_block("X", "5:00 AM HST")):
        assert b.startswith('<div id="cond-body" data-nosnippet>') and P.COND_RE.fullmatch(b)
    l1 = P.with_sources_ld(h1, "oahu/today", "Waikīkī Beach (Beach Center)")
    assert P.with_sources_ld(l1, "oahu/today", "Waikīkī Beach (Beach Center)") == l1   # running again changes nothing
    ld = json.loads(P.LD_BLOCK.search(l1).group(2))
    page = [n for n in ld.get("@graph", [ld]) if n.get("@type") == "WebPage"][0]
    assert any("weather.gov/hfo" in s.get("url", "") for s in page["isBasedOn"]) and page["citation"]
