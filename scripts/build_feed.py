#!/usr/bin/env python3
"""feed.xml: the pages of ours that changed last, newest first.

The sitemap names every page. Google says that it downloads a feed more often than a sitemap, and advises to keep both: the
sitemap for the whole site, a feed for the last changes. A feed that names a hub (WebSub) is announced the moment it changes.
https://developers.google.com/search/docs/crawling-indexing/sitemaps/build-sitemap
https://developers.google.com/search/blog/2014/10/best-practices-for-xml-sitemaps-rssatom

A page is in it for the day it has in sitemap.xml, which moves only when its text changes, so run
scripts/sitemap_lastmod_from_git.py first. The hour is the one at which this script first saw that day, and it stays: a page
that did not change is not announced again. Within a day the beach pages come first, because they carry the day's surf,
alerts and advisories.

    python3 scripts/build_feed.py            # writes feed.xml: the daily job does it after its last builder
    python3 scripts/build_feed.py --check    # writes nothing, fails when a feed reader or Google could not use it
    python3 scripts/build_feed.py --ping     # tells the hub that the feed on the live site changed, after the deploy
"""
import datetime
import html
import pathlib
import re
import sys
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET

ROOT = pathlib.Path(__file__).resolve().parent.parent
SITE = "https://oceansafety.app"
FEED = f"{SITE}/feed.xml"
HUB = "https://pubsubhubbub.appspot.com/"
HST = datetime.timezone(datetime.timedelta(hours=-10))
DAYS, MOST = 7, 300
ATOM = "{http://www.w3.org/2005/Atom}"

# What a visitor asks for on the day itself comes first, reference pages last.
RANK = [
    r"/((maui|oahu|big-island)/)?today/",
    r"/hawaii/(high-surf-warning-today|brown-water-advisory-|beach-closures-)",
    r"/((kauai|maui|oahu|big-island)/)?(beaches|markets)/",
    r"/((kauai|maui|oahu|big-island)/)?(guide|best|things-to-do|near|food|trails|activities)/|/(hawaii|seasons)/",
    r"/(ja|hi)/",
    r"/(ahupuaa|native-species|introduced-species)/",
]


def rank(path):
    if path.count("/") < 2 or re.fullmatch(r"/(kauai|maui|oahu|big-island)/", path):
        return 1                                    # the home page, the four islands and the pages at the top level
    return next((i for i, r in enumerate(RANK) if re.match(r, path)), 3)


def page_file(path):
    path = path.strip("/")
    for name in ([path + ".html", path + "/index.html", path] if path else ["index.html"]):
        if (ROOT / name).is_file():
            return ROOT / name
    return None


def words_of(path):
    """Title and search description of a page, as they stand in its head."""
    f = page_file(path)
    if f is None:
        return None
    head = f.read_text(encoding="utf-8")[:20000]
    title = re.search(r"<title>(.*?)</title>", head, re.S)
    said = re.search(r'<meta name="description" content="([^"]*)"', head)
    if not title or re.search(r'<meta name="robots" content="[^"]*noindex', head):
        return None
    tidy = lambda s: re.sub(r"\s+", " ", html.unescape(s)).strip()   # noqa: E731
    return tidy(title.group(1)), tidy(said.group(1)) if said else ""


def before():
    """{address: hour} of the feed as it stands."""
    try:
        root = ET.fromstring((ROOT / "feed.xml").read_text(encoding="utf-8"))
    except (OSError, ET.ParseError):
        return {}
    return {e.findtext(ATOM + "id"): e.findtext(ATOM + "updated") for e in root.iter(ATOM + "entry")}


def build(now):
    xml = (ROOT / "sitemap.xml").read_text(encoding="utf-8")
    today = now.strftime("%Y-%m-%d")
    first = (now - datetime.timedelta(days=DAYS)).strftime("%Y-%m-%d")
    pages = [(u, min(d, today)) for u, d in re.findall(r"<loc>([^<]+)</loc>\s*<lastmod>(\d{4}-\d\d-\d\d)", xml)]
    old, rows = before(), []
    for url, day in pages:
        if day < first:
            continue
        hour = old.get(url, "")
        if not hour.startswith(day):
            hour = now.isoformat(timespec="seconds") if day == today else f"{day}T12:00:00-10:00"
        rows.append((day, hour, url))
    rows.sort(key=lambda r: rank(r[2][len(SITE):]))
    rows.sort(key=lambda r: r[0], reverse=True)
    out = []
    for day, hour, url in rows:
        if len(out) == MOST:
            break
        if (said := words_of(url[len(SITE):])) is None:
            continue
        out.append((hour, url, *said))
    out.sort(key=lambda r: r[0], reverse=True)
    esc = lambda s: html.escape(s, quote=False)                      # noqa: E731
    lang = lambda url: next((f' xml:lang="{k}"' for k in ("ja", "hi") if url.startswith(f"{SITE}/{k}/")), "")   # noqa: E731
    entries = "".join(
        f"<entry{lang(url)}>\n<title>{esc(title)}</title>\n<link href=\"{html.escape(url)}\"/>\n<id>{esc(url)}</id>\n"
        f"<updated>{hour}</updated>\n" + (f"<summary>{esc(said)}</summary>\n" if said else "") + "</entry>\n"
        for hour, url, title, said in out)
    return f"""<?xml version="1.0" encoding="utf-8"?>
<feed xmlns="http://www.w3.org/2005/Atom" xml:lang="en">
<title>OceanSafe: pages that changed last</title>
<subtitle>Beach conditions, surf alerts, water advisories, trails, markets and guides for Kauaʻi, Maui, Oʻahu and Hawaiʻi Island</subtitle>
<link rel="self" type="application/atom+xml" href="{FEED}"/>
<link rel="hub" href="{HUB}"/>
<link rel="alternate" type="text/html" href="{SITE}/"/>
<id>{FEED}</id>
<author><name>OceanSafe</name><uri>{SITE}/about</uri></author>
<icon>{SITE}/icons/favicon-32.png</icon>
<updated>{out[0][0]}</updated>
{entries}</feed>
"""


def check(now):
    """What is wrong with feed.xml as it stands."""
    text = (ROOT / "feed.xml").read_text(encoding="utf-8")
    bad = []
    root = ET.fromstring(text)
    links = {e.get("rel"): e.get("href") for e in root.findall(ATOM + "link")}
    if links.get("self") != FEED or links.get("hub") != HUB:
        bad.append(f"its own address or its hub is missing: {links}")
    pages = set(re.findall(r"<loc>([^<]+)</loc>", (ROOT / "sitemap.xml").read_text(encoding="utf-8")))
    entries = [(e.findtext(ATOM + "id"), e.findtext(ATOM + "updated"), e.findtext(ATOM + "title"), e.find(ATOM + "link").get("href"))
               for e in root.iter(ATOM + "entry")]
    if not 1 <= len(entries) <= MOST:
        bad.append(f"{len(entries)} entries")
    if len({e[0] for e in entries}) != len(entries):
        bad.append("a page stands in it twice")
    hours = [datetime.datetime.fromisoformat(e[1]) for e in entries]
    if hours != sorted(hours, reverse=True):
        bad.append("the newest page is not first")
    if entries and root.findtext(ATOM + "updated") != entries[0][1]:
        bad.append("its own hour is not that of the newest page")
    for (url, _, title, href), hour in zip(entries, hours):
        if url not in pages:
            bad.append(f"{url} is not in the sitemap: run python3 scripts/build_feed.py")
        if href != url or not title:
            bad.append(f"{url} has no title or another link")
        if hour > now + datetime.timedelta(minutes=5):
            bad.append(f"{url} is dated in the future")
    return bad, len(entries)


def ping():
    """The hub fetches the feed itself and tells whoever follows it. It answers 204."""
    body = urllib.parse.urlencode({"hub.mode": "publish", "hub.url": FEED}).encode()
    with urllib.request.urlopen(urllib.request.Request(HUB, data=body), timeout=30) as r:
        print(f"hub told, status {r.status}")


def main():
    now = datetime.datetime.now(HST)
    if "--ping" in sys.argv[1:]:
        return ping()
    if "--check" in sys.argv[1:]:
        bad, n = check(now)
        for line in bad[:30]:
            print("  " + line)
        print(f"feed.xml: {n} pages, {len(bad)} faults")
        return 1 if bad else 0
    (ROOT / "feed.xml").write_text(build(now), encoding="utf-8")
    print(f"feed.xml: {check(now)[1]} pages")


if __name__ == "__main__":
    sys.exit(main())
