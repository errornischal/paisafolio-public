// GET: the public Web Push key; with X-Device, the Android app's waiting messages, handed
// over once. POST { action: 'test' }: a test notification to the caller's own devices.
const { foreignOrigin, limited, bodyOf } = require('./_http.js');
const { configured, caller, select, remove } = require('./_sb.js');
const { pushTo, DEVICE_ID } = require('./_push.js');

const KEEP_MS = 3 * 864e5;
const TEST = { title: 'Notifications are on', body: 'This is how Paisafolio will reach you.', url: '/', tag: 'test' };

// The device id is a 256-bit secret only that one installed app knows.
async function inbox(res, device) {
  if (!DEVICE_ID.test(device)) return res.status(400).json({ error: 'Bad device.' });
  const mine = 'token=eq.' + device;
  if (!(await select('push_devices', 'token', 'platform=eq.android&' + mine)).length) return res.status(410).json({ error: 'Unknown device.' });
  const rows = await select('push_inbox', 'id,title,body,url,tag,at', mine + '&order=id.asc&limit=20');
  if (rows.length) await remove('push_inbox', mine + '&id=lte.' + rows.at(-1).id);
  const messages = rows.filter((r) => Date.now() - Date.parse(r.at) < KEEP_MS).map(({ title, body, url, tag }) => ({ title, body, url, tag }));
  return res.status(200).json({ messages });
}

module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (foreignOrigin(req)) return res.status(403).json({ error: 'Origin not allowed.' });
  const device = String(req.headers['x-device'] || '');
  if (req.method === 'GET' && !device) {
    return res.status(200).json({ web: require('./_webpush.js').publicKey(), android: require('./_fcm.js').configured() });
  }
  if (req.method !== 'GET' && req.method !== 'POST') return res.status(405).json({ error: 'GET or POST.' });
  if (limited(req, res, 'push' + req.method, req.method === 'GET' ? 30 : 10)) return;
  if (!configured()) return res.status(503).json({ error: 'Not set up.' });
  try {
    if (req.method === 'GET') return await inbox(res, device);
    const me = await caller(req);
    if (!me) return res.status(401).json({ error: 'Sign in first.' });
    if ((bodyOf(req) || {}).action !== 'test') return res.status(400).json({ error: 'Unknown action.' });
    return res.status(200).json(await pushTo({ userIds: [me.id], msg: TEST }));
  } catch (e) {
    console.error('[push]', String(e.message).slice(0, 200));
    return res.status(502).json({ error: 'That did not work. Try again.' });
  }
};
