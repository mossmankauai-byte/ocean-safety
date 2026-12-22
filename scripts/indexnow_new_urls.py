#!/usr/bin/env python3
"""Tell IndexNow (Bing and others) about URLs that a branch added or changed in sitemap.xml.

Run AFTER the deploy is live, never before: IndexNow fetches each URL, and a URL that
is not live yet answers 404. The daily freshness workflow already sends the pages
the prerender changes; this covers new pages a branch adds.

    python3 scripts/indexnow_new_urls.py --base 489fb53            # list only, sends nothing
    python3 scripts/indexnow_new_urls.py --base 489fb53 --send     # check each URL is live, then send once
    python3 scripts/indexnow_new_urls.py --base 489fb53 --files --send   # also pages whose file changed
    python3 scripts/indexnow_new_urls.py --all --send              # one-time backfill of the whole sitemap

.github/workflows/indexnow.yml runs the --files form on every push to main.

Uses the same key and key file as .github/workflows/daily-freshness.yml.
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


def sitemap_urls(rev):
    xml = subprocess.run(["git", "show", f"{rev}:sitemap.xml"], capture_output=True, text=True).stdout
    return dict(re.findall(r"<loc>([^<]+)</loc>\s*<lastmod>([^<]*)</lastmod>", xml))


def changed(base, head="HEAD"):
    old, new = sitemap_urls(base), sitemap_urls(head)
    return [u for u, d in new.items() if old.get(u) != d]


def changed_files(base, head="HEAD"):
    """Sitemap URLs whose served file changed between two commits, even when lastmod did not move."""
    names = subprocess.run(["git", "diff", "--name-only", base, head], capture_output=True, text=True).stdout.split("\n")
    urls = set(sitemap_urls(head))
    out = []
    for n in names:
        if not n.endswith(".html"):
            continue
        path = n[:-len(".html")]
        if path == "index":
            path = ""
        elif path.endswith("/index"):
            path = path[:-len("index")]
        for u in (f"https://{HOST}/{path}", f"https://{HOST}/{path}".rstrip("/"), f"https://{HOST}/{path}/", f"https://{HOST}/{n}"):
            if u in urls:
                out.append(u)
                break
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
    ap.add_argument("--files", action="store_true", help="with --base: also send pages whose file changed")
    ap.add_argument("--all", action="store_true", help="every URL in sitemap.xml (one-time backfill)")
    ap.add_argument("--sample", type=int, default=0, help="check only every Nth URL is live before sending (0 checks all)")
    ap.add_argument("--send", action="store_true", help="send to IndexNow (only after the deploy is live)")
    a = ap.parse_args()
    if a.all:
        urls = re.findall(r"<loc>([^<]+)</loc>", pathlib.Path(__file__).resolve().parent.parent.joinpath("sitemap.xml").read_text(encoding="utf-8"))
        print(f"{len(urls)} urls in sitemap.xml")
    elif a.base:
        urls = changed(a.base)
        if a.files:
            urls += [u for u in changed_files(a.base) if u not in set(urls)]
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
