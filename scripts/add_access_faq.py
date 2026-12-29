#!/usr/bin/env python3
"""Put "Can you get on the sand with a wheelchair at <beach>?" on the page of every beach where an agency lists a chair or a mat.

The answer is the one of scripts/beach_access.py. Works like add_wave_faq.py: safe to run again, on all four islands.

    python3 scripts/add_access_faq.py            # write
    python3 scripts/add_access_faq.py --check    # report only, exit 1 if a page would change
"""
import html
import pathlib
import sys

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
import add_sunset_faq as A  # noqa: E402
import beach_access as W  # noqa: E402

STARTS = A.ACCESS


def put(page, b, island):
    """the page with the question as it should stand"""
    first = A.FIRST.search(page)
    if not first:
        return page
    return A.place(page, STARTS, W.answer(b, html.unescape(first[1]), island), lambda s: W.link(html.escape(s)))


if __name__ == "__main__":
    sys.exit(A.run("--check" not in sys.argv, put, STARTS))
