#!/usr/bin/env python3
"""Tell IndexNow (Bing, Yandex, Naver, Seznam, Yep) about new or changed URLs.

The daily job only sends beach pages whose readings changed. Use this once after
a new page tree is published, for example the compare pages.

Usage:
    python3 scripts/indexnow_ping.py --tree compare            # every sitemap URL under /compare/, dry run
    python3 scripts/indexnow_ping.py --tree compare --send     # really send
    python3 scripts/indexnow_ping.py https://oceansafety.app/compare/ --send
"""
import argparse
import json
import pathlib
import re
import urllib.request

ROOT = pathlib.Path(__file__).resolve().parent.parent
HOST = "oceansafety.app"
KEY = "4d379035ee0207d11a5c7b2f56d3377c"


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("urls", nargs="*")
    ap.add_argument("--tree", help="send every sitemap URL under /<tree>/")
    ap.add_argument("--send", action="store_true", help="without this the URLs are only printed")
    a = ap.parse_args()
    urls = list(a.urls)
    if a.tree:
        locs = re.findall(r"<loc>([^<]+)</loc>", (ROOT / "sitemap.xml").read_text(encoding="utf-8"))
        urls += [u for u in locs if u.startswith(f"https://{HOST}/{a.tree.strip('/')}/")]
    urls = sorted(set(urls))
    bad = [u for u in urls if not u.startswith(f"https://{HOST}/")]
    if bad or not urls:
        raise SystemExit(f"nothing to send, or a URL is not on {HOST}: {bad}")
    if not (ROOT / f"{KEY}.txt").exists():
        raise SystemExit("the IndexNow key file is missing from the site root")
    print("\n".join(urls))
    if not a.send:
        print(f"{len(urls)} URLs listed. Nothing sent. Add --send after the pages are live.")
        return
    body = json.dumps({"host": HOST, "key": KEY, "keyLocation": f"https://{HOST}/{KEY}.txt", "urlList": urls}).encode()
    req = urllib.request.Request("https://api.indexnow.org/indexnow", data=body,
                                 headers={"Content-Type": "application/json; charset=utf-8"})
    print(len(urls), "urls sent, status", urllib.request.urlopen(req, timeout=30).status)


if __name__ == "__main__":
    main()
