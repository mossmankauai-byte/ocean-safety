// THE NIGHT SKY of the Culture layer. Opened by the third tile at the top of the map (_cultureSky), fetched on
// that tap only. Two views, one renderer:
//   the map    drag to look around, pinch to zoom, tap a star, a star line or a name.
//   the camera hold the phone up, and the names sit over the live picture. Works by day too: the stars are drawn
//              where they stand behind the daylight.
// It opens on the map with one play button. The phone's place is asked for right then, so that play has nothing to wait for.
// The Milky Way, the ridges and the face of the moon are paintings (made with fal, Dec 2026), laid where the real ones
// stand. Every star, line and body is drawn from data, never from a picture.
// Names and texts: culture/sky/names.json, each with its sources. Star places: culture/sky/stars.json
// (scripts/build_sky_data.mjs). Sun, moon and planets: vendor/astronomy.browser.min.js. Tests: tests/sky/run.mjs.
//
// THE SUN. Nothing here ever asks anyone to look at the sun or to point the camera at it. By day a phone is lined
// up by its own shadow: the shadow of the phone always falls exactly opposite the sun, so the visitor stands with
// the sun behind them and looks down. When the camera comes within SUN_KEEP of the sun the picture and every
// name go away and a notice says to turn. No arrow ever leads toward it. Keep all of that.
(function(){
  'use strict';
  var V = window.OS_CULTURE_V || '', D2R = Math.PI / 180, R2D = 180 / Math.PI;
  var SUN_KEEP = 30;          // degrees around the sun where the camera view shows nothing
  var DECL = 9.25;            // how far east of true north a compass points in Hawaiʻi (World Magnetic Model, 2027: 9.2 to 9.3 on all four islands)
  var CAM_LONG = 66;          // a guess at how many degrees a phone's main camera sees along its long side. Pinch corrects it.
  var CENTER = {kauai: [22.05, -159.5], oahu: [21.45, -157.95], maui: [20.8, -156.4], hawaii: [19.6, -155.5]};
  var GOLD = '#e2a332', CREAM = '#fdf2d6', TEAL = '#0b485b';

  var A, N, S, stars = [], byHip = {}, figs = [], root, cv, cx, W = 0, H = 0, dpr = 1, raf = 0, timer = 0, opener = null;
  var st = {open: false, mode: 'map', az: 180, alt: 45, fov: 80, shift: 0, sel: null, line: null, obs: null, hits: [], play: false, place: null, finding: false, tab: 'culture'};
  var cam = {on: false, stream: null, rel: null, abs: null, off: null, frozen: false, dAz: 0, dAlt: 0, fov: CAM_LONG, got: false, ios: false, target: null, moved: false};

  var WEST = {}, SCI = {};   // names of stars with no Hawaiian one, and [light years, magnitude, color] of each star with a card
  // ── small tools ──────────────────────────────────────────────────────────────────────────────────────────
  function esc(s){ return String(s == null ? '' : s).replace(/[&<>"']/g, function(c){ return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]; }); }
  function $(s){ return root.querySelector(s); }
  function count(ev, label){ try { if (window._cultureCount) window._cultureCount(ev, label); } catch(e){} }
  function norm(a){ return ((a % 360) + 360) % 360; }
  function wrap(a){ return norm(a + 180) - 180; }
  function dot(a, b){ return a[0]*b[0] + a[1]*b[1] + a[2]*b[2]; }
  function cross(a, b){ return [a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]]; }
  function unit(a){ var l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0]/l, a[1]/l, a[2]/l]; }
  // Directions are [east, north, up].
  function vec(az, alt){ var c = Math.cos(alt*D2R); return [c*Math.sin(az*D2R), c*Math.cos(az*D2R), Math.sin(alt*D2R)]; }
  function azOf(v){ return norm(Math.atan2(v[0], v[1])*R2D); }
  function altOf(v){ return Math.asin(Math.max(-1, Math.min(1, v[2])))*R2D; }
  function apart(a, b){ return Math.acos(Math.max(-1, Math.min(1, dot(a, b))))*R2D; }
  function inHawaii(o){ return o.lat > 18.5 && o.lat < 22.6 && o.lon > -161 && o.lon < -154; }
  function now(){ return new Date((window._skyClock || Date.now()) + (st.mode === 'map' ? st.shift*36e5 : 0)); }
  function clock(d){ return d.toLocaleTimeString('en-US', Object.assign({hour: 'numeric', minute: '2-digit'}, inHawaii(st.obs) ? {timeZone: 'Pacific/Honolulu'} : {})); }
  var WAY = ['north', 'northeast', 'east', 'southeast', 'south', 'southwest', 'west', 'northwest'];
  function way(az){ return WAY[Math.round(norm(az)/45) % 8]; }

  // The house of the Hawaiian star compass (Nainoa Thompson) where a star comes up or goes down: 32 houses of 11.25
  // degrees, counted from east or west toward north or south.
  var HOUSES = ['', 'Lā', 'ʻĀina', 'Noio', 'Manu', 'Nālani', 'Nā Leo', 'Haka'];
  // A star's house goes by its declination, in whole degrees, as in the tables of the Polynesian Voyaging Society. So it
  // is the same on every island. Two stars sit close to a wall between houses, and `dec` in names.json is the number of the tables.
  function houseOf(dec, setting){ var d = Math.round(dec); return house(setting ? 270 + d : 90 - d); }
  function house(az){
    var a = norm(az), i = Math.round(a / 11.25) % 32;
    if (i % 8 === 0) return ['ʻĀkau', 'Hikina', 'Hema', 'Komohana'][i / 8];
    var q = i < 8 ? 'Koʻolau' : i < 16 ? 'Malanai' : i < 24 ? 'Kona' : 'Hoʻolua';
    var n = i < 8 ? 8 - i : i < 16 ? i - 8 : i < 24 ? 24 - i : i - 24;
    return HOUSES[n] + ' ' + q;
  }

  // ── where everything is ──────────────────────────────────────────────────────────────────────────────────
  function observer(){
    var slug = (window.ACTIVE && window.ACTIVE.slug) || 'kauai', c = CENTER[slug] || CENTER.kauai, u = window._userLocation;
    if (st.place && (st.mode === 'camera' || inHawaii(st.place))) return st.place;
    if (u && inHawaii(u)) return {lat: u.lat, lon: u.lon};
    return {lat: c[0], lon: c[1]};
  }
  // Where the phone is, asked for on every opening unless we had it within 12 hours. It stays on the phone: a tenth of a
  // degree (some 7 miles) is kept for the next opening, which moves no star by more than that tenth.
  var PLACE = 'os_sky_place', placeT = 0;
  function locate(){
    var p = null; st.place = null; st.finding = false; clearTimeout(placeT);
    try { p = JSON.parse(localStorage.getItem(PLACE)); } catch(e){}
    if (p && isFinite(p.lat) && isFinite(p.lon) && Math.abs(Date.now() - p.t) < 432e5){ st.place = {lat: p.lat, lon: p.lon}; return; }
    if (!navigator.geolocation) return;
    var done = function(q){
      clearTimeout(placeT); st.finding = false;
      if (q){ st.place = {lat: q.coords.latitude, lon: q.coords.longitude}; try { localStorage.setItem(PLACE, JSON.stringify({lat: +st.place.lat.toFixed(1), lon: +st.place.lon.toFixed(1), t: Date.now()})); } catch(e){} }
      if (st.open){ compute(true); var b = $('.sk-play [data-finding]'), h = $('.sk-play [role=status]'); if (b) b.removeAttribute('data-finding'); if (h) h.textContent = placeText(); draw(); }
    };
    // No answer in 8 seconds: go on from the middle of the island. An answer that comes later still counts.
    st.finding = true; placeT = setTimeout(function(){ done(null); }, 8000);
    navigator.geolocation.getCurrentPosition(done, function(){ done(null); }, {maximumAge: 6e5, timeout: 9000});
  }
  var sky = null;
  function compute(force){
    var t = now(), o = observer(), key = o.lat.toFixed(3) + ',' + o.lon.toFixed(3);
    if (!force && sky && sky.key === key && Math.abs(t - sky.t) < 4000) return sky;
    st.obs = o;
    var ob = new A.Observer(o.lat, o.lon, 0), at = A.MakeTime(t), m = A.Rotation_EQJ_HOR(at, ob).rot;
    // Astronomy Engine turns x to north, y to west and z to up.
    var turn = function(p){ var x = m[0][0]*p[0]+m[1][0]*p[1]+m[2][0]*p[2], y = m[0][1]*p[0]+m[1][1]*p[1]+m[2][1]*p[2], z = m[0][2]*p[0]+m[1][2]*p[1]+m[2][2]*p[2]; return [-y, x, z]; };
    var body = function(name){ var e = A.Equator(A.Body[name], at, ob, true, true), h = A.Horizon(at, ob, e.ra, e.dec, 'normal'); return {v: vec(h.azimuth, h.altitude), az: h.azimuth, alt: h.altitude, ra: e.ra, dec: e.dec, au: e.dist}; };
    sky = {t: +t, key: key, ob: ob, at: at, turn: turn, sun: body('Sun'), moon: body('Moon'), planets: {}};
    Object.keys(N.planets).forEach(function(p){ sky.planets[p] = body(p); });
    sky.gast = A.SiderealTime(at);
    var il = A.Illumination(A.Body.Moon, at); sky.moon.lit = il.phase_fraction; sky.moon.phase = A.MoonPhase(at);
    for (var i = 0; i < stars.length; i++) stars[i].v = turn(stars[i].j);
    figs.forEach(function(f){ f.arcs = f.segs.map(function(s){ return s.map(turn); }); });
    sky.milky = MILKY.map(function(p){ return {v: turn(p.j)}; }); sky.band = BAND.map(function(c){ return c.map(turn); }); sky.pole = turn([0, 0, 1]);
    // 0 at night, 1 in full daylight
    sky.day = Math.max(0, Math.min(1, (sky.sun.alt + 12) / 14));
    return sky;
  }
  // The plane of the galaxy, for the name of the Milky Way, and the net its painting is laid on: 90 steps along the plane,
  // counted from the center, and 5 across it, 26 degrees to either side.
  var BAND_H = 26, GAL = (function(){ var pole = eq(192.859, 27.128), mid = eq(266.405, -28.936); return {p: pole, m: mid, s: cross(pole, mid)}; })();
  function gal(l, b){ var c = Math.cos(b*D2R), x = c*Math.cos(l*D2R), y = c*Math.sin(l*D2R), z = Math.sin(b*D2R); return [0,1,2].map(function(i){ return GAL.m[i]*x + GAL.s[i]*y + GAL.p[i]*z; }); }
  var MILKY = [], BAND = [];
  for (var gl = 0; gl <= 360; gl += 4){ if (gl < 360) MILKY.push({j: gal(gl, 0)}); BAND.push([1, .5, 0, -.5, -1].map(function(f){ return gal(180 - gl, f*BAND_H); })); }
  function eq(ra, dec){ var c = Math.cos(dec*D2R); return [c*Math.cos(ra*D2R), c*Math.sin(ra*D2R), Math.sin(dec*D2R)]; }
  // Great circles between two stars, in short steps, so a long line bends as the sky does.
  function arc(a, b){ var d = apart(a, b), n = Math.max(1, Math.ceil(d/4)), o = [], s = Math.sin(d*D2R); for (var i = 0; i <= n; i++){ var f = i/n, p = s < 1e-6 ? 1 - f : Math.sin((1-f)*d*D2R)/s, q = s < 1e-6 ? f : Math.sin(f*d*D2R)/s; o.push([0,1,2].map(function(k){ return a[k]*p + b[k]*q; })); } return o; }

  // When a star next comes up and goes down, from its hour angle.
  function rises(j){
    var m = A.Rotation_EQJ_EQD(sky.at).rot, x = m[0][0]*j[0]+m[1][0]*j[1]+m[2][0]*j[2], y = m[0][1]*j[0]+m[1][1]*j[1]+m[2][1]*j[2], z = m[0][2]*j[0]+m[1][2]*j[1]+m[2][2]*j[2];
    return riseOf(norm(Math.atan2(y, x)*R2D)/15, Math.asin(z)*R2D);
  }
  function riseOf(ra, dec){
    var la = st.obs.lat*D2R, d = dec*D2R, c = (Math.sin(-.57*D2R) - Math.sin(la)*Math.sin(d)) / (Math.cos(la)*Math.cos(d));
    if (c <= -1) return {always: true}; if (c >= 1) return {never: true};
    var h0 = Math.acos(c)*R2D/15, ha = sky.gast + st.obs.lon/15 - ra, md = function(h){ return ((h % 24) + 24) % 24; };
    var azr = Math.acos(Math.max(-1, Math.min(1, (Math.sin(d) - Math.sin(la)*Math.sin(-.57*D2R)) / (Math.cos(la)*Math.cos(-.57*D2R)))))*R2D;
    return {rise: new Date(sky.t + md(-h0 - ha)/1.0027379*36e5), set: new Date(sky.t + md(h0 - ha)/1.0027379*36e5), azRise: azr, azSet: 360 - azr, dec: dec};
  }
  function nextSun(alt, dir){ try { var r = A.SearchAltitude(A.Body.Sun, sky.ob, dir, sky.at, 1.2, alt); return r ? r.date : null; } catch(e){ return null; } }
  function nextMoon(dir){ try { var r = A.SearchRiseSet(A.Body.Moon, sky.ob, dir, sky.at, 2); return r ? r.date : null; } catch(e){ return null; } }
  // The name of the night, counted from the first evening on which the new crescent stands more than 5 degrees up as the
  // sun goes down. That agrees with Bishop Museum's calendar of 2026. A month has 29 or 30 nights, and the last one is
  // always Muku. A printed calendar can be a night off, because it goes by what is seen, and the card says so.
  function firstEve(newMoon){
    for (var i = 0, t = newMoon; i < 4; i++){
      var s = A.SearchRiseSet(A.Body.Sun, sky.ob, -1, t, 2), e = A.Equator(A.Body.Moon, s, sky.ob, true, true);
      if (A.Horizon(s, sky.ob, e.ra, e.dec, 'normal').altitude > 5) return +s.date; t = s.AddDays(.2);
    }
    return +s.date;
  }
  function moonNight(){
    var day = 864e5, eve = function(t){ return Math.floor((t - 36e6 - day/2)/day); };   // the night that t belongs to, noon to noon in Hawaiʻi
    var last = A.SearchMoonPhase(0, sky.at.AddDays(1), -32), from = eve(firstEve(last)), tn = eve(sky.t);
    if (from > tn){ last = A.SearchMoonPhase(0, last.AddDays(-2), -31); from = eve(firstEve(last)); }
    var next = eve(firstEve(A.SearchMoonPhase(0, last.AddDays(20), 15)));
    return tn === next - 1 ? N.moon.nights[29] : N.moon.nights[Math.max(0, Math.min(28, tn - from))];
  }

  // ── looking ──────────────────────────────────────────────────────────────────────────────────────────────
  // view(): the three axes of the screen in the sky, and how a direction lands on it.
  function view(){
    if (st.mode === 'camera'){
      var b = camAxes(); if (!b) return null;
      var f = (Math.max(W, H)/2) / Math.tan(camLong()*D2R/2);
      return {r: b.r, u: b.u, f: b.f, k: f, flat: true};
    }
    var fw = vec(st.az, st.alt), r = [Math.cos(st.az*D2R), -Math.sin(st.az*D2R), 0];
    return {r: r, u: cross(r, fw), f: fw, k: (Math.min(W, H)/2) / (2*Math.tan(st.fov*D2R/4)), flat: false};
  }
  // The part of the screen between the title and the buttons or the card. The map puts its middle there. The camera
  // cannot: its middle is where the phone points.
  var free = [0, 0];
  function room(){ var t = $('.sk-say'), b = $('.sk-sheet'); if (b.hidden) b = $('.sk-foot-bar'); var y = b.getBoundingClientRect().top; free = [t.classList.contains('warn') ? 60 : t.getBoundingClientRect().bottom + 4, b.offsetWidth < W*.8 ? H - 10 : y + (b.classList.contains('sk-sheet') ? -4 : 14)]; }
  function midX(){ var b = $('.sk-sheet'); return st.mode === 'camera' || b.hidden || b.offsetWidth > W*.8 ? W/2 : b.getBoundingClientRect().left/2; }
  function mid(){ return st.mode === 'camera' ? H/2 : (free[0] + free[1])/2; }
  function put(w, v){
    var z = dot(v, w.f), x = dot(v, w.r), y = dot(v, w.u), s;
    if (w.flat){ if (z < .08) return null; s = w.k/z; } else { if (z < -.75) return null; s = 2*w.k/(1 + z); }
    return [midX() + x*s, mid() - y*s];
  }
  function seen(p, m){ m = m || 0; return p && p[0] > -m && p[0] < W + m && p[1] > -m && p[1] < H + m; }

  // Before the compass has spoken nobody knows which way the phone looks: no names, no arrow, and by day no picture.
  function blind(){ return st.mode === 'camera' && cam.off == null && !cam.frozen; }
  function draw(){
    if (!st.open || !cx) return;
    compute(); room();
    var w = view(), cameraOn = st.mode === 'camera', video = cameraOn && cam.stream;
    cx.setTransform(dpr, 0, 0, dpr, 0, 0); cx.clearRect(0, 0, W, H); st.hits = [];
    var day = sky.day, guard = false;
    if (cameraOn && w && !blind()){ guard = sky.sun.alt > -3 && apart(w.f, sky.sun.v) < SUN_KEEP; }
    var none = blind() && !cam.target; root.classList.toggle('sun-guard', guard || (none && sky.sun.alt > -3));
    if (!video || guard || none){
      var g = cx.createLinearGradient(0, 0, 0, H), mix = function(a, b){ return 'rgb(' + a.map(function(c, i){ return Math.round(c + (b[i]-c)*day); }).join() + ')'; };
      g.addColorStop(0, mix([3,18,26], [22,84,108])); g.addColorStop(1, mix([9,56,72], [70,142,162]));
      cx.fillStyle = g; cx.fillRect(0, 0, W, H);
    }
    if (!w || guard || none){ boxes = []; paintBar(guard && !none); return; }
    if (!video) milky(w);
    ground(w, video);
    lines(w, video);
    boxes = [];
    // Bright things first, so that their names win the room.
    skyBodies(w, video);
    dots(w, video);
    figNames(w, video);
    if (cameraOn){ aim(w); }
    paintBar(false);
  }
  var boxes = [];
  var sides = {}, SMALL = "500 11px 'DM Sans',system-ui,sans-serif";
  function label(text, x, y, o){
    o = o || {}; cx.font = (o.w || 600) + ' ' + (o.s || 13) + "px 'DM Sans',system-ui,sans-serif";
    var tw = cx.measureText(text).width, h = (o.s || 13) + 5, sub = o.sub || '', H1 = h, tries;
    if (sub){ cx.font = SMALL; tw = Math.max(tw, cx.measureText(sub).width); h += 13; }
    tries = o.mid ? [[x - tw/2, y], [x - tw/2, y + 16], [x - tw/2, y - 16]] : [[x + 9, y - H1/2], [x - 9 - tw, y - H1/2], [x - tw/2, y + 9], [x - tw/2, y - 9 - h]];
    // A name keeps the side it had, so that it does not hop around its star while the sky moves.
    var was = o.hit && !o.mid ? sides[o.hit] : 0; if (was) tries.unshift(tries.splice(was, 1)[0]);
    for (var i = 0; i < tries.length; i++){
      var b = [tries[i][0] - 2, tries[i][1] - 1, tw + 4, h + 1];
      if (b[0] < 4 || b[0] + b[2] > W - 4 || b[1] < free[0] || b[1] + b[3] > free[1]) continue;
      if (!o.force && boxes.some(function(q){ return b[0] < q[0]+q[2] && b[0]+b[2] > q[0] && b[1] < q[1]+q[3] && b[1]+b[3] > q[1]; })) continue;
      boxes.push(b);
      cx.textBaseline = 'middle'; cx.textAlign = 'left'; cx.lineWidth = 3.5; cx.lineJoin = 'round'; cx.strokeStyle = 'rgba(3,18,26,.82)';
      cx.font = (o.w || 600) + ' ' + (o.s || 13) + "px 'DM Sans',system-ui,sans-serif"; cx.strokeText(text, tries[i][0], tries[i][1] + H1/2); cx.fillStyle = o.c || CREAM; cx.fillText(text, tries[i][0], tries[i][1] + H1/2);
      if (sub){ cx.font = SMALL; cx.strokeText(sub, tries[i][0], tries[i][1] + H1 + 5); cx.fillStyle = '#f2c66d'; cx.fillText(sub, tries[i][0], tries[i][1] + H1 + 5); }
      if (o.hit && !o.mid) sides[o.hit] = was ? (i === 0 ? was : i <= was ? i - 1 : i) : i;
      if (o.hit) st.hits.push({box: b, id: o.hit});
      return true;
    }
    return false;
  }
  // The paintings. Each is drawn when it has arrived, and the sky works without them.
  var ART = {};
  function art(k){
    if (!ART[k]){ var i = new Image(); ART[k] = i; i.onload = function(){ i.ok = true; if (st.open) draw(); }; i.src = '/culture/sky/' + k + '.webp?v=' + V; }
    return ART[k].ok ? ART[k] : null;
  }
  // One cell of a painting on its place on the screen, whose corners are a, b (top) and d, e (bottom). It is laid as the
  // parallelogram closest to them, with a rim of its neighbors around it, so that no gap shows between two cells.
  function patch(c, im, x, y, w, h, a, b, d, e, s){
    var f = function(i){ return [(b[i] - a[i] + e[i] - d[i])/2/w, (d[i] - a[i] + e[i] - b[i])/2/h, (a[i] + b[i] + d[i] + e[i])/4]; }, p = f(0), q = f(1), ox = w*.07 + 1, oy = h*.03 + 1;
    var x0 = Math.max(0, x - ox), y0 = Math.max(0, y - oy), x1 = Math.min(im.width, x + w + ox), y1 = Math.min(im.height, y + h + oy);
    c.setTransform(s*p[0], s*q[0], s*p[1], s*q[1], s*p[2], s*q[2]); c.drawImage(im, x0, y0, x1 - x0, y1 - y0, x0 - x - w/2, y0 - y - h/2, x1 - x0, y1 - y0);
  }
  var layer = null, soft = null;
  function milky(w){
    var im = art('milky'), k = .92*(1 - sky.day); if (!im || k < .03) return;
    // On a layer of its own, half size, then added to the sky as light. The painting carries 32 pixels of its
    // other end on each side, so that no gap shows where the ends meet.
    if (!layer) layer = document.createElement('canvas');
    var s = .5*dpr, lw = Math.ceil(W*s), lh = Math.ceil(H*s); if (layer.width !== lw || layer.height !== lh){ layer.width = lw; layer.height = lh; }
    var c = layer.getContext('2d'), cw = (im.width - 64)/90, ch = im.height/4, last = null;
    c.setTransform(1, 0, 0, 1, 0, 0); c.fillStyle = '#000'; c.fillRect(0, 0, lw, lh);
    sky.band.forEach(function(col, i){
      var q = col.map(function(v){ return v[2] < -.35 ? null : put(w, v); });
      if (last) for (var j = 0; j < 4; j++){ var a = last[j], b = q[j], d = last[j+1], e = q[j+1]; if (a && b && d && e && (seen(a, 60) || seen(b, 60) || seen(d, 60))) patch(c, im, 32 + (i-1)*cw, j*ch, cw, ch, a, b, d, e, s); }
      last = q;
    });
    cx.save(); cx.globalCompositeOperation = 'screen'; cx.globalAlpha = k; cx.drawImage(layer, 0, 0, W, H); cx.restore();
  }
  // Island ridges around the horizon, six paintings of 60 degrees, every other one mirrored so that the ends meet. They
  // reach 6 degrees up. The horizon itself is row 180 of 422.
  function ridges(w){
    var day = sky.day > .45, im = art(day ? 'ridge-day' : 'ridge-night'); if (!im) return;
    var deg = function(row){ return (180 - row)*6/170; }, rows = [0, .12, .25, .43, .7, 1].map(function(f){ return f*im.height; }), n = 20, cw = im.width/n, last = null;
    for (var i = 0; i <= 120; i++){
      var q = rows.map(function(y){ return put(w, vec(i*3, deg(y))); }); if (w.flat) q.push(put(w, vec(i*3, -60)));
      if (last) for (var j = 0; j < q.length - 1; j++){
        var a = last[j], b = q[j], d = last[j+1], e = q[j+1]; if (!a || !b || !d || !e || (w.flat && j < 5 && !seen(a, 200) && !seen(b, 200) && !seen(d, 200))) continue;
        if (j === 5){ cx.setTransform(dpr, 0, 0, dpr, 0, 0); cx.fillStyle = day ? '#093a42' : '#010e14'; cx.beginPath(); cx.moveTo(a[0] - 1, a[1]); cx.lineTo(b[0] + 1, b[1]); cx.lineTo(e[0] + 1, e[1]); cx.lineTo(d[0] - 1, d[1]); cx.fill(); continue; }
        if (!seen(a, 90) && !seen(b, 90) && !seen(d, 90)) continue;
        var k = (i-1) % 40, m = k >= n, h = rows[j+1] - rows[j]; patch(cx, im, (m ? 39 - k : k)*cw, rows[j], cw, h, m ? b : a, m ? a : b, m ? e : d, m ? d : e, dpr);
      }
      last = q;
    }
    cx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  // Soft light around the brightest stars and the planets.
  function glow(p, r, a){
    if (!soft){ soft = document.createElement('canvas'); soft.width = soft.height = 64; var c = soft.getContext('2d'), g = c.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(255,248,226,.9)'); g.addColorStop(.25, 'rgba(233,240,255,.28)'); g.addColorStop(1, 'rgba(233,240,255,0)'); c.fillStyle = g; c.fillRect(0, 0, 64, 64); }
    cx.save(); cx.globalAlpha *= a; cx.drawImage(soft, p[0] - r, p[1] - r, 2*r, 2*r); cx.restore();
  }
  function ground(w, video){
    // The horizon. On the map it is a true circle in this projection, so the land is everything outside it.
    if (!w.flat){
      var h = Math.max(.6, st.alt)*D2R, c = 2*w.k/Math.tan(h), r = 2*w.k/Math.sin(h);
      cx.beginPath(); cx.rect(-2, -2, W+4, H+4); cx.arc(midX(), mid() - c, r, 0, 2*Math.PI, true); cx.fillStyle = sky.day > .45 ? '#093a42' : '#010e14'; cx.fill('evenodd'); ridges(w);
      cx.beginPath(); cx.arc(midX(), mid() - c, r, 0, 2*Math.PI); cx.strokeStyle = 'rgba(253,242,214,.28)'; cx.lineWidth = 1; cx.stroke();
    } else {
      if (!video) ridges(w);
      cx.beginPath(); var pen = false; for (var a = 0; a <= 360; a += 3){ var p = put(w, vec(a, 0)); if (!p){ pen = false; continue; } cx[pen ? 'lineTo' : 'moveTo'](p[0], p[1]); pen = true; }
      cx.strokeStyle = 'rgba(253,242,214,.6)'; cx.lineWidth = 1.4; cx.stroke();
    }
    var tk = {0: 'ʻĀkau, north', 90: 'Hikina, east', 180: 'Hema, south', 270: 'Komohana, west', 45: 'Koʻolau', 135: 'Malanai', 225: 'Kona', 315: 'Hoʻolua'};
    Object.keys(tk).forEach(function(k){ var p = put(w, vec(+k, 0)); if (seen(p, 40)) label(tk[k], p[0], p[1] + 5, {mid: true, s: +k % 90 ? 11 : 12.5, c: +k % 90 ? 'rgba(253,242,214,.75)' : GOLD, force: true}); });
  }
  function on(f){ return !st.line || f.line === st.line; }
  function lines(w, video){
    figs.forEach(function(f){
      var hot = st.sel && (st.sel === 'f:' + f.k || st.sel === 'l:' + f.line), dim = !on(f);
      cx.beginPath();
      f.arcs.forEach(function(s){ var pen = false; s.forEach(function(v){ var p = v[2] < -.01 ? null : put(w, v); if (!p || !seen(p, 900)){ pen = false; return; } cx[pen ? 'lineTo' : 'moveTo'](p[0], p[1]); pen = true; }); });
      cx.setLineDash(f.dash ? [5, 6] : []); cx.lineCap = 'round';
      if (video){ cx.strokeStyle = 'rgba(3,18,26,.55)'; cx.lineWidth = hot ? 6 : 4; cx.stroke(); }
      cx.strokeStyle = hot ? GOLD : f.line ? 'rgba(226,163,50,' + (dim ? .16 : video ? .95 : .66) + ')' : 'rgba(253,242,214,' + (dim ? .1 : .32) + ')'; cx.lineWidth = hot ? 3 : 1.6; cx.stroke(); cx.setLineDash([]);
    });
  }
  function dots(w, video){
    var lim = video ? 3.6 : st.mode === 'camera' ? 4.6 : st.fov > 75 ? 4.5 : 5.2, hollow = st.mode === 'camera' && sky.day > .5, named = [];
    for (var i = 0; i < stars.length; i++){
      var s = stars[i], info = N.stars[s.id]; if (s.v[2] < 0 || (s.m > lim && !info && !s.used)) continue;
      var p = put(w, s.v); if (!seen(p, 4)) continue;
      var r = Math.max(.7, 3.7 - .62*s.m), dim = st.line && !s.lines[st.line];
      cx.globalAlpha = dim ? .35 : Math.min(1, 1.15 - .13*s.m); if (info && !dim) cx.globalAlpha = 1;
      if (info) r = Math.max(2.1, r);
      if (!video && !hollow && !dim && s.m < 1.8) glow(p, r*5.5, .75*(1 - .6*sky.day));
      cx.beginPath(); cx.arc(p[0], p[1], r, 0, 7);
      if (hollow && r > 1.4){ cx.strokeStyle = 'rgba(3,18,26,.7)'; cx.lineWidth = 4; cx.stroke(); cx.strokeStyle = '#fff'; cx.lineWidth = 1.7; cx.stroke(); }
      else { if (video){ cx.fillStyle = 'rgba(3,18,26,.6)'; cx.arc(p[0], p[1], r + 1.5, 0, 7); cx.fill(); cx.beginPath(); cx.arc(p[0], p[1], r, 0, 7); } cx.fillStyle = s.c; cx.fill(); }
      cx.globalAlpha = 1;
      if (st.sel === 's:' + s.id) ring(p, 13);
      if (info || WEST[s.id]) st.hits.push({p: p, id: 's:' + s.id, m: s.m - (info ? 2 : 0)});
      if (info && info.hw && !dim) named.push([s, info, p]);
    }
    named.sort(function(a, b){ return a[0].m - b[0].m; });
    // On a wide view only the brighter ones carry their name. The rest get theirs when you zoom in or pick their line.
    var fine = st.mode === 'camera' ? 3 : st.fov < 45 ? 7 : st.line ? 3 : st.fov < 70 ? 2.5 : 1.7;
    named.forEach(function(n){ if (n[0].m <= fine || st.sel === 's:' + n[0].id) label(n[1].hw, n[2][0], n[2][1], {s: n[0].m < 1.3 ? 14 : 12.5, hit: 's:' + n[0].id, sub: farOf('s:' + n[0].id)}); });
  }
  // How far away it is, in the words that stand under its name on the map.
  function farOf(id){
    var k = id.slice(2);
    if (id === 'moon') return Math.round(sky.moon.au*92955.807)*1000 >= 1e5 ? (Math.round(sky.moon.au*92955.807)*1000).toLocaleString('en-US') + ' miles' : '';
    if (id[0] === 'p'){ var m = Math.round(sky.planets[k].au*8.3167); return m < 90 ? m + ' light minutes' : (m/60).toFixed(1) + ' light hours'; }
    var o = N.stars[k] || N.west[k], ly = o && o.ly || SCI[k] && SCI[k][0]; return ly ? (+ly ? (+ly).toLocaleString('en-US') : ly) + ' light years' : '';
  }
  function ring(p, r){ cx.beginPath(); cx.arc(p[0], p[1], r, 0, 7); cx.strokeStyle = GOLD; cx.lineWidth = 2.2; cx.stroke(); }
  function skyBodies(w, video){
    Object.keys(sky.planets).forEach(function(k){
      var b = sky.planets[k]; if (b.alt < 0) return; var p = put(w, b.v); if (!seen(p, 6)) return;
      if (!video) glow(p, 24, .8);
      cx.beginPath(); cx.arc(p[0], p[1], 4.6, 0, 7); cx.fillStyle = {Mars: '#f3b08a', Saturn: '#f0dfae'}[k] || '#fffaf0'; cx.fill(); cx.strokeStyle = 'rgba(3,18,26,.6)'; cx.lineWidth = 1; cx.stroke();
      if (st.sel === 'p:' + k) ring(p, 14);
      st.hits.push({p: p, id: 'p:' + k, m: -4}); label(N.planets[k].hw, p[0], p[1], {s: 14, hit: 'p:' + k, sub: farOf('p:' + k)});
    });
    if (sky.moon.alt > -1){ var q = put(w, sky.moon.v); if (seen(q, 30)){ if (!video) glow(q, 70, .25 + .45*sky.moon.lit*(1 - sky.day)); moonAt(w, q, Math.max(16, w.k*.0046)); st.hits.push({p: q, id: 'moon', m: -12}); if (st.sel === 'moon') ring(q, 25); label(N.moon.hw, q[0] + 10, q[1], {s: 14, hit: 'moon', sub: farOf('moon')}); } }
    // The sun is on the map only. The camera view never marks it.
    if (sky.sun.alt > -1 && !w.flat){ var u = put(w, sky.sun.v); if (seen(u, 30)){ var g = cx.createRadialGradient(u[0], u[1], 4, u[0], u[1], 34); g.addColorStop(0, 'rgba(255,240,196,1)'); g.addColorStop(.35, 'rgba(255,226,150,.8)'); g.addColorStop(1, 'rgba(255,226,150,0)'); cx.fillStyle = g; cx.beginPath(); cx.arc(u[0], u[1], 34, 0, 7); cx.fill(); st.hits.push({p: u, id: 'sun', m: -20}); label(N.sun.hw, u[0] + 10, u[1], {s: 14, hit: 'sun'}); } }
  }
  function moonAt(w, q, r){
    // The lit side faces the sun: step a little from the moon toward it, and see which way that goes on the screen.
    var m = sky.moon.v, d = dot(m, sky.sun.v), to = unit([0,1,2].map(function(i){ return sky.sun.v[i] - d*m[i]; })), a = Math.atan2(-dot(to, w.u), dot(to, w.r)), k = 1 - 2*sky.moon.lit;
    var im = art('moon'), po = sky.pole, dp = dot(m, po), no = unit([0,1,2].map(function(i){ return po[i] - dp*m[i]; })), up = Math.atan2(dot(no, w.r), dot(no, w.u));
    var disc = function(al){ if (!im) return; cx.save(); cx.globalAlpha = al; cx.rotate(up - a); cx.drawImage(im, -r, -r, 2*r, 2*r); cx.restore(); };
    cx.save(); cx.translate(q[0], q[1]); cx.rotate(a);
    cx.beginPath(); cx.arc(0, 0, r, 0, 7); cx.fillStyle = '#22404c'; cx.fill(); disc(.16);
    cx.save(); cx.beginPath(); cx.arc(0, 0, r, -Math.PI/2, Math.PI/2); cx.ellipse(0, 0, Math.abs(k)*r, r, 0, Math.PI/2, -Math.PI/2, k > 0); cx.fillStyle = '#fff6de'; cx.fill(); cx.clip(); disc(.9); cx.restore();
    cx.beginPath(); cx.arc(0, 0, r, 0, 7); cx.strokeStyle = 'rgba(3,18,26,.55)'; cx.lineWidth = 1; cx.stroke(); cx.restore();
  }
  function figNames(w, video){
    figs.forEach(function(f){
      if (f.same || !on(f)) return;
      var c = [0,0,0], n = 0; f.segs.forEach(function(s, i){ [f.arcs[i][0], f.arcs[i][f.arcs[i].length-1]].forEach(function(v){ c = [c[0]+v[0], c[1]+v[1], c[2]+v[2]]; n++; }); });
      c = unit(c); if (c[2] < .02) return; var p = put(w, c); if (!seen(p)) return;
      if (f.k === 'nakao' && w.k < 700) return;
      label(f.hw, p[0], p[1] + (f.k === 'makalii' ? 12 : 0), {mid: true, s: 12, w: 700, c: '#f2c66d', hit: 'f:' + f.k});
    });
    if (!st.line && !video){ var best = null; sky.milky.forEach(function(m){ if (m.v[2] < .3) return; var p = put(w, m.v); if (!seen(p, -60)) return; var d = Math.hypot(p[0]-W*.3, p[1]-H*.35); if (!best || d < best[0]) best = [d, p]; }); if (best) label(N.milkyway.hw, best[1][0], best[1][1], {mid: true, s: 12, c: 'rgba(253,242,214,.7)', hit: 'milky'}); }
  }

  // ── tapping ──────────────────────────────────────────────────────────────────────────────────────────────
  function hit(x, y){
    var i, h; for (i = 0; i < st.hits.length; i++){ h = st.hits[i]; if (h.box && x > h.box[0]-6 && x < h.box[0]+h.box[2]+6 && y > h.box[1]-6 && y < h.box[1]+h.box[3]+6) return h.id; }
    var best = null; st.hits.forEach(function(q){ if (!q.p) return; var d = Math.hypot(q.p[0]-x, q.p[1]-y); if (d > 26) return; var s = d + 3*q.m; if (!best || s < best[0]) best = [s, q.id]; });
    if (best) return best[1];
    var w = view(), fb = null; if (!w) return null;
    figs.forEach(function(f){ if (!on(f)) return; f.arcs.forEach(function(s){ for (var j = 1; j < s.length; j++){ if (s[j][2] < 0 || s[j-1][2] < 0) continue; var a = put(w, s[j-1]), b = put(w, s[j]); if (!a || !b) continue; var L = Math.hypot(b[0]-a[0], b[1]-a[1]) || 1, t = Math.max(0, Math.min(1, ((x-a[0])*(b[0]-a[0]) + (y-a[1])*(b[1]-a[1]))/L/L)), d = Math.hypot(a[0]+t*(b[0]-a[0])-x, a[1]+t*(b[1]-a[1])-y); if (d < 16 && (!fb || d < fb[0])) fb = [d, f]; } }); });
    return fb ? (fb[1].same ? 'l:' + fb[1].same : 'f:' + fb[1].k) : null;
  }

  var KIND = {old: 'Recorded Hawaiian name', 'new': 'Hawaiian name given in modern times', map: "Name on Bishop Museum's sky map"};
  function fact(b, s){ return '<div><b>' + b + '</b><span>' + s + '</span></div>'; }
  function placeFacts(alt, az, r){
    var o = alt > 0 ? fact(Math.round(alt) + '° up', 'in the ' + way(az)) : fact('Not up', st.shift ? 'at this hour' : 'right now');
    if (r.always) return o + fact('Never sets', 'at this latitude');
    if (r.never) return o + fact('Never rises', 'at this latitude');
    return o + (alt > 0 ? fact(clock(r.set), 'goes down') : fact(clock(r.rise), 'comes up'));
  }
  // When a star is up in the evening: the dates on which it stands well up at 9 PM, and the one on which it is highest then.
  function season(ra, dec){
    var la = st.obs.lat, low = -la + 90 - Math.abs(dec), top = 90 - Math.abs(la - dec), side = dec > la ? 'north' : 'south';
    if (dec > 90 - la) return dec > 88 ? 'Every night of the year, at the same place in the north.' : 'It never sets here. It is highest at 9 PM around ' + dayOf(ra) + ', ' + Math.round(top) + '° up in the north.';
    if (top < 3) return '';
    var min = Math.min(20, top*.55), c = (Math.sin(min*D2R) - Math.sin(la*D2R)*Math.sin(dec*D2R)) / (Math.cos(la*D2R)*Math.cos(dec*D2R)), h = Math.acos(Math.max(-1, Math.min(1, c)))*R2D/15;
    return 'At 9 PM it is well up from ' + dayOf(ra - h, true) + ' to ' + dayOf(ra + h, true) + '. It is highest around ' + dayOf(ra) + ', ' + (top > 84 ? 'almost straight overhead' : Math.round(top) + '° up in the ' + side) + '.';
  }
  // The day on which the sky is turned to this hour of right ascension at 9 PM, in Hawaiʻi or where the phone is.
  function dayOf(ra, rough){
    var h = ((sky.t/36e5 + st.obs.lon/15) % 24 + 24) % 24, t9 = 21 + (inHawaii(st.obs) ? 10 + st.obs.lon/15 : 0), lst = sky.gast + st.obs.lon/15 + (t9 - h)*1.0027379;
    var days = ((((ra - lst) % 24) + 24) % 24)*15.2184, d = new Date(sky.t + days*864e5), z = inHawaii(st.obs) ? {timeZone: 'Pacific/Honolulu'} : {}, m = d.toLocaleDateString('en-US', Object.assign({month: 'long'}, z)), n = +d.toLocaleDateString('en-US', Object.assign({day: 'numeric'}, z));
    return rough ? (n < 11 ? 'early ' : n < 21 ? 'mid ' : 'late ') + m : m + ' ' + n;
  }
  function part(t, x){ return x ? '<h3>' + t + '</h3><p>' + esc(x) + '</p>' : ''; }
  // ── the card, laid out like the card of an ahupuaʻa in the Culture layer (culture.css, #cultureCard): the mark and the
  //    small capitals, the zigzag, a framed picture, tabs, tiles, sources with numbers. The picture is a chart of its own patch of sky.
  var TABS = [['culture', 'Culture'], ['science', 'Science'], ['see', 'See it'], ['sail', 'Wayfinding'], ['sources', 'Sources']];
  function card(hw, sub, pic, p){
    var t = TABS.filter(function(x){ return p[x[0]]; }), cur = p[st.tab] ? st.tab : t[0][0], mark = window._cultureIslandMark ? window._cultureIslandMark(28) : '';
    return '<div class="sk-hd"><span class="sk-mark" aria-hidden="true">' + mark + '</span><div><h2 tabindex="-1">' + esc(hw) + '</h2><div class="sk-sub">' + esc(sub) + '</div></div></div><div class="sk-zig" aria-hidden="true"></div>' + pic
      + '<div class="sk-tabs" role="tablist">' + t.map(function(x){ return '<button type="button" role="tab" data-tab="' + x[0] + '" aria-selected="' + (x[0] === cur) + '">' + x[1] + '</button>'; }).join('') + '</div>'
      + t.map(function(x){ return '<div class="sk-pane" role="tabpanel" data-pane="' + x[0] + '" aria-label="' + x[1] + '"' + (x[0] === cur ? '' : ' hidden') + '>' + p[x[0]] + '</div>'; }).join('');
  }
  function showTab(k){
    st.tab = k; root.querySelectorAll('.sk-tabs button').forEach(function(b){ b.setAttribute('aria-selected', b.dataset.tab === k); });
    root.querySelectorAll('.sk-pane').forEach(function(p){ p.hidden = p.dataset.pane !== k; });
    var s = $('.sk-sheet'), t = $('.sk-tabs'); if (s && t && s.scrollTop > t.offsetTop) s.scrollTop = t.offsetTop; count('culture_sky_tab', k);
  }
  function meaning(o){ return (o.mean ? '<p class="sk-mean">' + esc(o.mean) + '</p>' : '') + (o.from || o.kind ? '<span class="sk-kind">' + esc(o.from || KIND[o.kind]) + '</span>' : ''); }
  // A line of the Kumulipo in which the name is hung in the sky.
  function chantOf(o){ return o.chant ? '<h3>In the Kumulipo</h3><p>In the fourteenth part of this chant of creation the stars are hung in the sky, name by name. <i>Lewa</i> means to hang or swing.</p><p class="sk-chant" lang="haw">' + esc(o.chant[0]) + '</p><p>' + esc(o.chant[1]) + '</p>' : ''; }
  function row(id, small){ return '<button type="button" class="sk-item" data-id="' + id + '"><b>' + esc(id === 'milky' ? N.milkyway.hw : nameOf(id)) + '</b><small>' + small + '</small></button>'; }
  // The groups that a star belongs to, each with what its name means.
  function groupsOf(h){
    var g = figs.filter(function(f){ return !f.same && (f.seg || []).some(function(q){ return q.indexOf(+h) > -1; }); });
    return g.length ? '<h3>The group it belongs to</h3><div class="sk-list">' + g.map(function(f){ return row('f:' + f.k, esc(f.mean ? f.mean + '. ' : '') + esc(f.text.split('. ')[0].replace(/\.$/, '')) + '.'); }).join('') + '</div>' : '';
  }
  function lineOf(l){ var L = l && N.lines.find(function(x){ return x.k === l; }); return L ? '<h3>Its star line</h3><div class="sk-list">' + row('l:' + l, esc(L.en) + '. Up in the evening: ' + esc(L.when) + '.') + '</div>' : ''; }
  // A name that stands beside another in the sky, with the way to it.
  function nearOf(o){
    var n = (o.near || []).filter(function(id){ return id[0] !== 's' || N.stars[id.slice(2)] || WEST[id.slice(2)]; });
    return n.length ? '<h3>Look next to</h3><div class="sk-chips">' + n.map(function(id){ var up = id === 'milky' || dirOf(id)[2] > 0; return '<button type="button" class="sk-chip' + (id[0] === 's' ? '' : ' fig') + (up ? '' : ' down') + '" data-id="' + id + '">' + esc(id === 'milky' ? N.milkyway.hw : nameOf(id)) + (up ? '' : '<i>not up</i>') + '</button>'; }).join('') + '</div>' : '';
  }

  // The numbers. The color of a star tells how hot its surface is: B-V against kelvin, for stars like these.
  var HEAT = [[-.3, 30000], [-.24, 23000], [-.18, 17000], [-.1, 12300], [0, 9700], [.15, 8200], [.3, 7200], [.44, 6500], [.66, 5770], [.8, 5270], [1, 4800], [1.24, 4290], [1.54, 3900], [1.87, 3550]];
  function heat(ci){ for (var i = 1; i < HEAT.length - 1 && ci > HEAT[i][0]; i++); var a = HEAT[i-1], b = HEAT[i], f = Math.max(0, Math.min(1, (ci - a[0])/(b[0] - a[0]))); return a[1] + f*(b[1] - a[1]); }
  function round2(n){ var p = Math.pow(10, Math.floor(Math.log(n)/Math.LN10) - 1); return Math.round(n/p)*p; }
  function num(n){ return n < 10 ? String(+n.toFixed(1)) : round2(n).toLocaleString('en-US'); }
  function tint(ci){ return ci < -.03 ? 'Blue white' : ci < .3 ? 'White' : ci < .6 ? 'Yellow white' : ci < .95 ? 'Yellow' : ci < 1.45 ? 'Orange' : 'Red orange'; }
  // The light we get and the distance give the light it sends out, in suns, as eyes see it.
  function suns(m, ly){ return Math.pow(10, .4*(4.83 - m + 5*Math.log(ly/32.6156)/Math.LN10)); }
  var THEN = [[1778, 'the first European ships known to reach Hawaiʻi arrived'], [1810, 'Kamehameha ruled all of the islands'], [1848, 'the Māhele divided the land'], [1893, 'the Hawaiian Kingdom was overthrown'], [1959, 'Hawaiʻi became a state'], [1976, 'the canoe Hōkūleʻa first sailed to Tahiti']];
  function journey(ly){
    var n = +ly, y = 1970 + sky.t/31556952e3, left = y - n;
    if (!n || n > 400) return 'Its light has been on the way since long before anyone alive was born.';
    var t = n < 12 ? 'in ' + Math.floor(left) : 'around ' + (n < 100 ? Math.round(left) : Math.round(left/10)*10), on = THEN.filter(function(e){ return e[0] > left + n*.06; });
    return 'The light you see left it ' + t + '.' + (on.length ? ' It was already on its way when ' + on[0][1] + ', in ' + on[0][0] + '.' : '');
  }
  function science(o, h){
    var c = SCI[h]; if (!c) return ''; var ly = o.ly || c[0], n = +ly, k = c[2] == null ? null : heat(c[2]), rk = stars.filter(function(s){ return s.m < byHip[h].m; }).length + 1;
    // A star whose light changes has no one number for it, and one whose distance is not settled gets a range.
    var two = String(ly).match(/^([\d,]+) to ([\d,]+)$/), L = o.varies || !ly ? '' : two ? num(suns(c[1], +two[1].replace(',', ''))) + ' to ' + num(suns(c[1], +two[2].replace(',', ''))) : num(suns(c[1], n || c[0]));
    var x = k && Math.max(0, Math.min(1, (Math.log(30000) - Math.log(k))/(Math.log(30000) - Math.log(3500))))*100, sx = (Math.log(30000) - Math.log(5770))/(Math.log(30000) - Math.log(3500))*100;
    return '<div class="sk-facts">' + (ly ? fact(esc(n ? n.toLocaleString('en-US') : ly), 'light years away') : '') + (L ? fact(L + (L === '1' ? ' sun' : ' suns'), 'of light') : '') + (k && !o.varies ? fact(tint(c[2]), 'about ' + round2(k*1.8 - 459.67).toLocaleString('en-US') + ' °F') : '') + '</div>'
      + '<h3>What it is</h3><p>' + esc(o.star) + '</p>' + (ly ? '<h3>Its light</h3><p>' + journey(ly) + '</p>' : '')
      + (k && !o.varies ? '<h3>Its color</h3><div class="sk-heat" role="img" aria-label="' + tint(c[2]) + ', ' + (k > 6100 ? 'hotter than' : k < 5400 ? 'cooler than' : 'about as hot as') + ' the sun"><i style="left:' + sx.toFixed(1) + '%"><u>The sun</u></i><i class="me" style="left:' + x.toFixed(1) + '%"><u' + (x > 80 ? ' class="r"' : x < 20 ? ' class="l"' : '') + '>' + esc(o.hw || o.west) + '</u></i></div><p>Hot stars shine blue, cool ones red. This one is ' + (k > 6100 ? 'hotter than the sun.' : k < 5400 ? 'cooler than the sun.' : 'about as hot as the sun.') + '</p>' : '')
      + (rk <= 25 && !o.varies ? '<h3>How bright it looks</h3><p>' + (rk === 1 ? 'The brightest star of the night.' : 'Number ' + rk + ' of the brightest stars of the night.') + '</p>' : '');
  }
  // A group is a picture only from here: its stars stand at very different distances.
  function depth(f){
    var ids = {}; (f.seg || []).forEach(function(q){ q.forEach(function(h){ if (SCI[h] && SCI[h][0]) ids[h] = 1; }); });
    var a = Object.keys(ids).map(function(h){ return [h, N.stars[h] && +N.stars[h].ly || SCI[h][0]]; }).sort(function(p, q){ return p[1] - q[1]; }); if (a.length < 2) return '';
    var lo = a[0][1], hi = a[a.length-1][1], top = Math.log(hi*1.15), low = Math.log(lo*.7), some = a.filter(function(q){ return N.stars[q[0]] || WEST[q[0]]; });
    return '<div class="sk-facts">' + fact(num(lo), 'light years to the nearest') + fact(num(hi), 'light years to the farthest') + fact(a.length, 'stars in the figure') + '</div><h3>Near and far</h3><p>' + (hi/lo > 1.5 ? 'They look side by side, but the farthest is ' + (hi/lo < 2.5 ? 'about twice' : num(Math.round(hi/lo)) + ' times') + ' as far away as the nearest. From another star the figure would fall apart.' : 'These stars stand at about the same distance from us.') + '</p>'
      + (some.length ? '<div class="sk-depth">' + some.map(function(q){ var nm = nameOf('s:' + q[0]); return '<button type="button" data-id="s:' + q[0] + '"><b>' + esc(nm) + '</b><i><s style="width:' + ((Math.log(q[1]) - low)/(top - low)*100).toFixed(1) + '%"></s></i><small>' + num(q[1]) + '</small></button>'; }).join('') + '</div><p class="sk-size">Light years. Each step of the bar counts for more the farther it goes.</p>' : '');
  }

  // Where on the earth it stands straight overhead: a star crosses the zenith at the latitude of its own declination.
  var OVER = [[21.3, 'Oʻahu'], [22, 'Kauaʻi'], [20.8, 'Maui'], [19.6, 'Hawaiʻi Island'], [-17.5, 'Tahiti'], [-9, 'the Marquesas'], [-13.8, 'Samoa'], [-21.2, 'Rarotonga'], [-27.1, 'Rapa Nui'], [-36.8, 'the north of Aotearoa']];
  function sail(o, r, dec, line){
    var up = Math.abs(dec) < 88, best = OVER.map(function(q){ return [Math.abs(q[0] - dec), q[1]]; }).sort(function(a, b){ return a[0] - b[0]; })[0], comp = '';
    if (r.azRise != null){
      var d = o.dec == null ? r.dec : o.dec, a = 90 - Math.round(d), b = 270 + Math.round(d), at = function(z, q){ return [(110 + q*Math.sin(z*D2R)).toFixed(1), (84 - q*Math.cos(z*D2R)).toFixed(1)]; }, ticks = '';
      for (var i = 0; i < 32; i++){ var p = at(i*11.25 + 5.625, 60), q = at(i*11.25 + 5.625, 68); ticks += 'M' + p + 'L' + q; }
      var P = at(a, 64), Q = at(b, 64);
      comp = '<h3>On the star compass</h3><div class="sk-comp"><svg viewBox="0 0 220 168" role="img" aria-label="It rises in the house ' + houseOf(d) + ' and sets in ' + houseOf(d, true) + '"><circle cx="110" cy="84" r="68"/><circle cx="110" cy="84" r="60"/><path d="' + ticks + '"/><path class="go" d="M' + P + 'L' + Q + '"/><circle class="up" cx="' + P[0] + '" cy="' + P[1] + '" r="6"/><circle class="dn" cx="' + Q[0] + '" cy="' + Q[1] + '" r="6"/><text x="110" y="11">ʻĀkau, N</text><text x="110" y="166">Hema, S</text><text x="182" y="87" class="e">E</text><text x="38" y="87" class="w">W</text></svg><p class="sk-house"><b>' + houseOf(d) + '</b><small>where it rises</small><b>' + houseOf(d, true) + '</b><small>where it sets</small></p></div>';
    }
    return part('For navigators', o.nav) + comp + (up ? '<h3>Where it stands overhead</h3><p>Straight above anyone at ' + Math.abs(Math.round(dec)) + '° ' + (dec < 0 ? 'south' : 'north') + (best && best[0] <= .8 ? ', the latitude of ' + best[1] : '') + '. A crew that sees it cross the top of the sky knows that they are on that latitude.</p>' : '') + line;
  }
  function cite(keys, own){
    return '<div class="sk-agg"><b>From published sources</b>The names and stories come from the sources below, in our own words. Nobody from a Hawaiian organization has reviewed them yet.</div><ol class="sk-srcs">' + keys.map(function(k){ var s = N.sources[k]; return '<li><a href="' + esc(s.u) + '" target="_blank" rel="noopener">' + esc(s.t) + '</a></li>'; }).join('') + '</ol>'
      + (own ? '<p class="sk-size">' + own + '</p>' : '');
  }
  var OWN = 'Distance, brightness and color come from the star catalogue in the list. Light in suns and heat are worked out from them, so they are rounded. Where a star stands and when it rises are worked out on your phone. What kind of star it is, is general astronomy, in our words.';

  // The picture on top: the sky around it, north up, with the names beside it to tap.
  function chart(id){
    var c, wide = 15, k = id.slice(2), f = id[0] === 'f' && figs.find(function(x){ return x.k === k; }), L = id[0] === 'l' && k;
    if (id[0] === 's') c = byHip[k].j; else if (f){ c = midJ(f); f.segs.forEach(function(s){ s.forEach(function(v){ wide = Math.max(wide - 4, apart(c, v)) + 4; }); }); wide = Math.min(48, Math.max(9, wide)); } else return '';
    var e = unit(cross([0, 0, 1], c)), n = cross(c, e), W0 = 360, H0 = 200, z = 92/Math.tan(wide*D2R/2)/2, pt = function(v){ var q = dot(v, c); if (q < .2) return null; var t = 2*z/(1 + q); return [W0/2 - dot(v, e)*t, H0/2 - dot(v, n)*t]; }, inn = function(p, m){ return p && p[0] > m && p[0] < W0 - m && p[1] > m && p[1] < H0 - m; };
    var o = '', tags = [], put1 = function(p, t, d, me){ var w = t.length*6.9 + 20, x = Math.max(6 + w/2, Math.min(W0 - 6 - w/2, p[0])), ys = p[1] > 40 ? [p[1] - 21, p[1] + 21] : [p[1] + 21]; for (var i = 0; i < ys.length; i++){ var b = [x - w/2, ys[i] - 13, w, 26]; if (b[1] < 4 || b[1] + 26 > H0 - 4 || tags.some(function(q){ return b[0] < q.b[0] + q.b[2] + 4 && b[0] + b[2] + 4 > q.b[0] && b[1] < q.b[1] + 29 && b[1] + 29 > q.b[1]; })) continue; tags.push({b: b, x: x, y: ys[i], t: t, d: d, me: me}); return; } };
    figs.forEach(function(g){ if (g.same) return; g.segs.forEach(function(s){ var d = '', pen = false; s.forEach(function(v){ var p = pt(v); if (!p){ pen = false; return; } d += (pen ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1); pen = true; }); if (d) o += '<path d="' + d + '"' + (f && g.k === k ? ' class="on"' : '') + '/>'; }); });
    stars.forEach(function(s){ if (s.m > 5.3) return; var p = pt(s.j); if (!inn(p, -4)) return; var r1 = Math.max(.7, 3.9 - .62*s.m); if (s.m < 2.2) o += '<circle cx="' + p[0].toFixed(1) + '" cy="' + p[1].toFixed(1) + '" r="' + (r1*3).toFixed(1) + '" fill="' + s.c + '" opacity=".16"/>'; o += '<circle cx="' + p[0].toFixed(1) + '" cy="' + p[1].toFixed(1) + '" r="' + r1.toFixed(1) + '" fill="' + s.c + '"/>'; });
    if (id[0] === 's'){ o += '<circle cx="180" cy="100" r="11" class="me"/>'; put1([180, 100], nameOf(id), id, true); } else put1([W0/2, 25], f.hw, id, true);
    Object.keys(N.stars).map(function(h){ return byHip[h]; }).sort(function(a, b){ return a.m - b.m; }).forEach(function(s){ var p = pt(s.j); if ('s:' + s.id !== id && inn(p, 8) && tags.length < 6 && N.stars[s.id].hw) put1(p, nameOf('s:' + s.id), 's:' + s.id); });
    figs.forEach(function(g){ if (g.same || g === f || tags.length > 5) return; var p = pt(midJ(g)); if (inn(p, 24)) put1([p[0], p[1] + 21], g.hw, 'f:' + g.k); });
    return '<div class="sk-pic"><svg viewBox="0 0 360 200" aria-hidden="true"><defs><linearGradient id="skg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#03121a"/><stop offset="1" stop-color="#0b485b"/></linearGradient></defs><rect width="360" height="200" fill="url(#skg)"/>' + o + '</svg>'
      + tags.map(function(t){ var css = ' style="left:' + (t.x/3.6).toFixed(1) + '%;top:' + (t.y/2).toFixed(1) + '%"'; return t.me ? '<span class="sk-tag me"' + css + '>' + esc(t.t) + '</span>' : '<button type="button" class="sk-tag"' + css + ' data-id="' + t.d + '">' + esc(t.t) + '</button>'; }).join('') + '<small>North is up</small></div>';
  }
  function cardHTML(id){
    var k = id.slice(2), o, r, d;
    if (id[0] === 's' && id !== 'sun'){
      var s = byHip[k]; o = N.stars[k]; r = rises(s.j); d = r.dec == null ? decOf(s.j) : r.dec; var facts = '<div class="sk-facts">' + placeFacts(altOf(s.v), azOf(s.v), r) + '</div>';
      if (!o){ var w = Object.assign({west: WEST[k]}, N.west[k]); return card(WEST[k], 'Star · ' + farOf(id), chart(id), {
        culture: '<span class="sk-kind">No Hawaiian name in our sources</span><p>' + esc(w.text || 'We found no Hawaiian name for this star in the sources we read.') + '</p><p>Names were lost, and names are still being given. If you know one, please tell us, with where it was learned.</p>' + part('Where the name ' + WEST[k] + ' comes from', w.name) + groupsOf(k),
        science: science(w, k), see: facts + part('How to find it', w.find) + part('Best time to see it', season(raOf(s.j), d)) + nearOf(w), sail: sail(w, r, d, ''), sources: cite(w.src.concat('hip'), OWN)}); }
      return card(o.hw || o.west, (o.hw ? o.west : 'Star') + ' · ' + farOf(id), chart(id), {
        culture: (o.hw ? meaning(o) : '<span class="sk-kind">No Hawaiian name of its own in our sources</span>') + '<p>' + esc(o.text) + '</p>' + part('The story', o.story) + chantOf(o) + (o.also ? '<h3>Other names</h3><p>' + esc(o.also) + '.</p>' : '') + groupsOf(k) + lineOf(o.line),
        science: science(o, k), see: facts + part('How to find it', o.find) + part('Best time to see it', season(raOf(s.j), d)) + nearOf(o), sail: sail(o, r, d, lineOf(o.line)), sources: cite((o.src || ['pvs']).concat('hip'), OWN)});
    }
    if (id[0] === 'f'){
      var f = figs.find(function(x){ return x.k === k; }), c = midJ(f), v = dirOf(id); r = rises(c); d = r.dec == null ? decOf(c) : r.dec;
      return card(f.hw, 'Star group · ' + f.west, chart(id), {
        culture: meaning(f) + '<p>' + esc(f.text) + '</p>' + part('The story', f.story) + chantOf(f) + (starsOf(f) ? '<h3>Its named stars</h3>' + starsOf(f) : '') + lineOf(f.line),
        science: depth(f) + part('What it is', f.star), see: '<div class="sk-facts">' + placeFacts(altOf(v), azOf(v), r) + '</div>' + part('How to find it', f.find) + part('Best time to see it', season(raOf(c), d)) + nearOf(f), sail: f.nav || f.line ? part('For navigators', f.nav) + lineOf(f.line) : '', sources: cite(f.src.concat(depth(f) ? 'hip' : []), depth(f) ? 'Distances come from the star catalogue in the list.' : '')});
    }
    if (id[0] === 'l'){ var L = N.lines.find(function(x){ return x.k === k; }); return card(L.hw, 'Star line · ' + L.en, '', {culture: '<p>' + esc(L.text) + '</p>' + part('The story', L.story) + '<h3>The four lines</h3><p>Nainoa Thompson, who relearned wayfinding with Mau Piailug of Satawal, put the sky into four star lines so that a navigator can hold all of it in mind.</p><h3>In this line</h3>' + namesOf(k), science: part('What it is', L.star), see: part('How to find it', L.find) + part('When to see it', L.when + '.'), sail: part('For navigators', L.nav), sources: cite(L.src)}); }
    if (id[0] === 'p'){ o = N.planets[k]; var b = sky.planets[k]; return card(o.hw, k + ' · planet', '', {
      culture: meaning(o) + '<p>' + esc(o.text) + '</p>' + chantOf(o) + '<h3>Stars that wander</h3><p>' + esc(N.hokuhele) + '</p>', science: '<div class="sk-facts">' + fact(farOf(id).split(' ')[0], esc(farOf(id).replace(/^\S+ /, '')) + ' away now') + fact(num(b.au*92.955807), 'million miles') + '</div><h3>What it is</h3><p>' + esc(o.star) + '</p><h3>Its light</h3><p>A planet gives no light of its own. What you see is sunlight that it throws back, and it left the planet that long ago.</p>' + part('How it moves', o.nav),
      see: '<div class="sk-facts">' + placeFacts(b.alt, b.az, riseOf(b.ra, b.dec)) + '</div>' + part('How to find it', o.find), sources: cite(o.src, 'The distance is worked out on your phone for this hour.')}); }
    if (id === 'moon'){
      var n = moonNight(), w = N.moon.means[n], down = sky.moon.alt <= 0, t = nextMoon(down ? 1 : -1);
      return card(N.moon.hw, N.moon.west + ' · ' + farOf('moon'), '', {
        culture: '<p class="sk-night">' + (sky.day > .5 ? 'The night is about ' : 'Tonight is about ') + '<b>' + esc(n) + '</b>' + (w ? ', ' + esc(w) : '') + '.</p><p>' + esc(N.moon.text) + ' A printed Hawaiian moon calendar goes by what people see, so it can be a night earlier or later.</p>' + part('The thirty nights', N.moon.story),
        science: '<div class="sk-facts">' + fact(farOf('moon').split(' ')[0], 'miles away now') + fact(Math.round(sky.moon.lit*100) + '%', 'lit') + '</div>' + part('What it is', N.moon.star),
        see: '<div class="sk-facts">' + fact(down ? 'Not up' : Math.round(sky.moon.alt) + '° up', down ? 'right now' : 'in the ' + way(sky.moon.az)) + (t ? fact(clock(t), down ? 'comes up' : 'goes down') : '') + '</div>' + part('How it moves', N.moon.find), sources: cite(N.moon.src, 'The distance and the times are worked out on your phone.')});
    }
    if (id === 'sun') return '<div class="sk-hd"><div><h2 tabindex="-1">' + esc(N.sun.hw) + '</h2><div class="sk-sub">' + esc(N.sun.west) + '</div></div></div><p class="sk-warn"><b>Never look at the sun, and never point a camera at it.</b> To line up your phone by day, use its shadow or the moon.</p><div class="sk-facts">' + (sky.sun.alt > 0 ? fact(Math.round(sky.sun.alt) + '° up', 'in the ' + way(sky.sun.az)) + fact(clock(nextSun(-.83, -1) || now()), 'sunset') : '') + '</div>';
    o = N.milkyway; return card(o.hw, o.west, '', {culture: meaning(o) + '<p>' + esc(o.text) + '</p>' + part('The story', o.story), science: part('What it is', o.star), see: part('How to find it', o.find) + nearOf(o), sources: cite(o.src)});
  }
  // Right ascension in hours and declination of today, for a direction of the year 2000.
  function ofDate(j){ var m = A.Rotation_EQJ_EQD(sky.at).rot; return [0,1,2].map(function(i){ return m[0][i]*j[0] + m[1][i]*j[1] + m[2][i]*j[2]; }); }
  function raOf(j){ var v = ofDate(j); return norm(Math.atan2(v[1], v[0])*R2D)/15; }
  function decOf(j){ return Math.asin(ofDate(j)[2])*R2D; }
  function midJ(f){ var c = [0,0,0]; f.segs.forEach(function(s){ s.forEach(function(v){ c = [c[0]+v[0], c[1]+v[1], c[2]+v[2]]; }); }); return unit(c); }
  function chip(h){ var s = byHip[h], up = s.v[2] > 0; return '<button type="button" class="sk-chip' + (up ? '' : ' down') + '" data-id="s:' + h + '">' + esc(N.stars[h].hw) + (up ? '' : '<i>not up</i>') + '</button>'; }
  function starsOf(f){ var seenH = {}, out = []; (f.seg || []).forEach(function(s){ s.forEach(function(h){ if (N.stars[h] && N.stars[h].hw && !seenH[h]){ seenH[h] = 1; out.push(h); } }); }); return out.length ? '<div class="sk-chips">' + out.map(chip).join('') + '</div>' : ''; }
  function namesOf(l){
    return '<div class="sk-chips">' + figs.filter(function(f){ return f.line === l && !f.same; }).map(function(f){ return '<button type="button" class="sk-chip fig" data-id="f:' + f.k + '">' + esc(f.hw) + '</button>'; }).join('') + Object.keys(N.stars).filter(function(h){ return N.stars[h].line === l && N.stars[h].hw; }).sort(function(a, b){ return byHip[a].m - byHip[b].m; }).map(chip).join('') + '</div>';
  }
  function dirOf(id){
    var k = id.slice(2); if (id === 'moon') return sky.moon.v; if (id === 'sun') return sky.sun.v; if (id === 'milky') return null;
    if (id[0] === 's') return byHip[k].v; if (id[0] === 'p') return sky.planets[k].v;
    if (id[0] === 'l') return sky.turn(eq.apply(null, N.lines.find(function(x){ return x.k === k; }).look));
    var f = figs.find(function(x){ return x.k === k; }), c = [0,0,0]; f.arcs.forEach(function(s){ s.forEach(function(v){ c = [c[0]+v[0], c[1]+v[1], c[2]+v[2]]; }); }); return unit(c);
  }
  function pick(id, go){
    if (run) stopNight(); st.sel = id; compute();
    if (id[0] === 'l' || (id[0] === 'f' && st.line)) st.line = id[0] === 'l' ? id.slice(2) : figs.find(function(f){ return f.k === id.slice(2); }).line;
    sheet(cardHTML(id)); chips();
    // On the map, look at it. With the camera, an arrow shows the way, unless that is toward the sun.
    var v = dirOf(id); if (v && go && st.mode === 'map' && v[2] > -.05) lookAt(azOf(v), altOf(v), id[0] === 'l' ? 105 : null);
    cam.find = st.mode === 'camera' && v && id !== 'sun' && v[2] > 0 ? id : null;
    count('culture_sky_open', id); draw();
  }
  function lookAt(az, alt, fov){ st.az = norm(az); st.alt = Math.max(4, Math.min(88, alt)); if (fov) st.fov = fov; }
  function sheet(html){ var s = $('.sk-sheet'); s.innerHTML = '<button type="button" class="sk-x" data-act="unpick" aria-label="Close this card">' + X + '</button>' + html; s.hidden = false; s.scrollTop = 0; root.classList.add('has-sheet'); var h = s.querySelector('h2'); if (h) h.focus({preventScroll: true}); }
  function unpick(){ st.sel = null; cam.find = null; var s = $('.sk-sheet'); s.hidden = true; s.innerHTML = ''; root.classList.remove('has-sheet'); draw(); }
  function allNames(){
    st.sel = null; compute();
    var none = Object.keys(N.stars).filter(function(h){ return !N.stars[h].line && N.stars[h].hw; });
    sheet('<h2 tabindex="-1">All names</h2><div class="sk-sub">Tap one to find it. The dark ones are groups of stars.</div>' + N.lines.map(function(L){ return '<h3><button type="button" data-id="l:' + L.k + '">' + esc(L.hw) + '</button></h3>' + namesOf(L.k); }).join('')
      + '<h3>Others</h3><div class="sk-chips"><button type="button" class="sk-chip" data-id="moon">' + N.moon.hw + '</button>' + Object.keys(N.planets).map(function(p){ var up = sky.planets[p].alt > 0; return '<button type="button" class="sk-chip' + (up ? '' : ' down') + '" data-id="p:' + p + '">' + N.planets[p].hw + (up ? '' : '<i>not up</i>') + '</button>'; }).join('')
      + '<button type="button" class="sk-chip fig" data-id="milky">' + N.milkyway.hw + '</button>' + figs.filter(function(f){ return !f.line; }).map(function(f){ return '<button type="button" class="sk-chip fig" data-id="f:' + f.k + '">' + esc(f.hw) + '</button>'; }).join('') + none.map(chip).join('') + '</div>'
      + '<p class="sk-foot">Names and star lines follow the Polynesian Voyaging Society and Bishop Museum. The texts are our own wording and have not been reviewed by either. Star places: <a href="/culture/sky/LICENSES.txt" target="_blank" rel="noopener">d3-celestial and Astronomy Engine</a>.</p>');
  }

  // ── the bar under the title: what the sky is doing now ───────────────────────────────────────────────────
  var X = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>';
  var barKey = '';
  function paintBar(guard){
    var t = now(), txt, sub = '';
    if (run){ txt = 'One night, from dusk to dawn. Drag to look around.'; }
    else if (guard){ txt = 'The sun is this way. Turn away from it.'; sub = 'Never look at the sun or point the camera at it.'; }
    else if (st.mode === 'camera' && !cam.got) txt = cam.wait ? 'This device has no motion sensors that we can read.' : 'Waiting for the phone\'s motion sensors.';
    else if (blind() && !cam.target){ txt = 'Hold the phone flat for a moment, screen up. Then lift it to the sky.'; sub = 'If no names come up, tap Looks off?'; }
    else if (cam.target){ txt = aimText(); }
    else if (cam.find && st.mode === 'camera') txt = sunNear(cam.find) ? 'That one is too close to the sun to look for now.' : (inView(cam.find) ? 'There is ' : 'Follow the arrow to ') + nameOf(cam.find) + '.';
    else if (sky.day > .45){ var d = nextSun(-9, -1); txt = st.mode === 'camera' && !cam.frozen ? 'Daylight hides these stars. The rings show where they are.' : 'Daylight hides these stars. They are there all the same.'; if (d) sub = 'They start to show about ' + clock(d) + '.'; }
    else if (st.mode === 'camera' && !cam.frozen) { txt = 'Tap a name. If the names sit beside the stars, tap Looks off?'; }
    else txt = (st.mode === 'map' && st.shift ? 'The sky at ' : 'The sky now, ') + clock(t) + (st.mode === 'map' ? '. Tap a star or a line.' : '. Tap a name.');
    var key = txt + '|' + sub; if (key !== barKey){ barKey = key; $('.sk-say').innerHTML = '<b>' + esc(txt) + '</b>' + (sub ? '<span>' + esc(sub) + '</span>' : ''); $('.sk-say').classList.toggle('warn', !!guard); }
  }
  function nameOf(id){ return id === 'moon' ? 'the moon' : id[0] === 's' ? (N.stars[id.slice(2)] || {}).hw || WEST[id.slice(2)] || N.stars[id.slice(2)].west : id[0] === 'p' ? N.planets[id.slice(2)].hw : id[0] === 'f' ? figs.find(function(f){ return f.k === id.slice(2); }).hw : N.lines.find(function(l){ return l.k === id.slice(2); }).hw; }
  function inView(id){ var w = view(), p = w && put(w, dirOf(id)); return p && Math.hypot(p[0]-W/2, p[1]-H/2) < Math.min(W, H)*.36; }
  function sunNear(id){ var v = dirOf(id); return sky.sun.alt > -3 && v && apart(v, sky.sun.v) < SUN_KEEP + 10; }

  // ── the camera ───────────────────────────────────────────────────────────────────────────────────────────
  // A phone's turn as a matrix from its own axes (right, top, out of the screen) to east, north, up. From the
  // Device Orientation spec: Z by alpha, then X by beta, then Y by gamma.
  function matrix(al, be, ga){
    var a = al*D2R, b = be*D2R, g = ga*D2R, cA = Math.cos(a), sA = Math.sin(a), cB = Math.cos(b), sB = Math.sin(b), cG = Math.cos(g), sG = Math.sin(g);
    return [[cA*cG - sA*sB*sG, -cB*sA, cG*sA*sB + cA*sG], [cG*sA + cA*sB*sG, cA*cB, sA*sG - cA*cG*sB], [-cB*sG, sB, cB*cG]];
  }
  function col(m, i){ return [m[0][i], m[1][i], m[2][i]]; }
  // Turn a direction by d degrees clockwise seen from above, which adds d to its compass bearing.
  function spin(v, d){ var c = Math.cos(d*D2R), s = Math.sin(d*D2R); return [v[0]*c + v[1]*s, v[1]*c - v[0]*s, v[2]]; }
  function decl(){ return st.obs && !inHawaii(st.obs) ? 0 : DECL; }
  function ease(off){
    if (cam.off == null){ cam.off = off; return; }
    cam.off = norm(cam.off + wrap(off - cam.off)*.06);
  }
  // cam.rel is steady but starts at any bearing. The compass gives the bearing. cam.off is the turn between them, and
  // it is held still once the visitor has lined the phone up.
  function onRel(e){
    if (e.beta == null || e.alpha == null) return; cam.got = true; cam.rel = matrix(e.alpha, e.beta, e.gamma);
    if (cam.alone){ cam.alone = false; if (!cam.frozen) cam.off = null; }
    cam.steady = true;
    if (e.absolute && !cam.frozen) ease(decl());
    // iPhone: the heading is that of the top edge of the phone, laid flat. Upright, that edge points at the sky and the
    // heading says nothing, so it is read only while the phone lies nearly flat.
    if (typeof e.webkitCompassHeading === 'number' && e.webkitCompassHeading >= 0){
      cam.ios = true; var top = col(cam.rel, 1), flat = cam.rel[2][2] > .6 && Math.hypot(top[0], top[1]) > .5;
      if (flat && !cam.frozen && !(e.webkitCompassAccuracy < 0)) ease(wrap(e.webkitCompassHeading + decl() - azOf(top)));
    }
  }
  // Android: the compass turn comes as an event of its own. The turn about the upright between the two is the offset.
  // Taken from the whole matrices, because alpha alone jumps while a phone is held upright.
  function onAbs(e){
    if (e.beta == null || e.alpha == null) return; var m = matrix(e.alpha, e.beta, e.gamma);
    if (!cam.steady){ cam.alone = true; cam.got = true; cam.rel = m; if (!cam.frozen) ease(decl()); return; }
    if (cam.frozen) return; var p = 0, q = 0, i;
    for (i = 0; i < 3; i++){ p += m[0][i]*cam.rel[0][i] + m[1][i]*cam.rel[1][i]; q += m[0][i]*cam.rel[1][i] - m[1][i]*cam.rel[0][i]; }
    ease(norm(Math.atan2(q, p)*R2D + decl()));
  }
  function screenTurn(){ var o = window.screen && screen.orientation; return o && typeof o.angle === 'number' ? o.angle : (window.orientation || 0); }
  // The screen's axes in the sky. raw leaves out what the visitor has corrected.
  function camAxes(raw){
    if (!cam.rel) return null;
    var off = (cam.off || 0) + (raw ? 0 : cam.dAz), a = -screenTurn()*D2R, x = col(cam.rel, 0), y = col(cam.rel, 1), z = col(cam.rel, 2);
    var c = Math.cos(a), s = Math.sin(a), r = [0,1,2].map(function(i){ return x[i]*c + y[i]*s; }), u = [0,1,2].map(function(i){ return y[i]*c - x[i]*s; }), f = z.map(function(v){ return -v; });
    r = spin(r, off); u = spin(u, off); f = spin(f, off);
    if (!raw && cam.dAlt){
      // Tip the view up or down about the level line to its right.
      var lv = unit([f[1], -f[0], 0]), t = cam.dAlt*D2R, tip = function(v){ var k = dot(lv, v), w = cross(lv, v), C = Math.cos(t), Q = Math.sin(t); return [0,1,2].map(function(i){ return v[i]*C + w[i]*Q + lv[i]*k*(1 - C); }); };
      r = tip(r); u = tip(u); f = tip(f);
    }
    return {r: r, u: u, f: f};
  }
  // How many degrees the screen shows along its long side, once the picture has been cut to fill it.
  function camLong(){
    var v = $('video'), vw = v.videoWidth, vh = v.videoHeight, full = Math.tan(cam.fov*D2R/2); if (!cam.stream || !vw) return cam.fov;
    var s = Math.max(W/vw, H/vh); return 2*Math.atan(full*Math.max(W, H)/(Math.max(vw, vh)*s))*R2D;
  }

  // What a phone can be lined up with right now. The moon by day only when it stands well away from the sun.
  function targets(){
    var o = [], m = sky.moon, day = sky.sun.alt > -3, gap = apart(m.v, sky.sun.v);
    if (m.alt > 8 && m.alt < 76 && sky.moon.lit > .06 && (!day || gap > SUN_KEEP + 15)) o.push({k: 'moon', id: 'moon', ok: true, t: 'The moon', d: 'It is in the ' + way(m.az) + ', ' + Math.round(m.alt) + '° up' + (day ? ', pale in the daylight' : '')});
    else if (day && m.alt > 0 && gap <= SUN_KEEP + 15) o.push({k: 'moon', t: 'The moon', d: 'It is too close to the sun today'});
    else { var r = m.alt > 0 ? null : nextMoon(1); o.push({k: 'moon', t: 'The moon', d: r ? 'It comes up at ' + clock(r) : 'It is too ' + (m.alt >= 76 ? 'high' : 'low') + ' or too thin to use now'}); }
    if (sky.sun.alt > 0){ var a = sky.sun.alt, ok = a > 8 && a < 62; o.push({k: 'shadow', ok: ok, t: 'The sun, by your phone\'s shadow', d: ok ? 'Turn your back to the sun and look down at the shadow' : a >= 62 ? 'The sun is too high. Try later in the afternoon' : 'The sun is too low for a clear shadow'}); }
    if (sky.sun.alt < -7){
      var l = Object.keys(sky.planets).map(function(p){ return {id: 'p:' + p, v: sky.planets[p].v, m: p === 'Venus' ? -4 : p === 'Jupiter' ? -2.3 : .8}; }).concat(stars.filter(function(s){ return s.m < 1.3 && N.stars[s.id]; }).map(function(s){ return {id: 's:' + s.id, v: s.v, m: s.m}; }));
      l.filter(function(s){ var h = altOf(s.v); return h > 12 && h < 72; }).sort(function(p, q){ return p.m - q.m; }).slice(0, 3).forEach(function(s){ var w = s.id[0] === 'p' ? s.id.slice(2) : N.stars[s.id.slice(2)].west; o.push({k: 'star', id: s.id, ok: true, t: nameOf(s.id) + ', ' + w, d: 'Bright, in the ' + way(azOf(s.v)) + ', ' + Math.round(altOf(s.v)) + '° up'}); });
    }
    return o;
  }
  function targetDir(){ var t = cam.target; return !t ? null : t.k === 'shadow' ? sky.sun.v.map(function(x){ return -x; }) : dirOf(t.id); }
  function aimText(){ return cam.target.k === 'shadow' ? 'Keep the sun behind you. Put the shadow of your phone in the ring.' : 'Put ' + (cam.target.k === 'moon' ? 'the real moon' : 'the real star') + ' in the ring.'; }
  function aim(w){
    if (cam.target){
      cx.beginPath(); cx.arc(W/2, H/2, 34, 0, 7); cx.strokeStyle = 'rgba(3,18,26,.6)'; cx.lineWidth = 7; cx.stroke(); cx.strokeStyle = GOLD; cx.lineWidth = 3; cx.stroke();
      arrow(w, targetDir(), 60);
    } else if (cam.find && !sunNear(cam.find)) arrow(w, dirOf(cam.find), 60);
  }
  function arrow(w, v, near){
    if (blind()) return;
    var p = put(w, v); if (p && Math.hypot(p[0]-W/2, p[1]-H/2) < Math.min(W, H)*.36) { return; }
    var a = Math.atan2(-dot(v, w.u), dot(v, w.r)), R = Math.min(W, H)*.36; cx.save(); cx.translate(W/2 + Math.cos(a)*R, H/2 + Math.sin(a)*R); cx.rotate(a);
    cx.beginPath(); cx.moveTo(20, 0); cx.lineTo(-10, -14); cx.lineTo(-4, 0); cx.lineTo(-10, 14); cx.closePath(); cx.strokeStyle = 'rgba(3,18,26,.7)'; cx.lineWidth = 5; cx.lineJoin = 'round'; cx.stroke(); cx.fillStyle = GOLD; cx.fill(); cx.restore();
  }
  // The visitor says that the target is in the ring: the difference between there and where the phone thinks it points
  // is the correction. The tilt of a phone is good to a degree or two, so a large miss up or down means the ring is
  // on something else.
  function lined(){
    var v = targetDir(), b = camAxes(true); if (!v || !b) return;
    compute(true); v = targetDir();
    var up = altOf(v) - altOf(b.f);
    if (Math.abs(up) > 14){ note(cam.target.k === 'shadow' ? 'That is not where the shadow falls. Put the shadow of the phone itself in the ring and try again.' : 'That does not look like the right one. It should be about ' + Math.round(altOf(v)) + '° up in the ' + way(azOf(v)) + '. Try again.'); return; }
    cam.dAz = wrap(azOf(v) - azOf(b.f)); cam.dAlt = up; cam.frozen = true; if (cam.off == null) cam.off = 0;
    count('culture_sky_lined', cam.target.k); cam.target = null; root.classList.remove('aiming'); note('Lined up. The names sit where the stars are.'); chips(); draw();
  }
  var noteT = 0; function note(t){ var n = $('.sk-note'); n.textContent = t; n.hidden = false; clearTimeout(noteT); noteT = setTimeout(function(){ n.hidden = true; }, 5200); }
  function lineUp(){
    compute(true); st.sel = null; cam.find = null; $('.sk-note').hidden = true;
    sheet('<h2 tabindex="-1">Line up your phone</h2><div class="sk-sub">A phone compass can be off by many degrees</div>' + '<div class="sk-targets">' + targets().map(function(t){ return '<button type="button" ' + (t.ok ? 'data-target="' + t.k + '" data-tid="' + (t.id || '') + '"' : 'disabled') + '><b>' + esc(t.t) + '</b><span>' + esc(t.d) + '</span></button>'; }).join('') + '</div>'
      + (sky.sun.alt > -3 ? '<p class="sk-warn"><b>Never look at the sun, and never point the camera at it.</b> The shadow does the work: it always falls exactly opposite the sun.</p>' : '')
      + '<p>If a name is right in the middle of the picture and off at the edge, pinch the picture until both fit.</p>');
  }
  // The one button. It works from the first moment: until the place is known the names go by the middle of the island.
  // A computer has no sensors to follow, so there play runs the night instead, and a code takes the sky to a phone.
  function desk(){ return !(window.matchMedia && matchMedia('(any-pointer:coarse)').matches) && !navigator.maxTouchPoints; }
  function qr(){
    var im = $('.sk-qr img'); if (!im) return; var go = function(){ var u = location.origin + '/?island=' + ((window.ACTIVE && window.ACTIVE.slug) || 'kauai') + '&theme=culture&sky=1'; window.QRCode.toDataURL(u, {margin: 1, width: 240, color: {dark: '#06222d', light: '#fdf2d6'}}, function(e, d){ if (!e && im.isConnected){ im.src = d; im.parentNode.hidden = false; } }); };
    if (window.QRCode && window.QRCode.toDataURL) return go(); var s = document.createElement('script'); s.src = '/assets/vendor/qrcode.min.js'; s.onload = go; document.head.appendChild(s);
  }
  // The night from dusk to dawn in some 20 seconds.
  var run = null;
  function night(){
    if (run){ stopNight(); chips(); draw(); return; }
    st.play = false; unpick(); st.shift = 0; compute(true);
    var from = 0, d; if (sky.sun.alt > -9){ d = nextSun(-9, -1); from = d ? (d - sky.t)/36e5 : 0; }
    st.shift = from; compute(true); d = nextSun(-9, 1); var to = Math.min(24, from + (d ? (d - sky.t)/36e5 : 10)); if (to - from < 1){ from = Math.max(0, from); to = Math.min(24, from + 10); }
    st.az = 165; st.alt = 48; st.fov = 112; run = {from: from, to: to, t0: 0, id: 0}; count('culture_sky_night', 'play'); chips();
    var f = function(t){
      if (!run || !st.open || st.mode !== 'map') return; if (!run.t0) run.t0 = t;
      st.shift = Math.min(run.to, run.from + (t - run.t0)/1000*(run.to - run.from)/20);
      var i = $('input[type=range]'), o = $('output'); if (i) i.value = st.shift; if (o) o.textContent = clock(now()); draw();
      if (st.shift >= run.to){ stopNight(); st.shift = from; compute(true); chips(); draw(); note('That was one night, until the first light. Tap play to see it again.'); return; }
      run.id = requestAnimationFrame(f);
    };
    run.id = requestAnimationFrame(f);
  }
  function stopNight(){ if (run) cancelAnimationFrame(run.id); run = null; }
  function placeText(){
    var A0 = window.ACTIVE, isl = !A0 ? 'the island' : A0.slug === 'hawaii' ? 'Hawaiʻi Island' : A0.name;
    return st.finding ? 'Finding your place. Tap Allow if your phone asks.' : st.place ? 'Your place is set. See the stars and the moon where you stand.' : 'Set to the middle of ' + isl + '. See the stars and the moon.';
  }
  function playHTML(){
    if (desk()) return '<div class="sk-play"><button type="button" class="sk-go" data-act="night" aria-label="Play the night">' + BIG + '</button><h2>Play the night</h2><p>See the stars and the moon cross the sky from dusk to dawn.</p>'
      + '<div class="sk-qr" hidden><img width="104" height="104" alt="Code that opens the night sky on a phone"><p><b>Hold up your phone</b><br>Scan this, tap play, and the names sit over the real stars. A computer cannot tell where it points.</p></div>'
      + '<button type="button" class="sk-later" data-act="look">Look around the map</button></div>';
    var on = !st.finding;
    return '<div class="sk-play"><button type="button" class="sk-go" data-act="cam"' + (on ? '' : ' data-finding') + ' aria-label="Hold up your phone to the sky">' + BIG + '</button>'
      + '<h2>Hold up your phone</h2><p role="status">' + esc(placeText()) + '</p>'
      + '<p class="sk-care"><b>Never look at the sun, and never point the camera at it.</b> Stand still. After dark, stay well back from the water and from cliff edges.</p>'
      + '<button type="button" class="sk-later" data-act="look">Look around the map</button><p class="sk-priv">The picture and your place stay on your phone.</p></div>';
  }
  function toMoon(){
    compute(true); var m = sky.moon, r;
    if (m.alt <= 0){ r = nextMoon(1); note('The moon is not up.' + (r ? ' It comes up at ' + clock(r) + '.' : '')); }
    else if (sunNear('moon')) note('The moon is too close to the sun to look for now.');
    else { st.sel = null; cam.find = cam.find === 'moon' ? null : 'moon'; $('.sk-note').hidden = true; }
    chips(); draw();
  }
  function startCam(){
    count('culture_sky_camera', 'camera');
    var D = window.DeviceOrientationEvent, ask = D && typeof D.requestPermission === 'function' ? D.requestPermission() : Promise.resolve('granted');   // iPhone: has to be the first thing after the tap
    return ask.catch(function(){ return 'denied'; }).then(function(r){
      if (!st.open) return;
      if (r !== 'granted'){ sheet('<h2 tabindex="-1">Motion is off</h2><p>Without it the names cannot follow your phone. On iPhone, close this page, open it again, and tap Allow when it asks. If this is open inside another app, open it in Safari or Chrome.</p><div class="sk-targets"><button type="button" data-act="night"><b>Play the night instead</b><span>The stars cross the sky from dusk to dawn</span></button></div>'); return; }
      st.play = false; unpick(); st.mode = 'camera'; st.shift = 0; st.line = null; root.classList.add('is-cam');
      cam.rel = null; cam.off = null; cam.frozen = false; cam.dAz = cam.dAlt = 0; cam.got = cam.alone = cam.steady = cam.wait = false; cam.on = true;
      try { var f = +localStorage.getItem('os_sky_fov'); if (f > 35 && f < 110) cam.fov = f; } catch(e){}
      addEventListener('deviceorientation', onRel); addEventListener('deviceorientationabsolute', onAbs);
      clearTimeout(cam.waitT); cam.waitT = setTimeout(function(){ if (!cam.got && cam.on){ cam.wait = true; stopCam(); night(); note('This device has no motion sensors that we can read, so here is the night from dusk to dawn.'); } }, 4000);
      compute(true);
      chips(); loop();
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) return;
      return navigator.mediaDevices.getUserMedia({audio: false, video: {facingMode: {ideal: 'environment'}, width: {ideal: 1920}, height: {ideal: 1080}}}).then(function(s){
        if (!cam.on || !st.open){ s.getTracks().forEach(function(t){ t.stop(); }); return; }
        cam.stream = s; var v = $('video'); v.srcObject = s; return v.play();
      }).catch(function(){ if (cam.on) note('No camera picture. The names still follow your phone.'); });
    });
  }
  function stopCam(){
    cam.on = false; clearTimeout(cam.waitT); removeEventListener('deviceorientation', onRel); removeEventListener('deviceorientationabsolute', onAbs);
    if (cam.stream) cam.stream.getTracks().forEach(function(t){ t.stop(); }); cam.stream = null; if (root){ $('video').srcObject = null; root.classList.remove('is-cam', 'sun-guard', 'aiming'); }
    var b = camAxes(); if (b && cam.off != null){ st.az = azOf(b.f); st.alt = Math.max(10, Math.min(85, altOf(b.f))); }
    cam.target = cam.find = null; st.mode = 'map'; if (root && st.open){ chips(); compute(true); draw(); }
  }
  function loop(){ cancelAnimationFrame(raf); var f = function(){ if (!st.open || st.mode !== 'camera') return; draw(); raf = requestAnimationFrame(f); }; raf = requestAnimationFrame(f); }

  // ── the frame around it ──────────────────────────────────────────────────────────────────────────────────
  // Under a tsunami or a hurricane alert nobody is sent outside to look at stars.
  function halted(){ try { return typeof nwsHalt === 'function' && nwsHalt(); } catch(e){ return false; } }
  function tonight(){ // hours from now to 9 PM in Hawaiʻi, today or, after 9, still this night
    var t = window._skyClock || Date.now(), h = ((t - 36e6)/36e5 % 24 + 24) % 24; return h >= 21 || h < 4 ? 0 : 21 - h; }
  function chips(){
    var el = $('.sk-foot-bar'), b = function(act, t, on, cls){ return '<button type="button" class="' + (cls || '') + (on ? ' on' : '') + '" data-act="' + act + '"' + (on == null ? '' : ' aria-pressed="' + !!on + '"') + (cls === 'ic' ? ' aria-label="' + (run ? 'Pause the night' : 'Play the night') + '"' : '') + '>' + t + '</button>'; };
    if (st.mode === 'camera') el.innerHTML = '<div class="sk-row">' + (cam.target ? b('lined', 'It is in the ring', null, 'pri') + b('noaim', 'Cancel') : b('lineup', 'Looks off?', null, 'pri') + b('moon', 'Moon', cam.find === 'moon') + b('names', 'Names') + b('map', 'Map')) + '</div>';
    else if (st.play) el.innerHTML = playHTML();
    else {
      var tn = tonight(), d = now();
      el.innerHTML = '<div class="sk-row sk-lines" role="group" aria-label="Star lines">' + N.lines.map(function(L){ return '<button type="button" class="ln' + (st.line === L.k ? ' on' : '') + '" aria-pressed="' + (st.line === L.k) + '" data-line="' + L.k + '">' + esc(L.hw) + '</button>'; }).join('') + '</div>'
        + '<div class="sk-row">' + b('now', 'Now', !st.shift) + (tn > .1 ? b('tonight', '9 PM', Math.abs(st.shift - tn) < .02) : '') + '<input type="range" min="0" max="24" step="0.25" value="' + st.shift + '" aria-label="Hours from now" aria-valuetext="' + clock(d) + '"><output>' + clock(d) + '</output>' + b('night', run ? PAUSE : PLAY, null, 'ic') + '</div>'
        + '<div class="sk-row">' + (desk() ? b('night', run ? PAUSE + 'Pause the night' : PLAY + 'Play the night', null, 'pri') : halted() ? '' : b('cam', PLAY + 'Hold up your phone', null, 'pri')) + b('names', 'All names') + '</div>';
    }
  }
  var BIG = '<svg viewBox="0 0 24 24" width="40" height="40" fill="currentColor" aria-hidden="true"><path d="M8 5.2v13.6a1 1 0 0 0 1.5.86l11-6.8a1 1 0 0 0 0-1.72l-11-6.8A1 1 0 0 0 8 5.2z"/></svg>';
  var PAUSE = '<svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor" aria-hidden="true"><path d="M6 5h4v14H6zM14 5h4v14h-4z"/></svg>';
  var PLAY = '<svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor" aria-hidden="true"><path d="M7 4.5v15l13-7.5z"/></svg>';
  function act(a){
    if (a === 'close') close(); else if (a === 'unpick'){ if (st.sel && st.sel[0] === 'l') st.line = null; unpick(); chips(); draw(); }
    else if (a === 'names') allNames(); else if (a === 'cam') startCam(); else if (a === 'night') night(); else if (a === 'moon') toMoon(); else if (a === 'look'){ st.play = false; chips(); draw(); cv.focus({preventScroll: true}); }
    else if (a === 'map') stopCam(); else if (a === 'lineup') lineUp(); else if (a === 'lined') lined(); else if (a === 'noaim'){ cam.target = null; root.classList.remove('aiming'); chips(); }
    else if (a === 'now' || a === 'tonight'){ stopNight(); st.shift = a === 'now' ? 0 : tonight(); compute(true); chips(); draw(); }
  }
  function build(){
    root = document.createElement('div'); root.id = 'skyView'; root.setAttribute('role', 'dialog'); root.setAttribute('aria-modal', 'true'); root.setAttribute('aria-label', 'Hawaiian night sky');
    root.innerHTML = '<video playsinline muted aria-hidden="true"></video><canvas tabindex="0" aria-label="Map of the sky. The arrow keys turn it, plus and minus zoom. All names opens a list."></canvas>'
      + '<div class="sk-top"><div class="sk-head"><h1>Hawaiian night sky</h1><button type="button" class="sk-x" data-act="close" aria-label="Close the night sky">' + X + '</button></div><div class="sk-big"></div><div class="sk-say" role="status"></div><div class="sk-note" role="status" hidden></div></div>'
      + '<div class="sk-bottom"><div class="sk-foot-bar"></div><div class="sk-sheet" hidden></div></div>';
    document.body.appendChild(root); cv = $('canvas'); cx = cv.getContext('2d');
    root.addEventListener('click', function(e){
      var b = e.target.closest('button'); if (!b) return;
      if (b.dataset.id) pick(b.dataset.id, true);
      else if (b.dataset.line){ if (st.line === b.dataset.line){ st.line = null; unpick(); chips(); draw(); } else pick('l:' + b.dataset.line, true); }
      else if (b.dataset.target){ cam.target = {k: b.dataset.target, id: b.dataset.tid || null}; unpick(); root.classList.add('aiming'); chips(); }
      else if (b.dataset.tab) showTab(b.dataset.tab);
      else if (b.dataset.act) act(b.dataset.act);
    });
    root.addEventListener('input', function(e){ if (e.target.type !== 'range') return; if (run){ stopNight(); $('.ic').innerHTML = PLAY; } st.shift = +e.target.value; compute(true); draw(); e.target.setAttribute('aria-valuetext', clock(now())); $('output').textContent = clock(now()); root.querySelectorAll('[data-act="now"],[data-act="tonight"]').forEach(function(b){ b.classList.remove('on'); }); });
    root.addEventListener('keydown', function(e){
      if (e.key === 'Escape'){ e.stopPropagation(); if (!$('.sk-sheet').hidden) act('unpick'); else if (st.mode === 'camera') stopCam(); else close(); return; }
      if (e.key === 'Tab'){ var f = [].filter.call(root.querySelectorAll('button:not([disabled]),a,input,canvas'), function(x){ return x.offsetParent; }), i = f.indexOf(document.activeElement); if (e.shiftKey ? i <= 0 : i === f.length - 1){ e.preventDefault(); f[e.shiftKey ? f.length - 1 : 0].focus(); } return; }
      if (e.target !== cv || st.mode === 'camera') return; var s = st.fov/10, k = {ArrowLeft: [-s, 0], ArrowRight: [s, 0], ArrowUp: [0, s], ArrowDown: [0, -s]}[e.key];
      if (k){ st.az = norm(st.az + k[0]); st.alt = Math.max(2, Math.min(89, st.alt + k[1])); } else if (e.key === '+' || e.key === '=') zoom(.85); else if (e.key === '-') zoom(1.18); else return; e.preventDefault(); draw();
    });
    var pts = {}, gap = 0, start = null;
    cv.addEventListener('pointerdown', function(e){ try { cv.setPointerCapture(e.pointerId); } catch(x){} pts[e.pointerId] = [e.offsetX, e.offsetY]; var n = Object.keys(pts).length; if (n === 1) start = [e.offsetX, e.offsetY, false]; else { if (start) start[2] = true; gap = spread(); } });
    var spread = function(){ var k = Object.keys(pts); return Math.hypot(pts[k[0]][0]-pts[k[1]][0], pts[k[0]][1]-pts[k[1]][1]); };
    cv.addEventListener('pointermove', function(e){
      var p = pts[e.pointerId]; if (!p) return; var dx = e.offsetX - p[0], dy = e.offsetY - p[1], n = Object.keys(pts).length;
      if (n === 1 && start && !start[2] && Math.hypot(e.offsetX-start[0], e.offsetY-start[1]) < 7) return;
      pts[e.pointerId] = [e.offsetX, e.offsetY]; if (start) start[2] = true;
      if (n > 1){ var g = spread(); if (gap) zoom(gap/g); gap = g; }
      else if (st.mode === 'map'){ var k = view().k*D2R*1; st.az = norm(st.az - dx/k/Math.max(.25, Math.cos(st.alt*D2R))); st.alt = Math.max(2, Math.min(89, st.alt + dy/k)); }
      if (st.mode === 'map') draw();
    });
    var up = function(e){ var p = pts[e.pointerId]; delete pts[e.pointerId]; gap = 0; if (e.type === 'pointerup' && p && start && !start[2]){ var id = root.classList.contains('sun-guard') || cam.target ? null : hit(e.offsetX, e.offsetY); if (id) pick(id); else if (!$('.sk-sheet').hidden) act('unpick'); } if (!Object.keys(pts).length) start = null; };
    cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
    cv.addEventListener('wheel', function(e){ e.preventDefault(); if (st.mode === 'map'){ zoom(e.deltaY > 0 ? 1.1 : .91); draw(); } }, {passive: false});
    addEventListener('resize', size); document.addEventListener('visibilitychange', function(){ if (document.hidden && cam.on) stopCam(); });
  }
  function zoom(f){ if (st.mode === 'camera'){ cam.fov = Math.max(36, Math.min(105, cam.fov*f)); try { localStorage.setItem('os_sky_fov', cam.fov.toFixed(1)); } catch(e){} } else st.fov = Math.max(14, Math.min(125, st.fov*f)); }
  function size(){ if (!root || !st.open) return; W = root.clientWidth; H = root.clientHeight; dpr = Math.min(2, window.devicePixelRatio || 1); cv.width = Math.round(W*dpr); cv.height = Math.round(H*dpr); draw(); }

  function load(){
    if (load.p) return load.p;
    var get = function(u){ return fetch('/culture/sky/' + u + '?v=' + V).then(function(r){ if (!r.ok) throw new Error(u); return r.json(); }); };
    var css = new Promise(function(ok, no){ var l = document.createElement('link'); l.rel = 'stylesheet'; l.href = '/culture/sky.css?v=' + V; l.onload = ok; l.onerror = no; document.head.appendChild(l); });
    var eng = window.Astronomy ? Promise.resolve() : new Promise(function(ok, no){ var s = document.createElement('script'); s.src = '/vendor/astronomy.browser.min.js'; s.onload = ok; s.onerror = no; document.head.appendChild(s); });
    load.p = Promise.all([get('names.json'), get('stars.json'), eng, css, get('science.json')]).then(function(r){
      N = r[0]; S = r[1]; WEST = S.west; SCI = r[4]; A = window.Astronomy;
      stars = S.stars.map(function(s){ var b = s[4], o = {id: s[0], j: eq(s[1], s[2]), m: s[3], c: b > 1.3 ? '#ffc9a0' : b > .8 ? '#ffe2bd' : b < 0 ? '#d3e4ff' : '#fffaf0', lines: {}}; byHip[s[0]] = o; return o; });
      figs = N.figures.map(function(f){
        var seg = f.seg ? f.seg.map(function(s){ return s.map(function(h){ byHip[h].used = true; if (f.line) byHip[h].lines[f.line] = 1; return byHip[h].j; }); }) : S.lines[f.k].map(function(s){ return s.map(function(p){ return eq(p[0], p[1]); }); });
        var segs = []; seg.forEach(function(s){ for (var i = 1; i < s.length; i++) segs.push(arc(s[i-1], s[i])); }); return Object.assign({}, f, {segs: segs, arcs: []});
      });
      Object.keys(N.stars).forEach(function(h){ if (N.stars[h].line) byHip[h].lines[N.stars[h].line] = 1; });
    });
    load.p.catch(function(){ load.p = null; });
    return load.p;
  }
  function open(){
    if (st.open) return Promise.resolve(); opener = document.activeElement;
    return load().then(function(){
      if (st.open) return; if (!root) build(); st.open = true; root.hidden = false; document.documentElement.classList.add('sky-open'); barKey = '';
      st.mode = 'map'; st.sel = st.line = null; st.shift = 0; compute(true);
      // By day it opens on this evening, when there is something to see. Now is one tap away.
      if (sky.day > .45){ st.shift = tonight(); compute(true); }
      best(); $('.sk-big').innerHTML = halted() && typeof nwsBigHere === 'function' ? nwsBigHere() : ''; unpick(); st.play = !halted(); st.place = null; st.finding = false; if (st.play) locate(); compute(true); chips(); if (st.play && desk()) qr(); size(); (($('.sk-play .sk-go')) || $('.sk-top .sk-x')).focus({preventScroll: true});
      clearInterval(timer); timer = setInterval(function(){ if (st.mode === 'map') draw(); }, 20000); count('culture_sky', 'open');
    });
  }
  // Open looking at the star line with the most bright stars well up.
  function best(){
    var b = null, top = -1; N.lines.forEach(function(L){ var n = 0; stars.forEach(function(s){ if (s.lines[L.k] && s.v[2] > .25) n += Math.max(.2, 2.5 - s.m); }); if (n > top){ top = n; b = dirOf('l:' + L.k); } });
    st.fov = 95; st.az = azOf(b); st.alt = Math.max(28, Math.min(62, altOf(b)));
  }
  function close(){ if (!st.open) return; stopNight(); stopCam(); st.open = st.finding = false; clearTimeout(placeT); clearInterval(timer); cancelAnimationFrame(raf); root.hidden = true; document.documentElement.classList.remove('sky-open'); if (opener && opener.focus) try { opener.focus({preventScroll: true}); } catch(e){} }

  window._skyOpen = open; window._skyClose = close;
  // For tests/sky/run.mjs only.
  window._skyTest = {st: st, cam: cam, compute: function(){ return compute(true); }, axes: camAxes, view: view, put: put, vec: vec, azOf: azOf, altOf: altOf, house: house, houseOf: houseOf, rises: function(h){ return rises(byHip[h].j); }, star: function(h){ return byHip[h]; }, targets: targets, night: moonNight, draw: draw, hit: hit, pick: pick, names: function(){ return N; }, matrix: matrix, startCam: startCam, figs: function(){ return figs; }, card: cardHTML};
})();
