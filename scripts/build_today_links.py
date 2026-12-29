#!/usr/bin/env python3
"""The link block on every beach conditions page: up to the island, across to its lists and
seasons, and sideways to the two nearest beaches.

Why: 0 of 146 today pages linked a season page and 1 of 26 Kauaʻi pages linked a list, so the
pages search sends people to were dead ends for both readers and crawlers. This runs after
build_today_pages.py, like build_beach_cards.py and build_lang_pages.py, and is idempotent.

Every link is checked against the files on disk. A family the island has not shipped is left out.
The Japanese link is the page's own hreflang target, shown so a reader can reach it too.

Usage: python3 scripts/build_today_links.py [--check]
"""
import html
import json
import math
import pathlib
import re
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
# tree: (label, island landing, guide dir, name used in season file names)
TREES = {"today": ("Kauaʻi", "kauai", "guide", "kauai"),
         "maui/today": ("Maui", "maui", "maui/guide", "maui"),
         "oahu/today": ("Oʻahu", "oahu", "oahu/guide", "oahu"),
         "big-island/today": ("Hawaiʻi Island", "big-island", "big-island/guide", "big-island")}
SKIP = {"how-we-score"}                       # one page shared by all four islands
LISTS = (("lifeguards", "Beaches with lifeguards"), ("swimming", "Swimming beaches"), ("snorkeling", "Snorkeling beaches"),
         ("kids", "Beaches for kids"), ("beginner-surf", "Where to learn to surf"), ("sunset", "Sunset beaches"), ("sunrise", "Sunrise beaches"))
# The guide on what a storm left closed, on the pages of its island while the page is there. Take the page away and the link goes too.
STORM = {"today": ("/guide/kauai-after-hurricane-lowell", "What is open after Hurricane Lowell")}
START, END = "<!-- today-links -->", "<!-- /today-links -->"
BLOCK_RE = re.compile(re.escape(START) + r".*?" + re.escape(END) + r"\n?", re.S)
B_RE = re.compile(r"var B=(\{.*?\});")
JA_RE = re.compile(r'<link rel="alternate" hreflang="ja" href="https://oceansafety\.app(/[^"]+)">')
e = html.escape


def exists(href):
    p = ROOT / href.strip("/")
    return p.is_file() or (p / "index.html").is_file() or pathlib.Path(str(p) + ".html").is_file()


def miles(a, b):
    la1, lo1, la2, lo2 = map(math.radians, (a[0], a[1], b[0], b[1]))
    h = math.sin((la2 - la1) / 2) ** 2 + math.cos(la1) * math.cos(la2) * math.sin((lo2 - lo1) / 2) ** 2
    return 3958.8 * 2 * math.asin(math.sqrt(h))


H1_RE = re.compile(r"<h1[^>]*>(.*?)</h1>", re.S)
H1_TAIL = re.compile(r"(, [^,<]+: conditions today| today: live conditions.*)$")


def shown_name(h, B):
    """The beach name as the page's own heading shows it, not the short internal label."""
    m = H1_RE.search(h)
    name = H1_TAIL.sub("", m.group(1).strip()) if m else ""
    return html.unescape(name) if name and "<" not in name and H1_TAIL.search(m.group(1).strip()) else B["short"]


def island_links(tree):
    label, land, guide, name = TREES[tree]
    out = [(f"/{land}/", f"{label} beaches"), (f"/{tree}/", f"{label} beach conditions today"),
           (f"/hawaii/beach-closures-{land}", f"{label} beach closures today"),
           (f"/{land}/beach-map", f"{'Big Island' if land == 'big-island' else label} beach map to print"),
           ("/hawaii/high-surf-warning-today", "High surf warning today"),
           (f"/hawaii/brown-water-advisory-{land}", f"{label} brown water advisories today")]
    if tree in STORM:
        out.insert(2, STORM[tree])
    best = ROOT / land / "best"
    for key, text in LISTS:
        hit = sorted(best.glob(f"*{key}*.html")) if best.is_dir() else []
        if hit:
            out.append((f"/{land}/best/{hit[0].stem}", f"{label}: {text[0].lower()}{text[1:]}"))
    out += [(f"/{guide}/{name}-weather-month-by-month", f"{label} weather by month"),
            (f"/{guide}/{name}-surf-season-when-each-shore-is-calm", f"{label} surf seasons by shore"),
            (f"/seasons/{name}-beaches-in-winter", f"{label} beaches in winter"),
            (f"/seasons/{name}-beaches-in-summer", f"{label} beaches in summer")]
    return [(h, t) for h, t in out if exists(h)]


def block(tree, links, near, ja, chips_css=True):
    label = TREES[tree][0]
    if not chips_css:                           # hubs and the Kauaʻi warning page carry no chip styles
        row = " &middot; ".join(f'<a href="{e(h)}">{e(t)}</a>' for h, t in links)
        return (f'{START}\n<p style="font-size:13.5px;line-height:1.9;margin-top:22px"><strong>More for {e(label)}:</strong> '
                f'{row}</p>\n{END}\n')
    chips = "".join(f'<a class="chip" href="{e(h)}">{e(t)}</a>' for h, t in links)
    chips += "".join(f'<a class="chip" href="{e(h)}">Nearby: {e(t)}</a>' for h, t in near)
    if ja:
        chips += f'<a class="chip" href="{e(ja)}" hreflang="ja" lang="ja">日本語</a>'
    return (f'{START}\n<div class="crosslinks"><div class="lbl">More for {e(label)}</div>'
            f'<div class="chips">{chips}</div></div>\n{END}\n')


def main():
    check = "--check" in sys.argv
    changed, total, problems = 0, 0, []
    for tree in TREES:
        links = island_links(tree)
        pages = []
        for p in sorted((ROOT / tree).glob("*.html")):
            if p.stem in SKIP:
                continue
            h = p.read_text(encoding="utf-8")
            m = B_RE.search(h)
            B = json.loads(m.group(1)) if m else None
            pages.append((p, h, B))
        spots = [(p.stem, shown_name(h, B), (B["lat"], B["lon"])) for p, h, B in pages if B]
        for p, h, B in pages:
            near = []
            if B:
                me = (B["lat"], B["lon"])
                rest = sorted((x for x in spots if x[0] != p.stem), key=lambda x: miles(me, x[2]))[:2]
                near = [(f"/{tree}/{s}", n) for s, n, _ in rest]
            ja = JA_RE.search(h)
            ja = ja.group(1) if ja and exists(ja.group(1)) else None
            own = f"/{tree}/" if p.stem == "index" else None
            new_block = block(tree, [x for x in links if x[0] != own], near, ja, ".chip{" in h)
            bare = BLOCK_RE.sub("", h)
            # above the first row of links and above its mark: inside the marks, the script that owns the row takes this block out with it
            first = re.search(r'(?:<!-- [\w-]+ -->)?<div class="crosslinks">|<!-- sister-islands -->', bare)
            at = first.start() if first else bare.find("<footer")
            if at < 0:
                problems.append(f"{p.relative_to(ROOT)}: nowhere to put the block")
                continue
            new = bare[:at] + new_block + bare[at:]
            total += 1
            if B and len(near) < 2:
                problems.append(f"{p.relative_to(ROOT)}: fewer than two nearby beaches")
            if new != h:
                changed += 1
                if check:
                    problems.append(f"{p.relative_to(ROOT)}: link block missing or out of date")
                else:
                    p.write_text(new, encoding="utf-8")
    print(f"today pages with the link block: {total} | {'out of date' if check else 'written'}: {changed}")
    if problems:
        sys.exit("\n".join(problems))


if __name__ == "__main__":
    main()
