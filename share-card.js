/* The picture that Share sends: the place card that is open, drawn once more on the phone as one picture.
 *
 * It reads the open card itself (name, photo and its credit, today's call, the tiles, the chips, the notices), so it
 * says what the card says, in the language the card is in, and never more. index.html loads this file on the first tap
 * on Share (shCard). Nothing is uploaded: the picture is made on the phone and handed to the phone's own share menu.
 *
 * LEFT OUT, on purpose:
 * - what works only in the app: the sunscreen check, Directions, Rip escape, the heart, Call and Website
 * - anything paid: tours, the sponsored and the partner pick badges. Nothing paid goes on a safety card
 * - what is wrong an hour later: "Open now", the bar with its marker, the word "today". The day and the hour of the
 *   reading stand above the call instead
 * - what takes a page to read: answers, conditions detail, close by. The link under the picture opens all of it, live
 * Under a tsunami or a storm alert there is no picture at all, only the message (shCard in index.html asks scRead).
 */
(function(){
'use strict';
var W = 360, X = 12, PX = 3;                       // width and margin in card units, and pixels to a unit
var IN = W - 2 * X, TALL = 640;                    // a picture is never longer than a phone's screen (9 to 16) unless what has to stand in it is
var LOGO = '/icons/logo-128.webp';
var SANS = '-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,"Noto Sans","Hiragino Sans","Noto Sans JP","Noto Sans Devanagari",sans-serif';
var SERIF = 'OSCard,Georgia,"Hiragino Mincho ProN","Noto Serif JP","Noto Serif Devanagari",serif';
var TONE = {
  green:{ bg:'#e7f5ec', line:'#a7d8b6', ink:'#14532d', dot:'#16a34a' },
  amber:{ bg:'#fdf3dc', line:'#f0cf87', ink:'#78450a', dot:'#d97706' },
  red:{ bg:'#fde8e8', line:'#f3b4b4', ink:'#7f1d1d', dot:'#dc2626' },
  grey:{ bg:'#f1f3f4', line:'#d3d9dc', ink:'#374151', dot:'#94a3b8' }
};
function font(w, px, serif){ return w + ' ' + px + 'px ' + (serif ? SERIF : SANS); }
function tx(e){ return e ? e.textContent.replace(/\s+/g, ' ').trim() : ''; }

// ---------- what the open card says ----------
function scRead(o){
  var sc = document.getElementById('sc'), q = function(s){ return sc.querySelector(s); };
  var own = function(s){ return Array.prototype.filter.call(sc.children, function(e){ return e.matches(s); })[0]; };
  var m = { kind: o.kind, id: o.id, does: [], tiles: [], chips: [], notes: [] };
  var img = q('.hero img'), ph = q('.pc-hero.ph'), bc = q('.bc-verdict'), lg = q('.lg-badge');
  m.name = tx(q('.sname') || q('.pc-name')); m.sub = tx(q('.sreg')) || tx(q('.pc-kind')).toUpperCase();
  if(!m.name) return null;
  var cr = tx(q('.poi-photo-credit'));
  // No credit, no photo: the same rule as on the card.
  if(cr){ m.credit = cr; m.photo = img && img.getAttribute('src') || (ph && (/url\("(.*)"\)\s*$/.exec(ph.style.backgroundImage) || [])[1]) || ''; }
  // placeCard leaves its icon and its hours on #sc. A beach card is not made by it, so what is there then is from the card before.
  var pc = o.kind === 'beach' ? {} : sc;
  m.icon = pc._icon || '/icons/drawn/tab-beaches.webp';     // stands in the head when there is no photo, or it does not arrive
  if(lg) m.badge = { t: tx(lg), k: ['green','amber','red','grey'].filter(function(k){ return lg.classList.contains(k); })[0] || 'grey' };
  if(bc){
    m.k = ['green','amber','red','grey'].filter(function(k){ return bc.classList.contains(k); })[0];
    m.call = tx(bc.querySelector('b'));
    m.say = Array.prototype.map.call(bc.querySelectorAll('div > span > span'), tx).filter(Boolean);
    if(!m.say.length) m.say = [tx(bc.querySelector('div > span'))];
  }
  // What people do here, as marked on the photo. Never beside a call to stay out.
  if(m.k !== 'red') Array.prototype.forEach.call(sc.querySelectorAll('.ibs-hero .ib-hero'), function(t){
    var i = t.querySelector('img'), k = /amber|red|green/.exec(t.className);
    if(i && k) m.does.push({ img: i.getAttribute('src'), t: tx(t), k: k[0] });     // grey ones, at a closed park, say nothing of the day
  });
  var tiles = own('.pc-tiles'), chips = own('.pc-chips');
  if(tiles) Array.prototype.forEach.call(tiles.querySelectorAll('.pc-tile'), function(t){
    var i = t.querySelector('img'), s = t.querySelector('svg');
    m.tiles.push({ img: i && i.getAttribute('src'), svg: s && s.outerHTML, v: tx(t.querySelector('b')), s: tx(t.querySelector('i')) });
  });
  if(chips) Array.prototype.forEach.call(chips.querySelectorAll('.pc-chip'), function(c){
    var i = c.querySelector('.pc-i'), t = tx(c); if(i) t = t.replace(/^i\s*/, '');
    if(m.badge && m.badge.t.indexOf(t) === 0) return;     // the badge on the photo says it
    if(c.classList.contains('plain')) t = t.replace(/(^|\s)\S/g, function(x){ return x.toUpperCase(); });
    m.chips.push({ k: i ? 'info' : c.querySelector('svg') ? 'ok' : '', t: t });
  });
  // An alert, a State water advisory, a closed trail and a beach's `caution` (a gate, a park that shuts) are always in the picture. The other warning,
  // the tip and the parking are while there is room.
  var note = function(e, k, may, now){
    var d = e.cloneNode(true), h; Array.prototype.forEach.call(d.querySelectorAll('svg,a,br'), function(x){ x.replaceWith(' '); });
    h = d.querySelector('b'); if(h) h.remove(); m.notes.push({ h: tx(h), t: tx(d), k: k, may: may, now: now }); if(now) m.now = true;
  };
  Array.prototype.forEach.call(sc.querySelectorAll('[data-nws-big] .nws-note,[data-nws-place] .nws-note,[data-nws-place] .w-adv,.tr-status,#bcsSafe .w-adv'), function(e){ note(e, /fee2e2|254, 226, 226/.test(e.getAttribute('style') || '') ? 'red' : 'amber', '', !e.matches('.tr-status')); });
  Array.prototype.forEach.call(sc.querySelectorAll('[data-sc="caution"],[data-sc="danger"],.tr-go-r.warn'), function(e){ note(e, 'amber', e.getAttribute('data-sc') === 'caution' ? 'low' : 'yes'); });
  m.tip = tx(q('.pc-tip')); m.park = tx(q('.parking-row')); m.hours = tx(q('.pc-status')) || (pc._hours ? shT(pc._hours.replace(/<[^>]*>/g, '')) : ''); m.dot = q('.pc-status .od') ? q('.pc-status .od').style.background : '';
  return m;
}

// ---------- drawing ----------
function round(c, x, y, w, h, r){
  c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r);
  c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath();
}
// Japanese has no spaces: break between words where the browser knows them, else between characters.
function parts(s){
  if(!/[\u3040-\u30ff\u4e00-\u9fff]/.test(s)) return s.split(/(?<= )/);
  try { return Array.from(new Intl.Segmenter('ja', { granularity: 'word' }).segment(s), function(x){ return x.segment; }); } catch(e){ return Array.from(s); }
}
function wrap(c, s, w){
  var out = [], line = '';
  parts(s).forEach(function(p){
    if(line && c.measureText((line + p).trimEnd()).width > w && !/^[、。）」!?.,)]/.test(p)){ out.push(line.trimEnd()); line = p.trimStart(); }
    else line += p;
  });
  if(line.trim()) out.push(line.trimEnd());
  return out;
}
function cover(c, i, x, y, w, h, fy){
  var k = Math.max(w / i.naturalWidth, h / i.naturalHeight), sw = w / k, sh = h / k;
  c.drawImage(i, (i.naturalWidth - sw) / 2, (i.naturalHeight - sh) * fy, sw, sh, x, y, w, h);
}

// Lays the card out from the top down. Every step adds to `ops` and moves y, so the height is known before a pixel is set.
// cut: how many of the parts that may go are left out, from the last one up (scDraw finds the smallest number that fits).
function layout(c, m, pic, cut){
  var ops = [], said = [], y = 0, may = [];
  var put = function(f){ ops.push(f); };
  // One text block. Returns its height. al: 0 from x, 1 to the right edge x, .5 around x.
  var text = function(s, x, top, w, f, col, lh, al, shade){
    c.font = f; var ls = wrap(c, s, w), px = parseFloat(/ ([\d.]+)px/.exec(f)[1]);
    ls.forEach(function(l, i){
      var wd = c.measureText(l).width, lx = al ? x - wd * al : x, by = top + i * lh + lh / 2 + px * .35;
      said.push({ t: l, x: lx, y: top + i * lh, w: wd, h: lh });
      put(function(){ c.font = f; c.fillStyle = col; if(shade){ c.shadowColor = 'rgba(0,0,0,.55)'; c.shadowBlur = 5 * PX; } c.fillText(l, lx, by); c.shadowColor = 'transparent'; c.shadowBlur = 0; });
    });
    return ls.length * lh;
  };
  var shape = function(x, top, w, h, r, bg, line, lw){ return function(){ round(c, x, top, w, h, r); c.fillStyle = bg; c.fill(); if(line){ c.lineWidth = lw || 1; c.strokeStyle = line; c.stroke(); } }; };
  var draw = function(src, x, top, s){ var i = pic[src]; if(i) put(function(){ var k = Math.min(s / i.naturalWidth, s / i.naturalHeight), w = i.naturalWidth * k, h = i.naturalHeight * k; c.drawImage(i, x + (s - w) / 2, top + (s - h) / 2, w, h); }); };
  // A box around whatever `fill` writes: its height comes from the text, so the box is slipped in under it.
  var boxed = function(gap, fill, back){ var at = ops.length, y0 = y; fill(); back(y0, y - y0).forEach(function(f, i){ ops.splice(at + i, 0, f); }); y += gap; };
  // A note with a bar down its left side.
  var bar = function(h, t, bg, dot, ink, size, at){
    boxed(8, function(){
      y += 8; if(at) y += text(at, X + 14, y, IN - 26, font(700, 11), ink, 15); if(h) y += text(h, X + 14, y, IN - 26, font(700, 12.5), ink, 17);
      if(t) y += text(t, X + 14, y, IN - 26, font(400, size || 12), ink, 16.5); y += 8;
    }, function(y0, hh){ return [function(){ c.save(); round(c, X, y0, IN, hh, 9); c.clip(); c.fillStyle = bg; c.fillRect(X, y0, IN, hh); c.fillStyle = dot; c.fillRect(X, y0, 3.5, hh); c.restore(); }]; });
  };

  // The photo with the name on it, or the teal head with the drawn icon.
  var photo = m.photo && pic[m.photo] !== null, does = photo ? m.does.slice(0, 5) : [], hh = photo ? (does.length ? 212 : 176) : 112, tw = photo ? IN - 8 : W - 96 - X, nx = photo ? X + 4 : 90;
  c.font = font(700, 26, 1); var nl = wrap(c, m.name, tw);
  if(photo){
    put(function(){ var g; if(pic[m.photo]) cover(c, pic[m.photo], 0, 0, W, hh, .55); else { g = c.createLinearGradient(0, 0, W, hh); g.addColorStop(0, '#17656f'); g.addColorStop(1, '#0b485b'); c.fillStyle = g; c.fillRect(0, 0, W, hh); } g = c.createLinearGradient(0, hh, 0, hh * .2); g.addColorStop(0, 'rgba(8,40,50,.84)'); g.addColorStop(1, 'rgba(8,40,50,0)'); c.fillStyle = g; c.fillRect(0, 0, W, hh); });
    var ny = hh - 30 - nl.length * 29, dw = (IN - 24) / 5;
    does.forEach(function(d, i){
      var x = X + i * (dw + 6), top = ny - 62;
      put(function(){ c.save(); round(c, x, top, dw, 54, 10); c.clip(); c.fillStyle = 'rgba(253,248,236,.96)'; c.fillRect(x, top, dw, 54); c.fillStyle = { green:'#4a7c4e', amber:'#c89132', red:'#a13d3d' }[d.k]; c.fillRect(x, top + 50.5, dw, 3.5); c.restore(); });
      draw(d.img, x + dw / 2 - 14, top + 4, 28); text(d.t, x + dw / 2, top + 33, dw - 2, font(700, 9.5), '#3b2f1c', 13, .5);
    });
    text(m.name, nx, ny, tw, font(700, 26, 1), '#fff', 29, 0, 1);
    text(m.sub, nx, hh - 29, tw, font(500, 12.5), 'rgba(255,255,255,.94)', 17, 0, 1);
  } else {
    var th = nl.length * 29 + 19, top0 = Math.max(m.badge ? 34 : 14, (hh - th) / 2); hh = Math.max(hh, top0 + th + 14);
    put(function(){ var g = c.createLinearGradient(0, 0, W, hh); g.addColorStop(0, '#0b485b'); g.addColorStop(1, '#17656f'); c.fillStyle = g; c.fillRect(0, 0, W, hh); c.beginPath(); c.arc(46, hh / 2, 31, 0, 7); c.fillStyle = '#fdf2d6'; c.fill(); });
    if(m.icon) draw(m.icon, 23, hh / 2 - 23, 46);
    text(m.sub, nx, top0, tw, font(600, 11.5), 'rgba(255,255,255,.9)', 17); text(m.name, nx, top0 + 18, tw, font(700, 26, 1), '#fff', 29);
  }
  if(m.badge){
    // Hours with a name behind them ("8am to 6pm daily (Kauaʻi Ocean Safety Bureau)") go without the name.
    var bf = font(700, 11), bt = m.badge.t.replace(/\s*[(（][^)）]*[)）]/g, ''), bl, bw, bi = m.badge.k;
    c.font = bf; bl = wrap(c, bt, 290); bw = Math.max.apply(0, bl.map(function(l){ return c.measureText(l).width; })) + 31;
    put(shape(10, 10, bw, 9 + bl.length * 14, 11.5, bi === 'red' ? '#c0392b' : 'rgba(255,255,255,.95)'));
    put(function(){ c.beginPath(); c.arc(22, 21.5, 3.6, 0, 7); c.fillStyle = { green:'#2f7d32', amber:'#c89132', red:'#fff', grey:'#94a3b8' }[bi]; c.fill(); });
    text(bt, 31, 14.5, 290, bf, { green:'#2f7d32', amber:'#80560c', red:'#fff', grey:'#475569' }[bi], 14);
  }
  y = hh;
  if(photo){ if(pic[m.photo]) text(m.credit, W - X, y + 2, IN, font(500, 8.5), '#6b7280', 12, 1); y += 16; } else y += 10;

  // The call, under the day and hour it was read.
  if(m.call){
    var t = TONE[m.k] || TONE.grey, cx = X + 58, cw = IN - 70;
    boxed(8, function(){
      y += 10; if(m.stamp) y += text(m.stamp, cx, y, cw, font(700, 11), t.ink, 15) + 1;
      y += text(m.call, cx, y, cw, font(700, 20, 1), t.ink, 25);
      if(m.say.length) y += 1 + text(m.say.join(m.gap == null ? ' ' : m.gap), cx, y, cw, font(400, 12.5), t.ink, 17);
      y += 11;
    }, function(y0, h){ return [shape(X, y0, IN, h, 14, t.bg, t.line, 1.5), function(){
      var mx = X + 32, my = y0 + h / 2; c.beginPath(); c.arc(mx, my, 19, 0, 7); c.fillStyle = t.dot; c.fill();
      c.strokeStyle = '#fff'; c.fillStyle = '#fff'; c.lineWidth = 2.4; c.lineCap = c.lineJoin = 'round'; c.beginPath();
      if(m.k === 'green'){ c.moveTo(mx - 6, my + .5); c.lineTo(mx - 2, my + 5); c.lineTo(mx + 7, my - 5); c.stroke(); }
      else if(m.k === 'red'){ c.moveTo(mx - 5, my - 5); c.lineTo(mx + 5, my + 5); c.moveTo(mx + 5, my - 5); c.lineTo(mx - 5, my + 5); c.stroke(); }
      else { c.moveTo(mx, my - 6); c.lineTo(mx, my + 1.5); c.stroke(); c.beginPath(); c.arc(mx, my + 6, 1.5, 0, 7); c.fill(); }
    }]; });
  }
  m.notes.forEach(function(n){ if(!n.may) bar(n.h, n.t, TONE[n.k].bg, TONE[n.k].dot, TONE[n.k].ink, 12, n.now && !m.call && m.stamp); });
  if(m.hours) boxed(8, function(){ y += 9; y += text(m.hours, X + (m.dot ? 28 : 13), y, IN - (m.dot ? 41 : 26), font(600, 13), '#1a1a1a', 18) + 9; },
    function(y0, h){ return [shape(X, y0, IN, h, 12, '#fff', 'rgba(11,72,91,.12)'), function(){ if(m.dot){ c.beginPath(); c.arc(X + 17, y0 + h / 2, 4.5, 0, 7); c.fillStyle = m.dot; c.fill(); } }]; });
  if(m.tiles.length){
    var n = m.tiles.length, gap = 7, w = (IN - gap * (n - 1)) / n;
    m.tiles.forEach(function(t){ c.font = font(700, 13.5); t.px = Math.max(8, Math.min(13.5, 13.5 * (w - 8) / Math.max.apply(0, parts(t.v).map(function(p){ return c.measureText(p.trim()).width; })))); });
    var hs = m.tiles.map(function(t){ c.font = font(700, t.px); var v = wrap(c, t.v, w - 8).length * 16; c.font = font(400, 10.5); return v + (t.s ? wrap(c, t.s, w - 8).length * 13 : 0); }), h = 53 + Math.max.apply(0, hs);
    m.tiles.forEach(function(t, i){
      var x = X + i * (w + gap), ty = y + 44; put(shape(x, y, w, h, 12, '#fff', 'rgba(11,72,91,.12)'));
      draw(t.img || t.svg, x + w / 2 - 16, y + 9, 32);
      ty += text(t.v, x + w / 2, ty, w - 8, font(700, t.px), '#1a1a1a', 16, .5);
      if(t.s) text(t.s, x + w / 2, ty, w - 8, font(400, 10.5), '#6b7280', 13, .5);
    });
    y += h + 8;
  }
  if(m.chips.length){
    var at = X, cf = font(500, 12);
    m.chips.forEach(function(p){
      c.font = cf; var lead = p.k ? 25 : 11, room = IN - lead - 11, ls = wrap(c, p.t, room), cw = Math.max.apply(0, ls.map(function(l){ return c.measureText(l).width; })) + lead + 11;
      if(at > X && at + cw > W - X){ at = X; y += 32; }
      var px = at, py = y; put(shape(px, py, cw, 11 + ls.length * 16, 13.5, '#fff', '#eadfc4'));
      if(p.k === 'ok') put(function(){ c.strokeStyle = '#1f7a5a'; c.lineWidth = 1.8; c.lineCap = c.lineJoin = 'round'; c.beginPath(); c.moveTo(px + 10, py + 14); c.lineTo(px + 13, py + 17); c.lineTo(px + 19.5, py + 9.5); c.stroke(); });
      if(p.k === 'info') put(function(){ c.beginPath(); c.arc(px + 15, py + 13.5, 6.5, 0, 7); c.fillStyle = '#d97706'; c.fill(); c.fillStyle = '#fff'; c.font = font(700, 9.5); c.fillText('i', px + 13.8, py + 17); });
      text(p.t, px + lead, py + 5.5, room + 1, cf, '#1a1a1a', 16); at += cw + 6; y += (ls.length - 1) * 16;
    });
    y += 35;
  }
  m.notes.forEach(function(n){ if(n.may === 'low') bar(n.h, n.t, TONE[n.k].bg, TONE[n.k].dot, TONE[n.k].ink); });
  // What may go when the picture gets longer than a phone's screen: parking first, then the tip, then the place's own warning.
  m.notes.forEach(function(n){ if(n.may === 'yes') may.push(function(){ bar(n.h, n.t, TONE[n.k].bg, TONE[n.k].dot, TONE[n.k].ink); }); });
  if(m.tip) may.push(function(){ bar('', m.tip, '#fbf0d3', '#e2a332', '#4a3a17', 12.5); });
  if(m.park) may.push(function(){ boxed(8, function(){ y += 8; y += text(m.park, X + 36, y, IN - 48, font(400, 12), '#374151', 16.5) + 8; }, function(y0, h){ return [shape(X, y0, IN, h, 10, '#fff', 'rgba(11,72,91,.12)'), function(){ round(c, X + 11, y0 + h / 2 - 8.5, 17, 17, 4); c.fillStyle = '#0b485b'; c.fill(); c.fillStyle = '#fff'; c.font = font(700, 11.5); c.fillText('P', X + 15.6, y0 + h / 2 + 4.1); }]; }); });
  may.slice(0, may.length - cut).forEach(function(f){ f(); });

  // Who says so, and where the live card is.
  y += 1; var fy = y;
  put(function(){ c.fillStyle = '#0b485b'; c.fillRect(0, fy, W, 48); });
  draw(LOGO, X, fy + 9, 30);
  text('OceanSafe', X + 38, fy, 120, font(700, 17, 1), '#fdf2d6', 48);
  text(m.foot, W - X, fy, 220, font(600, 12), '#fdf2d6', 48, 1);
  y += 48;
  return { h: Math.ceil(y), may: may.length, said: said, paint: function(){ ops.forEach(function(f){ f(); }); } };
}

// ---------- pictures and letters ----------
// Commons sends its file links on without the header a canvas needs. The same photo has a plain address on
// upload.wikimedia.org, under the first two digits of the MD5 of its name.
function md5head(str){
  var s = unescape(encodeURIComponent(str)), n = s.length, len = ((n + 8) >> 6) * 16 + 16, w = [], K = [], i, j;
  var S = [7,12,17,22,5,9,14,20,4,11,16,23,6,10,15,21], a = 1732584193, b = -271733879, c = -1732584194, d = 271733878;
  for(i = 0; i < 64; i++) K[i] = Math.floor(Math.abs(Math.sin(i + 1)) * 4294967296);
  for(i = 0; i < len; i++) w[i] = 0;
  for(i = 0; i < n; i++) w[i >> 2] |= s.charCodeAt(i) << (i % 4 * 8);
  w[n >> 2] |= 128 << (n % 4 * 8); w[len - 2] = n * 8;
  for(j = 0; j < len; j += 16){
    var A = a, B = b, C = c, D = d;
    for(i = 0; i < 64; i++){
      var f, g; if(i < 16){ f = (B & C) | (~B & D); g = i; } else if(i < 32){ f = (D & B) | (~D & C); g = (5 * i + 1) % 16; } else if(i < 48){ f = B ^ C ^ D; g = (3 * i + 5) % 16; } else { f = C ^ (B | ~D); g = 7 * i % 16; }
      var x = (A + f + K[i] + w[j + g]) | 0, r = S[(i >> 4) * 4 + i % 4]; A = D; D = C; C = B; B = (B + ((x << r) | (x >>> (32 - r)))) | 0;
    }
    a = (a + A) | 0; b = (b + B) | 0; c = (c + C) | 0; d = (d + D) | 0;
  }
  return ('0' + (a & 255).toString(16)).slice(-2);
}
function photoUrls(u){
  var m = /^https:\/\/commons\.wikimedia\.org\/wiki\/Special:FilePath\/([^?#]+)/.exec(u);
  if(!m) return [u + (u.indexOf('?') < 0 ? '?' : '&') + 'card=1'];     // not the address the card used: the stored copy of that one may not be drawn
  var name = decodeURIComponent(m[1]).replace(/ /g, '_'); name = name.charAt(0).toUpperCase() + name.slice(1);
  var h = md5head(name), e = encodeURIComponent(name), base = 'https://upload.wikimedia.org/wikipedia/commons/', at = h.charAt(0) + '/' + h + '/' + e;
  return [base + 'thumb/' + at + '/960px-' + e, base + at];
}
function load(urls, ms){
  return new Promise(function(done){
    var i = new Image(), t = setTimeout(function(){ i.src = ''; done(null); }, ms), n = 0;
    i.crossOrigin = 'anonymous';
    i.onload = function(){ clearTimeout(t); done(i); };
    i.onerror = function(){ if(++n < urls.length) i.src = urls[n]; else { clearTimeout(t); done(null); } };
    i.src = urls[0];
  });
}
var fonts = null;
function letters(){
  // Each file has its own letters, and they are added in this order. Without that the one that arrives last is asked for a u with a
  // macron, and the plain one draws the macron beside the u.
  return fonts || (fonts = Promise.all([['latin-700', 'U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+2000-206F'], ['latin-ext-600', 'U+0100-0130,U+0132-0151,U+0154-02BA,U+02BD-02C5,U+02C7-02CC,U+02CE-02D7,U+0304,U+1E00-1E9F']].map(function(f){
    return new FontFace('OSCard', 'url(/assets/fonts/fraunces-' + f[0] + '-normal.woff2)', { weight: '700', unicodeRange: f[1] }).load();
  })).then(function(all){ all.forEach(function(x){ document.fonts.add(x); }); }).catch(function(){}));
}

// Draws m. later(canvas) runs once more when the photo is in. Resolves to the canvas, with what it says in canvas._said.
function scDraw(m, later){
  var small = m.does.concat(m.tiles).map(function(t){ return t.img || t.svg; }).concat(m.icon, LOGO).filter(Boolean), pic = {};
  var one = function(){
    var cv = document.createElement('canvas'), c = cv.getContext('2d'), cut = 0, l = layout(c, m, pic, 0);
    while(l.h > TALL && cut < l.may) l = layout(c, m, pic, ++cut);
    cv.width = W * PX; cv.height = l.h * PX; c.scale(PX, PX); c.textBaseline = 'alphabetic';
    c.fillStyle = '#fbf6ea'; c.fillRect(0, 0, W, l.h); l.paint(); cv._said = l.said; cv._h = l.h; return cv;
  };
  var svg = function(s){ return 'data:image/svg+xml,' + encodeURIComponent(s.replace(/currentColor/g, '#0b485b').replace(/^<svg/, '<svg xmlns="http://www.w3.org/2000/svg" width="96" height="96"')); };
  var wait = m.photo ? load(photoUrls(m.photo), 8000).then(function(i){ pic[m.photo] = i; }) : null;
  return Promise.all([letters()].concat(small.map(function(s){ return load([s.charAt(0) === '<' ? svg(s) : s], 4000).then(function(i){ if(i) pic[s] = i; }); }))).then(function(){
    if(wait && later) wait.then(function(){ later(one()); });
    return one();
  });
}
window.scRead = scRead; window.scDraw = scDraw; window._scMd5 = md5head;
})();
