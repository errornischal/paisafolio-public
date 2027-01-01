// Scheduled notifications, called hourly by pg_cron. Each user gets what is due in their
// own local time; notify_log makes every message go out once.
const { cronOnly } = require('./_http.js');
const { configured, select, remove, upsert, isIn } = require('./_sb.js');
const { pushTo } = require('./_push.js');
const { loadRates, currencyFor } = require('./_money.js');
const { messagesFor } = require('./_messages.js');

const BUDGET_MS = 45_000;
const daysAgo = (n) => new Date(Date.now() - n * 864e5).toISOString();

async function people() {
  const devices = await select('push_devices', 'user_id,tz_offset', 'order=updated_at.desc');
  // The most recently seen device sets the time zone.
  const offsets = new Map([...devices].reverse().map((d) => [d.user_id, Number(d.tz_offset) || 0]));
  if (!offsets.size) return [];
  const [settings, rates] = await Promise.all([
    select('settings', 'user_id,currency,base:data->>baseCurrency,rates:data->customRates,custom:data->customCats,notify:data->notify', isIn('user_id', [...offsets.keys()])),
    loadRates(),
  ]);
  const byUser = new Map(settings.map((s) => [s.user_id, s]));
  return [...offsets].map(([id, offset]) => {
    const own = byUser.get(id);
    return { id, offset, notify: own && own.notify, currency: currencyFor(own, rates), custom: Array.isArray(own && own.custom) ? own.custom : [] };
  });
}

const log = (userId, key, val = 0) => upsert('notify_log', '', { user_id: userId, key, val, at: new Date().toISOString() });
async function logged(userId, keys) {
  if (!keys.length) return new Map();
  const rows = await select('notify_log', 'key,val', 'user_id=eq.' + userId + '&' + isIn('key', keys.map((k) => JSON.stringify(k))));
  return new Map(rows.map((r) => [r.key, r.val]));
}

async function tell(user) {
  const due = await messagesFor(user), seen = await logged(user.id, due.map((m) => m.key));
  let sent = 0, messages = 0;
  for (const m of due) {
    const first = !seen.has(m.key), goal = m.step !== undefined;
    if (goal ? !first && m.step <= seen.get(m.key) : !first) continue;
    await log(user.id, m.key, m.step);
    if (goal && first) continue;   // the first sighting only records where the goal stands
    messages++;
    sent += (await pushTo({ userIds: [user.id], kind: m.kind, msg: m.msg })).sent;
  }
  return { sent, messages };
}

module.exports = async function handler(req, res) {
  if (!cronOnly(req, res, 'notify')) return;
  if (!configured()) return res.status(503).json({ error: 'Not configured' });
  const started = Date.now(), stats = { users: 0, sent: 0, messages: 0 };
  try {
    for (const user of await people()) {
      if (Date.now() - started > BUDGET_MS) break;
      stats.users++;
      // One account's bad row must not silence everyone after it.
      try {
        const r = await tell(user);
        stats.sent += r.sent;
        stats.messages += r.messages;
      } catch (e) { stats.failed = (stats.failed || 0) + 1; console.error('[notify]', String(e.message).slice(0, 200)); }
    }
    await Promise.allSettled([
      remove('notify_log', 'at=lt.' + daysAgo(120) + '&key=not.like.goal:*'),
      remove('push_inbox', 'at=lt.' + daysAgo(3)),
    ]);
    return res.status(200).json({ ok: true, ...stats, ms: Date.now() - started });
  } catch (e) {
    console.error('[notify]', String(e.message).slice(0, 200));
    return res.status(500).json({ error: 'Failed', ...stats });
  }
};
