#!/usr/bin/env python3
"""Copy the surf alert block from index.html, with the rule for the State's water advisories, into the older app copies, steward.html and p/demo.html,
and the matchers in scripts/nws_surf.inc.js and scripts/nws_flood.inc.js into netlify/functions/data/nws_surf.mjs for the
feed and the assistant connector and into dashboard.html for the Home card and the Today tab. The State's water advisories
(scripts/state_water.inc.js) go into netlify/functions/data/state_water.mjs for the connector and the link previews.
It also puts scripts/data/today_cond_script.js, with those matchers, on every beach today page (today_script.py).
Both older copies read the height of the waves at a beach and score it with the app's own functions, which stand in them between marks too.
So do the functions that read the opening hours on a card and know the holidays, there and in the Dashboard.

index.html and the two matcher files are the sources. --check changes nothing and exits 1 when a copy is out of date."""
import pathlib, re, sys
import today_script
ROOT = pathlib.Path(__file__).resolve().parent.parent
A, Z = '/* NWS COPY start */\n', '/* NWS COPY end */\n'
BAR = re.compile(r'<div id="nws-bar".*?</div>\n')
src = (ROOT / 'index.html').read_text()
core = src[src.index('// NATIONAL WEATHER SERVICE SURF ALERTS.'):src.index('function gate(b,c){')]
block = A + core + (ROOT / 'scripts/state_water.inc.js').read_text() + (ROOT / 'scripts/nws_surf_copies.inc.js').read_text() + Z
# How high the waves are at a beach, from the exposure floor to effShore(), and the score of a beach with the rules it asks. Until December 27, 2026
# each copy had its own: the rental car map read 0 feet at a beach that faces away from the swell, and up to 6 feet of surf took nothing off a swim.
part = lambda a, z: src[src.index(a):src.index(z, src.index(a))]
number = lambda rx: re.search(rx, part('const FEED_CAL = {', '\n};'))[1]
OWN = 'const FEED_CAL={surf:{factor:%s},wind:{addMph:%s}},EXPOSURE_FLOOR=%s;   // the numbers of FEED_CAL in index.html that this copy asks for\n' % (
    number(r'surf: \{ factor: ([\d.]+)'), number(r'addMph: ([\d.]+)'), number(r'exposureFloor: ([\d.]+)'))
# When a place is open by the hours on its card, and the holidays, without the two parts that belong to the day plan.
HOURS = part('// A place that is shut for a while and expected back keeps its card', '// Is `item` open at this part of the day the plan is for?') \
    + part('// "Closed on the first Thursday of each month"', '// Shave ice, sweets, juice and coffee are a stop')
COPIED = {'OPENING HOURS': HOURS, 'WAVE HEIGHT': part('// T2 EXPOSURE FLOOR applied', 'function oc(wind,wd,b){'),
          'BEACH SCORE': part('// North-facing beaches (within 45', 'function kidOK(b,c){') + part('function score(b,c,ints){', '\n}\n') + '\n}\n'}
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
    for kind, text in COPIED.items():
        a, z = f'/* {kind} COPY start */\n', f'/* {kind} COPY end */\n'
        own = OWN if kind == 'WAVE HEIGHT' and 'const FEED_CAL = {' not in s else ''
        s = s[:s.index(a) + len(a)] + own + text + s[s.index(z):]
    if s != old:
        stale.append(name)
        if '--check' not in sys.argv:
            f.write_text(s)
# The feed, the connector and the link previews run on the server and can only import a module, so they get the rules with an export line.
MODULES = {
    'nws_surf.mjs': (['nws_surf.inc.js', 'nws_flood.inc.js'], 'NWS_WORDS, nwsRank, nwsRead, nwsDirs, nwsCovers, nwsFind, nwsWatch, nwsSoon, nwsNext,\n'
                     '  NWS_FLOOD, nwsFloodRank, nwsFloodSays, nwsFloods, nwsFloodAt, nwsFlood'),
    'state_water.mjs': (['state_water.inc.js'], 'DOH_WORDS, DOH_URL, dohRead, dohFor, dohStop, dohSays, dohLine'),
}
for name, (parts, names) in MODULES.items():
    f = ROOT / 'netlify/functions/data' / name
    s = '// Written by scripts/sync_nws_copies.py from ' + ' and '.join('scripts/' + p for p in parts) + '. Do not edit here.\n' \
        + ''.join((ROOT / 'scripts' / p).read_text() for p in parts) + 'export { ' + names + ' };\n'
    if not f.exists() or f.read_text() != s:
        stale.append('netlify/functions/data/' + name)
        if '--check' not in sys.argv:
            f.write_text(s)
# The Dashboard keeps each matcher between the same two marks as index.html.
f = ROOT / 'dashboard.html'
old = s = f.read_text()
for kind in ('surf', 'flood'):
    a, z = f'NWS {kind.upper()} MATCH start: copy of scripts/nws_{kind}.inc.js */\n', f'/* NWS {kind.upper()} MATCH end */'
    s = s[:s.index(a) + len(a)] + (ROOT / f'scripts/nws_{kind}.inc.js').read_text() + s[s.index(z):]
a, z = '/* OPENING HOURS COPY start */\n', '/* OPENING HOURS COPY end */\n'
s = s[:s.index(a) + len(a)] + HOURS + s[s.index(z):]
if s != old:
    stale.append('dashboard.html')
    if '--check' not in sys.argv:
        f.write_text(s)
# The dashboard of a tour company names the alerts of its island with the Dashboard's own reader, whole (assets/store-home.js).
n = ROOT / 'assets/store-notices.js'
i = s.index('window.OS_NOTICES = (function(){')
want = '/* store-notices.js: written by scripts/sync_nws_copies.py from OS_NOTICES in dashboard.html. Do not edit here. */\n' + s[i:s.index('</script>', i)]
if not n.exists() or n.read_text() != want:
    stale.append('assets/store-notices.js')
    if '--check' not in sys.argv:
        n.write_text(want)
stale += today_script.write_pages(check='--check' in sys.argv)
print('out of date: ' + ', '.join(stale) if stale and '--check' in sys.argv else 'written: ' + (', '.join(stale) or 'nothing to change'))
sys.exit(1 if stale and '--check' in sys.argv else 0)
