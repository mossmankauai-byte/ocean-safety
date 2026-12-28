/* The pages people land on from search, read from the pages themselves: which of them carry the alert box, of which island and place each
 * is, and which places of ours its text links to. Shared by tests/nws/pages.mjs and tests/water/pages.mjs.
 *
 *   const { pages, file, all } = sitePages(root, ok);      file: the file of an address, all: every page of the sitemap
 *
 * A page: {u: its address, html, lang: ja, hi or empty, kind and view of its live map, isl: its islands, own: the place it is about, links: the
 * places its text sends people to, month, season}. A place is "kauai b:hanalei" (b beach, t trail, a activity).
 *
 *   quiet(html)      a beach page as the daily job leaves it on a day without a State water advisory. A test with made up days starts from
 *                    that, or it fails on the first real advisory: a page that cannot read the State's list keeps the line it was written with.
 */
import fs from 'node:fs';
import path from 'node:path';
export const ISLES = ['kauai', 'maui', 'oahu', 'hawaii'], HUB = { kauai: '/today/', maui: '/maui/today/', oahu: '/oahu/today/', hawaii: '/big-island/today/' };
export const NAME = { kauai: 'Kauaʻi', maui: 'Maui', oahu: 'Oʻahu', hawaii: 'Hawaiʻi Island' }, DIR = { kauai: 'kauai', maui: 'maui', oahu: 'oahu', 'big-island': 'hawaii' };
export const quiet = (html) => html.replace(/<p id="water-line"[^>]*>[^]*?<\/p>/, '');
export const slug = (id) => id.replace(/_/g, '-'), flat = (s) => s.replace(/<br>/g, ' ').replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/\s+/g, ' ').trim();

const key = (dir, t, id) => { const isl = DIR[dir]; return isl && `${isl} ${t}:${slug(id)}`; };
// The place an address of ours stands for, on its own page or as a card of the app.
function place(href) {
  const u = new URL(href.replace(/&amp;/g, '&'), 'https://oceansafety.app/'), p = u.pathname.replace(/\.html$/, ''); let m;
  if (u.host !== 'oceansafety.app') return null;
  if ((m = /^\/(?:(maui|oahu|big-island)\/)?today\/([\w-]+)$/.exec(p))) return key(m[1] || 'kauai', 'b', m[2]);
  if ((m = /^\/(?:ja|hi)\/(kauai|maui|oahu|big-island)\/([\w-]+)$/.exec(p))) return key(m[1], 'b', m[2]);
  if ((m = /^\/(kauai|maui|oahu|big-island)\/(trail|activitie)s\/([\w-]+)$/.exec(p))) return key(m[1], m[2][0], m[3]);
  for (const [q, t] of [['beach', 'b'], ['hike', 't'], ['act', 'a']]) if (p === '/' && u.searchParams.get(q)) return `${u.searchParams.get('island')} ${t}:${slug(u.searchParams.get(q))}`;
  return null;
}
// The text of a page: without the menus, the map and the rows of links around it, each cut to its own end.
function inner(h) {
  const open = /<(?:(script|header|nav|footer)\b|([a-z]+) (?=[^>]*(?:id="island-summary"|class="(?:lm|cta|crosslinks)[" ])))/;
  for (let m; (m = open.exec(h));) {
    const tag = new RegExp(`<(/?)${m[1] || m[2]}\\b[^>]*>`, 'g'); let n = 0, e; tag.lastIndex = m.index;
    do { e = tag.exec(h); n += !e ? -n : e[1] ? -1 : 1; } while (n);
    h = h.slice(0, m.index) + (e ? h.slice(tag.lastIndex) : '');
  }
  return h;
}

export function sitePages(root, ok) {
  const read = (f) => fs.readFileSync(path.join(root, f), 'utf8');
  const file = (u) => [u + '.html', u.replace(/\/$/, '') + '/index.html', u].find((f) => fs.existsSync(path.join(root, f)) && fs.statSync(path.join(root, f)).isFile());
  const all = read('sitemap.xml').match(/<loc>[^<]+/g).map((x) => x.slice(5).replace('https://oceansafety.app', '') || '/').filter((u) => u !== '/' && file(u)).map((u) => ({ u, html: read(file(u)) }));
  const pages = [];
  for (const p of all) {
    const lang = (/^\/(ja|hi)(?:\/|$)/.exec(p.u) || [])[1] || '', map = /<section class="lm" id="live-map" data-view="([^"]*)" data-kind="([^"]*)"/.exec(p.html), own = /id="calm-now"|data-kind="beach"/.test(p.html);
    if (lang) { ok(p.html.split(`<script src="/assets/page-alert-${lang}.js" defer></script>`).length === 2, `${p.u}: does not load the alert script of its language once`); pages.push({ ...p, lang, kind: '', view: '' }); continue; }
    if (/page-alert/.test(p.html)) ok(false, `${p.u}: names the alert script, which live-map.js brings in`);
    if (map && !own) { ok(p.html.includes('<script src="/live-map.js" defer></script>'), `${p.u}: has the live map without its script`); pages.push({ ...p, lang, kind: map[2], view: map[1].replace(/&amp;/g, '&') }); }
  }
  ok(pages.length > 1050 && pages.filter((p) => p.lang === 'ja').length > 160 && pages.filter((p) => p.lang === 'hi').length > 150, `${pages.length} pages found, expected more than 1050`);
  for (const p of pages) {
    const dir = (/^\/(?:(?:ja|hi)\/)?(kauai|maui|oahu|big-island)(?:\/|$)/.exec(p.u) || /^\/hawaii\/(?!.*-vs-).*-(kauai|maui|oahu|big-island)$/.exec(p.u) || [])[1];
    p.isl = dir ? [DIR[dir]] : /^(statewide|map)$/.test(p.kind) || p.u === '/seasons/' || p.lang ? ISLES : [(/island=(\w+)/.exec(p.view) || [])[1]];
    p.own = place(p.u);
    const text = inner(p.html.slice(p.html.indexOf('<div class="wrap"')));
    p.links = [...new Set([...text.matchAll(/<a\b[^>]*?href="([^"#]+)/g)].map((m) => place(m[1])).filter(Boolean))];
    p.month = (/-in-(january|february|march|april|may|june|july|august|september|october|november|december)$/.exec(p.u) || [])[1];
    p.season = (/-in-(winter|summer)$/.exec(p.u) || [])[1];
  }
  return { pages, file, all };
}
