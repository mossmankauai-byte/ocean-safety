#!/usr/bin/env python3
"""Bring the hand-written Kauaʻi today pages up to the question set the other islands carry.

The older pages under /today/ were written by hand and are not rebuilt by build_today_pages.py.
This adds only what a page is missing, answered from that beach's published record
(netlify/functions/data/beaches.json): lifeguard, snorkeling, kids, parking, and the
"Where this comes from" list. It never rewrites an answer that is already there.

  python3 scripts/add_kauai_today_questions.py           write
  python3 scripts/add_kauai_today_questions.py --check   exit 1 if a page would change
"""
import html
import json
import pathlib
import re
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "scripts"))
import build_today_pages as T  # noqa: E402

AGENCY = "Kauaʻi Ocean Safety Bureau"
AGENCY_URL = "https://www.kauai.gov/Government/Departments-Agencies/Fire-Department/Ocean-Safety-Bureau"
SRC_CSS = ".src{font-size:13px;color:#33403f;padding-left:18px}.src li{margin-top:6px}"
SRC = ('<section>\n  <h2 class="sh">Where this comes from</h2>\n  <ul class="src">'
       '<li>Wave height, wind, UV and rain: <a href="https://open-meteo.com/" rel="noopener">Open-Meteo</a> marine and forecast models, read for this beach\'s location.</li>'
       f'<li>Lifeguard towers and hours: <a href="{AGENCY_URL}" rel="noopener">{AGENCY}</a> and the State of Hawaiʻi '
       f'<a href="{T.STATE_LIST}" rel="noopener">list of lifeguarded beaches</a>.</li>'
       f'<li>Official surf, wind and flood warnings: <a href="{T.NWS}" rel="noopener">National Weather Service Honolulu</a>.</li>'
       "<li>Hazard notes and parking: Ocean Safe's own beach record, written from county and State ocean safety pages.</li></ul>\n</section>\n")
GUARDED = ("full_time", "seasonal_active")
LD = re.compile(r'(<script type="application/ld\+json">)(.*?)(</script>)', re.S)


def text(s):
    s = T.clean(s)
    for a, b in T.REWORD:
        s = s.replace(a, b)
    return T.end(s)


def missing(b, name, asked):
    """(question, answer) pairs this page does not ask yet. asked: the page's questions, lower case, joined."""
    out = []
    guarded = b.get("lifeguard") in GUARDED
    if "lifeguard" not in asked:
        if guarded and b.get("lifeguard_hours"):
            out.append((f"What are the lifeguard hours at {name}?",
                        f"{text(b['lifeguard_hours'])} Swim near the tower and ask the guards about the day's currents. Hours come from {AGENCY} and can change."))
        elif not guarded:
            out.append((f"Is there a lifeguard at {name}?",
                        f"{name} has no county lifeguard on duty. The State of Hawaiʻi keeps the list of lifeguarded beaches, and {AGENCY} runs the towers on Kauaʻi."))
    if "snorkel" not in asked and "snorkel" in b.get("good_for", []) and not b.get("hazard_only"):
        about = " ".join(x for x in T.SENT.split(T.clean(b.get("tip", ""))) if re.search(r"snorkel|reef|visib|turtle|coral|fish", x, re.I) and not re.search(r"perfect", x, re.I))
        out.append((f"How is snorkeling at {name} today?",
                    f"Visibility at {name} drops when surf, wind or runoff pick up, so read today's wave height and wind at the top of this page first."
                    + (f" {text(about)}" if about else "")))
    if "kids" not in asked and "keiki" not in asked and "famil" not in asked and b.get("kid_friendly") and not b.get("hazard_only") and guarded and b.get("reef"):   # only where a tower and a reef are both on the record
        why = [w for w, ok in (("a county lifeguard tower", guarded), ("reef protection", b.get("reef")), ("a sandy entry", b.get("sandy_entry"))) if ok]
        out.append((f"Is {name} good for kids?",
                    f"Ocean Safe tags {name} for families"
                    + (f" because the record shows {', '.join(why[:-1]) + ' and ' + why[-1] if len(why) > 1 else why[0]}" if why else "")
                    + ". That tag describes the beach, not the day. Conditions change, so read today's numbers above and keep children within arm's reach."))
    if "park at" not in asked and "parking" not in asked and "get to" not in asked and b.get("parking"):
        out.append((f"Where do you park at {name}?", text(b["parking"])))
    return out


def patch(page, b):
    m = re.search(r"<dl>(.*?)</dl>", page, re.S)
    if not m:
        return page
    qs = re.findall(r"<dt>(.*?)</dt>", m.group(1), re.S)
    first = re.match(r"Is it safe to swim at (.+) today\?", html.unescape(qs[0])) if qs else None
    name = first.group(1) if first else b["name"]
    add = missing(b, name, " | ".join(html.unescape(q).lower() for q in qs))
    if add:
        new = "".join(f"<dt>{html.escape(q)}</dt><dd>{html.escape(a)}</dd>" for q, a in add)
        body = m.group(1)
        at = body.rfind("<dt>") if "live map" in html.unescape(qs[-1]).lower() else len(body)   # the live map question stays last
        page = page[:m.start(1)] + body[:at] + new + body[at:] + page[m.end(1):]

        def ld(mm):
            j = json.loads(mm.group(2))
            for node in j.get("@graph", [j]):
                if node.get("@type") == "FAQPage":
                    ents = node["mainEntity"]
                    at = len(ents) - 1 if ents and "live map" in ents[-1]["name"].lower() else len(ents)
                    ents[at:at] = [{"@type": "Question", "name": q, "acceptedAnswer": {"@type": "Answer", "text": a}} for q, a in add]
                    return mm.group(1) + json.dumps(j, ensure_ascii=False) + mm.group(3)
            return mm.group(0)
        page = LD.sub(ld, page)
    if "Where this comes from" not in page and "<!-- today-links -->" in page:
        page = page.replace("<!-- today-links -->", SRC + "\n<!-- today-links -->", 1)
        if ".src{" not in page:
            page = page.replace("</style>", SRC_CSS + "\n</style>", 1)
    return page


def main():
    check = "--check" in sys.argv
    recs = {b["id"]: b for b in json.loads((ROOT / "netlify/functions/data/beaches.json").read_text(encoding="utf-8"))["beaches"] if b["island"] == "kauai"}
    changed = 0
    for bid, b in sorted(recs.items()):
        p = ROOT / "today" / f"{bid}.html"
        if not p.exists():
            continue
        old = p.read_text(encoding="utf-8")
        new = patch(old, b)
        if new != old:
            changed += 1
            print(("would change " if check else "updated ") + p.name)
            if not check:
                p.write_text(new, encoding="utf-8")
    print(f"{changed} pages {'need the question set' if check else 'updated'}")
    return 1 if check and changed else 0


if __name__ == "__main__":
    sys.exit(main())
