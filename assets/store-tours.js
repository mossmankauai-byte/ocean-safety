/* store-tours.js: the Store dashboard of a tour company (partners.segment = 'tours').
 *
 * One page, tour.html, in portal-shop/ (what signed in partners use), portal/ and portal-demo/ (opened by /tourdemo).
 * All three load this file. Its parts (Rentals is assets/store-rentals.js, Settings and the first time setup are assets/store-setup.js, how it looks is assets/store-flow.js):
 *   Home, Guest activity, QR codes and Take the tour are assets/store-home.js, laid out as the Dashboard at /concierge
 *   After the tour   one QR code to /thanks/<slug>, the review links and the thank you words, with the guest's phone beside them
 *   Before the tour  one link to the guide on things to do, with an email and a text for the company's own booking system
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
textarea.tr-tall{min-height:270px}
/* The app is made for a phone, so it is drawn at a phone's size and shown smaller. */
.tr-mapbox{--z:.8;height:560px;overflow:hidden;border:1px solid var(--line);border-radius:10px;background:#dfeaee}
.tr-mapbox iframe{display:block;width:calc(100% / var(--z));height:calc(100% / var(--z));border:0;transform:scale(var(--z));transform-origin:0 0}
@media (max-width:820px){.tr-grid{grid-template-columns:minmax(0,1fr)}.tr-phone{position:static}}
.tr-acts .btn[aria-disabled]{opacity:.5;cursor:default}`;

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

  window.osTourPage = function (p) {
    const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
    const tools = { SITE, ISLAND, esc, flag, code, askPhone, askGoogle, thanksLink, saveRow, again: () => go() };
    const setup = osSetupPart(p, tools); tools.setup = setup;
    const parts = osHomeParts(p, tools); tools.logo = parts.logo;
    const root = byId('tour'), PARTS = { home: parts.home, report: parts.report, codes: parts.codes, after: [AFTER, after], before: [BEFORE, before], settings: setup.settings, ...(window.osRentalsPart ? { rentals: osRentalsPart } : {}) };
    const nav = document.querySelector('.nav'), tabs = [...nav.querySelectorAll('a[data-part]')];
    const go = () => {
      const k = PARTS[location.hash.slice(1)] ? location.hash.slice(1) : 'home';
      tabs.forEach((a) => { const on = a.dataset.part === k; a.classList.toggle('on', on); if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
      root.innerHTML = (DEMO ? NOTE : '') + PARTS[k][0]; parts.after(k, go); PARTS[k][1](p, { SITE, ISLAND, code, askPhone, again: go, SOON, thanksLink }); copyButtons(root);
      if (DEMO) ['aLink', 'bLink', 'rtLink'].forEach((id) => { const b = root.querySelector('[data-copy=' + id + ']'); if (b) b.remove(); }); scrollTo(0, 0);
      osFlow.enter();
    };
    if (DEMO && byId('out')) byId('out').hidden = true;   // nobody is signed in
    addEventListener('hashchange', go); go(); osTourPage.setup = setup.start;
  };
})();
