// Going back to an earlier version of the site. The files of that version become a new commit
// on the main branch, and Vercel puts it live like any other push. Nothing is ever removed
// from the history, and people's records are in the database, which this does not touch.
// This file goes along into every version it restores, so it uses nothing else from here.
const crypto = require('crypto');

const env = (k) => String(process.env[k] || '').trim();
const SB = (env('SUPABASE_URL') || env('NEXT_PUBLIC_SUPABASE_URL')).replace(/\/+$/, ''), KEY = env('SUPABASE_SERVICE_ROLE_KEY');
const BRANCH = 'main', LIST = 'updates/versions.json';
// Kept from the newest version whatever is restored: this tool, the history, the Android app.
const KEEP = ['.vercelignore', 'versions.html', 'versions.js', 'sb-config.js', 'CHANGELOG.md', 'CLAUDE.md', 'updates', 'schema.sql', 'android', 'Paisafolio.apk', 'apk.json'];
const SHA = /^[0-9a-f]{40}$/;
const refuse = (status, message) => { throw Object.assign(new Error(message), { status, shown: true }); };

async function sb(path, init = {}) {
  const r = await fetch(SB + path, { ...init, headers: { apikey: KEY, Authorization: 'Bearer ' + KEY, 'Content-Type': 'application/json', ...init.headers } });
  const text = await r.text();
  if (!r.ok) throw new Error('supabase ' + r.status);
  return text ? JSON.parse(text) : null;
}
async function isAdmin(req) {
  const m = /^Bearer\s+(\S+)$/i.exec(String(req.headers.authorization || '').trim());
  if (!m) return false;
  const r = await fetch(SB + '/auth/v1/user', { headers: { apikey: KEY, Authorization: 'Bearer ' + m[1] } });
  const user = r.ok ? await r.json() : null;
  if (!user || !user.id) return false;
  const [p] = await sb('/rest/v1/profiles?select=role&user_id=eq.' + encodeURIComponent(user.id));
  return !!p && p.role === 'admin';
}

// The token, locked with a key made from the server's own.
const lockKey = () => Buffer.from(crypto.hkdfSync('sha256', KEY, 'paisafolio', 'github', 32));
function seal(text) {
  const iv = crypto.randomBytes(12), c = crypto.createCipheriv('aes-256-gcm', lockKey(), iv), body = Buffer.concat([c.update(text, 'utf8'), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), body]).toString('base64');
}
function unseal(secret) {
  try {
    const b = Buffer.from(secret, 'base64'), d = crypto.createDecipheriv('aes-256-gcm', lockKey(), b.subarray(0, 12)).setAuthTag(b.subarray(12, 28));
    return JSON.parse(Buffer.concat([d.update(b.subarray(28)), d.final()]).toString('utf8'));
  } catch { return null; }
}
async function access() {
  const [row] = await sb('/rest/v1/site_secrets?select=secret&name=eq.github');
  return row ? unseal(row.secret) : null;
}

const github = (a) => async (path, body, method) => {
  const r = await fetch('https://api.github.com/repos/' + a.repo + path, {
    method: method || (body ? 'POST' : 'GET'), body: body && JSON.stringify(body), signal: AbortSignal.timeout(20_000),
    headers: { Authorization: 'Bearer ' + a.token, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28', 'User-Agent': 'site-versions', 'Content-Type': 'application/json' },
  });
  if (r.ok) return r.json();
  console.error('[versions] github', r.status, path.slice(0, 60));
  return refuse(502, r.status === 401 ? 'GitHub refused the token. It may have expired: enter a new one.'
    : r.status === 403 || r.status === 404 ? 'The token cannot do that. It needs Contents set to Read and write, for this repository.'
      : r.status === 409 || r.status === 422 ? 'The site changed meanwhile. Try again.' : 'GitHub did not answer. Try again.');
};

// What is on the main branch now. After going back, the commit's own message says which
// version it holds and where the newest one is.
async function head(gh) {
  const { object } = await gh('/git/ref/heads/' + BRANCH), c = await gh('/git/commits/' + object.sha);
  const back = /^Site-Version: (\S+)\nNewest: ([0-9a-f]{40})$/m.exec(c.message);
  return { sha: object.sha, author: c.author, back: back ? back[1] : null, newest: back ? back[2] : object.sha };
}
const rootOf = async (gh, sha) => (await gh('/git/trees/' + sha)).tree;
const pick = (tree, path) => tree.find((e) => e.path === path);
const bare = ({ path, mode, type, sha }) => ({ path, mode, type, sha });
const text = async (gh, sha) => Buffer.from((await gh('/git/blobs/' + sha)).content, 'base64').toString('utf8');

async function restore(gh, now, sha, version) {
  const [newest, old] = await Promise.all([rootOf(gh, now.newest), rootOf(gh, sha)]);
  const [newApi, oldApi, page] = await Promise.all([rootOf(gh, pick(newest, 'api').sha), rootOf(gh, pick(old, 'api').sha), text(gh, pick(old, 'index.html').sha)]);
  const tool = '<script defer src="versions.js"></script>';
  const [api, index] = await Promise.all([
    gh('/git/trees', { tree: [...oldApi.filter((e) => e.path !== 'versions.js'), pick(newApi, 'versions.js')].map(bare) }),
    gh('/git/blobs', { content: page.includes(tool) ? page : page.replace(/<\/body>/i, () => tool + '\n</body>'), encoding: 'utf-8' }),
  ]);
  const own = new Set([...KEEP, 'api', 'index.html']);
  const { sha: tree } = await gh('/git/trees', { tree: [
    ...old.filter((e) => !own.has(e.path)), ...newest.filter((e) => KEEP.includes(e.path)),
    { path: 'api', mode: '040000', type: 'tree', sha: api.sha }, { path: 'index.html', mode: '100644', type: 'blob', sha: index.sha },
  ].map(bare) });
  return { tree, message: 'Go back to version ' + version + '\n\nSite-Version: ' + version + '\nNewest: ' + now.newest };
}

const ACTIONS = {
  async state() {
    const a = await access();
    if (!a) return { ready: false, repo: [env('VERCEL_GIT_REPO_OWNER'), env('VERCEL_GIT_REPO_SLUG')].filter(Boolean).join('/') };
    const now = await head(github(a));
    return { ready: true, repo: a.repo, back: now.back };
  },
  async connect(body) {
    const a = { repo: String(body.repo || '').trim().replace(/^https:\/\/github\.com\//, '').replace(/(\.git|\/)$/, ''), token: String(body.token || '').trim() };
    if (!/^[\w.-]{1,60}\/[\w.-]{1,100}$/.test(a.repo)) refuse(400, 'Write the repository as owner/name.');
    if (!/^[\w-]{20,300}$/.test(a.token)) refuse(400, 'That does not look like a GitHub token.');
    const gh = github(a), now = await head(gh);
    if (!pick(await rootOf(gh, now.newest), 'versions.html')) refuse(400, 'That repository does not hold this site.');
    // Proves it may write: a loose blob that nothing points to.
    await gh('/git/blobs', { content: 'ok', encoding: 'utf-8' });
    await sb('/rest/v1/site_secrets?on_conflict=name', { method: 'POST', headers: { Prefer: 'resolution=merge-duplicates,return=minimal' }, body: JSON.stringify({ name: 'github', secret: seal(JSON.stringify(a)), updated_at: new Date().toISOString() }) });
    return { ready: true, repo: a.repo, back: now.back };
  },
  async disconnect() {
    await sb('/rest/v1/site_secrets?name=eq.github', { method: 'DELETE' });
    return { ready: false };
  },
  // `version` is one from the list, or 'newest'.
  async go(body) {
    const a = await access() || refuse(400, 'Connect GitHub first.'), gh = github(a), now = await head(gh), version = String(body.version || '');
    let next;
    if (version === 'newest') {
      if (!now.back) refuse(400, 'The newest version is already live.');
      next = { tree: (await gh('/git/commits/' + now.newest)).tree.sha, message: 'Back to the newest version' };
    } else {
      if (version === now.back) refuse(400, 'That version is already live.');
      const updates = await rootOf(gh, pick(await rootOf(gh, now.newest), 'updates').sha);
      const known = JSON.parse(await text(gh, pick(updates, LIST.split('/')[1]).sha)).find((v) => v.v === version && SHA.test(v.sha));
      next = await restore(gh, now, (known || refuse(400, 'That version is not in the list.')).sha, version);
    }
    const c = await gh('/git/commits', { ...next, parents: [now.sha], author: { name: now.author.name, email: now.author.email, date: new Date().toISOString() } });
    await gh('/git/refs/heads/' + BRANCH, { sha: c.sha, force: false }, 'PATCH');
    console.log('[versions]', version);
    return { ok: true, back: version === 'newest' ? null : version };
  },
};

// Bursts from one address, per instance.
const seen = new Map();
function often(req) {
  const ip = String(req.headers['x-real-ip'] || req.headers['x-forwarded-for'] || '').split(',')[0].trim(), t = Date.now();
  let b = seen.get(ip);
  if (!b || t - b.t > 60_000) { if (seen.size > 2000) seen.clear(); seen.set(ip, b = { t, n: 0 }); }
  return ++b.n > 30;
}
module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  const say = (status, body) => res.status(status).json(body);
  if (req.method !== 'POST') return say(405, { error: 'POST only.' });
  try {
    if (req.headers.origin && new URL(req.headers.origin).host !== req.headers.host) return say(403, { error: 'Origin not allowed.' });
    if (often(req)) return say(429, { error: 'Too many requests. Try again in a minute.' });
    if (!SB || !KEY) return say(503, { error: 'This is not set up on this deployment.' });
    if (!(await isAdmin(req))) return say(403, { error: 'This is for admins only. Sign in to Paisafolio as an admin first.' });
    const body = (typeof req.body === 'string' ? JSON.parse(req.body) : req.body) || {}, action = String(body.action || '');
    if (!Object.hasOwn(ACTIONS, action)) return say(400, { error: 'Unknown action.' });
    return say(200, await ACTIONS[action](body));
  } catch (e) {
    if (e.shown) return say(e.status, { error: e.message });
    console.error('[versions]', String(e.message).slice(0, 200));
    return say(502, { error: 'Something went wrong. Try again.' });
  }
};
