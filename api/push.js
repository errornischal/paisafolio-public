// GET: the public Web Push key; with X-Device, the Android app's waiting messages, handed
// over once. POST { action: 'test' }: a test notification to the caller's own devices.
// POST { action: 'circle', what, id, entry }: tell someone in the caller's circle about a
// request or an answer. The words come from the database, and each is sent once.
const { foreignOrigin, limited, bodyOf } = require('./_http.js');
const { configured, caller, select, remove, write } = require('./_sb.js');
const { pushTo, DEVICE_ID } = require('./_push.js');
const { money } = require('./_money.js');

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

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const ENTRY = /^[\w-]{1,80}$/;
// { to, title, body, url, key } for what really happened, or null.
async function circleNews(me, { what, id, entry }) {
  if (!UUID.test(id)) return null;
  const [mine] = await select('profiles', 'full_name,username', 'user_id=eq.' + me);
  const name = (mine && (mine.full_name || (mine.username && '@' + mine.username))) || 'Someone';
  if (what === 'friend') {
    const links = await select('friendships', 'user_id,status,updated_at', `or=(and(user_id.eq.${me},friend_id.eq.${id}),and(user_id.eq.${id},friend_id.eq.${me}))`);
    const own = links.find((l) => l.user_id === me), back = links.find((l) => l.user_id === id);
    if (!own || own.status !== 'accepted' || (back && back.status !== 'accepted')) return null;
    return { to: id, url: '/?go=circle', key: 'circle:' + me + ':' + (back ? 'in' : 'ask') + ':' + own.updated_at.slice(0, 10),
      title: back ? name + ' is now in your circle' : name + ' wants to join your circle', body: back ? 'You can share net worth, goals, habits and debts.' : 'Open Paisafolio to answer.' };
  }
  const [debt] = await select('shared_debts', 'lender,borrower,created_by,status,note,currency', 'id=eq.' + id);
  if (!debt || ![debt.lender, debt.borrower].includes(me)) return null;
  const to = debt.lender === me ? debt.borrower : debt.lender, toLent = debt.lender === to;
  const amount = (n) => money(n, { code: debt.currency, rate: 1 }), about = debt.note ? 'For: ' + debt.note : '';
  const news = (key, title, body) => ({ to, url: '/?go=debts', key: 'shared:' + id + ':' + key, title, body });
  if (what === 'debt' && debt.created_by === me && debt.status === 'pending') {
    const lent = (await select('shared_debt_entries', 'amount', 'kind=eq.lend&debt_id=eq.' + id)).reduce((n, e) => n + Number(e.amount), 0);
    return news('new', name + (toLent ? ' says they borrowed ' : ' says they lent you ') + amount(lent), (about ? about + '. ' : '') + 'Is that right? Open to answer.');
  }
  if (what === 'debt-answer' && debt.created_by !== me && ['active', 'declined'].includes(debt.status)) {
    return news(debt.status, name + (debt.status === 'active' ? ' accepted the debt' : ' says the debt is not right'), about);
  }
  if (!ENTRY.test(entry)) return null;
  const [e] = await select('shared_debt_entries', 'kind,amount,by_user,status,batch', 'debt_id=eq.' + id + '&id=eq.' + entry);
  if (!e) return null;
  if (what === 'entry' && e.by_user === me && e.status === 'pending') {
    const title = e.batch ? name + ' wants to settle up' : e.kind === 'terms' ? name + ' wants to change a debt'
      : e.kind === 'pay' ? name + (toLent ? ' paid you ' : ' says you paid ') + amount(e.amount) : name + (toLent ? ' borrowed ' : ' lent you ') + amount(e.amount) + ' more';
    return news(entry + ':ask', title, (about ? about + '. ' : '') + 'Open to confirm.');
  }
  if (what === 'entry-answer' && e.by_user === to && ['ok', 'no'].includes(e.status)) {
    return news(entry + ':' + e.status, name + (e.status === 'ok' ? ' confirmed ' : ' says this is not right: ') + (e.kind === 'terms' ? 'the new terms' : e.batch ? 'that you are settled' : amount(e.amount)), about);
  }
  return null;
}
async function tellCircle(me, body) {
  const news = await circleNews(me, { what: String(body.what || ''), id: String(body.id || ''), entry: String(body.entry || '') });
  if (!news) return { sent: 0 };
  // The log row is the lock: a second call for the same news finds it and stops.
  const { to, key, ...msg } = news;
  try { await write('POST', 'notify_log', '', { user_id: to, key, val: 0, at: new Date().toISOString() }); } catch (e) { if (e.status === 409) return { sent: 0 }; throw e; }
  return pushTo({ userIds: [to], kind: 'circle', msg: { ...msg, tag: key } });
}

module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (foreignOrigin(req)) return res.status(403).json({ error: 'Origin not allowed.' });
  const device = String(req.headers['x-device'] || '');
  if (req.method === 'GET' && !device) {
    return res.status(200).json({ web: require('./_webpush.js').publicKey(), android: require('./_fcm.js').configured() });
  }
  if (req.method !== 'GET' && req.method !== 'POST') return res.status(405).json({ error: 'GET or POST.' });
  if (limited(req, res, 'push' + req.method, 30)) return;
  if (!configured()) return res.status(503).json({ error: 'Not set up.' });
  try {
    if (req.method === 'GET') return await inbox(res, device);
    const me = await caller(req);
    if (!me) return res.status(401).json({ error: 'Sign in first.' });
    const body = bodyOf(req) || {};
    if (body.action === 'circle') return res.status(200).json(await tellCircle(me.id, body));
    if (body.action !== 'test') return res.status(400).json({ error: 'Unknown action.' });
    return res.status(200).json(await pushTo({ userIds: [me.id], msg: TEST }));
  } catch (e) {
    console.error('[push]', String(e.message).slice(0, 200));
    return res.status(502).json({ error: 'That did not work. Try again.' });
  }
};
