/* store-setup.js: Settings and the first time setup on the Store dashboard of a tour company (tour.html, a part of assets/store-tours.js).
 *
 * Settings: business info, how they take payments, and bringing over items and rentals. The setup asks for the same three, one after
 * the other, the first time somebody signs in, and again from Settings or from Needs attention on Home.
 *   Square   square-connect-start opens Square. square-connect-callback comes back to /portal/dashboard.html?square=..., app.js sends a tour
 *            company on to tour.html with that answer, and resume() goes on from there. catalog-sync brings its items in, hidden.
 *   Stripe   connect-onboard opens Stripe. An account made that way has no list of items, so those come from a file or a website.
 *   Clover   cannot be linked: Clover has to approve an app before a business can install it, and we have none. So it gets no button that
 *            does nothing, only the way through its export file.
 * A website is read by netlify/functions/store-import.mjs and a file by assets/store-import.js, as on the Products page of a shop.
 * An item is a rental when its title ends in its length (assets/rentals.js). Nothing shows to guests before somebody said what it is.
 */
window.osSetupPart = function (p, t) {
  'use strict';
  const R = window.osRentals, esc = t.esc, DEMO = !!window.OCEANSAFE_DEMO, KEY = (k) => 'os_tour_' + k + '_' + p.id;
  const wait = (ms) => new Promise((r) => setTimeout(r, ms)), n = (c, one, many) => c + ' ' + (c === 1 ? one : many || one + 's');
  const square = () => !!(p.square_merchant_id && !p.square_revoked_at), stripe = () => (p.stripe_charges_enabled ? 'on' : p.stripe_account_id ? 'half' : '');
  const paid = () => square() || stripe() === 'on';
  const css = document.createElement('style'); css.textContent = `
.su-two{display:grid;grid-template-columns:1fr 1fr;gap:0 14px}@media (max-width:560px){.su-two{grid-template-columns:1fr}.su-two>div+div .f{margin-top:12px!important}}
.su-row{display:flex;align-items:center;gap:12px;padding:13px 0;border-top:1px solid var(--hair)}.su-row:first-child{border-top:0;padding-top:2px}
.su-row>div{flex:1;min-width:0}.su-row b{display:block;font-size:14px;font-weight:600}.su-row small{display:block;margin-top:2px;font-size:12.5px;line-height:1.45;color:var(--mute)}
.su-row .btn{flex:none}.su-on{flex:none;padding:4px 10px;border-radius:999px;background:#e2f3e8;color:#17633a;font-size:12px;font-weight:600}
.su-row~[id=suIOut]{scroll-margin-top:64px}.su-list{max-height:330px;overflow:auto;margin-top:10px;border:1px solid var(--line);border-radius:10px}
.su-it{display:flex;align-items:center;gap:10px;padding:9px 12px;border-top:1px solid var(--hair)}.su-it:first-child{border-top:0}
.su-it>span{flex:1;min-width:0;font-weight:600;overflow-wrap:anywhere}.su-it small{display:block;font-weight:400;color:var(--mute)}
.su-it select{flex:none;width:156px!important;margin:0;padding-left:8px;padding-right:4px}
.su-steps{display:flex;gap:6px;margin:0 0 14px}.su-steps i{flex:1;height:4px;border-radius:2px;background:#dfe5ea}.su-steps i.on{background:var(--ocean)}
.su-lead{margin:0 0 12px;color:var(--mute)}.su-foot{display:flex;justify-content:space-between;gap:8px;margin-top:18px;padding-top:14px;border-top:1px solid var(--hair)}
.su-check{display:flex;align-items:center;gap:9px;min-height:44px;margin-top:8px;font-size:13px}.su-check input{width:18px!important;height:18px;min-height:0;flex:none;margin:0}`;
  document.head.appendChild(css);

  // ---- 1. business info ----
  function info(box, label, done) {
    box.innerHTML = `<div class="su-two"><div><label class="f" for="suName" style="margin-top:0">Business name</label><input id="suName" maxlength="80" autocomplete="organization"></div>
      <div><label class="f" for="suPhone" style="margin-top:0">Phone guests call</label><input id="suPhone" type="tel" maxlength="40" autocomplete="tel" placeholder="(808) 555-0100"></div></div>
      <label class="f" for="suAddr">Where guests check in</label><input id="suAddr" maxlength="200" autocomplete="street-address" placeholder="Street, town">
      <div class="su-two"><div><label class="f" for="suWeb">Website</label><input id="suWeb" maxlength="200" inputmode="url" autocomplete="url" autocapitalize="off" spellcheck="false" placeholder="yourcompany.com"></div>
      <div><label class="f" for="suIsl">Island</label><select id="suIsl">${Object.entries(t.ISLAND).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select></div></div>
      <p class="hint" id="suIslH" hidden>Your guide and new codes open on the new island. Codes you have printed keep the old one, so print those again.</p>
      <div id="suMsg" class="msg hide" role="status"></div><div class="tr-acts"><button type="button" class="btn primary" id="suSave">${label}</button></div>`;
    const $ = (id) => box.querySelector('#' + id), was = p.island;
    $('suName').value = p.name || ''; $('suPhone').value = p.phone || ''; $('suAddr').value = p.address || ''; $('suWeb').value = (p.website || '').replace(/^https?:\/\//, '').replace(/\/$/, ''); $('suIsl').value = t.ISLAND[p.island] ? p.island : 'maui';
    $('suIsl').onchange = () => { $('suIslH').hidden = $('suIsl').value === was; };
    $('suSave').onclick = async () => {
      const say = (x) => toast($('suMsg'), 'err', x), v = { name: $('suName').value.trim().replace(/\s+/g, ' '), phone: $('suPhone').value.trim(), address: $('suAddr').value.trim() || null, website: null, island: $('suIsl').value };
      const d = v.phone.replace(/\D/g, '').length, web = $('suWeb').value.trim();
      if (!v.name) return say('Please give your business name.');
      if (d < 10 || d > 15) return say('Please give the whole phone number, with its area code.');
      if (web) { let u = null; try { u = new URL(/^https?:\/\//i.test(web) ? web : 'https://' + web); } catch (_) { /* stays null */ } if (!u || !/\.[a-z]{2,}$/i.test(u.hostname) || u.username) return say('That does not look like a website. Try it like yourcompany.com.'); v.website = u.href; }
      $('suSave').disabled = true; const err = await t.saveRow(p, v); $('suSave').disabled = false;
      if (err) return say(err);
      const name = document.getElementById('shopName'); if (name) name.textContent = p.name;
      toast($('suMsg'), 'ok', DEMO ? 'Changed on this sample only. On a real account this is saved.' : 'Saved.'); done();
    };
  }

  // ---- 2. payments ----
  // from: 'setup' or 'settings', so that the way back from Square or Stripe ends where it began.
  async function leave(btn, call, from, msg, who) {
    btn.disabled = true;
    if (DEMO) { await wait(400); if (who === 'Square') { p.square_merchant_id = 'demo'; p.square_revoked_at = null; } else p.stripe_charges_enabled = true; return true; }
    try {
      const r = await fn(call, { partner_id: p.id });
      if (!r || !/^https:\/\//.test(r.url || '')) throw new Error();
      try { sessionStorage.setItem(KEY('back'), from + ':' + who); } catch (_) { /* it then ends on Settings */ }
      location.href = r.url;
    } catch (_) { btn.disabled = false; toast(msg, 'err', who + ' could not be opened. Please try again, or write to aloha@oceansafety.app and we will help.'); }
    return false;
  }
  function pay(box, from, changed, toItems) {
    const row = (name, text, right) => `<div class="su-row"><div><b>${name}</b><small>${text}</small></div>${right}</div>`, on = '<span class="su-on">Connected</span>', go = (id, x, first) => `<button type="button" class="btn ${first ? 'primary' : 'ghost'}" id="${id}">${x}</button>`;
    box.innerHTML = row('Square', square() ? 'Your items, rentals and prices can come over with one tap.' : 'Sign in to your own Square. Your items, rentals and prices then come over with one tap.', square() ? on : go('suSq', 'Connect', true))
      + row('Stripe', stripe() === 'half' ? 'Started, not finished. Stripe still needs a few details from you.' : 'Opens Stripe to set up payouts to your bank. Your items come over from your website or a file.', stripe() === 'on' ? on : go('suSt', stripe() ? 'Finish' : 'Connect'))
      + row('Clover', 'Clover has to approve us before we can link to it, so that is not ready. Your items can come over now, with its export file.', go('suCl', 'Use a file'))
      + `<p class="hint" style="margin-top:12px">Money always goes to your own account, never to us. Connecting does not switch on paying in the app: guests call you to reserve until we open that with you.</p>${DEMO ? '<p class="hint">On this sample nothing is opened or connected for real.</p>' : ''}<div id="suPMsg" class="msg hide" role="status"></div>`;
    const $ = (id) => box.querySelector('#' + id), say = $('suPMsg');
    const act = (id, call, who) => { if ($(id)) $(id).onclick = async (e) => { if (await leave(e.target, call, from, say, who)) { pay(box, from, changed, toItems); changed(); } }; };
    act('suSq', 'square-connect-start', 'Square'); act('suSt', 'connect-onboard', 'Stripe'); $('suCl').onclick = toItems;
  }

  // ---- 3. items and rentals ----
  // What an item of another system is here. "Surfboard (half day)" is a rental for 4 hours, and a tour that lasts 2 hours is no rental.
  const UNIT = { h: 'hour', d: 'day', w: 'week' };
  function guess(title) {
    const s = title.replace(/\s+/g, ' ').trim();
    const ways = [[/\bhalf[ -]?day\b/i, () => '4 hours'], [/\b(\d{1,2})[ -]?(hours?|hrs?|days?|weeks?|wks?)\b/i, (m) => { const u = UNIT[m[2][0].toLowerCase()]; return +m[1] ? `${+m[1]} ${u}${+m[1] === 1 ? '' : 's'}` : ''; }],
      [/\b(full[ -]?day|all[ -]?day|per day|a day|daily|day rate)\b/i, () => '1 day'], [/\b(per week|a week|weekly)\b/i, () => '1 week'], [/\b(per hour|an hour|hourly)\b/i, () => '1 hour']];
    for (const [re, len] of ways) {
      const m = re.exec(s), l = m && len(m); if (!l) continue;
      const name = (s.slice(0, m.index) + ' ' + s.slice(m.index + m[0].length)).replace(/\(\s*\)|\[\s*\]/g, ' ').replace(/\s+/g, ' ').replace(/\s+([,)])/g, '$1').replace(/^[\s,:;|/\u2013\u2014-]+|[\s,:;|/\u2013\u2014-]+$/g, '');
      if (name) return { name, len: /\b(tour|trip|cruise|charter|sail|flight|lesson|class|dive|parasail\w*|excursion|adventure)s?\b/i.test(name) && !/\brent/i.test(name) ? '' : l };
    }
    return { name: s, len: '' };
  }
  // The title we keep. An item for sale must not read as a rental, so a length at its end goes in brackets.
  const titled = (name, kind) => { const s = name.replace(/\s*[\u2013\u2014]\s*/g, ', ').slice(0, 120).trim(); if (kind !== 'sale') return s + ', ' + kind; const g = R.parse(s); return g ? `${g.name} (${g.len})` : s; };
  const low = (s) => String(s).toLowerCase().replace(/\s+/g, ' ').trim();
  const rows = async (cols) => { const { data, error } = await sb.from('products').select(cols).eq('partner_id', p.id).eq('mode', 'storefront').order('created_at').then((r) => r, (e) => ({ error: e })); if (error) throw new Error('Your items could not be read. Please try again.'); return data || []; };

  // Square owns the names of its items, and a second run writes them again. So a length that was chosen here is put back after it.
  async function fromSquare() {
    const had = (await rows('id,title,active,square_variation_id')).filter((x) => x.square_variation_id), was = new Map(had.map((x) => [x.id, x]));
    await fn('catalog-sync', { partner_id: p.id });
    const now = await rows('id,title,price_cents,active,image_url,square_variation_id'), by = new Map(now.map((x) => [x.id, x])); let lost = 0;
    for (const o of had) {
      const x = by.get(o.id); if (!x || x.title === o.title || !(R.parse(o.title) || titled(x.title, 'sale') === o.title)) continue;
      const { data, error } = await sb.from('products').update({ title: o.title }).eq('id', o.id).select('id').then((r) => r, (e) => ({ error: e }));
      if (error || !data || !data.length) lost++; else x.title = o.title;
    }
    return { list: now.filter((x) => x.square_variation_id && !x.active && (!was.has(x.id) || (!was.get(x.id).active && !R.parse(x.title)))).map((x) => ({ id: x.id, title: x.title, price_cents: x.price_cents })), lost };
  }
  const SAMPLE = [['Snorkel set, half day', 1200], ['Boogie board, 1 day', 1000], ['Stand up paddleboard, full day', 5500], ['Reef safe sunscreen, 3 oz', 1900], ['Parasail, 800 ft', 11000]].map(([title, price_cents], i) => ({ title, price_cents, demo: i }));
  const WHY = { address: 'That does not look like a website. Try it like yourcompany.com.', password: 'That store has its password page on, so nobody can read it. Turn that off for a minute, or use a file.', unknown: 'We could open that website, but found no Shopify or WooCommerce store on it. A file works from any system.',
    slow: 'That website took too long to answer. Try again in a minute, or use a file.', too_big: 'That store sent more than we can read in one go. Use a file.', 'sign in': 'Your sign in has run out. Reload this page and sign in again.' };
  const post = async (body) => { const s = await currentSession(); return fetch('/api/store-import', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + ((s && s.access_token) || '') }, body: JSON.stringify(body) }); };
  const ask = async (body) => { const r = await (await post(body)).json().catch(() => ({})); if (!r.ok) throw new Error(WHY[r.reason] || 'We could not open that website just now. Check the address, or use a file.'); return r; };

  // Something new only: what is here already stays as it is, prices too.
  async function fresh(items) {
    const S = window.OSStoreImport, out = S.plan(items, []), have = DEMO ? R.demo.get() : await rows('title'), seen = new Set();
    for (const x of have) { const g = R.parse(x.title); seen.add(low(x.title)); if (g) seen.add(low(g.name)); }
    const list = [], L = out.left; let here = 0;
    for (const a of out.add) { const g = guess(a.title); if (seen.has(low(a.title)) || (g.len ? seen.has(low(titled(g.name, g.len))) : seen.has(low(g.name)))) here++; else list.push({ title: a.title, price_cents: a.price_cents, photo: a.photo, out: a.stock === 0 }); }
    return { list, note: [here && n(here, 'item is', 'items are') + ' here already and stay as they are.', L.noprice.length && n(L.noprice.length, 'item has', 'items have') + ' no fixed price from $0.50 to $5,000, so they stay out.', L.held.length && 'Deposits and gift cards stay out.'].filter(Boolean).join(' ') };
  }

  function items(box, done) {
    box.innerHTML = `<div class="su-row"><div><b>From Square</b><small>${square() ? 'Names, prices and photos. You choose what guests see.' : 'Connect Square first, and this is one tap.'}</small></div><button type="button" class="btn ${square() ? 'primary' : 'ghost'}" id="suISq">${square() ? 'Bring over' : 'Connect'}</button></div>
      <div class="su-row" style="display:block"><b>From your website</b><small>If it runs on Shopify or WooCommerce.</small><form id="suIWeb" class="tr-acts" style="flex-wrap:nowrap"><input id="suIUrl" aria-label="Address of your online store" placeholder="yourcompany.com" inputmode="url" autocapitalize="off" spellcheck="false" style="flex:1;min-width:0"><button class="btn ghost" id="suIGo">Find items</button></form></div>
      <div class="su-row" style="display:block"><b>From a file</b><small>For Clover, Stripe, Etsy or your own spreadsheet. Save it as CSV, with a name and a price for each item. In Clover: Items, Item list, the three dots, Export, then save the Items tab as CSV.</small><input id="suIFile" type="file" accept=".csv,.tsv,.txt,text/csv" aria-label="CSV file" style="margin-top:8px"></div>
      <div id="suIMsg" class="msg hide" role="status"></div><div id="suIOut"></div>`;
    const $ = (id) => box.querySelector('#' + id), msg = (k, x) => toast($('suIMsg'), k, x), out = $('suIOut');
    const run = async (btn, work) => { btn.disabled = true; out.innerHTML = ''; try { await work(); } catch (e) { if ($('suIMsg')) msg('err', e.message || 'That did not work. Please try again.'); } btn.disabled = false; };
    $('suISq').onclick = (e) => {
      if (!square()) return leave(e.target, 'square-connect-start', box.closest('dialog') ? 'setup' : 'settings', $('suIMsg'), 'Square').then((x) => { if (x) items(box, done); });
      return run(e.target, async () => {
        msg('info', 'Reading your Square.'); if (DEMO) { await wait(500); return choose(SAMPLE, ''); }
        let r; try { r = await fromSquare(); } catch (_) { throw new Error('Square did not answer as expected, so some items may be missing. Please try again, or use a file.'); }
        return choose(r.list, r.lost ? 'The length of ' + n(r.lost, 'rental') + ' could not be put back. Bring your items over once more.' : '', 'Nothing new in your Square. Prices of what is here are up to date.');
      });
    };
    $('suIWeb').onsubmit = (e) => { e.preventDefault(); run($('suIGo'), async () => {
      if (DEMO) { await wait(500); return choose(SAMPLE, ''); }
      const url = $('suIUrl').value.trim(); if (!url) throw new Error(WHY.address);
      msg('info', 'Looking at your website.'); const s = await ask({ do: 'find', store: url }), found = [];
      if (s.currency && s.currency !== 'USD') throw new Error('That store sells in ' + s.currency + ', and prices here are in US dollars. Nothing was brought over.');
      for (let page = 1, more = true; more && page <= 20; page++) { const r = await ask({ do: 'page', platform: s.platform, host: s.host, page }); found.push(...r.items); more = r.more; }
      const r = await fresh(found); return choose(r.list, r.note, 'We found nothing new there.');
    }); };
    $('suIFile').onchange = (e) => { const f = e.target.files[0]; if (!f) return; run(e.target, async () => {
      if (/\.(xlsx?|numbers|ods)$/i.test(f.name)) throw new Error('That is a spreadsheet. Open it, go to the tab with your items, save it as CSV and choose that file.');
      if (f.size > 20e6) throw new Error('That file is over 20 MB. Export your items only.');
      await read(await f.text());
    }); };
    async function read(text, pick) {
      const r = window.OSStoreImport.fromCsv(text, pick);
      if (!r.need) { const x = await fresh(r.items); return choose(x.list, x.note, 'We found nothing new in that file.'); }
      if (!r.need.length) throw new Error('We found no items in that file.');
      msg('info', 'Which columns hold the name and the price?');
      const sel = (id, l) => `<div><label class="f" for="${id}">${l}</label><select id="${id}">${r.need.map((c, i) => `<option value="${i}">${esc(c || 'Column ' + (i + 1))}</option>`).join('')}</select></div>`;
      out.innerHTML = `<div class="su-two">${sel('suCN', 'Name')}${sel('suCP', 'Price')}</div><div class="tr-acts"><button type="button" class="btn primary" id="suCGo">Use these</button></div>`;
      $('suCGo').onclick = (ev) => { const at = { title: +$('suCN').value, price: +$('suCP').value }; run(ev.target, () => read(text, at)); };
    }

    // The one list for every way in. Nothing is shown to guests, and nothing new is saved, before the button at its end.
    function choose(list, note, none) {
      if (!$('suIMsg')) return;
      if (!list.length) return msg(note ? 'info' : 'ok', [none || 'Nothing new.', note].filter(Boolean).join(' '));
      $('suIMsg').className = 'msg hide';
      const g = list.map((x) => guess(x.title)), pics = list.some((x) => x.photo), LEN = ['1 hour', '2 hours', '4 hours', '1 day', '2 days', '3 days', '1 week'];
      const opts = (v) => `<option value="">Leave out</option><option value="sale">For sale</option>` + (v && !LEN.includes(v) ? [v, ...LEN] : LEN).map((l) => `<option value="${l}"${l === v ? ' selected' : ''}>Rental, ${l}</option>`).join('');
      out.innerHTML = `<div style="margin-top:16px"><b>${n(list.length, 'item')} found. What is each one?</b><p class="hint" style="margin:4px 0 0">${esc(note ? note + ' ' : '')}Leave your tours out: guests book those with you. ${list.length > 60 ? 'Guests see the first 60.' : ''}</p>
        <label class="f" for="suAll">Set every item to</label><select id="suAll"><option value="-">Choose one by one</option>${opts('')}</select>
        <div class="su-list">${list.map((x, i) => `<div class="su-it"><span>${esc(x.title)}<small>${R.money(x.price_cents)}${x.out ? ', sold out' : ''}</small></span><select data-i="${i}" aria-label="What ${esc(x.title)} is">${opts(x.out ? '' : g[i].len)}</select></div>`).join('')}</div>
        ${pics ? '<label class="su-check"><input type="checkbox" id="suPics">These photos are mine, bring them too</label>' : ''}
        <div class="tr-acts"><button type="button" class="btn primary" id="suShow"></button></div></div>`;
      const sels = [...out.querySelectorAll('[data-i]')], btn = $('suShow'), count = () => { const c = sels.filter((s) => s.value).length; btn.disabled = !c; btn.textContent = c ? `Show ${n(c, 'item')} to guests` : 'Nothing chosen yet'; };
      sels.forEach((s) => { s.onchange = () => { $('suAll').value = '-'; count(); }; }); $('suAll').onchange = (e) => { if (e.target.value !== '-') sels.forEach((s) => { s.value = e.target.value; }); count(); }; count(); out.scrollIntoView({ block: 'start' });
      btn.onclick = async () => {
        const take = sels.filter((s) => s.value).map((s) => { const x = list[s.dataset.i], kind = s.value; return { ...x, title: titled(kind === 'sale' ? x.title : g[s.dataset.i].name, kind), kind }; }), seen = new Set();
        const twice = take.find((x) => seen.has(low(x.title)) || !seen.add(low(x.title)));
        if (twice) return msg('err', `Two items would both be called "${twice.title}". Leave one out, or give them different lengths.`);
        const photos = pics && $('suPics').checked; btn.disabled = true; out.querySelectorAll('select').forEach((s) => { s.disabled = true; });
        try { await keep(take, photos); } catch (e) { msg('err', e.message); out.innerHTML = ''; }
      };
    }
    async function keep(take, photos) {
      let made = 0;
      if (DEMO) R.demo.set([...R.demo.get().filter((x) => !take.some((y) => low(y.title) === low(x.title))), ...take.map((x, i) => ({ id: 'demo-in-' + Date.now() + i, title: x.title, price_cents: x.price_cents, active: true }))]);
      else {
        const stop = () => new Error(`${made ? n(made, 'item') + ' came over, then it stopped.' : 'That did not save.'} Please bring them over once more: nothing doubles.`), pics = [];
        for (const x of take.filter((y) => y.id)) { const { data, error } = await sb.from('products').update({ title: x.title, active: true }).eq('id', x.id).select('id').then((r) => r, (e) => ({ error: e })); if (error || !data || !data.length) throw stop(); made++; }
        const add = take.filter((y) => !y.id);
        for (let i = 0; i < add.length; i += 50) {
          const part = add.slice(i, i + 50), { data, error } = await sb.from('products').insert(part.map((x) => ({ partner_id: p.id, title: x.title, price_cents: x.price_cents, mode: 'storefront', source: 'manual', category: x.kind === 'sale' ? null : 'rental', active: true }))).select('id,title').then((r) => r, (e) => ({ error: e }));
          if (error || !data || !data.length) throw stop(); made += part.length;
          if (photos) for (const d of data) { const x = part.find((y) => y.title === d.title); if (x && x.photo) pics.push([d.id, x.photo]); }
        }
        let at = 0, missed = 0; const all = pics.length;
        await Promise.all([0, 1, 2, 3].map(async () => { for (let x; (x = pics.shift());) {
          try { const r = await post({ do: 'photo', url: x[1] }); if (!r.ok) throw 0; const b = await r.blob(), ext = { 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif' }[b.type] || 'jpg';
            const url = await uploadToBucket('product-images', p.id, new File([b], `in${Math.random().toString(36).slice(2, 9)}.${ext}`, { type: b.type })), { error } = await sb.from('products').update({ image_url: url }).eq('id', x[0]); if (error) throw 0; } catch (_) { missed++; }
          if ($('suIMsg')) msg('info', `Copying photos, ${++at} of ${all}. Please keep this page open.`);
        } }));
        if (missed && $('suIMsg')) { out.innerHTML = ''; msg('info', `${n(take.length, 'item')} came over. ${n(missed, 'photo')} could not be copied: add them on the Rentals tab.`); return done(take.length); }
      }
      if (!$('suIMsg')) return;
      out.innerHTML = ''; msg('ok', `${n(take.length, 'item is', 'items are')} in your guide now. Change or hide them on the Rentals tab.`); done(take.length);
    }
  }

  // ---- the setup ----
  const seen = () => t.flag.get(KEY('setup')), finished = () => t.flag.get(KEY('setup_done'));
  const mark = (k) => t.flag.set(KEY(k));
  function wizard(step, notice) {
    mark('setup');
    osFlow.sheet('Set up your Dashboard', '<div id="suW"></div>', (box, close) => {
      const w = box.querySelector('#suW'); let some = 0;
      const show = (k, note) => {
        const S = [['Your business', 'Guests see this on your pages and call this number.'], ['How do you take payments?', 'Pick what you use today. You can change it in Settings.'], ['Bring over your items and rentals', 'So you do not type them in again. You can also add them by hand later.'], ['You are set', '']][k];
        w.innerHTML = `<div class="su-steps" role="img" aria-label="Step ${Math.min(k + 1, 3)} of 3">${[0, 1, 2].map((i) => `<i class="${i <= k ? 'on' : ''}"></i>`).join('')}</div><h3 style="margin:0 0 4px;font-size:17px">${S[0]}</h3>${S[1] ? `<p class="su-lead">${S[1]}</p>` : ''}${note ? `<div class="msg ${note[0]}" role="status">${esc(note[1])}</div>` : ''}<div id="suBody"></div><div class="su-foot">${k ? '<button type="button" class="btn ghost" id="suBack">Back</button>' : '<span></span>'}${k < 3 ? `<button type="button" class="btn ghost" id="suNext">${k === 1 && paid() ? 'Next' : k === 1 ? 'None of these, skip' : 'Skip for now'}</button>` : ''}</div>`;
        const body = w.querySelector('#suBody'), next = w.querySelector('#suNext'); if (k) w.querySelector('#suBack').onclick = () => show(k - 1); if (next) next.onclick = () => show(k + 1); box.scrollTop = 0;
        if (k === 0) info(body, 'Save and go on', () => show(1));
        if (k === 1) pay(body, 'setup', () => show(2, ['ok', DEMO ? 'Connected on this sample only.' : 'Connected.']), () => show(2));
        if (k === 2) items(body, (c) => { some += c; next.textContent = 'Finish'; next.className = 'btn primary'; });
        if (k === 3) {
          mark('setup_done');
          body.innerHTML = `<div class="su-row"><div><b>${esc(p.name || 'Your business')}</b><small>${esc(p.phone || 'No phone number yet')}</small></div></div><div class="su-row"><div><b>Payments</b><small>${square() ? 'Square connected' : stripe() === 'on' ? 'Stripe connected' : 'Nothing connected. Guests call you to reserve.'}</small></div></div><div class="su-row"><div><b>Items and rentals</b><small>${some ? n(some, 'item') + ' brought over' : 'Add them any time on the Rentals tab.'}</small></div></div><div class="tr-acts"><button type="button" class="btn primary" id="suEnd">Go to your Dashboard</button></div>`;
          w.querySelector('#suEnd').onclick = close;
        }
      };
      show(step || 0, notice);
      new MutationObserver((_, o) => { if (!box.isConnected) { o.disconnect(); t.again(); } }).observe(document.body, { childList: true });   // the page behind shows what changed
    });
  }

  // ---- the Settings tab ----
  const HTML = `<h1>Settings</h1><p class="muted small" style="margin:2px 2px 14px">Your business, how you take payments, and bringing over what you already sell or rent.</p>
<div class="card" id="suInfo"><h2>Business info</h2><div></div></div>
<div class="card" id="suLogo"><h2>Logo</h2><p class="muted small" style="margin:0">Shown on your guest pages and on this Dashboard. PNG or JPG, under 2 MB.</p><input id="suLFile" type="file" accept="image/png,image/jpeg" aria-label="Your logo" style="margin-top:10px"><div id="suLMsg" class="msg hide" role="status"></div></div>
<div class="card" id="suPay"><h2>Payments</h2><div></div></div>
<div class="card" id="suItems"><h2>Bring over items and rentals</h2><div></div></div>
<div class="card"><h2>Setup</h2><p class="muted small" style="margin:0">The same steps one after the other, as on your first day.</p><div class="tr-acts"><button type="button" class="btn ghost" id="suAgain">Run the setup again</button></div></div>`;
  let said = null;
  function settings() {
    const at = (id) => document.querySelector('#' + id + '>div:last-child'), draw = () => { if (at('suPay')) { pay(at('suPay'), 'settings', draw, () => document.getElementById('suItems').scrollIntoView({ behavior: 'smooth' })); items(at('suItems'), () => {}); } };
    info(at('suInfo'), 'Save', () => {}); draw();
    if (said) { toast(document.querySelector('#suPay #suPMsg'), ...said); document.getElementById('suPay').scrollIntoView(); said = null; }
    document.getElementById('suAgain').onclick = () => wizard(0);
    const file = document.getElementById('suLFile'), lm = document.getElementById('suLMsg');
    if (!DEMO && !p.dashboard_token) document.getElementById('suLogo').remove();   // the upload goes by the company's own key
    else file.onchange = async () => {
      const f = file.files[0]; if (!f) return;
      if (!/^image\/(png|jpeg)$/.test(f.type) || f.size > 2 * 1024 * 1024) return toast(lm, 'err', 'Please choose a PNG or JPG under 2 MB.');
      file.disabled = true; toast(lm, 'info', 'Saving');
      try {
        const dataUrl = await new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = no; r.readAsDataURL(f); });
        if (DEMO) p.logo_url = dataUrl;
        else { const r = await fetch(CFG.FUNCTIONS_BASE + '/partner-logo', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ token: p.dashboard_token, action: 'set', dataUrl }) }), j = await r.json().catch(() => ({})); if (!r.ok || !j.logo_url) throw 0; p.logo_url = j.logo_url; }
        t.logo(); toast(lm, 'ok', DEMO ? 'Shown on this sample only.' : 'Saved.');
      } catch (_) { toast(lm, 'err', 'The logo did not save. Please try again.'); }
      file.disabled = false;
    };
  }

  // Back from Square or Stripe, or the first time here. Runs once, after the page is drawn.
  function start() {
    const q = new URLSearchParams(location.search), sq = q.get('square'); let back = ''; try { back = sessionStorage.getItem(KEY('back')) || ''; sessionStorage.removeItem(KEY('back')); } catch (_) { /* Settings then */ }
    const from = back.split(':')[0], st = q.get('stripe') || (!sq && /:Stripe$/.test(back) ? 'back' : '');   // Stripe may bring nothing in the address
    if (sq || st) {
      ['square', 'stripe'].forEach((k) => q.delete(k)); history.replaceState(null, '', location.pathname + (q.toString() ? '?' + q : '') + location.hash);
      const show = () => {
        const good = sq ? square() && sq === 'connected' : stripe() === 'on', note = [good ? 'ok' : 'err', good ? (sq ? 'Square' : 'Stripe') + ' is connected.' : sq === 'denied' ? 'Square was not connected, because the request was turned down there.' : sq === 'expired' ? 'That took longer than 15 minutes, so Square was not connected. Please try again.' : sq ? 'Square was not connected. Please try again.' : 'Stripe is not finished yet. Go on there, or come back to it later.'];
        if (from === 'setup') return wizard(good ? 2 : 1, note);
        said = note; if (location.hash === '#settings') t.again(); else location.hash = 'settings';
      };
      // Stripe tells our server a moment later, so ask it once what it says now.
      if (st && !DEMO && stripe() !== 'on') return fn('connect-status', { partner_id: p.id }).then((r) => { if (r && r.connected) p.stripe_charges_enabled = true; }).catch(() => {}).then(show);
      return show();
    }
    if (q.get('setup') === '1') return wizard(0);
    if (DEMO || EMBED || seen() || paid()) return;
    wizard(0);
  }
  return { settings: [HTML, settings], start, wizard, todo: () => !finished() && !paid(), guess, titled };
};
