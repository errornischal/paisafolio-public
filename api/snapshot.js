// Every two hours: a net worth reading for each account while its app is closed, so the
// chart and the daily profit calendar have no gaps. The app leaves a recipe
// (valuation_recipes): each holding's value `v` at the feed price `p` it was read with.
// New value = v * price / p, which cancels quantity, units and exchange rates. `fixed`
// (mostly debts) and holdings without a feed keep their value. Answers with counts only.
const { cronOnly, getJson } = require('./_http.js');
const { configured, select, upsert, isIn } = require('./_sb.js');

const RECIPE_DAYS = 21;               // older recipes may describe holdings long gone
const MAX_USERS = 400;
const SLOT_MS = 2 * 3600_000;         // the app records into the same two-hour slots
const KEEP_MS = 48 * 3600_000;
const RATIO = { min: 0.02, max: 50 }; // outside this is a feed fault, not a market move

const legsOf = (recipe) => (Array.isArray(recipe.legs) ? recipe.legs : []).filter((leg) => leg && typeof leg === 'object');

// Legs name their feed as `coin:bitcoin:usd`, `coin:us.AAPL:usd` (a US share) or `nepse:NABIL:price`.
function feedsNeeded(recipes) {
  const coins = new Set(), shares = new Set(), us = new Set();
  for (const leg of recipes.flatMap(legsOf)) {
    const [kind, id, field] = String(leg.k || '').split(':');
    if (field && kind === 'coin' && /^us\.[A-Z.]{1,8}$/.test(id)) us.add(id.slice(3));
    else if (field && kind === 'coin' && /^[a-z0-9-]{1,64}$/i.test(id)) coins.add(id);
    if (field && kind === 'nepse') shares.add(id);
  }
  return { coins: [...coins], shares: shares.size > 0, us: [...us] };
}

// Prices come through this deployment's own routes, so their caches and fallbacks apply.
async function readFeeds(origin, { coins, shares, us }) {
  const prices = {};
  const put = (key, value) => { if (Number(value) > 0) prices[key] = Number(value); };
  const read = (path) => getJson(origin + path, { ms: 20_000 }).catch(() => ({}));
  const jobs = [];
  for (let i = 0; i < coins.length; i += 100) {
    jobs.push(read('/api/crypto?action=prices&ids=' + coins.slice(i, i + 100).join(',')).then((d) => {
      for (const [id, v] of Object.entries(d)) put('coin:' + id + ':usd', v && v.usd);
    }));
  }
  if (coins.length) {
    jobs.push(read('/api/metals').then((d) => {
      const metals = { gold: ['tether-gold', 'kinesis-gold'], silver: ['silver', 'kinesis-silver'], platinum: ['platinum'] };
      for (const [metal, ids] of Object.entries(metals)) for (const id of ids) {
        put('coin:' + id + ':nepalTolaNpr', d[metal + '_tola_npr']);
        put('coin:' + id + ':nepalGramNpr', d[metal + '_gram_npr']);
      }
    }));
  }
  for (let i = 0; i < us.length; i += 40) {
    jobs.push(read('/api/stocks?action=quotes&symbols=' + us.slice(i, i + 40).join(',')).then((d) => {
      for (const [symbol, v] of Object.entries(d)) put('coin:us.' + symbol + ':usd', v && v.usd);
    }));
  }
  if (shares) {
    jobs.push(read('/api/nepse').then((d) => {
      for (const [symbol, quote] of Object.entries(d.prices || {})) put('nepse:' + symbol.toUpperCase() + ':price', quote && quote.price);
    }));
  }
  await Promise.all(jobs);
  return prices;
}

function revalue(recipe, prices) {
  const assets = {};
  let total = 0;
  for (const leg of legsOf(recipe)) {
    const was = Number(leg.v), ratio = prices[leg.k] / Number(leg.p);
    if (!Number.isFinite(was)) continue;
    const value = ratio >= RATIO.min && ratio <= RATIO.max ? was * ratio : was;
    total += value;
    if (leg.id) assets[leg.id] = Math.round(value);
  }
  return { netWorth: Math.round(total + (Number(recipe.fixed) || 0)), assets };
}

// Two days of readings, one per slot; the newest write of a slot wins.
function withReading(readings, now, value) {
  const slots = new Map((Array.isArray(readings) ? readings : [])
    .filter((x) => x && Number(x.t) >= now - KEEP_MS).map((x) => [Number(x.t), Number(x.v) || 0]));
  slots.set(Math.floor(now / SLOT_MS) * SLOT_MS, value);
  return [...slots].sort((a, b) => a[0] - b[0]).map(([t, v]) => ({ t, v }));
}

// The user's own calendar day.
function dayFor(recipe, now) {
  const offset = Number(recipe.tz_offset);
  return new Date(now + (Math.abs(offset) <= 840 ? offset * 60_000 : 0)).toISOString().slice(0, 10);
}

module.exports = async function handler(req, res) {
  if (!cronOnly(req, res, 'snapshot')) return;
  if (!configured()) return res.status(503).json({ error: 'Not configured' });
  const now = Date.now();
  const done = (more) => res.status(200).json({ ok: true, ...more, ms: Date.now() - now });
  try {
    const recipes = await select('valuation_recipes', 'user_id,fixed,legs,tz_offset',
      'captured_at=gte.' + new Date(now - RECIPE_DAYS * 864e5).toISOString() + '&order=captured_at.desc&limit=' + MAX_USERS);
    if (!recipes.length) return done({ users: 0, written: 0 });

    const need = feedsNeeded(recipes);
    const host = String(req.headers['x-forwarded-host'] || req.headers.host || '').split(',')[0].trim();
    const prices = await readFeeds('https://' + host, need);
    const feeds = Object.keys(prices).length;
    // Every feed silent: write nothing rather than record "nothing moved".
    if ((need.coins.length || need.shares || need.us.length) && !feeds) return done({ ok: false, reason: 'no price feed answered', users: recipes.length, written: 0 });

    const days = [...new Set(recipes.map((r) => dayFor(r, now)))];
    const today = await select('networth_history', 'user_id,snapshot_date,data', 'snapshot_date=in.(' + days.join(',') + ')&' + isIn('user_id', recipes.map((r) => r.user_id)));
    const dataOf = new Map(today.map((r) => [r.user_id + r.snapshot_date, r.data || {}]));

    const rows = recipes.map((recipe) => {
      const { netWorth, assets } = revalue(recipe, prices), day = dayFor(recipe, now), before = dataOf.get(recipe.user_id + day) || {};
      // Prices moved but money did not, so the app's ledger total (`led`) still holds.
      const led = Number.isFinite(before.led) ? { led: before.led } : {};
      return {
        user_id: recipe.user_id, snapshot_date: day, net_worth: netWorth,
        data: { assets, intraday: withReading(before.intraday, now, netWorth), src: 'cron', ...led, at: new Date(now).toISOString() },
      };
    });
    for (let i = 0; i < rows.length; i += 100) await upsert('networth_history', 'user_id,snapshot_date', rows.slice(i, i + 100));
    return done({ users: recipes.length, written: rows.length, feeds });
  } catch (e) {
    console.error('[snapshot]', String(e.message).slice(0, 200));
    return res.status(500).json({ error: 'Snapshot run failed' });
  }
};
module.exports.parts = { revalue, withReading, feedsNeeded, dayFor };
