#!/usr/bin/env python3
"""An answer in a page's structured data is the answer a visitor reads on that page.

Why: search engines and assistants read the FAQ in the structured data (`FAQPage`), people read the
same questions on the page. Both are written by the same builder, but a page that is corrected by
hand, or merged after a builder ran, can keep the old answer in the data. On Dec 26 2026 four beach
pages told search engines something their own text no longer said. Google also asks that the two match.

This reads every page that has both, and compares question by question. Markup, quote marks and
spaces do not count. A question that stands only in the data fails too.

Run: python3 scripts/test_faq_data.py
"""
import html
import json
import pathlib
import re
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
SKIP = {"node_modules", "tests", "tools", "docs", "p"}
LD = re.compile(r'<script type="application/ld\+json">(.*?)</script>', re.S)
ASKED = re.compile(r"<dt[^>]*>(.*?)</dt>\s*<dd[^>]*>(.*?)</dd>", re.S)


def plain(s):
    s = re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]+>", " ", s)))
    return re.sub(r"\s", "", s.replace("“", '"').replace("”", '"').replace("’", "'"))


def shown(s):
    return re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]+>", " ", s))).strip()


def main():
    fails, answers, pages = [], 0, 0
    for path in sorted(ROOT.rglob("*.html")):
        rel = path.relative_to(ROOT)
        if SKIP & set(rel.parts):
            continue
        s = path.read_text(encoding="utf-8", errors="ignore")
        if "FAQPage" not in s:
            continue
        page = {plain(q): plain(a) for q, a in ASKED.findall(s)}
        if not page:
            continue                                    # questions in other markup, read by the page's own test
        pages += 1
        for block in LD.findall(s):
            try:
                data = json.loads(block)
            except ValueError as err:
                fails.append(f"{rel}: the structured data does not parse: {err}")
                continue
            for part in data.get("@graph", [data]) if isinstance(data, dict) else data:
                if part.get("@type") != "FAQPage":
                    continue
                for q in part["mainEntity"]:
                    answers += 1
                    name, said = q["name"], plain(q["acceptedAnswer"]["text"])
                    here = page.get(plain(name))
                    if here is None:
                        fails.append(f"{rel}: only in the data, not on the page: {name[:100]}")
                    elif here != said:
                        fails.append(f"{rel}: {name[:80]} | the data says: {shown(q['acceptedAnswer']['text'])[:160]}")
    if answers < 5000:
        fails.append(f"only {answers} answers were found: the markup changed, so this check reads nothing")
    for f in fails[:30]:
        print("FAIL", f)
    if len(fails) > 30:
        print(f"... and {len(fails) - 30} more")
    print(f"{'FAIL' if fails else 'PASS'} · {answers} answers on {pages} pages, {len(fails)} differ")
    return 1 if fails else 0


if __name__ == "__main__":
    sys.exit(main())
