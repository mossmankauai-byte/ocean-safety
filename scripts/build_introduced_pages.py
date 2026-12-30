#!/usr/bin/env python3
"""Pages for the introduced plants and animals visitors ask about, the other half of /native-species/.

  /introduced-species/          the list, with the question each page answers
  /introduced-species/<slug>    one species: what it is, where it came from, when, why it matters, what to do

Every fact comes from scripts/data/introduced-species.json, and each entry names the State or federal
page it was read from. Nothing here calls the network, names a paid offer or gives a verdict on a beach.

  python3 scripts/build_introduced_pages.py            write the pages and add them to the sitemap
  python3 scripts/build_introduced_pages.py --check    build in memory and run the house rule check
"""
import json
import pathlib
import sys

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
import build_today_pages as T  # noqa: E402
import build_season_pages as S  # noqa: E402
import build_shore_pages as SH  # noqa: E402
import build_map_pages as M  # noqa: E402

ROOT, SITE, e = T.ROOT, T.SITE, T.e
DATA = ROOT / "scripts/data/introduced-species.json"


def map_links(s):
    return " &middot; ".join(f'<a href="/?island={S.ISLANDS[k]["app"]}">{e(S.ISLANDS[k]["label"])}</a>' for k in s["islands"])


def where(s):
    labs = [S.ISLANDS[k]["label"] for k in s["islands"]]
    return labs[0] if len(labs) == 1 else ", ".join(labs[:-1]) + " and " + labs[-1]


def page(s, peers, style):
    url = f"{SITE}/introduced-species/{s['slug']}"
    name = s["name"] + (f" ({s['hawaiian']})" if s.get("hawaiian") and s["hawaiian"].lower() not in s["name"].lower() else "")
    h1 = s["q"]
    facts = [("What it is", f"{s['kind']}, not native to Hawaiʻi"), ("Where it came from", s["from"]), ("When", s["when"]),
             ("Where you may see it", s.get("seen") or where(s))]
    rows = "".join(f'<div class="row"><span class="rdot rn"></span><span class="rmain"><span class="rnm">{e(k)}</span>'
                   f'<span class="rd">{e(v)}</span></span></div>' for k, v in facts)
    srcs = "".join(f'<li><a href="{e(u)}" rel="noopener">{e(t)}</a></li>' for t, u in s["src"])
    others = "".join(f'<li><a href="/introduced-species/{p["slug"]}">{e(p["q"])}</a></li>' for p in peers if p["slug"] != s["slug"])
    art = ROOT / "culture/life/intro" / f"{s['slug']}.webp"
    pic = (f'<img src="/culture/life/intro/{s["slug"]}.webp" alt="Drawing of the {e(s["name"].lower())}" width="160" height="160" '
           'style="display:block;margin:8px auto 0">' if art.exists() else "")
    body = (f'<h1>{e(h1)}</h1>\n{pic}\n<p class="lede">{e(s["a"])}</p>\n'
            f'<div class="grp"><h2>{e(name)}</h2>{rows}</div>\n'
            f'<div class="grp"><h2>Why it matters</h2><p class="note">{e(s["why"])}</p></div>\n'
            f'<div class="grp"><h2>What to do</h2><p class="note">{e(s["do"])}</p></div>\n')
    qa = [(s["q"], s["a"]), (s["nq"], s.get("na") or f"No. {s['from']}: {s['when'][0].lower() + s['when'][1:]}. {s['why']}"),
          (f"What should I do if I see one?", s["do"])]
    body += SH.faq_block(qa)
    body += (f'<div class="grp"><h2>Where this comes from</h2><ul class="list">{srcs}</ul></div>\n'
             f'<div class="grp"><h2>More questions about plants and animals</h2><ul class="list">{others}'
             '<li><a href="/native-species/">Plants and animals found only in Hawaiʻi</a></li></ul></div>\n')
    title = s["title"]            # the question, short enough for a search result, then the animal
    desc = s["desc"]              # the answer in 160 characters, in the words of `a`
    crumb = f'<a href="/">Home</a> &rsaquo; <a href="/introduced-species/">Introduced species</a> &rsaquo; {e(s["name"])}'
    first = s["islands"][0]
    cta = (f'<a class="cta" href="/?island={S.ISLANDS[first]["app"]}">Open the {e(S.ISLANDS[first]["label"])} map in OceanSafe →'
           '<small>Beaches, trails, native life and today\'s conditions on one map. Free, no signup</small></a>')
    more = f"Open the map: {map_links(s)} &middot; <a href=\"/hawaii-map/\">everything on the map</a>"
    return url, M.shell(title, desc, url, h1, M.graph(h1, url, qa), style, crumb, body, cta, more)


def hub(species, style):
    url = f"{SITE}/introduced-species/"
    h1 = "Introduced animals in Hawaiʻi: what visitors ask"
    answer = ("Many of the animals visitors notice first in Hawaiʻi, from Kauaʻi's chickens to the coquí frog, were brought here by people. "
              "Each page answers one question visitors ask, from State and federal sources.")
    rows = "".join(f'<a class="row" href="/introduced-species/{s["slug"]}"><span class="rdot rn"></span><span class="rmain">'
                   f'<span class="rnm">{e(s["q"])}</span><span class="rd">{e(s["name"])} · {e(s.get("seen") or where(s))}</span></span><span class="rarrow">→</span></a>'
                   for s in species)
    body = f'<h1>{e(h1)}</h1>\n<p class="lede">{e(answer)}</p>\n<div class="grp"><h2>Questions</h2>{rows}</div>\n'
    qa = [("Which animals in Hawaiʻi are not native?",
           "Common ones visitors see include " + ", ".join(s["name"].lower() for s in species[:-1]) + " and " + species[-1]["name"].lower() + ". "
           "Each has its own page here."),
          ("Where can I see plants and animals found only in Hawaiʻi?", f"See the native species list: {SITE}/native-species/ .")]
    body += SH.faq_block(qa)
    title = "Introduced animals in Hawaiʻi: chickens, mongoose and coquí"
    crumb = '<a href="/">Home</a> &rsaquo; Introduced species'
    cta = ('<a class="cta" href="/">Open the OceanSafe map →'
           '<small>Beaches, trails, native life and today\'s conditions on one map. Free, no signup</small></a>')
    more = '<a href="/native-species/">Native species</a> &middot; <a href="/hawaii-map/">everything on the map</a>'
    items = [(s["q"], f"{SITE}/introduced-species/{s['slug']}") for s in species]
    desc = "Animals visitors notice first in Hawaiʻi, from Kauaʻi's chickens to the coquí frog. Each page answers one question, from State and federal sources."
    return url, M.shell(title, desc, url, h1, M.graph(h1, url, qa, items), style, crumb, body, cta, more)


def build():
    species = json.loads(DATA.read_text(encoding="utf-8"))
    style = T.hub_style() + SH.EXTRA_STYLE
    pages, urls = {}, []
    url, h = hub(species, style); pages["introduced-species/index.html"] = h; urls.append(url)
    for s in species:
        url, h = page(s, species, style); pages[f"introduced-species/{s['slug']}.html"] = h; urls.append(url)
    return pages, urls


def main():
    pages, urls = build()
    for p, h in pages.items():
        T.check(p, h)
    if "--check" in sys.argv:
        print(f"check passed: {len(pages)} introduced species pages")
        return
    for p, h in pages.items():
        (ROOT / p).parent.mkdir(parents=True, exist_ok=True)
        (ROOT / p).write_text(h, encoding="utf-8")
    added = T.update_sitemap(urls)
    print(f"built {len(pages)} introduced species pages; {added} new sitemap entries")


if __name__ == "__main__":
    main()
