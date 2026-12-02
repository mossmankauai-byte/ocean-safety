import re, html
from common import page

VID = "3TTB6K6AN4Y"
SRT = "/mnt/project-files/youtube-shorts/long-1/long1.srt"

CHAPTERS = [
    (0, "The 7 checks", "Seven things to check before you swim, and a question to hold: which activity is most common in visitor drownings?"),
    (35, "Rip currents", "A rip pulls you out, not under. Swim along the shoreline out of the pull, then angle back in. If you cannot, float, face shore and wave for help. The calm gap with no breaking waves is often the rip."),
    (79, "Shorebreak", "Waves that break right on the sand can drive you into it, injuring head, neck and spine in knee deep water. Never dive in head first, duck under, and never turn your back on the ocean."),
    (119, "Lifeguards", "Not every beach has one. The State's first rule is to swim at a lifeguarded beach, and lifeguards are the best source on today's hazards. Ask them where to get in."),
    (141, "Surf seasons", "Winter, November through April, brings big surf to many north and west shores. Summer, May through October, brings larger swell to south shores. Check today's surf, not last summer's photo."),
    (168, "Brown water", "Heavy rain washes runoff and germs into the ocean. When the water is brown, turn around, and watch for State Department of Health advisories."),
    (200, "Box jellyfish", "They come to south and west shores about 8 to 10 days after a full moon. For a sting: vinegar, pluck the tentacle off without rubbing, then heat, not ice. Trouble breathing or chest pain, call 911."),
    (236, "Snorkeling", "Calm water does not mean low risk. Know the warning signs, stay where you can touch the bottom, and swim with a buddy and an agreed signal."),
    (290, "How to check conditions today", "OceanSafe shows today's surf, wind, tide and rain for your beach, lifeguard staffing, rip channels, brown water and jellyfish days. It never tells you a beach is safe: ask the lifeguard."),
    (323, "Recap", "The seven checks again: the gap in the waves, the waterline, the lifeguard, the season, the water color, the moon, and your buddy."),
]


def srt_lines():
    out = []
    for blk in open(SRT, encoding="utf-8").read().strip().split("\n\n"):
        l = blk.split("\n")
        m = re.match(r"(\d+):(\d+):(\d+),(\d+)", l[1])
        out.append((int(m[1]) * 3600 + int(m[2]) * 60 + int(m[3]), " ".join(l[2:]).strip()))
    return out


def ts(s):
    return f"{s // 60}:{s % 60:02d}"


def build():
    lines = srt_lines()
    starts = [c[0] for c in CHAPTERS] + [10 ** 9]
    chap_html, trans_html = [], []
    for i, (s, name, summ) in enumerate(CHAPTERS):
        chap_html.append(
            f'<li><button class="chap" data-t="{s}"><span class="t">{ts(s)}</span><span><b>{html.escape(name)}</b>'
            f'<span class="s">{html.escape(summ)}</span></span></button></li>')
        words = " ".join(x for t, x in lines if s <= t < starts[i + 1])
        words = re.sub(r"\s+", " ", words).strip()
        trans_html.append(f'<h3><button class="tlink" data-t="{s}">{ts(s)}</button> {html.escape(name)}</h3><p>{html.escape(words)}</p>')
    body = f"""
<p class="lede">A 5 minute 47 second guide to the seven things to check before you swim in Hawaiʻi. Every tip comes from a named public source. Tap a chapter to jump to it.</p>

<div class="vid"><iframe id="yt" src="https://www.youtube-nocookie.com/embed/{VID}?rel=0&amp;modestbranding=1" title="Hawaiʻi ocean safety: 7 things to check before you swim" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture" allowfullscreen loading="lazy" referrerpolicy="strict-origin-when-cross-origin"></iframe></div>
<p style="font-size:14px;color:var(--mute);margin-top:6px">Also on <a href="https://youtu.be/{VID}" rel="noopener">YouTube</a>. Scenes are illustrations, not a forecast.</p>

<h2 id="chapters">Chapters</h2>
<ol class="chaps">{''.join(chap_html)}</ol>

<h2 id="checks">The seven checks</h2>
<div class="grid">
<div class="tile"><b>1. The gap in the waves</b><p>Find the rip before you find your towel spot.</p></div>
<div class="tile"><b>2. The waterline</b><p>Watch where waves break for a full minute before you walk in.</p></div>
<div class="tile"><b>3. The lifeguard</b><p>Ask: where should I get in today?</p></div>
<div class="tile"><b>4. The season</b><p>Look at today's surf for that shore, not the photo.</p></div>
<div class="tile"><b>5. The water color</b><p>Brown water near a stream mouth: turn around.</p></div>
<div class="tile"><b>6. The moon</b><p>Count the days since the full moon for box jellyfish.</p></div>
<div class="tile"><b>7. Your buddy</b><p>Before you snorkel, pick a buddy and agree on a signal.</p></div>
</div>

<h2 id="app">Check them in the app</h2>
<p>OceanSafe puts the checks for your beach on one screen: today's surf, wind, tide and rain for that shore, whether there is a lifeguard, and known rip channels, brown water and jellyfish days. It is free and needs no sign in. <a href="/">Open OceanSafe</a> or see <a href="/how-it-works">how the ratings are worked out</a>.</p>

<h2 id="transcript">Transcript</h2>
<div class="card trans">{''.join(trans_html)}</div>

<h2 id="sources">Sources</h2>
<ul>
<li>NOAA National Weather Service, rip current safety: <a href="https://www.weather.gov/safety/ripcurrent" rel="noopener">weather.gov/safety/ripcurrent</a></li>
<li>Hawaiʻi Ocean Safety, State of Hawaiʻi: <a href="https://hioceansafety.com" rel="noopener">hioceansafety.com</a></li>
<li>Hawaiʻi Department of Health, visitor ocean drownings 2019 to 2023</li>
<li>Hawaiʻi Department of Health, Clean Water Branch, brown water advisories: <a href="https://eha-cloud.doh.hawaii.gov/cwb" rel="noopener">eha-cloud.doh.hawaii.gov/cwb</a></li>
<li>University of Hawaiʻi at Mānoa, box jellyfish sting research (2016, 2017, 2022)</li>
<li>Hawaiʻi Snorkel Safety Study (preliminary)</li>
</ul>
<p style="font-size:14px;color:var(--mute)">Conditions change quickly. Always check with lifeguards. Stock footage: Pexels. Island outlines: Natural Earth.</p>
"""
    head = """<style>
.vid{position:relative;aspect-ratio:16/9;background:#0b485b;border-radius:16px;overflow:hidden;margin-top:16px;box-shadow:0 10px 28px rgba(11,72,91,.18)}
.vid iframe{position:absolute;inset:0;width:100%;height:100%;border:0}
.chaps{list-style:none;padding:0;margin:10px 0;display:grid;gap:8px}
.chaps li{margin:0}
.chap{display:flex;gap:12px;align-items:flex-start;width:100%;text-align:left;background:#fff;border:1px solid var(--line);border-radius:12px;padding:11px 12px;font:inherit;color:inherit;cursor:pointer;min-height:44px}
.chap:hover,.chap:focus-visible{border-color:var(--teal);outline:none;box-shadow:0 0 0 3px rgba(226,163,50,.35)}
.chap .t{flex:none;font-weight:700;color:var(--cream);background:var(--teal);border-radius:8px;padding:2px 8px;font-size:13px;font-variant-numeric:tabular-nums}
.chap b{display:block;color:var(--teal);font-size:15.5px}
.chap .s{display:block;font-size:14.5px;color:#33474d;margin-top:2px}
.trans h3{font-size:16px;margin:16px 0 4px;display:flex;align-items:center;gap:8px}
.trans h3:first-child{margin-top:0}
.trans p{font-size:15px}
.tlink{font:inherit;font-family:'DM Sans',system-ui,sans-serif;font-size:12.5px;font-weight:700;color:var(--teal);background:var(--cream);border:1px solid var(--line);border-radius:7px;padding:2px 7px;cursor:pointer}
</style>
<script type="application/ld+json">""" + VIDEO_LD + """</script>"""
    tail = """<script>
(function(){var f=document.getElementById('yt');
function go(t){f.src='https://www.youtube-nocookie.com/embed/""" + VID + """?rel=0&modestbranding=1&autoplay=1&start='+t;f.scrollIntoView({behavior:'smooth',block:'center'});}
document.addEventListener('click',function(e){var b=e.target.closest('[data-t]');if(b){go(+b.getAttribute('data-t'));}});})();
</script>"""
    return page("watch", "Hawaiʻi ocean safety video: 7 things to check before you swim",
                "Watch OceanSafe's 6 minute guide to rip currents, shorebreak, lifeguards, surf seasons, brown water, box jellyfish and snorkeling, with chapters and a full transcript.",
                body + tail, h1="Hawaiʻi ocean safety: 7 things to check before you swim", eyebrow="Video guide", extra_head=head)


import json
VIDEO_LD = json.dumps({
    "@context": "https://schema.org", "@type": "VideoObject",
    "name": "Hawaiʻi ocean safety: 7 things to check before you swim",
    "description": "The 7 things to check before you swim in Hawaiʻi, from rip currents and shorebreak to brown water, box jellyfish and snorkeling. Every tip is from a named public source.",
    "thumbnailUrl": [f"https://i.ytimg.com/vi/{VID}/hqdefault.jpg"],
    "uploadDate": "2026-11-27T23:30:00-10:00", "duration": "PT5M47S",
    "contentUrl": f"https://www.youtube.com/watch?v={VID}",
    "embedUrl": f"https://www.youtube-nocookie.com/embed/{VID}",
    "publisher": {"@type": "Organization", "name": "OceanSafe", "url": "https://oceansafety.app/"},
    "hasPart": [{"@type": "Clip", "name": n, "startOffset": s, "endOffset": (CHAPTERS[i + 1][0] if i + 1 < len(CHAPTERS) else 347),
                 "url": f"https://www.youtube.com/watch?v={VID}&t={s}"} for i, (s, n, _) in enumerate(CHAPTERS)],
}, ensure_ascii=False)

HTML = build()
