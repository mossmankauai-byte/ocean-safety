#!/usr/bin/env python3
"""Checks scripts/sitemap_lastmod_from_git.py on a small site of its own, and that a builder leaves a page alone while its text stands.

    python3 scripts/test_sitemap_lastmod.py
"""
import contextlib
import datetime
import io
import os
import pathlib
import re
import subprocess
import sys
import tempfile

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
import sitemap_lastmod_from_git as S  # noqa: E402

BEACH = "A wide beach. Ocean" + " Safe."       # two pieces, or scripts/one_name.py puts the old spelling right here too
MORE = "Lifeguards are here from nine to five and the lot fills early on a winter weekend."


def page(body, head="", day="2026-12-01", said="December 1, 2026"):
    return (f'<html><head><title>x</title>{head}<script type="application/ld+json">{{"dateModified": "{day}"}}</script></head>'
            f'<body><header>Beaches</header><p class="upd">Updated {said}</p><p>{body}</p><footer>About</footer></body></html>')


def app(code, text):
    """The home page: the app's own code, and the text for search engines."""
    return f"<html><body><noscript><div><h1>A map</h1><p>{text}</p></div></noscript><div id=map>{code}</div></body></html>"


def kept():
    """A builder writes a page again every morning. The live map and the share picture that later scripts put on it are not a change."""
    import build_today_pages as T
    import live_map as LM
    rel, site, own = "maui/beaches/south-maui-beaches.html", f"{S.SITE}/icons/og-image.png", f"{S.SITE}/og/pages/maui/beaches/south-maui-beaches.jpg"

    def built(text, picture=site, **on):
        return page(f"</p><h1>South Maui beaches</h1><p>{text}", f'<meta property="og:image" content="{picture}">\n<meta name="twitter:image" content="{picture}">', **on)

    now = dict(day="2026-12-28", said="December 28, 2026")
    stands = LM.put(built(BEACH, own), rel)
    assert "<!-- live-map -->" in stands and "lm-css" in stands, "the live map is not on the test page"
    with tempfile.TemporaryDirectory() as tmp:
        f = pathlib.Path(tmp) / "page.html"
        for what, new, writes in (("only the day", built(BEACH, **now), False), ("a word", built(BEACH + " " + MORE, **now), True),
                                  ("a picture that the builder chose", built(BEACH, f"{S.SITE}/og/hawaii/waves.jpg", **now), True)):
            f.write_text(stands, encoding="utf-8")
            assert T.write_page(f, new) is writes, f"{what} changed, and the page was {'left' if writes else 'written'}"
            assert f.read_text(encoding="utf-8") == (new if writes else stands), what


def main():
    kept()
    with tempfile.TemporaryDirectory() as tmp:
        root = pathlib.Path(tmp) / "site"

        def git(*args, day=None):
            env = {**os.environ, "GIT_CONFIG_GLOBAL": "/dev/null", "GIT_CONFIG_SYSTEM": "/dev/null"}
            for who in ("AUTHOR", "COMMITTER"):
                env.update({f"GIT_{who}_NAME": "t", f"GIT_{who}_EMAIL": "t@example.com"})
                if day:
                    env[f"GIT_{who}_DATE"] = day
            subprocess.run(["git", *args], cwd=root, env=env, check=True, capture_output=True)

        def write(name, text):
            f = root / name
            f.parent.mkdir(parents=True, exist_ok=True)
            f.write_text(text, encoding="utf-8")

        def commit(day):
            git("add", "-A")
            git("commit", "-q", "-m", "x", day=day)

        names = ["changed", "header", "brand", "few", "late", "newer", "best/list", "open/index", "edited"]
        root.mkdir()
        git("init", "-q")
        for n in names:
            write(n + ".html", page(BEACH))
        write("index.html", app("One.", BEACH))
        write("scripts/data/kauai_lists.json", '{"pages": {"best/list": {}}}')
        write("sitemap.xml", "<urlset>\n" + "".join(
            f"<url><loc>{S.SITE}/{n.removesuffix('/index')}</loc><lastmod>{'2026-12-20' if n == 'newer' else '2026-12-01'}</lastmod></url>\n"
            for n in ["", *names]) + "</urlset>\n")
        commit("2026-12-01T12:00:00-10:00")
        for n in ("changed", "newer", "best/list", "open/index"):
            write(n + ".html", page(BEACH + " " + MORE))
        write("header.html", page(BEACH, head=f"<style>/* {MORE} */</style>").replace("Beaches", MORE))
        write("brand.html", page("A wide beach. OceanSafe."))
        write("few.html", page(BEACH.replace("beach", "sandy beach")))
        write("index.html", app("Two.", BEACH + " " + MORE))
        commit("2026-12-10T12:00:00-10:00")
        write("changed.html", page(BEACH.replace("beach", "sandy beach") + " " + MORE))     # a word later: the day of the real change stays
        write("late.html", page(BEACH + " " + MORE))
        write("index.html", app(MORE, BEACH + " " + MORE))                         # only the app changed: the day of its text stays
        commit("2026-12-15T23:30:00-10:00")                                        # already the 16th by the clock of the cloud
        write("edited.html", page(BEACH + " " + MORE))

        S.ROOT = root
        today = datetime.datetime.now(S.HST).strftime("%Y-%m-%d")
        want = {"changed": "2026-12-10", "header": "2026-12-01", "brand": "2026-12-01", "few": "2026-12-01", "late": "2026-12-15",
                "newer": "2026-12-20", "best/list": "2026-12-10", "open": "2026-12-10", "edited": today, "": "2026-12-10"}

        def run(*args):
            sys.argv = ["x", *args]
            with contextlib.redirect_stdout(io.StringIO()) as said:
                S.main()
            return said.getvalue()

        def days():
            xml = (root / "sitemap.xml").read_text(encoding="utf-8")
            return dict(re.findall(rf"<loc>{re.escape(S.SITE)}/([^<]*)</loc><lastmod>([^<]*)<", xml))

        before = days()
        assert run("--list").strip().endswith("6 pages are older in the sitemap than their last change") and days() == before, "--list wrote something"
        run()
        assert days() == want, days()
        got = {n: (root / f"{n}.html").read_text(encoding="utf-8") for n in names}
        assert '"dateModified": "2026-12-10"' in got["changed"] and "Updated December 10, 2026" in got["changed"], got["changed"]
        assert "Updated December 15, 2026" in got["late"], "the day is Hawaiʻi's"
        for n in ("header", "brand", "few", "newer", "best/list"):
            assert '"dateModified": "2026-12-01"' in got[n] and "Updated December 1, 2026" in got[n], f"{n}: its own date moved"
        assert run().startswith("0 pages"), "a second run moved a page again"

        short = pathlib.Path(tmp) / "short"
        subprocess.run(["git", "clone", "-q", "--depth", "1", root.as_uri(), str(short)], check=True, capture_output=True)
        S.ROOT = short
        assert run().startswith("0 pages"), "the edge of a short clone counts as a change"

        # The daily job: a clone without history, a page its builders have just written, and the addresses it already means to tell IndexNow.
        root, told = short, pathlib.Path(tmp) / "changed-urls.txt"
        before = days()
        told.write_text(f"{S.SITE}/header\n", encoding="utf-8")
        write("late.html", page(BEACH + " " + MORE.replace("nine to five", "eight to six").replace("fills early on a winter weekend", "is closed all of January 2027 for repaving")))
        assert run("--urls-out", str(told)).startswith("1 pages"), "a page that the job has just written keeps its old day"
        assert days() == {**before, "late": today}, days()
        assert told.read_text(encoding="utf-8").split() == [f"{S.SITE}/header", f"{S.SITE}/late"], told.read_text(encoding="utf-8")
        assert run("--urls-out", str(told)).startswith("0 pages") and len(told.read_text(encoding="utf-8").split()) == 2, "an address stands there twice"
    print("ok: a page gets the day its text changed, and nothing else moves it")


if __name__ == "__main__":
    main()
