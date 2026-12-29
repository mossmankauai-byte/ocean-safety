#!/usr/bin/env python3
"""Tests for the beach list pages that scripts/build_best_pages.py writes.

Run: python3 scripts/test_best_pages.py   (or pytest scripts/test_best_pages.py)

Checks the house rules on the built files, not on the builder's intentions:
no "best", "safe" or "safer" judgment in visible copy, no beach on a list for kids
that the app does not mark for kids, no dashes,
counts that match the records, every row linked to a today page that exists,
link backs on the today pages, and sitemap and llms.txt entries.
"""
import html
import pathlib
import re
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "scripts"))
import build_best_pages as BP  # noqa: E402
import build_today_pages as T  # noqa: E402


def visible(page):
    page = re.sub(r"<(script|style|head)[^>]*>.*?</\1>", " ", page, flags=re.S)
    page = re.sub(r'\bhref="[^"]*"', " ", page)
    return html.unescape(re.sub(r"<[^>]+>", " ", page))


def built():
    out = {}
    for key in BP.LISTS:
        d = ROOT / key / "best"
        for f in sorted(d.glob("*.html")):
            out[f] = f.read_text()
    return out


def beaches(key):
    return [b for b in BP.S.beaches_for(key) if isinstance(b.get("lat"), (int, float)) and BP.has_page(key, b)]


def today_dir(key):
    """Where an island's beach pages live: /today/ for Kauaʻi, /<island>/today/ for the rest."""
    return BP.S.ISLANDS[key]["hub"].strip("/")


def test_pages_exist():
    for key, lists in BP.LISTS.items():
        assert (ROOT / key / "best" / "index.html").exists()
        for L in lists:
            assert (ROOT / key / "best" / f"{L['slug']}.html").exists(), L["slug"]


def test_no_judgment_words():
    for f, page in built().items():
        text = visible(page)
        for a in T.ALLOWED:
            text = re.sub(a, " ", text, flags=re.I)
        m = re.search(r"\b(best|safe|safer|safest|safely)\b", text, re.I)
        assert not m, f"{f.name}: {text[max(0, m.start() - 60):m.end() + 30]!r}"


def test_no_dashes_or_counts():
    for f, page in built().items():
        assert not re.search(r"[–—]", page), f.name
        assert not T.COUNT.search(visible(page)), f.name
        assert not BP.DEATHS.search(visible(page)), f.name


def test_kids_lists_agree_with_the_app():
    """The mark for kids only leaves a beach out. Until Dec 28 2026 the lists did not ask for it, and Keʻe Beach and Queen's Surf stood on
    a list for kids while their own cards say that they are not among our family beaches."""
    src = (ROOT / "scripts" / "build_best_pages.py").read_text()
    assert len(re.findall(r"""\[["']kid["']\]|get\(["']kid["']""", src)) == 1, "the mark for kids is read in more than one place"
    for key in BP.LISTS:
        slug, rows = f"{key}-beaches-for-kids-and-toddlers", {b["id"]: b for b in beaches(key)}
        linked = re.findall(rf'<a class="row" href="/{today_dir(key)}/([a-z0-9_]+)"', (ROOT / key / "best" / f"{slug}.html").read_text())
        assert linked, slug
        for i in linked:
            b = rows[i]
            assert b.get("kid") and T.guarded(b) and T.sheltered(b) and not b.get("warning_only") and not b.get("park_closed"), f"{slug}: {i}"


def test_counts_match_records():
    for key, lists in BP.LISTS.items():
        bs = beaches(key)
        for L in lists:
            rows = BP.members(key, bs, L)
            page = (ROOT / key / "best" / f"{L['slug']}.html").read_text()
            # A list of one beach (beginner surf on Hawaiʻi Island) names it and gives no number.
            assert (f"{len(rows)} " if len(rows) > 1 else html.escape(BP.S.nm(rows[0]), quote=False)) in visible(page), L["slug"]
            linked = re.findall(rf'<a class="row" href="/{today_dir(key)}/([a-z0-9_]+)"', page)
            assert sorted(linked) == sorted(b["id"] for b in rows), L["slug"]


def test_rows_link_to_real_today_pages():
    for f, page in built().items():
        key = f.parent.parent.name
        for bid in re.findall(rf'href="/{today_dir(key)}/([a-z0-9_]+)"', page):
            assert (ROOT / today_dir(key) / f"{bid}.html").exists(), f"{f.name} -> {bid}"


def test_today_pages_link_back():
    for key in T.ISLANDS:            # the builder's own pages; Kauaʻi and Hawaiʻi Island pages are kept by hand and link the hub in their footer
        on = BP.lists_for(key, beaches(key))
        for bid, links in on.items():
            page = (ROOT / key / "today" / f"{bid}.html").read_text()
            for _, url in links:
                assert f'href="{url}"' in page, f"{bid} missing {url}"


def test_sitemap_and_llms():
    sm = (ROOT / "sitemap.xml").read_text()
    llms = (ROOT / "llms.txt").read_text()
    for key, lists in BP.LISTS.items():
        assert f"{T.SITE}/{key}/best/</loc>" in sm or f"{T.SITE}/{key}/best/index.html</loc>" in sm
        for L in lists:
            assert f"/{key}/best/{L['slug']}" in sm, L["slug"]
            assert f"/{key}/best/{L['slug']}" in llms, L["slug"]


def test_visible_date():
    for f, page in built().items():
        assert re.search(r'class="upd"[^>]*>Updated [A-Z][a-z]+ \d{1,2}, \d{4}', page), f.name
        assert '"dateModified"' in page, f.name


if __name__ == "__main__":
    fails = 0
    for name, fn in list(globals().items()):
        if name.startswith("test_") and callable(fn):
            try:
                fn()
                print(f"ok   {name}")
            except AssertionError as err:
                fails += 1
                print(f"FAIL {name}: {err}")
    print("all passed" if not fails else f"{fails} failed")
    sys.exit(1 if fails else 0)
