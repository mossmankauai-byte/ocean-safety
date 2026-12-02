// Sales outreach API and timed sender for the Outreach panel on /sales (the Company Map).
// Its own Worker and its own D1 database, like os-company-notes: deploying one never touches another.
// The page reaches it same-origin through Netlify: /api/os-sales/*  ->  this Worker (see _redirects).
//
// Sign-in: the Company Map password Andy and Nick already use. The page sends
// SHA-256("os-sales:" + password) as a bearer token; the Worker keeps only that hash (secret SALES_TOKEN),
// set by finish-sales-deploy.sh, which reads the password in Nick's own terminal and never writes it down.
//
//   GET  /state            -> { ok, state, today, siteSend, provider }
//   POST /act   { action }  -> { ok, out, state, today }     every change goes through core.apply
//   POST /plan             -> { ok, plan }                    what a run would send right now (sends nothing)
//   GET  /unsub?e=...       public: a page with one button
//   POST /unsub?e=...       public: one click unsubscribe (RFC 8058). Keeps only the address hash.
//   scheduled (cron)       the timed sender. Sends only when SEND="on", settings.live, a mailing address,
//                           and a RESEND_API_KEY are all in place. Practice lists never send.
//
// The clock is injected: handle() and tick() take now. The only clock reads are at the platform edge,
// Date.now() in fetch and event.scheduledTime in scheduled.
import core from '../assets/sales-core.js';

const WHO = new Set(['Andy', 'Nick']);

function cors(env, req) {
  const o = req.headers.get('Origin') || '';
  const ok = (env.ORIGINS || '').split(',').map((s) => s.trim()).includes(o);
  return {
    'Access-Control-Allow-Origin': ok ? o : 'null',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Authorization, Content-Type',
    'Vary': 'Origin',
    'Content-Type': 'application/json',
    'Cache-Control': 'no-store',
  };
}

function authed(env, req) {
  const got = (req.headers.get('Authorization') || '').replace(/^Bearer\s+/, '');
  const want = env.SALES_TOKEN || '';
  if (!want || !got || got.length !== want.length) return false;
  let diff = 0;
  for (let i = 0; i < got.length; i++) diff |= got.charCodeAt(i) ^ want.charCodeAt(i);
  return diff === 0;
}

/* storage: one JSON document in D1, written with compare and set so two tabs never overwrite each other */
async function load(db) {
  const r = await db.prepare('SELECT v, ver FROM doc WHERE k = ?').bind('state').first();
  if (!r) return { st: core.emptyState(), ver: 0 };
  return { st: JSON.parse(r.v), ver: r.ver };
}
async function save(db, st, ver) {
  const v = JSON.stringify(st);
  if (ver === 0) {
    const r = await db.prepare('INSERT OR IGNORE INTO doc (k, v, ver) VALUES (?, ?, 1)').bind('state', v).run();
    return r.meta.changes === 1;
  }
  const r = await db.prepare('UPDATE doc SET v = ?, ver = ver + 1 WHERE k = ? AND ver = ?').bind(v, 'state', ver).run();
  return r.meta.changes === 1;
}
async function mutate(db, fn) {
  for (let i = 0; i < 4; i++) {
    const { st, ver } = await load(db);
    const out = await fn(st);
    if (await save(db, st, ver)) return { st, out };
  }
  const e = new Error('busy'); e.reason = 'busy'; throw e;
}

async function hashesFor(st) {
  const m = {};
  for (const k of Object.keys(st.lists)) for (const r of st.lists[k].rows) if (!m[r.email]) m[r.email] = await core.hashOf(r.email);
  return m;
}
// What the page gets: everything but the do not contact hashes, which only the Worker needs.
const view = (st) => Object.assign({}, st, { dnc: undefined, dncCount: (st.dnc || []).length });
const siteSendOn = (env) => String(env.SEND || 'off').toLowerCase() === 'on';

function resendSender(env, fetchFn) {
  if (!env.RESEND_API_KEY) return null;
  return async (msg) => {
    const r = await fetchFn('https://api.resend.com/emails', {
      method: 'POST',
      headers: { 'Authorization': 'Bearer ' + env.RESEND_API_KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify(msg),
    });
    return r.ok;
  };
}

const UNSUB_PAGE = (done) => `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>OceanSafe</title>
<style>body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;background:#0A2731;color:#EAF5F8;font:15px/1.5 -apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif}.b{max-width:360px;padding:28px;background:#103543;border-radius:16px;text-align:center}button{background:#5CC4DC;color:#06232c;border:0;border-radius:10px;padding:11px 18px;font:inherit;font-weight:700;cursor:pointer}</style></head>
<body><form class="b" method="post">${done ? '<p>Done. OceanSafe will not email you again.</p>' : '<p>Stop OceanSafe emails to this address?</p><button type="submit">Unsubscribe</button>'}</form></body></html>`;

export async function handle(req, env, deps) {
  const now = deps.now;
  const h = cors(env, req);
  const out = (o, s = 200) => new Response(JSON.stringify(o), { status: s, headers: h });
  if (req.method === 'OPTIONS') return new Response(null, { headers: h });
  const url = new URL(req.url);
  const p = url.pathname.replace(/^\/api\/os-sales/, '').replace(/\/+$/, '') || '/';

  // Public: unsubscribe. Works whatever the switches say.
  if (p === '/unsub') {
    const email = core.unb64(url.searchParams.get('e') || '');
    const html = (done) => new Response(UNSUB_PAGE(done), { headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' } });
    if (req.method === 'GET') return html(false);
    if (req.method !== 'POST') return out({ ok: false, reason: 'method' }, 405);
    if (core.validEmail(email)) {
      const hash = await core.hashOf(email);
      await mutate(env.DB, (st) => core.apply(st, { type: 'unsub', email }, now, { hash }));
    }
    return html(true);   // same answer either way, so the page never says whether an address was on a list
  }

  if (!authed(env, req)) return out({ ok: false, reason: 'forbidden' }, 401);
  const siteSend = siteSendOn(env);

  try {
    if (p === '/state' && req.method === 'GET') {
      const { st } = await load(env.DB);
      return out({ ok: true, state: view(st), today: core.today(st, now), siteSend, provider: !!env.RESEND_API_KEY });
    }
    if (p === '/plan' && req.method === 'POST') {
      const { st } = await load(env.DB);
      return out({ ok: true, plan: core.plan(st, now, { siteSend }, await hashesFor(st)) });
    }
    if (p === '/act' && req.method === 'POST') {
      let body;
      try { body = await req.json(); } catch { return out({ ok: false, reason: 'bad_json' }, 400); }
      const a = body && body.action;
      if (!a || typeof a.type !== 'string') return out({ ok: false, reason: 'bad_action' }, 400);
      if (a.type === 'unsub') return out({ ok: false, reason: 'bad_action' }, 400);   // only the public route records an unsubscribe
      const who = WHO.has(body.who) ? body.who : null;
      const ctx = { siteSend };
      if (a.type === 'dnc.add' || (a.type === 'person.mark' && a.status === 'unsub')) ctx.hash = await core.hashOf(a.email);
      const r = await mutate(env.DB, (st) => {
        const res = core.apply(st, a, now, ctx);
        if (who && st.activity[0] && st.activity[0].at === now && !st.activity[0].who) st.activity[0].who = who;
        return res;
      });
      return out({ ok: true, out: r.out, state: view(r.st), today: core.today(r.st, now) });
    }
    return out({ ok: false, reason: 'not_found' }, 404);
  } catch (e) {
    if (e && e.reason) return out({ ok: false, reason: e.reason }, e.reason === 'busy' ? 503 : 400);
    return out({ ok: false, reason: 'error' }, 500);
  }
}

// One timed run. deps.now is the scheduled time; deps.fetch is the network (a fake in tests).
export async function tick(env, deps) {
  const siteSend = siteSendOn(env);
  const send = siteSend ? resendSender(env, deps.fetch) : null;
  const r = await mutate(env.DB, async (st) => core.run(st, deps.now, { siteSend }, await hashesFor(st), send));
  return r.out;
}

export default {
  fetch: (req, env) => handle(req, env, { now: Date.now() }),
  scheduled: (event, env, ctx) => ctx.waitUntil(tick(env, { now: event.scheduledTime, fetch: (u, o) => fetch(u, o) })),
};
