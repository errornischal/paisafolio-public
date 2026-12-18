// Admin actions. Every call proves the caller is signed in and has profiles.role = 'admin'.
const { configured, sbJson, sb, caller, foreignOrigin } = require('./_sb.js');
const { pushTo } = require('./_push.js');
const { limited } = require('./_limit.js');

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const clean = (s, n) => String(s || '').replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, n);

async function allUsers() {
  const out = [];
  for (let page = 1; page <= 20; page++) {
    const j = await sbJson('/auth/v1/admin/users?per_page=200&page=' + page);
    const list = (j && j.users) || [];
    out.push(...list);
    if (list.length < 200) break;
  }
  return out;
}

// Notification devices by platform, and Android ones by app version (unknown = before 2.5.0).
async function appVersions() {
  const rows = await sbJson('/rest/v1/push_devices?select=platform,app_version');
  const out = { web: 0, android: 0, versions: {}, latest: '' };
  for (const r of rows || []) {
    if (r.platform !== 'android') { out.web++; continue; }
    out.android++;
    const v = r.app_version || 'older';
    out.versions[v] = (out.versions[v] || 0) + 1;
  }
  try { out.latest = require('../apk.json').versionName || ''; } catch { /* file missing */ }
  return out;
}

async function overview() {
  const [users, counts, ann] = await Promise.all([
    allUsers(), sbJson('/rest/v1/rpc/admin_user_counts', { method: 'POST', body: '{}' }),
    sbJson('/rest/v1/announcements?select=id&active=is.true'),
  ]);
  const apps = await appVersions().catch(() => null);
  const now = Date.now(), day = 86400000;
  const recent = (t, d) => t && now - Date.parse(t) < d * day;
  const byId = new Map((counts || []).map((c) => [c.user_id, c]));
  const active = (u) => { const c = byId.get(u.id); return recent(u.last_sign_in_at, 7) || recent(c && c.last_write, 7); };
  const sum = (k) => (counts || []).reduce((a, c) => a + (c[k] || 0), 0);
  return {
    users: users.length,
    new7: users.filter((u) => recent(u.created_at, 7)).length,
    new30: users.filter((u) => recent(u.created_at, 30)).length,
    active7: users.filter(active).length,
    google: users.filter((u) => (u.app_metadata && (u.app_metadata.providers || []).includes('google'))).length,
    unconfirmed: users.filter((u) => !u.email_confirmed_at).length,
    devices: sum('devices'), assets: sum('assets'), tx: sum('tx'), spends: sum('spends'), debts: sum('debts'),
    apps, announcements: (ann || []).length, push: require('./_webpush.js').configured() || require('./_fcm.js').configured(),
  };
}

async function users() {
  const [list, counts, profiles] = await Promise.all([
    allUsers(), sbJson('/rest/v1/rpc/admin_user_counts', { method: 'POST', body: '{}' }),
    sbJson('/rest/v1/profiles?select=user_id,full_name,username,role'),
  ]);
  const c = new Map((counts || []).map((x) => [x.user_id, x]));
  const p = new Map((profiles || []).map((x) => [x.user_id, x]));
  return list.map((u) => {
    const k = c.get(u.id) || {}, pr = p.get(u.id) || {};
    return {
      id: u.id, email: u.email || '', name: pr.full_name || (u.user_metadata && u.user_metadata.full_name) || '',
      handle: pr.username || '', role: pr.role || 'user',
      providers: (u.app_metadata && u.app_metadata.providers) || [],
      confirmed: !!u.email_confirmed_at, created: u.created_at, lastSignIn: u.last_sign_in_at,
      lastWrite: k.last_write || null, assets: k.assets || 0, tx: k.tx || 0, spends: k.spends || 0,
      debts: k.debts || 0, devices: k.devices || 0,
    };
  }).sort((a, b) => Date.parse(b.created) - Date.parse(a.created));
}

async function adminCount() {
  const rows = await sbJson('/rest/v1/profiles?select=user_id&role=eq.admin');
  return (rows || []).length;
}

module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return res.status(405).json({ error: 'POST only.' });
  if (foreignOrigin(req)) return res.status(403).json({ error: 'Origin not allowed.' });
  if (limited(req, res, 'admin', 60)) return;
  if (!configured()) return res.status(503).json({ error: 'Admin is not set up on this deployment.' });
  let me;
  try { me = await caller(req); } catch (e) { return res.status(502).json({ error: 'Could not check your account.' }); }
  if (!me) return res.status(401).json({ error: 'Sign in first.' });
  const body = (req.body && typeof req.body === 'object') ? req.body : {};
  const action = String(body.action || '');
  if (action === 'me') return res.status(200).json({ admin: me.role === 'admin' });
  if (me.role !== 'admin') return res.status(403).json({ error: 'This is for admins only.' });

  try {
    if (action === 'overview') return res.status(200).json(await overview());
    if (action === 'users') return res.status(200).json({ users: await users() });

    if (action === 'setRole') {
      const id = String(body.userId || ''), role = body.role === 'admin' ? 'admin' : 'user';
      if (!UUID.test(id)) return res.status(400).json({ error: 'Bad user.' });
      if (role === 'user' && id === me.id && await adminCount() <= 1) return res.status(400).json({ error: 'You are the only admin. Make someone else admin first.' });
      await sbJson('/rest/v1/profiles?user_id=eq.' + id, { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ role }) });
      const rows = await sbJson('/rest/v1/profiles?select=role&user_id=eq.' + id);
      if (!rows || !rows.length) return res.status(404).json({ error: 'That user has no profile yet. Ask them to open the app once.' });
      return res.status(200).json({ ok: true, role: rows[0].role });
    }

    if (action === 'deleteUser') {
      const id = String(body.userId || '');
      if (!UUID.test(id)) return res.status(400).json({ error: 'Bad user.' });
      if (id === me.id) return res.status(400).json({ error: 'You cannot delete your own account here.' });
      const r = await sb('/auth/v1/admin/users/' + id, { method: 'DELETE' });
      if (!r.ok) return res.status(502).json({ error: 'Supabase refused the delete (' + r.status + ').' });
      console.log('[admin] user deleted by', me.id);
      return res.status(200).json({ ok: true });
    }

    if (action === 'announcements') {
      const rows = await sbJson('/rest/v1/announcements?select=id,title,body,active,created_at&order=created_at.desc&limit=50');
      return res.status(200).json({ announcements: rows || [] });
    }

    if (action === 'announce') {
      const title = clean(body.title, 80), text = clean(body.body, 500);
      if (!title) return res.status(400).json({ error: 'Add a title.' });
      const rows = await sbJson('/rest/v1/announcements', { method: 'POST', headers: { Prefer: 'return=representation' },
        body: JSON.stringify({ title, body: text, created_by: me.id }) });
      let push = null;
      if (body.push) push = await pushTo({ kind: 'news', msg: { title, body: text, url: '/', tag: 'news' } });
      return res.status(200).json({ ok: true, announcement: rows && rows[0], push });
    }

    if (action === 'setAnnouncement') {
      const id = parseInt(body.id, 10);
      if (!(id > 0)) return res.status(400).json({ error: 'Bad announcement.' });
      if (body.remove) await sbJson('/rest/v1/announcements?id=eq.' + id, { method: 'DELETE', headers: { Prefer: 'return=minimal' } });
      else await sbJson('/rest/v1/announcements?id=eq.' + id, { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ active: !!body.active }) });
      return res.status(200).json({ ok: true });
    }

    if (action === 'push') {
      const title = clean(body.title, 80), text = clean(body.body, 240);
      if (!title) return res.status(400).json({ error: 'Add a title.' });
      const to = body.userId === 'me' ? [me.id] : (UUID.test(String(body.userId || '')) ? [String(body.userId)] : null);
      return res.status(200).json(await pushTo({ userIds: to, msg: { title, body: text, url: '/', tag: 'admin' } }));
    }

    return res.status(400).json({ error: 'Unknown action.' });
  } catch (e) {
    console.error('[admin]', action, String(e.message || e).slice(0, 200));
    return res.status(500).json({ error: 'Something went wrong. Try again.' });
  }
};
