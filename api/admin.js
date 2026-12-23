// Admin actions. Every call proves the caller is signed in and has profiles.role = 'admin'.
const { foreignOrigin, limited, bodyOf } = require('./_http.js');
const { configured, sb, sbJson, select, write, remove, upsert, caller } = require('./_sb.js');
const { pushTo } = require('./_push.js');
const web = require('./_webpush.js');
const fcm = require('./_fcm.js');
const { cleanLook } = require('./_look.js');
const { PROVIDERS, ask, listModels, redact } = require('./_providers.js');
const { seal, unseal, cleanSettings, forget, report } = require('./_pool.js');

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const clean = (s, n) => String(s || '').replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, n);
const refuse = (status, message) => { throw Object.assign(new Error(message), { status, shown: true }); };
const userId = (body) => (UUID.test(String(body.userId || '')) ? body.userId : refuse(400, 'Bad user.'));
const title = (body) => clean(body.title, 80) || refuse(400, 'Add a title.');

async function allUsers() {
  const all = [];
  for (let page = 1; page <= 20; page++) {
    const { users = [] } = await sbJson('/auth/v1/admin/users?per_page=200&page=' + page);
    all.push(...users);
    if (users.length < 200) break;
  }
  return all;
}
const usage = () => sbJson('/rest/v1/rpc/admin_user_counts', { method: 'POST', body: '{}' });
const providersOf = (u) => (u.app_metadata && u.app_metadata.providers) || [];

// Devices that get notifications, and the Android ones by app version.
async function installedApps() {
  const devices = await select('push_devices', 'platform,app_version'), versions = {};
  const android = devices.filter((d) => d.platform === 'android');
  for (const d of android) versions[d.app_version || 'older'] = (versions[d.app_version || 'older'] || 0) + 1;
  return { web: devices.length - android.length, android: android.length, versions, latest: require('../apk.json').versionName };
}

const AI_COLUMNS = 'id,provider,name,model,tail,active,uses,last_ok,last_error,last_error_at,rest_until';
const aiId = (body) => (Number.isSafeInteger(Number(body.id)) && Number(body.id) > 0 ? Number(body.id) : refuse(400, 'Bad key.'));
const aiProvider = (body) => (Object.hasOwn(PROVIDERS, String(body.provider)) ? String(body.provider) : refuse(400, 'Pick a provider.'));
const aiSecret = (body) => (/^\S{8,400}$/.test(String(body.key).trim()) ? String(body.key).trim() : refuse(400, 'That does not look like an API key.'));
async function savedKey(body) {
  const [k] = await select('ai_keys', 'id,provider,model,secret', 'id=eq.' + aiId(body));
  const key = k && unseal(k.secret, k.provider);
  return key ? { id: k.id, provider: k.provider, model: k.model, key } : refuse(400, k ? 'The server can no longer open this key. Enter it again.' : 'That key is gone.');
}

const ACTIONS = {
  async overview() {
    const [users, counts, posts, apps] = await Promise.all([allUsers(), usage(), select('announcements', 'id', 'active=is.true'), installedApps()]);
    const within = (time, days) => !!time && Date.now() - Date.parse(time) < days * 864e5;
    const lastWrite = new Map(counts.map((c) => [c.user_id, c.last_write]));
    const count = (test) => users.filter(test).length, sum = (key) => counts.reduce((n, c) => n + (c[key] || 0), 0);
    return {
      users: users.length, new7: count((u) => within(u.created_at, 7)), new30: count((u) => within(u.created_at, 30)),
      active7: count((u) => within(u.last_sign_in_at, 7) || within(lastWrite.get(u.id), 7)),
      google: count((u) => providersOf(u).includes('google')), unconfirmed: count((u) => !u.email_confirmed_at),
      devices: sum('devices'), assets: sum('assets'), tx: sum('tx'), spends: sum('spends'), debts: sum('debts'),
      apps, announcements: posts.length, push: web.configured() || fcm.configured(),
    };
  },

  async users() {
    const [users, counts, profiles] = await Promise.all([allUsers(), usage(), select('profiles', 'user_id,full_name,username,role')]);
    const byUser = (rows) => new Map(rows.map((r) => [r.user_id, r]));
    const used = byUser(counts), known = byUser(profiles);
    return {
      users: users.map((u) => {
        const c = used.get(u.id) || {}, p = known.get(u.id) || {};
        return {
          id: u.id, email: u.email || '', name: p.full_name || (u.user_metadata && u.user_metadata.full_name) || '', handle: p.username || '',
          role: p.role || 'user', providers: providersOf(u), confirmed: !!u.email_confirmed_at, created: u.created_at,
          lastSignIn: u.last_sign_in_at, lastWrite: c.last_write || null,
          assets: c.assets || 0, tx: c.tx || 0, spends: c.spends || 0, debts: c.debts || 0, devices: c.devices || 0,
        };
      }).sort((a, b) => Date.parse(b.created) - Date.parse(a.created)),
    };
  },

  async setRole(body, me) {
    const id = userId(body), role = body.role === 'admin' ? 'admin' : 'user';
    if (role === 'user' && id === me.id && (await select('profiles', 'user_id', 'role=eq.admin')).length <= 1) {
      refuse(400, 'You are the only admin. Make someone else admin first.');
    }
    await write('PATCH', 'profiles', 'user_id=eq.' + id, { role });
    const [row] = await select('profiles', 'role', 'user_id=eq.' + id);
    return row ? { ok: true, role: row.role } : refuse(404, 'That user has no profile yet. Ask them to open the app once.');
  },

  async deleteUser(body, me) {
    const id = userId(body);
    if (id === me.id) refuse(400, 'You cannot delete your own account here.');
    const r = await sb('/auth/v1/admin/users/' + id, { method: 'DELETE' });
    if (!r.ok) refuse(502, 'Supabase refused the delete (' + r.status + ').');
    console.log('[admin] user deleted by', me.id);
    return { ok: true };
  },

  announcements: async () => ({ announcements: await select('announcements', 'id,title,body,active,created_at', 'order=created_at.desc&limit=50') }),

  async announce(body, me) {
    const post = { title: title(body), body: clean(body.body, 500) };
    const [announcement] = await write('POST', 'announcements', '', { ...post, created_by: me.id }, 'return=representation');
    const push = body.push ? await pushTo({ kind: 'news', msg: { ...post, tag: 'news' } }) : null;
    return { ok: true, announcement, push };
  },

  async setAnnouncement(body) {
    const id = parseInt(body.id, 10);
    if (!(id > 0)) refuse(400, 'Bad announcement.');
    await (body.remove ? remove('announcements', 'id=eq.' + id) : write('PATCH', 'announcements', 'id=eq.' + id, { active: !!body.active }));
    return { ok: true };
  },

  // The site look. Publishing always adds a row, so every earlier look can come back.
  looks: async () => ({ looks: await select('site_look', 'id,look,note,created_at', 'order=id.desc&limit=20') }),
  async saveLook(body, me) {
    const { look, error } = cleanLook(body.look);
    if (error) refuse(400, error);
    const [row] = await write('POST', 'site_look', '', { look, note: clean(body.note, 80), created_by: me.id }, 'return=representation');
    return { ok: true, id: row.id, look: row.look };
  },

  // FOLIO'S BUILT-IN AI. A saved key never comes back: only its last four characters do.
  async ai() {
    const day = new Date(Date.now() + 345 * 60_000).toISOString().slice(0, 10);   // Nepal's day, as in ai_take
    const [[row], keys, used] = await Promise.all([
      select('ai_settings', 'data'), select('ai_keys', AI_COLUMNS, 'order=position,id'),
      select('ai_usage', 'day,who,n', 'day=gte.' + new Date(Date.parse(day) - 6 * 864e5).toISOString().slice(0, 10) + '&limit=5000'),
    ]);
    const today = used.filter((u) => u.day === day), asked = today.filter((u) => u.who !== 'all' && !u.who.startsWith('cat:') && u.n);
    return {
      settings: cleanSettings(row && row.data), keys,
      today: { answers: asked.reduce((n, u) => n + u.n, 0), people: asked.length, all: (today.find((u) => u.who === 'all') || { n: 0 }).n },
      week: used.filter((u) => u.who === 'all').reduce((n, u) => n + u.n, 0),
    };
  },
  async saveAiSettings(body) {
    const data = cleanSettings(body.settings);
    await upsert('ai_settings', 'id', { id: true, data, updated_at: new Date().toISOString() });
    forget();
    return { settings: data };
  },
  // The models a key can use, for a new key or a saved one.
  async aiModels(body) {
    const k = body.key ? { provider: aiProvider(body), key: aiSecret(body) } : await savedKey(body);
    try { return { models: (await listModels(k.provider, k.key)).slice(0, 400) }; } catch (e) {
      return refuse(400, e.status === 401 || e.status === 403 || e.status === 400 ? 'That key was refused. Check it and try again.' : e.status === 429 ? 'That key has reached its limit for now. Try again later.' : 'Could not reach that provider. Try again.');
    }
  },
  async saveAiKey(body) {
    const provider = aiProvider(body), model = String(body.model || '').trim(), fresh = body.key ? aiSecret(body) : null;
    if (!/^[\w.:/@+-]{1,160}$/.test(model)) refuse(400, 'Pick a model.');
    const row = { provider, model, name: clean(body.name, 30), ...(fresh ? { secret: seal(fresh, provider), tail: fresh.slice(-4), fails: 0, last_error: '', last_error_at: null, rest_until: null } : {}) };
    if (body.id) {
      // The lock is tied to the provider, so a saved key cannot move to another one.
      if (!fresh && (await savedKey(body)).provider !== provider) refuse(400, 'Paste the key for that provider.');
      await write('PATCH', 'ai_keys', 'id=eq.' + aiId(body), row);
    } else {
      if (!fresh) refuse(400, 'Paste an API key.');
      const all = await select('ai_keys', 'position', 'order=position.desc&limit=30');
      if (all.length >= 30) refuse(400, 'That is 30 keys already. Remove one first.');
      await write('POST', 'ai_keys', '', { ...row, position: all.length ? all[0].position + 1 : 0 });
    }
    forget();
    return { ok: true };
  },
  async setAiKey(body) {
    const id = 'id=eq.' + aiId(body);
    await (body.remove ? remove('ai_keys', id) : write('PATCH', 'ai_keys', id, { active: !!body.active, fails: 0, rest_until: null }));
    forget();
    return { ok: true };
  },
  // The order they are tried in.
  async orderAiKeys(body) {
    const ids = (Array.isArray(body.ids) ? body.ids : []).slice(0, 30).map((id) => aiId({ id }));
    await Promise.all(ids.map((id, i) => write('PATCH', 'ai_keys', 'id=eq.' + id, { position: i })));
    forget();
    return { ok: true };
  },
  async testAiKey(body) {
    const k = await savedKey(body), started = Date.now();
    try {
      await ask(k.provider, k.key, k.model, { system: 'Reply with the single word ok.', turns: [{ role: 'user', text: 'ok?' }], maxTokens: 400, temperature: 0 }, 20_000);
      await report(k.id);
      return { ok: true, ms: Date.now() - started };
    } catch (e) {
      e.said = e.status + ' ' + redact(e.message);
      await report(k.id, e);
      return { ok: false, status: e.status };
    }
  },

  // To one user, to 'me', or with 'all' to everyone.
  push(body, me) {
    const userIds = body.userId === 'all' ? null : [body.userId === 'me' ? me.id : userId(body)];
    return pushTo({ userIds, msg: { title: title(body), body: clean(body.body, 240), tag: 'admin' } });
  },
};

module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return res.status(405).json({ error: 'POST only.' });
  if (foreignOrigin(req)) return res.status(403).json({ error: 'Origin not allowed.' });
  if (limited(req, res, 'admin', 60)) return;
  if (!configured()) return res.status(503).json({ error: 'Admin is not set up on this deployment.' });
  const body = bodyOf(req) || {}, action = String(body.action || '');
  try {
    const me = await caller(req);
    if (!me) return res.status(401).json({ error: 'Sign in first.' });
    const admin = me.role === 'admin';
    if (action === 'me') return res.status(200).json({ admin });
    if (!admin) return res.status(403).json({ error: 'This is for admins only.' });
    if (!Object.hasOwn(ACTIONS, action)) return res.status(400).json({ error: 'Unknown action.' });
    return res.status(200).json(await ACTIONS[action](body, me));
  } catch (e) {
    if (e.shown) return res.status(e.status).json({ error: e.message });
    console.error('[admin]', action, String(e.message).slice(0, 200));
    return res.status(502).json({ error: 'Something went wrong. Try again.' });
  }
};
