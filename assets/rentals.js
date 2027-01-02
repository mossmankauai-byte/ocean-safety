/* rentals.js: rent gear from a tour company, in the app.
 *
 * index.html loads this file for a guest who came in on the link of a tour company (partners.segment = 'tours') and calls
 * osRentals.app(row). The company adds its gear on the Rentals tab of its Store dashboard (assets/store-rentals.js), which
 * reads the same rules from here.
 *
 * A rental is a product whose title ends in its length: "Snorkel set, 1 day". The length gives the hour it is due back. The guest
 * pays on the company's own Square through create-square-checkout, which has taken rental_return_due since migration 0015, and
 * shows the pickup code at both ends. OceanSafe holds no money, no deposit and no phone number (CONCIERGE-RENTAL-PLAY.md).
 */
window.osRentals = (function () {
  const API = 'https://arndnljtmjfsnzcpcuen.supabase.co', KEY = 'sb_publishable_riEPrtz2STeoz0vq4HKIdA_3Tu8a3Um';   // the public key, as in p.html
  const HOURS = { hour: 1, day: 24, week: 168 }, DEMO_SLUG = 'your-tours', DEMO_KEY = 'os_demo_rentals_v1';
  const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const money = (c) => '$' + (c / 100).toFixed(c % 100 ? 2 : 0);
  // "Snorkel set, 3 days" is { name: 'Snorkel set', len: '3 days', hours: 72 }. Any other title is something for sale.
  const parse = (title) => { const m = /^(.+), (\d{1,2}) (hour|day|week)s?$/.exec(title || ''); return m && +m[2] ? { name: m[1], len: m[2] + ' ' + m[3] + (m[2] === '1' ? '' : 's'), hours: m[2] * HOURS[m[3]] } : null; };
  // A piece of gear without a photo of its own has our drawing of it, where there is one that fits its name.
  const DRAWN = [[/scuba|dive tank/i, 'pin-scuba'], [/snorkel|mask|fins/i, 'int-snorkel'], [/kayak|canoe/i, 'pin-kayak'], [/boogie|body ?board/i, ''], [/surf|paddle ?board|\bsup\b/i, 'pin-surf'], [/umbrella|beach chair|shade/i, 'tab-beaches'], [/stroller/i, 'pin-stroller'], [/tent|camping/i, 'pin-camping']];
  const pic = (x) => {
    if (/^(https:\/\/|data:image\/)/.test(x.image_url || '')) return `<img src="${esc(x.image_url)}" alt="">`;
    const d = DRAWN.find((r) => r[0].test(x.title));
    return d && d[1] ? `<img class="dr" src="/icons/drawn/${d[1]}.webp" alt="">` : `<i aria-hidden="true">${esc((x.title || ' ')[0])}</i>`;
  };
  // Hawaiʻi is UTC-10 all year.
  const at = (day, hour) => new Date(day + 'T' + String(hour).padStart(2, '0') + ':00:00-10:00');
  const say = (t) => new Date(t).toLocaleString('en-US', { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: 'Pacific/Honolulu' });
  const today = (plus) => new Date(Date.now() - 36e6 + (plus || 0) * 864e5).toISOString().slice(0, 10);

  const DEMO = [['Snorkel set, 1 day', 1500], ['Snorkel set, 1 week', 4500], ['Stand up paddleboard, 1 day', 5500], ['Kayak, 1 day', 6500], ['Beach chairs and umbrella, 1 day', 3000]]
    .map(([title, price_cents], i) => ({ id: 'demo-' + i, title, price_cents, active: true }));
  // What is changed on the demo dashboard stays in this browser, so the demo app beside it shows it.
  const demo = { get() { try { const d = JSON.parse(localStorage.getItem(DEMO_KEY)); return Array.isArray(d) ? d : DEMO; } catch (_) { return DEMO; } }, set(l) { localStorage.setItem(DEMO_KEY, JSON.stringify(l)); } };

  const rpc = (name, slug) => fetch(API + '/rest/v1/rpc/' + name, { method: 'POST', headers: { 'Content-Type': 'application/json', apikey: KEY }, body: JSON.stringify({ p_slug: slug }) }).then((r) => { if (!r.ok) throw new Error(r.status); return r.json(); });

  const CSS = `
#rentChip{position:absolute;left:12px;bottom:148px;z-index:545;display:flex;align-items:center;gap:7px;min-height:44px;padding:0 14px 0 11px;border:1px solid rgba(15,76,92,.15);border-radius:13px;background:rgba(253,242,214,.96);color:#0b485b;font:700 13px/1.2 "DM Sans",sans-serif;box-shadow:0 4px 12px rgba(0,0,0,.14);cursor:pointer}
#promoChip~#rentChip{bottom:200px}
.rn h2{font:600 23px/1.2 Fraunces,Georgia,serif;color:#0b485b;margin:2px 0 4px}
.rn p{font-size:13.5px;line-height:1.5;color:#4b5a5e;margin:0}
.rn-it{display:flex;align-items:center;gap:12px;width:100%;margin-top:10px;padding:10px 12px;border:1px solid #e3dcc6;border-radius:13px;background:#fff;color:#16211f;font:inherit;text-align:left;cursor:pointer}
.rn-it img,.rn-it i{flex:none;width:52px;height:52px;border-radius:10px;object-fit:cover;background:#e8f1f3;display:grid;place-items:center;color:#0b485b;font:600 21px Fraunces,Georgia,serif}
/* a drawing */.rn-it img.dr{object-fit:contain;padding:5px;box-sizing:border-box;background:#fdf2d6}
.rn-it span{flex:1;min-width:0;font-size:15px;font-weight:700}
.rn-it small{display:block;font-size:12.5px;font-weight:500;color:#5b686b}
.rn-it b{font-size:15.5px;color:#0b485b}
.rn-f{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin:14px 0}
.rn-f label{font-size:12.5px;font-weight:700;color:#33424d}
.rn-f input,.rn-f select{display:block;width:100%;min-height:46px;margin-top:4px;padding:0 10px;border:1.5px solid #dcd6c3;border-radius:10px;background:#fff;color:#16211f;font:500 16px "DM Sans",sans-serif;box-sizing:border-box}
.rn-due{padding:11px 13px;border-radius:11px;background:#fdf2d6;color:#3d3209;font-size:14px;line-height:1.5}
.rn .rn-go{display:flex;align-items:center;justify-content:center;width:100%;min-height:50px;margin:14px 0 10px;border:0;border-radius:12px;background:#0b485b;color:#fff;font:700 16px "DM Sans",sans-serif;text-decoration:none;cursor:pointer}
.rn .rn-go:disabled{opacity:.55}
.rn-back{min-height:44px;padding:0;border:0;background:none;color:#0b485b;font:700 14px "DM Sans",sans-serif;cursor:pointer}
.rn-msg{min-height:20px;margin:2px 0 10px;font-size:13.5px;color:#8a2f1d}
.rn :focus-visible,#rentChip:focus-visible{outline:3px solid #e2a332;outline-offset:2px}`;

  // p is the company's row from get_partner_page.
  async function app(p) {
    if (window.OS_PAGE || window.OS_WIDGET || document.getElementById('rentChip')) return;
    if (p.island && p.island !== ((window.ACTIVE && ACTIVE.slug) || 'kauai')) return;
    const isDemo = p.slug === DEMO_SLUG, $ = (id) => document.getElementById(id);
    let list;
    try { list = isDemo ? demo.get().filter((x) => x.active) : await rpc('get_partner_products', p.slug); } catch (_) { return; }
    list = (list || []).map((x) => ({ ...x, ...parse(x.title) })).filter((x) => x.price_cents > 0);
    const rent = list.filter((x) => x.hours), sale = list.filter((x) => !x.hours).map((x) => ({ ...x, name: x.title })); list = [...rent, ...sale];
    if (!list.length) return;
    // Paying in the app is for the islands we sell on (SELLABLE_ISLANDS in index.html). Elsewhere, and for a company without Square, a guest calls.
    // With neither there is no way to reserve, so there is no button either. &pay=1 shows the demo the way it is on Kauaʻi.
    // PAY_OPEN is the one switch for paying in the app on a real account. It is off: every guest calls the company. The sample keeps &pay=1, where nothing is charged.
    const PAY_OPEN = false;
    const canPay = isDemo ? /[?&]pay=1/.test(location.search) : PAY_OPEN && p.can_buy && typeof _islandSellable === 'function' && _islandSellable();
    const tel = String(p.phone || '').replace(/[^+\d]/g, '');
    if (!canPay && !tel) return;
    const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
    const count = (name, x) => { try { window.posthog && posthog.capture(name, { item: x ? x.title : '' }); } catch (_) {} };
    const paint = (html) => { $('sc').style.display = ''; $('sc').innerHTML = '<div class="rn" id="rn">' + html + '</div>'; $('sc').scrollTop = 0; $('sheet').classList.add('on'); $('overlay').classList.add('on'); };

    function shelf() {
      paint(`<h2>${rent.length ? 'Rent gear' : 'Shop'} from ${esc(p.name)}</h2><p>${canPay ? 'Pay here, then show your code when you pick up.' : 'Pick what you need, then call ' + esc(p.name) + ' to reserve it.'}</p>`
        + list.map((x, i) => `${i === rent.length && i ? '<h2 style="margin-top:20px;font-size:19px">For sale</h2>' : ''}<button type="button" class="rn-it" data-i="${i}">${pic(x)}<span>${esc(x.name)}${x.len ? `<small>${esc(x.len)}</small>` : ''}</span><b>${money(x.price_cents)}</b></button>`).join('')
        + `<p style="margin-top:14px">${isDemo ? 'This is a sample. The gear and the prices are made up.' : (rent.length ? 'Rented by ' : 'Sold by ') + esc(p.name) + ', not by OceanSafe.'}</p>`);
      $('rn').querySelectorAll('[data-i]').forEach((b) => { b.onclick = () => one(list[b.dataset.i]); });
      count('rentals_open');
    }

    const ring = (x) => { if ($('rnTel')) $('rnTel').onclick = (e) => {
      if (isDemo) { e.preventDefault(); $('rnMsg').textContent = 'This is a sample, so nobody is called. On a real account this dials the company.'; return; }
      count('rental_call', x);
    }; };
    // Something for sale has no day and no way back, and is never paid here: the guest calls.
    function buy(x) {
      paint(`<button type="button" class="rn-back">Back</button><h2>${esc(x.name)}</h2><p>${money(x.price_cents)}</p>`
        + (tel ? `<div class="rn-due" style="margin-top:12px;background:#e8f1f3;color:#16211f">Ask if they have it before you go. The price is set by ${esc(p.name)}.</div><a class="rn-go" id="rnTel" ${isDemo ? 'href="#"' : `href="tel:${tel}"`}>Call ${esc(p.phone)}</a>` : `<p style="margin-top:12px">Ask for it at ${esc(p.name)}.</p>`) + '<div class="rn-msg" id="rnMsg" role="status"></div>');
      $('rn').querySelector('.rn-back').onclick = shelf; ring(x); count('rental_view', x);
    }

    function one(x) {
      if (!x.hours) return buy(x);
      // No gear for the water goes out under an alert that keeps people away from the shore (nwsHalt in index.html).
      const halt = typeof nwsHalt === 'function' && nwsHalt();
      paint(`<button type="button" class="rn-back">All rentals</button><h2>${esc(x.name)}</h2><p>${money(x.price_cents)} for ${esc(x.len)}</p>`
        + `<div class="rn-f"><label>How many<select id="rnQ">${[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => `<option>${n}</option>`).join('')}</select></label>`
        + `<label>Pickup time<select id="rnT">${[7, 8, 9, 10, 11, 12, 13, 14, 15, 16].map((h) => `<option value="${h}"${h === 9 ? ' selected' : ''}>${h % 12 || 12} ${h < 12 ? 'AM' : 'PM'}</option>`).join('')}</select></label>`
        + `<label style="grid-column:1/-1">Pickup day<input type="date" id="rnD" min="${today()}" max="${today(30)}" value="${today(1)}"></label></div>`
        + `<div class="rn-due" id="rnDue" aria-live="polite"></div>`
        + (halt ? `<p style="margin-top:14px"><b>${esc(halt.ev || 'A weather alert')} in force.</b> Gear can be rented again once it is over.</p>`
          : canPay ? '<button type="button" class="rn-go" id="rnGo"></button>'
            : `<div class="rn-due" style="margin-top:10px;background:#e8f1f3;color:#16211f"><b>Nothing is reserved until you call.</b> Say: <span id="rnSay"></span></div><a class="rn-go" id="rnTel" ${isDemo ? 'href="#"' : `href="tel:${tel}"`}>Call ${esc(p.phone)}</a>`)
        + `<div class="rn-msg" id="rnMsg" role="status"></div><p>Going in the water? Check your beach on the map first, on the day. Sizes, deposits and late returns are up to ${esc(p.name)}.</p>`);
      $('rn').querySelector('.rn-back').onclick = shelf;
      let due = null;
      const sum = () => {
        const d = $('rnD').value, from = d ? at(d, $('rnT').value) : null, good = from && from > Date.now() && d <= today(30);
        due = good ? new Date(+from + x.hours * 36e5) : null;
        $('rnDue').innerHTML = good ? `Pick up <b>${say(from)}</b><br>Bring back by <b>${say(due)}</b>` : 'Pick a time later than now, within the next 30 days.';
        if ($('rnSay')) $('rnSay').textContent = good ? `${$('rnQ').value} x ${x.name} for ${x.len}, picked up ${say(from)}` : 'which gear, how many and when';
        if ($('rnGo')) { $('rnGo').textContent = `Pay ${money(x.price_cents * $('rnQ').value)}`; $('rnGo').disabled = !good; }
      };
      ['rnQ', 'rnT', 'rnD'].forEach((id) => $(id).addEventListener('change', sum)); sum();
      count('rental_view', x);
      ring(x);
      if ($('rnGo')) $('rnGo').onclick = async () => {
        const go = $('rnGo'), msg = (t) => { if ($('rnMsg')) $('rnMsg').textContent = t; };
        sum(); if (!due) return;
        count('rental_pay', x);
        if (isDemo) return msg('This is the demo, so nothing is charged.');
        go.disabled = true; go.textContent = 'Opening checkout';
        try {
          const r = await fetch(API + '/functions/v1/create-square-checkout', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + KEY },
            body: JSON.stringify({ slug: p.slug, items: [{ product_id: x.id, qty: +$('rnQ').value }], fulfillment: 'pickup', rental_return_due: due.toISOString() }) });
          const o = await r.json().catch(() => ({}));
          if (!r.ok || !/^https:\/\//.test(o.checkout_url || '')) throw new Error(typeof o.error === 'string' ? o.error : '');
          location.href = o.checkout_url;
        } catch (e) { if ($('rnGo') === go) { sum(); msg((e.message && !/fetch/i.test(e.message) ? 'Not booked: ' + e.message + '.' : 'Checkout did not open. Nothing was charged.') + ' Please try again.'); } }
      };
    }

    const chip = document.createElement('button');
    chip.id = 'rentChip'; chip.type = 'button';
    chip.innerHTML = '<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 10h12v3a3 3 0 0 1-3 3h-.8a2.4 2.4 0 0 1-4.4 0H6a3 3 0 0 1-3-3z"/><path d="M15 12h2.5A2.5 2.5 0 0 0 20 9.5V4"/><path d="M20 4h1.5"/></svg>' + (rent.length ? 'Rent gear' : 'Shop');
    chip.onclick = shelf;
    ($('promoChip') || $('subtabs')).insertAdjacentElement('afterend', chip);
    if (new URLSearchParams(location.search).get('rentals') === '1') shelf();
  }

  return { app, parse, pic, money, say, at, today, esc, demo, DEMO_SLUG };
})();
