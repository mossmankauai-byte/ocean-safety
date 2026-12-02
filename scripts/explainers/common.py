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
