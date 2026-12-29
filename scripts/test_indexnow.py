#!/usr/bin/env python3
"""Check which pages IndexNow (Bing and others) hears of (scripts/indexnow_new_urls.py), on a small site made up in a
temporary folder, and that the two workflows ask for exactly these.

    python3 scripts/test_indexnow.py
"""
import os
import pathlib
import subprocess
import sys
import tempfile

ROOT = pathlib.Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "scripts"))
import indexnow_new_urls as ix  # noqa: E402

STOCK = "Swimming conditions today: live waves, wind, known hazards and lifeguard hours for this beach."
SITE = {   # path: (day in the sitemap, title, description, text)
    "index": ("2026-12-20", "Hawaiʻi beaches", "The map.", "The app."),
    "today/index": ("2026-12-27", "Kauaʻi beaches today", "Which Kauaʻi beaches are calm today?", "Lowest surf: Poʻipū, 2 ft."),
    "today/hanalei": ("2026-12-27", "Hanalei today", STOCK, "Surf 3 ft."),
    "today/kee": ("2026-12-27", "Keʻe today", f"Dec 27: NWS High Surf Advisory until Sun 11:59 PM (read 5:45 PM HST). {STOCK}", "Surf 9 ft."),
    "today/poipu": ("2026-12-27", "Poʻipū today", STOCK, "Surf 2 ft."),
    "kauai/markets/today": ("2026-12-27", "Farmers markets open today on Kauaʻi (Sunday, December 27)", "1 market is open today.", "Anaina Hou."),
    "best/tacos": ("2026-12-01", "Fish tacos", "Where to eat them.", "Five places."),
    "guide/march": ("2026-12-01", "Kauaʻi in March", "Rain and sun.", "It rains."),
}


def write(site, version=1):
    for path, (_, title, said, text) in site.items():
        p = pathlib.Path(path + ".html")
        p.parent.mkdir(parents=True, exist_ok=True)
        p.write_text(f'<html><head><title>{title}</title>\n<meta name="description" content="{said}">'
                     f'<script src="/a.js?v={version}"></script></head><body>{text}</body></html>', encoding="utf-8")
    pathlib.Path("sitemap.xml").write_text("<urlset>" + "".join(
        f"<url><loc>https://{ix.HOST}/{'' if p == 'index' else p[:-5] if p.endswith('/index') else p}</loc><lastmod>{d}</lastmod></url>\n"
        for p, (d, *_) in site.items()) + "</urlset>", encoding="utf-8")


def commit(site, version=1):
    write(site, version)
    subprocess.run(["git", "add", "-A"], check=True)
    subprocess.run(["git", "-c", "user.name=t", "-c", "user.email=t@t", "commit", "-qm", "x", "--allow-empty"], check=True)


def paths(urls):
    return sorted(u.replace(f"https://{ix.HOST}/", "") for u in urls)


def on_a_made_up_site():
    commit(SITE)

    # A push: one page gets another text and with it a new day, one page is new, and every file loads a new script.
    site = dict(SITE, **{"best/tacos": ("2026-12-28", "Fish tacos", "Where to eat them.", "Six places, one of them new."),
                         "hawaii/new": ("2026-12-28", "A new page", "It is new.", "New.")})
    commit(site, version=2)
    assert paths(ix.changed("HEAD~1")) == ["best/tacos", "hawaii/new"], paths(ix.changed("HEAD~1"))

    # The first daily run of a day: new readings everywhere. A Warning starts at Hanalei. The Advisory at Keʻe stands, with
    # another end and another clock. It is Monday, and two markets are open in place of one: a number alone is no news.
    day = "2026-12-28"
    site.update({
        "today/index": (day, *SITE["today/index"][1:3], "Lowest surf: Poʻipū, 1 ft."),
        "today/hanalei": (day, "Hanalei today", f"Dec 28: NWS High Surf Warning until Mon 11:59 PM (read 3:00 AM HST). {STOCK}", "Surf 15 ft."),
        "today/kee": (day, "Keʻe today", f"Dec 28: NWS High Surf Advisory until Tue 6:00 AM (read 3:00 AM HST). {STOCK}", "Surf 12 ft."),
        "today/poipu": (day, "Poʻipū today", STOCK, "Surf 1 ft."),
        "kauai/markets/today": (day, "Farmers markets open today on Kauaʻi (Monday, December 28)", "2 market is open today.", "Two."),
    })
    commit(site, version=2)
    assert paths(ix.daily("HEAD~1")) == ["today/", "today/hanalei"], paths(ix.daily("HEAD~1"))
    assert len(ix.changed("HEAD~1")) == 5, "the made up day no longer moves the five pages that the job writes"

    # The next run of the same day: the Warning is over, the Advisory became a Warning, the island page has another reading.
    site.update({
        "today/index": (day, *SITE["today/index"][1:3], "Lowest surf: Poʻipū, 3 ft."),
        "today/hanalei": (day, "Hanalei today", STOCK, "Surf 5 ft."),
        "today/kee": (day, "Keʻe today", f"Dec 28: NWS High Surf Warning until Tue 6:00 AM (read 1:45 PM HST). {STOCK}", "Surf 14 ft."),
        "today/poipu": (day, "Poʻipū today", STOCK, "Surf 2 ft."),
    })
    commit(site, version=2)
    assert paths(ix.daily("HEAD~1")) == ["today/hanalei", "today/kee"], paths(ix.daily("HEAD~1"))

    # Readings alone.
    site["today/poipu"] = (day, "Poʻipū today", STOCK, "Surf 1 ft.")
    commit(site, version=2)
    assert ix.daily("HEAD~1") == [], paths(ix.daily("HEAD~1"))


def the_clock_and_nothing_else():
    same = [("Dec 28: NWS High Surf Warning until Mon 11:59 PM (read 1:45 PM HST).", "Dec 29: NWS High Surf Warning until Tue 6:00 AM (read 2:15 AM HST)."),
            ("Open on Tuesday, September 1", "Open on Wednesday, October 14")]
    news = [("NWS High Surf Advisory until Sun 11:59 PM", "NWS High Surf Advisory until Sun 11:59 PM, then Warning until Mon 11:59 PM"),
            ("Dec 28: State brown water advisory (posted Dec 27).", "Dec 28: NWS High Surf Warning until Mon 6:00 PM."),
            ("Sunset beaches", "Sunrise beaches"), ("Marine life in March", "Monk seals in March"), ("The maybe list", "The list")]
    line = lambda t: ix.search_line(f"<title>{t}</title>")  # noqa: E731
    for a, b in same:
        assert line(a) == line(b), (a, b)
    for a, b in news:
        assert line(a) != line(b), (a, b)


def the_workflows():
    flows = {p.name: p.read_text(encoding="utf-8") for p in (ROOT / ".github/workflows").glob("*.yml")}
    asks = [(name, line.strip()) for name, text in flows.items() for line in text.splitlines() if "indexnow_new_urls.py" in line and not line.lstrip().startswith("#")]
    assert sorted(name for name, _ in asks) == ["daily-freshness.yml", "indexnow.yml", "indexnow.yml", "indexnow.yml"], asks
    for name, line in asks:
        assert "--daily" in line if name == "daily-freshness.yml" else "--daily" not in line, line
        assert "--files" not in line, line
    assert not [n for n, t in flows.items() if "api.indexnow.org" in t], "a workflow sends addresses past scripts/indexnow_new_urls.py"


def main():
    the_clock_and_nothing_else()
    the_workflows()
    here = os.getcwd()
    with tempfile.TemporaryDirectory() as tmp:
        os.chdir(tmp)
        try:
            subprocess.run(["git", "init", "-q"], check=True)
            on_a_made_up_site()
        finally:
            os.chdir(here)
    print("ok: Bing hears of a page when it is new or says something new, and of no other")


if __name__ == "__main__":
    main()
