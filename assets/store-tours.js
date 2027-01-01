/* store-tours.js: the Store dashboard of a tour company (partners.segment = 'tours').
 *
 * One page, tour.html, in portal-shop/ (what signed in partners use), portal/ and portal-demo/ (opened by /tourdemo).
 * All three load this file. Its parts (Rentals is assets/store-rentals.js, how it looks is assets/store-flow.js):
 *   Home             three things to set up, each in a window, the map with the company's name on it, and the code to show a guest
 *   After the tour   one QR code to /thanks/<slug>, the review links and the thank you words, with the guest's phone beside them
 *   Before the tour  one link to the guide on things to do, with an email and a text for the company's own booking system
 *   Monthly report   /api/tour-report: totals only, no row under 10 people
 * app.js sends a tour company here from every other page of the store, so a shop never meets any of this.
 * OceanSafe sends nothing to guests. The company's booking system does.
 */
(function () {
  // On a pull request preview the codes open that preview, so a phone can try them before anything is live.
  const SITE = /^deploy-preview-\d+--ocean-safety\.netlify\.app$/.test(location.hostname) ? location.origin : 'https://oceansafety.app';
  const ISLAND = { kauai: 'Kauaʻi', maui: 'Maui', oahu: 'Oʻahu', hawaii: 'Hawaiʻi Island' };
  // The same two rules stand in thanks.html and in migration 0039, which is the one that counts.
  const OK = {
    google: /^https:\/\/(g\.page\/|maps\.app\.goo\.gl\/|search\.google\.com\/local\/|maps\.google\.com\/|(www\.)?google\.com\/maps[\/?])[^\s"'<>\\]+$/,
    tripadvisor: /^https:\/\/(www\.)?tripadvisor\.com\/[^\s"'<>\\]+$/,
  };
  const BAD = {
    google: 'That is not a Google review link. It should start with https://g.page/ or https://www.google.com/maps/',
    tripadvisor: 'That is not a Tripadvisor link. It should start with https://www.tripadvisor.com/',
  };
  // The sample (/tourdemo) goes to companies for a look, with their name on it. Every tab says so, and no working link of it stands in a
  // field or a message: pasted into a booking system it would send real guests to a page that counts nothing.
  const DEMO = !!window.OCEANSAFE_DEMO, SOON = 'Your link comes with your account';
  const NOTE = '<p class="msg info" id="trSample" style="margin:0 0 14px"><b>This is a sample.</b> The phone number, gear, prices and report numbers are made up, and nothing you change reaches a real account. The codes are for a look only, so please do not print or send them.</p>';
  const thanksLink = (p) => SITE + '/thanks/' + p.slug + (p.demo_q ? '?island=' + p.island + p.demo_q : '');
  const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const byId = (id) => document.getElementById(id);

  const CSS = `
.tr-grid{display:grid;grid-template-columns:minmax(0,1fr) 300px;gap:16px;align-items:start}
.tr-qr{display:flex;gap:16px;align-items:center;flex-wrap:wrap}
.tr-qr img{width:150px;height:150px;border:1px solid var(--line);border-radius:10px;background:#fff}
.tr-qr>div{flex:1;min-width:210px}
.tr-acts{display:flex;gap:8px;flex-wrap:wrap;margin-top:10px}
.tr-phone{position:sticky;top:70px}
.tr-phone iframe{display:block;width:300px;max-width:100%;height:600px;margin:8px auto 0;border:8px solid #16211f;border-radius:30px;background:#0b485b}
.tr-err{color:var(--red);font-size:12px;min-height:16px;margin-top:3px}
.tr-nums{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:12px;margin:12px 0}
.tr-row{display:grid;grid-template-columns:1fr 90px 34px;gap:10px;align-items:center;font-size:13px;padding:4px 0}
.tr-row i{display:block;height:8px;border-radius:4px;background:var(--gold)}
.tr-row b{text-align:right}
textarea.tr-tall{min-height:270px}
/* Home: the map stands beside the lists, and between them on a phone. */
.tr-home{display:grid;grid-template-columns:minmax(0,1fr) 340px;grid-template-rows:auto 1fr;column-gap:24px}
.tr-home>*{align-self:start}
.tr-map{grid-column:2;grid-row:1/3}
.tr-map h2{margin:0 2px 10px}
/* The app is made for a phone, so it is drawn at a phone's size and shown smaller. */
.tr-mapbox{--z:.8;height:560px;overflow:hidden;border:1px solid var(--line);border-radius:10px;background:#dfeaee}
.tr-mapbox iframe{display:block;width:calc(100% / var(--z));height:calc(100% / var(--z));border:0;transform:scale(var(--z));transform-origin:0 0}
.tr-map .btn{width:100%;margin-top:10px}
@media (max-width:820px){.tr-home{grid-template-columns:minmax(0,1fr);grid-template-rows:none}.tr-map{grid-column:1;grid-row:auto;margin-bottom:16px}.tr-grid{grid-template-columns:minmax(0,1fr)}.tr-phone{position:static}}
.tr-acts .btn[aria-disabled]{opacity:.5;cursor:default}`;

  const HOME = `
<h1>Home</h1>
<p class="muted small" id="hIsl" style="margin:2px 2px 14px"></p>
<div class="tr-home"><div id="hSetup"></div>
<div class="tr-map"><h2 id="hMapT">Your map</h2><div class="tr-mapbox"><iframe id="hMap" title="The map your guests see, with your name on it" loading="lazy"></iframe></div><a class="btn ghost" id="hMapO" target="_blank" rel="noopener">Open it full size</a></div>
<div class="card fl-list" id="hRows"></div></div>`;

  const TICK = '<i aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg></i>';
  const row = (id, title, sub, o) => `<button type="button" class="fl-row${o && o.done ? ' ok' : ''}" id="${id}">${o && 'done' in o ? TICK : ''}<span>${title}<small>${sub}</small></span></button>`;
  const flag = { get(k) { try { return localStorage.getItem(k) === '1'; } catch (_) { return false; } }, set(k) { try { localStorage.setItem(k, '1'); } catch (_) {} } };

  // Saves to the company's own row. Returns what went wrong, or nothing.
  async function saveRow(p, v) {
    if (window.OCEANSAFE_DEMO) { Object.assign(p, v); return ''; }
    const { data, error } = await sb.from('partners').update(v).eq('id', p.id).select('id').then((r) => r, (e) => ({ error: e }));
    // No row back means the update matched nothing. That is a failure, not a save.
    if (error || !data || !data.length) return error && error.code === '23514' ? 'One of the links was not accepted. Nothing was saved.' : 'That did not save. Reload the page and try again.';
    Object.assign(p, v); return '';
  }
  // One field on a sheet. check(value) returns what is wrong with it, or nothing.
  function ask(p, o, done) {
    osFlow.sheet(o.title, `<p class="muted small" style="margin:0">${o.text}</p><label class="f" for="askV">${o.label}</label><input id="askV" ${o.attr}><div id="askM" class="msg hide" role="status"></div><div class="tr-acts"><button type="button" class="btn primary" id="askS">Save</button></div>`, (box, close) => {
      const inp = box.querySelector('#askV'), btn = box.querySelector('#askS'), msg = box.querySelector('#askM');
      inp.value = p[o.col] || '';
      inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') btn.click(); });
      btn.onclick = async () => {
        const v = inp.value.trim(), bad = o.check(v); if (bad) return toast(msg, 'err', bad);
        btn.disabled = true; const err = await saveRow(p, { [o.col]: v }); btn.disabled = false;
        if (err) return toast(msg, 'err', err);
        close(); done();
      };
    });
  }
  const askPhone = (p, done) => ask(p, { col: 'phone', title: 'Your phone number', text: 'Guests call it to reserve gear. It is shown on your guest pages.', label: 'Phone number', attr: 'type="tel" autocomplete="tel" maxlength="40" placeholder="(808) 555-0100"',
    check: (v) => { const n = v.replace(/\D/g, '').length; return n < 10 || n > 15 ? 'Please give the whole number, with its area code.' : ''; } }, done);
  const askGoogle = (p, done) => ask(p, { col: 'review_google', title: 'Google review link', text: 'In your Google Business Profile choose Read reviews, then Get more reviews, and copy the link.', label: 'Link', attr: 'type="url" autocomplete="off" maxlength="500" placeholder="https://g.page/r/..."',
    check: (v) => (OK.google.test(v) ? '' : BAD.google) }, done);

  function home(p) {
    const isl = ISLAND[p.island], root = byId('tour'), here = () => byId('hSetup') && home(p), sent = 'os_tour_sent_' + p.id;
    byId('hIsl').textContent = isl ? 'Your guests see the map of ' + isl + '. If that is the wrong island, tell OceanSafe before you print a code.' : 'Your island is not set. Tell OceanSafe before you print a code.';
    const steps = [
      { id: 'sPhone', done: !!p.phone, title: 'Add your phone number', sub: p.phone ? esc(p.phone) : 'So guests can call you to reserve gear', go: () => askPhone(p, here) },
      { id: 'sGoogle', done: !!p.review_google, title: 'Add your Google review link', sub: p.review_google ? 'Guests get it after the tour' : 'The button on your thank you page', go: () => askGoogle(p, here) },
      { id: 'sSend', done: flag.get(sent), title: 'Put the message in your booking system', sub: 'Every new booking gets your guide', go: () => { location.hash = 'before'; } },
    ];
    const n = steps.filter((s) => s.done).length, all = n === steps.length;
    byId('hSetup').innerHTML = (all ? '' : `<h2 style="margin:0 2px">Set up, ${n} of ${steps.length} done</h2><div class="fl-prog"><i style="width:${n / steps.length * 100}%"></i></div>`)
      + '<div class="card fl-list">' + steps.map((s) => row(s.id, s.title, s.sub, s)).join('') + '</div>';
    steps.forEach((s) => { byId(s.id).onclick = s.go; });
    // The app itself, on the company's own link. desk=1: a look from in here is not counted as a guest (index.html).
    const map = '/?ref=' + p.slug + '&island=' + (isl ? p.island : 'maui') + (p.demo_q || '');
    byId('hMapO').href = map; if (!byId('hMap').getAttribute('src')) byId('hMap').src = map + '&desk=1';
    // An app on the home screen of an iPhone keeps a sign in of its own.
    const prompt = typeof osDeferredInstall !== 'undefined' && osDeferredInstall, ios = typeof osIOS === 'function' && osIOS(), can = (prompt || ios) && !(typeof osStandalone === 'function' && osStandalone());
    byId('hRows').innerHTML = row('gShow', 'Show your code to a guest', 'Large, for the boat or the check in table') + row('gGear', 'Rental gear', 'Optional: snorkel sets, boards, chairs')
      + (can ? row('gApp', 'Put this page on your phone', 'It opens like an app') : '');
    byId('gShow').onclick = () => osFlow.sheet('After the tour', '<img id="shQr" alt="QR code of your thank you page" style="display:block;width:min(100%,340px);margin:0 auto"><p class="muted small" style="text-align:center;margin:0">Guests scan it with their camera.</p>', () => code(thanksLink(p), 'shQr'));
    byId('gGear').onclick = () => { location.hash = 'rentals'; };
    if (byId('gApp')) byId('gApp').onclick = async () => {
      if (prompt) { try { await prompt.prompt(); } catch (_) {} osDeferredInstall = null; return here(); }
      osFlow.sheet('Put this page on your phone', '<p style="margin:0;line-height:1.6">1. Tap the Share button in Safari.<br>2. Choose <b>Add to Home Screen</b>.<br>3. Open it there and sign in once more with your email and your password.</p><p class="muted small">No password yet? Choose the link by email on the sign in page.</p>', () => {});
    };
  }

  const AFTER = `
<h1>After the tour</h1>
<p class="muted small" style="margin:2px 2px 14px">One code for the boat, the check in table or your thank you email. Guests get your thank you and your review links first, then the free ocean guide.</p>
<div id="trOff"></div>
<div class="tr-grid"><div>
  <div class="card"><h2>Your QR code</h2>
    <div class="tr-qr"><img id="aQr" alt="QR code of your thank you page" width="150" height="150">
      <div><label class="f" for="aLink" style="margin-top:0">Link</label><input id="aLink" readonly>
        <div class="tr-acts"><button type="button" class="btn primary" data-copy="aLink">Copy link</button><a class="btn ghost" id="aDl">Download QR code</a><a class="btn ghost" id="aOpen" target="_blank" rel="noopener">Open it</a></div>
      </div></div>
    <p class="hint">Print it at least 1 inch wide, dark on white. The code stays the same when you change your links below.</p>
  </div>
  <div class="card"><h2>What guests see</h2>
    <label class="f" for="rGoogle">Google review link</label><input id="rGoogle" type="url" maxlength="500" placeholder="https://g.page/r/..." autocomplete="off">
    <div class="hint">In your Google Business Profile choose Read reviews, then Get more reviews, and copy the link.</div><div class="tr-err" id="eGoogle" role="alert"></div>
    <label class="f" for="rTrip">Tripadvisor link (optional)</label><input id="rTrip" type="url" maxlength="500" placeholder="https://www.tripadvisor.com/..." autocomplete="off">
    <div class="tr-err" id="eTrip" role="alert"></div>
    <label class="f" for="rNote">Your thank you (optional)</label><textarea id="rNote" maxlength="200" placeholder="We hope you had a great day on the water."></textarea>
    <div class="hint">Google takes reviews down when a business offers something for one, asks only its happy guests, or asks for a crew member by name. So every guest gets the same question here. Please leave rewards and names out of your thank you.</div>
    <div class="tr-acts"><button type="button" class="btn primary" id="rSave">Save</button></div><div id="rMsg" class="msg hide" role="status"></div>
  </div>
</div>
<div class="tr-phone"><div class="lbl" style="text-align:center;margin:0">Live preview</div><iframe id="aFrame" title="What a guest sees after the tour"></iframe></div></div>`;

  const BEFORE = `
<h1>Before the tour</h1>
<p class="muted small" style="margin:2px 2px 14px">A link for your booking confirmation. It opens the free guide on things to do, so guests have plans for the days before your tour.</p>
<div class="card"><h2>Your link</h2>
  <div class="tr-qr"><img id="bQr" alt="QR code of your guide before the tour" width="150" height="150">
    <div><label class="f" for="bLink" style="margin-top:0">Link</label><input id="bLink" readonly>
      <div class="tr-acts"><button type="button" class="btn primary" data-copy="bLink">Copy link</button><a class="btn ghost" id="bDl">Download QR code</a><a class="btn ghost" id="bOpen" target="_blank" rel="noopener">Open it</a></div>
    </div></div></div>
<div class="card"><h2>Send it by itself</h2>
  <p class="muted small" style="margin:0">Open the confirmation message in your booking system, paste one of these, and every new booking gets it. OceanSafe never writes to your guests. Change the words as you like.</p>
  <label class="f" for="bSubj">Email subject</label><input id="bSubj">
  <label class="f" for="bMail">Email</label><textarea id="bMail" class="tr-tall"></textarea>
  <div class="tr-acts"><button type="button" class="btn ghost" data-copy="bSubj">Copy subject</button><button type="button" class="btn primary" data-copy="bMail">Copy email</button></div>
  <label class="f" for="bText">Text message</label><textarea id="bText"></textarea>
  <div class="tr-acts"><button type="button" class="btn primary" data-copy="bText">Copy text</button></div>
</div>`;

  const REPORT = `
<h1>Monthly report</h1>
<p class="muted small" style="margin:2px 2px 14px">People who opened your page or your link, and what they opened next.</p>
<div class="card"><label class="f" for="mPick" style="margin-top:0">Month</label><select id="mPick" style="max-width:240px"></select>
  <div id="mBody" aria-live="polite" style="margin-top:14px"></div>
  <p class="hint">People are counted by browser, on phones only, in Hawaiʻi time. A number under 10 is never shown. A review tap means the link was opened. Google and Tripadvisor do not tell us whether a review was written.</p></div>`;

  function copyButtons(root) {
    root.querySelectorAll('[data-copy]').forEach((b) => b.addEventListener('click', async () => {
      const f = byId(b.dataset.copy), was = b.textContent;
      try { await navigator.clipboard.writeText(f.value); } catch (_) { f.focus(); f.select(); document.execCommand('copy'); }
      b.textContent = 'Copied'; setTimeout(() => { b.textContent = was; }, 1500);
    }));
  }
  // Plain black on white with the full quiet zone: this one gets printed small and scanned on a moving boat.
  // The code of the sample or of a preview is no code to print: nothing to download there.
  function code(link, img, dl, file) {
    const d = dl && byId(dl), test = DEMO || SITE !== 'https://oceansafety.app';
    if (d && test) { d.textContent = DEMO ? 'Sample code, not for print' : 'Test code, not for print'; d.setAttribute('aria-disabled', 'true'); } else if (d) d.download = file;
    if (!window.QRCode) { byId(img).alt = 'The code could not be drawn. Reload the page to try again.'; return; }
    QRCode.toDataURL(link, { margin: 4, width: 1200, errorCorrectionLevel: 'M' }, (e, png) => {
      if (e || !byId(img)) return; byId(img).src = png; if (d && !test) d.href = png;
    });
  }

  function after(p) {
    const link = thanksLink(p), frame = byId('aFrame');
    byId('aLink').value = DEMO ? SOON : link; byId('aOpen').href = link;
    code(link, 'aQr', 'aDl', p.slug + '-after-the-tour-qr.png');
    if (p.status !== 'live' || p.disabled_at) byId('trOff').innerHTML = '<div class="msg info">Your account is not live yet. Until it is, the code shows a thank you without your name or links.</div>';
    byId('rGoogle').value = p.review_google || ''; byId('rTrip').value = p.review_tripadvisor || ''; byId('rNote').value = p.thanks_note || '';
    const vals = () => ({ review_google: byId('rGoogle').value.trim() || null, review_tripadvisor: byId('rTrip').value.trim() || null, thanks_note: byId('rNote').value.trim() || null });
    const check = (loud) => {
      const v = vals();
      const g = !v.review_google || OK.google.test(v.review_google), t = !v.review_tripadvisor || OK.tripadvisor.test(v.review_tripadvisor);
      if (loud || g) byId('eGoogle').textContent = g ? '' : BAD.google;
      if (loud || t) byId('eTrip').textContent = t ? '' : BAD.tripadvisor;
      return g && t;
    };
    const show = () => { try { frame.contentWindow.postMessage({ type: 'os:thanks', cfg: { ...p, ...vals() } }, location.origin); } catch (_) {} };
    frame.onload = show; frame.src = '/thanks/' + p.slug + '?preview=1';
    ['rGoogle', 'rTrip', 'rNote'].forEach((id) => { byId(id).addEventListener('input', () => { check(false); show(); }); byId(id).addEventListener('change', () => check(true)); });
    byId('rSave').addEventListener('click', async () => {
      const msg = byId('rMsg'), btn = byId('rSave');
      if (!check(true)) return toast(msg, 'err', 'Please fix the link above first. Nothing was saved.');
      if (window.OCEANSAFE_DEMO) return toast(msg, 'info', 'This is the demo, so nothing is saved. On a real account guests see the change right away.');
      btn.disabled = true; toast(msg, 'info', 'Saving');
      const err = await saveRow(p, vals());
      btn.disabled = false;
      if (err) return toast(msg, 'err', err);
      toast(msg, 'ok', 'Saved. Guests see it from now on.');
    });
  }

  function before(p) {
    const isl = ISLAND[p.island] ? p.island : 'maui', where = ISLAND[isl];
    const link = SITE + '/?ref=' + p.slug + '&island=' + isl + '&u=before-tour&tab=family' + (p.demo_q || '');
    byId('bLink').value = DEMO ? SOON : link; byId('bOpen').href = link;
    code(link, 'bQr', 'bDl', p.slug + '-before-the-tour-qr.png');
    const put = DEMO ? '[your link]' : link;
    byId('bSubj').value = 'Things to do before your tour with ' + p.name;
    byId('bMail').value = 'Aloha,\n\nYou are booked with ' + p.name + '. While you wait for tour day, open our free guide to ' + where + ': beaches with live ocean conditions, trails, food and family stops, all on one map.\n\nOpen it here: ' + put + '\n\nWe decide about your tour ourselves, so please go by our messages on the day.\n\nSee you soon,\n' + p.name;
    document.querySelectorAll('#tour [data-copy=bMail],#tour [data-copy=bText]').forEach((b) => b.addEventListener('click', () => flag.set('os_tour_sent_' + p.id)));
    byId('bText').value = 'Aloha from ' + p.name + '! Things to do before your tour: ' + put;   // one text message: 160 characters
  }

  const SAMPLE = { links: { thanks: 96, review: 38, guide: 184, opened: 121, before: 140 }, prev: { thanks: 80, review: 29, guide: 150, opened: 98, before: 112 },
    beaches: [['Kāʻanapali Beach', 52], ['Nāpili Bay', 41], ['Kapalua Bay', 37]], places: [['Kapalua Coastal Trail', 28], ['Nāpili Farmers Market', 14]] };
  const SEEN = { kauai: { beaches: [['Hanalei Bay', 52], ['Poʻipū Beach', 41], ['Tunnels Beach', 37]], places: [['Sleeping Giant', 28], ['Kauaʻi Museum', 14]] },
    oahu: { beaches: [['Waikīkī Beach', 52], ['Lanikai Beach', 41], ['Hanauma Bay', 37]], places: [['Diamond Head', 28], ['Honolulu Zoo', 14]] },
    hawaii: { beaches: [['Hāpuna Beach', 52], ['Kahaluʻu Beach', 41], ['Magic Sands', 37]], places: [['Pololū Valley', 28], ['Hilo Farmers Market', 14]] } };
  function report(p) {
    const now = new Date(Date.now() - 10 * 3600e3), pick = byId('mPick');   // Hawaiʻi is UTC-10 all year
    for (let i = 0; i < 6; i++) {
      const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1));
      pick.add(new Option(d.toLocaleDateString('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' }) + (i ? '' : ' so far'), d.toISOString().slice(0, 7)));
    }
    let asked = 0;
    const draw = (d, demo) => {
      const num = (k, t) => `<div class="card stat" style="margin:0"><div class="big">${d.links[k] == null ? 'Under 10' : d.links[k]}</div><div class="muted small">${t}${d.links[k] != null && d.prev[k] != null ? '<br>Month before: ' + d.prev[k] : ''}</div></div>`;
      const list = (h, rows) => { const m = Math.max(1, ...rows.map((r) => r[1])); return `<h2 style="margin:18px 0 6px">${h}</h2>` + (rows.map((r) => `<div class="tr-row"><span>${esc(r[0])}</span><span><i style="width:${r[1] / m * 100}%"></i></span><b>${r[1]}</b></div>`).join('') || '<p class="muted small">None had 10 or more people this month.</p>'); };
      byId('mBody').innerHTML = (demo ? '<p class="msg info">Sample numbers, made up to show the layout.</p>' : '')
        + '<div class="tr-nums">' + num('thanks', 'people saw your thank you') + num('review', 'people tapped a review link') + num('before', 'people opened your link before the tour') + num('guide', 'people opened the guide') + num('opened', 'people opened a place on the map') + '</div>'
        + list('Beaches they opened', d.beaches) + list('Other places they opened', d.places);
    };
    const load = async () => {
      const mine = ++asked;
      if (DEMO) return draw({ ...SAMPLE, ...SEEN[p.island] }, true);
      byId('mBody').innerHTML = '<p class="muted small">Counting</p>';
      try {
        const session = await currentSession();
        const r = await fetch('/api/tour-report?month=' + pick.value + '&ref=' + encodeURIComponent(p.slug), { headers: { Authorization: 'Bearer ' + session.access_token } });
        const d = await r.json();
        if (mine !== asked) return;
        if (!d.ok) throw new Error(d.reason);
        draw(d);
      } catch (_) { if (mine === asked) byId('mBody').innerHTML = '<p class="msg err">The report could not be loaded. Please try again in a few minutes.</p>'; }
    };
    pick.addEventListener('change', load); load();
  }

  window.osTourPage = function (p) {
    const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
    const root = byId('tour'), PARTS = { home: [HOME, home], after: [AFTER, after], before: [BEFORE, before], report: [REPORT, report], ...(window.osRentalsPart ? { rentals: osRentalsPart } : {}) };
    const nav = document.querySelector('.nav'), tabs = [...nav.querySelectorAll('a[data-part]')];
    const go = () => {
      const k = PARTS[location.hash.slice(1)] ? location.hash.slice(1) : 'home';
      tabs.forEach((a) => { const on = a.dataset.part === k; a.classList.toggle('on', on); if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
      root.innerHTML = (DEMO ? NOTE : '') + PARTS[k][0]; PARTS[k][1](p, { SITE, ISLAND, code, askPhone, again: go, SOON, thanksLink }); copyButtons(root);
      if (DEMO) ['aLink', 'bLink', 'rtLink'].forEach((id) => { const b = root.querySelector('[data-copy=' + id + ']'); if (b) b.remove(); }); scrollTo(0, 0);
      osFlow.enter();
    };
    if (DEMO && byId('out')) byId('out').hidden = true;   // nobody is signed in
    addEventListener('hashchange', go); go();
  };
})();
