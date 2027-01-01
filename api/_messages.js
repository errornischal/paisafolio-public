// What is worth telling one user this hour. Morning: bills, debts, goals, big moves and,
// on the 1st, last month. Evening: the day, habits left and, on Sundays, the week.
const { select } = require('./_sb.js');
const { money, remaining, num } = require('./_money.js');

const CATEGORIES = {
  food: 'food', groceries: 'groceries', transport: 'transport', bills: 'bills', rent: 'rent', health: 'health', education: 'education',
  shopping: 'shopping', fun: 'entertainment', travel: 'travel', giving: 'gifts', personal: 'personal', other: 'other things',
};
const dayKey = (ms) => new Date(ms).toISOString().slice(0, 10);
const addDays = (key, n) => dayKey(Date.parse(key) + n * 864e5);
const shortDate = (key) => new Date(key).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });
const total = (rows) => rows.reduce((sum, r) => sum + num(r.amount), 0);

// The person's own timing, from their settings; anything odd falls back to the usual.
const within = (v, min, max, usual) => (Number.isInteger(v) && v >= min && v <= max ? v : usual);
function timing(own) {
  const o = own && typeof own === 'object' ? own : {};
  return { morning: within(o.morning, 5, 12, 9), evening: within(o.evening, 16, 22, 20), early: within(o.early, 0, 7, 1), move: within(o.move, 2, 20, 5) };
}

// user: { id, notify (their timing), offset (minutes east of UTC), currency, custom (their own categories) }
async function messagesFor(user, now = Date.now()) {
  const wall = new Date(now + user.offset * 60000);   // their wall clock, read as UTC
  const hour = wall.getUTCHours(), today = dayKey(wall), yesterday = addDays(today, -1);
  const at = timing(user.notify), morning = hour >= at.morning && hour < 21, evening = hour >= at.evening && hour < at.evening + 3;
  if (!morning && !evening) return [];

  const amount = (n) => money(n, user.currency);
  const rows = (table, columns, query) => select(table, columns, 'user_id=eq.' + user.id + '&' + query);
  const midnight = (key) => new Date(Date.parse(key) - user.offset * 60000).toISOString();
  const spends = (from, to) => rows('spends', 'kind,amount,category,occurred_at',
    'deleted_at=is.null&occurred_at=gte.' + midnight(from) + (to ? '&occurred_at=lt.' + midnight(to) : ''));
  const readings = await rows('networth_history', 'snapshot_date,net_worth,data', 'snapshot_date=gte.' + addDays(today, -40) + '&order=snapshot_date.desc');
  const reading = (key) => readings.find((r) => r.snapshot_date === key);
  const worthOn = (key) => { const r = readings.find((x) => x.snapshot_date <= key); return r ? Number(r.net_worth) : null; };
  const change = (now, was, up, down) => (now >= was ? up : down) + ' ' + amount(Math.abs(now - was));

  const out = [];
  // One notification per bill, debt or goal; a new daily or weekly one replaces the last.
  const tagOf = (key) => { const [what, id] = key.split(':'); return ['bill', 'debt', 'goal'].includes(what) ? what + '-' + id : what; };
  const add = (kind, key, title, body, { step, url = '/' } = {}) => out.push({ kind, key, step, msg: { title, body, url, tag: tagOf(key) } });
  const reports = { url: '/?go=reports' };

  if (morning) {
    const [bills, debts, goals] = await Promise.all([
      rows('recurring', 'id,name,amount,data', 'deleted_at=is.null'),
      rows('debts', 'id,type,name,data', 'deleted_at=is.null'),
      rows('goals', 'id,name,target,saved', 'deleted_at=is.null'),
    ]);
    const soon = { [today]: 'today' };
    if (at.early) soon[addDays(today, at.early)] = at.early === 1 ? 'tomorrow' : 'in ' + at.early + ' days';

    for (const { id, name, amount: cost, data } of bills) {
      const due = String((data && data.nextDue) || '').slice(0, 10), day = soon[due];
      if (!day || data.active === false) continue;
      const bill = data.kind === 'bill';
      add('bills', ['bill', id, due, day].join(':'), (bill ? 'Bill due ' : 'Due ') + day + ': ' + name, amount(cost) + (bill ? '' : ' recurring investment'));
    }

    for (const { id, type, name, data } of debts) {
      const due = String((data && data.due) || '').slice(0, 10);
      const late = due && due < today && wall.getUTCDay() === 1;   // overdue ones once a week
      if (!soon[due] && !late) continue;
      const left = remaining(data, now, user.offset);
      if (left < 0.01) continue;
      add('debts', late ? ['debt', id, 'overdue', today].join(':') : ['debt', id, due, soon[due]].join(':'),
        type === 'owed' ? name + ' owes you ' + amount(left) : 'You owe ' + name + ' ' + amount(left),
        late ? 'Overdue since ' + shortDate(due) : 'Due ' + soon[due]);
    }

    for (const { id, name, target, saved } of goals) {
      if (!(target > 0)) continue;
      const step = [100, 75, 50, 25].find((p) => saved / target * 100 >= p) || 0;
      add('goals', 'goal:' + id, step === 100 ? 'Goal reached: ' + name : name + ' is ' + step + '% there', amount(saved) + ' of ' + amount(target) + ' saved', { step });
    }

    // Price moves only: holdings owned on both days, so a purchase is not a market swing.
    const a = reading(today), b = reading(yesterday);
    const held = a && a.data && a.data.assets, before = b && b.data && b.data.assets;
    if (held && before && b.net_worth > 0) {
      const move = Object.keys(held).reduce((sum, id) => (id in before ? sum + held[id] - before[id] : sum), 0);
      const percent = move / b.net_worth * 100;
      if (Math.abs(percent) >= at.move) {
        add('market', 'market:' + today, 'Your holdings are ' + (percent > 0 ? 'up ' : 'down ') + Math.abs(percent).toFixed(1) + '% today',
          (move > 0 ? '+' : '-') + amount(Math.abs(move)) + ' from price moves since yesterday. Net worth now ' + amount(a.net_worth) + '.');
      }
    }

    if (wall.getUTCDate() === 1) {
      const start = yesterday.slice(0, 8) + '01', month = await spends(start, today);
      const spent = total(month.filter((s) => s.kind === 'expense')), earned = total(month.filter((s) => s.kind === 'income'));
      const end = worthOn(yesterday), was = worthOn(addDays(start, -1));
      const name = new Date(start).toLocaleString('en-GB', { month: 'long', timeZone: 'UTC' });
      add('monthly', 'monthly:' + start, name + ' in money',
        'Spent ' + amount(spent) + (earned ? ', earned ' + amount(earned) : '') + '.' + (end !== null && was > 0 ? ' Net worth ' + change(end, was, 'up', 'down') + '.' : ''), reports);
    }
  }

  if (evening) {
    const week = (await spends(addDays(today, -6))).filter((s) => s.kind === 'expense');
    const localDay = (s) => dayKey(Date.parse(s.occurred_at) + user.offset * 60000);
    const spent = 'Spent ' + amount(total(week.filter((s) => localDay(s) === today))) + ' today.';
    const now_ = reading(today), was = worthOn(yesterday), quiet = !week.some((s) => localDay(s) === today);
    // Only for people who keep a diary of spending; the summary then waits an hour for what they add.
    if (quiet && week.length && hour === at.evening) add('remind', 'remind:' + today, 'Anything to add today?', 'Nothing spent yet today. Tap to add it while you remember.', { url: '/?go=expense' });
    if (!quiet || !week.length || hour > at.evening) add('daily', 'daily:' + today, now_ ? 'Net worth ' + amount(now_.net_worth) : 'Your day in money',
      now_ && was > 0 ? change(Number(now_.net_worth), was, 'Up', 'Down') + ' today. ' + spent : spent);

    // Only for people who tick habits, and only the ones meant for every day.
    const habits = (await rows('habits', 'name,log,data', 'deleted_at=is.null')).filter((h) => h.log && typeof h.log === 'object');
    const recent = Array.from({ length: 7 }, (_, i) => addDays(today, -i - 1));
    const left = habits.filter((h) => !h.log[today] && !(h.data && (h.data.goal != null || h.data.target != null))).map((h) => h.name || 'Habit');
    if (left.length && habits.some((h) => recent.some((day) => h.log[day]))) {
      add('habits', 'habits:' + today, left.length === 1 ? left[0] + ' is still open today' : left.length + ' habits still open today',
        (left.length === 1 ? 'Tick it if you kept it up.' : left.slice(0, 4).join(', ') + (left.length > 4 ? ' and ' + (left.length - 4) + ' more' : '') + '.'), { url: '/?go=habits' });
    }

    if (wall.getUTCDay() === 0) {
      const byCategory = {};
      for (const s of week) byCategory[s.category || 'other'] = (byCategory[s.category || 'other'] || 0) + num(s.amount);
      const [top] = Object.entries(byCategory).sort((a, b) => b[1] - a[1]);
      const label = (id) => ((user.custom || []).find((c) => c && c.id === id) || {}).label || CATEGORIES[id] || 'other things';
      const lastWeek = worthOn(addDays(today, -7));
      add('weekly', 'weekly:' + today, 'Your week: spent ' + amount(total(week)),
        (top ? 'Most on ' + label(top[0]) + ' (' + amount(top[1]) + ').' : 'No spending logged this week.')
        + (now_ && lastWeek > 0 ? ' Net worth ' + change(Number(now_.net_worth), lastWeek, 'up', 'down') + ' this week.' : ''), reports);
    }
  }
  return out;
}

module.exports = { messagesFor };
