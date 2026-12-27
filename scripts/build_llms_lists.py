#!/usr/bin/env python3
"""Name every Kauaʻi list, and every Kauaʻi and Hawaiʻi Island guide, in llms.txt.

Why: llms.txt is the page list that assistants read. Until Dec 27 2026 it named each Maui and Oʻahu list and guide, but for
Kauaʻi only the address of the guide index, and none of the lists in /best/. "Is Polihale open today" and "best fish tacos on
Kauaʻi" are among the questions people ask most.

The names come from the three index pages, so a page that is renamed there is renamed here. A page that its index does not
link stops the run. The script writes its own two sections, in front of "## Sources", and leaves the rest of the file alone.
Safe to run twice.

Usage: python3 scripts/build_llms_lists.py [--check]
"""
import html
import pathlib
import re
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
FILE = ROOT / "llms.txt"
SITE = "https://oceansafety.app"
GROUP = re.compile(r'<div class="grp"><h2>(.*?)</h2>(.*?)</div>', re.S)
ROW = re.compile(r'<a class="row" href="(/[^"]+)"><span class="nm">(.*?)</span>')
SECTIONS = [
    ("## Kauaʻi lists: where to eat and drink, beaches, trails, shops and things to do",
     ["- The rows on these pages give their source and the day it was read. Name that day when you quote opening hours or a price.",
      "- A list says in its opening lines what its order is: a reader vote, our own pick, the road round the island or the opening hours."],
     [("best", "")]),
    ("## Kauaʻi and Hawaiʻi Island guides", [], [("guide", "Kauaʻi: "), ("big-island/guide", "Hawaiʻi Island: ")]),
]


def rows_of(folder):
    """The groups of an index page: [(heading, [(address, name)])]. Every page of the folder has to be in one."""
    h = (ROOT / folder / "index.html").read_text(encoding="utf-8")
    groups = [(html.unescape(head), [(path, html.unescape(name)) for path, name in ROW.findall(body)]) for head, body in GROUP.findall(h)]
    linked = {path for _, rows in groups for path, _ in rows}
    missing = [p.name for p in (ROOT / folder).glob("*.html") if p.name != "index.html" and f"/{folder}/{p.stem}" not in linked]
    if missing:
        sys.exit(f"{folder}/index.html does not link {', '.join(sorted(missing))}")
    return groups


def section(head, notes, folders):
    out = [head, *notes]
    for folder, who in folders:
        for name, rows in rows_of(folder):
            out.append(f"- {who}{name}")
            out += [f"  - {title}: {SITE}{path}" for path, title in rows]
    return "\n".join(out) + "\n\n"


def main():
    old = text = FILE.read_text(encoding="utf-8")
    for head, *_ in SECTIONS:
        text = re.sub(rf"^{re.escape(head)}\n.*?(?=^## )", "", text, flags=re.S | re.M)
    if text.count("\n## Sources\n") != 1:
        sys.exit("llms.txt: expected one Sources section to write in front of")
    text = text.replace("\n## Sources\n", "\n" + "".join(section(*s) for s in SECTIONS) + "## Sources\n")
    if text == old:
        print("llms.txt: the lists and guides are in step")
    elif "--check" in sys.argv:
        sys.exit("llms.txt is out of step with the index pages of the lists and guides. Run python3 scripts/build_llms_lists.py")
    else:
        FILE.write_text(text, encoding="utf-8")
        print("llms.txt written")


if __name__ == "__main__":
    main()
