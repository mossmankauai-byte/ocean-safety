/* store-rentals.js: the Rentals tab of a tour company's Store dashboard (tour.html, a part of assets/store-tours.js).
 *
 * Gear: rows of the products table whose title ends in the length ("Snorkel set, 1 day"), so it needs no new column. Any other title is for sale.
 * Bookings: orders with rental_return_due (migration 0015), with the pickup code, and picked up and returned at one tap.
 * Return texts: textReturn writes the text, and the company's own phone sends it. OceanSafe sends no text and keeps no number (CONCIERGE-RENTAL-PLAY.md).
 * The guest's side and the rules both share are in assets/rentals.js.
 */
window.osRentalsPart = (function () {
  const R = window.osRentals, esc = R.esc, byId = (id) => document.getElementById(id);
  const HTML = `
<style>.rt-t{width:100%;border-collapse:collapse;font-size:13.5px}.rt-t th{text-align:left;font-size:11px;color:var(--mute);padding:6px 8px 6px 0}.rt-t td{border-top:1px solid var(--line);padding:9px 8px 9px 0;vertical-align:middle}
.rt-t .btn{padding:7px 11px;font-size:12.5px;min-height:38px}.rt-x{overflow-x:auto}.rt-pic{flex:none;display:block;width:46px;height:46px}.rt-pic>*{width:46px;height:46px;border-radius:8px;object-fit:cover;box-sizing:border-box}.rt-pic .dr{object-fit:contain;padding:4px;background:#fdf2d6}
.rt-pic i{display:grid;place-items:center;background:#e8f1f3;color:#0b485b;font:600 19px Fraunces,Georgia,serif}.fl-row.dim .rt-pic{opacity:.5}#rtGear .rt-pic{flex:none}
.rt-k{display:flex;flex-wrap:wrap;gap:8px}.rt-k .btn[aria-pressed=true]{border-color:#0e6e8c;background:#e3f0f4;color:#0e3f4e}
.rt-two{display:grid;grid-template-columns:1fr 1fr;gap:12px}</style>
<h1>Rentals</h1>
<p class="muted small" id="rtIntro" style="margin:2px 2px 14px"></p>
<div class="card" id="rtPay"></div>
<div class="card" id="rtBooks"><h2>Bookings</h2><div id="rtBook" class="rt-x"><span class="muted small">Loading</span></div><div id="rtBMsg" class="msg hide" role="status"></div></div>
<div class="card" id="rtText"><h2>Text a guest about a return</h2><p class="small" style="margin:0">A reminder, a note when gear is late, or a thank you once it is back. It opens in your own texts, ready to send.</p>
  <div class="tr-acts"><button type="button" class="btn primary" id="rtTx">Write a text</button></div></div>
<h2 style="margin:18px 2px 8px">Your gear and items</h2>
<div class="card fl-list" id="rtGear"></div>
<div class="tr-acts" style="margin:0 0 18px"><button type="button" class="btn primary" id="rtAdd">Add gear</button><a class="btn ghost" href="#settings">Bring over from Square, a website or a file</a></div>
<div class="card" id="rtShare"><h2>Send guests straight to your rentals</h2>
  <div class="tr-qr"><img id="rtQr" alt="QR code of your rentals" width="150" height="150">
    <div><label class="f" for="rtLink" style="margin-top:0">Link</label><input id="rtLink" readonly>
      <div class="tr-acts"><button type="button" class="btn primary" data-copy="rtLink">Copy link</button><a class="btn ghost" id="rtDl">Download QR code</a><a class="btn ghost" id="rtOpen" target="_blank" rel="noopener">See it in the app</a></div>
    </div></div>
  <p class="hint">Guests who open the app from any of your links also see a Rent gear button on the map.</p></div>`;

  function run(p, tools) {
    const DEMO = window.OCEANSAFE_DEMO, PAY = DEMO && /[?&]pay=1/.test(location.search);
    // Paying in the app is open on Kauaʻi alone (SELLABLE_ISLANDS in index.html). Elsewhere guests call, so nothing here speaks of Square, codes or
    // bookings, and gear waits for a phone number. &pay=1 shows the demo the way it is on Kauaʻi.
    // PAY_OPEN is the same switch as in rentals.js. It is off, so a real account is never asked for Square and its guests call.
    const PAY_OPEN = false;
    const SELLS = (PAY_OPEN && p.island === 'kauai') || PAY;
    byId('rtIntro').textContent = SELLS ? 'Gear your guests can rent in the app. They pay on your own Square, and show a code when they pick up.' : 'Gear your guests see in the app, with your prices. They call you to reserve, and pay you as you always do.';
    if (!SELLS) byId('rtBooks').remove();
    const link = tools.SITE + '/?ref=' + p.slug + '&island=' + (tools.ISLAND[p.island] ? p.island : 'maui') + '&u=rentals&rentals=1' + (PAY ? '&pay=1' : '') + (p.demo_q || '');
    byId('rtLink').value = DEMO ? tools.SOON : link; byId('rtOpen').href = link; tools.code(link, 'rtQr', 'rtDl', p.slug + '-rentals-qr.png');

    // ---- getting paid ----
    const paid = DEMO || (p.square_merchant_id && !p.square_revoked_at);
    byId('rtPay').innerHTML = !SELLS
      ? `<h2>${p.phone ? 'Guests call ' + esc(p.phone) : 'First, your phone number'}</h2><p class="small" style="margin:0">${p.phone ? 'The app tells them what to say: which gear, how many and when. Nothing is reserved until you say yes.' : 'Guests call it to reserve. Until it is here they do not see your gear.'}</p><div class="tr-acts"><button type="button" class="btn ${p.phone ? 'ghost' : 'primary'}" id="rtTel">${p.phone ? 'Change number' : 'Add phone number'}</button></div>`
      : paid ? `<h2>Square</h2><p class="small" style="margin:0">${DEMO ? 'On a real account this says if your Square is connected.' : 'Connected. Rentals are paid straight into your account.'}</p>`
        : `<h2>Connect your Square</h2><p class="small" style="margin:0">Until then guests ${p.phone ? 'see your gear and are asked to call you' : 'do not see your gear, because there is no way to reserve it'}.</p><div class="tr-acts"><button type="button" class="btn primary" id="rtSq">Connect Square</button></div><div id="rtSqMsg" class="msg hide" role="status"></div>`;
    if (byId('rtTel')) byId('rtTel').onclick = () => tools.askPhone(p, () => { if (byId('rtPay')) tools.again(); });
    if (byId('rtSq')) byId('rtSq').onclick = async (e) => {
      e.target.disabled = true;
      try { const r = await fn('square-connect-start', { partner_id: p.id }); if (!r || !r.url) throw new Error(); location.href = r.url; }
      catch (_) { e.target.disabled = false; toast(byId('rtSqMsg'), 'err', 'Square could not be opened. Please try again.'); }
    };

    // ---- return texts ----
    // b is a booking, or nothing when the company picks the gear itself.
    function textReturn(b) {
      const names = [...new Set((b ? b.names : gear.map((x) => R.parse(x.title)).filter(Boolean).map((x) => x.name)).concat(b ? [] : ['rental gear']))], soon = b ? new Date(b.due) : R.at(R.today(1), 9);
      const wall = new Date(+soon - 36e6).toISOString(), from = p.name ? ' from ' + p.name : '', back = DEMO ? '[your link]' : tools.thanksLink(p);
      let kind = b ? b.kind : 'due';
      osFlow.sheet('Text a guest', `<div class="rt-k" role="group" aria-label="What the text is about">${[['due', 'Due soon'], ['late', 'Late'], ['back', 'It is back']].map(([k, t]) => `<button type="button" class="btn ghost" data-k="${k}">${t}</button>`).join('')}</div>
        <label class="f" for="txG">Gear</label><select id="txG">${names.map((n) => `<option>${esc(n)}</option>`).join('')}</select>
        <div class="rt-two" id="txDue"><div><label class="f" for="txD">Due back</label><input id="txD" type="date" value="${wall.slice(0, 10)}"></div><div><label class="f" for="txT">Time</label><input id="txT" type="time" value="${wall.slice(11, 16)}"></div></div>
        <label class="f" for="txN">Guest's cell phone</label><input id="txN" type="tel" inputmode="tel" autocomplete="off" maxlength="24" placeholder="(808) 555-0100">
        <label class="f" for="txM">Text</label><textarea id="txM" style="min-height:118px"></textarea>
        <p class="hint">It goes out from your phone, when you press send there. OceanSafe sends nothing and does not keep the number.</p><div id="txMsg" class="msg hide" role="status"></div>
        <div class="tr-acts"><a class="btn primary" id="txGo" href="#">Open in my texts</a><button type="button" class="btn ghost" id="txC">Copy text</button></div>`, (box) => {
        const $ = (id) => box.querySelector('#' + id);
        const write = () => {
          const t = new Date($('txD').value + 'T' + $('txT').value + ':00-10:00'), when = isNaN(t) ? 'the time we agreed' : R.say(t), g = $('txG').value === 'rental gear' ? 'rental gear' : `rental (${$('txG').value})`;
          box.querySelectorAll('[data-k]').forEach((x) => x.setAttribute('aria-pressed', x.dataset.k === kind)); $('txDue').style.display = kind === 'back' ? 'none' : '';
          $('txM').value = { due: `Aloha${from}! A reminder that your ${g} is due back by ${when}. Need more time? Just reply here.`,
            late: `Aloha${from}. Your ${g} was due back by ${when}. Could you reply and tell us when you will bring it back?`,
            back: `Mahalo${from}! Your ${g} is back with us. We would love to hear how it went: ${back}` }[kind];
        };
        box.querySelectorAll('[data-k]').forEach((x) => { x.onclick = () => {
          kind = x.dataset.k;
          if (kind === 'late' && new Date($('txD').value + 'T' + $('txT').value + ':00-10:00') > Date.now()) { const w = new Date(Date.now() - 396e5).toISOString(); $('txD').value = w.slice(0, 10); $('txT').value = w.slice(11, 13) + ':00'; }   // late is never in the future: the hour before this one
          write();
        }; }); ['txG', 'txD', 'txT'].forEach((id) => { $(id).onchange = write; }); write();
        $('txGo').onclick = (e) => {
          const n = $('txN').value.replace(/[^+\d]/g, '');
          if (n.replace(/\D/g, '').length < 10) { e.preventDefault(); return toast($('txMsg'), 'err', "Please give the guest's number with its area code."); }
          $('txGo').href = 'sms:' + n + '?&body=' + encodeURIComponent($('txM').value);
          toast($('txMsg'), 'ok', 'Your texts should open now. If nothing happens, this computer cannot text: copy the text and send it from your phone.');
        };
        $('txC').onclick = async () => { try { await navigator.clipboard.writeText($('txM').value); toast($('txMsg'), 'ok', 'Copied.'); } catch (_) { $('txM').select(); toast($('txMsg'), 'ok', 'The text is selected. Copy it from here.'); } };
      });
    }
    byId('rtTx').onclick = () => textReturn();

    // ---- bookings ----
    let books = [];
    const STATE = { paid: 'Not picked up', ready: 'Not picked up', collected: 'Out', returned: 'Returned', refunded: 'Refunded', disputed: 'Disputed' };
    function drawBooks() {
      byId('rtBook').innerHTML = !books.length ? '<span class="muted small">No bookings yet.</span>'
        : (DEMO ? '<p class="msg info">Sample bookings, made up to show the layout.</p>' : '') + '<table class="rt-t"><tr><th>Code</th><th>Gear</th><th>Pickup and return</th><th>Status</th><th></th></tr>' + books.map((o, i) => {
          const g = R.parse(((o.order_items || [])[0] || {}).title);   // the pickup time is not stored: it is the return less the length
          const late = o.status === 'collected' && new Date(o.rental_return_due) < Date.now(), next = { paid: 'collected', ready: 'collected', collected: 'returned' }[o.status];
          return `<tr><td><b>${esc(o.pickup_code || '')}</b></td><td>${(o.order_items || []).map((x) => esc((x.qty > 1 ? x.qty + ' x ' : '') + (x.title || 'Gear'))).join('<br>')}</td><td>${g ? 'Out ' + esc(R.say(new Date(o.rental_return_due) - g.hours * 36e5)) + '<br>' : ''}Back ${esc(R.say(o.rental_return_due))}</td>`
            + `<td><span class="badge ${late ? 'b-red' : { collected: 'b-amber', returned: 'b-green' }[o.status] || 'b-gray'}">${late ? 'Late' : STATE[o.status] || esc(o.status)}</span></td><td>${next ? `<button type="button" class="btn ghost" data-b="${i}" data-to="${next}">${next === 'returned' ? 'Returned' : 'Picked up'}</button>` : ''}${/^(collected|returned)$/.test(o.status) ? ` <button type="button" class="btn ghost" data-tx="${i}" data-kind="${o.status === 'returned' ? 'back' : late ? 'late' : 'due'}">Text guest</button>` : ''}</td></tr>`;
        }).join('') + '</table>';
      byId('rtBook').querySelectorAll('[data-tx]').forEach((b) => { b.onclick = () => { const o = books[b.dataset.tx]; textReturn({ names: (o.order_items || []).map((x) => (R.parse(x.title) || { name: x.title || 'gear' }).name), due: o.rental_return_due, kind: b.dataset.kind }); }; });
      byId('rtBook').querySelectorAll('[data-b]').forEach((b) => { b.onclick = async () => {
        const o = books[b.dataset.b]; b.disabled = true;
        if (!DEMO) {
          const { data, error } = await sb.from('orders').update({ status: b.dataset.to }).eq('id', o.id).select('id').then((r) => r, (e) => ({ error: e }));
          if (error || !data || !data.length) { b.disabled = false; return toast(byId('rtBMsg'), 'err', 'That did not save. Reload the page and try again.'); }
        }
        o.status = b.dataset.to; drawBooks();
      }; });
    }
    if (SELLS) (async () => {
      const h = (d) => new Date(new Date(Date.now() - 36e6 + d * 864e5).toISOString().slice(0, 10) + 'T09:00:00-10:00').toISOString(), one = (code, title, qty, due, status) => ({ id: code, pickup_code: code, rental_return_due: h(due), status, order_items: [{ title, qty }] });
      if (DEMO) books = [one('HONU', 'Snorkel set, 1 day', 2, 2, 'paid'), one('REEF', 'Stand up paddleboard, 1 day', 1, 1, 'collected'), one('PALM', 'Kayak, 1 day', 1, -1, 'collected'), one('TIDE', 'Beach chairs and umbrella, 1 day', 1, -2, 'returned')];
      else {
        const { data, error } = await sb.from('orders').select('id,status,pickup_code,rental_return_due,order_items(title,qty)').eq('partner_id', p.id).not('rental_return_due', 'is', null)
          .in('status', Object.keys(STATE)).order('rental_return_due', { ascending: false }).limit(100).then((r) => r, (e) => ({ error: e }));
        if (error) { byId('rtBook').innerHTML = '<span class="msg err">Your bookings could not be loaded. Please reload the page.</span>'; return; }
        books = data || [];
      }
      if (byId('rtBook')) drawBooks();
    })();

    // ---- gear ----
    let gear = [];
    async function load() {
      if (DEMO) gear = R.demo.get();
      else {
        const { data, error } = await sb.from('products').select('id,title,price_cents,active,image_url').eq('partner_id', p.id).eq('mode', 'storefront').order('created_at').then((r) => r, (e) => ({ error: e }));
        if (!byId('rtGear')) return;
        if (error) { byId('rtGear').innerHTML = '<div class="msg err" style="margin:12px">Your gear could not be loaded. Please reload the page.</div>'; return; }
        gear = data || [];
      }
      byId('rtGear').innerHTML = !gear.length ? '<p class="muted small" style="margin:0;padding:16px">Nothing yet.</p>'
        : gear.map((x, i) => { const g = R.parse(x.title) || { name: x.title, len: 'For sale' }; return `<button type="button" class="fl-row${x.active ? '' : ' dim'}" data-g="${i}"><span class="rt-pic">${R.pic(x)}</span><span>${esc(g.name)}<small>${esc(g.len)}${x.active ? '' : ', hidden from guests'}</small></span><b>${R.money(x.price_cents)}</b></button>`; }).join('');
      byId('rtGear').querySelectorAll('[data-g]').forEach((b) => { b.onclick = () => edit(gear[b.dataset.g]); });
    }
    const PRICE = 'type="number" min="1" max="5000" step="0.01" inputmode="decimal"';
    const cents = (v) => { const c = Math.round(parseFloat(v) * 100); return c >= 100 && c <= 500000 ? c : 0; }, BADP = 'Please give a price from 1 to 5000 dollars.';

    // A photo from a phone is several megabytes, so it is made small here. Returns null when the browser cannot read the file.
    async function small(file, side) {
      try {
        const b = await createImageBitmap(file), k = Math.min(1, side / Math.max(b.width, b.height)), c = document.createElement('canvas');
        c.width = Math.max(1, Math.round(b.width * k)); c.height = Math.max(1, Math.round(b.height * k));
        const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(b, 0, 0, c.width, c.height); return c;
      } catch (_) { return null; }
    }
    const BADF = 'That photo could not be read. Please try a JPG or PNG.';
    // The address of the photo. On the demo it is the photo itself, kept in this browser.
    async function photo(file) {
      const c = await small(file, DEMO ? 240 : 900); if (!c) throw new Error(BADF);
      if (DEMO) return c.toDataURL('image/jpeg', .8);
      return uploadToBucket('product-images', p.id, new File([await new Promise((r) => c.toBlob(r, 'image/jpeg', .85))], 'gear.jpg', { type: 'image/jpeg' }));
    }

    // to is what changes, null deletes. Returns what went wrong, or nothing.
    async function change(x, to) {
      if (DEMO) { try { R.demo.set(R.demo.get().filter((y) => to || y.id !== x.id).map((y) => (y.id === x.id ? { ...y, ...to } : y))); } catch (_) { return 'This browser has no room to keep that for the sample.'; } }
      else {
        const q = sb.from('products'), { data, error } = await (to ? q.update(to) : q.delete()).eq('id', x.id).select('id').then((r) => r, (e) => ({ error: e }));
        // An item somebody has rented stays in the records of that order, so it cannot be deleted.
        if (error || !data || !data.length) return error && error.code === '23503' ? 'This item has bookings, so it cannot be deleted. Hide it instead.' : 'That did not save. Reload the page and try again.';
      }
      load(); return '';
    }
    function edit(x) {
      osFlow.sheet(x.title, `<label class="f" for="gPrice" style="margin-top:0">Price in dollars</label><input id="gPrice" ${PRICE} value="${x.price_cents / 100}"><label class="f" for="gPhoto">${x.image_url ? 'Change the photo' : 'Your own photo'}</label><input id="gPhoto" type="file" accept="image/*"><div id="gMsg" class="msg hide" role="status"></div>
        <div class="tr-acts"><button type="button" class="btn primary" id="gSave">Save</button><button type="button" class="btn ghost" id="gHide">${x.active ? 'Hide from guests' : 'Show to guests'}</button><button type="button" class="btn danger" id="gDel">Delete</button></div>`, (box, close) => {
        const $ = (id) => box.querySelector('#' + id), say = (t) => toast($('gMsg'), 'err', t);
        const act = async (to) => { const all = box.querySelectorAll('.btn'); all.forEach((b) => { b.disabled = true; }); const err = await change(x, to); all.forEach((b) => { b.disabled = false; }); if (err) say(err); else close(); };
        $('gSave').onclick = async () => {
          const c = cents($('gPrice').value), f = $('gPhoto').files[0], to = { price_cents: c }; if (!c) return say(BADP);
          if (f) { $('gSave').disabled = true; try { to.image_url = await photo(f); } catch (e) { $('gSave').disabled = false; return say(e.message === BADF ? BADF : 'The photo did not save. Please try again.'); } }
          return act(to);
        };
        $('gHide').onclick = () => act({ active: !x.active });
        $('gDel').onclick = () => { if ($('gDel').dataset.sure) return act(null); $('gDel').dataset.sure = 1; $('gDel').textContent = 'Tap again to delete'; };
      });
    }
    byId('rtAdd').onclick = () => osFlow.sheet('Add gear', `<label class="f" for="rtName" style="margin-top:0">Name</label><input id="rtName" maxlength="60" placeholder="Snorkel set">
      <div class="rt-two"><div><label class="f" for="rtPrice">Price in dollars</label><input id="rtPrice" ${PRICE} placeholder="15"></div>
      <div><label class="f" for="rtLen">For how long</label><select id="rtLen"><option>2 hours</option><option>4 hours</option><option selected>1 day</option><option>2 days</option><option>3 days</option><option>1 week</option><option value="">For sale, not a rental</option></select></div></div>
      <label class="f" for="rtPhoto">Photo (optional)</label><input id="rtPhoto" type="file" accept="image/*">
      <p class="hint">Without a photo, snorkel sets, boards, kayaks and umbrellas get one of our drawings. For more than one length, add the same gear again.</p><div id="rtMsg" class="msg hide" role="status"></div>
      <div class="tr-acts"><button type="button" class="btn primary" id="rtSave">Add</button></div>`, (box, close) => {
      const $ = (id) => box.querySelector('#' + id), say = (t) => toast($('rtMsg'), 'err', t);
      $('rtSave').onclick = async () => {
        const name = $('rtName').value.trim().replace(/\s+/g, ' '), c = cents($('rtPrice').value), file = $('rtPhoto').files[0], btn = $('rtSave');
        if (!name) return say('Please give it a name.');
        if (!c) return say(BADP);
        const len = $('rtLen').value, was = R.parse(name);   // an item for sale must not read as a rental
        const row = { title: len ? name + ', ' + len : was ? `${was.name} (${was.len})` : name, price_cents: c, active: true };
        if (gear.some((x) => x.title.toLowerCase() === row.title.toLowerCase())) return say('You already have this one. Tap it in the list to change its price.');
        btn.disabled = true;
        try {
          if (file) row.image_url = await photo(file);
          if (DEMO) R.demo.set([...R.demo.get(), { ...row, id: 'demo-' + Date.now() }]);
          else {
            const { data, error } = await sb.from('products').insert({ ...row, partner_id: p.id, mode: 'storefront', source: 'manual', category: len ? 'rental' : null }).select('id');
            if (error || !data || !data.length) throw error || new Error();
          }
          close(); load();
        } catch (e) { say(e && e.message === BADF ? BADF : 'That did not save. Please try again.'); }
        btn.disabled = false;
      };
    });
    load();
  }
  return [HTML, run];
})();
