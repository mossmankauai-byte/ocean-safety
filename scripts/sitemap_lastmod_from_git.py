#!/usr/bin/env python3
"""Give every page of sitemap.xml the day its text last changed.

Google reads a page again sooner when its <lastmod> is newer, and goes by the dates only while they are right. Most
builders leave the day of a page that is already in the file, so on Dec 27 2026 the day of 442 of the 1,683 pages was
older than the last change of their text, for some by five months.

A change counts when a dozen words or more of what a reader sees are different. The head, scripts, header, footer, the
live map block, the "Updated" line and the spelling of our name are left out. The script goes through the commits that
are newer than the day in the file, newest first, and takes the working tree as today. It never moves a day back, and in
a short clone it stops at the edge. The day is Hawaiʻi's.

The page's own dates ("dateModified" and the "Updated" line) move with it when they are older. The Kauaʻi lists keep
theirs: that is the day their places were read (scripts/data/kauai_lists.json).

The home page is the app, and its code changes nearly every day. Its day goes by its text for search engines alone
("Crawlable static content", in <noscript>). Until Dec 28 2026 it was left out and stood on December 2, through a
rewrite of that text.

The daily job runs it too, after its builders. Its clone holds no history, so there it looks only at the pages that the
job itself has just changed: until Dec 28 2026 the markets of the day, the rainy day pages and the box jellyfish calendars
kept an old day whenever nobody ran this by hand.

    python3 scripts/sitemap_lastmod_from_git.py          # last of all, before the commit
    python3 scripts/sitemap_lastmod_from_git.py --list   # writes nothing, names the pages
    python3 scripts/sitemap_lastmod_from_git.py --urls-out changed.txt   # and adds their addresses to this file, for IndexNow
"""
import collections
import datetime
import html
import json
import pathlib
import re
import subprocess
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
SITE = "https://oceansafety.app"
HST = datetime.timezone(datetime.timedelta(hours=-10))
WORDS = 12
LEFT_OUT = re.compile(r"<head\b.*?</head>|<script\b.*?</script>|<style\b.*?</style>|<header\b.*?</header>|<footer\b.*?</footer>"
                      r"|<!-- live-map.*?<!-- /live-map[^>]*>|Updated [A-Z][a-z]+ \d+, \d{4}", re.S)


HOME = re.compile(r"<noscript>(?:(?!</noscript>).)*<h1.*?</noscript>", re.S)


def git(*args):
    return subprocess.run(["git", *args], cwd=ROOT, capture_output=True, text=True, check=True).stdout


def words(page):
    """How often each word stands on the page, as a reader sees it. Of the app, its text for search engines."""
    if app := HOME.search(page):
        page = app.group(0)
    text = html.unescape(re.sub(r"<[^>]+>", " ", LEFT_OUT.sub(" ", page)))
    return collections.Counter(re.sub(r"\bOcean\s+Safe\b", "OceanSafe", text).split())


def differs(old, new):
    a, b = words(old), words(new)
    return sum(((a - b) + (b - a)).values()) >= WORDS


class Blobs:
    """Files as they stood in a commit, all through one git process."""

    def __init__(self):
        self.p = subprocess.Popen(["git", "cat-file", "--batch"], cwd=ROOT, stdin=subprocess.PIPE, stdout=subprocess.PIPE)

    def __call__(self, ref):
        self.p.stdin.write((ref + "\n").encode())
        self.p.stdin.flush()
        head = self.p.stdout.readline().split()
        if head[-1] == b"missing":
            return ""
        body = self.p.stdout.read(int(head[2]))
        self.p.stdout.read(1)
        return body.decode("utf-8", "replace")


def page_file(loc, files):
    path = loc[len(SITE):].strip("/")
    for name in ([path + ".html", path + "/index.html", path] if path else ["index.html"]):
        if name in files:
            return name
    return None


def commits(since):
    """For each page the commits that touched it, newest first, each with its day in Hawaiʻi."""
    out, cur = collections.defaultdict(list), None
    edge = ROOT / git("rev-parse", "--git-path", "shallow").strip()
    edge = set(edge.read_text().split()) if edge.is_file() else set()
    for line in git("log", f"--since={since}", "--first-parent", "-m", "--name-only", "--format=@%H %ct").splitlines():
        if line.startswith("@"):
            sha, stamp = line[1:].split()
            day = datetime.datetime.fromtimestamp(int(stamp), HST).strftime("%Y-%m-%d")
            cur = None if sha in edge else (sha, day)
        elif cur and line.endswith(".html"):
            out[line].append(cur)
    return out


def date_page(page, day):
    """The page with its own dates on this day, where they were older."""
    d = datetime.date.fromisoformat(day)
    said = f"Updated {d:%B} {d.day}, {d.year}"

    def upd(m):
        then = datetime.datetime.strptime(m.group(2), "%B %d, %Y").date()
        return m.group(1) + (said if then < d else f"Updated {m.group(2)}")

    page = re.sub(r'("dateModified": ?")(\d{4}-\d\d-\d\d)(?=")', lambda m: m.group(1) + max(m.group(2), day), page)
    return re.sub(r'(<p class="upd">)Updated ([A-Z][a-z]+ \d+, \d{4})', upd, page)


def main():
    listing = "--list" in sys.argv[1:]
    sm = ROOT / "sitemap.xml"
    xml = sm.read_text(encoding="utf-8")
    entry = re.compile(r"(<loc>([^<]+)</loc>\s*<lastmod>)(\d{4}-\d\d-\d\d)")
    today = datetime.datetime.now(HST).strftime("%Y-%m-%d")
    files = set(git("ls-files", "*.html").splitlines())
    edited = set(git("diff", "--name-only", "HEAD", "--", "*.html").splitlines())
    log = commits(min(m.group(3) for m in entry.finditer(xml)))
    lists = set(json.loads((ROOT / "scripts/data/kauai_lists.json").read_text(encoding="utf-8"))["pages"])
    blob, moved = Blobs(), {}

    def last_change(name, since):
        if name in edited and differs(blob(f"HEAD:{name}"), (ROOT / name).read_text(encoding="utf-8")):
            return today
        for sha, day in log[name]:
            if day <= since:
                return None
            if differs(blob(f"{sha}^:{name}"), blob(f"{sha}:{name}")):
                return day
        return None

    def fix(m):
        name = page_file(m.group(2), files)
        day = last_change(name, m.group(3)) if name else None
        if not day or day <= m.group(3):
            return m.group(0)
        moved[name] = (m.group(3), day)
        return m.group(1) + day

    xml = entry.sub(fix, xml)
    for name, (old, day) in moved.items():
        if listing:
            print(old, day, name)
        elif name[:-len(".html")] not in lists:
            p = ROOT / name
            page = p.read_text(encoding="utf-8")
            new = date_page(page, day)
            if new != page:
                p.write_text(new, encoding="utf-8")
    if not listing:
        sm.write_text(xml, encoding="utf-8")
        if "--urls-out" in sys.argv[1:]:
            out = pathlib.Path(sys.argv[sys.argv.index("--urls-out") + 1])
            told = out.read_text(encoding="utf-8").split() if out.is_file() else []
            told += [u for u in (m.group(2) for m in entry.finditer(xml)) if page_file(u, files) in moved and u not in told]
            out.write_text("".join(u + "\n" for u in told), encoding="utf-8")
    print(f"{len(moved)} pages {'are older in the sitemap than their last change' if listing else 'moved to the day of their last change'}")


if __name__ == "__main__":
    main()
