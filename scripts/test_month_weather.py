#!/usr/bin/env python3
"""Tests for scripts/build_month_weather.py. No network: the numbers come from scripts/data/month_weather.json.

Run: python3 scripts/test_month_weather.py   (or pytest)

Checks: the record is whole and in range, a page as the guide generator writes it takes the new blocks
and keeps its hand written lines, a second run changes nothing, every title fits, and nothing the
script writes carries a dash, a verdict, a wave height or a number that is not in the record, and
every list that names a month page uses the page's own title.
"""
import json
import pathlib
import re
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "scripts"))
import build_month_weather as B  # noqa: E402

DATA = json.loads(B.DATA.read_text(encoding="utf-8"))["islands"]

# A month page as scripts/generate_island_guides.mjs writes it, cut down to the parts the builder touches.
FRESH = """<!DOCTYPE html>
<html lang="en">
<head>
<title>The Big Island in August: Weather, Surf and What to Know</title>
<meta name="description" content="Kona airport averages a high of 87°F and a low of 76°F in August, with about 0.5 inches of rain.">
<meta property="og:title" content="The Big Island in August: Weather, Surf and What to Know">
<meta property="og:description" content="Kona airport averages a high of 87°F and a low of 76°F in August, with about 0.5 inches of rain.">
<script type="application/ld+json">{"@context":"https://schema.org","@graph":[{"@type":"Article","headline":"The Big Island in August: Weather, Surf and What to Know","description":"Kona airport averages a high of 87°F.","datePublished":"2026-12-21","dateModified":"2026-12-21"},{"@type":"BreadcrumbList","itemListElement":[]}]}</script>
</head>
<body>
<h1>The Big Island in August: Weather, Surf and What to Know</h1>
<p class="intro">Kona airport averages a high of 87°F and a low of 76°F in August, with about 0.5 inches of rain. The state's ocean safety guidance puts August in the summer surf season. Here is what that means for the weather, the water and what to book.</p>
<div class="facts"><h2>Quick facts</h2><ul><li>Kona airport in August: average high 87°F, low 76°F, about 0.5 inches of rain (NOAA 1991 to 2020 normals).</li><li>Hilo in August: average high 83°F, low 70°F, about 11.3 inches of rain (NOAA 1991 to 2020 normals).</li><li>August is in the state's summer surf season (May through October).</li></ul></div>
<section class="sec"><h2>Weather in August</h2><p>Kona airport averages a high of 87°F and a low of 76°F in August, with about 0.5 inches of rain.</p><p>These are 30 year averages from NOAA for the airport stations, which sit on the dry side at Kona and the wet side at Hilo. Windward and mountain areas are wetter and cooler. Mauna Kea and Mauna Loa are cold at altitude in any month. Bring real layers for the summit areas.</p><p>See <a href="/big-island/guide/big-island-weather-month-by-month">Big Island weather month by month</a> for the other sides of the island.</p></section><section class="sec"><h2>The ocean in August</h2><p>South swells reach the Kona and Kaʻū coasts. Check each beach on the day.</p></section><section class="sec"><h2>What to book</h2><p>Hawaiʻi Volcanoes National Park is open 24 hours a day.</p></section>
<div class="notes"><h2>Before you go</h2><ul><li>Averages are not a forecast.</li></ul></div>
<details class="src"><summary>Sources</summary><ul><li><a href="https://www.ncei.noaa.gov/access/us-climate-normals/" target="_blank" rel="noopener nofollow">www.ncei.noaa.gov/access/us-climate-normals/</a></li></ul></details>
</body>
</html>
"""


def written(h):
    """Only what the script wrote: the marked blocks, the title and the description."""
    parts = re.findall(r"<!-- mw:(\w+) -->(.*?)<!-- /mw:\1 -->", h, re.S)
    return " ".join(b for _, b in parts) + " " + re.search(r"<title>(.*?)</title>", h)[1] + " " + re.search(r'name="description" content="([^"]*)"', h)[1]


def text(h):
    return re.sub(r"\s+", " ", re.sub(r"<[^>]+>", " ", h))


def test_record_is_whole_and_in_range():
    assert set(DATA) == set(B.ISL)
    for isl, I in DATA.items():
        assert len(I["shores"]) == 4, isl
        for a in I["areas"]:
            for k, lo, hi in (("tmax", 55, 95), ("tmin", 40, 80), ("prcp", 0, 20), ("days", 0, 31)):
                if a[k] is not None:
                    assert len(a[k]) == 12 and all(lo <= v <= hi for v in a[k]), (isl, a["label"], k)
            assert a["prcp"] or a["tmax"], (isl, a["label"])
        for i in {"kauai": (0, 1, 4), "oahu": (0, 2), "maui": (0, 3, 5), "hawaii": (0, 4)}[isl]:      # the areas a sentence names
            assert I["areas"][i]["prcp"] and (i != 0 or I["areas"][i]["tmax"]), (isl, i)
        for s in I["shores"]:
            assert len(s["sst_f"]) == 12 and all(72 <= v <= 84 for v in s["sst_f"]), (isl, s["key"])
            assert s["sst_days"] >= 1000, (isl, s["key"])                                  # 23 years, one day in seven
            assert not [k for k in s if k.startswith("hs_")], (isl, s["key"])              # no wave height: see fetch_month_weather.py
            assert s["key"] in B.ISL[isl]["mid"]


def test_fresh_page_takes_the_blocks_and_keeps_its_own_lines():
    out = B.page(FRESH, "hawaii", DATA["hawaii"], 7, "2027-01-02")
    for name in ("intro", "facts", "weather", "ocean", "faq"):
        assert out.count(f"<!-- mw:{name} -->") == 1 and out.count(f"<!-- /mw:{name} -->") == 1, name
    assert "<title>Big Island Weather in August: Kona, Hilo and Kohala Averages</title>" in out
    assert "<h1>Big Island Weather in August: Kona, Hilo and Kohala Averages</h1>" in out
    t = text(out)
    assert "Kona airport averages" not in t and "about 0.5 inches of rain (NOAA" not in t          # the old station lines are gone
    assert "for the airport stations" not in t and "for the other sides of the island" not in t
    assert "Big Island weather month by month for the rest of the year." in t
    for kept in ("The state's ocean safety guidance puts August in the summer surf season.", "August is in the state's summer surf season",
                 "Mauna Kea and Mauna Loa are cold at altitude in any month.", "Big Island weather month by month",
                 "South swells reach the Kona and Kaʻū coasts.", "Hawaiʻi Volcanoes National Park is open 24 hours a day.", "Averages are not a forecast."):
        assert kept in t, kept
    assert out.index("<!-- mw:faq -->") < out.index("<h2>What to book</h2>")
    assert out.index("South swells reach") < out.index("<!-- mw:ocean -->") < out.index("<!-- mw:faq -->")
    g = json.loads(re.search(r'<script type="application/ld\+json">(.*?)</script>', out, re.S)[1])
    art = g["@graph"][0]
    assert art["headline"].startswith("Big Island Weather in August") and art["dateModified"] == "2027-01-02" and art["datePublished"] == "2026-12-21"
    faq = [n for n in g["@graph"] if n["@type"] == "FAQPage"]
    assert len(faq) == 1 and len(faq[0]["mainEntity"]) == 3
    assert out.count('href="https://coralreefwatch.noaa.gov/product/5km/index_5km_sst.php"') == 1
    assert out.count("ncei.noaa.gov/access/us-climate-normals/\"") == 1


def test_second_run_changes_nothing():
    once = B.page(FRESH, "hawaii", DATA["hawaii"], 7, "2027-01-02")
    assert B.page(once, "hawaii", DATA["hawaii"], 7, "2027-02-03") == once          # same text, so the date stays


def test_numbers_on_the_page_are_the_record():
    I = DATA["hawaii"]
    out = text(B.page(FRESH, "hawaii", I, 7, "2027-01-02"))
    kona, hilo = I["areas"][0], I["areas"][4]
    assert f"Kona averages a high of {B.deg(kona['tmax'][7])} and a low of {B.deg(kona['tmin'][7])}, with {B.about(kona['prcp'][7])} of rain." in out
    assert f"Hilo averages a high of {B.deg(hilo['tmax'][7])} and a low of {B.deg(hilo['tmin'][7])}" in out
    for a in I["areas"]:
        assert B.area_name(a) in out
        if a["prcp"]:
            assert B.short_in(a["prcp"][7]) in out
    sea = sum(s["sst_f"][7] for s in I["shores"]) / 4
    assert f"The ocean around the Big Island averages about {B.deg(sea)} in August" in out and f"The ocean is about {B.deg(sea)}." in out
    assert f"Ocean temperature in August: about {B.deg(sea)} (NOAA satellite record, 2003 to 2025)." in out


def test_wettest_and_driest_are_true_of_the_table():
    """The sentence names the wettest and driest areas near sea level. No area near sea level may beat them."""
    for isl, I in DATA.items():
        low = [a for a in I["areas"] if a["elev_ft"] < B.MOUNTAIN_FT and a["prcp"]]
        assert len(low) >= 4, isl
        for m in range(12):
            w = text(B.weather(isl, I, m))
            wet, dry = max(a["prcp"][m] for a in low), min(a["prcp"][m] for a in low)
            assert f"at {B.inches(dry)} of rain for the month, and the wettest is" in w, (isl, m)
            assert f"at {B.inches(wet)}. Average highs near sea level" in w, (isl, m)


def test_three_questions_answer_from_the_record():
    for isl, I in DATA.items():
        for m in range(12):
            qs = B.questions(isl, I, m)
            assert [q.split(" ")[0] for q, _, _ in qs] == ["Does", "How", "What"] and all(q.endswith(f"in {B.MONTHS[m]}?") for q, _, _ in qs)
            for q, a_html, a_text in qs:
                assert "<" not in a_text and 60 <= len(a_text) <= 600, (isl, m, q, len(a_text))
                assert not re.search(r"\b1 days\b|under 1 day|about 0 days", a_text), (isl, m, a_text)


def test_every_month_page():
    for isl, m, p in B.targets():
        h = p.read_text(encoding="utf-8")
        out = B.page(h, isl, DATA[isl], m, "2027-01-02")
        assert B.page(out, isl, DATA[isl], m, "2027-02-03") == out, p
        title = re.search(r"<title>(.*?)</title>", out)[1]
        assert len(title) <= 65 and f"Weather in {B.MONTHS[m]}" in title, title
        assert re.search(r"<h1>(.*?)</h1>", out)[1] == title
        desc = re.search(r'name="description" content="([^"]*)"', out)[1]
        assert 90 <= len(desc) <= 160 and desc.endswith("."), (p, len(desc), desc)
        assert re.search(r'og:description" content="([^"]*)"', out)[1] == desc
        w = written(out)
        assert not re.search(r"[\u2012-\u2015]", w), p                               # no en or em dash
        assert not re.search(r"\b(safe|safer|safest|calm|calmer|calmest)\b", text(w), re.I), p   # averages, never a verdict
        assert "None" not in w and "nan" not in w.lower(), p
        assert not re.search(r"\b(wave|waves|swell|surf) ?height|\d ft\b|\b1 days\b|under 1 day\b", text(w), re.I), p   # no wave heights, sound plurals
        json.loads(re.search(r'<script type="application/ld\+json">(.*?)</script>', out, re.S)[1])


def test_every_list_carries_the_page_title():
    """The guide lists, llms.txt and the guide data name each month page by the title the page has."""
    assert B.lists() == {}, "run scripts/build_month_weather.py"
    llms = (ROOT / "llms.txt").read_text(encoding="utf-8")
    for isl, m, p in B.targets():
        title = re.search(r"<title>(.*?)</title>", p.read_text(encoding="utf-8"))[1]
        assert title == B.title_of(isl, m), p
        href = "/" + p.relative_to(ROOT).as_posix()[:-5]
        for hub in B.HUBS[isl]:
            rows = re.findall(rf'<a class="row" href="{re.escape(href)}"><(?:span|div) class="nm">([^<]*)<', (ROOT / hub).read_text(encoding="utf-8"))
            assert rows == [title], (hub, href, rows)
        guide = json.loads((ROOT / f"scripts/data/guide_content_{isl}.json").read_text(encoding="utf-8"))
        assert [g["title"] for g in guide if g["slug"] == p.stem] == [title], p
        for line in re.findall(rf"^.*: {re.escape(B.SITE + href)}$", llms, re.M):
            assert line.strip() == f"- {title}: {B.SITE}{href}", line


def test_title_test_is_two_even_halves():
    """Each half of the title test holds 24 pages, six from every island and two from every month."""
    named = [(isl, m) for isl, m, _ in B.targets() if B.names_areas(isl, m)]
    assert len(named) == 24
    assert all(sum(1 for i, _ in named if i == isl) == 6 for isl in B.ISL)
    assert all(sum(1 for _, k in named if k == m) == 2 for m in range(12))
    for isl, m, _ in B.targets():
        t = B.title_of(isl, m)
        assert t.startswith(f"{B.ISL[isl]['head']} Weather in {B.MONTHS[m]}: ") and len(t) <= 65, t
        assert t.endswith(B.TAIL_AREAS[isl] if B.names_areas(isl, m) else B.TAIL_PLAIN), t
    for isl, tail in B.TAIL_AREAS.items():                                           # an area a title names has to be in the table
        labels = " ".join(B.area_name(a) for a in DATA[isl]["areas"])
        for word in ("Princeville", "Līhuʻe", "West side", "Waikīkī", "North Shore", "Kāʻanapali", "Kīhei", "Hāna", "Kona", "Hilo", "Kohala"):
            if word.lower() in tail.lower():
                assert word.lower() in labels.lower(), (isl, word)


def test_sun_times():
    rise, sets, mins = B.sun(21.31, -157.86, 6)                                      # Honolulu, 15 June
    assert rise in ("5:48 AM", "5:49 AM", "5:50 AM") and sets in ("7:14 PM", "7:15 PM", "7:16 PM") and 800 <= mins <= 810
    rise, sets, mins = B.sun(21.31, -157.86, 12)
    assert rise.startswith("7:0") and sets.startswith("5:5") and 645 <= mins <= 655


def test_small_numbers_read_as_words():
    assert B.inches(0.03) == "less than 0.1 inches" and B.about(0.03) == "less than 0.1 inches" and B.about(0.54) == "about 0.5 inches"
    assert B.short_in(0.0) == "under 0.1 in" and B.days(0.4) == "under 1" and B.days(4.5) == "5"
    assert B.on_days(0.4) == "on fewer than 1 day" and B.on_days(1.2) == "on about 1 day" and B.on_days(4.5) == "on about 5 days"


if __name__ == "__main__":
    for name, fn in list(globals().items()):
        if name.startswith("test_"):
            fn()
            print("ok", name)
