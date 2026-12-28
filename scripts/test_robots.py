#!/usr/bin/env python3
"""robots.txt keeps Google on our pages and out of the copies of the app, and shuts nobody out of a shared link.

Until Dec 28 2026 Google followed the links of our pages into the app: 1,923 addresses, each the same document with the
home page as its canonical. Half of what it read from Dec 23 to 26 was one of those, and it had never read the pages of
Sharks Cove, Kuhio Beach or Kapalua Bay. The rules are read here the way Google reads them (RFC 9309): one group for a
crawler, the longest rule that fits, and between two of the same length the one that allows.

    python3 scripts/test_robots.py
"""
import html
import pathlib
import re
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
SITE = "https://oceansafety.app"
# Crawlers that open a link somebody shares or asks about, and search engines other than Google.
OTHERS = ["facebookexternalhit", "Twitterbot", "LinkedInBot", "Slackbot-LinkExpanding", "WhatsApp", "Discordbot", "Applebot",
          "ChatGPT-User", "OAI-SearchBot", "GPTBot", "ClaudeBot", "Claude-User", "PerplexityBot", "Bingbot", "Google-Extended"]
FILES = ["/api/wx?k=alerts", "/api/wx?k=live&lat=21.98&lon=-159.37&island=kauai", "/api/water?k=adv", "/live-map.js", "/convert.js",
         "/assets/page-alert.js", "/assets/brand.css", "/data/maui.js", "/icons/logo-128.webp", "/embed/badge.js", "/sitemap.xml", "/feed.xml"]
SHARED = ["/?island=kauai&beach=hanalei", "/?lang=ja&island=oahu&beach=waikiki", "/?island=maui&hike=pipiwai", "/?island=oahu"]
PARTNER = ["/?ref=some-hotel", "/?island=maui&beach=kaanapali&ref=w-card", "/?lang=ja&island=oahu&ref=some-hotel", "/?ref=some-hotel&island=maui"]
FRAME = ["/?ref=w-page&at=hanalei&island=kauai", "/?ref=w-page&island=oahu&side=north"]


def groups(text):
    """{crawler name in small letters: [(allows, path), ...]}"""
    out, names, open_ = {}, [], False
    for line in text.splitlines():
        line = line.split("#")[0].strip()
        if ":" not in line:
            continue
        key, value = (x.strip() for x in line.split(":", 1))
        key = key.lower()
        if key == "user-agent":
            names = names + [value.lower()] if open_ else [value.lower()]
            open_ = True
            out.setdefault(value.lower(), [])
        elif key in ("allow", "disallow"):
            open_ = False
            if value:
                for n in names:
                    out[n].append((key == "allow", value))
    return out


def fits(rule, path):
    end = rule.endswith("$")
    parts = [re.escape(p) for p in (rule[:-1] if end else rule).split("*")]
    return re.match(".*".join(parts) + ("$" if end else ""), path) is not None


def allowed(rules, crawler, path):
    """The group whose name is the longest start of the crawler's own, else the one for everybody."""
    own = [n for n in rules if n != "*" and crawler.lower().startswith(n)]
    hits = [(len(p), ok) for ok, p in rules[max(own, key=len) if own else "*"] if fits(p, path)]
    return max(hits)[1] if hits else True


def page_file(path):
    path = path.strip("/")
    for name in ([path + ".html", path + "/index.html", path] if path else ["index.html"]):
        if (ROOT / name).is_file():
            return ROOT / name
    return None


def main():
    text = (ROOT / "robots.txt").read_text(encoding="utf-8")
    rules = groups(text)
    bad, seen = [], 0

    def want(crawler, path, yes):
        nonlocal seen
        seen += 1
        if allowed(rules, crawler, path) != yes:
            bad.append(f"{crawler} {'may not' if yes else 'may'} read {path}")

    pages = [u[len(SITE):] for u in re.findall(r"<loc>([^<]+)</loc>", (ROOT / "sitemap.xml").read_text(encoding="utf-8"))]
    app = set()
    for path in pages:
        for crawler in ("Googlebot", "Googlebot-Image", "Bingbot"):
            want(crawler, path, True)
        f = page_file(path)
        if f is None:
            bad.append(f"{path} is in the sitemap and has no file")
        elif path != "/":
            for href in re.findall(r'<a\b[^>]*\bhref="([^"]+)"', f.read_text(encoding="utf-8")):
                href = html.unescape(href).split("#")[0]
                href = href[len(SITE):] if href.startswith(SITE) else href
                if href.startswith("/?"):
                    app.add(href)
    for href in sorted(app):
        want("Googlebot", href, "ref=" in href and "ref=w-page" not in href)
        want("facebookexternalhit", href, True)
    for path in FILES + PARTNER:
        for crawler in ["Googlebot"] + OTHERS:
            want(crawler, path, True)
    for path in SHARED:
        want("Googlebot", path, False)
        for crawler in OTHERS:
            want(crawler, path, True)
    for path in FRAME + ["/review", "/review.html"]:
        for crawler in ["Googlebot"] + OTHERS:
            want(crawler, path, False)
    # A crawler goes by one group alone: a line for everybody has to stand in Google's group too.
    for rule in rules["*"]:
        seen += 1
        if rule not in rules.get("googlebot", []):
            bad.append(f"Googlebot's own group lacks the line for everybody: {'Allow' if rule[0] else 'Disallow'}: {rule[1]}")
    for name in ("sitemap.xml", "sitemap-images.xml", "feed.xml"):
        seen += 1
        if f"Sitemap: {SITE}/{name}" not in text:
            bad.append(f"robots.txt does not name {name}")
    if len(app) < 1000:
        bad.append(f"only {len(app)} addresses of the app found on our pages: the reader of links is broken")
    for line in bad[:40]:
        print("  " + line)
    print(f"robots.txt: {seen} checks on {len(pages)} pages and {len(app)} addresses of the app, {len(bad)} failures")
    return 1 if bad else 0


if __name__ == "__main__":
    sys.exit(main())
