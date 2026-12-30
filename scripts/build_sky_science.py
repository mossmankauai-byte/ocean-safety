#!/usr/bin/env python3
"""Distance, brightness and color of the stars on the night sky cards: culture/sky/science.json.

  python3 scripts/build_sky_science.py <hygdata_v41.csv>

The file comes from github.com/astronexus/HYG-Database. Its numbers for these stars are those of the Hipparcos
satellite. Kept for each star with a card and each star of a figure: light years, magnitude, color index (B-V).
"""
import csv, json, os, sys
R = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'culture', 'sky') + os.sep
n = json.load(open(R + 'names.json')); s = json.load(open(R + 'stars.json'))
ids = set(map(str, s['west'])) | set(n['stars'])
for f in n['figures']:
    for g in f.get('seg') or []: ids |= set(map(str, g))
out = {}
for r in csv.DictReader(open(sys.argv[1], encoding='utf-8')):
    if r['hip'] in ids and r['hip'] not in out:
        d = float(r['dist']); ly = d * 3.26156 if 0 < d < 99999 else 0
        out[r['hip']] = [round(ly, 1) if ly < 30 else round(ly), round(float(r['mag']), 2), round(float(r['ci']), 2) if r['ci'] else None]
assert set(out) == ids, ids - set(out)
json.dump(dict(sorted(out.items(), key=lambda q: int(q[0]))), open(R + 'science.json', 'w'), separators=(',', ':'))
print(len(out), 'stars')
