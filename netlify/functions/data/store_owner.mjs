// Who is asking? Shared by the store import and the business connector.
// The token is checked by Supabase itself (/auth/v1/user), never by us. A token that Supabase gave to another app (ChatGPT, Claude)
// carries a client_id. Such a token may only read totals through the business connector, and a dashboard session may not be used there.

export const SB = 'https://arndnljtmjfsnzcpcuen.supabase.co';
export const SB_KEY = 'sb_publishable_riEPrtz2STeoz0vq4HKIdA_3Tu8a3Um';   // the public key, as in p.html

export function claimsOf(auth) {
  const m = /^Bearer ([\w-]+\.([\w-]+)\.[\w-]+)$/.exec(auth || '');
  if (!m || m[1].length > 8192) return null;
  try { return JSON.parse(Buffer.from(m[2], 'base64url').toString('utf8')); } catch { return null; }
}

// The id of the person behind the token, or null. `app` says which kind of token is allowed.
export async function personOf(auth, { app = false, get = fetch } = {}) {
  const c = claimsOf(auth);
  if (!c || !!c.client_id !== app) return null;
  const r = await get(`${SB}/auth/v1/user`, { headers: { apikey: SB_KEY, Authorization: auth } });
  if (r.status >= 500) throw new Error('auth_down');
  const id = r.ok ? (await r.json())?.id : null;
  return /^[0-9a-f-]{36}$/.test(id || '') ? id : null;
}

// Does this person own a shop or a property with us? The owner filter matters: a live partner's row can be read by anybody.
export async function hasPartner(auth, id, get = fetch) {
  const r = await get(`${SB}/rest/v1/partners?select=id&owner=eq.${id}&limit=1`, { headers: { apikey: SB_KEY, Authorization: auth } });
  const rows = r.ok ? await r.json() : [];
  return Array.isArray(rows) && rows.length > 0;
}
