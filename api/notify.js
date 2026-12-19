// Scheduled notifications. pg_cron calls this hourly with `Authorization: Bearer CRON_SECRET`.
// Each user gets what is due in their own local time (from their device's time zone);
// notify_log makes every message go out once.
const { configured, sbJson, sb } = require('./_sb.js');
const { pushTo } = require('./_push.js');
const limit = require('./_limit.js');

const tidy = (v) => String(v || '').trim().replace(/^["']|["']$/g, '').trim();
function secretOk(given) {
  const a = Buffer.from(tidy(given)), b = Buffer.from(tidy(process.env.CRON_SECRET));
  if (!b.length || a.length !== b.length) return false;
  return require('crypto').timingSafeEqual(a, b);
}

// Same symbols as the app. Stored amounts are in the user's base currency; convert to display.
const SYM = { NPR: 'Rs.', INR: '₹', USD: '$', EUR: '€', GBP: '£', AUD: 'A$', CAD: 'CA$', JPY: '¥', CNY: 'CN¥', MYR: 'RM', SGD: 'S$', KRW: '₩', HKD: 'HK$', THB: '฿', NZD: 'NZ$', PKR: '₨', LKR: 'Rs', BDT: '৳', ZAR: 'R', RUB: '₽', TRY: '₺', BRL: 'R$' };
const LAKH = new Set(['NPR', 'INR', 'PKR', 'LKR', 'BDT']);
// USD per unit fallback, used when the live feed is down.
const FX_FALLBACK = { USD: 1, NPR: 141, INR: 88.1, EUR: 0.86, GBP: 0.75, AUD: 1.53, CAD: 1.38, JPY: 150 };
let fx = null;
async function loadFx() {
  try {
    const r = await fetch('https://open.er-api.com/v6/latest/USD', { signal: AbortSignal.timeout(6000) });
    const d = r.ok ? await r.json() : null;
    fx = { ...FX_FALLBACK, ...(d && d.rates) };
  } catch (e) { fx = { ...FX_FALLBACK }; }
}
// cur = { code, rate }: display units per base unit, same rules as getCurrRate in the app.
function currencyFor(row) {
  const code = /^[A-Z]{3}$/.test(row && row.currency) ? row.currency : 'NPR';
  const base = /^[A-Z]{3}$/.test(row && row.base) ? row.base : 'NPR';
  let rate = 1;
  if (code !== base) {
    const manual = Number(row && row.rates && row.rates[code]);
    if (manual > 0) rate = 1 / manual;
    else {
      const u = Number((fx || FX_FALLBACK)[base]), t = Number((fx || FX_FALLBACK)[code]);
      if (u > 0 && t > 0) rate = t / u;
      else return { code: base, rate: 1 }; // unknown pair: show the stored currency honestly
    }
  }
  return { code, rate };
}
function money(n, cur) {
  const c = cur || { code: 'NPR', rate: 1 };
  const v = (Number(n) || 0) * c.rate, a = Math.abs(v);
  const digits = a < 100 && a % 1 ? 2 : 0;
  const num = a.toLocaleString(LAKH.has(c.code) ? 'en-IN' : 'en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits });
  const sym = SYM[c.code];
  return (v < 0 && num !== '0' ? '-' : '') + (sym ? sym + (/^[A-Za-z.]+$/.test(sym) ? ' ' : '') : c.code + ' ') + num;
}
const dayKey = (d) => d.toISOString().slice(0, 10);
function addDays(key, n) { const d = new Date(key + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return dayKey(d); }

async function logged(userId, keys) {
  if (!keys.length) return new Map();
  const rows = await sbJson('/rest/v1/notify_log?select=key,val&user_id=eq.' + userId + '&key=in.(' + keys.map((k) => '"' + k.replace(/"/g, '') + '"').join(',') + ')');
  return new Map((rows || []).map((r) => [r.key, r.val]));
}
async function mark(userId, key, val) {
  await sb('/rest/v1/notify_log', { method: 'POST', headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
    body: JSON.stringify({ user_id: userId, key, val: val || 0, at: new Date().toISOString() }) });
}

// Builds this hour's messages for one user. `local` is their wall clock as a UTC Date.
async function forUser(userId, local, ccy, off) {
  // UTC instant of local midnight on a day key, for filtering timestamps by the user's day.
  const utcOf = (k) => new Date(Date.parse(k + 'T00:00:00Z') - off * 60000).toISOString();
  const hour = local.getUTCHours(), today = dayKey(local), out = [];
  const q = (t, cols, extra) => sbJson('/rest/v1/' + t + '?select=' + cols + '&user_id=eq.' + userId + (extra || ''));
  const [recurs, debts, goals, hist] = await Promise.all([
    q('recurring', 'id,name,amount,data', '&deleted_at=is.null'),
    q('debts', 'id,type,name,amount,data', '&deleted_at=is.null'),
    q('goals', 'id,name,target,saved', '&deleted_at=is.null'),
    q('networth_history', 'snapshot_date,net_worth,data', '&snapshot_date=gte.' + addDays(today, -40) + '&order=snapshot_date.desc'),
  ]);
  const nwOn = (k) => { const r = (hist || []).find((h) => h.snapshot_date <= k); return r ? Number(r.net_worth) : null; };
  const nwToday = (hist || []).find((h) => h.snapshot_date === today);

  // Morning (9:00-20:59): bills, debts, monthly report, goals, big moves.
  if (hour >= 9 && hour < 21) {
    const tomorrow = addDays(today, 1);
    for (const r of recurs || []) {
      const d = r.data || {}, due = String(d.nextDue || '').slice(0, 10);
      if (d.active === false || (due !== today && due !== tomorrow)) continue;
      const when = due === today ? 'today' : 'tomorrow';
      out.push({ kind: 'bills', key: 'bill:' + r.id + ':' + due + ':' + when,
        msg: { title: (d.kind === 'bill' ? 'Bill due ' : 'Due ') + when + ': ' + r.name, body: money(r.amount, ccy) + (d.kind === 'bill' ? '' : ' recurring investment'), url: '/', tag: 'bill-' + r.id } });
    }
    for (const x of debts || []) {
      const d = x.data || {}, due = String(d.due || '').slice(0, 10);
      if (!due) continue;
      const paid = (d.payments || []).reduce((s, p) => s + (Number(p && p.amount) || 0), 0);
      const left = Math.max(0, Number(x.amount) - paid);
      if (left <= 0) continue;
      const owed = x.type === 'owed';
      let when = null, key = null;
      if (due === today) when = 'today';
      else if (due === tomorrow) when = 'tomorrow';
      else if (due < today && local.getUTCDay() === 1) { when = 'overdue'; key = 'debt:' + x.id + ':overdue:' + today; }
      if (!when) continue;
      const title = owed ? (x.name + ' owes you ' + money(left, ccy)) : ('You owe ' + x.name + ' ' + money(left, ccy));
      out.push({ kind: 'debts', key: key || ('debt:' + x.id + ':' + due + ':' + when),
        msg: { title, body: when === 'overdue' ? 'Overdue since ' + due + '.' : 'Due ' + when + '.', url: '/', tag: 'debt-' + x.id } });
    }
    if (local.getUTCDate() === 1) {
      const end = addDays(today, -1), start = end.slice(0, 8) + '01';
      const rows = await q('spends', 'kind,amount,occurred_at', '&deleted_at=is.null&occurred_at=gte.' + utcOf(start) + '&occurred_at=lt.' + utcOf(today));
      const spent = (rows || []).filter((s) => s.kind === 'expense').reduce((a, s) => a + Number(s.amount), 0);
      const earned = (rows || []).filter((s) => s.kind === 'income').reduce((a, s) => a + Number(s.amount), 0);
      const a = nwOn(end), b = nwOn(addDays(start, -1));
      const month = new Date(start + 'T00:00:00Z').toLocaleString('en-GB', { month: 'long', timeZone: 'UTC' });
      out.push({ kind: 'monthly', key: 'monthly:' + start,
        msg: { title: month + ' in money', body: 'Spent ' + money(spent, ccy) + (earned ? ', earned ' + money(earned, ccy) : '') + (a != null && b > 0 ? '. Net worth ' + (a >= b ? 'up ' : 'down ') + money(Math.abs(a - b), ccy) + '.' : '.'), url: '/?go=reports', tag: 'monthly' } });
    }
    for (const g of goals || []) {
      const t = Number(g.target), s = Number(g.saved);
      if (!(t > 0)) continue;
      const m = [100, 75, 50, 25].find((p) => s / t * 100 >= p) || 0;
      out.push({ kind: 'goals', key: 'goal:' + g.id, milestone: m,
        msg: { title: m >= 100 ? 'Goal reached: ' + g.name : g.name + ' is ' + m + '% there', body: money(s, ccy) + ' of ' + money(t, ccy) + (m >= 100 ? '. Well done.' : ' saved.'), url: '/', tag: 'goal-' + g.id } });
    }
    // Only price moves count: compare the assets held on both days, so adding or
    // selling something does not look like a market swing.
    const yRow = (hist || []).find((h) => h.snapshot_date === addDays(today, -1));
    const ta = nwToday && nwToday.data && nwToday.data.assets, ya = yRow && yRow.data && yRow.data.assets;
    const y = yRow && Number(yRow.net_worth);
    if (ta && ya && y > 0) {
      let move = 0;
      for (const id of Object.keys(ta)) if (id in ya) move += Number(ta[id]) - Number(ya[id]);
      const p = move / y * 100;
      if (Number.isFinite(p) && Math.abs(p) >= 5) out.push({ kind: 'market', key: 'market:' + today,
        msg: { title: 'Your holdings are ' + (p > 0 ? 'up ' : 'down ') + Math.abs(p).toFixed(1) + '% today', body: (p > 0 ? '+' : '-') + money(Math.abs(move), ccy) + ' from price moves since yesterday. Net worth now ' + money(nwToday.net_worth, ccy) + '.', url: '/', tag: 'market' } });
    }
  }

  // Evening (20:00-22:59): daily summary, and the weekly one on Sundays.
  if (hour >= 20 && hour < 23) {
    const weekStart = addDays(today, -6);
    const rows = await q('spends', 'kind,amount,category,occurred_at', '&deleted_at=is.null&kind=eq.expense&occurred_at=gte.' + utcOf(weekStart));
    const local0 = (s) => dayKey(new Date(Date.parse(s.occurred_at) + off * 60000));
    const todaySpent = (rows || []).filter((s) => local0(s) === today).reduce((a, s) => a + Number(s.amount), 0);
    const y = nwOn(addDays(today, -1));
    let body = 'Spent ' + money(todaySpent, ccy) + ' today.';
    let title = 'Your day in money';
    if (nwToday) {
      title = 'Net worth ' + money(nwToday.net_worth, ccy);
      if (y > 0) { const d = Number(nwToday.net_worth) - y; body = (d >= 0 ? 'Up ' : 'Down ') + money(Math.abs(d), ccy) + ' today. ' + body; }
    }
    out.push({ kind: 'daily', key: 'daily:' + today, msg: { title, body, url: '/', tag: 'daily' } });
    if (local.getUTCDay() === 0) {
      const total = (rows || []).reduce((a, s) => a + Number(s.amount), 0);
      const byCat = {};
      for (const s of rows || []) byCat[s.category || 'other'] = (byCat[s.category || 'other'] || 0) + Number(s.amount);
      const top = Object.entries(byCat).sort((a, b) => b[1] - a[1])[0];
      const w = nwOn(addDays(today, -7));
      out.push({ kind: 'weekly', key: 'weekly:' + today,
        msg: { title: 'Your week: spent ' + money(total, ccy), body: (top ? 'Most on ' + top[0] + ' (' + money(top[1], ccy) + ').' : 'No spending logged this week.') + (nwToday && w > 0 ? ' Net worth ' + (Number(nwToday.net_worth) >= w ? 'up ' : 'down ') + money(Math.abs(Number(nwToday.net_worth) - w), ccy) + ' this week.' : ''), url: '/?go=reports', tag: 'weekly' } });
    }
  }
  return out;
}

module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST' && req.method !== 'GET') return res.status(405).json({ error: 'Method not allowed' });
  if (limit.blocked(req, res, 'notify-auth', 10)) return;
  if (!configured() || !tidy(process.env.CRON_SECRET)) return res.status(503).json({ error: 'Not configured' });
  const m = /^Bearer\s+(.+)$/i.exec(String(req.headers.authorization || ''));
  if (!m || !secretOk(m[1])) { limit.failed(req, 'notify-auth'); return res.status(401).json({ error: 'Unauthorized' }); }

  const started = Date.now();
  const stats = { users: 0, sent: 0, messages: 0 };
  try {
    const devices = await sbJson('/rest/v1/push_devices?select=user_id,tz_offset,updated_at&order=updated_at.desc');
    const tz = new Map();
    for (const d of devices || []) if (!tz.has(d.user_id)) tz.set(d.user_id, d.tz_offset);
    const [settings] = await Promise.all([
      tz.size ? sbJson('/rest/v1/settings?select=user_id,currency,base:data->>baseCurrency,rates:data->customRates&user_id=in.(' + [...tz.keys()].join(',') + ')') : [],
      loadFx(),
    ]);
    const ccyOf = new Map((settings || []).map((s) => [s.user_id, currencyFor(s)]));
    for (const [userId, off] of tz) {
      if (Date.now() - started > 45000) break;
      stats.users++;
      const local = new Date(Date.now() + (Number(off) || 0) * 60000);
      const items = await forUser(userId, local, ccyOf.get(userId) || currencyFor(null), Number(off) || 0);
      const seen = await logged(userId, items.map((i) => i.key));
      for (const it of items) {
        if (it.kind === 'goals') {
          // First sighting records the current milestone quietly; only later gains notify.
          if (!seen.has(it.key)) { await mark(userId, it.key, it.milestone); continue; }
          if (it.milestone <= seen.get(it.key)) continue;
          await mark(userId, it.key, it.milestone);
        } else {
          if (seen.has(it.key)) continue;
          await mark(userId, it.key);
        }
        stats.messages++;
        const r = await pushTo({ userIds: [userId], kind: it.kind, msg: it.msg });
        stats.sent += r.sent || 0;
      }
    }
    // Keep the log small.
    await sb('/rest/v1/notify_log?at=lt.' + new Date(Date.now() - 120 * 86400000).toISOString() + '&key=not.like.goal:*', { method: 'DELETE' }).catch(() => {});
    await sb('/rest/v1/push_inbox?at=lt.' + new Date(Date.now() - 3 * 86400000).toISOString(), { method: 'DELETE' }).catch(() => {});
    return res.status(200).json({ ok: true, ...stats, ms: Date.now() - started });
  } catch (e) {
    console.error('[notify]', String(e.message || e).slice(0, 200));
    return res.status(500).json({ error: 'Failed', ...stats });
  }
};

module.exports.__test = { money, currencyFor, setFx: (r) => { fx = r; } };
