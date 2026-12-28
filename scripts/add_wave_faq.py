#!/usr/bin/env python3
"""Put "When are the waves smallest and biggest at <beach>?" on every beach page.

Why: people ask which month to come for small waves, and until Dec 28 2026 83 of our 154 beach pages tied no season to the
waves at all. The answer is the one of scripts/wave_months.py: the months, the height on a typical day and the height that one
day in ten goes over, half a mile out, from the years since August 2019 of the University of Hawaiʻi's wave model.

scripts/build_today_pages.py writes it on the pages of Maui and Oʻahu. The pages of Kauaʻi and Hawaiʻi Island are kept by hand,
so this script places it there, above the question on the sunset or the one on the live map. Safe to run again on all four
islands: it brings an answer in step on the page and in the page's FAQ data, and takes the question off a page that has none
any more (the park closed, or the model has no water for the beach).

    python3 scripts/add_wave_faq.py            # write
    python3 scripts/add_wave_faq.py --check    # report only, exit 1 if a page would change
"""
import html
import pathlib
import sys

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
import add_sunset_faq as A  # noqa: E402
import wave_months as W  # noqa: E402

STARTS = "When are the waves smallest and biggest at "


def put(page, b, island):
    """the page with the question as it should stand"""
    first = A.FIRST.search(page)
    if not first:
        return page
    qa = W.answer(b, html.unescape(first[1]), island)      # the name as the page's own first question spells it
    return A.place(page, STARTS, qa, (A.STARTS, A.NEXT), lambda s: W.link(html.escape(s)))


if __name__ == "__main__":
    sys.exit(A.run("--check" not in sys.argv, put, STARTS))
