// GET: the public Web Push key for subscribing. POST {action:'test'}: a test
// notification to the caller's own devices.
const web = require('./_webpush.js');
const { configured, caller, foreignOrigin } = require('./_sb.js');
const { pushTo } = require('./_push.js');
const { limited } = require('./_limit.js');

module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (foreignOrigin(req)) return res.status(403).json({ error: 'Origin not allowed.' });
  if (req.method === 'GET') return res.status(200).json({ web: web.publicKey() });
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
