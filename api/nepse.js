// Last traded NEPSE prices in NPR. No NEPSE source lets a browser read it, so the server
// reads two public price tables and joins them.
const { open, limited, getText } = require('./_http.js');

const PAGES = ['https://merolagani.com/LatestMarket.aspx', 'https://www.sharesansar.com/today-share-price'];
// Some of these sites send a stub to anything that is not a browser.
const HEADERS = {
  'User-Agent': 'Mozilla/5.0 (Linux; Android 12) AppleWebKit/537.36 Chrome/120 Mobile Safari/537.36',
  Accept: 'text/html,application/xhtml+xml',
};
const FRESH_MS = 60_000;
const STALE_MS = 24 * 3600_000;

// Column headings as the sites word them. LTP beats Close, which is old while trading.
const SYMBOL = /^(symbol|scrip|stock|company|securities?|traded companies)$/i;
const PRICE = [/^ltp$/i, /last\s*traded\s*price/i, /^last\s*price$/i, /^close$/i, /clos(e|ing)\s*price/i, /market\s*price/i];
const CHANGE = /(%\s*change|per(cent|centage)?\s*change|change\s*%|diff\s*%)/i;

const ENTITIES = { nbsp: ' ', amp: '&', lt: '<', gt: '>', quot: '"' };
const cellText = (html) => html.replace(/<[^>]*>/g, ' ')
  .replace(/&(#?\w+);/g, (all, e) => ENTITIES[e.toLowerCase()] ?? (/^#\d+$/.test(e) ? String.fromCharCode(+e.slice(1)) : all))
  .replace(/\s+/g, ' ').trim();
const toNumber = (s) => { const n = parseFloat(String(s).replace(/[,\s%]/g, '')); return Number.isFinite(n) ? n : null; };
const inner = (html, tag) => [...html.matchAll(new RegExp('<' + tag + '\\b[^>]*>([\\s\\S]*?)</' + tag + '>', 'gi'))].map((m) => m[1]);

// The heading row is one of the first four and names both a symbol and a price column.
function findColumns(rows) {
  for (let i = 0; i < Math.min(4, rows.length); i++) {
    const symbol = rows[i].findIndex((c) => SYMBOL.test(c));
    const price = PRICE.map((re) => rows[i].findIndex((c) => re.test(c))).find((n) => n >= 0);
    if (symbol >= 0 && price !== undefined) return { row: i, symbol, price, change: rows[i].findIndex((c) => CHANGE.test(c)) };
  }
  return null;
}
function readTable(html) {
  const rows = inner(html, 'tr').map((r) => inner(r, 't[dh]').map(cellText)).filter((r) => r.length);
  const col = findColumns(rows), out = {};
  if (!col) return out;
  for (const cells of rows.slice(col.row + 1)) {
    const symbol = String(cells[col.symbol] || '').toUpperCase(), price = toNumber(cells[col.price]);
    // Zero is untraded; above a crore is the wrong column.
    if (!/^[A-Z0-9._-]{2,20}$/.test(symbol) || !(price > 0 && price <= 1e7)) continue;
    out[symbol] = { price, change: toNumber(cells[col.change]) ?? 0 };
  }
  return out;
}
// Company names, which the table leaves out: a link title, or a list for the site's own search.
function readNames(html) {
  const out = {};
  for (const [, symbol, name] of html.matchAll(/title=['"]([A-Z0-9._-]{2,20}) \(([^<>'"]{3,120})\)['"]/g)) out[symbol] = cellText(name);
  for (const [, symbol, name] of html.matchAll(/"symbol":"([A-Z0-9._-]{2,20})","companyname":"([^"\\]{3,120})"/g)) out[symbol] = cellText(name);
  return out;
}
// The largest table wins. A trading day has hundreds of rows, so a handful is the wrong one.
function readPrices(html) {
  const tables = inner(html.replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' '), 'table').map(readTable);
  const best = tables.reduce((a, b) => (Object.keys(b).length > Object.keys(a).length ? b : a), {});
  if (Object.keys(best).length < 20) return null;
  const names = readNames(html);
  for (const s of Object.keys(best)) if (names[s]) best[s].name = names[s];
  return best;
}

let last = null;   // { prices, ts }
const answer = (res, stale) => {
  res.setHeader('Cache-Control', stale ? 'no-store' : 'public, max-age=60, s-maxage=60, stale-while-revalidate=300');
  return res.status(200).json({
    prices: last.prices, count: Object.keys(last.prices).length, asOf: new Date(last.ts).toISOString(), ...(stale ? { stale } : {}),
  });
};

module.exports = async function handler(req, res) {
  if (!open(req, res, 'GET')) return;
  if (limited(req, res, 'nepse', 30)) return;
  if (last && Date.now() - last.ts < FRESH_MS) return answer(res, false);
  const read = (page) => getText(page, { ms: 9000, headers: HEADERS }).then((html) => {
    const prices = readPrices(html);
    if (!prices) throw new Error('no price table');
    return prices;
  }).catch((e) => { console.error('[nepse]', page, e.message); return null; });
  // The first is live but lists only what has traded today; the second fills in the rest.
  const [live, all] = await Promise.all(PAGES.map(read));
  if (live || all) {
    last = { prices: { ...all, ...live }, ts: Date.now() };
    return answer(res, false);
  }
  // A day-old price beats none, as long as the app is told its age.
  if (last && Date.now() - last.ts < STALE_MS) return answer(res, true);
  res.setHeader('Cache-Control', 'no-store');
  return res.status(502).json({ error: 'Could not reach the price source.' });
};
module.exports.readPrices = readPrices;
