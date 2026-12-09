#!/usr/bin/env python3
"""Tell IndexNow (Bing and others) about URLs that a branch added or changed in sitemap.xml.

Run AFTER the deploy is live, never before: IndexNow fetches each URL, and a URL that
is not live yet answers 404. The daily freshness workflow already sends the pages
the prerender changes; this covers new pages a branch adds.

    python3 scripts/indexnow_new_urls.py --base 489fb53            # list only, sends nothing
    python3 scripts/indexnow_new_urls.py --base 489fb53 --send     # check each URL is live, then send once

Uses the same key and key file as .github/workflows/daily-freshness.yml.
"""
import argparse
import json
import re
import subprocess
import sys
import urllib.request

KEY = "4d379035ee0207d11a5c7b2f56d3377c"
HOST = "oceansafety.app"


def sitemap_urls(rev):
    xml = subprocess.run(["git", "show", f"{rev}:sitemap.xml"], capture_output=True, text=True).stdout
    return dict(re.findall(r"<loc>([^<]+)</loc>\s*<lastmod>([^<]*)</lastmod>", xml))


def changed(base, head="HEAD"):
    old, new = sitemap_urls(base), sitemap_urls(head)
    return [u for u, d in new.items() if old.get(u) != d]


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
    ap.add_argument("--base", required=True, help="the commit the branch started from")
    ap.add_argument("--send", action="store_true", help="send to IndexNow (only after the deploy is live)")
    a = ap.parse_args()
    urls = changed(a.base)
    print("\n".join(urls))
    print(f"{len(urls)} urls added or changed in sitemap.xml since {a.base}")
    if not a.send or not urls:
        return
    dead = [u for u in urls if not live(u)]
    if dead:
        sys.exit(f"not sent: {len(dead)} url(s) are not live yet, first {dead[0]}")
    body = json.dumps({"host": HOST, "key": KEY, "keyLocation": f"https://{HOST}/{KEY}.txt", "urlList": urls}).encode()
    req = urllib.request.Request("https://api.indexnow.org/indexnow", data=body,
                                 headers={"Content-Type": "application/json; charset=utf-8"})
    print("IndexNow status", urllib.request.urlopen(req, timeout=30).status)


if __name__ == "__main__":
    main()
