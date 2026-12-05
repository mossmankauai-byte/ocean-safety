// Assistant connector checks. Runs against `wrangler dev --local` (see README). node test-mcp.mjs [base]
const B = process.argv[2] || 'http://127.0.0.1:8787', ADMIN = process.env.ADMIN_KEY || 'local-admin-key-for-testing-only';
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const tag = Date.now().toString(36);
const mk = async (name, role, org) => (await (await fetch(B + '/gh/admin/staff', { method: 'POST', headers: { Authorization: 'Bearer ' + ADMIN }, body: JSON.stringify({ name, role, org }) })).json());
let n = 0;
const rpc = async (key, method, params, auth) => {
  const url = auth ? B + '/mcp' : B + '/mcp/' + key;
  const r = await fetch(url, { method: 'POST', headers: Object.assign({ 'Content-Type': 'application/json' }, auth ? { Authorization: 'Bearer ' + key } : {}), body: JSON.stringify({ jsonrpc: '2.0', id: ++n, method, params }) });
  let j = null; try { j = await r.json(); } catch (e) {} return { s: r.status, j };
};
const tool = async (key, name, args) => { const r = await rpc(key, 'tools/call', { name, arguments: args }); return r.j && r.j.result ? r.j.result.structuredContent : r; };

const ed = await mk('Kai Editor ' + tag, 'Editor', 'state'), ap = await mk('Lei Approver ' + tag, 'Approver', 'state'), co = await mk('Noa County ' + tag, 'Editor', 'kauai');
ok((await rpc('nope-not-a-real-key-at-all', 'initialize', {})).s === 401, 'a wrong key gets 401');
const init = await rpc(ed.key, 'initialize', { protocolVersion: '2025-06-18' });
ok(init.s === 200 && init.j.result.serverInfo.name === 'gohawaii-advisories', 'initialize answers with the key in the URL');
ok((await rpc(ed.key, 'initialize', {}, true)).s === 200, 'initialize answers with the key as a Bearer header');
const tl = await rpc(ed.key, 'tools/list', {});
ok(tl.j.result.tools.length === 6, 'six tools listed');
ok(tl.j.result.tools.every((t) => !/use this when/i.test(t.description) && !/\u2014|\u2013/.test(t.description + t.title)), 'tool text has no "use this when" and no dashes');

// yellow: draft, then post
let d = await tool(ed.key, 'draft_advisory', { level: 'yellow', title: 'High surf ' + tag, body: 'Big swell on north shores.', islands: ['kauai', 'oahu'], hours: 12 });
ok(d.advisory && d.advisory.status === 'draft' && d.advisory.posted_by === ed.name, 'draft saved under the key\'s name');
const yid = d.advisory.id;
let pub = await (await fetch(B + '/gh/public')).json();
ok(!pub.items.some((x) => x.id === yid), 'a draft never reaches visitors');
let p = await tool(ed.key, 'post_advisory', { id: yid });
ok(p.advisory.status === 'live', 'yellow goes live when posted');
await new Promise((r) => setTimeout(r, 300));
pub = await (await fetch(B + '/gh/public')).json();
ok(pub.items.some((x) => x.id === yid && !x.by), 'live yellow reaches visitors without the staff name');

// red: two person rule
d = await tool(ap.key, 'draft_advisory', { level: 'red', title: 'Shark sighting ' + tag, islands: ['maui'] });
const rid = d.advisory.id;
p = await tool(ap.key, 'post_advisory', { id: rid });
ok(p.advisory.status === 'waiting for approval', 'red goes to waiting for approval');
let a = await tool(ap.key, 'approve_advisory', { id: rid });
ok(a.error && /second person/.test(a.error), 'the writer cannot approve their own red');
a = await tool(ed.key, 'approve_advisory', { id: rid });
ok(a.error && /Approver/.test(a.error), 'an Editor cannot approve a red');
const e2 = await tool(ed.key, 'edit_advisory', { id: rid, body: 'Stay out of the water at Kaʻanapali.' });
ok(e2.advisory && e2.advisory.status === 'waiting for approval' && e2.advisory.posted_by === ap.name, 'editing a waiting red keeps it waiting and keeps its writer');
// approver who did not write it: make a red by the editor, approved by the approver
d = await tool(ed.key, 'draft_advisory', { level: 'red', title: 'Tsunami warning test ' + tag, islands: ['hawaii'] });
await tool(ed.key, 'post_advisory', { id: d.advisory.id });
a = await tool(ap.key, 'approve_advisory', { id: d.advisory.id });
ok(a.advisory && a.advisory.status === 'live' && a.advisory.approved_by === ap.name, 'a second person Approver puts the red live');

// county rule
let c = await tool(co.key, 'draft_advisory', { level: 'yellow', title: 'Maui from Kauai ' + tag, islands: ['maui'] });
ok(c.error && /own island/.test(c.error), 'county staff cannot post on another island');
c = await tool(co.key, 'draft_advisory', { level: 'yellow', title: 'Kauai county ' + tag, islands: ['kauai'] });
ok(c.advisory && c.advisory.status === 'draft', 'county staff can draft on their own island');
c = await tool(co.key, 'end_advisory', { id: yid });
ok(c.error && /own island/.test(c.error), 'county staff cannot end a two island advisory');

// edit and end rules
const live = await tool(ed.key, 'edit_advisory', { id: yid, title: 'changed' });
ok(live.error && /End it/.test(live.error), 'a live advisory cannot be edited in place');
ok((await tool(ed.key, 'draft_advisory', { level: 'yellow', title: 'x', islands: ['kauai'], link: 'http://plain' })).error, 'a link must be https');
ok((await tool(ed.key, 'draft_advisory', { level: 'yellow', title: 'x', islands: ['kauai'], hours: 800 })).error, 'more than 30 days is refused');
const end = await tool(ed.key, 'end_advisory', { id: yid });
ok(end.advisory && end.advisory.status === 'ended', 'ending takes it down');
await new Promise((r) => setTimeout(r, 300));
pub = await (await fetch(B + '/gh/public')).json();
ok(!pub.items.some((x) => x.id === yid && x.status !== 'ended'), 'an ended advisory is not live for visitors');
const ls = await tool(ed.key, 'list_advisories', {});
ok(ls.you.name === ed.name && !ls.advisories.some((x) => x.id === yid), 'list shows who is signed in and leaves ended out');
ok((await tool(ed.key, 'list_advisories', { include_ended: true })).advisories.some((x) => x.id === yid), 'include_ended brings it back');

// the Dashboard sees the same log, marked via assistant
const doc = await (await fetch(B + '/gh/doc/notices', { headers: { Authorization: 'Bearer ' + ed.key, Origin: 'http://127.0.0.1:4694' } })).json();
ok(doc.body.log.some((l) => l.id === yid && /via assistant/.test(l.what) && l.who === ed.name), 'Dashboard log names the person and says via assistant');

console.log(fails ? fails + ' FAILED' : 'ALL PASS'); process.exit(fails ? 1 : 0);
