#!/usr/bin/env python3
"""Copy the surf alert block from index.html into the older app copies, steward.html and p/demo.html,
and the matcher in scripts/nws_surf.inc.js into netlify/functions/data/nws_surf.mjs for the assistant connector and
into dashboard.html for the Home card and the Today tab.
It also puts scripts/data/today_cond_script.js, with that matcher, on every beach today page (today_script.py).

index.html and the matcher file are the sources. --check changes nothing and exits 1 when a copy is out of date."""
import pathlib, re, sys
import today_script
ROOT = pathlib.Path(__file__).resolve().parent.parent
A, Z = '/* NWS COPY start */\n', '/* NWS COPY end */\n'
BAR = re.compile(r'<div id="nws-bar".*?</div>\n')
src = (ROOT / 'index.html').read_text()
core = src[src.index('// NATIONAL WEATHER SERVICE SURF ALERTS.'):src.index('function gate(b,c){')]
block = A + core + (ROOT / 'scripts/nws_surf_copies.inc.js').read_text() + Z
stale = []
for name in ('steward.html', 'p/demo.html'):
    f = ROOT / name
    old = s = f.read_text()
    if A in s:
        s = s[:s.index(A)] + s[s.index(Z) + len(Z):]
    s = BAR.sub('', s)
    i = s.index('function gate(b,c){')
    s = s[:i] + block + s[i:]
    i = s.index('</div>', s.index('id="offline-bar"')) + len('</div>\n')
    s = s[:i] + BAR.search(src)[0] + s[i:]
    if s != old:
        stale.append(name)
        if '--check' not in sys.argv:
            f.write_text(s)
# The connector runs on the server and can only import a module, so it gets the matcher with an export line.
f = ROOT / 'netlify/functions/data/nws_surf.mjs'
s = '// Written by scripts/sync_nws_copies.py from scripts/nws_surf.inc.js. Do not edit here.\n' \
    + (ROOT / 'scripts/nws_surf.inc.js').read_text() + 'export { NWS_WORDS, nwsRank, nwsRead, nwsDirs, nwsCovers, nwsFind, nwsWatch, nwsSoon, nwsNext };\n'
if not f.exists() or f.read_text() != s:
    stale.append('netlify/functions/data/nws_surf.mjs')
    if '--check' not in sys.argv:
        f.write_text(s)
# The Dashboard keeps the matcher between the same two marks as index.html.
f = ROOT / 'dashboard.html'
old = f.read_text()
a, z = 'NWS SURF MATCH start: copy of scripts/nws_surf.inc.js */\n', '/* NWS SURF MATCH end */'
s = old[:old.index(a) + len(a)] + (ROOT / 'scripts/nws_surf.inc.js').read_text() + old[old.index(z):]
if s != old:
    stale.append('dashboard.html')
    if '--check' not in sys.argv:
        f.write_text(s)
stale += today_script.write_pages(check='--check' in sys.argv)
print('out of date: ' + ', '.join(stale) if stale and '--check' in sys.argv else 'written: ' + (', '.join(stale) or 'nothing to change'))
sys.exit(1 if stale and '--check' in sys.argv else 0)
