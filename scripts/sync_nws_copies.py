#!/usr/bin/env python3
"""Copy the surf alert block from index.html into the older app copies, steward.html and p/demo.html.

index.html is the source. --check changes nothing and exits 1 when a copy is out of date."""
import pathlib, re, sys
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
print('out of date: ' + ', '.join(stale) if stale and '--check' in sys.argv else 'written: ' + (', '.join(stale) or 'nothing to change'))
sys.exit(1 if stale and '--check' in sys.argv else 0)
