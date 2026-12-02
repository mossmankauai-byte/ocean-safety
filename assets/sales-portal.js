/* OceanSafe Outreach: the staff sales panel on /sales (the Company Map), for Andy and Nick.
 *
 * Mounted by the /sales unlock page: after the map decrypts, it appends this script. The script adds an
 * "Outreach" button to the map, and opens full screen on the button or on /sales#outreach.
 *
 * Sign-in is the Company Map password the unlock page already keeps on this device: the panel sends
 * SHA-256("os-sales:" + password) to /api/os-sales (the os-sales Worker, backend-sales/). Until that Worker
 * is deployed, or if it refuses, the panel runs on a practice copy kept in this browser. Either way
 * nothing sends: see the switches in assets/sales-core.js.
 *
 * The clock is injected: window.OSSalesPortal.mount({ now }) takes a function; the default reads Date.now
 * at this one edge and nowhere else.
 */
(function () {
  'use strict';
  if (window.OSSalesPortal) return;
  var API = '/api/os-sales';
  var LS_PRACTICE = 'osSalesPractice', LS_WHO = 'osSalesWho', LS_MAP = 'osMapKey';
  var C, clock = function () { return Date.now(); };

  var SECTIONS = [
    { id: 'today', label: 'Today', color: '#5CC4DC', icon: 'M12 3v2M12 19v2M4.2 4.2l1.4 1.4M18.4 18.4l1.4 1.4M3 12h2M19 12h2M4.2 19.8l1.4-1.4M18.4 5.6l1.4-1.4M12 8a4 4 0 100 8 4 4 0 000-8z' },
    { id: 'campaigns', label: 'Campaigns', color: '#FF9F6B', icon: 'M3 11l18-8-8 18-2-8-8-2z' },
    { id: 'prospects', label: 'Prospects', color: '#8FB8FF', icon: 'M16 11a4 4 0 10-8 0 4 4 0 008 0zM4 21c0-4 4-6 8-6s8 2 8 6' },
    { id: 'templates', label: 'Templates', color: '#C4A3FF', icon: 'M4 4h16v16H4zM8 9h8M8 13h8M8 17h5' },
    { id: 'replies', label: 'Replies', color: '#FF8FB8', icon: 'M21 12a8 8 0 01-11.6 7.1L4 20l1-4.6A8 8 0 1121 12z' },
    { id: 'rules', label: 'Rules', color: '#F2C14E', icon: 'M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0M14 4v4M8 10v4M16 16v4' },
    { id: 'help', label: 'Help', color: '#A7C4CC', icon: 'M12 21a9 9 0 100-18 9 9 0 000 18zM9.5 9a2.5 2.5 0 114 2c-1 .7-1.5 1.2-1.5 2.5M12 17h0' }
  ];
  var SEC = {}; SECTIONS.forEach(function (s) { SEC[s.id] = s; });

  var S = { mode: null, state: null, today: null, siteSend: false, provider: false, view: 'today', token: null, plan: null, editT: null, editC: null, openList: null, note: '', busy: false };

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function svg(d, size) { return '<svg width="' + (size || 18) + '" height="' + (size || 18) + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="' + d + '"/></svg>'; }
  function who() { try { return localStorage.getItem(LS_WHO) || 'Andy'; } catch (e) { return 'Andy'; } }
  function hstTime(t) { var d = C.hst(t); var h = d.getUTCHours(), m = d.getUTCMinutes(); return ((h + 11) % 12 + 1) + ':' + ('0' + m).slice(-2) + (h < 12 ? ' AM' : ' PM'); }
  function hstDate(t) { return C.hst(t).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', timeZone: 'UTC' }); }
  function hstShort(t) { return C.hst(t).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' }); }
  function hourLabel(h) { return ((h + 11) % 12 + 1) + (h < 12 ? ' AM' : ' PM'); }
  var REASON = { no_list: 'Pick a list first.', no_steps: 'Add at least one step with a template.', template_blocked: 'A template in this campaign breaks a rule. Fix it on Templates.', pause_first: 'Pause the campaign before editing it.', list_in_use: 'A running campaign uses this list.', no_address: 'Add the mailing address first. Every email must carry one.', site_switch_off: 'The site switch is off, so the owner switch stays off.', no_person: 'That address is not on any list.', bad_status: 'Pick replied, bounced or unsubscribed.', forbidden: 'Sign-in expired. Reopen the Company Map.', busy: 'Someone else saved at the same moment. Try again.' };

  /* ── data: the Worker when it answers, else a practice copy in this browser ── */
  async function sha(s) {
    var b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)), a = new Uint8Array(b), h = '';
    for (var i = 0; i < a.length; i++) h += ('0' + a[i].toString(16)).slice(-2);
    return h;
  }
  async function call(path, method, body) {
    var r = await fetch(API + path, { method: method, cache: 'no-store', headers: { 'Authorization': 'Bearer ' + S.token, 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
    var j = await r.json().catch(function () { return null; });
    if (!j) throw Object.assign(new Error('bad'), { reason: 'unreachable' });
    if (!j.ok) throw Object.assign(new Error(j.reason), { reason: j.reason });
    return j;
  }
  function seedPractice(now) {
    var st = C.emptyState();
    C.apply(st, { type: 'list.save', name: 'Practice hotels (example.com only)', segment: 'hotel', practice: true, rows: C.practiceRows() }, now);
    var t1 = C.apply(st, { type: 'template.save', name: 'Hotel first note', segment: 'hotel', subject: 'Ocean conditions for {{company}} guests',
      body: 'Hi {{first}},\n\nI run OceanSafe, a free app that shows today’s beach and ocean conditions on Kauaʻi, Maui, Oʻahu and Hawaiʻi Island. Guests ask the front desk which beach is calm today, and this puts today’s conditions on their phone.\n\nWould a QR card for your desk help? Reply and I’ll set you up.\n\n{{sender}}\n(808) 975-2054' }, now).id;
    var t2 = C.apply(st, { type: 'template.save', name: 'Hotel follow up', segment: 'hotel', subject: 'Ocean conditions for {{company}} guests',
      body: 'Hi {{first}},\n\nOne more note in case the first got buried. Happy to send a QR card for the desk at {{company}}. Reply and I’ll set you up.\n\n{{sender}}\n(808) 975-2054' }, now).id;
    C.apply(st, { type: 'campaign.save', name: 'Practice: hotel desks', listId: Object.keys(st.lists)[0], steps: [{ templateId: t1 }, { templateId: t2, wait: 4 }] }, now);
    st.activity = [{ at: now, text: 'Practice copy started in this browser. Nothing here can send.' }];
    return st;
  }
  var Local = {
    load: function () {
      var st = null;
      try { st = JSON.parse(localStorage.getItem(LS_PRACTICE) || 'null'); } catch (e) {}
      if (!st || st.v !== 1) { st = seedPractice(clock()); Local.save(st); }
      return st;
    },
    save: function (st) { try { localStorage.setItem(LS_PRACTICE, JSON.stringify(st)); } catch (e) {} },
    hashes: async function (st) { var m = {}; for (var k in st.lists) for (var i = 0; i < st.lists[k].rows.length; i++) { var e = st.lists[k].rows[i].email; if (!m[e]) m[e] = await C.hashOf(e); } return m; }
  };
  async function refresh() {
    if (S.mode === 'live') {
      var j = await call('/state', 'GET');
      S.state = j.state; S.today = j.today; S.siteSend = j.siteSend; S.provider = j.provider;
    } else {
      S.state = Local.load(); S.today = C.today(S.state, clock()); S.siteSend = false; S.provider = false;
    }
  }
  async function act(a) {
    try {
      if (S.mode === 'live') {
        var j = await call('/act', 'POST', { action: a, who: who() });
        S.state = j.state; S.today = j.today;
        return j.out || {};
      }
      var st = Local.load(), ctx = { siteSend: false };
      if (a.type === 'list.save') a.practice = true;   // the practice copy only holds practice lists
      if (a.email && (a.type === 'dnc.add' || a.status === 'unsub')) ctx.hash = await C.hashOf(a.email);
      var out = C.apply(st, a, clock(), ctx);
      if (st.activity[0]) st.activity[0].who = who();
      Local.save(st); S.state = st; S.today = C.today(st, clock());
      return out;
    } catch (e) { flash(REASON[e.reason] || ('Could not save (' + (e.reason || 'error') + ').')); return null; }
  }
  async function rehearse() {
    var now = clock();
    if (S.mode === 'live') { S.plan = (await call('/plan', 'POST')).plan; return; }
    var st = Local.load(), h = await Local.hashes(st);
    var r = await C.run(st, now, { siteSend: false }, h, null);   // no sender is passed: it cannot send
    Local.save(st); S.state = st; S.today = C.today(st, now); S.plan = r.plan;
  }

  /* ── styles, scoped under .oss ── */
  var CSS = '.oss{position:fixed;inset:0;z-index:2147483000;display:none;background:#0A2731;color:#EAF5F8;font:14px/1.5 -apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,Helvetica,Arial,sans-serif;-webkit-font-smoothing:antialiased}'
    + '.oss.on{display:flex}.oss *{box-sizing:border-box}.oss button,.oss input,.oss select,.oss textarea{font:inherit;color:inherit}'
    + '.oss-rail{width:212px;flex:none;background:#08202A;border-right:1px solid rgba(255,255,255,.08);padding:16px 10px;display:flex;flex-direction:column;gap:2px;overflow:auto}'
    + '.oss-brand{display:flex;align-items:center;gap:10px;padding:4px 8px 14px;font-weight:700;font-size:15px}.oss-brand img{width:28px;height:28px;border-radius:8px}'
    + '.oss-nav{display:flex;align-items:center;gap:10px;width:100%;border:0;background:none;padding:9px 10px;border-radius:10px;cursor:pointer;text-align:left;color:#B9D3DB}'
    + '.oss-nav:hover{background:rgba(255,255,255,.05)}.oss-nav.on{background:rgba(255,255,255,.08);color:#fff;box-shadow:inset 3px 0 0 var(--c)}.oss-nav svg{color:var(--c)}'
    + '.oss-who{margin-top:auto;padding:12px 8px 4px;font-size:12px;color:#8FB3BF}.oss-who select{margin-top:4px;width:100%;background:#103543;border:1px solid rgba(255,255,255,.14);border-radius:8px;padding:6px}'
    + '.oss-back{margin-top:8px;border:1px solid rgba(255,255,255,.16);background:none;border-radius:10px;padding:8px 10px;cursor:pointer;color:#B9D3DB;width:100%}'
    + '.oss-main{flex:1;overflow:auto;padding:22px 28px 60px}.oss-main h1{font-size:22px;margin:0 0 2px;color:#fff}.oss-sub{color:#8FB3BF;margin:0 0 16px}'
    + '.oss h2{font-size:15px;margin:0 0 10px;color:#fff;display:flex;align-items:center;gap:8px}.oss h2 svg{color:var(--c,#5CC4DC)}'
    + '.oss-card{background:#103543;border:1px solid rgba(255,255,255,.1);border-radius:14px;padding:16px;margin-bottom:14px}'
    + '.oss-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:14px}.oss-grid>.oss-card{margin:0}'
    + '.oss-kpis{display:grid;grid-template-columns:repeat(4,1fr);gap:12px;margin-bottom:14px}.oss-kpi{background:#103543;border:1px solid rgba(255,255,255,.1);border-radius:14px;padding:14px;cursor:pointer}'
    + '.oss-kpi b{display:block;font-size:26px;color:#fff;line-height:1.1}.oss-kpi span{color:#8FB3BF;font-size:12.5px}'
    + '.oss-banner{display:flex;gap:12px;align-items:flex-start;background:#2A3A1C;border:1px solid #F2C14E66;border-radius:14px;padding:12px 14px;margin-bottom:14px}.oss-banner svg{color:#F2C14E;flex:none;margin-top:2px}'
    + '.oss-banner b{color:#F7D98A}.oss-banner ul{margin:4px 0 0;padding-left:18px;color:#D9E6C8}'
    + '.oss-steps{display:grid;grid-template-columns:repeat(3,1fr);gap:10px}.oss-step{border:1px solid rgba(255,255,255,.12);border-radius:12px;padding:12px;cursor:pointer;background:rgba(255,255,255,.02)}'
    + '.oss-step i{font-style:normal;display:inline-flex;width:22px;height:22px;border-radius:50%;align-items:center;justify-content:center;background:#15495a;margin-right:6px;font-size:12px}.oss-step.done i{background:#2E7D5B}.oss-step p{margin:6px 0 0;color:#8FB3BF;font-size:12.5px}'
    + '.oss-bar{height:8px;border-radius:6px;background:rgba(255,255,255,.08);overflow:hidden;position:relative}.oss-bar>span{position:absolute;left:0;top:0;bottom:0;background:var(--c,#5CC4DC);border-radius:6px}'
    + '.oss-meter{display:grid;grid-template-columns:170px 1fr 56px;gap:10px;align-items:center;margin:7px 0;font-size:13px}.oss-meter em{font-style:normal;color:#8FB3BF;text-align:right}'
    + '.oss-win{position:relative;height:30px;border-radius:8px;background:rgba(255,255,255,.06);margin:8px 0 4px}.oss-win>span{position:absolute;top:0;bottom:0;background:#5CC4DC33;border-left:2px solid #5CC4DC;border-right:2px solid #5CC4DC}.oss-win>i{position:absolute;top:-3px;bottom:-3px;width:2px;background:#fff}'
    + '.oss-ticks{display:flex;justify-content:space-between;color:#8FB3BF;font-size:11.5px}'
    + '.oss-list{list-style:none;margin:0;padding:0}.oss-list li{padding:8px 0;border-top:1px solid rgba(255,255,255,.07);display:flex;gap:10px;justify-content:space-between}.oss-list li:first-child{border-top:0}.oss-list small{color:#8FB3BF}'
    + '.oss-empty{color:#8FB3BF;font-size:13px;margin:0}'
    + '.oss table{width:100%;border-collapse:collapse;font-size:13px}.oss th{text-align:left;color:#8FB3BF;font-weight:600;padding:6px 8px;border-bottom:1px solid rgba(255,255,255,.1)}.oss td{padding:8px;border-bottom:1px solid rgba(255,255,255,.06);vertical-align:top}'
    + '.oss-btn{border:0;border-radius:10px;padding:8px 13px;cursor:pointer;background:#5CC4DC;color:#06232c;font-weight:700}.oss-btn.ghost{background:none;border:1px solid rgba(255,255,255,.2);color:#EAF5F8;font-weight:500}.oss-btn[disabled]{opacity:.45;cursor:not-allowed}'
    + '.oss-row{display:flex;gap:8px;flex-wrap:wrap;align-items:center}.oss label{display:block;font-size:12.5px;color:#8FB3BF;margin:10px 0 4px}'
    + '.oss input[type=text],.oss input[type=email],.oss input[type=number],.oss select,.oss textarea{width:100%;background:#15495a;border:1px solid rgba(255,255,255,.16);border-radius:9px;padding:8px 10px;outline:none}.oss textarea{min-height:150px;resize:vertical}'
    + '.oss input:focus,.oss select:focus,.oss textarea:focus{border-color:#5CC4DC}'
    + '.oss-pill{display:inline-block;padding:1px 8px;border-radius:20px;font-size:11.5px;background:rgba(255,255,255,.08);color:#B9D3DB}.oss-pill.run{background:#2E7D5B;color:#fff}.oss-pill.reh{background:#5CC4DC33;color:#BFEAF3}.oss-pill.bad{background:#7A2E26;color:#FFD0C8}'
    + '.oss-issue{font-size:12.5px;padding:6px 9px;border-radius:8px;margin:4px 0;background:#7A2E2633;color:#FFC2B8}.oss-issue.warn{background:#F2C14E22;color:#F7D98A}'
    + '.oss pre{white-space:pre-wrap;background:#0A2731;border:1px solid rgba(255,255,255,.08);border-radius:10px;padding:12px;font:12.5px/1.5 ui-monospace,Menlo,monospace;color:#D7E8EE;margin:6px 0 0}'
    + '.oss-flash{position:fixed;left:50%;bottom:22px;transform:translateX(-50%);background:#fff;color:#06232c;padding:10px 16px;border-radius:10px;font-weight:600;box-shadow:0 10px 30px rgba(0,0,0,.4);z-index:2147483001}'
    + '.oss-faq summary{cursor:pointer;padding:8px 0;font-weight:600}.oss-faq p{margin:0 0 10px;color:#B9D3DB}'
    + '.oss-launch{position:fixed;right:16px;bottom:16px;z-index:2147482999;display:flex;align-items:center;gap:8px;border:0;border-radius:999px;padding:11px 16px;background:#5CC4DC;color:#06232c;font:700 14px -apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;cursor:pointer;box-shadow:0 8px 24px rgba(0,0,0,.35)}'
    + '@media (max-width:760px){.oss.on{flex-direction:column}.oss-rail{width:auto;flex-direction:row;align-items:center;flex:none;overflow-x:auto;padding:8px;border-right:0;border-bottom:1px solid rgba(255,255,255,.08)}.oss-brand,.oss-who{display:none}.oss-nav{width:auto;white-space:nowrap}.oss-back{width:auto;margin:0}'
    + '.oss-main{padding:16px 14px 60px}.oss-kpis{grid-template-columns:repeat(2,1fr)}.oss-steps{grid-template-columns:1fr}.oss-meter{grid-template-columns:110px 1fr 48px}.oss table{display:block;overflow-x:auto}}';

  /* ── views ── */
  function head(title, sub) { return '<h1>' + esc(title) + '</h1><p class="oss-sub">' + sub + '</p>'; }
  function h2(sec, text) { return '<h2 style="--c:' + SEC[sec].color + '">' + svg(SEC[sec].icon, 16) + esc(text) + '</h2>'; }

  function rehearsalBanner() {
    var set = S.state.settings, why = [];
    if (S.mode !== 'live') why.push('This is a practice copy in this browser. The sales backend is not connected yet.');
    if (!S.siteSend) why.push('Site switch is off (Nick turns it on in backend-sales/wrangler.toml).');
    if (!set.live) why.push('Owner switch is off (Rules).');
    if (!set.address) why.push('No mailing address yet (Rules). Every email needs one.');
    if (S.mode === 'live' && !S.provider) why.push('No mail provider key is set.');
    if (!why.length) return '';
    return '<div class="oss-banner" role="status">' + svg('M12 9v4M12 17h0M10.3 3.9L1.8 18a2 2 0 001.7 3h17a2 2 0 001.7-3L13.7 3.9a2 2 0 00-3.4 0z') + '<div><b>Rehearsal mode. Nothing sends.</b><ul>' + why.map(function (w) { return '<li>' + esc(w) + '</li>'; }).join('') + '</ul></div></div>';
  }

  function vToday() {
    var t = S.today, st = S.state, now = clock(), w = t.window, set = st.settings;
    var lists = Object.keys(st.lists).length, temps = Object.keys(st.templates).filter(function (k) { return !C.blocked(st.templates[k].issues || []); }).length;
    var camps = Object.keys(st.campaigns).filter(function (k) { return st.campaigns[k].status === 'rehearsal' || st.campaigns[k].status === 'running'; }).length;
    var steps = [['prospects', 'Add a list', 'Paste a CSV. Practice lists take example.com addresses only.', lists > 0], ['templates', 'Write a template', 'The rules check every word as you type.', temps > 0], ['campaigns', 'Build a campaign and rehearse it', 'See exactly what would go out, and when.', camps > 0]];
    var h = head('Today', esc(hstDate(now)) + ' · ' + esc(hstTime(now)) + ' Hawaii');
    h += rehearsalBanner();
    if (steps.some(function (s) { return !s[3]; })) {
      h += '<section class="oss-card">' + h2('today', 'Get set up in 3 steps') + '<div class="oss-steps">' + steps.map(function (s, i) {
        return '<div class="oss-step' + (s[3] ? ' done' : '') + '" role="button" tabindex="0" data-go="' + s[0] + '"><i>' + (s[3] ? svg('M5 12l5 5L20 7', 13) : (i + 1)) + '</i><b>' + esc(s[1]) + '</b><p>' + esc(s[2]) + '</p></div>';
      }).join('') + '</div></section>';
    }
    h += '<div class="oss-kpis">' + [['replies', t.replies.length, 'Replies'], ['campaigns', t.due, 'Follow ups due'], ['replies', t.bounces.length, 'Bounces'], ['replies', t.unsubs.length, 'Unsubscribes']].map(function (k) {
      return '<div class="oss-kpi" role="button" tabindex="0" data-go="' + k[0] + '"><b>' + k[1] + '</b><span>' + k[2] + '</span></div>';
    }).join('') + '</div>';
    // send window
    var span = (w.end - w.start), dayStart = C.atHst(t.day, 6), dayEnd = C.atHst(t.day, 18), len = dayEnd - dayStart;
    var left = 100 * (w.start - dayStart) / len, width = 100 * span / len, nowPos = Math.max(0, Math.min(100, 100 * (now - dayStart) / len));
    var status = w.open ? 'Open now, closes ' + hstTime(w.end) : (w.next ? 'Closed. Opens ' + hstShort(w.next) + ', ' + hstTime(w.next) : 'Closed');
    h += '<div class="oss-grid"><section class="oss-card">' + h2('today', 'Send window') + '<div class="oss-sub" style="margin:0">' + esc(status) + ' · weekdays ' + hourLabel(set.window.start) + ' to ' + hourLabel(set.window.end) + ' Hawaii</div>'
      + '<div class="oss-win" aria-hidden="true"><span style="left:' + left + '%;width:' + width + '%"></span><i style="left:' + nowPos + '%"></i></div><div class="oss-ticks"><span>6 AM</span><span>9 AM</span><span>Noon</span><span>3 PM</span><span>6 PM</span></div></section>';
    h += '<section class="oss-card">' + h2('today', 'Daily send meter') + '<div class="oss-meter"><b>All segments</b><div class="oss-bar"><span style="width:' + (t.total.cap ? 100 * t.total.sent / t.total.cap : 0) + '%"></span></div><em>' + t.total.sent + ' of ' + t.total.cap + '</em></div>'
      + t.meter.map(function (m) { return '<div class="oss-meter"><span>' + esc(m.label) + '</span><div class="oss-bar"><span style="width:' + (m.cap ? 100 * m.sent / m.cap : 0) + '%"></span></div><em>' + m.sent + ' of ' + m.cap + '</em></div>'; }).join('')
      + '<div class="oss-meter"><span>Follow ups</span><div class="oss-bar"><span style="width:' + (t.follow.cap ? 100 * t.follow.sent / t.follow.cap : 0) + '%;--c:#FF9F6B"></span></div><em>' + t.follow.sent + ' of ' + t.follow.cap + '</em></div></section></div>';
    // replies + follow ups lists
    h += '<div class="oss-grid" style="margin-top:14px"><section class="oss-card">' + h2('replies', 'Replies to answer') + peopleList(t.replies, 'No replies yet.') + '</section>'
      + '<section class="oss-card">' + h2('campaigns', 'Follow ups') + '<p class="oss-empty">' + (t.due ? t.due + ' due now. They go out inside the window, under the follow up cap.' : 'None due. A follow up waits its days, and stops the moment someone replies.') + '</p></section>'
      + '<section class="oss-card">' + h2('replies', 'Bounces') + peopleList(t.bounces, 'No bounces. A list pauses itself past 3%.') + '</section>'
      + '<section class="oss-card">' + h2('replies', 'Unsubscribes') + peopleList(t.unsubs, 'None. Every email carries a one click unsubscribe link.') + '</section></div>';
    // last 14 days
    var max = Math.max(1, Math.max.apply(null, t.last14.map(function (d) { return d.sent + d.follow + d.rehearsed; })));
    var bw = 100 / 14;
    var bars = t.last14.map(function (d, i) {
      var a = 70 * (d.sent + d.follow) / max, r = 70 * d.rehearsed / max;
      return '<rect x="' + (i * bw + 1) + '%" y="' + (80 - a - r) + '" width="' + (bw - 2) + '%" height="' + r + '" fill="#5CC4DC" opacity=".35"><title>' + esc(d.day) + ': ' + d.rehearsed + ' rehearsed</title></rect>'
        + '<rect x="' + (i * bw + 1) + '%" y="' + (80 - a) + '" width="' + (bw - 2) + '%" height="' + a + '" fill="#5CC4DC"><title>' + esc(d.day) + ': ' + (d.sent + d.follow) + ' sent, ' + d.replied + ' replies</title></rect>';
    }).join('');
    var any = t.last14.some(function (d) { return d.sent + d.follow + d.rehearsed; });
    h += '<div class="oss-grid" style="margin-top:14px"><section class="oss-card">' + h2('today', 'Last 14 days') + (any ? '<svg width="100%" height="86" role="img" aria-label="Emails per day, last 14 days">' + bars + '</svg><div class="oss-ticks"><span>' + esc(t.last14[0].day.slice(5)) + '</span><span>Solid: sent · light: rehearsed</span><span>' + esc(t.last14[13].day.slice(5)) + '</span></div>' : '<p class="oss-empty">Nothing sent or rehearsed in the last 14 days.</p>') + '</section>';
    h += '<section class="oss-card">' + h2('today', 'Plays that work') + (C.PLAYS.length ? '' : '<p class="oss-empty">' + esc(C.PLAYS_NOTE) + '</p>') + '</section></div>';
    h += '<section class="oss-card" style="margin-top:14px">' + h2('today', 'Activity') + (t.activity.length ? '<ul class="oss-list">' + t.activity.map(function (a) { return '<li><span>' + esc(a.text) + (a.who ? ' <small>· ' + esc(a.who) + '</small>' : '') + '</span><small>' + esc(hstShort(a.at)) + ', ' + esc(hstTime(a.at)) + '</small></li>'; }).join('') + '</ul>' : '<p class="oss-empty">Nothing yet.</p>') + '</section>';
    return h;
  }
  function peopleList(arr, empty) {
    if (!arr.length) return '<p class="oss-empty">' + esc(empty) + '</p>';
    return '<ul class="oss-list">' + arr.slice(0, 8).map(function (p) { return '<li><span>' + esc(p.first) + (p.company ? ' <small>' + esc(p.company) + '</small>' : '') + '</span><small>' + esc(p.list) + '</small></li>'; }).join('') + '</ul>';
  }

  function statusPill(s) { return '<span class="oss-pill ' + (s === 'running' ? 'run' : s === 'rehearsal' ? 'reh' : '') + '">' + esc(s === 'rehearsal' ? 'rehearsing' : s) + '</span>'; }
  function vCampaigns() {
    var st = S.state, ids = Object.keys(st.campaigns), h = head('Campaigns', 'A campaign is one list and up to four emails. Practice lists only rehearse.') + rehearsalBanner();
    h += '<section class="oss-card"><div class="oss-row" style="justify-content:space-between">' + h2('campaigns', 'Your campaigns') + '<div class="oss-row"><button class="oss-btn ghost" data-do="rehearse">Rehearse a run now</button><button class="oss-btn" data-do="newC">New campaign</button></div></div>';
    h += ids.length ? '<table><thead><tr><th>Name</th><th>Segment</th><th>List</th><th>Steps</th><th>Status</th><th></th></tr></thead><tbody>' + ids.map(function (k) {
      var c = st.campaigns[k], L = st.lists[c.listId];
      var btn = c.status === 'draft' ? '<button class="oss-btn" data-do="launch" data-id="' + k + '">' + (c.practice ? 'Rehearse' : 'Launch') + '</button>' : c.status === 'paused' ? '<button class="oss-btn ghost" data-do="resume" data-id="' + k + '">Resume</button>' : '<button class="oss-btn ghost" data-do="pause" data-id="' + k + '">Pause</button>';
      return '<tr><td><b>' + esc(c.name) + '</b>' + (c.practice ? ' <span class="oss-pill">practice</span>' : '') + '</td><td>' + esc(C.SEGMENTS[c.segment].label) + '</td><td>' + esc(L ? L.name : 'missing') + '</td><td>' + c.steps.length + '</td><td>' + statusPill(c.status) + '</td><td class="oss-row">' + btn + (c.status !== 'running' ? '<button class="oss-btn ghost" data-do="editC" data-id="' + k + '">Edit</button>' : '') + '</td></tr>';
    }).join('') + '</tbody></table>' : '<p class="oss-empty">No campaigns yet.</p>';
    h += '</section>';
    if (S.editC) h += campaignForm();
    if (S.plan) h += planCard();
    return h;
  }
  function campaignForm() {
    var st = S.state, c = S.editC.id ? st.campaigns[S.editC.id] : null, steps = S.editC.steps;
    var lists = Object.keys(st.lists), temps = Object.keys(st.templates);
    var h = '<section class="oss-card">' + h2('campaigns', c ? 'Edit ' + c.name : 'New campaign');
    h += '<label for="oss-cn">Name</label><input type="text" id="oss-cn" value="' + esc(S.editC.name) + '">';
    h += '<label for="oss-cl">List</label><select id="oss-cl">' + lists.map(function (k) { var L = st.lists[k]; return '<option value="' + k + '"' + (S.editC.listId === k ? ' selected' : '') + '>' + esc(L.name) + ' · ' + esc(C.SEGMENTS[L.segment].label) + (L.practice ? ' · practice' : '') + '</option>'; }).join('') + '</select>';
    h += steps.map(function (s, i) {
      return '<label>Step ' + (i + 1) + (i ? ', after ' : '') + (i ? '<input type="number" min="2" max="21" data-wait="' + i + '" value="' + s.wait + '" style="width:64px;display:inline-block;margin:0 4px"> days with no reply' : ': first email') + '</label><select data-step="' + i + '">' + temps.map(function (k) { var t = st.templates[k]; return '<option value="' + k + '"' + (s.templateId === k ? ' selected' : '') + '>' + esc(t.name) + (C.blocked(t.issues || []) ? ' (fix a rule first)' : '') + '</option>'; }).join('') + '</select>';
    }).join('');
    h += '<div class="oss-row" style="margin-top:12px">' + (steps.length < 4 && temps.length ? '<button class="oss-btn ghost" data-do="addStep">Add a follow up</button>' : '') + (steps.length > 1 ? '<button class="oss-btn ghost" data-do="dropStep">Remove last step</button>' : '') + '<button class="oss-btn" data-do="saveC"' + (lists.length && temps.length ? '' : ' disabled') + '>Save campaign</button><button class="oss-btn ghost" data-do="cancelC">Cancel</button></div>';
    if (!lists.length || !temps.length) h += '<p class="oss-empty" style="margin-top:8px">Add a list and a template first.</p>';
    return h + '</section>';
  }
  function planCard() {
    var p = S.plan, h = '<section class="oss-card">' + h2('campaigns', 'Rehearsal at ' + hstTime(p.at) + ' Hawaii');
    h += '<p class="oss-sub" style="margin:0 0 8px">' + (p.canSend ? 'Every switch is on.' : 'Nothing sends: ' + esc(p.why.join('. ')) + '.') + ' ' + p.items.length + ' email' + (p.items.length === 1 ? '' : 's') + ' would be in this run' + (p.window.open ? '' : ' once the window opens') + '.</p>';
    if (!p.items.length) h += '<p class="oss-empty">No email is due in this run. Caps, the window, waits and replies decide that.</p>';
    h += p.items.slice(0, 6).map(function (i) { return '<details><summary>' + esc(i.first) + ' · ' + esc(i.campaign) + ' · ' + (i.follow ? 'follow up ' + i.step : 'first email') + (i.practice ? ' · practice' : '') + '</summary><pre>Subject: ' + esc(i.subject) + '\n\n' + esc(i.text) + '</pre></details>'; }).join('');
    if (p.skipped.length) h += '<p class="oss-empty" style="margin-top:8px">Held back: ' + p.skipped.slice(0, 5).map(function (s) { return esc(s.why); }).join(', ') + '.</p>';
    return h + '</section>';
  }

  function vProspects() {
    var st = S.state, ids = Object.keys(st.lists), h = head('Prospects', 'Named people only. Shared inboxes, do not contact and anyone already emailed are held back.') + rehearsalBanner();
    h += '<section class="oss-card">' + h2('prospects', 'Lists') + (ids.length ? '<table><thead><tr><th>List</th><th>Segment</th><th>People</th><th>Ready</th><th>Held back</th><th></th></tr></thead><tbody>' + ids.map(function (k) {
      var L = st.lists[k], bad = L.rows.filter(function (r) { return r.problem; }).length;
      return '<tr><td><b>' + esc(L.name) + '</b>' + (L.practice ? ' <span class="oss-pill">practice</span>' : '') + '</td><td>' + esc(C.SEGMENTS[L.segment].label) + '</td><td>' + L.rows.length + '</td><td>' + (L.rows.length - bad) + '</td><td>' + (bad ? '<span class="oss-pill bad">' + bad + '</span>' : '0') + '</td><td><button class="oss-btn ghost" data-do="openList" data-id="' + k + '">' + (S.openList === k ? 'Close' : 'Open') + '</button></td></tr>';
    }).join('') + '</tbody></table>' : '<p class="oss-empty">No lists yet.</p>') + '</section>';
    if (S.openList && st.lists[S.openList]) {
      var L = st.lists[S.openList];
      h += '<section class="oss-card">' + h2('prospects', L.name) + '<p class="oss-sub" style="margin:0 0 8px">' + esc(C.SEGMENTS[L.segment].note) + '</p><table><thead><tr><th>First</th><th>Company</th><th>Email</th><th>Status</th></tr></thead><tbody>' + L.rows.slice(0, 200).map(function (r) {
        return '<tr><td>' + esc(r.first) + '</td><td>' + esc(r.company) + '</td><td>' + esc(r.email) + '</td><td>' + (r.problem ? '<span class="oss-pill bad">' + esc(C.WHY[r.problem]) + '</span>' : esc(r.status)) + '</td></tr>';
      }).join('') + '</tbody></table></section>';
    }
    var practiceOnly = S.mode !== 'live';
    h += '<section class="oss-card">' + h2('prospects', 'Add a list') + '<label for="oss-ln">Name</label><input type="text" id="oss-ln" placeholder="Kauaʻi hotels, December">'
      + '<label for="oss-ls">Segment</label><select id="oss-ls">' + C.SEG_KEYS.map(function (k) { return '<option value="' + k + '">' + esc(C.SEGMENTS[k].label) + '</option>'; }).join('') + '</select>'
      + '<label><input type="checkbox" id="oss-lp" checked' + (practiceOnly ? ' disabled' : '') + '> Practice list (example.com addresses only, never sends)' + (practiceOnly ? '. The practice copy only holds practice lists.' : '') + '</label>'
      + '<label for="oss-lc">Paste a CSV with a header row (email, first name, company, city, island, title)</label><textarea id="oss-lc" placeholder="email,first name,company\nkai.sample@example.com,Kai,Sample Resort"></textarea>'
      + '<div class="oss-row" style="margin-top:10px"><button class="oss-btn" data-do="saveL">Add list</button></div></section>';
    return h;
  }

  function vTemplates() {
    var st = S.state, ids = Object.keys(st.templates), h = head('Templates', 'Merge fields: ' + C.FIELDS.map(function (f) { return '{{' + f + '}}'; }).join(' ') + '. The footer, mailing address and unsubscribe link are added for you.') + rehearsalBanner();
    h += '<section class="oss-card"><div class="oss-row" style="justify-content:space-between">' + h2('templates', 'Templates') + '<button class="oss-btn" data-do="newT">New template</button></div>' + (ids.length ? '<table><thead><tr><th>Name</th><th>Segment</th><th>Subject</th><th>Rules</th><th></th></tr></thead><tbody>' + ids.map(function (k) {
      var t = st.templates[k], b = C.blocked(t.issues || []);
      return '<tr><td><b>' + esc(t.name) + '</b></td><td>' + esc(C.SEGMENTS[t.segment].label) + '</td><td>' + esc(t.subject) + '</td><td>' + (b ? '<span class="oss-pill bad">fix</span>' : '<span class="oss-pill">ok</span>') + '</td><td><button class="oss-btn ghost" data-do="editT" data-id="' + k + '">Edit</button></td></tr>';
    }).join('') + '</tbody></table>' : '<p class="oss-empty">No templates yet.</p>') + '</section>';
    if (S.editT) {
      var t = S.editT;
      h += '<section class="oss-card">' + h2('templates', t.id ? 'Edit ' + t.name : 'New template') + '<label for="oss-tn">Name</label><input type="text" id="oss-tn" value="' + esc(t.name) + '">'
        + '<label for="oss-tg">Segment</label><select id="oss-tg">' + C.SEG_KEYS.map(function (k) { return '<option value="' + k + '"' + (t.segment === k ? ' selected' : '') + '>' + esc(C.SEGMENTS[k].label) + '</option>'; }).join('') + '</select>'
        + '<label for="oss-ts">Subject</label><input type="text" id="oss-ts" value="' + esc(t.subject) + '">'
        + '<label for="oss-tb">Body</label><textarea id="oss-tb">' + esc(t.body) + '</textarea>'
        + '<div id="oss-lint"></div><div class="oss-row" style="margin-top:10px"><button class="oss-btn" data-do="saveT">Save template</button><button class="oss-btn ghost" data-do="cancelT">Cancel</button>' + (t.id ? '<button class="oss-btn ghost" data-do="delT">Delete</button>' : '') + '</div>'
        + '<label>Preview with a practice row</label><pre id="oss-prev"></pre></section>';
    }
    return h;
  }
  function liveLint() {
    var s = document.getElementById('oss-ts'), b = document.getElementById('oss-tb'), g = document.getElementById('oss-tg');
    if (!s || !b) return;
    var issues = C.lint(s.value, b.value, g.value), box = document.getElementById('oss-lint');
    box.innerHTML = issues.length ? issues.map(function (i) { return '<div class="oss-issue ' + (i.level === 'warn' ? 'warn' : '') + '">' + esc(i.text) + '</div>'; }).join('') : '<div class="oss-issue warn" style="background:#2E7D5B33;color:#BFF0D6">Passes every rule.</div>';
    var p = Object.assign({}, C.practiceRows()[0], { segment: g.value, tag: C.tagFor(g.value, 1) });
    var c = C.compose({ subject: s.value, body: b.value }, p, C.settingsOf(S.state.settings));
    document.getElementById('oss-prev').textContent = c.ok ? 'Subject: ' + c.subject + '\n\n' + c.text : (c.why === 'missing_field' ? 'Empty merge field: {{' + c.field + '}}' : 'Fix the rules above to see the email.');
  }

  function vReplies() {
    var t = S.today, h = head('Replies', 'Replies land in the sender’s inbox. Mark them here so follow ups stop at once.') + rehearsalBanner();
    h += '<div class="oss-grid"><section class="oss-card">' + h2('replies', 'Replied') + peopleList(t.replies, 'No replies yet.') + '</section><section class="oss-card">' + h2('replies', 'Bounced') + peopleList(t.bounces, 'No bounces.') + '</section><section class="oss-card">' + h2('replies', 'Unsubscribed') + peopleList(t.unsubs, 'None.') + '</section></div>';
    h += '<section class="oss-card" style="margin-top:14px">' + h2('replies', 'Mark someone') + '<label for="oss-me">Email address</label><input type="email" id="oss-me"><label for="oss-ms">What happened</label><select id="oss-ms"><option value="replied">Replied</option><option value="bounced">Bounced</option><option value="unsub">Asked to stop</option></select><div class="oss-row" style="margin-top:10px"><button class="oss-btn" data-do="mark">Save</button></div></section>';
    return h;
  }

  function vRules() {
    var set = S.state.settings, D = C.DEFAULTS, h = head('Rules', 'The team can lower a cap, never raise it past the starting numbers.') + rehearsalBanner();
    h += '<div class="oss-grid"><section class="oss-card">' + h2('rules', 'Switches')
      + '<p><b>Site switch:</b> ' + (S.siteSend ? 'On' : 'Off') + '<br><span class="oss-empty">Nick changes SEND in backend-sales/wrangler.toml and redeploys. Nothing on this page can turn it on.</span></p>'
      + '<label><input type="checkbox" id="oss-live"' + (set.live ? ' checked' : '') + (S.siteSend ? '' : ' disabled') + '> Owner switch: send for real</label>'
      + '<p class="oss-empty">Practice lists never send, whatever the switches say.</p></section>';
    h += '<section class="oss-card">' + h2('rules', 'Daily caps') + '<label>All segments (max ' + D.caps.total + ')</label><input type="number" min="0" max="' + D.caps.total + '" data-cap="total" value="' + set.caps.total + '">'
      + C.SEG_KEYS.map(function (k) { return '<label>' + esc(C.SEGMENTS[k].label) + ' (max ' + D.caps[k] + ')</label><input type="number" min="0" max="' + D.caps[k] + '" data-cap="' + k + '" value="' + set.caps[k] + '">'; }).join('')
      + '<label>Follow ups a day (max ' + D.followCap + ')</label><input type="number" min="0" max="' + D.followCap + '" id="oss-fc" value="' + set.followCap + '"></section>';
    h += '<section class="oss-card">' + h2('rules', 'When it sends') + '<label>Window opens (Hawaii hour, 6 to 16)</label><input type="number" min="6" max="16" id="oss-ws" value="' + set.window.start + '"><label>Window closes (Hawaii hour, 8 to 18)</label><input type="number" min="8" max="18" id="oss-we" value="' + set.window.end + '"><p class="oss-empty">Weekdays only. At most ' + set.perRun + ' first emails each 10 minute run, spread through the day.</p>'
      + '<label for="oss-ad">Mailing address for the footer (required by law before any send)</label><input type="text" id="oss-ad" value="' + esc(set.address) + '" placeholder="Street, town, HI zip">'
      + '<label for="oss-sn">Sender name</label><input type="text" id="oss-sn" value="' + esc(set.sender.name) + '"><label for="oss-st">Sender title</label><input type="text" id="oss-st" value="' + esc(set.sender.title) + '"><p class="oss-empty">Sends from ' + esc(set.sender.from) + '.</p></section>';
    h += '<section class="oss-card">' + h2('rules', 'Do not contact') + '<p class="oss-empty">' + (S.state.dncCount != null ? S.state.dncCount : (S.state.dnc || []).length) + ' addresses. Kept as a one way hash, never the address itself.</p><label for="oss-dn">Add an address</label><input type="email" id="oss-dn"><div class="oss-row" style="margin-top:10px"><button class="oss-btn ghost" data-do="dnc">Add to do not contact</button></div>'
      + '<h2 style="margin-top:16px;--c:#F2C14E">' + svg(SEC.rules.icon, 16) + 'Words rules</h2><ul class="oss-list"><li>No prices, splits or payment links. Prices go on a call.</li><li>No self-serve promises, no "trial" or "pilot". Say "reply and I’ll set you up".</li><li>No efficacy or usage claims.</li><li>Never say what someone opened or clicked.</li><li>Links go to oceansafety.app only. No long dashes.</li></ul></section></div>';
    h += '<div class="oss-row"><button class="oss-btn" data-do="saveR">Save rules</button></div>';
    return h;
  }

  var QUICK = [
    ['Can anything send from here today?', 'No. Three things must all change first: the site switch (Nick, in the Worker settings), the owner switch on Rules, and a mailing address. A practice list never sends even then.'],
    ['What is a practice list?', 'A list that only takes example.com addresses. Campaigns on it rehearse: they move through their steps on the real clock and show each email, but no email leaves.'],
    ['Why is someone held back?', 'Shared inboxes like info@ or reservations@, missing first names, anyone on do not contact, anyone who replied, bounced or pressed unsubscribe, and anyone the team already emailed.'],
    ['Why no prices in templates?', 'Prices come from the pricing canon and are being reworked. Outreach asks for a reply, and the price comes up on a call.'],
    ['Where do replies go?', 'To the sender’s inbox. Mark each one on Replies so that person’s follow ups stop.'],
    ['Why are the caps so small?', 'The July 2026 wave bounced 7 of 9. A new sending domain starts small and grows once bounces stay under 3%.'],
    ['Andy or Nick?', 'Pick your name at the bottom of the menu. It goes on the Activity log next to what you changed.']
  ];
  function vHelp() {
    return head('Help', 'What comes up most.') + '<section class="oss-card oss-faq">' + h2('help', 'Quick answers') + QUICK.map(function (q) { return '<details><summary>' + esc(q[0]) + '</summary><p>' + esc(q[1]) + '</p></details>'; }).join('') + '</section>';
  }

  /* ── shell ── */
  var root, main;
  function flash(t) { var f = document.createElement('div'); f.className = 'oss-flash'; f.textContent = t; document.body.appendChild(f); setTimeout(function () { f.remove(); }, 3200); }
  function render() {
    if (!root || !S.state) return;
    root.querySelectorAll('.oss-nav').forEach(function (b) { b.classList.toggle('on', b.getAttribute('data-go') === S.view); });
    var v = { today: vToday, campaigns: vCampaigns, prospects: vProspects, templates: vTemplates, replies: vReplies, rules: vRules, help: vHelp }[S.view] || vToday;
    main.innerHTML = v();
    main.style.setProperty('--c', SEC[S.view].color);
    if (S.view === 'templates' && S.editT) liveLint();
  }
  function build() {
    var st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
    root = document.createElement('div'); root.className = 'oss'; root.setAttribute('role', 'dialog'); root.setAttribute('aria-label', 'Outreach');
    root.innerHTML = '<nav class="oss-rail" aria-label="Outreach"><div class="oss-brand"><img src="/icons/apple-touch-icon.png" alt="">OceanSafe Outreach</div>'
      + SECTIONS.map(function (s) { return '<button class="oss-nav" data-go="' + s.id + '" style="--c:' + s.color + '">' + svg(s.icon) + esc(s.label) + '</button>'; }).join('')
      + '<div class="oss-who"><label for="oss-who" style="margin:0">Working as</label><select id="oss-who"><option>Andy</option><option>Nick</option></select></div>'
      + '<button class="oss-back" data-do="close">Back to the map</button></nav><main class="oss-main" id="oss-main"></main>';
    document.body.appendChild(root);
    main = root.querySelector('#oss-main');
    var whoSel = root.querySelector('#oss-who'); whoSel.value = who();
    whoSel.addEventListener('change', function () { try { localStorage.setItem(LS_WHO, whoSel.value); } catch (e) {} });
    var btn = document.createElement('button'); btn.className = 'oss-launch'; btn.type = 'button';
    btn.innerHTML = svg(SEC.campaigns.icon, 16) + 'Outreach';
    btn.addEventListener('click', open);
    document.body.appendChild(btn);
    root.addEventListener('click', onClick);
    root.addEventListener('keydown', function (e) { if ((e.key === 'Enter' || e.key === ' ') && e.target.getAttribute('data-go') && e.target.tagName !== 'BUTTON') { e.preventDefault(); go(e.target.getAttribute('data-go')); } if (e.key === 'Escape') close(); });
    root.addEventListener('input', function (e) { if (/^oss-t[sbg]$/.test(e.target.id)) liveLint(); });
    window.addEventListener('hashchange', function () { if (location.hash === '#outreach') open(); });
  }
  function go(v) { S.view = v; S.plan = v === 'campaigns' ? S.plan : null; render(); main.scrollTop = 0; }
  async function open() {
    root.classList.add('on');
    if (location.hash !== '#outreach') history.replaceState(null, '', '#outreach');
    if (!S.state) { main.innerHTML = '<p class="oss-sub">Opening…</p>'; await connect(); }
    else { try { await refresh(); } catch (e) {} }
    render();
  }
  function close() { root.classList.remove('on'); if (location.hash === '#outreach') history.replaceState(null, '', location.pathname + location.search); }
  async function connect() {
    var pw = null;
    try { pw = localStorage.getItem(LS_MAP); } catch (e) {}
    if (pw) {
      S.token = await sha('os-sales:' + pw);
      S.mode = 'live';
      try { await refresh(); return; } catch (e) { S.mode = 'practice'; }
    }
    S.mode = 'practice';
    await refresh();
  }
  function val(id) { var e = document.getElementById(id); return e ? e.value : ''; }
  async function onClick(e) {
    var t = e.target.closest('[data-go],[data-do]');
    if (!t || !root.contains(t)) return;
    if (t.hasAttribute('data-go')) return go(t.getAttribute('data-go'));
    var d = t.getAttribute('data-do'), id = t.getAttribute('data-id'), st = S.state;
    if (S.busy) return;
    S.busy = true;
    try {
      if (d === 'close') close();
      else if (d === 'rehearse') { await rehearse(); }
      else if (d === 'newC') { var tk = Object.keys(st.templates)[0] || ''; S.editC = { name: '', listId: Object.keys(st.lists)[0] || '', steps: [{ templateId: tk, wait: 0 }] }; }
      else if (d === 'editC') { var c = st.campaigns[id]; S.editC = { id: id, name: c.name, listId: c.listId, steps: c.steps.map(function (s) { return { templateId: s.templateId, wait: s.wait }; }) }; }
      else if (d === 'addStep' || d === 'dropStep' || d === 'saveC') {
        S.editC.name = val('oss-cn'); S.editC.listId = val('oss-cl');
        root.querySelectorAll('[data-step]').forEach(function (s) { S.editC.steps[+s.getAttribute('data-step')].templateId = s.value; });
        root.querySelectorAll('[data-wait]').forEach(function (s) { S.editC.steps[+s.getAttribute('data-wait')].wait = +s.value; });
        if (d === 'addStep') S.editC.steps.push({ templateId: Object.keys(st.templates)[0], wait: 4 });
        if (d === 'dropStep') S.editC.steps.pop();
        if (d === 'saveC') { var r = await act({ type: 'campaign.save', id: S.editC.id, name: S.editC.name, listId: S.editC.listId, steps: S.editC.steps }); if (r) { S.editC = null; flash('Campaign saved'); } }
      }
      else if (d === 'cancelC') S.editC = null;
      else if (d === 'launch' || d === 'pause' || d === 'resume') { var r2 = await act({ type: 'campaign.' + d, id: id }); if (r2) flash(d === 'launch' ? (r2.status === 'rehearsal' ? 'Rehearsing. Nothing sends.' : 'Launched. It still waits for every switch.') : d === 'pause' ? 'Paused' : 'Resumed'); }
      else if (d === 'openList') S.openList = S.openList === id ? null : id;
      else if (d === 'saveL') {
        var csvText = val('oss-lc');
        if (!csvText.trim()) { flash('Paste a CSV first.'); }
        else if (!C.rowsFromCsv(csvText).length) { flash('No email column found in the header row.'); }
        else { var cb = document.getElementById('oss-lp'); var r3 = await act({ type: 'list.save', name: val('oss-ln') || 'New list', segment: val('oss-ls'), practice: S.mode !== 'live' || !cb || cb.checked, csv: csvText }); if (r3) { S.openList = r3.id; flash('List added'); } }
      }
      else if (d === 'newT') S.editT = { name: '', segment: 'hotel', subject: '', body: 'Hi {{first}},\n\n\n\n{{sender}}' };
      else if (d === 'editT') { var tt = st.templates[id]; S.editT = { id: id, name: tt.name, segment: tt.segment, subject: tt.subject, body: tt.body }; }
      else if (d === 'cancelT') S.editT = null;
      else if (d === 'saveT') { var r4 = await act({ type: 'template.save', id: S.editT.id, name: val('oss-tn'), segment: val('oss-tg'), subject: val('oss-ts'), body: val('oss-tb') }); if (r4) { S.editT = null; flash(C.blocked(r4.issues || []) ? 'Saved. It cannot be used until the rules pass.' : 'Template saved'); } }
      else if (d === 'delT') { var r5 = await act({ type: 'template.delete', id: S.editT.id }); if (r5) S.editT = null; }
      else if (d === 'mark') { var em = val('oss-me'); if (!C.validEmail(em)) flash('Enter an email address.'); else if (await act({ type: 'person.mark', email: em, status: val('oss-ms') })) flash('Saved'); }
      else if (d === 'dnc') { var dn = val('oss-dn'); if (!C.validEmail(dn)) flash('Enter an email address.'); else if (await act({ type: 'dnc.add', email: dn })) flash('Added to do not contact'); }
      else if (d === 'saveR') {
        var caps = {}; root.querySelectorAll('[data-cap]').forEach(function (i) { caps[i.getAttribute('data-cap')] = +i.value; });
        var live = document.getElementById('oss-live');
        if (await act({ type: 'settings.save', settings: { live: !!(live && live.checked), caps: caps, followCap: +val('oss-fc'), window: { start: +val('oss-ws'), end: +val('oss-we'), days: S.state.settings.window.days }, address: val('oss-ad'), sender: { name: val('oss-sn'), title: val('oss-st') } } })) flash('Rules saved');
      }
    } catch (err) { flash(REASON[err.reason] || 'Something went wrong.'); }
    S.busy = false;
    render();
  }

  function loadCore() {
    if (window.OSSalesCore) return Promise.resolve(window.OSSalesCore);
    return new Promise(function (res, rej) {
      var s = document.createElement('script'); s.src = '/assets/sales-core.js';
      s.onload = function () { res(window.OSSalesCore); }; s.onerror = rej;
      document.head.appendChild(s);
    });
  }
  function mount(opts) {
    if (opts && typeof opts.now === 'function') clock = opts.now;
    return loadCore().then(function (core) {
      C = core;
      if (!root) build();
      if (location.hash === '#outreach') open();
    });
  }
  window.OSSalesPortal = { mount: mount, open: function () { return open(); }, close: close };
  var start = function () { if (!window.OS_SALES_NO_AUTOMOUNT) mount(); };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
