#!/usr/bin/env python3
"""No text a visitor, a hotel or a partner reads holds a long dash (em or en dash).

Why: the house style has none, and until December 28, 2026 some 900 texts on the cards of the four islands,
in the app, on the Dashboard and in the two older copies of the app had one. A builder took them out for the
pages, so the pages read right and the map did not.

It reads:

- every page in sitemap.xml: its text, its attributes, its structured data and the strings of its scripts,
- the app, the Dashboard, steward.html and p/demo.html in the same way,
- the records and the two dictionaries (data/), the texts the builders and the connector take from
  scripts/data/ and netlify/functions/data/, and the lists for assistants (llms.txt),
- the scripts that write on our pages or on a partner's: embed/, convert.js, live-map.js, assets/, the link
  previews and the connector.

Left alone on purpose: comments and regular expressions in code, and a dash that stands by itself in its
element or its string, which is the mark for "no reading".

Not read yet: the sign up, sales and account pages for partners (join.html, d.html, portal/ and others).

When it fails, write the sentence again instead of putting a comma in the place of the dash. Take care with a
full stop inside a record: the page builders take the first sentences of a tip or a warning, so advice that
moves behind a new full stop can fall off a page. A semicolon or a colon keeps it in its sentence. Then
change the key in data/i18n-ja.js and data/i18n-hi.js, and in scripts/data/lang-beach-text.json for a beach.

Run: python3 scripts/test_long_dashes.py
"""
import html
import pathlib
import re
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
DASH = re.compile("[\u2012-\u2015]|&[mn]dash;|&#821[0-3];|&#x201[2-5];|\\\\u201[2-5]", re.I)
# A dash by itself between the two tags of one element.
MARK = re.compile(r"(<([a-z][a-z0-9]*)\b[^<>]*>)\s*(?:%s)\s*(?=</\2>)" % DASH.pattern, re.I)

# A script, one token at a time. Whether a slash opens a regular expression depends on what stands before it.
SKIP = r"\s+|//[^\n]*|/\*.*?\*/"
STRING = r""""(?:[^"\\\n]|\\.)*"|'(?:[^'\\\n]|\\.)*'"""
WORD = r"[A-Za-z_$][\w$]*|\d[\w.]*"
REGEX = r"/(?:[^\\/\[\n]|\\.|\[(?:[^\]\\\n]|\\.)*\])+/[a-z]*"
VALUE_NEXT = re.compile(f"(?P<skip>{SKIP})|(?P<string>{STRING})|(?P<regex>{REGEX})|(?P<word>{WORD})|.", re.S)
VALUE_DONE = re.compile(f"(?P<skip>{SKIP})|(?P<string>{STRING})|(?P<word>{WORD})|.", re.S)
TEMPLATE = re.compile(r"(?:[^`\\$]|\\.|\$(?!\{))*", re.S)
BEFORE_VALUE = {"return", "typeof", "case", "in", "of", "delete", "void", "throw", "new", "else", "do", "yield", "await"}


def strings(src):
    """(position, text, what stands before it) of each string and each text part of a template in a script."""
    out, i, before, depth, open_at = [], 0, "", 0, []

    def text_part(i):
        m = TEMPLATE.match(src, i)
        out.append((i, m.group(), "`"))
        if src.startswith("${", m.end()):
            open_at.append(depth)
            return m.end() + 2, "("
        return m.end() + 1, "`"

    while i < len(src):
        value_next = before in BEFORE_VALUE or not (before[-1:].isalnum() or before[-1:] in tuple("_$)]\"'`"))
        m = (VALUE_NEXT if value_next else VALUE_DONE).match(src, i)
        i, kind, token = m.end(), m.lastgroup, m.group()
        if kind == "skip":
            continue
        if kind == "string":
            out.append((m.start() + 1, token[1:-1], before))
        if token == "`":
            i, before = text_part(i)
            continue
        if token == "}" and open_at and open_at[-1] == depth:
            open_at.pop()
            i, before = text_part(i)
            continue
        depth += (token == "{") - (token == "}")
        before = ")" if kind == "regex" else token
    return out


def in_script(src, at=0):
    """(position, text) of each text with a long dash in a script."""
    if not DASH.search(src):
        return []
    bad = []
    for pos, text, before in strings(src):
        if not DASH.search(text):
            continue
        if DASH.fullmatch(text) and before not in ("+", "`") and not re.match(r".\s*\+(?!\+)", src[pos + len(text):], re.S):
            continue  # the mark for "no reading", and not a piece of a longer text
        if DASH.search(MARK.sub(r"\1", text)):
            bad.append((at + pos, text))
    return bad


def in_page(page):
    """The same for a page: its text, its attributes, its structured data and its scripts."""
    if not DASH.search(page):
        return []
    bad, rest, last = [], [], 0
    for m in re.finditer(r"<!--.*?-->|<style\b.*?</style>|<script\b([^>]*)>(.*?)</script>", page, re.S | re.I):
        rest.append((last, page[last:m.start()]))
        last = m.end()
        if m.group(2) is None:
            continue
        kind = re.search(r"""\btype\s*=\s*["']?([^"'\s>]+)""", m.group(1))
        if kind and not re.search(r"javascript|module", kind.group(1)):
            bad += [(m.start(2) + d.start(), m.group(2)[max(0, d.start() - 60):d.end() + 60]) for d in DASH.finditer(m.group(2))]
        else:
            bad += in_script(m.group(2), m.start(2))
    rest.append((last, page[last:]))
    for at, part in rest:
        if not DASH.search(part):
            continue
        part = MARK.sub(lambda m: m.group(1) + " " * (m.end() - m.end(1)), part)
        bad += [(at + d.start(), part[max(0, d.start() - 60):d.end() + 60]) for d in DASH.finditer(part)]
    return sorted(bad)


def pages():
    """The file of each page in sitemap.xml."""
    for loc in re.findall(r"<loc>https://oceansafety\.app/([^<]*)</loc>", (ROOT / "sitemap.xml").read_text(encoding="utf-8")):
        loc = html.unescape(loc)
        for name in ([f"{loc}index.html"] if loc == "" or loc.endswith("/") else [f"{loc}.html", f"{loc}/index.html", loc]):
            if (ROOT / name).is_file():
                yield name
                break


def self_check():
    """The reader of scripts and pages, on small pieces whose answer is known."""
    d = "\u2014"
    for src, want in (
        (f"var a='x {d} y';", 1), (f'f("it\'s {d}")', 1), (f"// it's a {d} comment\nvar a='b'", 0), (f"/* '{d}' */", 0),
        (f"a.replace(/'[{d}-]/g,'to')", 0), (f"x=/[/'{d}]/.test(s)?1:'ok'", 0), (f"b/2;c='q {d} r'/1", 1), (f"v==null?'{d}':v", 0),
        (f"a+'{d}'+b", 1), (f"a+' {d} '+b", 1), (f"`${{a}} {d} ${{b ? `x ${{c}}` : 'y'}}`", 1), (f"`${{x ? '{d}' : y}} ft`", 0),
        (f"'<b class=\"n\">{d}</b>'", 0), (f"'<b>x</b> {d} '", 1), ("s='7am \\u2013 5pm'", 1), (f"return /{d}'/.test(a)", 0),
        (f"s.split('{d}')[0]", 0), (f"function f(){{return `a`}}\n// '\nvar t='{d} x'", 1),
    ):
        got = len(in_script(src))
        assert got == want, f"the reader of scripts finds {got} in {src!r}, not {want}"
    for page, want in (
        (f"<p>a {d} b</p>", 1), (f"<td> {d} </td><td>&mdash;</td>", 0), (f"<b>a</b> {d} <i>b</i>", 1), (f"<!-- {d} --><style>/* {d} */</style>", 0),
        (f'<img alt="a {d} b">', 1), (f'<script type="application/ld+json">{{"a":"b {d} c"}}</script>', 1), (f"<script>// {d}\nvar a='{d} b'</script>", 1),
    ):
        got = len(in_page(page))
        assert got == want, f"the reader of pages finds {got} in {page!r}, not {want}"


def main():
    self_check()
    seen, bad = set(), []

    def look(name, find):
        if name in seen:
            return
        seen.add(name)
        text = (ROOT / name).read_text(encoding="utf-8")
        for pos, words in find(text):
            at = DASH.search(words)
            bad.append(f"{name}:{text.count(chr(10), 0, pos) + 1}: {words[max(0, at.start() - 70):at.end() + 70].strip()!r}")

    anywhere = lambda text: [(m.start(), text[max(0, m.start() - 60):m.end() + 60]) for m in DASH.finditer(text)]
    files = lambda *globs: sorted(str(f.relative_to(ROOT)) for g in globs for f in ROOT.glob(g) if f.is_file())
    for name in pages():
        look(name, in_page)
    count = len(seen)
    if count < 1600:
        bad.append(f"only {count} pages of sitemap.xml read")
    for name in ("dashboard.html", "steward.html", "p/demo.html", *files("netlify/functions/card/*.html")):
        look(name, in_page)
    for name in files("data/*.js", "embed/*.js", "assets/*.js", "netlify/edge-functions/*.js", "netlify/functions/data/*.mjs", "scripts/*.inc.js") + [
            "convert.js", "live-map.js", "netlify/functions/mcp.mjs"]:
        if name != "assets/creator-kit.js":  # for partners, like the pages named above
            look(name, in_script)
    for name in files("data/*.json", "embed/*.json", "scripts/data/*.json", "netlify/functions/data/*.json") + ["llms.txt", "llms-full.txt", "creator-pois.json"]:
        if (ROOT / name).is_file():
            look(name, anywhere)

    if bad:
        print(f"FAIL: {len(bad)} texts with a long dash. The top of scripts/test_long_dashes.py says how to change one.")
        print("\n".join("  " + b[:260] for b in bad[:60]))
        return 1
    print(f"no long dash in {count} pages and {len(seen) - count} other files that people read")
    return 0


if __name__ == "__main__":
    sys.exit(main())
