#!/usr/bin/env python3
"""Japanese and Hindi beach pages: the English beach word grid in two more languages.

    python3 scripts/build_lang_pages.py            # write pages, hubs, sitemap entries
    python3 scripts/build_lang_pages.py --check    # build in memory and run the house rule checks only

One page per beach in netlify/functions/data/beaches.json (all four islands), at
/ja/<island>/<id> and /hi/<island>/<id>, plus a hub for each language (/ja/ and /hi/beaches).
Text comes from the beach record. Its Japanese and Hindi come from the app dictionaries
(data/i18n-ja.js, data/i18n-hi.js) and, for text the app does not show, from
scripts/data/lang-beach-text.json. A field with no translation is left off the page.

No readings are written into these pages: each one sends the visitor to the live map in their
language (/?lang=ja&island=..&beach=..) for today's waves, wind, rain and tide. Nothing here
calls a beach safe, and the copy carries no dash characters.
"""
import datetime
import html
import json
import pathlib
import re
import subprocess
import sys

from title_fit import fit, pick

ROOT = pathlib.Path(__file__).resolve().parent.parent
SITE = "https://oceansafety.app"
# Today in Hawaiʻi. The machines that build these pages keep UTC, where it is already tomorrow after 2 PM Hawaiʻi time.
TODAY = datetime.datetime.now(datetime.timezone(datetime.timedelta(hours=-10))).date().isoformat()
FOLDER = {"kauai": "kauai", "maui": "maui", "oahu": "oahu", "hawaii": "big-island"}
ISLAND_ORDER = ["kauai", "oahu", "maui", "hawaii"]
ENGLISH_PAGE = re.compile(r"^https://oceansafety\.app/(?:(maui|oahu|big-island)/)?today/[a-z0-9_-]+$")

L = {
    "ja": {
        "html_lang": "ja", "font": "'Noto Sans JP','DM Sans',system-ui,sans-serif",
        "islands": {"kauai": "カウアイ島", "maui": "マウイ島", "oahu": "オアフ島", "hawaii": "ハワイ島"},
        "title": "{name}（{island}）遊泳・シュノーケル情報：ライフガード、危険、駐車場 | OceanSafe",
        "desc": "{island}{side}の{name}。ライフガード：{lg}。注意すべき危険、駐車場、向いていること、地元のヒント。今日の波・風・潮はOceanSafeの地図で日本語で見られます。無料、登録不要。",
        "lg": {"full_time": "毎日ライフガードあり", "seasonal_active": "ライフガード不在の日あり", "none": "ライフガードなし"},
        "shut": "公園は当面のあいだ閉鎖中（{by}の{on}付の告知）", "by": {"County of Kauaʻi": "カウアイ郡"},
        "acts": {"swim": "遊泳", "snorkel": "シュノーケル", "surf": "サーフィン", "walk": "散歩", "photography": "写真", "tidepools": "潮だまり",
                 "bodyboard": "ボディボード", "kayak": "カヤック", "sup": "SUP", "fishing": "釣り"},
        "cta": "今日の波・風・潮を地図で見る",
        "cta_sub": "OceanSafeの地図が日本語で開きます。無料、登録不要。",
        "h_lg": "ライフガード", "h_hz": "注意すべきこと", "h_good": "向いていること", "h_kid": "子ども連れ",
        "h_park": "駐車場", "h_tip": "地元のヒント", "h_faq": "よくある質問", "h_more": "ほかのビーチ",
        "kid_yes": "子ども連れに向いた場所として挙げています。それでも水の中では常に子どもから目を離さないでください。",
        "kid_no": "子ども連れに向いた場所としては挙げていません。",
        "q_today": "{name}で今日泳げますか？",
        "a_today": "OceanSafeはビーチを安全かどうか判定しません。今日の波の高さ、風、雨、潮はOceanSafeの地図で確認できます。{lg}。迷ったら海に入らないでください。",
        "q_lg": "{name}にライフガードはいますか？",
        "q_park": "{name}の駐車場はどこですか？",
        "q_kid": "{name}は子ども連れに向いていますか？",
        "q_snorkel": "{name}でシュノーケルはできますか？",
        "a_snorkel": "シュノーケルに向いた場所として挙げています。波のない穏やかなときだけ、岸の近くで、決して一人では行かないでください。",
        "q_rip": "{name}に離岸流はありますか？",
        "a_rip": "OceanSafeの地図に、この近くの離岸流やリーフの水路が載っています。流れにつかまったら逆らって泳がず、浮いて手を振り、助けを呼んでください。",
        "note": "OceanSafeは記録と観測値をお伝えするもので、安全の判定ではありません。海の状態は時間ごとに変わります。ライフガードの近くで泳ぎ、迷ったら海に入らないでください。",
        "en_link": "English",
        "hub_title": "ハワイのビーチ情報：ライフガード、危険、駐車場（カウアイ・オアフ・マウイ・ハワイ島） | OceanSafe",
        "hub_desc": "ハワイ4島{n}か所のビーチを日本語で。ライフガードの有無と時間、注意すべき危険、駐車場、向いていること。今日の波・風・潮はOceanSafeの地図で。無料、登録不要。",
        "hub_h1": "ハワイのビーチ情報",
        "hub_lead": "カウアイ島、オアフ島、マウイ島、ハワイ島の{n}か所のビーチについて、ライフガード、注意すべき危険、駐車場をまとめました。今日の海の状態は地図で確認できます。",
        "hub_cta": "OceanSafeの地図を日本語で開く",
        "crumb_home": "ハワイのビーチ",
        "sep": "・", "list_sep": "、",
        "ld_lang": "ja",
    },
    "hi": {
        "html_lang": "hi", "font": "'Noto Sans Devanagari','DM Sans',system-ui,sans-serif",
        "islands": {"kauai": "काउआʻई", "maui": "माउई", "oahu": "ओʻआहू", "hawaii": "हवाई द्वीप (बिग आइलैंड)"},
        "title": "{name}, {island}: तैराकी, लाइफ़गार्ड, ख़तरे और पार्किंग | OceanSafe",
        "desc": "{island} के {side} में {name}। लाइफ़गार्ड: {lg}। किन ख़तरों का ध्यान रखें, पार्किंग, किसके लिए अच्छा है और स्थानीय सुझाव। आज की लहरें, हवा और ज्वार OceanSafe मानचित्र पर हिंदी में देखें। मुफ़्त, बिना लॉगिन।",
        "desc_short": ["{island} के {side} में {name}। लाइफ़गार्ड: {lg}। ख़तरे, पार्किंग और स्थानीय सुझाव। आज की लहरें, हवा और ज्वार OceanSafe मानचित्र पर।",
                       "{island} के {side} में {name}। लाइफ़गार्ड: {lg}। ख़तरे, पार्किंग और स्थानीय सुझाव। मानचित्र पर आज की लहरें।",
                       "{island} के {side} में {name}। लाइफ़गार्ड: {lg}। ख़तरे, पार्किंग और स्थानीय सुझाव।", "{name}, {island}। लाइफ़गार्ड: {lg}। ख़तरे, पार्किंग और स्थानीय सुझाव।"],
        "lg": {"full_time": "रोज़ लाइफ़गार्ड", "seasonal_active": "लाइफ़गार्ड हमेशा नहीं", "none": "लाइफ़गार्ड नहीं"},
        "shut": "अगली सूचना तक पार्क बंद है ({by} की {on} की सूचना)", "by": {"County of Kauaʻi": "काउआʻई काउंटी"},
        "acts": {"swim": "तैराकी", "snorkel": "स्नॉर्कल", "surf": "सर्फ़िंग", "walk": "सैर", "photography": "फ़ोटो", "tidepools": "टाइडपूल",
                 "bodyboard": "बॉडीबोर्ड", "kayak": "कयाक", "sup": "SUP", "fishing": "मछली पकड़ना"},
        "cta": "आज की लहरें, हवा और ज्वार मानचित्र पर देखें",
        "cta_sub": "OceanSafe मानचित्र हिंदी में खुलेगा। मुफ़्त, बिना लॉगिन।",
        "h_lg": "लाइफ़गार्ड", "h_hz": "किन बातों का ध्यान रखें", "h_good": "किसके लिए अच्छा", "h_kid": "बच्चों के साथ",
        "h_park": "पार्किंग", "h_tip": "स्थानीय सुझाव", "h_faq": "अक्सर पूछे जाने वाले सवाल", "h_more": "और बीच",
        "kid_yes": "हम इसे बच्चों के साथ जाने लायक जगहों में गिनते हैं। फिर भी पानी में बच्चों पर हर समय नज़र रखें।",
        "kid_no": "हम इसे बच्चों के साथ जाने लायक जगहों में नहीं गिनते।",
        "q_today": "क्या आज {name} में तैर सकते हैं?",
        "a_today": "OceanSafe किसी बीच को सुरक्षित या असुरक्षित घोषित नहीं करता। आज की लहरों की ऊँचाई, हवा, बारिश और ज्वार OceanSafe मानचित्र पर देखें। {lg}। संदेह हो तो पानी में न जाएँ।",
        "q_lg": "क्या {name} में लाइफ़गार्ड है?",
        "q_park": "{name} में पार्किंग कहाँ है?",
        "q_kid": "क्या {name} बच्चों के साथ जाने लायक है?",
        "q_snorkel": "क्या {name} में स्नॉर्कल कर सकते हैं?",
        "a_snorkel": "हम इसे स्नॉर्कल की जगहों में गिनते हैं। केवल शांत पानी में, किनारे के पास, और कभी अकेले नहीं।",
        "q_rip": "क्या {name} में रिप करंट हैं?",
        "a_rip": "OceanSafe मानचित्र पर इस जगह के पास के रिप करंट और रीफ़ चैनल दिखाए गए हैं। धारा में फँसें तो उसके ख़िलाफ़ न तैरें, पानी पर टिके रहें, हाथ हिलाएँ और मदद के लिए पुकारें।",
        "note": "OceanSafe रिकॉर्ड और रीडिंग बताता है, सुरक्षा का फ़ैसला नहीं। हालात हर घंटे बदलते हैं। लाइफ़गार्ड के पास तैरें, और संदेह हो तो पानी से दूर रहें।",
        "en_link": "English",
        "hub_title": "हवाई के बीच: चार द्वीपों के लाइफ़गार्ड, ख़तरे और पार्किंग",
        "hub_desc": "हवाई के चार द्वीपों के {n} बीच हिंदी में: लाइफ़गार्ड और उनका समय, किन ख़तरों का ध्यान रखें, पार्किंग। आज की लहरें OceanSafe मानचित्र पर। मुफ़्त, बिना लॉगिन।",
        "hub_h1": "हवाई के बीच",
        "hub_lead": "काउआʻई, ओʻआहू, माउई और हवाई द्वीप के {n} बीचों के लिए लाइफ़गार्ड, ख़तरे और पार्किंग की जानकारी। आज के हालात मानचित्र पर देखें।",
        "hub_cta": "OceanSafe मानचित्र हिंदी में खोलें",
        "crumb_home": "हवाई के बीच",
        "sep": " · ", "list_sep": ", ",
        "ld_lang": "hi",
    },
}
HUB_PATH = {"ja": "/ja/", "hi": "/hi/beaches"}
HUB_FILE = {"ja": ROOT / "ja" / "index.html", "hi": ROOT / "hi" / "beaches.html"}


def load_dicts():
    js = ("global.window={};require(process.argv[1]+'/data/i18n-ja.js');require(process.argv[1]+'/data/i18n-hi.js');"
          "process.stdout.write(JSON.stringify(window.I18N))")
    d = json.loads(subprocess.check_output(["node", "-e", js, str(ROOT)]))
    extra = json.loads((ROOT / "scripts" / "data" / "lang-beach-text.json").read_text(encoding="utf-8"))
    # The words of this file come first: it was written for the pages, in the house spelling. Until December 28, 2026 most of its texts
    # differed from the app's by a long dash and so never met the app's own translation of the same line.
    for k, v in extra.items():
        for lang in ("ja", "hi"):
            d[lang][k] = v[lang]
    return d


def esc(s):
    return html.escape(s or "", quote=True)


HI_MONTHS = ["जनवरी", "फ़रवरी", "मार्च", "अप्रैल", "मई", "जून", "जुलाई", "अगस्त", "सितंबर", "अक्टूबर", "नवंबर", "दिसंबर"]


def shut_line(b, lang):
    """The line that stands where the lifeguard line would be while the agency that runs the park has it closed
    (park_closed on the record: by, on, url). None for an open park."""
    p = b.get("park_closed")
    if not p:
        return None
    day = datetime.date.fromisoformat(p["on"])
    on = f"{day.year}年{day.month}月{day.day}日" if lang == "ja" else f"{day.day} {HI_MONTHS[day.month - 1]} {day.year}"
    return L[lang]["shut"].format(by=L[lang]["by"].get(p["by"], p["by"]), on=on)


def map_link(b, lang):
    return f"{SITE}/?lang={lang}&island={b['island']}&beach={b['id']}"


def page_url(b, lang):
    return f"{SITE}/{lang}/{FOLDER[b['island']]}/{b['id']}"


def english_url(b):
    return b["page"] if ENGLISH_PAGE.match(b.get("page", "")) else None


CSS = """:root{--ocean:#0b485b;--gold:#e2a332;--cream:#fdf2d6;--ink:#1c1c1c;--mute:#5b6470;--border:#e5dcc4}
*{box-sizing:border-box;margin:0;padding:0}
body{font-family:FONT;color:var(--ink);background:var(--cream);line-height:1.75;-webkit-font-smoothing:antialiased}
a{color:var(--ocean)}
.wrap{max-width:680px;margin:0 auto;padding:0 18px 64px}
header.top{display:flex;align-items:center;justify-content:space-between;gap:9px;padding:16px 0 10px}
header.top a.brand{display:flex;align-items:center;gap:9px;text-decoration:none;color:var(--ocean);font-weight:700}
.logo{width:30px;height:30px;border-radius:8px;background:var(--ocean);display:flex;align-items:center;justify-content:center}
.langs{font-size:13px;display:flex;gap:10px}
.crumb{font-size:12.5px;color:var(--mute);margin:6px 0 10px}
h1{font-family:'Fraunces',Georgia,serif;font-size:28px;line-height:1.3;color:var(--ocean);margin:4px 0 6px}
.sub{color:var(--mute);font-size:14.5px;margin-bottom:14px}
.cta{display:block;background:var(--ocean);color:#fff;text-decoration:none;border-radius:14px;padding:14px 16px;margin:14px 0 6px;font-weight:700;text-align:center}
.cta small{display:block;font-weight:500;opacity:.85;font-size:12.5px;margin-top:2px}
section{background:#fff;border:1px solid var(--border);border-radius:14px;padding:14px 16px;margin:12px 0}
h2{font-size:16px;color:var(--ocean);margin-bottom:6px}
.warn{border-left:4px solid var(--gold)}
.chips{display:flex;flex-wrap:wrap;gap:6px}
.chip{background:var(--cream);border:1px solid var(--border);border-radius:999px;padding:3px 10px;font-size:13.5px}
details{border-top:1px solid var(--border);padding:9px 0}
details:first-of-type{border-top:0}
summary{cursor:pointer;font-weight:600}
details p{margin-top:6px}
.note{font-size:13px;color:var(--mute);margin-top:18px}
ul.list{list-style:none}
ul.list li{padding:5px 0;border-top:1px solid var(--border)}
ul.list li:first-child{border-top:0}
ul.list small{color:var(--mute)}
h3{font-size:14px;color:var(--mute);margin:12px 0 4px}"""

LOGO = '<img class="logo" src="/icons/logo-128.webp" width="42" height="42" alt="">'


def shell(lang, title, desc, url, alts, ld, body):
    t = L[lang]
    alt = "".join(f'<link rel="alternate" hreflang="{h}" href="{u}">\n' for h, u in alts)
    langs = " ".join(f'<a href="{u}" hreflang="{h}">{"日本語" if h == "ja" else "हिन्दी" if h == "hi" else "English"}</a>'
                     for h, u in alts if h in ("ja", "hi", "en") and h != lang)
    return f"""<!DOCTYPE html>
<html lang="{t['html_lang']}">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<meta name="theme-color" content="#0b485b">
<title>{esc(title)}</title>
<meta name="description" content="{esc(desc)}">
<link rel="canonical" href="{url}">
{alt}<link rel="icon" type="image/png" sizes="32x32" href="/icons/favicon-32.png">
<link rel="apple-touch-icon" href="/icons/apple-touch-icon.png">
<meta property="og:type" content="article">
<meta property="og:title" content="{esc(title)}">
<meta property="og:description" content="{esc(desc)}">
<meta property="og:url" content="{url}">
<meta property="og:image" content="{SITE}/icons/og-image.png">
<meta property="og:locale" content="{'ja_JP' if lang == 'ja' else 'hi_IN'}">
<meta property="og:site_name" content="OceanSafe">
<script type="application/ld+json">{json.dumps(ld, ensure_ascii=False)}</script>
<style>
{CSS.replace('FONT', t['font'])}
</style>
<script src="/ph.js" defer></script>
<script src="/assets/page-alert-{lang}.js" defer></script>
<link rel="stylesheet" href="/assets/brand.css">
</head>
<body>
<div class="wrap">
<header class="top"><a class="brand" href="{SITE}{HUB_PATH[lang]}">{LOGO}<span>OceanSafe</span></a><nav class="langs">{langs}</nav></header>
{body}
<p class="note">{esc(t['note'])}</p>
</div>
</body>
</html>
"""


def tower(b, lang, d):
    """(the short label, the whole line) for the lifeguard of a beach. A record that says not to count on a lifeguard is given in its own
    words: "No lifeguard" in front of them would claim more than we know (Chun's Reef, White Plains)."""
    t, hours = L[lang], d.get(b.get("lifeguard_hours") or "")
    if hours and b["lifeguard_hours"].startswith("Do not count on a lifeguard"):
        stop = "。" if lang == "ja" else "।"
        return hours.split(stop)[0], hours.rstrip(stop)
    label = t["lg"].get(b["lifeguard"], t["lg"]["none"])
    return label, label + (f"（{hours}）" if lang == "ja" and hours else f" ({hours})" if hours else "")


def beach_page(b, lang, D, others):
    t, d = L[lang], D[lang]
    tr = lambda s: d.get(s) if s else None  # noqa: E731
    name = tr(b["name"]) or b["name"]
    island = t["islands"][b["island"]]
    side = tr(b["side"]) or b["side"]
    shut = shut_line(b, lang)
    lg, lg_line = (shut, shut) if shut else tower(b, lang, d)
    hz = [x for x in (tr(b.get("hazard")), tr(b.get("caution"))) if x]      # a hazard and a closure notice can both stand
    parking, tip = tr(b.get("parking")), tr(b.get("tip"))
    acts = [] if shut else [t["acts"][a] for a in b.get("good_for", []) if a in t["acts"]]
    url, en = page_url(b, lang), english_url(b)
    alts = [("ja", page_url(b, "ja")), ("hi", page_url(b, "hi"))] + ([("en", en), ("x-default", en)] if en else [("x-default", page_url(b, "ja"))])
    line = t["title"]
    if b.get("hazard_only") or "swim" not in b.get("good_for", []):   # no "swimming" in the title of a place that is not for it
        line = line.replace("तैराकी, ", "")
    title = fit(line.format(name=name, island=island))
    desc = pick(*(x.format(name=name, island=island, side=side, lg=lg) for x in [t["desc"], *t.get("desc_short", [])]))
    mp = map_link(b, lang)

    qa = [(t["q_today"].format(name=name), t["a_today"].format(lg=lg_line))]
    qa.append((t["q_lg"].format(name=name), lg_line + ("。" if lang == "ja" else "।")))
    if parking: qa.append((t["q_park"].format(name=name), parking))
    # a closed park is not offered for children or for snorkeling: those lines and questions are left off
    if not shut: qa.append((t["q_kid"].format(name=name), t["kid_yes"] if b.get("kid_friendly") else t["kid_no"]))
    if "snorkel" in b.get("good_for", []) and not shut: qa.append((t["q_snorkel"].format(name=name), t["a_snorkel"]))
    qa.append((t["q_rip"].format(name=name), t["a_rip"]))

    parts = [f'<p class="crumb"><a href="{SITE}{HUB_PATH[lang]}">{esc(t["crumb_home"])}</a>{esc(t["sep"])}{esc(island)}</p>',
             f"<h1>{esc(name)}</h1>", f'<p class="sub">{esc(island)}{esc(t["sep"])}{esc(side)}</p>',
             f'<a class="cta" href="{mp}">{esc(t["cta"])}<small>{esc(t["cta_sub"])}</small></a>']
    if hz: parts.append(f'<section class="warn"><h2>{esc(t["h_hz"])}</h2>' + "".join(f"<p>{esc(x)}</p>" for x in hz) + "</section>")
    parts.append(f'<section><h2>{esc(t["h_lg"])}</h2><p>{esc(lg_line)}</p></section>')
    if acts: parts.append(f'<section><h2>{esc(t["h_good"])}</h2><div class="chips">' + "".join(f'<span class="chip">{esc(a)}</span>' for a in acts) + "</div></section>")
    if not shut: parts.append(f'<section><h2>{esc(t["h_kid"])}</h2><p>{esc(t["kid_yes"] if b.get("kid_friendly") else t["kid_no"])}</p></section>')
    if parking: parts.append(f'<section><h2>{esc(t["h_park"])}</h2><p>{esc(parking)}</p></section>')
    if tip: parts.append(f'<section><h2>{esc(t["h_tip"])}</h2><p>{esc(tip)}</p></section>')
    parts.append(f'<section><h2>{esc(t["h_faq"])}</h2>' + "".join(f"<details><summary>{esc(q)}</summary><p>{esc(a)}</p></details>" for q, a in qa) + "</section>")
    if others:
        parts.append(f'<section><h2>{esc(t["h_more"])}</h2><ul class="list">' + "".join(
            f'<li><a href="{page_url(o, lang)}">{esc(d.get(o["name"]) or o["name"])}</a></li>' for o in others) + "</ul></section>")
    if en: parts.append(f'<p class="note"><a href="{en}" hreflang="en">{t["en_link"]}</a></p>')

    ld = {"@context": "https://schema.org", "@graph": [
        {"@type": "WebPage", "name": title.split(" | ")[0], "url": url, "inLanguage": t["ld_lang"],
         "isPartOf": {"@type": "WebSite", "name": "OceanSafe", "url": SITE},
         "about": {"@type": "Beach", "name": name, "alternateName": b["name"],
                   "geo": {"@type": "GeoCoordinates", "latitude": b["lat"], "longitude": b["lon"]},
                   "hasMap": mp, "containedInPlace": {"@type": "Place", "name": island}}},
        {"@type": "FAQPage", "inLanguage": t["ld_lang"], "mainEntity": [
            {"@type": "Question", "name": q, "acceptedAnswer": {"@type": "Answer", "text": a}} for q, a in qa]},
        {"@type": "BreadcrumbList", "itemListElement": [
            {"@type": "ListItem", "position": 1, "name": t["crumb_home"], "item": SITE + HUB_PATH[lang]},
            {"@type": "ListItem", "position": 2, "name": name, "item": url}]}]}
    return url, shell(lang, title, desc, url, alts, ld, "\n".join(parts))


def hub_page(lang, beaches, D):
    t, d = L[lang], D[lang]
    n = len(beaches)
    url = SITE + HUB_PATH[lang]
    other = "hi" if lang == "ja" else "ja"
    alts = [(lang, url), (other, SITE + HUB_PATH[other]), ("en", SITE + "/"), ("x-default", SITE + "/")]   # the home page names both in turn
    parts = [f"<h1>{esc(t['hub_h1'])}</h1>", f'<p class="sub">{esc(t["hub_lead"].format(n=n))}</p>',
             f'<a class="cta" href="{SITE}/?lang={lang}">{esc(t["hub_cta"])}<small>{esc(t["cta_sub"])}</small></a>']
    if lang == "ja" and (ROOT / "scripts" / "data" / "guide_content_ja.json").exists():
        parts.append(f'<section><h2>旅行ガイド</h2><p><a href="{SITE}/ja/guide/">予約、シュノーケルの注意点、初めての島：日本語の旅行ガイド</a></p></section>')
    items = []
    for isl in ISLAND_ORDER:
        rows = [b for b in beaches if b["island"] == isl]
        sides = []
        for b in rows:
            if b["side"] not in sides: sides.append(b["side"])
        block = [f'<section><h2>{esc(t["islands"][isl])}</h2>']
        for s in sides:
            block.append(f"<h3>{esc(d.get(s) or s)}</h3><ul class=\"list\">")
            for b in [x for x in rows if x["side"] == s]:
                nm = d.get(b["name"]) or b["name"]
                label = d.get("Park closed") if b.get("park_closed") else None
                block.append(f'<li><a href="{page_url(b, lang)}">{esc(nm)}</a> <small>{esc(label or tower(b, lang, d)[0])}</small></li>')
                items.append((nm, page_url(b, lang)))
            block.append("</ul>")
        block.append("</section>")
        parts.append("".join(block))
    ld = {"@context": "https://schema.org", "@graph": [
        {"@type": "CollectionPage", "name": t["hub_h1"], "url": url, "inLanguage": t["ld_lang"],
         "isPartOf": {"@type": "WebSite", "name": "OceanSafe", "url": SITE}},
        {"@type": "ItemList", "itemListElement": [{"@type": "ListItem", "position": i + 1, "name": nm, "url": u} for i, (nm, u) in enumerate(items)]}]}
    return url, shell(lang, t["hub_title"], t["hub_desc"].format(n=n), url, alts, ld, "\n".join(parts))


def check(pages):
    bad = []
    for url, h in pages:
        text = re.sub(r"<[^>]+>", " ", re.sub(r"<script.*?</script>|<style.*?</style>", " ", h, flags=re.S))
        if re.search("[\u2013\u2014]", h): bad.append((url, "dash character"))
        if re.search(r"\bsafe\b", text, re.I): bad.append((url, "the word safe"))
        if "utm_source" in h: bad.append((url, "utm_source"))
        if "?lang=" not in h: bad.append((url, "no map link"))
    return bad


def build():
    D = load_dicts()
    beaches = json.loads((ROOT / "netlify" / "functions" / "data" / "beaches.json").read_text(encoding="utf-8"))["beaches"]
    beaches.sort(key=lambda b: (ISLAND_ORDER.index(b["island"]), b["side"], b["name"]))
    out = []
    for lang in ("ja", "hi"):
        for b in beaches:
            near = sorted((x for x in beaches if x["island"] == b["island"] and x["id"] != b["id"]),
                          key=lambda x: (x["lat"] - b["lat"]) ** 2 + (x["lon"] - b["lon"]) ** 2)[:5]
            url, h = beach_page(b, lang, D, near)
            out.append((ROOT / lang / FOLDER[b["island"]] / f"{b['id']}.html", url, h))
        url, h = hub_page(lang, beaches, D)
        out.append((HUB_FILE[lang], url, h))
    return out


ALT_MARK = re.compile(r'\n?<link rel="alternate" hreflang="(?:ja|hi|en|x-default)"[^>]*>(?:<!-- lang -->)?')


def english_alternates(beaches):
    """Add hreflang links (en, ja, hi) to each English beach page's head so the pairs are reciprocal."""
    n = 0
    for b in beaches:
        en = english_url(b)
        if not en: continue
        f = ROOT / (en[len(SITE) + 1:] + ".html")
        if not f.exists(): continue
        h = f.read_text(encoding="utf-8")
        if '<link rel="canonical"' not in h: continue
        tags = "".join(f'\n<link rel="alternate" hreflang="{l}" href="{u}"><!-- lang -->'
                       for l, u in (("en", en), ("ja", page_url(b, "ja")), ("hi", page_url(b, "hi")), ("x-default", en)))
        new = ALT_MARK.sub("", h)
        new = re.sub(r'(<link rel="canonical"[^>]*>)', lambda m: m.group(1) + tags, new, count=1)
        if new != h:
            f.write_text(new, encoding="utf-8"); n += 1
    return n


def update_sitemap(urls):
    p = ROOT / "sitemap.xml"
    text = p.read_text(encoding="utf-8")
    add = "".join(f"  <url>\n    <loc>{u}</loc>\n    <lastmod>{TODAY}</lastmod>\n  </url>\n" for u in urls if f"<loc>{u}</loc>" not in text)
    if add: p.write_text(text.replace("</urlset>", add + "</urlset>"), encoding="utf-8")
    return add.count("<url>")


def main():
    pages = build()
    bad = check([(u, h) for _, u, h in pages])
    for u, why in bad: print(f"FAIL {u}: {why}")
    if bad: sys.exit(1)
    if "--check" in sys.argv:
        print(f"ok: {len(pages)} pages pass"); return
    for f, _, h in pages:
        f.parent.mkdir(parents=True, exist_ok=True)
        f.write_text(h, encoding="utf-8")
    added = update_sitemap([u for _, u, _ in pages])
    beaches = json.loads((ROOT / "netlify" / "functions" / "data" / "beaches.json").read_text(encoding="utf-8"))["beaches"]
    alt = english_alternates(beaches)
    print(f"built {len(pages)} pages; {added} new sitemap entries; hreflang added to {alt} English pages")


if __name__ == "__main__":
    main()
