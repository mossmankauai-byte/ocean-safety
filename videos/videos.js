/* OceanSafe videos drawer. Loaded only when a guest taps the video button on the map (see videoTap in index.html),
   so nobody else pays for it. Bump OS_VIDEOS_V in index.html when this file changes.
   Four tabs. "How to use" plays the site hosted tour (assets/video/how-to-use.mp4) with a chapter list that seeks the
   video. "Safety" lists the long guides and the Shorts from the OceanSafe YouTube channel. Those play from
   youtube-nocookie.com and nothing is fetched from YouTube until a guest taps one. "Stories" is for videos about
   Hawaiian heroes. Its list is window.OS_STORIES in index.html. "Flora and fauna" is for native plants and
   animals. To add a video, add a line to SAFE, OS_STORIES or LIFE: yt for a YouTube id, or file for a site hosted one.
   ch = chapter marks: [seconds, title, group]. Tour marks are each step's first caption time in assets/video/how-to-use.vtt, in the order the video plays, guide marks from each
   video's own YouTube description.
   window.osVideoOpen(id, seconds) opens the drawer on one video, for links from other parts of the app. */
(function () {
  'use strict';
  var TOUR = { id: 'tour', t: 'How to use OceanSafe', s: 224, file: 'assets/video/how-to-use', cc: true,
    d: 'A short tour of the app: pick your island, read the pins, open a beach and plan a day.',
    ch: [[0, "Welcome", "Start"], [10, "Lifeguards first", "Start"], [20, "Pick your island", "Start"], [31, "Read the notice once", "Start"], [42, "Today's weather", "Beaches"], [54, "Choose your activity", "Beaches"], [63, "Read the pins", "Beaches"], [73, "Brown water", "Beaches"], [87, "Pick a day", "Plan"], [99, "Your kind of day", "Plan"], [106, "The day it builds", "Plan"], [114, "Save places", "Plan"], [125, "Open a beach", "Beach card"], [130, "The beach card", "Beach card"], [138, "Quick answers", "Beach card"], [147, "Escape a rip", "Safety"], [161, "See the hazards", "Safety"], [167, "Current spots", "Safety"], [172, "Map layers", "Safety"], [180, "Trails, family and town", "More"], [190, "Tours", "More"], [199, "Save and switch", "More"], [205, "Before you go in", "End"], [212, "See you there", "End"]] };
  var SAFE = [
    { id: 'shorebreak', yt: 'v7m-XXVersU', t: 'Shorebreak: why 3 foot waves cause neck injuries', s: 227, th: 'videos/thumbs/v6.jpg',
      ch: [[0, 'The short answer'], [18, 'What is shorebreak?'], [62, 'Who gets hurt in shorebreak?'], [149, 'How do you stay safe in shorebreak?'], [194, 'How to check for shorebreak today'], [209, 'Recap']] },
    { id: 'brown-water', yt: '0ho05SWufvc', t: 'Brown water: can you swim after heavy rain?', s: 217, th: 'videos/thumbs/v5.jpg',
      ch: [[0, 'The short answer'], [21, 'What is brown water?'], [49, 'What is in brown water?'], [91, 'How does brown water make you sick?'], [132, 'How long should you wait after rain?'], [176, 'How to check brown water today'], [198, 'Recap']] },
    { id: 'box-jellyfish', yt: 'Ntn1riQDDDo', t: 'Box jellyfish: when they come and what to do if stung', s: 270, th: 'videos/thumbs/v4.jpg',
      ch: [[0, 'The short answer'], [29, 'When do box jellyfish come to Hawaiʻi?'], [98, 'How does a box jellyfish sting work?'], [130, 'What do you put on a box jellyfish sting?'], [192, 'When is a sting an emergency?'], [212, 'How do I avoid box jellyfish?'], [248, 'Recap']] },
    { id: 'snorkeling', yt: 'DxEV7O9dfhA', t: 'Is snorkeling in Hawaiʻi safe?', s: 288, th: 'videos/thumbs/v3.jpg',
      ch: [[0, 'The short answer'], [45, 'Who drowns while snorkeling in Hawaiʻi?'], [98, 'What happens to snorkelers in calm water?'], [129, 'Why do snorkelers get short of breath?'], [183, 'What if I get short of breath while snorkeling?'], [206, 'How do I snorkel more safely in Hawaiʻi?'], [261, 'Recap']] },
    { id: 'wildlife', yt: 'OiMDxA6iJ7Y', t: 'Wildlife rules: 7 things to know before you go', s: 370, th: 'videos/thumbs/v2.jpg',
      ch: [[0, 'The 7 rules'], [40, 'Is Pele\'s curse real?'], [80, 'Can I take sand, shells or coral home?'], [139, 'How close can I get to a sea turtle?'], [178, 'How close can I get to a monk seal?'], [221, 'Can I swim with dolphins or whales?'], [262, 'What are the rules on Hawaiʻi trails?'], [303, 'How do I show respect when I visit?'], [332, 'Check today\'s conditions'], [348, 'Recap']] },
    { id: 'short-queens-bath', yt: 'WK3r3z6XUug', short: true, t: 'Why is this Kauaʻi pool locked every winter? Queen\'s Bath' },
    { id: 'short-shorebreak', yt: 'baQDDTdv-5E', short: true, t: 'Shorebreak: how big is a dangerous wave?' },
    { id: 'short-box-jellyfish', yt: 'cHbiRqCiIsQ', short: true, t: 'When do box jellyfish come?' },
    { id: 'short-sand', yt: 'HQJx8jPYUWE', short: true, t: 'Can you take sand home from Hawaiʻi?' }
  ];
  var STORIES = window.OS_STORIES || [];   /* the list lives in index.html, the Culture card shows it too */
  var LIFE = [
    { id: 'culture-how-to', file: 'assets/video/culture-how-to', short: true, s: 39, t: 'How to use the Culture layer: native plants and animals by ahupuaʻa' },
    SAFE[4]
  ];
  var TABS = [
    { k: 'tour', l: 'How to use' },
    { k: 'safe', l: 'Safety', h: 'Safety videos', list: SAFE, d: 'Short guides on the hazards visitors ask about most. Every fact in them is from a named public source, shown on screen.' },
    { k: 'stories', l: 'Stories', h: 'Stories', list: STORIES, d: 'Short videos about Hawaiian heroes and the people who shaped these islands.', soon: 'The first stories are being made now. Check back soon.' },
    { k: 'life', l: 'Flora and fauna', h: 'Native flora and fauna', list: LIFE, d: 'The plants and animals that belong to Hawaiʻi, and how to share the shore with them.' }
  ];
  var tabOf = function (k) { for (var i = 0; i < TABS.length; i++) if (TABS[i].k === k) return TABS[i]; return TABS[0]; };
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
  var len = function (s) { return Math.floor(s / 60) + ':' + ('0' + Math.round(s % 60)).slice(-2); };
  var PLAY = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13l11-6.5z" fill="currentColor"/></svg>';
  var X = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>';

  var CSS = '\
#osVid{position:fixed;inset:0;z-index:5000;display:flex;align-items:flex-end;justify-content:center;background:rgba(8,32,44,.55);opacity:0;transition:opacity .2s ease;font-family:"DM Sans",system-ui,sans-serif}\
#osVid.on{opacity:1}#osVid[hidden]{display:none}\
#osVid .ov-w{width:100%;max-width:720px;height:calc(100% - 28px);height:calc(100dvh - 28px);display:flex;flex-direction:column;background:#fdf2d6;color:#0b485b;border-radius:20px 20px 0 0;overflow:hidden;transform:translateY(24px);transition:transform .32s cubic-bezier(.16,1,.3,1);box-shadow:0 -8px 40px rgba(0,0,0,.3)}\
#osVid.on .ov-w{transform:none}\
#osVid .ov-h{flex:none;display:flex;align-items:center;gap:10px;padding:12px 12px 10px 16px;background:#0b485b;color:#fdf2d6}\
#osVid .ov-h img{width:28px;height:28px;border-radius:7px;flex:none}\
#osVid .ov-h b{flex:1;font:600 19px/1.2 "Fraunces",Georgia,serif;letter-spacing:-.01em}\
#osVid .ov-x{width:36px;height:36px;border-radius:50%;border:0;background:rgba(253,242,214,.14);color:#fdf2d6;display:grid;place-items:center;cursor:pointer;padding:0}\
#osVid .ov-x svg{width:18px;height:18px}\
#osVid .ov-tabs{flex:none;display:flex;gap:6px;padding:0 12px 12px;background:#0b485b;overflow-x:auto;scrollbar-width:none}#osVid .ov-tabs::-webkit-scrollbar{display:none}\
#osVid .ov-tabs button{flex:1 0 auto;white-space:nowrap;border:1px solid rgba(253,242,214,.28);background:none;color:#fdf2d6;border-radius:999px;font:600 13.5px/1 inherit;font-family:inherit;padding:10px 13px;cursor:pointer}\
#osVid .ov-tabs button[aria-selected="true"]{background:#e2a332;border-color:#e2a332;color:#0b485b}\
#osVid .ov-st{flex:none;position:relative;background:#06222b;aspect-ratio:16/9;max-height:46vh;width:100%}\
#osVid .ov-st.tall{aspect-ratio:auto;max-height:none;height:52vh;width:calc(52vh * 9 / 16);max-width:100%;align-self:center}\
#osVid .ov-st[hidden]{display:none}\
#osVid .ov-st video,#osVid .ov-st iframe{position:absolute;inset:0;width:100%;height:100%;border:0;background:#06222b;display:block}\
#osVid .ov-b{flex:1;min-height:0;overflow:auto;-webkit-overflow-scrolling:touch;padding:12px 14px 22px}\
#osVid h2{margin:2px 0 2px;font:600 18px/1.25 "Fraunces",Georgia,serif;color:#0b485b}\
#osVid .ov-d{margin:0 0 10px;font-size:13.5px;line-height:1.45;color:#3d6470}\
#osVid .ov-g{margin:14px 0 6px;font-size:11px;font-weight:700;letter-spacing:.09em;text-transform:uppercase;color:#7a6a3a}\
#osVid .ov-c{display:flex;align-items:baseline;gap:10px;width:100%;text-align:left;border:0;border-left:3px solid transparent;background:#fff;color:#0b485b;font:500 14.5px/1.3 inherit;font-family:inherit;padding:11px 12px;margin:0 0 4px;border-radius:10px;cursor:pointer}\
#osVid .ov-c i{flex:none;min-width:34px;font-style:normal;font-weight:700;font-size:12.5px;color:#8a6a12;font-variant-numeric:tabular-nums}\
#osVid .ov-c.on{border-left-color:#e2a332;background:#0b485b;color:#fdf2d6}#osVid .ov-c.on i{color:#e2a332}\
#osVid .ov-v{display:grid;grid-template-columns:124px 1fr;gap:12px;align-items:center;width:100%;text-align:left;border:0;background:#fff;color:#0b485b;font-family:inherit;padding:8px;margin:0 0 6px;border-radius:12px;cursor:pointer}\
#osVid .ov-v[aria-current="true"]{outline:2px solid #e2a332}\
#osVid .ov-t{position:relative;aspect-ratio:16/9;border-radius:8px;overflow:hidden;background:#0b485b;color:#fdf2d6;display:grid;place-items:center}\
#osVid .ov-t img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}\
#osVid .ov-t svg{position:relative;width:30px;height:30px;padding:5px;border-radius:50%;background:rgba(11,72,91,.82);color:#fdf2d6;box-sizing:border-box}\
#osVid .ov-t em{position:absolute;right:4px;bottom:4px;font:600 10.5px/1 inherit;font-style:normal;color:#fff;background:rgba(6,34,43,.8);border-radius:4px;padding:2px 4px}\
#osVid .ov-n{font:600 14px/1.3 inherit}#osVid .ov-k{display:block;margin-top:3px;font-size:12px;font-weight:500;color:#5b7c86}\
#osVid .ov-yt{display:inline-block;margin:2px 0 4px;font-size:13px;font-weight:600;color:#0b485b}\
#osVid .ov-soon{margin:14px 0 0;padding:16px;border:1px dashed rgba(11,72,91,.35);border-radius:12px;font-size:14px;line-height:1.45;color:#3d6470;text-align:center}\
#osVid .ov-f{margin:16px 2px 0;font-size:12px;line-height:1.45;color:#5b7c86}\
#osVid button:focus-visible,#osVid a:focus-visible{outline:2px solid #e2a332;outline-offset:2px}\
@media (min-width:760px){#osVid{align-items:center}#osVid .ov-w{height:min(860px,calc(100vh - 48px));border-radius:20px}}\
@media (prefers-reduced-motion:reduce){#osVid,#osVid .ov-w{transition:none}}\
@media print{#osVid{display:none!important}}';

  var root = null, tab = 'tour', cur = null, back = null, lastOn = -1;
  var $ = function (q) { return root.querySelector(q); };
  var find = function (id) { if (id === 'tour') return TOUR; for (var t = 1; t < TABS.length; t++) for (var i = 0; i < TABS[t].list.length; i++) { var v = TABS[t].list[i]; if (v.id === id || (v.yt && v.yt === id)) return v; } return null; };

  function build() {
    if (root) return;
    var st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
    var logo = document.querySelector('.brand-icon');
    root = document.createElement('div'); root.id = 'osVid'; root.hidden = true;
    root.setAttribute('role', 'dialog'); root.setAttribute('aria-modal', 'true'); root.setAttribute('aria-label', 'OceanSafe videos');
    root.innerHTML = '<div class="ov-w"><div class="ov-h">' + (logo ? '<img alt="" src="' + logo.src + '">' : '') + '<b>Videos</b><button type="button" class="ov-x" data-x aria-label="Close videos">' + X + '</button></div>'
      + '<div class="ov-tabs" role="tablist">' + TABS.map(function (t) { return '<button type="button" role="tab" data-ovtab="' + t.k + '">' + t.l + '</button>'; }).join('') + '</div>'
      + '<div class="ov-st" id="ovStage" hidden></div><div class="ov-b" id="ovBody"></div></div>';
    document.body.appendChild(root);
    root.addEventListener('click', function (e) {
      if (e.target === root || e.target.closest('[data-x]')) return close();
      var t = e.target.closest('[data-ovtab]'); if (t) return setTab(t.getAttribute('data-ovtab'));
      var v = e.target.closest('[data-ovv]'); if (v) return play(find(v.getAttribute("data-ovv")), 0, true);
      var c = e.target.closest('[data-ovat]'); if (c) return seek(+c.getAttribute('data-ovat'));
    });
  }
  function key(e) { if (root && !root.hidden && e.key === 'Escape') { e.stopPropagation(); close(); } }

  function chHtml(v) {
    var out = '', g = null;
    (v.ch || []).forEach(function (c) {
      if (c[2] && c[2] !== g) { g = c[2]; out += '<div class="ov-g">' + esc(g) + '</div>'; }
      out += '<button type="button" class="ov-c" data-ovat="' + c[0] + '"><i>' + len(c[0]) + '</i><span>' + esc(c[1]) + '</span></button>';
    });
    return out;
  }
  function mark(t) {
    if (!cur || !cur.ch) return; var k = -1;
    cur.ch.forEach(function (c, n) { if (t + 0.25 >= c[0]) k = n; });
    if (k === lastOn) return; lastOn = k;
    var bs = root.querySelectorAll('.ov-c');
    for (var i = 0; i < bs.length; i++) bs[i].classList.toggle('on', i === k);
    if (bs[k] && bs[k].scrollIntoView) bs[k].scrollIntoView({ block: 'nearest' });
  }
  function stage(v, at, auto) {
    var s = $('#ovStage'); s.innerHTML = ''; s.hidden = false; s.classList.toggle('tall', !!v.short); lastOn = -1;
    if (v.yt) {
      s.innerHTML = '<iframe src="https://www.youtube-nocookie.com/embed/' + encodeURIComponent(v.yt) + '?rel=0&playsinline=1&autoplay=1' + (at ? '&start=' + Math.floor(at) : '') + '" title="' + esc(v.t) + '" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen></iframe>';
      mark(at || 0);
    } else {
      var vd = document.createElement('video');
      vd.controls = true; vd.playsInline = true; vd.preload = 'metadata'; vd.poster = v.file + '-poster.jpg'; vd.setAttribute('aria-label', v.t);
      vd.innerHTML = '<source src="' + v.file + '.mp4" type="video/mp4">' + (v.cc ? '<track kind="captions" srclang="en" label="English" src="' + v.file + '.vtt" default>' : '');
      vd.addEventListener('timeupdate', function () { mark(vd.currentTime); });
      s.appendChild(vd);
      mark(at || 0);
      if (at) vd.addEventListener('loadedmetadata', function () { vd.currentTime = at; }, { once: true });
      if (auto) { var p = vd.play(); if (p && p.catch) p.catch(function () {}); }
    }
  }
  function seek(at) {
    if (!cur) return;
    var vd = $('#ovStage video');
    if (vd) { vd.currentTime = at; var p = vd.play(); if (p && p.catch) p.catch(function () {}); mark(at); }
    else stage(cur, at, true);   /* a YouTube embed seeks by loading again at that second */
  }
  function card(v) {
    return '<button type="button" class="ov-v" data-ovv="' + v.id + '"' + (cur === v ? ' aria-current="true"' : '') + '><span class="ov-t">'
      + '<img loading="lazy" alt="" src="' + (v.th || (v.file ? v.file + '-poster.jpg' : 'https://i.ytimg.com/vi/' + v.yt + '/mqdefault.jpg')) + '" onerror="this.remove()">' + PLAY + (v.s ? '<em>' + len(v.s) + '</em>' : '') + '</span>'
      + '<span class="ov-n">' + esc(v.t) + '<span class="ov-k">' + (v.short ? (v.s >= 60 ? 'Short, about a minute' : 'Short, under a minute') : 'Guide with chapters') + '</span></span></button>';
  }
  var FOOT = '<p class="ov-f">Videos help you plan. Lifeguards and posted signs always come first. In an emergency call 911.</p>';
  function body() {
    var b = $('#ovBody'), h = '';
    if (tab === 'tour') {
      h = '<h2>' + esc(TOUR.t) + '</h2><p class="ov-d">' + esc(TOUR.d) + ' Tap a chapter to jump to it.</p>' + chHtml(TOUR)
        + '<p class="ov-f">Screens were recorded on Kauaʻi on December 8 and 9, 2026, so the conditions shown are those days only, not a forecast.</p>' + FOOT;
    } else {
      var T = tabOf(tab), longs = T.list.filter(function (v) { return !v.short; }), shorts = T.list.filter(function (v) { return v.short; });
      if (cur && cur !== TOUR) h += '<h2>' + esc(cur.t) + '</h2>' + (cur.yt ? '<a class="ov-yt" target="_blank" rel="noopener" href="https://www.youtube.com/watch?v=' + cur.yt + '">Watch on YouTube</a>' : '') + chHtml(cur);
      else h += '<h2>' + esc(T.h) + '</h2><p class="ov-d">' + esc(T.d) + '</p>';
      if (!T.list.length) h += '<p class="ov-soon">' + esc(T.soon || 'Videos are coming soon.') + '</p>';
      if (longs.length) h += '<div class="ov-g">Guides</div>' + longs.map(card).join('');
      if (shorts.length) h += '<div class="ov-g">Shorts</div>' + shorts.map(card).join('');
      h += FOOT;
    }
    b.innerHTML = h; b.scrollTop = 0;
  }
  function play(v, at, auto) {
    if (!v) return; cur = v;
    if (v === TOUR) tab = 'tour';
    else if (tab === 'tour' || tabOf(tab).list.indexOf(v) < 0) { for (var i = 1; i < TABS.length; i++) if (TABS[i].list.indexOf(v) >= 0) { tab = TABS[i].k; break; } }
    tabsSync(); body(); stage(v, at, auto);
  }
  function tabsSync() { var bs = root.querySelectorAll('[data-ovtab]'); for (var i = 0; i < bs.length; i++) { var on = bs[i].getAttribute('data-ovtab') === tab; bs[i].setAttribute('aria-selected', String(on)); if (on && bs[i].scrollIntoView) bs[i].scrollIntoView({ block: 'nearest', inline: 'nearest' }); } }
  function setTab(t) {
    if (t === tab) return; tab = t;
    if (t === 'tour') return play(TOUR, 0, false);
    cur = null; var s = $('#ovStage'); s.innerHTML = ''; s.hidden = true; tabsSync(); body();
  }
  function open(id, at) {
    build(); back = document.activeElement;
    root.hidden = false; document.documentElement.style.overflow = 'hidden';
    window.addEventListener('keydown', key, true);
    requestAnimationFrame(function () { root.classList.add('on'); });
    var v = find(id) || TOUR;
    play(v, at || 0, v !== TOUR || !!id);
    setTimeout(function () { var x = $('.ov-x'); if (x) x.focus({ preventScroll: true }); }, 40);
  }
  function close() {
    if (!root || root.hidden) return;
    $('#ovStage').innerHTML = '';   /* stops the video and any embed */
    root.classList.remove('on'); root.hidden = true; document.documentElement.style.overflow = '';
    window.removeEventListener('keydown', key, true);
    if (back && back.focus) { try { back.focus({ preventScroll: true }); } catch (e) {} }
  }
  window.osVideoOpen = open;
  window.osVideoClose = close;
  window.OS_VIDEOS = { tour: TOUR, safety: SAFE, stories: STORIES, life: LIFE };
})();
