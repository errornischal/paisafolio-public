// Shares and funds listed in the US: search, last traded price and candles, in dollars, from
// Nasdaq's public tables. They do not let a browser read them, so the server asks for the app.
const { open, limited, getJson } = require('./_http.js');

const NASDAQ = 'https://api.nasdaq.com/api/';
const HEADERS = { 'User-Agent': 'price-reader/1.0' };
const BOOK_MS = 10 * 60_000, QUOTE_MS = 60_000, STALE_MS = 24 * 3600_000, MAX_ENTRIES = 300;
const MAX_SYMBOLS = 40;

const SYMBOL = /^[A-Z]{1,6}(\.[A-Z])?$/;   // BRK.B is a class of share
const text = (v) => String((Array.isArray(v) ? v[0] : v) ?? '').trim();
const symbolsOf = (v) => [...new Set(text(v).toUpperCase().split(',').map((s) => s.trim()).filter((s) => SYMBOL.test(s)))].slice(0, MAX_SYMBOLS);
const number = (v) => { const n = parseFloat(String(v ?? '').replace(/[$,%\s]/g, '')); return Number.isFinite(n) ? n : 0; };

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
const ask = (path, ms = 8000) => getJson(NASDAQ + path, { ms, headers: HEADERS });

// Everything listed: symbol -> { name, kind, usd, change24h, size }.
const tidyName = (s) => String(s || '').replace(/\s+(Common (Stock|Shares)|Ordinary Shares?|Capital Stock)\b.*$/i, '').trim();
function readBook(rows, kind) {
  const out = [];
  for (const r of Array.isArray(rows) ? rows : []) {
    const symbol = String(r.symbol || '').trim().replace('/', '.');
    if (!SYMBOL.test(symbol)) continue;
    out.push([symbol, { name: tidyName(r.name || r.companyName) || symbol, kind, usd: number(r.lastsale || r.lastSalePrice), change24h: number(r.pctchange || r.percentageChange), size: number(r.marketCap) }]);
  }
  if (out.length < 500) throw new Error('no ' + kind + ' table');
  return out;
}
const stocksBook = () => remember('book:stocks', BOOK_MS, async () => readBook((await ask('screener/stocks?tableonly=true&download=true')).data.rows, 'stocks'));
const fundsBook = () => remember('book:etf', BOOK_MS, async () => readBook((await ask('screener/etf?tableonly=true&download=true')).data.data.rows, 'etf'));
async function book() {
  const both = await Promise.allSettled([stocksBook(), fundsBook()]), found = both.filter((b) => b.status === 'fulfilled');
  if (!found.length) throw both[0].reason;
  return new Map(found.reverse().flatMap((b) => b.value));
}

const worth = ({ usd, change24h, name }) => ({ usd, change24h, name });
const quote = (symbol, known) => remember('quote:' + symbol, QUOTE_MS, async () => {
  for (const kind of known ? [known.kind] : ['stocks', 'etf']) {
    const d = (await ask('quote/' + symbol + '/info?assetclass=' + kind)).data, now = d && d.primaryData, usd = number(now && now.lastSalePrice);
    if (usd > 0) return { usd, change24h: number(now.percentageChange), name: tidyName(d.companyName) || symbol };
  }
  return null;
});
async function quotes(symbols) {
  const all = await book().catch(() => new Map()), out = {};
  const read = await Promise.allSettled(symbols.map((s) => quote(s, all.get(s))));
  symbols.forEach((s, i) => {
    const known = all.get(s), q = read[i].value || (known && known.usd > 0 ? worth(known) : null);
    if (q) out[s] = q;
  });
  if (!Object.keys(out).length && read.every((r) => r.status === 'rejected')) throw read[0].reason;
  return out;
}

async function search(query) {
  const q = query.toLowerCase().replace(/\b(shares?|stocks?)\b/g, ' ').replace(/\s+/g, ' ').trim();
  if (!q) return [];
  const rank = (symbol, name) => {
    const s = symbol.toLowerCase(), n = name.toLowerCase();
    if (s === q) return 0;
    if (n === q || n.startsWith(q + ' ') || n.startsWith(q + ',')) return 1;
    if (n.startsWith(q)) return 2;
    return s.startsWith(q) ? 3 : q.length > 2 && n.includes(' ' + q) ? 4 : 9;
  };
  return [...await book()].map(([symbol, x]) => ({ symbol, x, r: rank(symbol, x.name) })).filter((o) => o.r < 9).sort((a, b) => a.r - b.r || b.x.size - a.x.size)
    .slice(0, 6).map(({ symbol, x }) => ({ symbol, name: x.name, fund: x.kind === 'etf', ...(x.usd > 0 ? { usd: x.usd, change24h: x.change24h } : {}) }));
}

// CANDLES as [time, open, high, low, close].
const MINUTE = 60_000, DAY = 86400_000;
// Joins neighbours that start in the same period.
function joined(rows, periodOf) {
  const out = [];
  for (const b of rows) {
    const t = periodOf(b[0]), last = out[out.length - 1];
    if (last && last[0] === t) { last[2] = Math.max(last[2], b[2]); last[3] = Math.min(last[3], b[3]); last[4] = b[4]; }
    else out.push([t, ...b.slice(1)]);
  }
  return out;
}
const monday = (t) => t - ((new Date(t).getUTCDay() + 6) % 7) * DAY;
const firstOfMonth = (t) => { const d = new Date(t); return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1); };
const SIZES = { '30m': 30 * MINUTE, '1h': 60 * MINUTE, '1d': null, '1w': monday, '1mo': firstOfMonth };
// The source writes New York clock time as if it were UTC.
const newYork = new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric' });
function fromNewYork(t) {
  const p = Object.fromEntries(newYork.formatToParts(t).map((x) => [x.type, +x.value]));
  return t + (t - Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute));
}
async function bars(symbol, size) {
  const known = (await book().catch(() => new Map())).get(symbol), kind = known ? known.kind : 'stocks', step = SIZES[size];
  if (typeof step === 'number') {
    // The last trading day, minute by minute.
    const points = await remember('day:' + symbol, QUOTE_MS, async () => ((await ask('quote/' + symbol + '/chart?assetclass=' + kind)).data || {}).chart || []);
    const shift = points.length ? fromNewYork(points[0].x) - points[0].x : 0;
    return joined(points.filter((p) => p.x > 0 && p.y > 0).map((p) => [p.x + shift, p.y, p.y, p.y, p.y]), (t) => Math.floor(t / step) * step);
  }
  const rows = await remember('past:' + symbol, BOOK_MS, async () => {
    const day = (t) => new Date(t).toISOString().slice(0, 10), now = Date.now();
    const d = (await ask('quote/' + symbol + '/historical?assetclass=' + kind + '&limit=9999&fromdate=' + day(now - 3652 * DAY) + '&todate=' + day(now), 9000)).data;
    return (d && d.tradesTable && d.tradesTable.rows || []).map((r) => {
      const [m, dd, y] = String(r.date).split('/').map(Number);
      return [Date.UTC(y, m - 1, dd), number(r.open), number(r.high), number(r.low), number(r.close)];
    }).filter((b) => b.every((n) => n > 0)).reverse();
  });
  return step ? joined(rows, step) : rows;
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
