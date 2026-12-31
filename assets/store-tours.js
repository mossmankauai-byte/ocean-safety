/* store-tours.js: the Store dashboard of a tour company (partners.segment = 'tours').
 *
 * One page, tour.html, in portal-shop/ (what signed in partners use), portal/ and portal-demo/ (opened by /tourdemo).
 * All three load this file. Its parts (the fourth, Rentals, is assets/store-rentals.js):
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
@media (max-width:820px){.tr-grid{grid-template-columns:minmax(0,1fr)}.tr-phone{position:static}}
@media (max-width:640px){.bar{flex-wrap:wrap;row-gap:4px;padding-bottom:6px}.nav{width:100%;flex-wrap:nowrap;overflow-x:auto}.nav a{white-space:nowrap;padding:7px 8px}}`;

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
<p class="muted small" style="margin:2px 2px 14px">How your guests used your page and the guide.</p>
<div class="card"><label class="f" for="mPick" style="margin-top:0">Month</label><select id="mPick" style="max-width:240px"></select>
  <div id="mBody" aria-live="polite" style="margin-top:14px"></div>
  <p class="hint">People are counted by browser, in Hawaiʻi time. A number under 10 is never shown. A review tap means the link was opened. Google and Tripadvisor do not tell us whether a review was written.</p></div>`;

  function copyButtons(root) {
    root.querySelectorAll('[data-copy]').forEach((b) => b.addEventListener('click', async () => {
      const f = byId(b.dataset.copy), was = b.textContent;
      try { await navigator.clipboard.writeText(f.value); } catch (_) { f.focus(); f.select(); document.execCommand('copy'); }
      b.textContent = 'Copied'; setTimeout(() => { b.textContent = was; }, 1500);
    }));
  }
  // Plain black on white with the full quiet zone: this one gets printed small and scanned on a moving boat.
  function code(link, img, dl, file) {
    byId(dl).download = file;
    if (!window.QRCode) { byId(img).alt = 'The code could not be drawn. Reload the page to try again.'; return; }
    QRCode.toDataURL(link, { margin: 4, width: 1200, errorCorrectionLevel: 'M' }, (e, png) => {
      if (e) return; byId(img).src = png; byId(dl).href = png;
    });
  }

  function after(p) {
    const link = SITE + '/thanks/' + p.slug, frame = byId('aFrame');
    byId('aLink').value = link; byId('aOpen').href = link;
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
      const v = vals();
      const { data, error } = await sb.from('partners').update(v).eq('id', p.id).select('id').then((r) => r, (e) => ({ error: e }));
      btn.disabled = false;
      // No row back means the update matched nothing. That is a failure, not a save.
      if (error || !data || !data.length) return toast(msg, 'err', error && error.code === '23514' ? 'One of the links was not accepted. Nothing was saved.' : 'That did not save. Reload the page and try again.');
      Object.assign(p, v);
      toast(msg, 'ok', 'Saved. Guests see it from now on.');
    });
  }

  function before(p) {
    const isl = ISLAND[p.island] ? p.island : 'maui', where = ISLAND[isl];
    const link = SITE + '/?ref=' + p.slug + '&island=' + isl + '&u=before-tour&tab=family';
    byId('bLink').value = link; byId('bOpen').href = link;
    code(link, 'bQr', 'bDl', p.slug + '-before-the-tour-qr.png');
    byId('bSubj').value = 'Things to do before your tour with ' + p.name;
    byId('bMail').value = 'Aloha,\n\nYou are booked with ' + p.name + '. While you wait for tour day, open our free guide to ' + where + ': beaches with live ocean conditions, trails, food and family stops, all on one map.\n\nOpen it here: ' + link + '\n\nWe decide about your tour ourselves, so please go by our messages on the day.\n\nSee you soon,\n' + p.name;
    byId('bText').value = 'Aloha from ' + p.name + '! Things to do before your tour, with live ocean conditions: ' + link;
  }

  const SAMPLE = { links: { thanks: 96, review: 38, guide: 184, opened: 121, before: 140 }, prev: { thanks: 80, review: 29, guide: 150, opened: 98, before: 112 },
    beaches: [['Kāʻanapali Beach', 52], ['Nāpili Bay', 41], ['Kapalua Bay', 37]], places: [['Kapalua Coastal Trail', 28], ['Nāpili Farmers Market', 14]] };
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
      if (window.OCEANSAFE_DEMO) return draw(SAMPLE, true);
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
    const root = byId('tour'), PARTS = { after: [AFTER, after], before: [BEFORE, before], report: [REPORT, report], ...(window.osRentalsPart ? { rentals: osRentalsPart } : {}) };
    const go = () => {
      const k = PARTS[location.hash.slice(1)] ? location.hash.slice(1) : 'after';
      document.querySelectorAll('.nav a[data-part]').forEach((a) => a.classList.toggle('on', a.dataset.part === k));
      root.innerHTML = PARTS[k][0]; PARTS[k][1](p, { SITE, ISLAND, code }); copyButtons(root); scrollTo(0, 0);
    };
    addEventListener('hashchange', go); go();
  };
})();
