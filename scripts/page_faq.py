#!/usr/bin/env python3
"""Give a page that asks a question in a heading, and answers it right below, the same pair in its structured data.

Why: most builders write their questions and the FAQPage data together. Some guides are kept by hand and ask in a
heading ("Is Diamond Head Open Today?"), so on Dec 29 2026 nineteen of them had a visible answer and no data.

It reads the page and adds nothing to it that a visitor cannot see: the question is the heading, the answer is the
text under it. A heading that leads to a form is left out.
NOT_FAQ names the pages whose only question is not one for the data, and says why.

Run after a change to one of these guides, or after a builder rewrote one:
  python3 scripts/page_faq.py [--check]
"""
import html
import json
import pathlib
import re
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
LIVE = "the answer is live: the browser writes it again when the page is opened, so data in the file would soon differ from the page"
NOT_FAQ = {
    **{p: LIVE for p in ("kauai/index.html", "maui/index.html", "oahu/index.html", "big-island/index.html",
                         "kauai-beaches.html", "maui-beaches.html", "oahu-beaches.html", "big-island-beaches.html")},
    "rentals.html": "the heading is an offer to rental managers, not a question a visitor asks",
    "hi/index.html": "the heading is a greeting (going to Kauaʻi?), and no answer follows",
    "guide/is-the-kalalau-trail-open-today.html": "the text under the heading says who needs a permit and where closures are posted, and gives no yes or no",
}
# A heading that leads to a form and asks nothing.
SKIP_Q = re.compile(r"^Ready to add it\?")
MARK = re.compile(r'<script type="application/ld\+json" data-faq="page">.*?</script>\n?', re.S)
HEAD = re.compile(r"<(h1|h2|h3|summary)\b[^>]*>(.*?)</\1>", re.S)
STOP = re.compile(r"<h[1-3]\b|<details|</details>|</section>|</main>|<footer|<!-- live-map -->|<div class=\"(?:facts|crosslinks|sources?)\"|<a class=\"cta\"")
SAID = re.compile(r"<(p|li)\b[^>]*>(.*?)</\1>", re.S)


def text(s):
    return re.sub(r"\s+([.,;:])", r"\1", re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]+>", " ", s)))).strip()


def pairs(page):
    body = re.sub(r"<script.*?</script>|<style.*?</style>|<table.*?</table>", "", page, flags=re.S)
    out = []
    for m in HEAD.finditer(body):
        head = text(m[2])
        if "?" not in head:
            continue
        q = head[:head.index("?") + 1]                  # "Is Diamond Head Open Today? Hours, ..." asks up to the mark
        if SKIP_Q.match(q):
            continue
        rest = body[m.end():]
        stop = STOP.search(rest)
        a = " ".join(filter(None, (text(x[1]) for x in SAID.findall(rest[:stop.start()] if stop else rest))))
        if len(a) >= 40:
            out.append((q, a))
    return out


def built(page):
    """True when a builder has already written the page's questions into its data."""
    return "FAQPage" in MARK.sub("", page)


def block(qa):
    data = {"@context": "https://schema.org", "@type": "FAQPage", "mainEntity": [
        {"@type": "Question", "name": q, "acceptedAnswer": {"@type": "Answer", "text": a}} for q, a in qa]}
    return f'<script type="application/ld+json" data-faq="page">{json.dumps(data, ensure_ascii=False).replace("</", "<" + chr(92) + "/")}</script>\n'


def with_faq(rel, page):
    bare = MARK.sub("", page)
    if rel == "index.html" or rel in NOT_FAQ or built(page):
        return bare
    qa = pairs(bare)
    at = next((x for x in ('<style id="lm-css">', "</head>") if x in bare), None)      # scripts/live_map.py keeps its style last in the head
    return bare.replace(at, block(qa) + at, 1) if qa and at else bare


def files():
    for u in re.findall(r"<loc>https://oceansafety\.app(/[^<]*)</loc>", (ROOT / "sitemap.xml").read_text(encoding="utf-8")):
        u = u.strip("/")
        p = next((c for c in (ROOT / f"{u or 'index'}.html", ROOT / u / "index.html", ROOT / u) if c.is_file()), None)
        if p:
            yield str(p.relative_to(ROOT)), p


def main():
    check, off, has = "--check" in sys.argv, [], 0
    for rel, p in files():
        old = p.read_text(encoding="utf-8")
        new = with_faq(rel, old)
        has += bool(MARK.search(new))
        if new != old:
            off.append(rel)
            if not check:
                p.write_text(new, encoding="utf-8")
    if check and off:
        print("FAIL the questions in the data differ from the page. Run python3 scripts/page_faq.py:", *off, sep="\n  ")
        return 1
    print(f"{'PASS' if check else 'OK'} · {has} hand kept pages carry their questions, {len(off)} {'differ' if check else 'written'}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
