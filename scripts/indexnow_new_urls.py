#!/usr/bin/env python3
"""Tell IndexNow (Bing and others) which pages of sitemap.xml are new or say something new.

Run AFTER the deploy is live, never before: IndexNow fetches each URL, and a URL that
is not live yet answers 404.

Each address we send counts against the pages Bing reads of us, and IndexNow asks for new and
changed pages only (indexnow.org/faq). From Dec 26 to 29 2026 we sent some 12,000, about 10,000 of them for
pages whose text was the same, because a file counts as changed with every new version of a script it loads.
Bing read about 60 pages a day of it, and held 353 of our 1,700. So:

- A push sends the pages that are new or whose day in the sitemap moved. scripts/sitemap_lastmod_from_git.py moves
  it when a dozen words or more of the text have changed.
- The daily job writes new readings into some 180 pages three times a day. It sends the ones that say something
  else in a search result than before (a surf alert that starts, ends or gets stronger, a brown water advisory, the
  markets of the day), and the four island pages once a day. A clock or a date is no news.

    python3 scripts/indexnow_new_urls.py --base 489fb53            # list only, sends nothing
    python3 scripts/indexnow_new_urls.py --base 489fb53 --send     # check each URL is live, then send once
    python3 scripts/indexnow_new_urls.py --base HEAD~1 --daily     # what the daily job has to tell
    python3 scripts/indexnow_new_urls.py --all --send              # one-time backfill of the whole sitemap

.github/workflows/indexnow.yml runs the first form on every push to main, daily-freshness.yml the --daily one.
python3 scripts/test_indexnow.py checks both.
"""
import argparse
import json
import pathlib
import re
import subprocess
import sys
import urllib.request

KEY = "4d379035ee0207d11a5c7b2f56d3377c"
HOST = "oceansafety.app"
ISLANDS = [f"https://{HOST}/{p}today/" for p in ("", "maui/", "oahu/", "big-island/")]   # where the surf is lowest today
# What moves in a search result without being news: a weekday, a date, a time, any number.
CLOCK = re.compile(r"\b(?:Mon|Tues?|Wed(?:nes)?|Thu(?:rs)?|Fri|Sat(?:ur)?|Sun)(?:day)?\b"
                   r"|\b(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|June?|July?|Aug(?:ust)?|Sep(?:t(?:ember)?)?"
                   r"|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\b|\b[AP]M\b|\bHST\b|\d+|[.,:]")


def sitemap_urls(rev):
    xml = subprocess.run(["git", "show", f"{rev}:sitemap.xml"], capture_output=True, text=True).stdout
    return dict(re.findall(r"<loc>([^<]+)</loc>\s*<lastmod>([^<]*)</lastmod>", xml))


def changed(base, head="HEAD"):
    old, new = sitemap_urls(base), sitemap_urls(head)
    return [u for u, d in new.items() if old.get(u) != d]


def search_line(page):
    """What a search result shows of a page, its title and its description, without the clock."""
    title = re.search(r"<title>(.*?)</title>", page, re.S)
    said = re.search(r'<meta name="description" content="([^"]*)"', page)
    return " ".join(CLOCK.sub(" ", f"{title[1] if title else ''} | {said[1] if said else ''}").split())


def files_at(refs):
    """Files as they stood in a commit ("<commit>:<path>"), all in one call. One that was not there yet is empty."""
    raw = subprocess.run(["git", "cat-file", "--batch"], input="".join(r + "\n" for r in refs).encode(), capture_output=True).stdout
    out, at = [], 0
    for _ in refs:
        line, at = raw[at:raw.index(b"\n", at)].split(), raw.index(b"\n", at) + 1
        size = 0 if line[-1] == b"missing" else int(line[-1])
        out.append(raw[at:at + size].decode("utf-8", "replace"))
        at += 0 if line[-1] == b"missing" else size + 1
    return out


def daily(base, head="HEAD"):
    """The pages that say something else in a search result than before, and the island pages on their first run of the day."""
    urls = sitemap_urls(head)
    out = [u for u in changed(base, head) if u in ISLANDS]
    names = subprocess.run(["git", "diff", "--name-only", base, head, "--", "*.html"], capture_output=True, text=True).stdout.split()
    for n, old, new in zip(names, files_at([f"{base}:{n}" for n in names]), files_at([f"{head}:{n}" for n in names])):
        if search_line(old) == search_line(new):
            continue
        path = re.sub(r"(^|/)index$", r"\1", n[:-len(".html")])
        out += [u for u in (f"https://{HOST}/{path}", f"https://{HOST}/{n}") if u in urls and u not in out][:1]
    return out


def send(urls):
    """One POST per 10,000 URLs, the IndexNow limit. Returns the HTTP status codes."""
    codes = []
    for i in range(0, len(urls), 10000):
        body = json.dumps({"host": HOST, "key": KEY, "keyLocation": f"https://{HOST}/{KEY}.txt",
                           "urlList": urls[i:i + 10000]}).encode()
        req = urllib.request.Request("https://api.indexnow.org/indexnow", data=body,
                                     headers={"Content-Type": "application/json; charset=utf-8"})
        codes.append(urllib.request.urlopen(req, timeout=60).status)
    return codes


MIRROR = "ocean-safety.netlify.app"   # same deploy; some networks cannot reach the apex domain (OD-6)


def _ok(url):
    try:
        req = urllib.request.Request(url, method="HEAD", headers={"User-Agent": "OceanSafe-indexnow/1.0"})
        return urllib.request.urlopen(req, timeout=20).status == 200
    except Exception:
        return False


def live(url):
    """200 on the apex, or, when this network cannot reach the apex, 200 at the same path on the mirror."""
    return _ok(url) or _ok(url.replace(f"https://{HOST}/", f"https://{MIRROR}/", 1))


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--base", help="the commit the branch started from")
    ap.add_argument("--daily", action="store_true", help="with --base: what the daily job has to tell, not every new reading")
    ap.add_argument("--all", action="store_true", help="every URL in sitemap.xml (one-time backfill)")
    ap.add_argument("--sample", type=int, default=0, help="check only every Nth URL is live before sending (0 checks all)")
    ap.add_argument("--send", action="store_true", help="send to IndexNow (only after the deploy is live)")
    a = ap.parse_args()
    if a.all:
        urls = re.findall(r"<loc>([^<]+)</loc>", pathlib.Path(__file__).resolve().parent.parent.joinpath("sitemap.xml").read_text(encoding="utf-8"))
        print(f"{len(urls)} urls in sitemap.xml")
    elif a.base:
        urls = daily(a.base) if a.daily else changed(a.base)
        print("\n".join(urls))
        print(f"{len(urls)} urls added or changed since {a.base}")
    else:
        sys.exit("pass --base <commit> or --all")
    if not a.send or not urls:
        return
    probe = urls[::a.sample] if a.sample else urls
    dead = [u for u in probe if not live(u)]
    if dead:
        sys.exit(f"not sent: {len(dead)} of {len(probe)} checked url(s) are not live yet, first {dead[0]}")
    print(f"{len(probe)} urls checked live; IndexNow status", send(urls), f"for {len(urls)} urls")


if __name__ == "__main__":
    main()
