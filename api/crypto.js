// Coin prices, search and charts. CoinGecko is blocked in Nepal, so the server asks for
// the app. Candles come from Binance, which serves every interval without a key.
const { open, limited, getJson } = require('./_http.js');
const BSTOCKS = require('./_bstocks.js');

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

const OHLC_DAYS = ['1', '7', '14', '30', '90', '180', '365'];
const INTERVALS = ['1m', '3m', '5m', '15m', '30m', '1h', '2h', '4h', '6h', '8h', '12h', '1d', '3d', '1w', '1M'];
const bstockOf = new Map(BSTOCKS.map((b) => [b.id, b]));
// Binance prices its own shares; the rest come from CoinGecko. One source failing leaves the other.
async function usdPrice(ids) {
  const list = ids.split(','), shares = list.filter((id) => bstockOf.has(id)).sort(), coins = list.filter((id) => !bstockOf.has(id));
  const out = {}, jobs = [];
  if (coins.length) jobs.push(gecko('/simple/price', { ids: coins.join(','), vs_currencies: 'usd', include_24hr_change: 'true' }).then((d) => Object.assign(out, d)));
  if (shares.length) {
    jobs.push(binance('/ticker/24hr', { symbols: JSON.stringify(shares.map((id) => bstockOf.get(id).symbol + 'USDT')) }).then((rows) => {
      const bySymbol = new Map(rows.map((r) => [r.symbol, r]));
      for (const id of shares) {
        const r = bySymbol.get(bstockOf.get(id).symbol + 'USDT');
        if (Number(r && r.lastPrice) > 0) out[id] = { usd: Number(r.lastPrice), usd_24h_change: Number(r.priceChangePercent) || 0 };
      }
    }));
  }
  const done = await Promise.allSettled(jobs), failed = done.find((d) => d.status === 'rejected');
  if (failed && !Object.keys(out).length) throw failed.reason;
  return out;
}
// Shares on Binance that match by name, its symbol (NVDAB) or the plain one (NVDA).
function findShares(query) {
  const q = query.toLowerCase().replace(/\b(b?stocks?|shares?|tokenized|binance)\b/g, ' ').replace(/\s+/g, ' ').trim();
  if (q.length < 2) return bstockOf.has(query) ? [bstockOf.get(query)] : [];
  const rank = ({ symbol, id, name }) => {
    const s = symbol.toLowerCase(), n = name.toLowerCase();
    if (id === query || s === q || s === q + 'b') return 0;
    return n.startsWith(q) ? 1 : n.includes(' ' + q) ? 2 : s.startsWith(q) ? 3 : 9;
  };
  return BSTOCKS.map((b) => ({ b, r: rank(b) })).filter((x) => x.r < 9).sort((x, y) => x.r - y.r).slice(0, 4).map((x) => x.b);
}
async function searchCoins(query) {
  const shares = findShares(query);
  const found = await gecko('/search', { query }).catch((e) => { if (shares.length) return { coins: [] }; throw e; });
  const coins = found.coins || [], seen = new Map(coins.map((c) => [c.id, c])), ids = new Set(shares.map((b) => b.id));
  const mine = shares.map((b) => ({ ...b, thumb: (seen.get(b.id) || {}).thumb || '' }));
  const rest = coins.filter((c) => !ids.has(c.id)).map(({ id, name, symbol, thumb, large }) => ({ id, name, symbol, thumb: thumb || large }));
  // A coin of exactly that name stays on top; a share of exactly that symbol does too.
  const q = query.toLowerCase(), exact = mine.some((b) => b.symbol.toLowerCase() === q + 'b' || b.symbol.toLowerCase() === q);
  const top = exact ? [] : rest.filter((c) => c.id === q || c.symbol.toLowerCase() === q || c.name.toLowerCase() === q);
  return { coins: [...top, ...mine, ...rest.filter((c) => !top.includes(c))].slice(0, 20) };
}

// Each action returns a promise, or a string saying what is missing.
const ACTIONS = {
  prices: (q) => usdPrice(coinIds(q.ids) || 'bitcoin,ethereum'),
  coin: (q) => (coinId(q.id) ? usdPrice(coinId(q.id)) : 'valid id required'),
  search: (q) => (text(q.query) ? searchCoins(text(q.query).slice(0, 80)) : 'query required'),
  ohlc: (q) => gecko('/coins/' + (coinId(q.id) || 'bitcoin') + '/ohlc', { vs_currency: 'usd', days: oneOf(q.days, OHLC_DAYS, '7') }),
  // A price series reaches much further back than candles; the app builds candles from it.
  chart: (q) => gecko('/coins/' + (coinId(q.id) || 'bitcoin') + '/market_chart', {
    vs_currency: 'usd', days: whole(q.days, 365, 90),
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
