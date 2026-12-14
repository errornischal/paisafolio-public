// Service-role Supabase access for server routes, plus the caller's identity.
// The service key never leaves the server; nothing the client says about itself is trusted.

const SUPABASE_URL = (process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL || '').trim().replace(/\/+$/, '');
const SERVICE_KEY = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();

function configured() { return !!(SUPABASE_URL && SERVICE_KEY); }

function bearerFrom(req) {
  const h = req.headers.authorization || '';
  const m = /^Bearer\s+(\S+)$/i.exec(String(h).trim());
  return m ? m[1] : '';
}

async function sb(path, init) {
  return fetch(SUPABASE_URL + path, {
    ...init,
    headers: {
      apikey: SERVICE_KEY, Authorization: 'Bearer ' + SERVICE_KEY, 'Content-Type': 'application/json',
      ...((init && init.headers) || {}),
    },
  });
}

async function sbJson(path, init) {
  const r = await sb(path, init);
  const t = await r.text();
  if (!r.ok) { const e = new Error('supabase ' + r.status + ': ' + t.slice(0, 160)); e.status = r.status; throw e; }
  return t ? JSON.parse(t) : null;
}

// Verifies the access token with Supabase, then reads the role with the service role.
async function caller(req) {
  const token = bearerFrom(req);
  if (!token) return null;
  const r = await fetch(SUPABASE_URL + '/auth/v1/user', { headers: { apikey: SERVICE_KEY, Authorization: 'Bearer ' + token } });
  if (!r.ok) return null;
  const u = await r.json();
  if (!u || !u.id) return null;
  const rows = await sbJson('/rest/v1/profiles?select=role&user_id=eq.' + encodeURIComponent(u.id));
  return { id: u.id, email: u.email || '', role: (rows && rows[0] && rows[0].role) || 'user' };
}

// Same-origin only: a browser page on another site gets nothing.
function foreignOrigin(req) {
  const o = req.headers.origin;
  if (!o) return false;
  try { return new URL(o).host !== String(req.headers.host || ''); } catch (e) { return true; }
}

module.exports = { configured, sb, sbJson, caller, foreignOrigin };
