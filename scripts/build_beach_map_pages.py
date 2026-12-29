#!/usr/bin/env python3
"""The page around the printable beach map of each island: /kauai/beach-map, /maui/beach-map, /oahu/beach-map and
/big-island/beach-map.

Why: people search for a map of an island's beaches to print, and what comes up are junk pages and one download
behind a form. None of them marks the beaches with a lifeguard.

The sheet itself (beach-map.png, .webp and .pdf beside the page) is drawn from the records by scripts/island_maps.py
and scripts/draw_island_maps.mjs, which also make the picture for link previews (og/pages/<island>/beach-map.png). This
writes the page: the sheet, the PDF to print, the picture to save, the live map, every beach by shore with its
lifeguard hours, what others may do with the sheet, and the questions people ask.

Its text comes from the same records, so a page goes out of date with the drawing. After a change to a beach run
node scripts/draw_island_maps.mjs, then this, then python3 scripts/test_island_maps.py. --check writes nothing and
fails when a page is behind the records.

Usage: python3 scripts/build_beach_map_pages.py [--check]
"""
import datetime
import json
import sys

import build_season_pages as S
import build_shore_pages as SH
import build_today_pages as T
import island_maps as M
import live_map

ROOT, SITE, e = M.ROOT, "https://oceansafety.app", T.e
DRAWN = json.loads((ROOT / "scripts/data/island_maps.json").read_text(encoding="utf-8"))
GIS = "https://files.hawaii.gov/dbedt/op/gis/data/ahupuaa.pdf"
STYLE = (".sheet{display:block;margin:16px 0 8px;border:1px solid var(--border);border-radius:12px;overflow:hidden;background:#fff}"
         ".sheet img{display:block;width:100%;height:auto}"
         # the marks of the sheet, in the list
         f".rdot{{box-sizing:border-box}}.rdot.tower{{background:{M.TEAL}}}.rdot.some{{border:2px solid {M.TEAL};background:linear-gradient(90deg,{M.TEAL} 50%,#fff 50%)}}.rdot.none{{border:2px solid {M.TEAL}}}.rdot.shut{{border:2px solid {M.MUTE}}}"
         f".rnm i{{font-style:normal;color:{M.RED};margin-left:6px}}"
         ".copy{display:block;background:#fff;border:1px solid var(--border);border-radius:10px;padding:11px 13px;margin-top:8px;"
         "font:12.5px/1.5 ui-monospace,Menlo,Consolas,monospace;white-space:pre-wrap;overflow-wrap:anywhere;user-select:all}"
         # who prints the page itself gets the sheet and nothing around it
         "@media print{@page{size:landscape;margin:.2in}body{background:#fff}.wrap{max-width:none;padding:0}"
         ".wrap>:not(.sheet){display:none!important}.sheet{border:0;margin:0}.sheet img{width:auto;max-width:100%;max-height:7.7in;margin:0 auto}}\n")
# the guide on where a phone loses its signal, where an island has one
SIGNAL = {"kauai": "/guide/cell-service-connectivity-kauai", "maui": "/maui/guide/cell-service-connectivity-maui",
          "big-island": "/big-island/guide/cell-service-connectivity-big-island"}


def size(path):
    return f"{round((ROOT / path).stat().st_size / 1024)} KB"


def row(key, b):
    """a beach in the list, with the mark it has on the sheet"""
    guard, say = T.row_hours(SH.lg(b)), SH.hazard(b)
    bad = M.rough(M.BEACHES[b["id"]])
    more = " ".join(x for x in (f"Hazard warning: {say}" if bad and say else "", T.LIST_NOTES.get(b["id"])) if x)
    kind = "shut" if b.get("park_closed") else "some" if M.some_days(M.BEACHES[b["id"]]) else "tower" if T.guarded(b) else "none"
    return (f'<a class="row" href="{S.ISLANDS[key]["page"](b["id"])}"><span class="rdot {kind}"></span><span class="rmain">'
            f'<span class="rnm">{e(S.nm(b))}{"<i>!</i>" if bad else ""}</span>'
            f'<span class="rd">{e(guard + (" · Reef or breakwater in front" if T.sheltered(b) else ""))}</span>'
            + (f'<span class="rd hz">{e(more)}</span>' if more else "") + '</span><span class="rarrow">→</span></a>')


def page(key):
    isl = S.ISLANDS[key]
    app = isl["app"]
    lab = "Big Island" if key == "big-island" else isl["label"]
    of = "the Big Island" if key == "big-island" else lab
    url = f"{SITE}/{key}/beach-map"
    png, webp, pdf = (f"/{key}/beach-map.{x}" for x in ("png", "webp", "pdf"))
    made = DRAWN[f"map-{app}"]["made"]
    sides = SH.SIDES[key]
    beaches = sorted((b for b in S.beaches_for(key) if b["id"] in M.BEACHES),
                     key=lambda b: (list(sides).index(b["r"]), bool(b.get("warning_only")), bool(b.get("park_closed")), not T.guarded(b), S.nm(b)))
    guarded = [b for b in beaches if T.guarded(b) and not b.get("park_closed")]
    some = [b for b in guarded if M.some_days(M.BEACHES[b["id"]])]
    shut = [b for b in beaches if b.get("park_closed")]
    rough = [b for b in beaches if M.rough(M.BEACHES[b["id"]])]
    n, g = len(beaches), len(guarded)

    lists = ""
    for side, (name, slug) in sides.items():
        rows = [row(key, b) for b in beaches if b["r"] == side]
        lists += f'<div class="grp"><h2>{e(name.split(",")[0])}: {len(rows)} beaches</h2>{"".join(rows)}</div>\n'

    alt = (f"Map of {of} with {n} beaches by shore. {g} are marked as having a lifeguard tower: {SH.names(guarded)}. "
           + (f"{len(some)} of the towers are marked as not always staffed. " if some else "") +
           "A code on the sheet opens the live map with today's surf.")
    qa = [(f"Is there a map of {lab} beaches to print?",
           f"Yes, this one. The PDF is one page in letter size. It shows {n} beaches by shore and marks the {g} that have a lifeguard tower: "
           f"{SITE}{pdf} . It is free and needs no sign up."),
          (f"Which {lab} beaches have a lifeguard?",
           f"{g} of the {n} on this map have a lifeguard tower: {SH.names(guarded)}. "
           + (f"{len(some)} of the towers are not always staffed: {SH.names(some)}. " if some else "") + "The hours are in the list on this page."
           + "".join(f" The park at {S.nm(b)} is closed until further notice ({SH.P.shut_words(b)})." for b in shut)
           + "".join(f" {S.nm(b)}: {T.TOWER_SHUT[b['id']]}" for b in beaches if b["id"] in T.TOWER_SHUT)),
          ("What does the red ! on the map mean?",
           f"OceanSafe's records name strong currents, hard shorebreak or a rough way in at {len(rough)} of these beaches: {SH.names(rough)}. "
           "It is not a list of every danger. Any beach can turn rough, so check the day's surf and alerts before you get in."),
          ("How old is the map?",
           f"The day stands at the bottom of the sheet. This one is from {made}. We draw it again when a beach, a lifeguard tower or a "
           "closure on it changes, so print a fresh one before a trip."),
          ("Does it work without a phone signal?",
           "The printed sheet does. The live map needs a signal for today's surf, alerts and closures, so look at it before you drive off."),
          SH.map_qa(key, f"{lab} beaches")]

    go = [(f"Beach closures today, {lab}", f"/hawaii/beach-closures-{key}"),
          ("High surf warning today: which shores", "/hawaii/high-surf-warning-today"),
          (f"{lab} beaches with lifeguards, with their hours", f"/{key}/best/{key}-beaches-with-lifeguards")]
    if key in SIGNAL:
        go.append((f"Where a phone loses its signal on {of}", SIGNAL[key]))
    go += [(f"{'Big Island' if k == 'big-island' else S.ISLANDS[k]['label']} beach map to print", f"/{k}/beach-map") for k in SH.SIDES if k != key]
    copy = (f'<a href="{url}"><img src="{SITE}{webp}" width="1584" height="1224" style="max-width:100%;height:auto" '
            f'alt="{lab} beach map with lifeguard towers, by OceanSafe"></a>')

    body = f"""<h1>{e(lab)} beach map, free to print</h1>
<p class="lede">This map of {e(of)} fits on one sheet: {n} beaches by shore, {g} of them with a lifeguard tower. It marks where currents, shorebreak or the way in are rough, and the code on it opens the live map with today's surf.</p>
<p class="upd">Updated {SH.human(datetime.date.fromisoformat(T.TODAY))}</p>
<a class="sheet" href="{png}"><img src="{webp}" width="1584" height="1224" alt="{e(alt)}"></a>
<p class="note">Tap the map to open it large. A filled dot is a lifeguard tower, {"a half filled one is a tower that is not always staffed, " if some else ""}an open one is a beach without. A red ! means strong currents, hard shorebreak or a rough way in.{" A gray ring is a park that is closed." if shut else ""} The list below has the same marks.</p>
<a class="cta" href="{pdf}?v={DRAWN[f"map-{app}"]["stamp"][:8]}">Print the {e(lab)} beach map (PDF)<small>One page, letter size, landscape. On A4 paper choose fit to page</small></a>
<p class="note">Or <a href="{png}" download="{key}-beach-map.png">save it as a picture</a> (PNG, {size(png[1:])}) to have it on your phone. Made {made}.</p><!--/beach-map-->
{lists}<div class="grp" id="use"><h2>Print it, hand it out, put it on your site</h2>
<p class="note">Print as many as you like and give them away: to guests in a rental, at a front desk, in a classroom. Please leave the sheet as it is, so that the code and the day it was made stay on it.</p>
<p class="note">On a website, use this. It shows the map and links here, so that your readers find the newest one:</p>
<code class="copy">{e(copy)}</code></div>
<div class="grp"><h2>Before you drive off</h2><ul class="list">{"".join(f'<li><a href="{h}">{e(t)}</a></li>' for t, h in go if live(h))}</ul></div>
{SH.faq_block(qa)}
<div class="grp"><h2>Where this comes from</h2><ul class="list">
<li>Coastline: the <a href="{GIS}" rel="noopener">Ahupuaʻa layer</a> of the Hawaiʻi Statewide GIS Program.</li>
<li>Lifeguard towers and hours: the State of Hawaiʻi <a href="{T.STATE_LIST}" rel="noopener">list of lifeguarded beaches</a> and the county.</li>
<li>Where a beach is, and what its red ! stands for: OceanSafe's own beach records. Each beach's page says what is behind it.</li>
</ul></div>"""

    title = f"{lab} Beach Map: {n} Beaches, Free Printable PDF | OceanSafe"
    plain = {"kauai": " (Kauai)", "oahu": " (Oahu)", "big-island": " (Hawaiʻi Island)"}.get(key, "")
    desc = f"A free map of {n} {lab}{plain} beaches on one page to print: the {g} with a lifeguard tower, where currents are strong, and a code for today's surf."
    crumb = "Beach map to print"
    ld = json.loads(SH.ld_for(f"{lab} beach map", url, isl["label"], beaches, qa, key, crumb))
    ld["@graph"][0].update({"primaryImageOfPage": {"@id": f"{url}#sheet"}, "hasPart": {"@id": f"{url}#pdf"}})
    who = {"@type": "Organization", "name": "OceanSafe", "url": SITE + "/"}
    ld["@graph"][1:1] = [
        {"@type": "ImageObject", "@id": f"{url}#sheet", "name": f"{lab} beach map", "description": alt, "contentUrl": SITE + png,
         "thumbnailUrl": SITE + webp, "encodingFormat": "image/png", "width": M.W * 2, "height": M.H * 2, "creator": who, "creditText": "OceanSafe",
         "copyrightNotice": "OceanSafe", "license": f"{url}#use", "acquireLicensePage": f"{url}#use"},
        {"@type": "DigitalDocument", "@id": f"{url}#pdf", "name": f"{lab} beach map to print", "url": SITE + pdf, "encodingFormat": "application/pdf",
         "isAccessibleForFree": True, "creator": who, "license": f"{url}#use"}]
    out = SH.shell(key, title, desc, url, f"{lab} beach map, free to print", json.dumps(ld, ensure_ascii=False),
                   T.hub_style() + SH.EXTRA_STYLE + STYLE, crumb, body)
    return out.replace(f"{SITE}/icons/og-image.png", f"{SITE}/og/pages/{key}/beach-map.png")


def live(href):
    """a page of ours that is there, or one of the four this script writes"""
    return href.endswith("/beach-map") or (ROOT / (href.strip("/") + ".html")).exists()


def pictures(write):
    """The sheets in the list of pictures for search engines. True when it had to change."""
    p = ROOT / "sitemap-images.xml"
    text = p.read_text(encoding="utf-8")
    add = "".join(f"  <url>\n    <loc>{SITE}/{k}/beach-map</loc>\n    <image:image>\n      <image:loc>{SITE}/{k}/beach-map.png</image:loc>\n    </image:image>\n  </url>\n"
                  for k in SH.SIDES if f"<loc>{SITE}/{k}/beach-map</loc>" not in text)
    if add and write:
        p.write_text(text.replace("</urlset>", add + "</urlset>"), encoding="utf-8")
    return bool(add)


def main():
    check, behind = "--check" in sys.argv, []
    for key in SH.SIDES:
        path = ROOT / key / "beach-map.html"
        new = live_map.put(page(key), f"{key}/beach-map.html")
        T.check(path, new)
        if not check:
            print(f"{key}/beach-map.html", "written" if T.write_page(path, new) else "as it was")
        elif not path.exists() or T.DATE_RE.sub("", path.read_text(encoding="utf-8")) != T.DATE_RE.sub("", new):
            behind.append(f"{key}/beach-map.html")
    if pictures(not check) and check:
        behind.append("sitemap-images.xml")
    if check:
        if behind:
            sys.exit(f"behind the records: {', '.join(behind)}. Run python3 scripts/build_beach_map_pages.py")
        print("the four beach map pages say what the records say")
    else:
        print(T.update_sitemap([f"{SITE}/{k}/beach-map" for k in SH.SIDES]), "new in the sitemap")


if __name__ == "__main__":
    main()
