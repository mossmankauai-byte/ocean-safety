#!/usr/bin/env python3
"""Put "Are there box jellyfish at <beach>?" on the page of every beach that a warning for them named.

Until Dec 28 2026 none of our 154 beach pages said a word on them, Waikīkī's included, where we found 40 warnings since 2018.
The answer is the one of scripts/jellyfish.py: the next days after a full moon, how often a warning was reported there and on
which days, to look for signs and ask the lifeguard, and a link to the calendar of the island with first aid for a sting. A beach
that no report named gets no question: we do not know, and the calendar has all beaches on those sides.

scripts/build_today_pages.py writes it on the pages of Maui and Oʻahu. The pages of Kauaʻi and Hawaiʻi Island are kept by hand,
so this script places it there, above the question on the waves by month. The next days change with the date, so the daily job
runs it. Safe to run again on all four islands: it brings an answer in step on the page and in the page's FAQ data, and takes
the question off a page that has none any more (the park closed).

    python3 scripts/add_jelly_faq.py            # write
    python3 scripts/add_jelly_faq.py --check    # report only, exit 1 if a page would change
"""
import datetime
import html
import pathlib
import sys

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
import add_sunset_faq as A  # noqa: E402
import add_wave_faq as W  # noqa: E402
import jellyfish as J  # noqa: E402

TODAY = datetime.date.fromisoformat(A.T.TODAY)


def put(page, b, island):
    """the page with the question as it should stand"""
    first = A.FIRST.search(page)
    if not first:
        return page
    qa = J.answer(b, html.unescape(first[1]), island, TODAY)      # the name as the page's own first question spells it
    return A.place(page, J.STARTS, qa, (W.STARTS, A.STARTS, A.NEXT), lambda s: J.link(html.escape(s)))


if __name__ == "__main__":
    sys.exit(A.run("--check" not in sys.argv, put, J.STARTS))
