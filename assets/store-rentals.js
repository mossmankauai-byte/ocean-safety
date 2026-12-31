/* store-rentals.js: the Rentals tab of a tour company's Store dashboard (tour.html, a part of assets/store-tours.js).
 *
 * Gear: rows of the products table whose title ends in the length ("Snorkel set, 1 day"), so it needs no new column.
 * Bookings: orders with rental_return_due (migration 0015), with the pickup code, and picked up and returned at one tap.
 * The guest's side and the rules both share are in assets/rentals.js.
 */
window.osRentalsPart = (function () {
  const R = window.osRentals, esc = R.esc, byId = (id) => document.getElementById(id);
  const HTML = `
<style>.rt-t{width:100%;border-collapse:collapse;font-size:13.5px}.rt-t th{text-align:left;font-size:11px;color:var(--mute);padding:6px 8px 6px 0}.rt-t td{border-top:1px solid var(--line);padding:9px 8px 9px 0;vertical-align:middle}
.rt-t .btn{padding:7px 11px;font-size:12.5px;min-height:38px}.rt-x{overflow-x:auto}.rt-off td:first-child{opacity:.5}.rt-add{display:grid;grid-template-columns:2fr 1fr 1fr;gap:12px}@media (max-width:640px){.rt-add{grid-template-columns:1fr 1fr}.rt-add>:first-child{grid-column:1/-1}}</style>
<h1>Rentals</h1>
<p class="muted small" style="margin:2px 2px 14px">Gear your guests can rent in the app. They pay on your own Square, and show a code when they pick up.</p>
<div class="card" id="rtPay"></div>
<div class="card"><h2>Bookings</h2><div id="rtBook" class="rt-x"><span class="muted small">Loading</span></div><div id="rtBMsg" class="msg hide" role="status"></div></div>
<div class="card"><h2>Your gear</h2><div id="rtGear" class="rt-x"><span class="muted small">Loading</span></div>
  <h2 style="margin:22px 0 0">Add gear</h2>
  <div class="rt-add"><div><label class="f" for="rtName">Name</label><input id="rtName" maxlength="60" placeholder="Snorkel set"></div>
    <div><label class="f" for="rtPrice">Price in dollars</label><input id="rtPrice" type="number" min="1" max="5000" step="0.01" inputmode="decimal" placeholder="15"></div>
    <div><label class="f" for="rtLen">For how long</label><select id="rtLen"><option>2 hours</option><option>4 hours</option><option selected>1 day</option><option>2 days</option><option>3 days</option><option>1 week</option></select></div></div>
  <label class="f" for="rtPhoto">Photo (optional)</label><input id="rtPhoto" type="file" accept="image/*">
  <p class="hint">For more than one length, add the same gear again. Deposits stay in your own Square.</p>
  <div class="tr-acts"><button type="button" class="btn primary" id="rtAdd">Add</button></div><div id="rtMsg" class="msg hide" role="status"></div>
</div>
<div class="card"><h2>Send guests straight to your rentals</h2>
  <div class="tr-qr"><img id="rtQr" alt="QR code of your rentals" width="150" height="150">
    <div><label class="f" for="rtLink" style="margin-top:0">Link</label><input id="rtLink" readonly>
      <div class="tr-acts"><button type="button" class="btn primary" data-copy="rtLink">Copy link</button><a class="btn ghost" id="rtDl">Download QR code</a><a class="btn ghost" id="rtOpen" target="_blank" rel="noopener">See it in the app</a></div>
    </div></div>
  <p class="hint">Guests who open the app from any of your links also see a Rent gear button on the map.</p></div>`;

  function run(p, tools) {
    const DEMO = window.OCEANSAFE_DEMO, KAUAI = p.island === 'kauai';
    const link = tools.SITE + '/?ref=' + p.slug + '&island=' + (tools.ISLAND[p.island] ? p.island : 'maui') + '&u=rentals&rentals=1';
    byId('rtLink').value = link; byId('rtOpen').href = link; tools.code(link, 'rtQr', 'rtDl', p.slug + '-rentals-qr.png');

    // ---- getting paid ----
    const paid = DEMO || (p.square_merchant_id && !p.square_revoked_at);
    byId('rtPay').innerHTML = paid
      ? `<h2>Square</h2><p class="small" style="margin:0">${DEMO ? 'On a real account this says if your Square is connected.' : KAUAI ? 'Connected. Rentals are paid straight into your account.' : 'Connected. Paying in the app is not open on your island yet, so guests are asked to call you.'}</p>`
      : `<h2>Connect your Square</h2><p class="small" style="margin:0">Until then guests see your gear and are asked to call you.</p><div class="tr-acts"><button type="button" class="btn primary" id="rtSq">Connect Square</button></div><div id="rtSqMsg" class="msg hide" role="status"></div>`;
    if (byId('rtSq')) byId('rtSq').onclick = async (e) => {
      e.target.disabled = true;
      try { const r = await fn('square-connect-start', { partner_id: p.id }); if (!r || !r.url) throw new Error(); location.href = r.url; }
      catch (_) { e.target.disabled = false; toast(byId('rtSqMsg'), 'err', 'Square could not be opened. Please try again.'); }
    };

    // ---- bookings ----
    let books = [];
    const STATE = { paid: 'Not picked up', ready: 'Not picked up', collected: 'Out', returned: 'Returned', refunded: 'Refunded', disputed: 'Disputed' };
    function drawBooks() {
      byId('rtBook').innerHTML = !books.length ? '<span class="muted small">No bookings yet.</span>'
        : (DEMO ? '<p class="msg info">Sample bookings, made up to show the layout.</p>' : '') + '<table class="rt-t"><tr><th>Code</th><th>Gear</th><th>Due back</th><th>Status</th><th></th></tr>' + books.map((o, i) => {
          const late = o.status === 'collected' && new Date(o.rental_return_due) < Date.now(), next = { paid: 'collected', ready: 'collected', collected: 'returned' }[o.status];
          return `<tr><td><b>${esc(o.pickup_code || '')}</b></td><td>${(o.order_items || []).map((x) => esc((x.qty > 1 ? x.qty + ' x ' : '') + (x.title || 'Gear'))).join('<br>')}</td><td>${esc(R.say(o.rental_return_due))}</td>`
            + `<td><span class="badge ${late ? 'b-red' : { collected: 'b-amber', returned: 'b-green' }[o.status] || 'b-gray'}">${late ? 'Late' : STATE[o.status] || esc(o.status)}</span></td><td>${next ? `<button type="button" class="btn ghost" data-b="${i}" data-to="${next}">${next === 'returned' ? 'Returned' : 'Picked up'}</button>` : ''}</td></tr>`;
        }).join('') + '</table>';
      byId('rtBook').querySelectorAll('[data-b]').forEach((b) => { b.onclick = async () => {
        const o = books[b.dataset.b]; b.disabled = true;
        if (!DEMO) {
          const { data, error } = await sb.from('orders').update({ status: b.dataset.to }).eq('id', o.id).select('id').then((r) => r, (e) => ({ error: e }));
          if (error || !data || !data.length) { b.disabled = false; return toast(byId('rtBMsg'), 'err', 'That did not save. Reload the page and try again.'); }
        }
        o.status = b.dataset.to; drawBooks();
      }; });
    }
    (async () => {
      const h = (d) => new Date(new Date(Date.now() - 36e6 + d * 864e5).toISOString().slice(0, 10) + 'T09:00:00-10:00').toISOString(), one = (code, title, qty, due, status) => ({ id: code, pickup_code: code, rental_return_due: h(due), status, order_items: [{ title, qty }] });
      if (DEMO) books = [one('HONU', 'Snorkel set, 1 day', 2, 2, 'paid'), one('REEF', 'Stand up paddleboard, 1 day', 1, 1, 'collected'), one('PALM', 'Boogie board, 1 day', 1, -1, 'collected'), one('TIDE', 'Beach chairs and umbrella, 1 day', 1, -2, 'returned')];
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
    const msg = (k, t) => toast(byId('rtMsg'), k, t);
    async function load() {
      if (DEMO) gear = R.demo.get();
      else {
        const { data, error } = await sb.from('products').select('id,title,price_cents,active,image_url').eq('partner_id', p.id).eq('mode', 'storefront').order('created_at').then((r) => r, (e) => ({ error: e }));
        if (!byId('rtGear')) return;
        if (error) { byId('rtGear').innerHTML = '<span class="msg err">Your gear could not be loaded. Please reload the page.</span>'; return; }
        gear = (data || []).filter((x) => R.parse(x.title));
      }
      byId('rtGear').innerHTML = !gear.length ? '<span class="muted small">Nothing yet. Add your first item below.</span>'
        : '<table class="rt-t"><tr><th>Gear</th><th>For</th><th>Price</th><th></th></tr>' + gear.map((x, i) => { const g = R.parse(x.title); return `<tr class="${x.active ? '' : 'rt-off'}"><td><b>${esc(g.name)}</b></td><td>${esc(g.len)}</td><td>${R.money(x.price_cents)}</td><td style="text-align:right;white-space:nowrap"><button type="button" class="btn ghost" data-h="${i}">${x.active ? 'Hide' : 'Show'}</button> <button type="button" class="btn danger" data-d="${i}">Delete</button></td></tr>`; }).join('') + '</table>';
      byId('rtGear').querySelectorAll('[data-h]').forEach((b) => { b.onclick = () => change(gear[b.dataset.h], { active: !gear[b.dataset.h].active }); });
      byId('rtGear').querySelectorAll('[data-d]').forEach((b) => { b.onclick = () => { const x = gear[b.dataset.d]; if (confirm('Delete ' + x.title + '?')) change(x, null); }; });
    }
    // to is what changes, null deletes.
    async function change(x, to) {
      if (DEMO) R.demo.set(R.demo.get().filter((y) => to || y.id !== x.id).map((y) => (y.id === x.id ? { ...y, ...to } : y)));
      else {
        const q = sb.from('products'), { data, error } = await (to ? q.update(to) : q.delete()).eq('id', x.id).select('id').then((r) => r, (e) => ({ error: e }));
        // An item somebody has rented stays in the records of that order, so it cannot be deleted.
        if (error || !data || !data.length) return msg('err', error && error.code === '23503' ? 'This item has bookings, so it cannot be deleted. Hide it instead.' : 'That did not save. Reload the page and try again.');
      }
      load();
    }
    byId('rtAdd').onclick = async () => {
      const name = byId('rtName').value.trim().replace(/\s+/g, ' '), cents = Math.round(parseFloat(byId('rtPrice').value) * 100), file = byId('rtPhoto').files[0], btn = byId('rtAdd');
      if (!name) return msg('err', 'Please give it a name.');
      if (!(cents >= 100 && cents <= 500000)) return msg('err', 'Please give a price from 1 to 5000 dollars.');
      const row = { title: name + ', ' + byId('rtLen').value, price_cents: cents, active: true };
      if (gear.some((x) => x.title.toLowerCase() === row.title.toLowerCase())) return msg('err', 'You already have this gear for this long. Delete it first to change its price.');
      btn.disabled = true;
      try {
        if (DEMO) R.demo.set([...R.demo.get(), { ...row, id: 'demo-' + Date.now() }]);
        else {
          if (file) row.image_url = await uploadToBucket('product-images', p.id, file);
          const { data, error } = await sb.from('products').insert({ ...row, partner_id: p.id, mode: 'storefront', source: 'manual', category: 'rental' }).select('id');
          if (error || !data || !data.length) throw error || new Error();
        }
        byId('rtName').value = byId('rtPrice').value = byId('rtPhoto').value = '';
        msg('ok', DEMO ? 'Added in this browser only, because this is the demo. Open See it in the app below.' : 'Added. Guests see it from now on.');
        load();
      } catch (_) { msg('err', 'That did not save. Please try again.'); }
      btn.disabled = false;
    };
    load();
  }
  return [HTML, run];
})();
