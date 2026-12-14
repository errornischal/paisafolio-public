// GET: the public Web Push key for subscribing; with X-Device, the Android app's
// waiting messages (handed over once, then deleted). POST {action:'test'}: a test
// notification to the caller's own devices.
const web = require('./_webpush.js');
const { configured, caller, foreignOrigin, sb, sbJson } = require('./_sb.js');
const { pushTo } = require('./_push.js');
const { limited } = require('./_limit.js');

module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (foreignOrigin(req)) return res.status(403).json({ error: 'Origin not allowed.' });
  if (req.method === 'GET') {
    const dev = String(req.headers['x-device'] || '');
    if (!dev) return res.status(200).json({ web: web.publicKey(), android: require('./_fcm.js').configured() });
    return inbox(req, res, dev);
  }
  if (req.method !== 'POST') return res.status(405).json({ error: 'GET or POST.' });
  if (limited(req, res, 'push', 10)) return;
  if (!configured()) return res.status(503).json({ error: 'Not set up.' });
  let me;
  try { me = await caller(req); } catch (e) { return res.status(502).json({ error: 'Could not check your account.' }); }
  if (!me) return res.status(401).json({ error: 'Sign in first.' });
  const body = (req.body && typeof req.body === 'object') ? req.body : {};
  if (body.action !== 'test') return res.status(400).json({ error: 'Unknown action.' });
  try {
    return res.status(200).json(await pushTo({ userIds: [me.id], msg: { title: 'Notifications are on', body: 'This is how Paisafolio will reach you.', url: '/', tag: 'test' } }));
  } catch (e) {
    console.error('[push]', String(e.message || e).slice(0, 200));
    return res.status(500).json({ error: 'Could not send.' });
  }
};

// The device token is a 256-bit secret only that app install knows.
async function inbox(req, res, dev) {
  if (limited(req, res, 'inbox', 30)) return;
  if (!configured()) return res.status(503).json({ error: 'Not set up.' });
  if (!/^[A-Za-z0-9_-]{43}$/.test(dev)) return res.status(400).json({ error: 'Bad device.' });
  const t = encodeURIComponent(dev);
  try {
    const known = await sbJson('/rest/v1/push_devices?select=token&platform=eq.android&token=eq.' + t);
    if (!known || !known.length) return res.status(410).json({ error: 'Unknown device.' });
    const rows = await sbJson('/rest/v1/push_inbox?select=id,title,body,url,tag,at&token=eq.' + t + '&order=id.asc&limit=20') || [];
    if (rows.length) await sb('/rest/v1/push_inbox?token=eq.' + t + '&id=lte.' + rows[rows.length - 1].id, { method: 'DELETE' });
    const fresh = Date.now() - 3 * 86400e3;
    return res.status(200).json({ messages: rows.filter(r => Date.parse(r.at) > fresh).map(({ id, at, ...m }) => m) });
  } catch (e) {
    console.error('[push]', String(e.message || e).slice(0, 200));
    return res.status(502).json({ error: 'Could not read messages.' });
  }
}
