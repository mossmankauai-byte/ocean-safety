#!/usr/bin/env python3
"""Four basics of a search listing on every page in sitemap.xml: title, description, FAQ data, image text.

  title         1 to 60 characters, and no other page has the same
  description   1 to 160 characters, and no other page has the same. A dated alert or closure that the daily job puts in
                front ("Dec 29: Tue, closed today (read 4:00 PM HST). ") does not count: it comes and goes, and it has to stand first
  FAQ data      a page that asks a question in a heading and answers it below has the pair in its structured data
  image text    every <img> has an alt attribute. alt="" is right for a picture that adds nothing to the words beside it (the
                logo by the name, a drawing by its species name); a link or a button that holds only a picture needs a name

Characters are counted as a reader sees them: "&amp;" is one, and an ʻokina is one.

Why: on Dec 29 2026 978 of 1,710 titles and 711 descriptions were within these numbers. The rest were cut off in the results.

  python3 scripts/check_onpage.py            fails when a page misses one (CI runs this on every pull request)
  python3 scripts/check_onpage.py --report   the same numbers by kind of page
"""
import collections
import html
import pathlib
import re
import sys

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
import page_faq as Q  # noqa: E402
from title_fit import DESC_MAX, MAX  # noqa: E402

ISLANDS = ("kauai", "maui", "oahu", "big-island")
TITLE = re.compile(r"<title>(.*?)</title>", re.S)
DESC = re.compile(r'<meta\s+name="description"\s+content="([^"]*)"')
DATED = re.compile(r"^[A-Z][a-z]{2} \d{1,2}: .*?\(read \d{1,2}:\d\d [AP]M HST\)\. ")
CODE = re.compile(r"<script.*?</script>|<style.*?</style>", re.S)
IMG = re.compile(r"<img\b[^>]*>")
ALT = re.compile(r"\salt(?:\s*=\s*(?:\"([^\"]*)\"|'([^']*)'))?(?=[\s/>])")
HOLDS = re.compile(r"<(a|button)\b([^>]*)>((?:(?!</\1>).)*)</\1>", re.S)


def kind(rel):
    """'today', 'near', 'ja beaches': the kind of page, the same on every island."""
    p = rel[:-5].removesuffix("/index").split("/")
    if p[0] in ("ja", "hi"):
        return f"{p[0]} pages"
    if p[0] in ISLANDS and len(p) > 1:
        return p[1]
    return p[0] if len(p) > 1 or p[0] in ("today", "guide", "best", "hawaii", "ahupuaa", "native-species", "introduced-species", "seasons") else "single pages"


def look(rel, page):
    """what one page holds, and what it misses"""
    t, d = TITLE.search(page), DESC.search(page)
    title, desc = html.unescape(t[1]).strip() if t else "", html.unescape(d[1]).strip() if d else ""
    standing = DATED.sub("", desc, count=1)
    body = CODE.sub("", page)
    alts = [ALT.search(i) for i in IMG.findall(body)]
    bare = [m[0][:90] for m in HOLDS.finditer(body) if "<img" in m[3] and "aria-label" not in m[2] and not Q.text(m[3])
            and not any((a := ALT.search(i)) and (a[1] or a[2]) for i in IMG.findall(m[3]))]
    has, asks = "FAQPage" in page, rel != "index.html" and rel not in Q.NOT_FAQ and bool(Q.pairs(page))
    miss = []
    if not 0 < len(title) <= MAX: miss.append(f"title of {len(title)} characters: {title}")
    if not 0 < len(standing) <= DESC_MAX: miss.append(f"description of {len(standing)} characters: {standing}")
    if asks and not has: miss.append("asks and answers a question in a heading, with no FAQ data: run python3 scripts/page_faq.py")
    if None in alts: miss.append(f"{alts.count(None)} images without an alt attribute")
    miss += [f"a link or button with a picture and no name: {b}" for b in bare]
    return dict(title=title, desc=standing, miss=miss, n=1, t=0 < len(title) <= MAX, d=0 < len(standing) <= DESC_MAX, dated=desc != standing,
                faq=has, asks=has or asks, img=len(alts), none=alts.count(None), empty=sum(1 for a in alts if a and not (a[1] or a[2])))


def main():
    rows = {rel: look(rel, p.read_text(encoding="utf-8")) for rel, p in Q.files()}
    fails = [f"{rel}: {m}" for rel, r in rows.items() for m in r["miss"]]
    for what in ("title", "desc"):
        same = collections.defaultdict(list)
        for rel, r in rows.items():
            same[r[what]].append(rel)
        fails += [f"{', '.join(v)}: the same {'title' if what == 'title' else 'description'}: {k}" for k, v in same.items() if len(v) > 1]
    if len(rows) < 1500:
        fails.append(f"only {len(rows)} pages were read: the sitemap or this check changed")
    if "--report" in sys.argv:
        sums = collections.defaultdict(collections.Counter)
        for rel, r in rows.items():
            for k in (kind(rel), "ALL"):
                sums[k].update({a: int(r[a]) for a in ("n", "t", "d", "dated", "faq", "asks", "img", "none", "empty")})
        print(f"{'kind of page':20}{'pages':>6}{'title':>7}{'desc':>6}{'dated':>6}{'FAQ':>14}{'images':>8}{'no alt':>8}{'alt empty':>10}{'described':>10}")
        for k, c in sorted(sums.items(), key=lambda x: x[1]["n"]):
            print(f"{k:20}{c['n']:6}{c['t']:7}{c['d']:6}{c['dated']:6}{c['faq']:6} of {c['asks']:4}"
                  f"{c['img']:8}{c['none']:8}{c['empty']:10}{c['img'] - c['none'] - c['empty']:10}")
    for f in fails[:40]:
        print("FAIL", f)
    print(f"{'FAIL' if fails else 'PASS'} · {len(rows)} pages, {len(fails)} missing a title of {MAX}, a description of {DESC_MAX}, FAQ data or an image text")
    return 1 if fails else 0


if __name__ == "__main__":
    sys.exit(main())
