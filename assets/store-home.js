/* store-home.js: Home, Guest activity, QR codes and Take the tour on the Store dashboard of a tour company (tour.html).
 *
 * Laid out as Home of the operator Dashboard at /concierge: the status bar, four numbers, needs attention, conditions now, what guests
 * opened. The .cc- values are those of dashboard.html: change both. assets/store-tours.js puts these parts on the page.
 * The numbers are /api/tour-report: totals only, a count under 10 people reads "Under 10", and no line is drawn under a number that has such a day.
 * Conditions are the raw readings of /api/wx, never a call on a beach or on a tour. The alerts are read by assets/store-notices.js, the
 * Dashboard's own reader, and an alert stands where the wave height would be.
 */
window.osHomeParts = function (p, t) {
  const byId = (id) => document.getElementById(id), esc = t.esc, DEMO = !!window.OCEANSAFE_DEMO;
  const st = document.createElement('style'); st.textContent = `
.cc{display:grid;gap:14px}
.cc .card,.cc .card+.card{margin:0}
.cc-status{display:flex;align-items:center;gap:10px;flex-wrap:wrap;padding:12px 16px!important}
.cc-pill{display:inline-flex;align-items:center;gap:6px;font-size:12px;font-weight:600;border-radius:999px;padding:4px 10px;background:#e8f2f5;color:#0e6e8c}
.cc-pill i{width:7px;height:7px;border-radius:50%;background:currentColor}
.cc-pill.wait{background:#f6eed8;color:#7a5c12}
.cc-upd{font-size:12px;color:var(--mute);margin-left:auto}
#tour .cc-open,#tour .cc-show{min-height:34px;padding:6px 14px;border-radius:999px;font-size:12.5px;font-weight:700}
.cc-kpis{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px}
.cc .cc-k{padding:14px 16px 10px;min-width:0}
.cc-k .l,.cc-k .d{font-size:12px;font-weight:600;color:var(--mute)}
.cc-k .v{margin-top:2px;font-size:26px;font-weight:700;line-height:1.2;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.cc-k .v.sm{font-size:19px;padding:4px 0 3px;white-space:normal}
.cc-k .d.up{color:#17805a}.cc-k .d.dn{color:#b3402a}
.cc-k svg{display:block;width:100%;height:28px;margin-top:6px}
.cc-bar{display:block;height:7px;border-radius:5px;background:#e8edf1;overflow:hidden}
.cc-bar i{display:block;height:100%;border-radius:5px;background:var(--ocean)}
.cc-k .cc-bar{margin:14px 0 8px}
.cc-mid{display:grid;grid-template-columns:minmax(0,1.15fr) minmax(0,1fr);gap:12px}
.cc-col{display:grid;gap:12px;align-content:start;min-width:0}
.cc-h{display:flex;align-items:center;gap:8px;margin:0 0 6px;font-size:14px;font-weight:700}
.cc-h svg{flex:none}
.cc-h .ct{margin-left:auto;font-size:11.5px;border-radius:999px;padding:2px 9px;background:#f6eed8;color:#7a5c12}
.cc-h .ct.zero{background:#e8f2f5;color:#0e6e8c}
.cc-h .note{margin-left:auto;font-size:11.5px;font-weight:500;color:var(--mute);text-align:right}
.cc-row{display:flex;align-items:center;gap:10px;min-height:46px;padding:8px 0;border-top:1px solid var(--hair);font-size:13.5px}
.cc-row>svg{flex:none;width:18px;height:18px;color:#a06a10}.cc-row>svg.ok{color:#17805a}.cc-row>svg.dn{color:#b3402a}
.cc-row .tx{flex:1;min-width:0}
.cc-row .cc-bar{flex:none;width:90px}
.cc-row b{min-width:58px;text-align:right;font-size:13px}
.cc-go{flex:none;min-height:30px;padding:4px 12px;border:1px solid #a9cad6;border-radius:999px;background:none;color:var(--ocean);font:inherit;font-size:12.5px;font-weight:700;cursor:pointer}
.cc-go:hover{background:#e8f2f5;border-color:var(--ocean)}
.cc-wx{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;margin-top:4px}
.cc-wx div{padding:9px 11px;border-radius:10px;background:#f1f6f8}
.cc-wx b{display:block;font-size:17px}
.cc-wx span{font-size:11.5px;font-weight:600;color:var(--mute)}
.cc-cap{margin:10px 0 0;font-size:12px;line-height:1.5;color:var(--mute)}
.cc-foot{margin:0;font-size:13px;color:var(--mute)}
.cc-foot button{padding:6px 0;border:0;background:none;color:var(--ocean);font:inherit;font-weight:600;text-decoration:underline;cursor:pointer}
.cc-sec{display:flex;align-items:baseline;gap:4px 10px;flex-wrap:wrap;margin:8px 0 -4px}
#tour .cc-sec h1,#tour .cc-sec h2{margin:0}
.cc-sec p{margin:0;font-size:12.5px;color:var(--mute)}
.cc-hr{display:grid;grid-template-columns:130px 1fr 74px;gap:12px;align-items:center;padding:6px 0;font-size:13px}
.cc-hr .cc-bar{height:14px}.cc-hr b{text-align:right}
.cc-codes{display:grid;grid-template-columns:repeat(auto-fill,minmax(210px,1fr));gap:12px}
.cc-code{padding:12px;border:1px solid var(--line);border-radius:10px;min-width:0}
.cc-code img{display:block;width:100%;max-width:170px;aspect-ratio:1;margin:0 auto 8px;border:1px solid var(--line);border-radius:10px;background:#fff}
.cc-code b{display:block;font-size:14px}
.cc-code small{display:block;margin:3px 0 10px;font-size:11.5px;color:var(--mute);overflow-wrap:anywhere}
.cc-code div{display:flex;flex-wrap:wrap;gap:6px}
#tour .cc-code .btn{min-height:36px;padding:6px 11px;font-size:12.5px}
#tour .cc-code .btn[aria-disabled]{opacity:.5;cursor:default}
#tour .cc-code .rm{color:#b3402a}
.cc-make{display:flex;gap:8px;margin-top:10px}.cc-make input{flex:1;min-width:0}
@media (max-width:900px){.cc-kpis{grid-template-columns:repeat(2,minmax(0,1fr))}.cc-mid{grid-template-columns:minmax(0,1fr)}}
@media (max-width:560px){.cc-k .v{font-size:22px}.cc-k .v.sm{font-size:16px;line-height:1.3}.cc-upd{margin-left:0;width:100%}.cc-go{min-height:40px;padding:4px 15px}.cc-hr{grid-template-columns:104px 1fr 64px}.cc-h{flex-wrap:wrap}}
.to-hi{position:fixed;z-index:60;border-radius:12px;box-shadow:0 0 0 3px var(--gold),0 0 0 200vmax rgba(10,39,49,.55);pointer-events:none}
.to-hi.off{top:50%!important;left:50%!important;width:0!important;height:0!important;box-shadow:0 0 0 200vmax rgba(10,39,49,.55)}
.to-block{position:fixed;inset:0;z-index:59}
.to-card{position:fixed;z-index:61;width:min(350px,calc(100vw - 20px));max-height:46vh;overflow:auto;padding:15px 17px;border-radius:12px;background:#fff;box-shadow:0 18px 50px rgba(16,40,52,.32);font-size:13.5px}
.to-card h2{margin:6px 0 5px;font-size:16px}
.to-card p{margin:0 0 14px;line-height:1.5;color:#3c5561}
.to-card>div{display:flex;align-items:center;gap:8px}
.to-card span{margin-right:auto;font-size:11.5px;font-weight:600;color:var(--mute)}
.to-card button{min-height:38px;padding:7px 15px;border:1px solid var(--line);border-radius:8px;background:#fff;color:var(--ink);font:inherit;font-size:13px;font-weight:700;cursor:pointer}
.to-card button.go{border-color:var(--ocean);background:var(--ocean);color:#fff}
.to-card button.skip{min-height:30px;padding:2px 0;border:0;color:var(--mute);font-weight:600}`;
  document.head.appendChild(st);

  const svg = (d, c) => `<svg${c ? ' class="' + c + '"' : ''} width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
  const I = {
    list: svg('<path d="M9 6h11M9 12h11M9 18h11"/><path d="m3.5 6 1 1 2-2M3.5 12l1 1 2-2M3.5 18l1 1 2-2"/>'),
    wave: svg('<path d="M2 12c2 0 2-2 4-2s2 2 4 2 2-2 4-2 2 2 4 2 2-2 4-2"/><path d="M2 18c2 0 2-2 4-2s2 2 4 2 2-2 4-2 2 2 4 2 2-2 4-2"/>'),
    star: svg('<path d="m12 3 2.8 5.7 6.2.9-4.5 4.4 1 6.2L12 17.3 6.5 20.2l1-6.2L3 9.6l6.2-.9z"/>'),
    map: svg('<path d="M12 21s7-6.2 7-11.5A7 7 0 0 0 5 9.5C5 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/>'),
    phone: svg('<path d="M6.5 3.5h3l1.5 4-2 1.5a12 12 0 0 0 6 6l1.5-2 4 1.5v3a2 2 0 0 1-2.2 2A17 17 0 0 1 4.5 5.7a2 2 0 0 1 2-2.2z"/>'),
    link: svg('<path d="M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7"/><path d="M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7"/>'),
    mail: svg('<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3.5 7 8.5 6 8.5-6"/>'),
    clock: svg('<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>'),
    down: svg('<path d="m3 7 7 7 4-4 7 7"/><path d="M21 11v6h-6"/>', 'dn'),
    ok: svg('<circle cx="12" cy="12" r="9"/><path d="m8 12 3 3 5-6"/>', 'ok'),
  };
  const fmt = (n) => (n == null ? 'Under 10' : n.toLocaleString('en-US'));

  // ---- the numbers, asked once for each period ----
  let days = 30; const kept = {};
  const SEEN = { maui: [['Kāʻanapali Beach', 52], ['Nāpili Bay', 41], ['Kapalua Bay', 37], ['Kapalua Coastal Trail', 28], ['Nāpili Farmers Market', 14]], kauai: [['Hanalei Bay', 52], ['Poʻipū Beach', 41], ['Tunnels Beach', 37], ['Sleeping Giant', 28], ['Kauaʻi Museum', 14]],
    oahu: [['Waikīkī Beach', 52], ['Lanikai Beach', 41], ['Hanauma Bay', 37], ['Diamond Head', 28], ['Honolulu Zoo', 14]], hawaii: [['Hāpuna Beach', 52], ['Kahaluʻu Beach', 41], ['Magic Sands', 37], ['Pololū Valley', 28], ['Hilo Farmers Market', 14]] };
  function sample(k) {
    const f = { 7: 0.3, 90: 2.8 }[k] || 1, n = { 7: 7, 90: 10 }[k] || 10, x = (o) => Object.fromEntries(Object.entries(o).map(([a, b]) => [a, Math.round(b * f)]));
    const line = (o) => Array.from({ length: n }, (_, i) => 10 + 3 * Math.sin(i * 0.9 + o) + 2 * Math.sin(i * 0.4) + i / 3), seen = (SEEN[p.island] || SEEN.maui).map((r) => [r[0], Math.max(10, Math.round(r[1] * f))]);
    return { links: x({ thanks: 96, review: 38, guide: 184, opened: 121, before: 140 }), prev: x({ thanks: 80, review: 40, guide: 156, opened: 98, before: 112 }), beaches: seen.slice(0, 3), places: seen.slice(3),
      hours: [[7, 31], [8, 38], [12, 22], [15, 27], [16, 44], [17, 35], [20, 24]].map((r) => [r[0], Math.max(10, Math.round(r[1] * f))]),
      codes: [['after-tour', 88, 61], ['before-tour', 140, 74], ['check-in-desk', 42, 19]].map((r) => [r[0], Math.round(r[1] * f), Math.round(r[2] * f)]), series: { guide: line(0), review: line(2).reverse(), before: line(1) } };
  }
  // k: 7, 30, 90 or a month, 2026-12. A failed answer is not kept, so the next look asks again.
  function numbers(k) {
    if (DEMO) return Promise.resolve(sample(k));
    if (!kept[k]) kept[k] = (async () => {
      const session = await currentSession();
      const r = await fetch('/api/tour-report?' + (/-/.test(k) ? 'month=' : 'days=') + k + '&ref=' + encodeURIComponent(p.slug), { headers: { Authorization: 'Bearer ' + session.access_token } });
      const d = await r.json(); if (!d.ok) throw new Error(d.reason); return d;
    })().catch((e) => { delete kept[k]; throw e; });
    return kept[k];
  }
  const all = (d) => d.beaches.concat(d.places).sort((a, b) => b[1] - a[1]);
  const bars = (rows, n) => { const m = Math.max(1, ...rows.map((r) => r[1])); return rows.slice(0, n).map((r) => `<div class="cc-row"><span class="tx">${esc(r[0])}</span><span class="cc-bar"><i style="width:${r[1] / m * 100}%"></i></span><b>${fmt(r[1])}</b></div>`).join(''); };
  const ago = (k) => (/-/.test(k) ? 'the month before' : 'prior ' + k + ' days');
  function delta(now, was, k) {
    if (now == null) return '<div class="d">Shows from 10 people on</div>';
    if (was == null) return '<div class="d">Nothing earlier to compare</div>';
    const c = Math.round((now - was) / was * 100);
    return c ? `<div class="d ${c > 0 ? 'up' : 'dn'}">${c > 0 ? 'Up' : 'Down'} ${Math.abs(c)}% vs ${ago(k)}</div>` : `<div class="d">Same as ${ago(k)}</div>`;
  }
  function spark(v, color) {
    if (!v) return '';
    const hi = Math.max(...v), lo = Math.min(...v), r = hi - lo || 1;
    return `<svg viewBox="0 0 100 26" preserveAspectRatio="none" aria-hidden="true"><polyline fill="none" stroke="${color}" stroke-width="1.6" vector-effect="non-scaling-stroke" points="${v.map((n, i) => (i / (v.length - 1) * 100).toFixed(1) + ',' + (24 - (n - lo) / r * 20).toFixed(1)).join(' ')}"/></svg>`;
  }
  const tile = (l, v, sub, more, small) => `<div class="card cc-k"><div class="l">${l}</div><div class="v${small ? ' sm' : ''}">${v}</div>${sub}${more || ''}</div>`;
  const num = (d, key, label, k, color) => tile(label, fmt(d.links[key]), delta(d.links[key], d.prev[key], k), spark(d.series && d.series[key], color));
  function tiles(d, k) {
    const top = all(d)[0], s = top && d.links.opened ? Math.min(100, Math.round(top[1] / d.links.opened * 100)) : 0;
    return num(d, 'guide', 'Guests who opened your guide', k, '#17805a') + num(d, 'review', 'Guests who tapped a review link', k, '#0e6e8c')
      + tile('Most opened place', top ? esc(top[0]) : 'None yet', `<div class="d">${top ? (s ? s + '% of guests who opened a place' : top[1] + ' guests') : 'Shows from 10 people on'}</div>`, s ? `<span class="cc-bar"><i style="width:${s}%"></i></span>` : '', true)
      + num(d, 'before', 'Opened before the tour', k, '#c9a84c');
  }

  // ---- conditions now ----
  const ISL = { kauai: [21.98, -159.37, 'off Līhuʻe'], maui: [20.89, -156.47, 'off Kahului'], oahu: [21.28, -157.83, 'off Waikīkī'], hawaii: [19.64, -155.99, 'off Kona'] };
  const N = window.OS_NOTICES, name = t.ISLAND[p.island]; let wx = null, wxErr = false;
  function drawWx() {
    const el = byId('ccWx'); if (!el) return;
    const head = `<div class="cc-h">${I.wave}Conditions now${name ? ', ' + name : ''}</div>`;
    if (!name) { el.innerHTML = head + '<p class="cc-cap">Shows once your island is set.</p>'; return; }
    const big = N.out(p.island), al = big.length && big[0].halt ? null : N.island(p.island), cap = (b, x) => `<p class="cc-cap"><b>${esc(b)}</b> ${x}</p>`;
    const top = al ? ['Surf alert', al.a.ev, 'on some shores'] : big.length ? ['Alert', big[0].ev, 'for the whole island'] : null;
    const notes = big.map((a) => { const d = N.todo(a); return cap(N.say(a, { isl: p.island }) + ' ' + d.call + '.', esc(d.text) + ' ' + d.more); }).concat(al ? cap(N.say(al.a, al.b), '') : [],
      N.floodsOn(p.island).map((x) => { const d = N.todo(x.a); return cap(x.a.ev + ' for ' + (x.all.every((a) => a.area.length) ? 'part of ' : '') + name + '. ' + d.call + '.', esc(N.say(x.a) + ' ' + d.text) + ' ' + d.more); }),
      N.state() === 'down' ? cap('Surf alerts could not be checked.', N.unchecked()) : []).join('');
    if (!wx) { el.innerHTML = head + notes + `<p class="cc-cap">${wxErr ? 'Conditions are unavailable right now. Your guide still has them.' : 'Loading the latest readings'}</p>`; return; }
    const w = (wx.w && wx.w.current) || {}, s = (wx.s && wx.s.current) || {}, ok = (v) => typeof v === 'number', n = (v, d, u) => (ok(v) ? v.toFixed(d) + (u || '') : 'n/a'), box = (a, b, c) => `<div><span>${a}</span><b>${b}</b><span>${c}</span></div>`;
    el.innerHTML = head + '<div class="cc-wx">'
      + (top ? box(...top.map(esc)) : box('Waves', n(s.wave_height, 0, ' ft'), (ok(s.wave_period) ? Math.round(s.wave_period) + 's period, ' : '') + ISL[p.island][2]))
      + box('Wind', n(w.wind_speed_10m, 0, ' mph'), ok(w.wind_direction_10m) ? 'from the ' + ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][Math.round(w.wind_direction_10m / 45) % 8] : '')
      + box('Rain, last 15 min', ok(w.precipitation) ? n(w.precipitation / 25.4, 2, ' in') : 'n/a', ok(w.cloud_cover) ? w.cloud_cover + '% cloud' : '') + box('UV index', n(w.uv_index, 0), ok(w.temperature_2m) ? Math.round(w.temperature_2m) + '&deg;F' : '') + '</div>'
      + notes + '<p class="cc-cap">Island readings from the feed your guide uses. They are no call on your tour: you decide that.</p>';
  }
  let asked = 0;
  function loadWx() {
    drawWx(); if (!name) return;
    N.load(); if (wx && Date.now() - asked < 6e5) return;
    asked = Date.now();
    fetch(`/api/wx?k=live&island=${p.island}&lat=${ISL[p.island][0].toFixed(2)}&lon=${ISL[p.island][1].toFixed(2)}`).then((r) => { if (!r.ok) throw 0; return r.json(); })
      .then((d) => { wx = d; wxErr = false; drawWx(); }, () => { wx = null; wxErr = true; drawWx(); });   // an old reading is not "now"
  }
  N.on(drawWx); setInterval(() => { if (byId('ccWx') && !document.hidden) loadWx(); }, 605e3);

  // ---- Home ----
  const HOME = `<div class="cc">
<div class="card cc-status"><span class="cc-pill" id="ccState"><i></i>Loading</span><span class="cc-pill" id="hIsl"></span><span class="cc-upd" id="ccUpd"></span><button type="button" class="btn ghost cc-show" id="gShow">Show your code</button><a class="btn primary cc-open" id="hMapO" target="_blank" rel="noopener">Open your guide</a></div>
<div class="cc-kpis" id="ccKpis"></div>
<div class="cc-mid"><div class="card" id="hSetup"></div><div class="card" id="ccWx"></div></div>
<div class="cc-mid"><div class="cc-col"><div class="card" id="ccSeen"></div><div class="card" id="ccAfter"></div></div>
<div class="card"><div class="cc-h">${I.map}Your guide<span class="note">What your guests see</span></div><div class="tr-mapbox"><iframe id="hMap" title="The map your guests see, with your name on it" loading="lazy"></iframe></div></div></div>
<p class="cc-foot" id="hApp"></p></div>`;
  function home() {
    const here = () => byId('hSetup') && home(), sent = 'os_tour_sent_' + p.id, live = p.status === 'live' && !p.disabled_at;
    const pill = (c, x) => { byId('ccState').className = 'cc-pill ' + c; byId('ccState').innerHTML = '<i></i>' + x; };
    byId('hIsl').className = 'cc-pill' + (name ? '' : ' wait'); byId('hIsl').innerHTML = '<i></i>' + (name ? 'Map of ' + name : 'Your island is not set. Tell OceanSafe before you print a code.');
    // The app itself, on the company's own link. desk=1: a look from in here is not counted as a guest (index.html).
    const map = '/?ref=' + p.slug + '&island=' + (name ? p.island : 'maui') + '&nt=1' + (p.demo_q || '');   // nt=1: no other company's tours, from the first moment
    byId('hMapO').href = map; if (!byId('hMap').getAttribute('src')) byId('hMap').src = map + '&desk=1';
    byId('gShow').onclick = () => osFlow.sheet('After the tour', '<img id="shQr" alt="QR code of your thank you page" style="display:block;width:min(100%,340px);margin:0 auto"><p class="muted small" style="text-align:center;margin:0">Guests scan it with their camera.</p>', () => t.code(t.thanksLink(p), 'shQr'));

    let fall = '';
    const todo = () => {
      const rows = [
        !live && ['sLive', I.clock, 'Your account is not live yet, so your code shows no name and no links', 'Ask us', () => { location.href = 'mailto:aloha@oceansafety.app?subject=Our%20tour%20dashboard'; }],
        t.setup.todo() && ['sSetup', I.list, 'Finish setting up: business info, payments, and bringing over your items and rentals', 'Set up', () => t.setup.wizard(0)],
        !p.phone && ['sPhone', I.phone, 'No phone number yet. Guests call it to reserve gear', 'Add it', () => t.askPhone(p, here)],
        !p.review_google && ['sGoogle', I.link, 'No Google review link yet, so guests have nothing to tap after the tour', 'Add link', () => t.askGoogle(p, here)],
        !t.flag.get(sent) && ['sSend', I.mail, 'Put your guide into your booking message, and every new booking gets it', 'Get the words', () => { location.hash = 'before'; }],
        fall && ['sDown', I.down, fall, 'See your codes', () => { location.hash = 'codes'; }],
      ].filter(Boolean);
      byId('hSetup').innerHTML = `<div class="cc-h">${I.list}Needs attention<span class="ct${rows.length ? '' : ' zero'}">${rows.length}</span></div>`
        + (rows.map((r) => `<div class="cc-row">${r[1]}<span class="tx">${r[2]}</span><button type="button" class="cc-go" id="${r[0]}">${r[3]}</button></div>`).join('') || `<div class="cc-row">${I.ok}<span class="tx">All set. Nothing needs you right now.</span></div>`);
      rows.forEach((r) => { byId(r[0]).onclick = r[4]; });
    };
    todo(); loadWx();

    pill('wait', DEMO ? 'Sample data' : 'Counting');
    byId('ccSeen').innerHTML = byId('ccAfter').innerHTML = ''; byId('ccSeen').hidden = byId('ccAfter').hidden = true;
    byId('ccKpis').innerHTML = ['Guests who opened your guide', 'Guests who tapped a review link', 'Most opened place', 'Opened before the tour'].map((l) => tile(l, '&nbsp;', '<div class="d">Counting</div>')).join('');
    byId('ccUpd').textContent = 'Last ' + days + ' days';
    const k = days;
    numbers(k).then((d) => {
      if (!byId('ccKpis') || k !== days) return;
      const any = Object.values(d.links).some((n) => n != null), L = d.links;
      if (!DEMO) pill(any && live ? '' : 'wait', !live ? 'Not live yet' : any ? 'Guide live, counting' : 'Waiting for your first 10 guests');
      byId('ccUpd').textContent = 'Last ' + k + ' days, updated ' + new Date().toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
      byId('ccKpis').innerHTML = tiles(d, k);
      byId('ccSeen').hidden = byId('ccAfter').hidden = false;
      byId('ccSeen').innerHTML = `<div class="cc-h">${I.star}What guests opened<span class="note">Last ${k} days</span></div>` + (bars(all(d), 5) || `<div class="cc-row">${I.ok}<span class="tx">Nothing yet. A place shows here once 10 guests opened it.</span></div>`) + '<div class="cc-row"><span class="tx"></span><button type="button" class="cc-go" id="gAll">All guest activity</button></div>';
      byId('gAll').onclick = () => { location.hash = 'report'; };
      const part = L.thanks && L.review ? Math.min(100, Math.round(L.review / L.thanks * 100)) : 0;
      byId('ccAfter').innerHTML = `<div class="cc-h">${I.star}After the tour<span class="note">Taps, never written reviews</span></div><div class="cc-row"><span class="tx">Saw your thank you</span><b>${fmt(L.thanks)}</b></div><div class="cc-row"><span class="tx">Tapped a review link</span>${part ? `<span class="cc-bar"><i style="width:${part}%"></i></span>` : ''}<b>${fmt(L.review)}</b></div><div class="cc-row"><span class="tx"></span><button type="button" class="cc-go" id="gAfter">Your thank you page</button></div>`;
      byId('gAfter').onclick = () => { location.hash = 'after'; };
      const was = d.prev.guide; if (was && (L.guide || 9) <= was * 0.8) { fall = `Guide opens are down ${L.guide == null ? 'to under 10' : Math.round((was - L.guide) / was * 100) + '%'}. Are your codes still up?`; todo(); }
    }, () => { if (byId('ccKpis') && k === days) { pill('wait', 'Numbers unavailable'); byId('ccKpis').innerHTML = '<div class="card" style="grid-column:1/-1">Your numbers could not be loaded. Please try again in a few minutes.</div>'; } });

    // An app on the home screen of an iPhone keeps a sign in of its own.
    const prompt = typeof osDeferredInstall !== 'undefined' && osDeferredInstall, ios = typeof osIOS === 'function' && osIOS(), can = (prompt || ios) && !(typeof osStandalone === 'function' && osStandalone());
    byId('hApp').innerHTML = can ? '<button type="button" id="gApp">Put this Dashboard on your phone</button>' : '';
    if (can) byId('gApp').onclick = async () => {
      if (prompt) { try { await prompt.prompt(); } catch (_) {} osDeferredInstall = null; return here(); }
      osFlow.sheet('Put this page on your phone', '<p style="margin:0;line-height:1.6">1. Tap the Share button in Safari.<br>2. Choose <b>Add to Home Screen</b>.<br>3. Open it there and sign in once more with your email and your password.</p><p class="muted small">No password yet? Choose the link by email on the sign in page.</p>', () => {});
    };
  }

  // ---- Guest activity ----
  const REPORT = `<div class="cc"><div class="cc-sec"><h1>Guest activity</h1><p>How your guests use your page and your guide. Totals only, never one guest.</p></div>
<div class="card"><label class="f" for="mPick" style="margin-top:0">Period</label><select id="mPick" style="max-width:240px"></select></div>
<div class="cc" id="mBody" aria-live="polite"></div>
<p class="cc-foot">People are counted by browser, on phones only, in Hawaiʻi time. A number under 10 is never shown. A review tap means the link was opened. Google and Tripadvisor do not tell us whether a review was written.</p></div>`;
  const clock = (h) => (h % 12 || 12) + (h < 12 ? ' AM' : ' PM');
  let month = '';
  function report() {
    const pick = byId('mPick'), now = new Date(Date.now() - 10 * 3600e3);   // Hawaiʻi is UTC-10 all year
    pick.add(new Option('Last ' + days + ' days', ''));
    for (let i = 0; i < 6; i++) {
      const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1));
      pick.add(new Option(d.toLocaleDateString('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' }) + (i ? '' : ' so far'), d.toISOString().slice(0, 7)));
    }
    pick.value = month;
    const load = () => {
      month = pick.value; const k = month || days, el = byId('mBody'); marks();
      el.innerHTML = '<p class="muted small">Counting</p>';
      numbers(k).then((d) => {
        if (byId('mBody') !== el || k !== (month || days)) return;
        const card = (h, sub, body) => `<div class="card"><div class="cc-h">${h}<span class="note">${sub}</span></div>${body}</div>`, none = '<p class="cc-cap">None had 10 or more people in this time.</p>';
        const hours = d.hours || [], best = hours.slice().sort((a, b) => b[1] - a[1])[0], m = Math.max(1, ...hours.map((h) => h[1]));
        el.innerHTML = (DEMO ? '<p class="msg info" style="margin:0">Sample numbers, made up to show the layout.</p>' : '') + '<div class="cc-kpis">' + tiles(d, k) + '</div><div class="cc-mid">'
          + card(I.star + 'Beaches they opened', 'Guests', bars(d.beaches, 15) || none) + card(I.map + 'Other places they opened', 'Guests', bars(d.places, 15) || none) + '</div>'
          + (d.hours ? card(I.clock + 'When guests open it', 'Hawaiʻi time', hours.length ? hours.map((h) => `<div class="cc-hr"><span>${clock(h[0])}</span><span class="cc-bar"><i style="width:${h[1] / m * 100}%"></i></span><b>${h[1]}</b></div>`).join('') + `<p class="cc-cap">Most guests open it around ${clock(best[0])}. An hour with fewer than 10 guests is left out.</p>` : '<p class="cc-cap">No hour had 10 or more people in this time.</p>') : '');
      }, () => { if (byId('mBody') === el) el.innerHTML = '<p class="msg err">The report could not be loaded. Please try again in a few minutes.</p>'; });
    };
    pick.addEventListener('change', load); load();
  }

  // ---- QR codes ----
  const CODES = `<div class="cc"><div class="cc-sec"><h1>QR codes</h1><p>One named code for each spot. The chart shows which one gets guests to open a place.</p></div>
<div class="cc-mid"><div class="cc-col"><div class="card"><h2>Make a code</h2><p class="muted small" style="margin:0">Name the spot. The code opens your guide and carries its own tag, so the chart can tell the boat from the front desk.</p>
<div class="cc-make"><input id="qName" maxlength="40" placeholder="Check in desk, boat, van" aria-label="Name of the spot"><button type="button" class="btn primary" id="qAdd">Make the code</button></div><div id="qMsg" class="msg hide" role="status"></div></div>
<div class="card"><h2>Your codes</h2><div class="cc-codes" id="qList"></div><p class="hint">The names you add are kept in this browser. The codes work wherever you post them. Print them at least 1 inch wide, dark on white.</p></div></div>
<div class="cc-col"><div class="card" id="qChart"></div></div></div></div>`;
  const KEY = 'os_tour_codes_' + p.id, tag = (s) => s.normalize('NFD').replace(/[^A-Za-z0-9]+/g, '-').replace(/^-+|-+$/g, '').toLowerCase().slice(0, 32);
  const mine = () => { try { const l = JSON.parse(localStorage.getItem(KEY)); if (Array.isArray(l)) return l.filter((x) => typeof x === 'string' && tag(x)); } catch (_) {} return DEMO ? ['Check in desk'] : []; };
  function codes() {
    const guide = t.SITE + '/?ref=' + p.slug + '&island=' + (name ? p.island : 'maui'), q = p.demo_q || '';
    const fixed = [['After the tour', t.thanksLink(p), 'after-tour', 'Your thank you page'], ['Before the tour', guide + '&u=before-tour&tab=family' + q, 'before-tour', 'Your guide, on things to do'], ['Rental gear', guide + '&u=rentals&rentals=1' + q, 'rentals', 'Your gear in the guide']];
    const save = (l) => { try { localStorage.setItem(KEY, JSON.stringify(l)); return true; } catch (_) { return false; } };
    const draw = () => {
      const list = fixed.concat(mine().map((n) => [n, guide + '&nt=1&u=' + tag(n) + q, tag(n), 'Your guide', n]));
      byId('qList').innerHTML = list.map((c, i) => `<div class="cc-code"><img id="qI${i}" alt="QR code: ${esc(c[0])}"><b>${esc(c[0])}</b><small>${esc(c[3])}</small><div><a class="btn ghost" id="qD${i}">Download</a>${DEMO ? '' : `<button type="button" class="btn ghost" data-c="${i}">Copy link</button>`}${c[4] ? `<button type="button" class="btn ghost rm" data-r="${i}">Remove</button>` : ''}</div></div>`).join('');
      list.forEach((c, i) => t.code(c[1], 'qI' + i, 'qD' + i, p.slug + '-' + c[2] + '-qr.png'));
      byId('qList').querySelectorAll('[data-c]').forEach((b) => { b.onclick = async () => { try { await navigator.clipboard.writeText(list[b.dataset.c][1]); b.textContent = 'Copied'; setTimeout(() => { b.textContent = 'Copy link'; }, 1500); } catch (_) { window.prompt('Copy this link', list[b.dataset.c][1]); } }; });
      byId('qList').querySelectorAll('[data-r]').forEach((b) => { b.onclick = () => { save(mine().filter((n) => n !== list[b.dataset.r][4])); draw(); }; });
    };
    const add = () => {
      const n = byId('qName').value.trim().replace(/\s+/g, ' '), g = tag(n), msg = byId('qMsg');
      if (!g) return toast(msg, 'err', 'Please give the spot a name with letters or numbers.');
      if (fixed.some((c) => c[2] === g) || mine().some((x) => tag(x) === g)) return toast(msg, 'err', 'You have a code with that name already.');
      if (!save(mine().concat(n))) return toast(msg, 'err', 'This browser does not keep names, so the code was not made.');
      byId('qName').value = ''; toast(msg, 'ok', 'Your code is below.'); draw();
    };
    byId('qAdd').onclick = add; byId('qName').onkeydown = (e) => { if (e.key === 'Enter') add(); };
    draw();
    const k = days, chart = (body) => { const el = byId('qChart'); if (el && k === days) el.innerHTML = `<div class="cc-h">${I.star}Which code gets guests to open a place</div><p class="cc-cap" style="margin:0 0 4px">${DEMO ? 'Sample numbers, last' : 'Last'} ${k} days.</p>` + body; };
    chart('<p class="muted small">Counting</p>');
    numbers(k).then((d) => {
      const label = (u) => { const c = fixed.find((x) => x[2] === u); return c ? c[0] : mine().find((n) => tag(n) === u) || u; };
      const rows = (d.codes || []).map((c) => [label(c[0]), c[1], c[2], c[2] == null ? -1 : Math.round(c[2] / c[1] * 100)]).sort((a, b) => b[3] - a[3]);
      chart((d.codes ? rows.map((r) => `<div style="padding:9px 0"><div style="display:flex;justify-content:space-between;gap:10px;font-weight:600"><span>${esc(r[0])}</span><span>${r[3] < 0 ? '' : r[3] + '%'}</span></div><span class="cc-bar" style="margin:5px 0"><i style="width:${Math.max(0, r[3])}%"></i></span><span class="muted small">${r[2] == null ? 'Under 10' : r[2]} of ${r[1]} guests opened a place.</span></div>`).join('') || '<p class="cc-cap">Nothing yet. A code shows here once 10 guests used it.</p>' : '<p class="cc-cap">This could not be counted right now.</p>')
        + '<p class="cc-cap">Ranked by the share of guests who went on to open a place. Totals only, and a code under 10 guests is left out.</p>');
    }, () => chart('<p class="msg err">This could not be loaded. Please try again in a few minutes.</p>'));
  }

  // ---- 7, 30 and 90 days, in the band ----
  const per = byId('per'), USES = { home: 1, report: 1, codes: 1 }; let again = () => {};
  const marks = () => per.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(+b.dataset.d === days && !(month && location.hash === '#report'))));
  per.querySelectorAll('button').forEach((b) => { b.onclick = () => { days = +b.dataset.d; month = ''; marks(); again(); }; });

  // ---- Take the tour ----
  const STOPS = [
    ['', '', 'Welcome to your Dashboard', 'This is where you shape what your guests get before and after your tour, and see how they use it. It takes a minute.'],
    ['home', '#ccKpis', 'Your numbers at a glance', 'Guests who opened your guide, tapped a review link and opened it before the tour. Switch between 7, 30 and 90 days at the top. A number shows from 10 people on.'],
    ['home', '#hSetup', 'What needs you', 'A short list of things worth a minute. Each row has a button that takes you to the fix.'],
    ['home', '#ccWx', 'The island right now', 'Waves, wind, rain and UV from the feed your guide uses, and any surf or storm alert. The call on your tour stays yours.'],
    ['report', '#mBody', 'How guests use your guide', 'Which beaches and places they open, and at what hour. Pick a month for a monthly report.'],
    ['after', '#aQr', 'After the tour', 'One code for the boat or the check in table. Guests get your thank you and your review links first, then the guide.'],
    ['before', '#bMail', 'Before the tour', 'An email and a text, ready to paste into your booking system. Every new booking then gets your guide.'],
    ['rentals', '#rtGear', 'Rental gear', 'Optional. Gear you list here shows in your guide, with your prices. Guests call you to reserve it.'],
    ['settings', '#suPay', 'Settings', 'Your business info and logo, your Square or Stripe, and bringing over the items and rentals you have elsewhere.'],
    ['codes', '#qList', 'Your QR codes', 'Name a code for each spot, and see which one gets guests to open a place.'],
    ['', '', 'That is the tour', 'You can replay it any time with Take the tour. Questions? Write to aloha@oceansafety.app.'],
  ];
  function tour() {
    const box = document.createElement('div'); box.innerHTML = '<div class="to-block"></div><div class="to-hi off"></div><div class="to-card" role="dialog" aria-modal="true" aria-label="Dashboard tour" tabindex="-1"></div>'; document.body.appendChild(box);
    const hi = box.querySelector('.to-hi'), card = box.querySelector('.to-card'); let i = 0, el = null;
    const place = () => {
      const W = innerWidth, H = innerHeight, r = el && el.isConnected && el.getBoundingClientRect(), c = card.getBoundingClientRect(), phone = W <= 640;
      hi.classList.toggle('off', !r);
      if (!r) { card.style.left = (W - c.width) / 2 + 'px'; card.style.top = (H - c.height) / 2 + 'px'; return; }
      let y = r.bottom + 20, x = Math.min(Math.max(10, r.left), W - c.width - 10), end = Math.min(r.bottom + 8, H - 8);
      if (phone || (y + c.height > H && r.top - c.height - 20 < 8)) { y = H - c.height - 12; x = phone ? (W - c.width) / 2 : W - c.width - 16; end = Math.min(r.bottom + 8, y - 8); } else if (y + c.height > H) y = r.top - c.height - 20;
      const top = Math.max(8, r.top - 8), left = Math.max(4, r.left - 8);
      Object.assign(hi.style, { top: top + 'px', left: left + 'px', width: Math.min(W - 4, r.right + 8) - left + 'px', height: Math.max(0, end - top) + 'px' }); card.style.left = x + 'px'; card.style.top = y + 'px';
    };
    const close = () => { clearInterval(tick); removeEventListener('keydown', key); box.remove(); location.hash = 'home'; byId('tourBtn').focus({ preventScroll: true }); };
    const key = (e) => { if (e.key === 'Escape') close(); else if (e.key === 'Tab') { const l = [...card.querySelectorAll('button')], a = document.activeElement, n = l.indexOf(a) + (e.shiftKey ? -1 : 1); e.preventDefault(); l[(n + l.length) % l.length].focus(); } };
    const show = () => {
      const s = STOPS[i], last = i === STOPS.length - 1;
      card.innerHTML = `<div><span>${i + 1} of ${STOPS.length}</span><button type="button" class="skip">${last ? '' : 'Skip'}</button></div><h2>${s[2]}</h2><p>${s[3]}</p><div><span></span>${i ? '<button type="button" class="back">Back</button>' : ''}<button type="button" class="go">${last ? 'Done' : 'Next'}</button></div>`;
      card.querySelector('.skip').onclick = close; card.querySelector('.go').onclick = () => { if (last) return close(); i++; show(); }; if (i) card.querySelector('.back').onclick = () => { i--; show(); };
      card.querySelector('.go').focus({ preventScroll: true }); el = null; place(); if (!s[1]) return;
      if (location.hash !== '#' + s[0]) location.hash = s[0];
      setTimeout(() => { if (STOPS[i] !== s || !box.isConnected) return; el = document.querySelector(s[1]); if (!el) return; const r = el.getBoundingClientRect(); scrollTo(0, Math.max(0, scrollY + r.top - 80)); place(); }, 120);
    };
    const tick = setInterval(place, 300);   // the page below grows as its numbers land
    addEventListener('keydown', key); show();
  }
  byId('tourBtn').onclick = tour;
  const lg = byId('coLogo');
  const logo = () => { if (p.logo_url && /^(https:\/\/|data:image\/)/.test(p.logo_url)) { const im = new Image(); im.alt = p.name; im.onload = () => { lg.replaceChildren(im); lg.hidden = false; }; im.src = p.logo_url; } else if (DEMO) { lg.textContent = 'Your logo here'; lg.hidden = false; } };
  logo();

  return { logo, home: [HOME, home], report: [REPORT, report], codes: [CODES, codes], after(part, go) { again = go; per.hidden = !USES[part]; marks(); } };
};
