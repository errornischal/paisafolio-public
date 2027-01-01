// Shares and funds listed in the US, in dollars. Names come from Nasdaq's public symbol list,
// prices and candles from Yahoo. Neither lets a browser read it, so the server asks for the app.
const { open, limited, getJson, getText } = require('./_http.js');

const LIST = 'https://www.nasdaqtrader.com/dynamic/SymDir/nasdaqtraded.txt';
const YAHOO = 'https://query1.finance.yahoo.com/';
const HEADERS = { 'User-Agent': 'price-reader/1.0' };
const LIST_MS = 24 * 3600_000, QUOTE_MS = 60_000, PAST_MS = 10 * 60_000, STALE_MS = 48 * 3600_000, MAX_ENTRIES = 300;
const MAX_SYMBOLS = 40, BATCH = 20;   // Yahoo takes 20 symbols in one request

const SYMBOL = /^[A-Z]{1,6}(\.[A-Z])?$/;   // BRK.B is a class of share
const text = (v) => String((Array.isArray(v) ? v[0] : v) ?? '').trim();
const symbolsOf = (v) => [...new Set(text(v).toUpperCase().split(',').map((s) => s.trim()).filter((s) => SYMBOL.test(s)))].slice(0, MAX_SYMBOLS);
const yahooName = (symbol) => symbol.replace('.', '-');

// Answers by key, asked for once at a time. An old one is used when the source refuses.
const cache = new Map();   // key -> { ts, data }, oldest first
const asking = new Map();
function remember(key, freshMs, read) {
  const hit = cache.get(key), age = hit ? Date.now() - hit.ts : Infinity;
  if (age < freshMs) return Promise.resolve(hit.data);
  if (!asking.has(key)) {
    asking.set(key, read().then((data) => {
      cache.delete(key);
      cache.set(key, { ts: Date.now(), data });
      while (cache.size > MAX_ENTRIES) cache.delete(cache.keys().next().value);
      return data;
    }, (e) => { if (age < STALE_MS) return hit.data; throw e; }).finally(() => asking.delete(key)));
  }
  return asking.get(key);
}
const ask = (path) => getJson(YAHOO + path, { ms: 8000, headers: HEADERS });

// SEARCH. Every listed share and fund: symbol|name|fund.
const NOT_SHARES = /\b(warrants?|rights?|units?|preferred|notes due|debentures?|depositary shares,? each)\b/i;
const tidyName = (s) => s.replace(/\s+-?\s*(New\s+)?((Class [A-Z]) )?(Common (Stock|Shares)|Ordinary Shares?|Capital Stock)\b.*$/i, ' $3').replace(/\s+/g, ' ').trim();
const listed = () => remember('list', LIST_MS, async () => {
  const rows = (await getText(LIST, { ms: 9000, headers: HEADERS })).split(/\r?\n/).slice(1).map((line) => line.split('|'));
  const out = rows.filter((r) => SYMBOL.test(r[1]) && r[7] === 'N' && !NOT_SHARES.test(r[2])).map((r) => ({ symbol: r[1], name: tidyName(r[2]), fund: r[5] === 'Y' }));
  if (out.length < 3000) throw new Error('no symbol list');
  return out;
});
// Companies people know by another name.
const ALSO = { google: 'alphabet', facebook: 'meta platforms', instagram: 'meta platforms', youtube: 'alphabet', microstrategy: 'strategy', 'square': 'block, inc' };
async function search(query) {
  let q = query.toLowerCase().replace(/\b(shares?|stocks?)\b/g, ' ').replace(/\s+/g, ' ').trim();
  if (!q) return [];
  if (ALSO[q]) q = ALSO[q];
  const rank = ({ symbol, name }) => {
    const s = symbol.toLowerCase(), n = name.toLowerCase();
    if (s === q) return 0;
    if (n === q || n.startsWith(q + ' ') || n.startsWith(q + ',') || n.startsWith(q + '.')) return 1;
    if (n.startsWith(q)) return 2;
    return s.startsWith(q) ? 3 : q.length > 2 && n.includes(' ' + q) ? 4 : 9;
  };
  // Companies before funds, and the plainest name first.
  const found = (await listed()).map((x) => ({ x, r: rank(x) + (x.fund ? 0.5 : 0) })).filter((o) => o.r < 9)
    .sort((a, b) => a.r - b.r || a.x.name.length - b.x.name.length).slice(0, 6).map((o) => o.x);
  const now = found.length ? await quotes(found.map((x) => x.symbol)).catch(() => ({})) : {};
  return found.map((x) => ({ ...x, ...now[x.symbol] }));
}

// PRICES, 20 symbols at a time.
async function quoteBatch(symbols) {
  const d = await ask('v7/finance/spark?range=1d&interval=1d&symbols=' + symbols.map(yahooName).join(',')), out = {};
  for (const row of (d.spark && d.spark.result) || []) {
    const meta = row.response && row.response[0] && row.response[0].meta, usd = Number(meta && meta.regularMarketPrice);
    if (!(usd > 0) || meta.currency !== 'USD') continue;
    const before = Number(meta.previousClose || meta.chartPreviousClose), change = meta.regularMarketChangePercent;
    out[row.symbol.replace('-', '.')] = { usd, change24h: Number.isFinite(change) ? change : before > 0 ? (usd / before - 1) * 100 : 0 };
  }
  return out;
}
async function quotes(symbols) {
  const sorted = [...symbols].sort(), jobs = [];
  for (let i = 0; i < sorted.length; i += BATCH) {
    const batch = sorted.slice(i, i + BATCH);
    jobs.push(remember('quotes:' + batch.join(','), QUOTE_MS, () => quoteBatch(batch)));
  }
  const read = await Promise.allSettled(jobs);
  if (read.every((r) => r.status === 'rejected')) throw read[0].reason;
  return Object.assign({}, ...read.map((r) => r.value));
}

// CANDLES as [time, open, high, low, close]. Each size: how far back, what to ask for, and
// the stretch of time to join it into.
const SIZES = { '30m': ['5d', '30m'], '1h': ['6mo', '1h'], '4h': ['1y', '1h', 4 * 3600_000], '1d': ['10y', '1d'], '1w': ['10y', '1wk'], '1mo': ['max', '1mo'] };
function joined(rows, ms) {
  const out = [];
  for (const b of rows) {
    const t = Math.floor(b[0] / ms) * ms, last = out[out.length - 1];
    if (last && last[0] === t) { last[2] = Math.max(last[2], b[2]); last[3] = Math.min(last[3], b[3]); last[4] = b[4]; }
    else out.push([t, ...b.slice(1)]);
  }
  return out;
}
async function bars(symbol, size) {
  const [range, interval, join] = SIZES[size];
  const rows = await remember('past:' + symbol + interval + range, size === '30m' ? QUOTE_MS : PAST_MS, async () => {
    const d = await ask('v8/finance/chart/' + yahooName(symbol) + '?range=' + range + '&interval=' + interval);
    const r = d.chart && d.chart.result && d.chart.result[0], q = r && r.indicators && r.indicators.quote && r.indicators.quote[0];
    if (!q || !r.timestamp || r.meta.currency !== 'USD') return [];
    return r.timestamp.map((t, i) => [t * 1000, q.open[i], q.high[i], q.low[i], q.close[i]]).filter((b) => b.every((n) => Number.isFinite(n) && n > 0));
  });
  return join ? joined(rows, join) : rows;
}

// Each action returns a promise, or a string saying what is missing.
const ACTIONS = {
  quotes: (q) => { const s = symbolsOf(q.symbols); return s.length ? quotes(s) : 'symbols required'; },
  search: (q) => { const s = text(q.query).slice(0, 60); return s ? search(s) : 'query required'; },
  bars: (q) => { const s = symbolsOf(q.symbol)[0], size = text(q.size); return s && Object.hasOwn(SIZES, size) ? bars(s, size) : 'symbol and size required'; },
};

module.exports = async function handler(req, res) {
  if (!open(req, res, 'GET')) return;
  if (limited(req, res, 'stocks', 120)) return;
  const q = req.query || {}, name = text(q.action);
  if (!Object.hasOwn(ACTIONS, name)) return res.status(400).json({ error: 'Unknown action' });
  try {
    const out = ACTIONS[name](q);
    if (typeof out === 'string') return res.status(400).json({ error: out });
    const data = await out;
    res.setHeader('Cache-Control', 'public, max-age=60, s-maxage=60, stale-while-revalidate=300');
    return res.status(200).json(data);
  } catch (e) {
    console.error('[stocks]', name, e.message);
    res.setHeader('Cache-Control', 'no-store');
    return res.status(502).json({ error: 'Could not reach the share price source.' });
  }
};
