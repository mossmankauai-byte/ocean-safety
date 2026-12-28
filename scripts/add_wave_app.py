#!/usr/bin/env python3
"""Put the months and heights of the waves into the app, and into what ChatGPT and Claude get from us.

Why: until Dec 28 2026 the app answered "Best time of year?" with the State's line for the way a beach faces. For south facing
shores that is "Flat-to-small waves." in winter, and it was said at Kaʻū, Pohoiki and Sandy Beach too, where the waves are as big
in winter as in summer. The beach pages have an answer of their own (scripts/add_wave_faq.py). This puts the same record in

- the table WAVE_MONTHS of index.html, four kilobytes for all beaches. waveYear, right under it, makes the sentences,
- netlify/functions/data/wave_months.json, the sentences themselves, for the facts of one beach in netlify/functions/mcp.mjs.

    python3 scripts/add_wave_app.py            # write
    python3 scripts/add_wave_app.py --check    # report only, exit 1 if a file would change

A new table reaches the visitors of the app only with a new CACHE_VERSION in sw.js.
"""
import json
import pathlib
import re
import sys

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
import add_sunset_faq as A  # noqa: E402
import wave_months as W  # noqa: E402

ROOT = pathlib.Path(__file__).resolve().parent.parent
APP, SAID = ROOT / "index.html", ROOT / "netlify/functions/data/wave_months.json"
TABLE = re.compile(r"^const WAVE_MONTHS=\{.*\};$", re.M)


def beaches():
    """(beach record, the app's name for the island, record of its waves) of every beach whose page has the answer"""
    for _, b, island in A.pages():
        if W.answer(b, b["name"], island):
            yield b, island, W.at(island, b["id"])


def row(r):
    """With a season: first and last of the small months, a typical day, one day in ten, and the same of the big months. Without one: the
    lowest and the highest typical day of a month, one day in ten, and that of the summer behind it where winter and summer differ."""
    if W.has_season(r):
        return [v for run, day, ten in (r["small"], r["big"]) for v in (*run, W.step(day), W.step(ten))]
    winter, summer = (W.step(r[half][1]) for half in ("winter", "summer"))
    return [W.step(min(r["typical"])), W.step(max(r["typical"])), *((winter, summer) if W.bigger_half(r) else (max(winter, summer),))]


def table():
    return "const WAVE_MONTHS={" + ",".join(f"{b['id']}:[{','.join(f'{v:g}' for v in row(r))}]" for b, _, r in beaches()) + "};"


def app(page):
    """index.html with the table as it should stand"""
    if len(TABLE.findall(page)) != 1:
        raise SystemExit("index.html: the line of WAVE_MONTHS is not there once")
    return TABLE.sub(lambda _: table(), page)


def said():
    """what the assistant connector says of each beach, as the text of its file"""
    rows = {b["id"]: W.when(r) + (" OceanSafe flags it as a hazard beach in every month." if W.flagged(b, island) else "") for b, island, r in beaches()}
    return json.dumps({"_why": "Written by scripts/add_wave_app.py from scripts/data/wave_months.json, never by hand.", "source": f"{W.source()} (PacIOOS).",
                       "beaches": rows}, ensure_ascii=False, indent=0) + "\n"


if __name__ == "__main__":
    behind = [(f, new) for f, new in ((APP, app(APP.read_text(encoding="utf-8"))), (SAID, said())) if not f.is_file() or f.read_text(encoding="utf-8") != new]
    for f, new in behind:
        if "--check" not in sys.argv:
            f.write_text(new, encoding="utf-8")
    print(f"{len(behind)} files {'would change' if '--check' in sys.argv else 'written'}: {', '.join(str(f.relative_to(ROOT)) for f, _ in behind) or 'none'}")
    sys.exit(bool(behind) and "--check" in sys.argv)
