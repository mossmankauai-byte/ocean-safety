#!/usr/bin/env python3
"""Set each sitemap.xml <lastmod> to the date its page file last changed in git.

Search engines trust lastmod only when it is accurate. Run it by hand after a
batch of page edits, from a full clone (a shallow clone gives every file the
same date). Pages whose file cannot be found keep their current lastmod.
"""
import pathlib, re, subprocess, sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
SITE = "https://oceansafety.app"


def page_file(loc):
    path = loc[len(SITE):].strip("/")
    cands = [path + ".html", path + "/index.html", path] if path else ["index.html"]
    for c in cands:
        p = ROOT / c
        if p.is_file():
            return p
    return None


def git_date(p):
    out = subprocess.run(["git", "log", "-1", "--format=%cs", "--", str(p)],
                         cwd=ROOT, capture_output=True, text=True).stdout.strip()
    return out or None


def main():
    if subprocess.run(["git", "rev-parse", "--is-shallow-repository"], cwd=ROOT,
                      capture_output=True, text=True).stdout.strip() == "true":
        sys.exit("Shallow clone: dates would be wrong. Run from a full clone.")
    sm = ROOT / "sitemap.xml"
    xml = sm.read_text(encoding="utf-8")
    changed = 0

    def fix(m):
        nonlocal changed
        loc, block = m.group(1), m.group(0)
        p = page_file(loc)
        d = git_date(p) if p else None
        if not d:
            return block
        new = re.sub(r"<lastmod>[^<]*</lastmod>", f"<lastmod>{d}</lastmod>", block)
        changed += new != block
        return new

    xml = re.sub(r"<url>\s*<loc>([^<]+)</loc>.*?</url>", fix, xml, flags=re.S)
    sm.write_text(xml, encoding="utf-8")
    print(changed, "lastmod values changed")


if __name__ == "__main__":
    main()
