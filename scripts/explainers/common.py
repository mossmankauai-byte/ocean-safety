"""Shared head, nav and footer for the five OceanSafe explainer pages."""
import html as _h

SITE = "https://oceansafety.app"
MERMAID = "https://cdn.jsdelivr.net/npm/mermaid@11.4.1/dist/mermaid.min.js"
KATEX_CSS = "https://cdn.jsdelivr.net/npm/katex@0.16.11/dist/katex.min.css"
KATEX_JS = "https://cdn.jsdelivr.net/npm/katex@0.16.11/dist/katex.min.js"
KATEX_AUTO = "https://cdn.jsdelivr.net/npm/katex@0.16.11/dist/contrib/auto-render.min.js"

NAV = [
    ("how-it-works", "How it works"),
    ("watch", "Video"),
    ("how-payments-work", "Payments"),
    ("kiosk-and-ai", "Kiosks and AI"),
    ("system-overview", "Overview"),
]

CSS = r"""
:root{--teal:#0b485b;--teal2:#0f5f75;--cream:#fdf2d6;--gold:#e2a332;--ink:#10262d;--mute:#5b6b70;--line:#e4dccb;--card:#fffdf7;
--good:#16a34a;--goodbg:#dcfce7;--warn:#b45309;--warnbg:#fef3c7;--stop:#b91c1c;--stopbg:#fee2e2}
*{box-sizing:border-box;margin:0;padding:0}
html{-webkit-text-size-adjust:100%}
body{font-family:'DM Sans',system-ui,sans-serif;color:var(--ink);background:var(--cream);line-height:1.6;-webkit-font-smoothing:antialiased}
a{color:var(--teal)}
.wrap{max-width:860px;margin:0 auto;padding:0 16px 72px}
header.top{display:flex;align-items:center;gap:10px;padding:16px 0 8px}
header.top a.home{display:flex;align-items:center;gap:10px;text-decoration:none;color:var(--teal);font-weight:700}
.logo{width:32px;height:32px;border-radius:9px;background:var(--teal);display:flex;align-items:center;justify-content:center;flex:none}
.brand{font-size:15px}.brand small{display:block;font-size:10.5px;font-weight:600;color:var(--mute);letter-spacing:.05em;text-transform:uppercase}
nav.ex{display:flex;gap:6px;flex-wrap:wrap;padding:6px 0 14px;border-bottom:1px solid var(--line)}
nav.ex a{font-size:13px;font-weight:600;text-decoration:none;color:var(--teal);background:#fff;border:1px solid var(--line);border-radius:999px;padding:6px 12px}
nav.ex a[aria-current=page]{background:var(--teal);color:var(--cream);border-color:var(--teal)}
h1,h2,h3{font-family:'Fraunces',Georgia,serif;color:var(--teal);letter-spacing:-.01em;line-height:1.18}
h1{font-size:34px;margin:22px 0 10px}
h2{font-size:24px;margin:40px 0 10px;scroll-margin-top:12px}
h3{font-size:18px;margin:22px 0 6px}
p,li{font-size:16px;color:#22363c}
p+p{margin-top:10px}
.lede{font-size:18px;color:#22363c;max-width:680px}
ul,ol{padding-left:22px;margin:8px 0}
li{margin-bottom:6px}
.eyebrow{display:inline-block;font-size:12px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:var(--teal);background:#fff;border:1px solid var(--line);border-radius:999px;padding:4px 10px;margin-top:18px}
.card{background:var(--card);border:1px solid var(--line);border-radius:16px;padding:18px;margin:14px 0;box-shadow:0 6px 18px rgba(11,72,91,.06)}
.chart{background:#fff;border:1px solid var(--line);border-radius:16px;padding:14px 10px;margin:14px 0;overflow-x:auto}
.chart .mermaid{text-align:center;min-height:60px;margin:0;white-space:normal;font-family:inherit}
.chart .node.src .nodeLabel,.chart .node.src span,.chart .node.src p{color:#fdf2d6!important}
.chart foreignObject{overflow:visible}
.chart .mermaid p{margin:0}
.chart .hint{display:none;font-size:12.5px;color:var(--mute);text-align:right;padding:0 6px 4px}
.chart.wide .hint{display:block}
.chart figcaption{font-size:14px;color:var(--mute);padding:8px 8px 2px;border-top:1px solid var(--line);margin-top:8px}
.formula{background:#fff;border:1px solid var(--line);border-left:4px solid var(--gold);border-radius:12px;padding:12px 14px;margin:12px 0;overflow-x:auto}
.formula .plain{font-size:14.5px;color:var(--mute);margin-top:6px}
.formula .katex-display{margin:.4em 0}
table{width:100%;border-collapse:collapse;font-size:14.5px;margin:10px 0;background:#fff;border-radius:12px;overflow:hidden}
th,td{padding:9px 10px;text-align:left;border-bottom:1px solid var(--line);vertical-align:top}
th{background:var(--teal);color:var(--cream);font-weight:600;font-size:13px;letter-spacing:.02em}
.tscroll{overflow-x:auto;border:1px solid var(--line);border-radius:12px;margin:10px 0}
.tscroll table{margin:0}
code{font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:.9em;background:#f4ecd8;border-radius:5px;padding:1px 5px}
.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:12px;margin:14px 0}
.tile{background:#fff;border:1px solid var(--line);border-radius:14px;padding:14px}
.tile b{display:block;color:var(--teal);font-size:15px;margin-bottom:4px}
.tile p{font-size:14.5px}
.tile a.more{display:inline-block;margin-top:8px;font-weight:600;font-size:14px}
.pill{display:inline-block;font-size:12px;font-weight:700;border-radius:999px;padding:2px 9px;vertical-align:middle}
.pill.live{background:var(--goodbg);color:#166534}
.pill.draft{background:var(--warnbg);color:#92400e}
.pill.notyet{background:#eef2f3;color:#475569}
.note{background:var(--warnbg);border:1px solid #fcd34d;border-radius:12px;padding:12px 14px;margin:14px 0;font-size:15px}
.legend{display:flex;flex-wrap:wrap;gap:8px;margin:8px 0 4px;font-size:13px}
.legend span{display:inline-flex;align-items:center;gap:6px}
.legend i{display:inline-block;width:14px;height:14px;border-radius:4px;border:1.5px solid}
.k-src{background:#0b485b;border-color:#0b485b}.k-step{background:#fff;border-color:#0b485b}.k-check{background:#fdf2d6;border-color:#e2a332}
.k-good{background:#dcfce7;border-color:#16a34a}.k-warn{background:#fef3c7;border-color:#d97706}.k-stop{background:#fee2e2;border-color:#b91c1c}
.toc{columns:2;column-gap:24px;font-size:15px;padding-left:20px}
@media(max-width:560px){.toc{columns:1}h1{font-size:28px}h2{font-size:21px}.lede{font-size:16.5px}}
.steps{margin:18px 0;display:flex;flex-direction:column;gap:16px}
.step{display:grid;grid-template-columns:1fr 1fr;gap:18px;align-items:center;background:#fff;border:1px solid var(--line);border-radius:18px;padding:18px;box-shadow:0 6px 18px rgba(11,72,91,.06)}
.step.tall{grid-template-columns:1.4fr 1fr}
.step-head{display:flex;align-items:center;gap:10px;margin-bottom:6px}
.step-n{flex:none;width:34px;height:34px;border-radius:50%;background:var(--gold);color:var(--teal);font:700 17px/34px 'Fraunces',Georgia,serif;text-align:center}
.step h3{margin:0;font-size:20px}
.step p{font-size:15.5px}
.step-pic{margin:0}
.step-pic img,.step-pic svg{display:block;width:100%;height:auto;border-radius:12px;border:1px solid var(--line)}
.step.tall .step-pic img{max-width:250px;margin:0 auto}
.step-pic figcaption{font-size:12.5px;color:var(--mute);margin-top:5px;text-align:center}
.trio{display:grid;grid-template-columns:repeat(3,1fr);gap:10px;margin-top:12px}
.trio figure{margin:0;background:var(--cream);border-radius:12px;overflow:hidden;border:1px solid var(--line)}
.trio img{display:block;width:100%;aspect-ratio:2/1;object-fit:cover;background:#0d3a49}
.trio img.fit{object-fit:contain}
.trio figcaption{padding:8px 10px;font-size:13.5px;line-height:1.45;color:#22363c}
.trio b{display:block;color:var(--teal);font-size:14.5px}
.step.wide{grid-template-columns:1fr}
.chips{display:flex;flex-direction:column;gap:8px;margin:12px 0}
.chip{display:flex;align-items:center;gap:10px;border-radius:12px;padding:9px 12px;font-size:14.5px;border:1.5px solid}
.chip i{flex:none;width:14px;height:14px;border-radius:50%}
.chip b{font-family:'Fraunces',Georgia,serif;font-size:15.5px}
.chip.g{background:var(--goodbg);border-color:#86efac}.chip.g i{background:#16a34a}
.chip.y{background:var(--warnbg);border-color:#fcd34d}.chip.y i{background:#d97706}
.chip.r{background:#f1f5f9;border-color:#cbd5e1}.chip.r i{background:#64748b}
.strip{display:flex;align-items:stretch;gap:0;margin:16px 0;overflow:visible}
.strip .card2{flex:1 1 0;min-width:0;background:#fff;border:1px solid var(--line);border-radius:16px;padding:14px 12px;text-align:center;box-shadow:0 6px 18px rgba(11,72,91,.06)}
.strip .ico{width:52px;height:52px;border-radius:14px;margin:0 auto 8px;display:flex;align-items:center;justify-content:center;background:var(--cream);color:var(--teal)}
.strip .ico svg{width:28px;height:28px}
.strip .card2.money .ico{background:#fff4dc;color:#a16207}
.strip .card2.you .ico{background:var(--teal);color:var(--cream)}
.strip b{display:block;font-family:'Fraunces',Georgia,serif;color:var(--teal);font-size:16px;line-height:1.25;margin-bottom:4px}
.strip span.t{display:block;font-size:13.5px;line-height:1.45;color:#3b4d52}
.strip .arr{flex:none;width:26px;display:flex;align-items:center;justify-content:center;color:var(--gold)}
.strip .arr svg{width:20px;height:20px}
.strip-cap{font-size:14px;color:var(--mute);margin:-6px 0 14px}
.photo{margin:16px 0}.photo img{display:block;width:100%;height:auto;border-radius:16px;border:1px solid var(--line)}
.photo figcaption{font-size:13px;color:var(--mute);margin-top:6px}
details.math{margin:36px 0 0;background:#fff;border:1px solid var(--line);border-radius:16px;padding:4px 18px}
details.math>summary{cursor:pointer;font:700 19px 'Fraunces',Georgia,serif;color:var(--teal);padding:14px 0;list-style-position:outside}
details.math[open]>summary{border-bottom:1px solid var(--line);margin-bottom:6px}
details.math h2{font-size:21px;margin-top:28px}
.ask{background:var(--teal);color:var(--cream);border-radius:16px;padding:16px 18px;margin:18px 0;display:flex;gap:12px;align-items:flex-start}
.ask svg{flex:none;width:26px;height:26px;margin-top:2px}
.ask p{color:var(--cream);font-size:15.5px}
.ask b{color:#fff}
@media(max-width:700px){.step,.step.tall{grid-template-columns:1fr}.step-pic{order:2}.trio{grid-template-columns:1fr}
.strip{flex-direction:column}.strip .card2{display:grid;grid-template-columns:52px 1fr;gap:4px 12px;text-align:left;align-items:center}
.strip .ico{margin:0;grid-row:span 2}.strip .arr{width:auto;height:24px}.strip .arr svg{transform:rotate(90deg)}}
footer{margin-top:44px;padding-top:16px;border-top:1px solid var(--line);font-size:13px;color:var(--mute)}
footer a{color:var(--mute)}
"""

LOGO = ('<span class="logo"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#fdf2d6" '
        'stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M2 9c2.5-2 4.5-2 7 0s4.5 2 7 0 4.5-2 6 0"/>'
        '<path d="M2 15c2.5-2 4.5-2 7 0s4.5 2 7 0 4.5-2 6 0"/></svg></span>')

MERMAID_INIT = r"""<script src="%s"></script>
<script>
mermaid.initialize({startOnLoad:false,securityLevel:'strict',theme:'base',
 themeVariables:{fontFamily:'DM Sans, system-ui, sans-serif',fontSize:'15px',primaryColor:'#ffffff',primaryBorderColor:'#0b485b',
 primaryTextColor:'#10262d',lineColor:'#0b485b',secondaryColor:'#fdf2d6',tertiaryColor:'#fffdf7',edgeLabelBackground:'#ffffff',
 actorBkg:'#0b485b',actorBorder:'#0b485b',actorTextColor:'#fdf2d6',actorLineColor:'#9fb3b8',signalColor:'#0b485b',signalTextColor:'#10262d',
 noteBkgColor:'#fdf2d6',noteBorderColor:'#e2a332',noteTextColor:'#10262d',activationBkgColor:'#fdf2d6',activationBorderColor:'#e2a332',labelBoxBkgColor:'#fdf2d6',labelBoxBorderColor:'#e2a332'},
 sequence:{useMaxWidth:true,wrap:true,width:96,actorMargin:24,boxMargin:6,messageMargin:30,noteMargin:8,messageFontSize:14,actorFontSize:13,noteFontSize:13},
 flowchart:{curve:'basis',htmlLabels:true,useMaxWidth:true,padding:16,nodeSpacing:28,rankSpacing:38}});
Promise.all(['400 15px "DM Sans"','600 15px "DM Sans"','400 14px "DM Sans"','400 13px "DM Sans"'].map(function(f){return document.fonts.load(f)})).then(function(){return document.fonts.ready}).then(function(){mermaid.run()});
</script>""" % MERMAID

KATEX_INIT = r"""<link rel="stylesheet" href="%s">
<script defer src="%s"></script>
<script defer src="%s" onload="renderMathInElement(document.body,{delimiters:[{left:'$$',right:'$$',display:true},{left:'\\(',right:'\\)',display:false}],throwOnError:false})"></script>""" % (KATEX_CSS, KATEX_JS, KATEX_AUTO)

# Mermaid class definitions shared by every chart
CLASSES = """
classDef src fill:#0b485b,stroke:#0b485b,color:#fdf2d6
classDef step fill:#ffffff,stroke:#0b485b,color:#10262d
classDef check fill:#fdf2d6,stroke:#e2a332,color:#10262d,stroke-width:2px
classDef good fill:#dcfce7,stroke:#16a34a,color:#14532d
classDef warn fill:#fef3c7,stroke:#d97706,color:#78350f
classDef stop fill:#fee2e2,stroke:#b91c1c,color:#7f1d1d
classDef money fill:#fff7e6,stroke:#e2a332,color:#10262d,stroke-width:2px
"""

LEGEND = ('<div class="legend"><span><i class="k-src"></i>Source or system</span><span><i class="k-step"></i>Step</span>'
          '<span><i class="k-check"></i>Check</span><span><i class="k-good"></i>Calmer result</span>'
          '<span><i class="k-warn"></i>Caution</span><span><i class="k-stop"></i>Held back</span></div>')


def chart(code, caption, legend=False):
    body = code.strip() + ("\n" + CLASSES if code.strip().startswith("flowchart") else "")
    return (f'<figure class="chart">{LEGEND if legend else ""}<div class="hint">Swipe sideways to see the whole chart</div><pre class="mermaid">\n{_h.escape(body)}\n</pre>'
            f'<figcaption>{caption}</figcaption></figure>')


def formula(tex, plain):
    return f'<div class="formula">$${tex}$$<p class="plain">{plain}</p></div>'


def page(slug, title, desc, body, *, h1, eyebrow, noindex=False, mermaid=False, katex=False, extra_head="", modified="2026-12-02"):
    canon = f"{SITE}/{slug}"
    nav = "".join(
        f'<a href="/{s}"{" aria-current=page" if s == slug else ""}>{label}</a>' for s, label in NAV)
    robots = '<meta name="robots" content="noindex">\n' if noindex else ""
    return f"""<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<meta name="theme-color" content="#0b485b">
<title>{_h.escape(title)}</title>
<meta name="description" content="{_h.escape(desc)}">
{robots}<link rel="canonical" href="{canon}">
<link rel="icon" type="image/png" sizes="32x32" href="/icons/favicon-32.png">
<link rel="apple-touch-icon" href="/icons/apple-touch-icon.png">
<meta property="og:type" content="article">
<meta property="og:title" content="{_h.escape(title)}">
<meta property="og:description" content="{_h.escape(desc)}">
<meta property="og:url" content="{canon}">
<meta property="og:image" content="{SITE}/icons/og-image.png">
<meta property="og:site_name" content="OceanSafe">
<meta property="article:modified_time" content="{modified}">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;600;700&family=Fraunces:opsz,wght@9..144,600;9..144,700&display=swap" rel="stylesheet">
{KATEX_INIT if katex else ""}
{extra_head}
<style>{CSS}</style>
</head>
<body>
<div class="wrap">
<header class="top"><a class="home" href="/">{LOGO}<span class="brand">OceanSafe<small>Hawaiʻi ocean safety guide</small></span></a></header>
<nav class="ex" aria-label="How OceanSafe works">{nav}</nav>
<span class="eyebrow">{eyebrow}</span>
<h1>{h1}</h1>
{body}
<footer>OceanSafe is a free Hawaiʻi ocean safety guide for Kauaʻi, Maui, Oʻahu and Hawaiʻi Island. It reads public data and scores it; it never certifies a beach as safe. Lifeguards and the National Weather Service are the authority on any day. Updated {modified}. <a href="/about">About</a> · <a href="/privacy">Privacy</a> · <a href="/today/how-we-score">How we score beaches</a></footer>
</div>
{MERMAID_INIT if mermaid else ""}
<script>(function(){{function f(){{document.querySelectorAll('.chart').forEach(function(c){{c.classList.toggle('wide',c.scrollWidth>c.clientWidth+2)}})}}addEventListener('load',f);addEventListener('resize',f);}})();</script>
</body>
</html>
"""


_I = {
 "phone": '<rect x="7" y="2" width="10" height="20" rx="2.5"/><path d="M11 18h2"/>',
 "map": '<path d="M12 21s-6-5.3-6-11a6 6 0 0 1 12 0c0 5.7-6 11-6 11z"/><circle cx="12" cy="10" r="2.2"/>',
 "waves": '<path d="M2 8c2.5-2 4.5-2 7 0s4.5 2 7 0 4.5-2 6 0"/><path d="M2 14c2.5-2 4.5-2 7 0s4.5 2 7 0 4.5-2 6 0"/><path d="M2 20c2.5-2 4.5-2 7 0s4.5 2 7 0 4.5-2 6 0"/>',
 "check": '<circle cx="12" cy="12" r="9"/><path d="M8 12.5l2.6 2.6L16 9.5"/>',
 "sun": '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
 "ticket": '<path d="M3 8a2 2 0 0 0 2-2h14a2 2 0 0 0 2 2v8a2 2 0 0 0-2 2H5a2 2 0 0 0-2-2z"/><path d="M14 6v12" stroke-dasharray="2 2"/>',
 "card": '<rect x="2.5" y="5" width="19" height="14" rx="2.5"/><path d="M2.5 10h19M6 15h4"/>',
 "bag": '<path d="M5 8h14l-1 13H6z"/><path d="M9 8V6a3 3 0 0 1 6 0v2"/>',
 "coins": '<ellipse cx="9" cy="7" rx="6" ry="3"/><path d="M3 7v5c0 1.7 2.7 3 6 3s6-1.3 6-3V7"/><path d="M9 15v2c0 1.7 2.7 3 6 3s6-1.3 6-3v-5c0-1.7-2.7-3-6-3"/>',
 "hotel": '<path d="M4 21V5a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v16M16 10h3a1 1 0 0 1 1 1v10M2 21h20"/><path d="M8 8h1M11 8h1M8 12h1M11 12h1M8 16h1M11 16h1"/>',
 "qr": '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><path d="M14 14h3v3M21 14v.01M14 21h7v-4"/>',
 "chat": '<path d="M4 5h16v11H9l-5 4z"/><path d="M8 9h8M8 12h5"/>',
 "screen": '<rect x="2" y="3" width="20" height="13" rx="2"/><path d="M8 21h8M12 16v5"/>',
 "people": '<circle cx="9" cy="8" r="3.2"/><path d="M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6"/><circle cx="17" cy="9" r="2.5"/><path d="M15.5 14.2A5 5 0 0 1 21 19"/>',
 "star": '<path d="M12 3l2.7 5.6 6.1.8-4.5 4.2 1.1 6L12 16.8 6.6 19.6l1.1-6L3.2 9.4l6.1-.8z"/>',
 "data": '<path d="M4 19V9M10 19V5M16 19v-7M22 19H2"/>',
 "beach": '<path d="M3 20c3-2 6-2 9 0s6 2 9 0"/><path d="M12 15V5M12 5c-3 0-5.5 1.5-6.5 4h13C17.5 6.5 15 5 12 5z"/>',
 "receipt": '<path d="M6 2h12v20l-3-2-3 2-3-2-3 2z"/><path d="M9 7h6M9 11h6M9 15h4"/>',
 "life": '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="4"/><path d="M5.6 5.6l3.6 3.6M14.8 14.8l3.6 3.6M18.4 5.6l-3.6 3.6M9.2 14.8l-3.6 3.6"/>',
}


def icon(name):
    return ('<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" '
            f'stroke-linejoin="round" aria-hidden="true">{_I[name]}</svg>')


_ARROW = '<div class="arr" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14M13 6l6 6-6 6"/></svg></div>'


def strip(items, label):
    """items: (icon, title, text, kind) where kind is '', 'you' or 'money'."""
    cards = []
    for ic, title, text, kind in items:
        cards.append(f'<div class="card2 {kind}"><div class="ico">{icon(ic)}</div><b>{title}</b><span class="t">{text}</span></div>')
    return f'<div class="strip" role="list" aria-label="{_h.escape(label)}">' + _ARROW.join(cards) + '</div>'


def step(n, title, text, pic="", alt="", cap="", kind=""):
    if pic.startswith("<svg"):
        fig = f'<figure class="step-pic">{pic}{f"<figcaption>{cap}</figcaption>" if cap else ""}</figure>'
    elif pic:
        fig = (f'<figure class="step-pic"><img src="/assets/explainers/{pic}" alt="{_h.escape(alt)}" loading="lazy">'
               f'{f"<figcaption>{cap}</figcaption>" if cap else ""}</figure>')
    else:
        fig = ""
    return (f'<section class="step {kind}"><div><div class="step-head"><span class="step-n">{n}</span><h3>{title}</h3></div>'
            f'{text}</div>{fig}</section>')


def photo(src, alt, cap=""):
    return (f'<figure class="photo"><img src="/assets/explainers/{src}" alt="{_h.escape(alt)}" loading="lazy">'
            f'{f"<figcaption>{cap}</figcaption>" if cap else ""}</figure>')


ASK = ('<div class="ask">' + icon("life").replace('<svg', '<svg style="color:#e2a332"') +
       '<p><b>Always ask the lifeguard.</b> OceanSafe reads public data and never calls a beach safe. '
       'Lifeguards and the National Weather Service are the authority on any day.</p></div>')
