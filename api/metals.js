// Gold and silver in NPR per tola: the Nepal association rate, or world spot times the
// dollar rate when that page cannot be read.
const { open, limited, getText, getJson } = require('./_http.js');

const TOLA = 11.6638, OUNCE = 31.1035;   // grams
const FRESH_MS = 10 * 60_000;
const STALE_MS = 6 * 3600_000;

// Wide on purpose: this catches a misread number, not a market move. Gold has stayed
// between 30 and 150 times silver by weight for decades.
function checked(gold, silver) {
  const ok = gold >= 50_000 && gold <= 5_000_000 && silver >= 500 && silver <= 200_000 && gold / silver > 20 && gold / silver < 200;
  if (!ok) throw new Error('implausible prices: gold ' + gold + ', silver ' + silver);
}
const toNumber = (s) => parseFloat(s.replace(/,/g, ''));

// The first price after the word, rather than trusting the order of the page.
function priceNear(html, word) {
  for (const m of html.matchAll(new RegExp(word, 'gi'))) {
    const price = /Rs\.?\s*([0-9][0-9,]{2,})\s*\/?-?/.exec(html.slice(m.index, m.index + 600));
    if (price && toNumber(price[1]) > 100) return toNumber(price[1]);
  }
  return null;
}
async function nepalRate() {
  const html = await getText('https://arthakendra.com/gold-silver-price-in-nepal', {
    headers: { 'User-Agent': 'Mozilla/5.0 (compatible; Paisafolio/1.0)', Accept: 'text/html' },
  });
  let gold = priceNear(html, 'hallmark|fine gold|gold'), silver = priceNear(html, 'silver');
  if (!gold || !silver) {
    const all = [...html.matchAll(/Rs\.?\s*([0-9][0-9,]{2,})\s*\/-/g)].map((m) => toNumber(m[1]));
    gold = gold || all[0];
    silver = silver || all[1];
  }
  checked(gold, silver);
  return {
    gold_tola_npr: gold, silver_tola_npr: silver, gold_gram_npr: gold / TOLA, silver_gram_npr: silver / TOLA,
    source: 'FENEGOSIDA via arthakendra.com',
  };
}

async function worldSpot() {
  const spot = (code) => getJson('https://api.gold-api.com/price/' + code).then((d) => d.price, () => null);
  const [fx, gold, silver, platinum] = await Promise.all([getJson('https://open.er-api.com/v6/latest/USD'), spot('XAU'), spot('XAG'), spot('XPT')]);
  const npr = fx.rates && fx.rates.NPR;
  if (!(npr >= 50 && npr <= 500)) throw new Error('NPR rate missing or implausible');
  const gram = (usdPerOunce) => usdPerOunce / OUNCE * npr;
  const tola = (usdPerOunce) => Math.round(gram(usdPerOunce) * TOLA);
  checked(tola(gold), tola(silver));
  return {
    gold_tola_npr: tola(gold), silver_tola_npr: tola(silver), gold_gram_npr: gram(gold), silver_gram_npr: gram(silver),
    platinum_tola_npr: platinum ? tola(platinum) : null, platinum_gram_npr: platinum ? gram(platinum) : null,
    usd_npr: npr, source: 'gold-api.com and open.er-api.com (world spot)',
  };
}

let last = null;   // { data, ts }
const answer = (res, stale) => {
  res.setHeader('Cache-Control', stale ? 'no-store' : 'public, max-age=600, s-maxage=600, stale-while-revalidate=3600');
  return res.status(200).json({ ...last.data, stale, updated_at: new Date(last.ts).toISOString() });
};

module.exports = async function handler(req, res) {
  if (!open(req, res, 'GET')) return;
  if (limited(req, res, 'metals', 30)) return;
  if (last && Date.now() - last.ts < FRESH_MS) return answer(res, false);
  for (const [name, read] of [['nepal', nepalRate], ['spot', worldSpot]]) {
    try {
      last = { data: await read(), ts: Date.now() };
      return answer(res, false);
    } catch (e) { console.warn('[metals]', name, e.message); }
  }
  if (last && Date.now() - last.ts < STALE_MS) return answer(res, true);
  res.setHeader('Cache-Control', 'no-store');
  return res.status(502).json({ error: 'All sources failed' });
};
