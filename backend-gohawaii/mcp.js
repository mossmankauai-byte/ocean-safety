// GoHawaii assistant connector: an MCP server (streamable HTTP, stateless, JSON responses) on the
// GoHawaii backend, so signed-in staff can read and change advisories from ChatGPT or Claude.
//
// Add it by URL: https://<worker>/mcp/<staff key>. The key is the person: every change is saved under
// their name, with their role and island, through the same rules as the Dashboard (vetNotices):
//   - a red advisory goes live only when an Approver who did not write it approves it
//   - county staff change only their own island
//   - a save made on an old copy is retried on the current one, never written over it
// Every change is marked "via assistant" in the Dashboard log and the server audit.
// Treat the connector URL like the key: turning the key off (POST /gh/admin/staff {"off": key}) cuts it.
//
// Advisories only. Places, visitor totals and the audit stay in the Dashboard.

const PROTOCOL = '2025-06-18';
const SERVER = { name: 'gohawaii-advisories', title: 'GoHawaii advisories', version: '1.0.0' };
const ISL = { kauai: 'Kauaʻi', oahu: 'Oʻahu', maui: 'Maui', hawaii: 'Hawaiʻi Island' };
const LEVELS = { red: 'Red', yellow: 'Yellow', info: 'Info' };
const SHOWS = {
  red: 'Red: full screen when a visitor opens the app on that island, and they tap "I understand" to go on.',
  yellow: 'Yellow: a bar at the top of the app, plus one pop-up per visit.',
  info: 'Info: shows on the GoHawaii page of the app only.',
};
const VIA = ' (via assistant)';
const INSTRUCTIONS = 'GoHawaii advisories are the notices visitors see in the GoHawaii version of the OceanSafety app '
  + 'on Kauaʻi, Oʻahu, Maui and Hawaiʻi Island. This connector lists, drafts, posts, approves, edits and ends them '
  + 'for the signed-in staff member. A new advisory starts as a draft: show the person the draft and how it will '
  + 'appear, and post it only after they say yes. A red advisory goes live only when a different staff member '
  + 'with the Approver role approves it. Never describe a beach or the ocean as safe.';

const ISLAND_LIST = { type: 'array', items: { type: 'string', enum: Object.keys(ISL) }, minItems: 1, description: 'kauai, oahu, maui, hawaii (Hawaiʻi Island)' };
const ID = { type: 'string', description: 'Advisory id, as listed' };
const FIELDS = {
  title: { type: 'string', maxLength: 120, description: 'Headline visitors read first' },
  body: { type: 'string', maxLength: 600, description: 'What is happening and what to do' },
  where: { type: 'string', maxLength: 120, description: 'Place in words, for example "Hanalei Bay to Haʻena"' },
  beaches: { type: 'array', items: { type: 'string' }, description: 'Optional OceanSafe beach ids it applies to' },
  link: { type: 'string', description: 'Optional https link for more detail' },
  starts_in_hours: { type: 'number', minimum: 0, maximum: 720, description: 'Hours from now until it shows. 0 or left out: as soon as it is posted' },
  hours: { type: 'number', minimum: 1, maximum: 720, description: 'How long it runs, in hours. Default 24, at most 720 (30 days)' },
};
const W = { readOnlyHint: false, destructiveHint: false, openWorldHint: false };
const TOOLS = [
  {
    name: 'list_advisories', title: 'List GoHawaii advisories',
    description: 'Returns the GoHawaii advisories with id, level, status (draft, waiting for approval, scheduled, live, ended), '
      + 'headline, text, islands, start and end in Hawaiʻi time, who posted and who approved, plus the signed-in staff member\'s name, role and island.',
    inputSchema: { type: 'object', properties: { island: { type: 'string', enum: Object.keys(ISL) }, include_ended: { type: 'boolean' } }, additionalProperties: false },
    annotations: { readOnlyHint: true, openWorldHint: false },
  },
  {
    name: 'draft_advisory', title: 'Draft a GoHawaii advisory',
    description: 'Saves a new advisory as a draft that visitors do not see yet. Returns the draft with its id and how it will appear in the app at its level.',
    inputSchema: {
      type: 'object',
      properties: Object.assign({ level: { type: 'string', enum: Object.keys(LEVELS), description: 'red, yellow or info' }, islands: ISLAND_LIST }, FIELDS),
      required: ['level', 'title', 'islands'], additionalProperties: false,
    },
    annotations: W,
  },
  {
    name: 'post_advisory', title: 'Post a GoHawaii advisory',
    description: 'Posts a draft. Yellow and info go live in the app at their start time. Red goes to waiting for approval. Returns the advisory with its new status.',
    inputSchema: { type: 'object', properties: { id: ID }, required: ['id'], additionalProperties: false },
    annotations: W,
  },
  {
    name: 'approve_advisory', title: 'Approve a red GoHawaii advisory',
    description: 'Approves a red advisory that is waiting for approval and puts it live. Works only for an Approver who did not write it. Returns the advisory.',
    inputSchema: { type: 'object', properties: { id: ID }, required: ['id'], additionalProperties: false },
    annotations: W,
  },
  {
    name: 'edit_advisory', title: 'Edit a GoHawaii advisory',
    description: 'Changes the headline, text, place, level, link or times of a draft or of an advisory waiting for approval. Returns the changed advisory.',
    inputSchema: {
      type: 'object',
      properties: Object.assign({ id: ID, level: { type: 'string', enum: Object.keys(LEVELS) }, islands: ISLAND_LIST }, FIELDS),
      required: ['id'], additionalProperties: false,
    },
    annotations: W,
  },
  {
    name: 'end_advisory', title: 'End a GoHawaii advisory',
    description: 'Takes an advisory down now, whatever its status. Visitors stop seeing it. Returns the ended advisory.',
    inputSchema: { type: 'object', properties: { id: ID }, required: ['id'], additionalProperties: false },
    annotations: { readOnlyHint: false, destructiveHint: true, openWorldHint: false },
  },
];

function hst(t) {
  if (!t) return null;
  const d = new Date(Date.parse(t) - 10 * 3600e3);
  if (!isFinite(d)) return null;
  const h = d.getUTCHours(), m = String(d.getUTCMinutes()).padStart(2, '0');
  return d.toISOString().slice(0, 10) + ' ' + ((h % 12) || 12) + ':' + m + (h < 12 ? ' am' : ' pm') + ' HST';
}
function statusOf(it) {
  if (it.status === 'pending') return 'waiting for approval';
  if (it.status === 'draft') return 'draft';
  if (it.status === 'ended' || (it.ends && Date.parse(it.ends) <= Date.now())) return 'ended';
  if (it.starts && Date.parse(it.starts) > Date.now()) return 'scheduled';
  return 'live';
}
function view(it) {
  return {
    id: it.id, level: it.level, status: statusOf(it), title: it.title, body: it.body || '', where: it.where || '',
    islands: (it.islands || []).map((i) => ISL[i] || i), beaches: it.beaches || [], link: it.link || '',
    starts: hst(it.starts), ends: hst(it.endedAt || it.ends), posted_by: it.by || '', approved_by: it.approvedBy || '',
    how_it_shows: SHOWS[it.level] || '',
  };
}
const uid = () => 's' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const bad = (m) => ({ error: m });

// Applies the fields an assistant sent to an advisory. Returns an error string or ''.
function apply(it, a, fresh) {
  if (a.level !== undefined) { if (!LEVELS[a.level]) return 'Level is red, yellow or info.'; it.level = a.level; }
  if (a.title !== undefined) { const t = String(a.title).trim().slice(0, 120); if (!t) return 'Add a headline.'; it.title = t; }
  if (a.body !== undefined) it.body = String(a.body).trim().slice(0, 600);
  if (a.where !== undefined) it.where = String(a.where).trim().slice(0, 120);
  if (a.islands !== undefined) {
    const isl = (Array.isArray(a.islands) ? a.islands : []).filter((i) => ISL[i]);
    if (!isl.length) return 'Pick at least one island: kauai, oahu, maui or hawaii.';
    it.islands = [...new Set(isl)];
  }
  if (a.beaches !== undefined) it.beaches = (Array.isArray(a.beaches) ? a.beaches : []).map(String).filter((b) => /^[a-z0-9_-]{1,40}$/.test(b)).slice(0, 40);
  if (a.link !== undefined) { const l = String(a.link).trim(); if (l && !/^https:\/\/[^\s]+$/i.test(l)) return 'The link has to start with https://'; it.link = l; }
  if (fresh || a.starts_in_hours !== undefined || a.hours !== undefined) {
    const was = it.starts ? Date.parse(it.starts) : Date.now(), wasLen = it.ends && it.starts ? Date.parse(it.ends) - Date.parse(it.starts) : 24 * 3600e3;
    const st = a.starts_in_hours !== undefined ? Date.now() + Math.max(0, +a.starts_in_hours || 0) * 3600e3 : (fresh ? Date.now() : was);
    const len = a.hours !== undefined ? (+a.hours || 0) * 3600e3 : wasLen;
    if (!(len >= 3600e3)) return 'An advisory runs at least one hour.';
    if (len > 30 * 24 * 3600e3) return 'Advisories run 30 days at most. Post a new one if it is still true then.';
    it.starts = new Date(st).toISOString(); it.ends = new Date(st + len).toISOString();
  }
  return '';
}

const WHY = {
  red_needs_approver: 'A red advisory goes live only when someone with the Approver role approves it.',
  red_needs_second_person: 'A red advisory needs a second person to approve it. The person who wrote it cannot.',
  county_island: 'County staff can change advisories on their own island only.',
};

// Read, change, write, with a retry if someone else saved in between.
async function change(req, env, H, me, fn) {
  for (let i = 0; i < 3; i++) {
    const cur = await H.readDoc(env, 'notices');
    const body = { items: (cur.body.items || []).map((x) => Object.assign({}, x)), hta: cur.body.hta || {}, log: (cur.body.log || []).slice() };
    const r = fn(body);
    if (r.error) return r;
    const v = H.vetNotices(cur.body, body, me);
    if (v.error) return bad(WHY[v.error] || 'The server refused that change (' + v.error + ').');
    const w = await H.writeDoc(req, env, 'notices', v.body, cur.ver, me, 'saved via assistant', r.note);
    if (w) { const it = v.body.items.find((x) => x.id === r.id); return { advisory: it ? view(it) : null, message: r.message }; }
  }
  return bad('Someone else kept saving at the same moment. Try again.');
}
function find(body, id) { return body.items.find((x) => x && x.id === id && x.kind === 'advisory'); }
function logIt(body, what, it) { body.log.push({ at: new Date().toISOString(), who: '', what: (what + VIA).slice(0, 60), id: it.id, title: it.title }); }

async function callTool(req, env, H, me, name, a) {
  if (name === 'list_advisories') {
    const cur = await H.readDoc(env, 'notices');
    let items = (cur.body.items || []).filter((x) => x && x.kind === 'advisory');
    if (a.island) items = items.filter((x) => (x.islands || []).indexOf(a.island) >= 0);
    if (!a.include_ended) items = items.filter((x) => statusOf(x) !== 'ended');
    items.sort((x, y) => String(y.created || '').localeCompare(String(x.created || '')));
    return { you: { name: me.name, role: me.role, org: H.orgLabel(me.org) }, count: items.length, advisories: items.slice(0, 60).map(view) };
  }
  if (name === 'draft_advisory') {
    const it = { id: uid(), kind: 'advisory', src: 'staff', srcName: 'GoHawaii', level: 'yellow', title: '', body: '', where: '', islands: [], beaches: [], link: '',
      sent: H.nowIso(), created: H.nowIso(), status: 'draft', sample: false, from: 'assistant' };
    const e = apply(it, a, true);
    if (e) return bad(e);
    return change(req, env, H, me, (body) => { body.items.push(it); logIt(body, 'Saved draft', it); return { id: it.id, note: 'draft ' + it.id,
      message: 'Saved as a draft. Visitors do not see it. Show it to the person and post it when they say yes.' + (it.level === 'red' ? ' Red needs a second person with the Approver role after it is posted.' : '') }; });
  }
  const id = String(a.id || '');
  return change(req, env, H, me, (body) => {
    const it = find(body, id);
    if (!it) return bad('No advisory has the id "' + id + '". List the advisories to see the ids.');
    const s = statusOf(it);
    if (name === 'post_advisory') {
      if (it.status !== 'draft') return bad('Only a draft can be posted. This one is ' + s + '.');
      if (it.level === 'red') { it.status = 'pending'; logIt(body, 'Sent red advisory for approval', it); return { id, note: 'post ' + id, message: 'Sent for approval. A different staff member with the Approver role has to approve it before visitors see it.' }; }
      it.status = 'live'; it.sent = H.nowIso(); logIt(body, 'Posted ' + it.level + ' advisory', it);
      return { id, note: 'post ' + id, message: Date.parse(it.starts) > Date.now() ? 'Posted. It shows in the app from ' + hst(it.starts) + '.' : 'Posted. It is live in the app now.' };
    }
    if (name === 'approve_advisory') {
      if (it.status !== 'pending') return bad('Only a red advisory waiting for approval can be approved. This one is ' + s + '.');
      if (me.role !== 'Approver') return bad(WHY.red_needs_approver);
      if (it.by === me.name) return bad(WHY.red_needs_second_person);
      it.status = 'live'; it.approvedAt = H.nowIso(); logIt(body, 'Approved red advisory', it);
      return { id, note: 'approve ' + id, message: 'Approved. It is live in the app' + (Date.parse(it.starts) > Date.now() ? ' from ' + hst(it.starts) : ' now') + '.' };
    }
    if (name === 'edit_advisory') {
      if (it.status !== 'draft' && it.status !== 'pending') return bad('Only a draft or an advisory waiting for approval can be edited. This one is ' + s + '. End it and draft a new one instead.');
      const e = apply(it, a, false);
      if (e) return bad(e);
      if (it.status === 'pending' && it.level !== 'red') it.status = 'draft';
      logIt(body, 'Edited advisory', it);
      return { id, note: 'edit ' + id, message: it.status === 'draft' ? 'Saved. It is a draft; post it when the person says yes.' : 'Saved. It is still waiting for approval.' };
    }
    if (name === 'end_advisory') {
      if (s === 'ended') return bad('That advisory has already ended.');
      it.status = 'ended'; it.endedAt = H.nowIso(); logIt(body, 'Ended advisory', it);
      return { id, note: 'end ' + id, message: 'Ended. Visitors no longer see it.' };
    }
    return bad('Unknown tool.');
  });
}

const HEADERS = {
  'content-type': 'application/json; charset=utf-8',
  'access-control-allow-origin': '*',
  'access-control-allow-headers': 'content-type, mcp-protocol-version, mcp-session-id, authorization',
  'access-control-allow-methods': 'POST, GET, OPTIONS',
  'cache-control': 'no-store',
};
const reply = (body, status) => new Response(body == null ? null : JSON.stringify(body), { status: status || 200, headers: HEADERS });
const ok = (id, result) => ({ jsonrpc: '2.0', id, result });
const fail = (id, code, message) => ({ jsonrpc: '2.0', id: id == null ? null : id, error: { code, message } });

export async function mcp(req, env, H) {
  if (req.method === 'OPTIONS') return reply(null, 204);
  const p = new URL(req.url).pathname;
  const a = req.headers.get('Authorization') || '';
  const key = p.indexOf('/mcp/') === 0 ? decodeURIComponent(p.slice(5)).trim() : (a.startsWith('Bearer ') ? a.slice(7).trim() : '');
  const me = await H.staffForKey(env, key);
  if (!me) return reply(fail(null, -32001, 'Sign in: add this connector with your own GoHawaii staff link.'), 401);
  if (req.method === 'GET') return reply(Object.assign({}, SERVER, { about: INSTRUCTIONS, signed_in_as: me.name + ', ' + me.role + ', ' + H.orgLabel(me.org), tools: TOOLS.map((t) => t.name) }));
  if (req.method !== 'POST') return reply(fail(null, -32600, 'Use POST'), 405);
  let msg;
  try { msg = await req.json(); } catch (e) { return reply(fail(null, -32700, 'Parse error'), 400); }
  const one = async (m) => {
    const { id, method, params = {} } = m || {};
    if (id === undefined) return null;
    if (method === 'initialize') return ok(id, { protocolVersion: params.protocolVersion || PROTOCOL, capabilities: { tools: { listChanged: false } }, serverInfo: SERVER, instructions: INSTRUCTIONS });
    if (method === 'ping') return ok(id, {});
    if (method === 'tools/list') return ok(id, { tools: TOOLS });
    if (method === 'tools/call') {
      if (!TOOLS.some((t) => t.name === params.name)) return fail(id, -32602, 'Unknown tool: ' + params.name);
      const data = await callTool(req, env, H, me, params.name, params.arguments || {});
      const isError = !!(data && data.error);
      console.log(JSON.stringify({ mcp: params.name, org: me.org, isError }));
      return ok(id, { content: [{ type: 'text', text: JSON.stringify(data) }], structuredContent: data, isError });
    }
    return fail(id, -32601, 'Method not found: ' + method);
  };
  if (Array.isArray(msg)) { const out = (await Promise.all(msg.map(one))).filter(Boolean); return out.length ? reply(out) : reply(null, 202); }
  const out = await one(msg);
  return out ? reply(out) : reply(null, 202);
}
