// Supabase with the service role, for server routes only. Nothing a client says about
// itself is trusted: the caller is whoever their access token proves.
const URL_ = String(process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL || '').trim().replace(/\/+$/, '');
const KEY = String(process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();

const configured = () => !!(URL_ && KEY);

const sb = (path, init = {}) => fetch(URL_ + path, {
  ...init,
  headers: { apikey: KEY, Authorization: 'Bearer ' + KEY, 'Content-Type': 'application/json', ...init.headers },
});
async function sbJson(path, init) {
  const r = await sb(path, init), text = await r.text();
  if (!r.ok) throw Object.assign(new Error('supabase ' + r.status + ': ' + text.slice(0, 160)), { status: r.status });
  return text ? JSON.parse(text) : null;
}

// Tables, through PostgREST. `query` is its filter string.
const select = async (table, columns, query = '') => (await sbJson('/rest/v1/' + table + '?select=' + columns + (query && '&' + query))) || [];
const write = (method, table, query, body, prefer = 'return=minimal') =>
  sbJson('/rest/v1/' + table + (query && '?' + query), { method, headers: { Prefer: prefer }, ...(body ? { body: JSON.stringify(body) } : {}) });
const remove = (table, query) => write('DELETE', table, query);
const upsert = (table, conflict, rows) => write('POST', table, conflict && 'on_conflict=' + conflict, rows, 'resolution=merge-duplicates,return=minimal');
const isIn = (column, values) => column + '=in.(' + values.map(encodeURIComponent).join(',') + ')';

async function caller(req) {
  const m = /^Bearer\s+(\S+)$/i.exec(String(req.headers.authorization || '').trim());
  if (!m) return null;
  const r = await fetch(URL_ + '/auth/v1/user', { headers: { apikey: KEY, Authorization: 'Bearer ' + m[1] } });
  const user = r.ok ? await r.json() : null;
  if (!user || !user.id) return null;
  const [profile] = await select('profiles', 'role', 'user_id=eq.' + encodeURIComponent(user.id));
  return { id: user.id, role: (profile && profile.role) || 'user' };
}

module.exports = { configured, sb, sbJson, select, write, remove, upsert, isIn, caller };
