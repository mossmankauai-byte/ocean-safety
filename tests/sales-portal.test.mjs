// Outreach panel on /sales: the rules (assets/sales-core.js) and the Worker (backend-sales/worker.mjs).
// Run: node --test tests/sales-portal.test.mjs
// Every test passes its own clock. No network: the Worker gets a fake D1 and a fake fetch that counts calls.
// Addresses use example.com (practice) or the reserved .test domain (a "real" list). No real person appears here.
import test from 'node:test';
import assert from 'node:assert/strict';
import core from '../assets/sales-core.js';
import { handle, tick } from '../backend-sales/worker.mjs';

const at = (iso) => Date.parse(iso);
const TUE_10AM = at('2026-12-01T20:00:00Z');   // Tuesday 10:00 Hawaii, inside the window
const TUE_7AM = at('2026-12-01T17:00:00Z');    // before the window
const SAT_10AM = at('2026-12-05T20:00:00Z');   // weekend
const ADDRESS = '1 Sample Street, Sample Town, HI 00000';

const realRows = (n) => Array.from({ length: n }, (_, i) => ({ email: `pat${i + 1}@sample-resort.test`, first: `Pat${i + 1}`, company: `Sample Resort ${i + 1}` }));
const GOOD = { subject: 'Ocean conditions for {{company}} guests', body: 'Hi {{first}},\n\nOceanSafe is a free app with today’s beach conditions on Kauaʻi, Maui, Oʻahu and Hawaiʻi Island. Would a QR card for your desk help? Reply and I’ll set you up.\n\n{{sender}}' };

function build(now, { practice = false, rows, live = false, address = '' } = {}) {
  const st = core.emptyState();
  const L = core.apply(st, { type: 'list.save', name: 'L', segment: 'hotel', practice, rows: rows || (practice ? core.practiceRows() : realRows(10)) }, now).id;
  const t1 = core.apply(st, { type: 'template.save', name: 'First', segment: 'hotel', ...GOOD }, now).id;
  const t2 = core.apply(st, { type: 'template.save', name: 'Follow', segment: 'hotel', subject: 'x', body: 'Hi {{first}}, one more note. Reply and I’ll set you up.\n\n{{sender}}' }, now).id;
  const C = core.apply(st, { type: 'campaign.save', name: 'C', listId: L, steps: [{ templateId: t1 }, { templateId: t2, wait: 4 }] }, now).id;
  core.apply(st, { type: 'campaign.launch', id: C }, now);
  // Switches set directly, the way a test reaches a state the page cannot.
  st.settings.live = live; st.settings.address = address;
  return { st, L, C };
}
async function hashes(st) { const m = {}; for (const k in st.lists) for (const r of st.lists[k].rows) m[r.email] = await core.hashOf(r.email); return m; }

/* ── fake D1: one table, doc(k, v, ver) ── */
function fakeD1(onUpdate) {
  const rows = new Map();
  return {
    rows,
    prepare(sql) {
      return {
        bind(...a) {
          return {
            async first() { const r = rows.get(a[0]); return r ? { v: r.v, ver: r.ver } : null; },
            async run() {
              if (/^INSERT OR IGNORE/.test(sql)) { if (rows.has(a[0])) return { meta: { changes: 0 } }; rows.set(a[0], { v: a[1], ver: 1 }); return { meta: { changes: 1 } }; }
              if (/^UPDATE doc/.test(sql)) {
                if (onUpdate) onUpdate(rows);
                const r = rows.get(a[1]);
                if (!r || r.ver !== a[2]) return { meta: { changes: 0 } };
                rows.set(a[1], { v: a[0], ver: r.ver + 1 }); return { meta: { changes: 1 } };
              }
              throw new Error('unexpected sql ' + sql);
            },
          };
        },
      };
    },
  };
}
const PW = 'sample-map-password';
async function tokenOf(pw) { const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('os-sales:' + pw)); return [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join(''); }
async function envWith(extra = {}) { return { DB: fakeD1(), SEND: 'off', SALES_TOKEN: await tokenOf(PW), ORIGINS: 'https://oceansafety.app', ...extra }; }
const req = (path, { method = 'GET', token, body } = {}) => new Request('https://oceansafety.app/api/os-sales' + path, { method, headers: Object.assign({ 'Content-Type': 'application/json' }, token ? { Authorization: 'Bearer ' + token } : {}), body: body ? JSON.stringify(body) : undefined });
function countingFetch() { const f = async () => { f.calls++; return { ok: true }; }; f.calls = 0; return f; }

/* ── clock ── */
test('every change needs an injected clock', () => {
  const st = core.emptyState();
  assert.throws(() => core.apply(st, { type: 'template.save', ...GOOD }), (e) => e.reason === 'no_clock');
  assert.throws(() => core.apply(st, { type: 'template.save', ...GOOD }, NaN), (e) => e.reason === 'no_clock');
});

/* ── send window ── */
test('the window is weekdays 8 to 3 Hawaii', () => {
  const set = core.settingsOf({});
  assert.equal(core.windowNow(set, TUE_10AM).open, true);
  assert.equal(core.windowNow(set, TUE_7AM).open, false);
  assert.equal(core.windowNow(set, SAT_10AM).open, false);
  assert.equal(core.windowNow(set, SAT_10AM).next, at('2026-12-07T18:00:00Z'));   // Monday 8:00 Hawaii
});

/* ── lists ── */
test('practice lists take example.com only, real lists refuse it', () => {
  assert.ok(core.rowProblem({ email: 'pat@sample-resort.test', first: 'Pat' }, true));
  assert.equal(core.rowProblem({ email: 'kai@example.com', first: 'Kai' }, true), null);
  assert.ok(core.rowProblem({ email: 'kai@example.com', first: 'Kai' }, false));
  assert.ok(core.rowProblem({ email: 'reservations@sample-resort.test', first: 'Pat' }, false));   // shared inbox
});

/* ── words rules ── */
test('lint blocks what the open defects and pricing canon forbid', () => {
  const bad = (body, seg = 'hotel') => core.blocked(core.lint('Hi', body, seg));
  assert.equal(bad(GOOD.body), false);
  for (const b of ['It is $649 a month', 'Just 8 per room', 'Start a free trial', 'Join our pilot', 'Sign up today', 'It prevents drownings',
    'Calm today \u2014 come see', 'Pay at square.link/u/abc', 'See https://other.example/x', 'Go to https://oceansafety.app/onboard',
    'We split it 50/50', 'They keep 7 percent', 'Half of every tour', 'Just 649 a month', 'USD 649', '649/month', 'Go to https://oceansafety.app/join',
    'Also on Lānaʻi', 'We saw you opened it', '3,000 guests used it', 'Our beta']) assert.equal(bad(b), true, b);
  for (const ok of ['See you on 12/15', 'Open 7 days a week', 'Hi Pat, one more note']) assert.equal(bad(ok), false, ok);
  assert.equal(bad('Your own dashboard', 'shop'), true);
  assert.equal(bad('Unknown {{price}} field'), true);
});

test('every email carries the footer, and no address means it cannot be real', () => {
  const p = { email: 'kai@example.com', first: 'Kai', company: 'Sample Resort', tag: 'htl-1' };
  const c = core.compose(GOOD, p, core.settingsOf({}));
  assert.equal(c.ok, true);
  assert.equal(c.noAddress, true);
  assert.match(c.text, /\[mailing address needed\]/);
  assert.match(c.text, /https:\/\/oceansafety\.app\/api\/os-sales\/unsub\?e=/);
  assert.equal(core.unb64(core.b64('kai@example.com')), 'kai@example.com');
  const signed = core.compose({ subject: 'Hi', body: 'Hi {{first}},\n\nReply and I\u2019ll set you up.\n\n{{sender}}\n(808) 975-2054' }, p, core.settingsOf({}));
  assert.equal(signed.text.split(core.DEFAULTS.sender.name).length - 1, 1);   // signed once, not twice
});

/* ── switches ── */
test('the owner switch needs an address and the site switch', () => {
  const st = core.emptyState();
  assert.throws(() => core.apply(st, { type: 'settings.save', settings: { live: true } }, TUE_10AM, { siteSend: true }), (e) => e.reason === 'no_address');
  assert.throws(() => core.apply(st, { type: 'settings.save', settings: { live: true, address: ADDRESS } }, TUE_10AM, { siteSend: false }), (e) => e.reason === 'site_switch_off');
  core.apply(st, { type: 'settings.save', settings: { caps: { hotel: 99, total: 500 } } }, TUE_10AM);
  assert.equal(st.settings.caps.hotel, core.DEFAULTS.caps.hotel);   // caps go down, never up
  assert.equal(st.settings.caps.total, core.DEFAULTS.caps.total);
});

test('a practice campaign rehearses and never reaches send', async () => {
  const { st, C } = build(TUE_10AM, { practice: true });
  assert.equal(st.campaigns[C].status, 'rehearsal');
  let calls = 0;
  const r = await core.run(st, TUE_10AM, { siteSend: true }, await hashes(st), () => { calls++; return true; });
  assert.equal(calls, 0);
  assert.ok(r.rehearsed > 0);
  assert.equal(r.sent, 0);
  // Even with every switch on, a practice list does not send.
  st.settings.live = true; st.settings.address = ADDRESS;
  await core.run(st, TUE_10AM + 600e3, { siteSend: true }, await hashes(st), () => { calls++; return true; });
  assert.equal(calls, 0);
});

test('a rehearsal keeps the clock: nothing outside the window', async () => {
  const { st } = build(TUE_7AM, { practice: true });
  const r = await core.run(st, TUE_7AM, { siteSend: false }, await hashes(st), null);
  assert.equal(r.rehearsed, 0);
});

test('a real list with any switch off sends nothing', async () => {
  for (const [env, live, address] of [[{ siteSend: false }, true, ADDRESS], [{ siteSend: true }, false, ADDRESS], [{ siteSend: true }, true, '']]) {
    const { st } = build(TUE_10AM, { live, address });
    let calls = 0;
    const r = await core.run(st, TUE_10AM, env, await hashes(st), () => { calls++; return true; });
    assert.equal(calls, 0);
    assert.equal(r.plan.canSend, false);
  }
});

test('caps and spread: early in the day only part of the cap goes', async () => {
  const { st } = build(TUE_10AM, { live: true, address: ADDRESS });
  let calls = 0;
  const send = () => { calls++; return true; };
  const allowed = core.spreadAllowed(core.DEFAULTS.caps.hotel, core.windowNow(core.settingsOf({}), TUE_10AM).frac);
  await core.run(st, TUE_10AM, { siteSend: true }, await hashes(st), send);
  assert.equal(calls, Math.min(allowed, core.DEFAULTS.perRun));
  // Late in the window the full hotel cap is reachable, never more.
  for (let m = 0; m < 30; m++) await core.run(st, at('2026-12-02T00:30:00Z') + m * 600e3, { siteSend: true }, await hashes(st), send);
  assert.equal(calls, core.DEFAULTS.caps.hotel);
  assert.equal(core.today(st, at('2026-12-02T00:30:00Z')).meter.find((m) => m.seg === 'hotel').sent, core.DEFAULTS.caps.hotel);
});

test('do not contact and unsubscribe are held back', async () => {
  const { st } = build(TUE_10AM, { live: true, address: ADDRESS, rows: realRows(2) });
  assert.equal(core.plan(st, TUE_10AM, { siteSend: true }, await hashes(st)).items.length, 2);   // both would go
  core.apply(st, { type: 'dnc.add', email: 'pat1@sample-resort.test' }, TUE_10AM, { hash: await core.hashOf('pat1@sample-resort.test') });
  core.apply(st, { type: 'unsub', email: 'pat2@sample-resort.test' }, TUE_10AM, { hash: await core.hashOf('pat2@sample-resort.test') });
  const p = core.plan(st, TUE_10AM, { siteSend: true }, await hashes(st));
  assert.equal(p.items.length, 0);
});

test('a reply stops the follow up', async () => {
  const { st } = build(TUE_10AM, { live: true, address: ADDRESS, rows: realRows(1) });
  await core.run(st, TUE_10AM, { siteSend: true }, await hashes(st), () => true);
  const before = JSON.parse(JSON.stringify(st));
  const due = core.plan(before, TUE_10AM + 5 * 86400e3, { siteSend: true }, await hashes(st)).items[0];
  assert.equal(due.follow, true);   // the follow up is due
  assert.equal(due.subject, 'Re: Ocean conditions for Sample Resort 1 guests');   // merge fields filled in the threaded subject
  core.apply(st, { type: 'person.mark', email: 'pat1@sample-resort.test', status: 'replied' }, TUE_10AM + 3600e3);
  const p = core.plan(st, TUE_10AM + 5 * 86400e3, { siteSend: true }, await hashes(st));
  assert.equal(p.items.length, 0);
});

/* ── Worker ── */
test('worker: no token is 401, the Company Map token works, site switch reads off', async () => {
  const env = await envWith();
  assert.equal((await handle(req('/state'), env, { now: TUE_10AM })).status, 401);
  assert.equal((await handle(req('/state', { token: 'x'.repeat(64) }), env, { now: TUE_10AM })).status, 401);
  const r = await handle(req('/state', { token: await tokenOf(PW) }), env, { now: TUE_10AM });
  const j = await r.json();
  assert.equal(r.status, 200);
  assert.equal(j.siteSend, false);
  assert.equal(j.state.dnc, undefined);
});

test('worker: the owner switch cannot turn on while SEND is off', async () => {
  const env = await envWith();
  const r = await handle(req('/act', { method: 'POST', token: await tokenOf(PW), body: { action: { type: 'settings.save', settings: { live: true, address: ADDRESS } } } }), env, { now: TUE_10AM });
  assert.equal((await r.json()).reason, 'site_switch_off');
});

test('worker: unsubscribe is public, keeps only a hash, and the page cannot fake one', async () => {
  const env = await envWith();
  const tok = await tokenOf(PW);
  await handle(req('/act', { method: 'POST', token: tok, body: { action: { type: 'list.save', name: 'L', segment: 'hotel', rows: realRows(1) } } }), env, { now: TUE_10AM });
  const e = core.b64('pat1@sample-resort.test');
  assert.equal((await handle(req('/unsub?e=' + e), env, { now: TUE_10AM })).status, 200);
  const r = await handle(req('/unsub?e=' + e, { method: 'POST' }), env, { now: TUE_10AM });
  assert.match(await r.text(), /will not email you again/);
  const st = JSON.parse(env.DB.rows.get('state').v);
  assert.deepEqual(st.dnc, [await core.hashOf('pat1@sample-resort.test')]);
  assert.equal(JSON.stringify(st.dnc).includes('@'), false);
  assert.equal((await handle(req('/act', { method: 'POST', token: tok, body: { action: { type: 'unsub', email: 'x@example.com' } } }), env, { now: TUE_10AM })).status, 400);
});

test('worker: compare and set retries when two saves race', async () => {
  let raced = false;
  const env = await envWith();
  const tok = await tokenOf(PW);
  await handle(req('/act', { method: 'POST', token: tok, body: { action: { type: 'template.save', name: 'A', ...GOOD } } }), env, { now: TUE_10AM });
  env.DB = Object.assign(fakeD1((rows) => { if (!raced) { raced = true; const r = rows.get('state'); rows.set('state', { v: r.v, ver: r.ver + 1 }); } }), {});
  env.DB.rows.set('state', { v: JSON.stringify(core.emptyState()), ver: 1 });
  const r = await handle(req('/act', { method: 'POST', token: tok, body: { action: { type: 'template.save', name: 'B', ...GOOD } } }), env, { now: TUE_10AM });
  assert.equal(r.status, 200);
  assert.equal(raced, true);
  assert.equal(env.DB.rows.get('state').ver, 3);
});

test('worker tick: SEND off makes zero network calls, even with a key, live and an address', async () => {
  const env = await envWith({ RESEND_API_KEY: 'test-only-not-a-key' });
  const { st } = build(TUE_10AM, { live: true, address: ADDRESS });
  env.DB.rows.set('state', { v: JSON.stringify(st), ver: 1 });
  const f = countingFetch();
  await tick(env, { now: TUE_10AM, fetch: f });
  assert.equal(f.calls, 0);
});

test('worker tick: a practice list makes zero network calls with every switch on', async () => {
  const env = await envWith({ SEND: 'on', RESEND_API_KEY: 'test-only-not-a-key' });
  const { st } = build(TUE_10AM, { practice: true, live: true, address: ADDRESS });
  env.DB.rows.set('state', { v: JSON.stringify(st), ver: 1 });
  const f = countingFetch();
  const out = await tick(env, { now: TUE_10AM, fetch: f });
  assert.equal(f.calls, 0);
  assert.ok(out.rehearsed > 0);
});

test('worker tick: the send path only opens with every switch on (fake fetch, no network)', async () => {
  const env = await envWith({ SEND: 'on', RESEND_API_KEY: 'test-only-not-a-key' });
  const { st } = build(TUE_10AM, { live: true, address: ADDRESS });
  env.DB.rows.set('state', { v: JSON.stringify(st), ver: 1 });
  const seen = [];
  const f = async (u, o) => { seen.push({ u, body: JSON.parse(o.body) }); return { ok: true }; };
  await tick(env, { now: TUE_10AM, fetch: f });
  assert.ok(seen.length > 0 && seen.length <= core.DEFAULTS.perRun);
  for (const s of seen) {
    assert.equal(s.u, 'https://api.resend.com/emails');
    assert.match(s.body.to[0], /@sample-resort\.test$/);
    assert.match(s.body.text, /Sample Street/);
    assert.ok(s.body.headers['List-Unsubscribe-Post']);
  }
});
