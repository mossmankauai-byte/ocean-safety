/* OceanSafe sales outreach: the send rules as plain functions. No network, no store, no clock.
 * Every function that needs the time takes it as an argument (now, ms since epoch). Nothing in
 * here reads Date.now(), so every rule has a test that runs at a fixed moment.
 *
 * Used in three places, one copy of the rules:
 *   assets/sales-portal.js        the portal inside /sales-pipeline (practice copy in the browser)
 *   backend-sales/worker.js       the staff API and the timed sender (Cloudflare Worker + D1)
 *   tests/sales-portal.test.cjs   node tests/sales-portal.test.cjs
 *
 * Sending is off three ways, and all three must change before one email leaves:
 *   1. the Worker's SEND var is "off" (Nick changes it in wrangler.toml and redeploys)
 *   2. settings.live is false (the owner switch on the Rules page)
 *   3. a practice list never sends, whatever the switches say
 * A real send also needs a mailing address for the footer and a mail provider key.
 */
(function (root) {
  'use strict';

  var SITE = 'https://oceansafety.app';
  var HST = -10 * 3600 * 1000; // Pacific/Honolulu has no daylight time

  // Segment slugs are the ones oscheck.py --segment takes. Notes only say what OceanSafe has
  // actually seen; most segments have no results yet, and say so.
  var SEGMENTS = {
    hotel:     { label: 'Hotels', tagp: 'htl', note: 'July 2026 wave: 7 of 9 addresses bounced. Check every address before a list goes out.' },
    timeshare: { label: 'Timeshares', tagp: 'ts', note: 'No results yet.' },
    pm:        { label: 'Rental and property managers', tagp: 'pm', note: 'No results yet. Nothing sent to this segment so far.' },
    shop:      { label: 'Shops', tagp: 'shop', note: 'No results yet. Shops never get a Dashboard link.' },
    concierge: { label: 'Concierges', tagp: 'cng', note: 'The one cold reply so far (July 2026) came from a resort concierge desk.' },
    cars:      { label: 'Car fleets', tagp: 'car', note: 'No results yet.' },
    gov:       { label: 'County and state', tagp: 'gov', note: 'Agency path, a different buyer. No price in any email.' }
  };
  var SEG_KEYS = Object.keys(SEGMENTS);
  var segOf = function (s) { return SEGMENTS[s] ? s : 'hotel'; };

  // Real outreach results only. There are none strong enough to call a play, so this stays empty.
  // Source: oceansafe-standards/directors/revenue-dossier.md lines 134 to 150 (tally dated 2026-07-28).
  var PLAYS = [];
  var PLAYS_NOTE = 'No plays yet. About 19 cold touches so far, 1 reply, 0 signed (tally dated 2026-07-28). One reply is not a pattern, so nothing is listed here until real results are in.';

  // Starting caps. A new sending domain warms up slowly, and the July wave bounced 7 of 9, so the
  // day starts small. The Rules page can lower any cap, never raise it past these.
  var DEFAULTS = {
    live: false,
    caps: { total: 20, hotel: 4, timeshare: 3, pm: 3, shop: 3, concierge: 3, cars: 2, gov: 2 },
    followCap: 20,
    window: { start: 8, end: 15, days: [1, 2, 3, 4, 5] },
    perRun: 2,
    bouncePct: 3, bounceMin: 10,
    paused: null,
    address: '',
    sender: { name: 'Nick Mossman', from: 'nick@oceansafety.app', title: 'OceanSafe' }
  };

  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function settingsOf(s) {
    var o = clone(DEFAULTS), v = s || {};
    if (typeof v.live === 'boolean') o.live = v.live;
    var keys = ['total'].concat(SEG_KEYS);
    for (var i = 0; i < keys.length; i++) {
      var k = keys[i];
      if (v.caps && v.caps[k] != null && isFinite(+v.caps[k])) o.caps[k] = Math.max(0, Math.min(DEFAULTS.caps[k], Math.floor(+v.caps[k])));
    }
    if (v.followCap != null && isFinite(+v.followCap)) o.followCap = Math.max(0, Math.min(DEFAULTS.followCap, Math.floor(+v.followCap)));
    if (v.window && isFinite(+v.window.start) && isFinite(+v.window.end) && +v.window.start >= 6 && +v.window.end <= 18 && +v.window.end - +v.window.start >= 2) {
      o.window = { start: +v.window.start, end: +v.window.end, days: Array.isArray(v.window.days) ? v.window.days.filter(function (d) { return d >= 0 && d <= 6; }) : DEFAULTS.window.days };
    }
    if (v.paused && v.paused.why) o.paused = { why: String(v.paused.why).slice(0, 200), at: v.paused.at || null };
    if (typeof v.address === 'string') o.address = v.address.replace(/[\r\n]+/g, ', ').trim().slice(0, 160);
    if (v.sender) {
      if (v.sender.name) o.sender.name = String(v.sender.name).trim().slice(0, 60);
      if (v.sender.title != null) o.sender.title = String(v.sender.title).trim().slice(0, 60);
      if (v.sender.from && /^[^\s@]+@oceansafety\.app$/i.test(String(v.sender.from).trim())) o.sender.from = String(v.sender.from).trim().toLowerCase();
    }
    return o;
  }

  /* time, all in Hawaii. Every function takes now. */
  function hst(t) { return new Date(+t + HST); }
  function dayKey(t) { return hst(t).toISOString().slice(0, 10); }
  function addDays(ymd, n) { var d = new Date(ymd + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); }
  function atHst(ymd, hour) { return Date.parse(ymd + 'T00:00:00Z') + hour * 3600e3 - HST; }
  function windowNow(set, now) {
    var w = set.window, d = dayKey(now), dow = hst(now).getUTCDay();
    var a = atHst(d, w.start), b = atHst(d, w.end), open = w.days.indexOf(dow) >= 0 && now >= a && now < b;
    var next = null;
    for (var i = 0; i < 8 && next == null; i++) {
      var dd = addDays(d, i), s = atHst(dd, w.start), wd = new Date(dd + 'T12:00:00Z').getUTCDay();
      if (w.days.indexOf(wd) >= 0 && s > now) next = s;
    }
    return { open: open, frac: open ? (now - a) / (b - a) : (now >= b ? 1 : 0), next: next, start: a, end: b };
  }
  // By a given moment of the window only that share of the cap may be out, plus one so the first run sends.
  function spreadAllowed(cap, frac) { return Math.min(cap, Math.floor(cap * Math.max(0, Math.min(1, frac))) + 1); }

  /* addresses */
  function lower(e) { return String(e == null ? '' : e).trim().toLowerCase(); }
  function validEmail(e) { return /^[^\s@<>"',;]{1,64}@[a-z0-9.-]{1,190}\.[a-z]{2,}$/.test(lower(e)); }
  var SHARED_INBOX = /^(info|hello|hi|contact|contactus|aloha|office|team|admin|sales|support|reservations|reservation|reserve|booking|bookings|frontdesk|front\.desk|reception|concierge|guestservices|guest\.services|marketing|inquiries|inquiry|enquiries|mail|email|help|customerservice|customercare|service|noreply|no-reply|donotreply|webmaster|careers|jobs|hr|billing|accounts|accounting|general|main|manager|management|rentals|rental|leasing|events|groups|weddings|press|media|privacy|legal|newsletter)@/i;
  function sharedInbox(e) { return SHARED_INBOX.test(lower(e)); }
  // Practice rows must use the reserved example domains, so a practice list can never hold a real person.
  function exampleAddress(e) { return /@(?:[a-z0-9-]+\.)*example\.(?:com|org|net)$/.test(lower(e)); }
  function b64(e) {
    var s = lower(e);
    if (typeof Buffer !== 'undefined') return Buffer.from(s).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    var bytes = new TextEncoder().encode(s), bin = '';
    for (var i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }
  function unb64(s) {
    var t = String(s || '').replace(/-/g, '+').replace(/_/g, '/');
    while (t.length % 4) t += '=';
    if (typeof Buffer !== 'undefined') return lower(Buffer.from(t, 'base64').toString('utf8'));
    var bin = atob(t), bytes = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return lower(new TextDecoder().decode(bytes));
  }
  // Do not contact and unsubscribes keep only this hash, never the address.
  function hashOf(e) {
    var data = new TextEncoder().encode(lower(e));
    return root.crypto.subtle.digest('SHA-256', data).then(function (buf) {
      var a = new Uint8Array(buf), h = '';
      for (var i = 0; i < a.length; i++) h += ('0' + a[i].toString(16)).slice(-2);
      return h;
    });
  }

  function rowProblem(p, practice) {
    if (!validEmail(p.email)) return 'bad_email';
    if (practice && !exampleAddress(p.email)) return 'not_example';
    if (!practice && exampleAddress(p.email)) return 'example_on_real';
    if (sharedInbox(p.email)) return 'shared_inbox';
    if (!String(p.first || '').trim()) return 'no_first_name';
    return null;
  }
  var WHY = {
    bad_email: 'Not a real address', shared_inbox: 'Shared inbox (named people only)', no_first_name: 'No first name (named people only)',
    not_example: 'Practice lists only take example.com addresses', example_on_real: 'Example address on a real list',
    dnc: 'On do not contact', unsub: 'Pressed unsubscribe', emailed: 'Already emailed', dup: 'Twice on this list',
    missing_field: 'A merge field is empty for this person', replied: 'Replied', bounced: 'Bounced', no_address: 'No mailing address on Rules yet'
  };

  /* merge fields */
  var FIELDS = ['first', 'name', 'company', 'city', 'island', 'title', 'link', 'sender', 'sender_first'];
  function usedFields(s) {
    var out = [], re = /\{\{\s*(\w+)\s*\}\}/g, m;
    while ((m = re.exec(String(s || '')))) { var k = m[1].toLowerCase(); if (out.indexOf(k) < 0) out.push(k); }
    return out;
  }
  function fill(s, p, rep) {
    var v = { first: p.first, name: p.name, company: p.company, city: p.city, island: p.island, title: p.title, link: p.link || SITE + '/', sender: rep.name, sender_first: String(rep.name || '').split(' ')[0] };
    var missing = null;
    var out = String(s || '').replace(/\{\{\s*(\w+)\s*\}\}/g, function (m, k) {
      var x = String(v[k.toLowerCase()] == null ? '' : v[k.toLowerCase()]).trim();
      if (!x && !missing) missing = k;
      return x;
    });
    return { text: out, missing: missing };
  }

  /* the words rules: checked when a template is saved and again before every send */
  var TRACKING = /\b(opened|re-?opened|looked at|you(?:'ve| have)? (?:viewed|seen|checked)|viewed|visited|clicked|tapped|saw (?:that )?you|noticed (?:that )?you|your visit|you stopped by|tracking|tracked)\b/i;
  var LINK = /(?:https?:\/\/)?(?:[a-z0-9-]+\.)+[a-z]{2,}(?:\/[^\s<>()"']*)?/gi;
  function lint(subject, body, segment) {
    var all = String(subject || '') + '\n' + String(body || ''), out = [], m;
    function block(rule, text) { out.push({ level: 'block', rule: rule, text: text }); }
    function warn(rule, text) { out.push({ level: 'warn', rule: rule, text: text }); }
    if ((m = all.match(TRACKING))) block('tracking', '"' + m[0] + '" hints we watched them. Never say what someone opened, clicked or viewed.');
    if (/[\u2013\u2014]/.test(all)) block('dash', 'No long dashes. Use a comma or a period.');
    var split = (all.match(/\b\d{1,2}\s?\/\s?\d{1,2}\b/g) || []).some(function (x) { var n = x.split('/'); return +n[0] + +n[1] === 100; });
    if (split || /\$\s?\d|\b\d[\d,.]*\s?(?:dollars|usd|bucks)\b|\busd\s?\d|\/\s?(?:mo|month|yr|year)\b|\bper (?:room|unit|car|vehicle|month|property|year)\b|\b\d[\d,.]*\s?(?:a|an|each|every)\s(?:month|year|room|unit|car|vehicle|property)\b|\b\d+(?:\.\d+)?\s?%|\bper\s?cent\b|\bpercent\b|\b(?:half|a third|a quarter) of (?:every|each|the)\b|\b(?:revenue share|rev share|take rate|commission|split the)\b/i.test(all)) block('price', 'No prices, splits or percentages in outreach. Prices come from the pricing canon, on a call.');
    if (/square\.link|squareup\.com|checkout/i.test(all)) block('square', 'No payment links. No Square link provisions anything.');
    if ((m = all.match(/\b(sign up|signup|subscribe|get started|activate your)\b/i))) block('selfserve', '"' + m[0] + '" promises a self-serve path. Say "reply and I\u2019ll set you up".');
    if ((m = all.match(/\b(free trial|trial|pilot)\b/i))) block('trial', '"' + m[0] + '": the free plan is never a trial, and there is no pilot offer.');
    if ((m = all.match(/\b(prevents?|prevented|saves? lives|saved lives|drown\w*|rescues?|rescued|fewer (?:incidents|accidents|injuries)|reduces? (?:risk|incidents|injuries))\b/i))) block('claim', '"' + m[0] + '": no efficacy or impact claims. There is no OceanSafe number for that.');
    if ((m = all.match(/\b(every scan|\d[\d,]*\s+(?:guests|scans|users|visitors|downloads))\b/i))) block('usage', '"' + m[0] + '": no usage numbers in outreach.');
    if ((m = all.match(/\b(L[aā]na['ʻ‘]?i|Moloka['ʻ‘]?i|Ni['ʻ‘]?ihau|Kaho['ʻ‘]?olawe)\b/i))) block('island', m[0] + ' is not covered. Islands are Kauaʻi, Maui, Oʻahu and Hawaiʻi Island.');
    if (/\bbeta\b/i.test(all)) block('beta', 'Never say "beta".');
    var links = String(body || '').match(LINK) || [];
    for (var i = 0; i < links.length; i++) {
      var L = links[i];
      if (/@/.test(L) || !/\./.test(L) || /^\d/.test(L)) continue;
      if (!/^(?:https?:\/\/)?(?:www\.)?(?:oceansafety\.app|ocean-safety\.netlify\.app)(?:\/|$)/i.test(L)) { block('domain', 'Links go to oceansafety.app only: ' + L); continue; }
      if (/\/(onboard|onboard-cars|join|plan|self-signup|d\/|pilot-agreement|hotel|timeshare|rental|concierge|fleet)(?:[\/?#-]|$)/i.test(L.replace(/^(?:https?:\/\/)?[^\/]+/, ''))) block('route', 'That page is not for a cold email: ' + L);
    }
    if (/\b(info|office|hello|reservations|frontdesk)@/i.test(all)) warn('inbox', 'Mentions a shared inbox. We only write to named people.');
    var bad = usedFields(all).filter(function (f) { return FIELDS.indexOf(f) < 0; });
    if (bad.length) block('field', 'Unknown merge field: {{' + bad[0] + '}}');
    var words = String(body || '').replace(/\{\{[^}]+\}\}/g, 'x').split(/\s+/).filter(Boolean).length;
    if (words > 120) warn('long', words + ' words. Keep a first email under 120.');
    if (links.length + (/\{\{\s*link\s*\}\}/.test(body || '') ? 1 : 0) > 1) warn('links', 'More than one link. One link is enough.');
    if (/\b(attached|attachment)\b/i.test(all)) warn('attach', 'No attachments in a first email.');
    if (segment === 'shop' && /dashboard/i.test(all)) block('shop', 'Shops never get a Dashboard link or promise.');
    return out;
  }
  function blocked(issues) { return issues.some(function (i) { return i.level === 'block'; }); }

  /* links, tags and the footer */
  function tagFor(segment, n) { return SEGMENTS[segOf(segment)].tagp + '-' + n; }
  function tagLinks(text, tag) {
    return String(text).replace(/(https?:\/\/)?((?:www\.)?oceansafety\.app(?:\/[^\s<>()"']*)?)/gi, function (m, proto, rest) {
      var tail = '', t = rest.match(/[.,;:!?)]+$/);
      if (t) { tail = t[0]; rest = rest.slice(0, -tail.length); }
      if (/[?&]from=/.test(rest)) return (proto || '') + rest + tail;
      if (/^[^\/]*$/.test(rest)) rest += '/';
      return (proto || 'https://') + rest + (rest.indexOf('?') >= 0 ? '&' : '?') + 'from=' + encodeURIComponent(tag) + tail;
    });
  }
  function unsubLink(email, tag) { return SITE + '/api/os-sales/unsub?e=' + b64(email) + (tag ? '&from=' + encodeURIComponent(tag) : ''); }

  // The email as it would go: merge filled, links tagged, then the sender, the mailing address and the unsubscribe link.
  function compose(step, p, set, opts) {
    var o = opts || {}, rep = set.sender;
    var s = fill(step.subject, p, rep), b = fill(step.body, p, rep);
    if (s.missing || b.missing) return { ok: false, why: 'missing_field', field: s.missing || b.missing };
    // The rules judge what the writer wrote. Prospect data (a company named "Wing 2") is not copy, so it is not linted.
    var issues = lint(step.subject, step.body, p.segment);
    if (blocked(issues)) return { ok: false, why: 'words', issues: issues };
    var body = tagLinks(b.text.replace(/\s+$/, ''), p.tag);
    var lines = body.split('\n').filter(function (l) { return l.trim(); });
    // Signed by hand if the name is on one of the last three lines (a phone line may follow it).
    var rn = String(rep.name || '').trim().toLowerCase();
    var signed = !!rn && lines.slice(-3).some(function (l) { var x = l.trim().replace(/,.*$/, '').toLowerCase(); return x === rn || x === rn.split(/\s+/)[0]; });
    var addr = set.address || '';
    var text = body + '\n\n' + (signed ? '' : rep.name + (rep.title ? ', ' + rep.title : '') + '\n') + (addr || '[mailing address needed]') + '\nUnsubscribe: ' + unsubLink(p.email, p.tag);
    // A follow up threads under the first email, so its subject is the first subject, filled for this person.
    var fs = o.firstSubject ? fill(o.firstSubject, p, rep).text : '';
    var subject = o.reply ? (/^re:/i.test(fs) ? fs : 'Re: ' + (fs || s.text)) : s.text;
    return { ok: true, subject: subject, text: text, noAddress: !addr };
  }
  // The provider message: plain text, one click unsubscribe headers (RFC 8058), threading for follow ups.
  function message(c, p, set, ids) {
    var mid = '<os-' + ids.mid + '@oceansafety.app>';
    var headers = { 'List-Unsubscribe': '<' + unsubLink(p.email, p.tag) + '>', 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click', 'Message-ID': mid };
    if (ids.parent) { headers['In-Reply-To'] = '<os-' + ids.parent + '@oceansafety.app>'; headers.References = headers['In-Reply-To']; }
    return { from: set.sender.name + ' <' + set.sender.from + '>', to: [p.email], subject: c.subject, text: c.text, reply_to: [set.sender.from], headers: headers };
  }

  /* bounce math */
  function listPaused(stats, set) {
    var sent = stats.sent || 0, b = stats.bounced || 0;
    if (b >= 2 && sent < set.bounceMin) return 'Bounced ' + b + ' of ' + sent;
    if (sent >= set.bounceMin && (100 * b) / sent > set.bouncePct) return 'Bounces ' + (100 * b / sent).toFixed(1) + '% (over ' + set.bouncePct + '%)';
    return null;
  }

  /* CSV */
  function csv(text) {
    var rows = [], row = [], f = '', q = false, s = String(text || '').replace(/^﻿/, '');
    for (var i = 0; i < s.length; i++) {
      var c = s[i];
      if (q) { if (c === '"') { if (s[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += c; continue; }
      if (c === '"') q = true;
      else if (c === ',' || c === '\t') { row.push(f); f = ''; }
      else if (c === '\n' || c === '\r') { if (c === '\r' && s[i + 1] === '\n') i++; row.push(f); rows.push(row); row = []; f = ''; }
      else f += c;
    }
    if (f || row.length) { row.push(f); rows.push(row); }
    return rows.filter(function (r) { return r.some(function (x) { return String(x).trim(); }); });
  }
  var GUESS = { email: /^(e-?mail|email address|work email|contact email)$/i, first: /^(first|first ?name|fname|given name)$/i, last: /^(last|last ?name|lname|surname)$/i, name: /^(name|full ?name|contact|contact name)$/i, company: /^(company|property|hotel|resort|business|organization|organisation|agency|account)( name)?$/i, city: /^(city|town)$/i, island: /^(island)$/i, title: /^(title|job title|role|position)$/i, link: /^(link|url)$/i };
  function mapColumns(head) {
    var m = {};
    head.forEach(function (h, i) { Object.keys(GUESS).forEach(function (k) { if (m[k] == null && GUESS[k].test(String(h).trim())) m[k] = i; }); });
    return m;
  }
  function cleanRow(r) {
    function s(v, n) { return String(v == null ? '' : v).replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, n || 120); }
    var first = s(r.first, 40), name = s(r.name, 80);
    if (!first && name) first = name.split(/\s+/)[0];
    if (!name) name = [first, s(r.last, 40)].filter(Boolean).join(' ');
    var link = s(r.link, 300);
    return { email: lower(r.email).slice(0, 200), first: first, name: name, company: s(r.company), city: s(r.city, 60), island: s(r.island, 30), title: s(r.title, 80), link: /^https:\/\/(?:www\.)?oceansafety\.app\/[^\s<>"']*$/.test(link) ? link : '' };
  }
  function rowsFromCsv(text) {
    var rows = csv(text);
    if (!rows.length) return [];
    var m = mapColumns(rows[0]);
    if (m.email == null) return [];
    return rows.slice(1).map(function (r) {
      var o = {};
      Object.keys(m).forEach(function (k) { o[k] = r[m[k]]; });
      return cleanRow(o);
    });
  }

  /* state: one JSON document. The Worker and the practice copy in the browser apply the same actions. */
  function emptyState() {
    return { v: 1, settings: settingsOf({}), lists: {}, templates: {}, campaigns: {}, dnc: [], days: {}, activity: [], seq: 0 };
  }
  function day(st, ymd) {
    var d = st.days[ymd];
    if (!d) d = st.days[ymd] = { sent: {}, follow: 0, replied: 0, bounced: 0, unsub: 0, rehearsed: 0 };
    return d;
  }
  function note(st, now, text) {
    st.activity.unshift({ at: now, text: String(text).slice(0, 200) });
    if (st.activity.length > 200) st.activity.length = 200;
  }
  function nextId(st, p) { st.seq = (st.seq || 0) + 1; return p + st.seq.toString(36); }
  function fail(reason, extra) { var e = new Error(reason); e.reason = reason; e.extra = extra; throw e; }
  function str(v, n) { return String(v == null ? '' : v).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').trim().slice(0, n); }

  // Hashes for the do not contact check are computed by the caller (async) and passed in as ctx.hashes.
  function apply(st, a, now, ctx) {
    ctx = ctx || {};
    if (!a || typeof a.type !== 'string') fail('bad_action');
    if (typeof now !== 'number' || !isFinite(now)) fail('no_clock');
    var out = {};
    switch (a.type) {
      case 'list.save': {
        var id = a.id && st.lists[a.id] ? a.id : nextId(st, 'l');
        var old = st.lists[id];
        var practice = old ? old.practice : !!a.practice;
        var segment = segOf(a.segment || (old && old.segment));
        var raw = Array.isArray(a.rows) ? a.rows.map(cleanRow) : (a.csv != null ? rowsFromCsv(a.csv) : (old ? old.rows : []));
        var seen = {}, n = 0;
        var rows = raw.slice(0, 2000).map(function (r) {
          var p = Object.assign({}, r, { segment: segment });
          p.problem = rowProblem(p, practice);
          if (!p.problem && seen[p.email]) p.problem = 'dup';
          seen[p.email] = 1;
          var prev = old && old.rows.filter(function (x) { return x.email === p.email; })[0];
          p.tag = prev ? prev.tag : tagFor(segment, ++n + (old ? old.rows.length : 0));
          p.status = prev ? prev.status : 'new';
          return p;
        });
        st.lists[id] = { id: id, name: str(a.name || (old && old.name) || 'New list', 80), segment: segment, practice: practice, rows: rows, created: old ? old.created : now, stats: old ? old.stats : { sent: 0, bounced: 0 } };
        note(st, now, (old ? 'Updated ' : 'Added ') + (practice ? 'practice list ' : 'list ') + st.lists[id].name + ' (' + rows.length + ' people)');
        out.id = id;
        break;
      }
      case 'list.delete': {
        var L = st.lists[a.id];
        if (!L) fail('no_list');
        if (Object.keys(st.campaigns).some(function (k) { return st.campaigns[k].listId === a.id && st.campaigns[k].status === 'running'; })) fail('list_in_use');
        delete st.lists[a.id];
        note(st, now, 'Removed list ' + L.name);
        break;
      }
      case 'template.save': {
        var tid = a.id && st.templates[a.id] ? a.id : nextId(st, 't');
        var t = { id: tid, name: str(a.name || 'New template', 80), segment: segOf(a.segment), subject: str(a.subject, 160), body: String(a.body == null ? '' : a.body).slice(0, 4000), updated: now };
        t.issues = lint(t.subject, t.body, t.segment);
        st.templates[tid] = t;
        note(st, now, 'Saved template ' + t.name + (blocked(t.issues) ? ' (has a rule to fix)' : ''));
        out.id = tid; out.issues = t.issues;
        break;
      }
      case 'template.delete': {
        if (!st.templates[a.id]) fail('no_template');
        delete st.templates[a.id];
        break;
      }
      case 'campaign.save': {
        var cid = a.id && st.campaigns[a.id] ? a.id : nextId(st, 'c');
        var oc = st.campaigns[cid];
        if (oc && oc.status === 'running') fail('pause_first');
        var list = st.lists[a.listId || (oc && oc.listId)];
        if (!list) fail('no_list');
        var steps = (Array.isArray(a.steps) ? a.steps : (oc ? oc.steps : [])).slice(0, 4).map(function (s, i) {
          return { templateId: String(s.templateId || ''), wait: i === 0 ? 0 : Math.max(2, Math.min(21, Math.floor(+s.wait || 4))) };
        }).filter(function (s) { return st.templates[s.templateId]; });
        if (!steps.length) fail('no_steps');
        st.campaigns[cid] = { id: cid, name: str(a.name || (oc && oc.name) || 'New campaign', 80), listId: list.id, segment: list.segment, practice: list.practice, steps: steps, status: oc ? oc.status : 'draft', created: oc ? oc.created : now, people: oc ? oc.people : {} };
        note(st, now, 'Saved campaign ' + st.campaigns[cid].name);
        out.id = cid;
        break;
      }
      case 'campaign.launch': {
        var c = st.campaigns[a.id];
        if (!c) fail('no_campaign');
        var bad = c.steps.filter(function (s) { var tt = st.templates[s.templateId]; return !tt || blocked(lint(tt.subject, tt.body, c.segment)); });
        if (bad.length) fail('template_blocked');
        // A practice list can only rehearse. It never becomes a running campaign.
        c.status = c.practice ? 'rehearsal' : 'running';
        c.launched = now;
        note(st, now, (c.practice ? 'Rehearsing ' : 'Launched ') + c.name + (c.practice ? ' (practice list, never sends)' : ''));
        out.status = c.status;
        break;
      }
      case 'campaign.pause':
      case 'campaign.resume': {
        var pc = st.campaigns[a.id];
        if (!pc) fail('no_campaign');
        if (a.type === 'campaign.pause') pc.status = 'paused';
        else pc.status = pc.practice ? 'rehearsal' : 'running';
        note(st, now, (a.type === 'campaign.pause' ? 'Paused ' : 'Resumed ') + pc.name);
        break;
      }
      case 'person.mark': {
        var what = a.status;
        if (['replied', 'bounced', 'unsub'].indexOf(what) < 0) fail('bad_status');
        var e = lower(a.email), hit = 0;
        Object.keys(st.lists).forEach(function (k) {
          st.lists[k].rows.forEach(function (r) {
            if (r.email === e && r.status !== what) {
              r.status = what; r.at = now; hit++;
              if (what === 'bounced') st.lists[k].stats.bounced = (st.lists[k].stats.bounced || 0) + 1;
            }
          });
        });
        if (!hit) fail('no_person');
        day(st, dayKey(now))[what === 'unsub' ? 'unsub' : what]++;
        if (what === 'unsub' && ctx.hash && st.dnc.indexOf(ctx.hash) < 0) st.dnc.push(ctx.hash);
        note(st, now, 'Marked a ' + (st.lists[Object.keys(st.lists)[0]] ? 'prospect' : 'person') + ' as ' + (what === 'unsub' ? 'unsubscribed' : what));
        break;
      }
      case 'dnc.add': {
        if (!ctx.hash) fail('no_hash');
        if (st.dnc.indexOf(ctx.hash) < 0) st.dnc.push(ctx.hash);
        note(st, now, 'Added an address to do not contact');
        break;
      }
      case 'unsub': {
        if (!ctx.hash) fail('no_hash');
        if (st.dnc.indexOf(ctx.hash) < 0) { st.dnc.push(ctx.hash); day(st, dayKey(now)).unsub++; }
        var ue = lower(a.email);
        Object.keys(st.lists).forEach(function (k) { st.lists[k].rows.forEach(function (r) { if (r.email === ue) { r.status = 'unsub'; r.at = now; } }); });
        note(st, now, 'Someone pressed unsubscribe');
        break;
      }
      case 'settings.save': {
        var merged = Object.assign({}, st.settings, a.settings || {});
        merged.caps = Object.assign({}, st.settings.caps, (a.settings && a.settings.caps) || {});
        merged.sender = Object.assign({}, st.settings.sender, (a.settings && a.settings.sender) || {});
        // The owner switch cannot turn on without a mailing address: every email must carry one.
        var want = settingsOf(merged);
        if (want.live && !want.address) fail('no_address');
        // The owner switch is Nick's. ctx.siteSend says whether the site switch is on; without it, live stays off.
        if (want.live && !ctx.siteSend) fail('site_switch_off');
        if (want.live !== st.settings.live) note(st, now, 'Owner switch turned ' + (want.live ? 'on' : 'off'));
        st.settings = want;
        break;
      }
      default: fail('bad_action');
    }
    return out;
  }

  // What a run at this moment would send, without sending. The timed sender and the Rehearse button both use it.
  // env.siteSend: the Worker's SEND var is "on". dncSet: { hash: 1 } for every address hash on do not contact.
  function plan(st, now, env, hashes) {
    env = env || {};
    hashes = hashes || {};
    var set = settingsOf(st.settings), w = windowNow(set, now), today = dayKey(now), d = st.days[today] || { sent: {}, follow: 0 };
    var sentToday = 0;
    SEG_KEYS.forEach(function (k) { sentToday += (d.sent && d.sent[k]) || 0; });
    var why = [];
    if (!env.siteSend) why.push('Site switch is off');
    if (!set.live) why.push('Owner switch is off');
    if (!set.address) why.push('No mailing address on Rules');
    if (set.paused) why.push('Paused: ' + set.paused.why);
    if (!w.open) why.push('Outside the send window');
    var items = [], skipped = [], perRun = set.perRun, segCount = {}, follows = 0;
    var dnc = {}; (st.dnc || []).forEach(function (h) { dnc[h] = 1; });
    var emailedAnywhere = {};
    Object.keys(st.campaigns).forEach(function (k) { var c = st.campaigns[k]; if (c.practice) return; Object.keys(c.people || {}).forEach(function (e) { emailedAnywhere[e] = k; }); });

    Object.keys(st.campaigns).sort().forEach(function (k) {
      var c = st.campaigns[k];
      if (c.status !== 'running' && c.status !== 'rehearsal') return;
      var L = st.lists[c.listId];
      if (!L) return;
      var lp = listPaused(L.stats || {}, set);
      if (lp) { skipped.push({ campaign: c.name, why: lp }); return; }
      L.rows.forEach(function (p) {
        if (p.problem) return;
        if (p.status === 'replied' || p.status === 'bounced' || p.status === 'unsub') return;
        if (hashes[p.email] && dnc[hashes[p.email]]) { skipped.push({ email: p.email, why: WHY.dnc }); return; }
        var rec = (c.people || {})[p.email];
        var stepIx = rec ? rec.step + 1 : 0;
        if (stepIx >= c.steps.length) return;
        if (!rec && !c.practice && emailedAnywhere[p.email] && emailedAnywhere[p.email] !== k) { skipped.push({ email: p.email, why: WHY.emailed }); return; }
        if (rec && now < rec.last + c.steps[stepIx].wait * 86400e3) return;
        var follow = stepIx > 0;
        if (follow) { if (follows + (d.follow || 0) >= set.followCap) return; }
        else {
          var segSent = ((d.sent && d.sent[c.segment]) || 0) + (segCount[c.segment] || 0);
          var allowed = spreadAllowed(set.caps[c.segment], w.open ? w.frac : 0);
          if (segSent >= allowed || segSent >= set.caps[c.segment]) return;
          var total = sentToday + Object.keys(segCount).reduce(function (a, s) { return a + segCount[s]; }, 0);
          if (total >= set.caps.total) return;
          if (items.filter(function (i) { return !i.follow; }).length >= perRun) return;
        }
        var t = st.templates[c.steps[stepIx].templateId];
        if (!t) return;
        var first = st.templates[c.steps[0].templateId];
        var comp = compose(t, p, set, follow ? { reply: true, firstSubject: first ? first.subject : '' } : {});
        if (!comp.ok) { skipped.push({ email: p.email, why: WHY[comp.why] || comp.why }); return; }
        if (follow) follows++; else segCount[c.segment] = (segCount[c.segment] || 0) + 1;
        items.push({ campaignId: k, campaign: c.name, email: p.email, first: p.first, segment: c.segment, step: stepIx, follow: follow, practice: !!c.practice, subject: comp.subject, text: comp.text });
      });
    });
    var real = items.filter(function (i) { return !i.practice; });
    return { at: now, day: today, window: w, canSend: why.length === 0, why: why, items: items, real: real.length, practice: items.length - real.length, skipped: skipped };
  }

  // Record what a run did. sent: the items the provider accepted. Practice items are counted as rehearsed only.
  function record(st, p, sent, now) {
    var d = day(st, p.day);
    sent.forEach(function (i) {
      var c = st.campaigns[i.campaignId];
      if (!c) return;
      c.people = c.people || {};
      c.people[i.email] = { step: i.step, last: now };
      if (i.practice) { d.rehearsed++; return; }
      if (i.follow) d.follow++; else d.sent[i.segment] = (d.sent[i.segment] || 0) + 1;
      var L = st.lists[c.listId];
      if (L) { L.stats.sent = (L.stats.sent || 0) + 1; L.rows.forEach(function (r) { if (r.email === i.email && r.status === 'new') r.status = 'emailed'; }); }
    });
    if (sent.length) note(st, now, sent.every(function (i) { return i.practice; }) ? 'Rehearsed ' + sent.length + ' emails (nothing sent)' : 'Sent ' + sent.filter(function (i) { return !i.practice; }).length + ' emails');
  }

  // The timed run. send(msg) is the provider call and is only reached when every switch is on.
  // Practice items are recorded as rehearsed and never handed to send.
  function run(st, now, env, hashes, send) {
    var p = plan(st, now, env, hashes);
    var done = [], tries = [];
    p.items.forEach(function (i) {
      // A rehearsal keeps the real clock: inside the window, never while paused.
      if (i.practice) { if (p.window.open && !st.settings.paused) done.push(i); return; }
      if (!p.canSend || typeof send !== 'function') return;
      tries.push(i);
    });
    var chain = Promise.resolve();
    tries.forEach(function (i, n) {
      chain = chain.then(function () {
        var L = st.lists[st.campaigns[i.campaignId].listId];
        var person = L.rows.filter(function (r) { return r.email === i.email; })[0];
        var msg = message({ subject: i.subject, text: i.text }, person, settingsOf(st.settings), { mid: i.campaignId + '-' + n + '-' + now, parent: i.follow ? i.campaignId + '-0' : null });
        return Promise.resolve(send(msg)).then(function (ok) { if (ok) done.push(i); });
      });
    });
    return chain.then(function () { record(st, p, done, now); return { plan: p, sent: done.filter(function (i) { return !i.practice; }).length, rehearsed: done.filter(function (i) { return i.practice; }).length }; });
  }

  // Today page numbers.
  function today(st, now) {
    var set = settingsOf(st.settings), ymd = dayKey(now), d = st.days[ymd] || { sent: {}, follow: 0, replied: 0, bounced: 0, unsub: 0, rehearsed: 0 };
    var meter = SEG_KEYS.map(function (k) { return { seg: k, label: SEGMENTS[k].label, sent: (d.sent && d.sent[k]) || 0, cap: set.caps[k] }; });
    var last14 = [];
    for (var i = 13; i >= 0; i--) {
      var y = addDays(ymd, -i), x = st.days[y] || {};
      var s = 0; SEG_KEYS.forEach(function (k) { s += (x.sent && x.sent[k]) || 0; });
      last14.push({ day: y, sent: s, follow: x.follow || 0, replied: x.replied || 0, rehearsed: x.rehearsed || 0 });
    }
    var people = [];
    Object.keys(st.lists).forEach(function (k) { var L = st.lists[k]; L.rows.forEach(function (r) { people.push({ r: r, list: L }); }); });
    function by(sv) { return people.filter(function (x) { return x.r.status === sv; }).map(function (x) { return { email: x.r.email, first: x.r.first, company: x.r.company, list: x.list.name, practice: x.list.practice, at: x.r.at || null }; }); }
    var due = 0;
    Object.keys(st.campaigns).forEach(function (k) {
      var c = st.campaigns[k];
      if (c.status !== 'running' && c.status !== 'rehearsal') return;
      Object.keys(c.people || {}).forEach(function (e) { var r = c.people[e]; var nx = c.steps[r.step + 1]; if (nx && now >= r.last + nx.wait * 86400e3) due++; });
    });
    var total = 0; meter.forEach(function (m) { total += m.sent; });
    return { day: ymd, window: windowNow(set, now), meter: meter, total: { sent: total, cap: set.caps.total }, follow: { sent: d.follow || 0, cap: set.followCap }, replies: by('replied'), bounces: by('bounced'), unsubs: by('unsub'), due: due, last14: last14, activity: st.activity.slice(0, 30) };
  }

  // Practice rows for the seeded practice list. example.com addresses only: no real person, ever.
  function practiceRows() {
    var first = ['Kai', 'Leilani', 'Noa', 'Malia', 'Keoni', 'Ana', 'Makoa', 'Iris'];
    return first.map(function (f, i) {
      return { email: f.toLowerCase() + '.sample' + (i + 1) + '@example.com', first: f, name: f + ' Sample', company: 'Sample Resort ' + (i + 1), city: 'Sample Town', island: ['Kauaʻi', 'Maui', 'Oʻahu', 'Hawaiʻi Island'][i % 4], title: 'General Manager' };
    });
  }

  var api = {
    SITE: SITE, SEGMENTS: SEGMENTS, SEG_KEYS: SEG_KEYS, segOf: segOf, PLAYS: PLAYS, PLAYS_NOTE: PLAYS_NOTE, DEFAULTS: DEFAULTS, settingsOf: settingsOf,
    hst: hst, dayKey: dayKey, addDays: addDays, atHst: atHst, windowNow: windowNow, spreadAllowed: spreadAllowed,
    lower: lower, validEmail: validEmail, sharedInbox: sharedInbox, exampleAddress: exampleAddress, b64: b64, unb64: unb64, hashOf: hashOf,
    rowProblem: rowProblem, WHY: WHY, FIELDS: FIELDS, usedFields: usedFields, fill: fill, lint: lint, blocked: blocked,
    tagFor: tagFor, tagLinks: tagLinks, unsubLink: unsubLink, compose: compose, message: message, listPaused: listPaused,
    csv: csv, mapColumns: mapColumns, cleanRow: cleanRow, rowsFromCsv: rowsFromCsv,
    emptyState: emptyState, apply: apply, plan: plan, record: record, run: run, today: today, practiceRows: practiceRows
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.OSSalesCore = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
