// Coin prices, search and charts. CoinGecko is blocked in Nepal, so the server asks for
// the app. Candles come from Binance, which serves every interval without a key.
const { open, limited, getJson } = require('./_http.js');

const COINGECKO = 'https://api.coingecko.com/api/v3';
const BINANCE = ['https://data-api.binance.vision/api/v3', 'https://api.binance.com/api/v3'];
const FRESH_MS = 60_000;
const STALE_MS = 30 * 60_000;   // used only when the upstream refuses
const MAX_ENTRIES = 300;

const cache = new Map();   // url -> { ts, data }, least recently used first
function cached(url, maxAge) {
  const hit = cache.get(url);
  if (!hit || Date.now() - hit.ts > maxAge) return null;
  cache.delete(url);
  cache.set(url, hit);
  return hit.data;
}
async function upstream(url) {
  const fresh = cached(url, FRESH_MS);
  if (fresh) return fresh;
  try {
    const data = await getJson(url);
    cache.set(url, { ts: Date.now(), data });
    while (cache.size > MAX_ENTRIES) cache.delete(cache.keys().next().value);
    return data;
  } catch (e) {
    const old = cached(url, STALE_MS);
    if (old) return old;
    throw e;
  }
}
const gecko = (path, query) => upstream(COINGECKO + path + '?' + new URLSearchParams(query));
async function binance(path, query) {
  let last;
  for (const host of BINANCE) {
    try { return await upstream(host + path + '?' + new URLSearchParams(query)); } catch (e) { last = e; }
  }
  throw last;
}

// Query values, each reduced to something safe to pass on. Undefined means "not usable".
const text = (v) => String((Array.isArray(v) ? v[0] : v) ?? '').trim();
const ID = /^[a-z0-9-]{1,64}$/;
const coinId = (v) => { const s = text(v).toLowerCase(); return ID.test(s) ? s : undefined; };
const coinIds = (v) => text(v).toLowerCase().split(',').map((s) => s.trim()).filter((s) => ID.test(s)).slice(0, 100).join(',');
const oneOf = (v, list, fallback) => (list.includes(text(v)) ? text(v) : fallback);
const whole = (v, max, fallback) => { const n = parseInt(text(v), 10); return n >= 1 ? Math.min(n, max) : fallback; };

const OHLC_DAYS = ['1', '7', '14', '30', '90', '180', '365', 'max'];
const INTERVALS = ['1m', '3m', '5m', '15m', '30m', '1h', '2h', '4h', '6h', '8h', '12h', '1d', '3d', '1w', '1M'];
const usdPrice = (ids) => gecko('/simple/price', { ids, vs_currencies: 'usd', include_24hr_change: 'true' });

// Each action returns a promise, or a string saying what is missing.
const ACTIONS = {
  prices: (q) => usdPrice(coinIds(q.ids) || 'bitcoin,ethereum'),
  coin: (q) => (coinId(q.id) ? usdPrice(coinId(q.id)) : 'valid id required'),
  search: (q) => (text(q.query) ? gecko('/search', { query: text(q.query).slice(0, 80) }) : 'query required'),
  ohlc: (q) => gecko('/coins/' + (coinId(q.id) || 'bitcoin') + '/ohlc', { vs_currency: 'usd', days: oneOf(q.days, OHLC_DAYS, '7') }),
  // A price series reaches much further back than candles; the app builds candles from it.
  chart: (q) => gecko('/coins/' + (coinId(q.id) || 'bitcoin') + '/market_chart', {
    vs_currency: 'usd', days: text(q.days) === 'max' ? 'max' : whole(q.days, 3650, 90),
    ...(text(q.interval) === 'daily' ? { interval: 'daily' } : {}),
  }),
  // endTime pages backwards, which lets the chart load more as you scroll left.
  klines: (q) => {
    const symbol = text(q.symbol).toUpperCase(), endTime = whole(q.endTime, 4102444800000);
    if (!/^[A-Z0-9]{4,20}$/.test(symbol)) return 'valid symbol required';
    return binance('/klines', { symbol, interval: oneOf(q.interval, INTERVALS, '1h'), limit: whole(q.limit, 1000, 1000), ...(endTime ? { endTime } : {}) });
  },
};

module.exports = async function handler(req, res) {
  if (!open(req, res, 'GET')) return;
  if (limited(req, res, 'crypto', 120)) return;
  const q = req.query || {}, name = text(q.action) || 'prices';
  const action = Object.hasOwn(ACTIONS, name) && ACTIONS[name];
  if (!action) return res.status(400).json({ error: 'Unknown action' });
  try {
    const out = action(q);
    if (typeof out === 'string') return res.status(400).json({ error: out });
    const data = await out;
    // s-maxage lets Vercel's edge answer repeat requests from everyone.
    res.setHeader('Cache-Control', 'public, max-age=60, s-maxage=60, stale-while-revalidate=300');
    return res.status(200).json(data);
  } catch (e) {
    console.error('[crypto]', name, e.message);
    res.setHeader('Cache-Control', 'no-store');
    return res.status(502).json({ error: 'Upstream price service unavailable' });
  }
};
