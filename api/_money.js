// Amounts in the words of a notification: the user's own currency and what a debt has
// grown to. The rules match getCurrRate, fmt and calcAccrued in the app.
const { getJson } = require('./_http.js');

const SYMBOLS = {
  NPR: 'Rs.', INR: '₹', USD: '$', EUR: '€', GBP: '£', AUD: 'A$', CAD: 'CA$', JPY: '¥', CNY: 'CN¥', MYR: 'RM', SGD: 'S$',
  KRW: '₩', HKD: 'HK$', THB: '฿', NZD: 'NZ$', PKR: '₨', LKR: 'Rs', BDT: '৳', ZAR: 'R', RUB: '₽', TRY: '₺', BRL: 'R$',
};
const LAKH = new Set(['NPR', 'INR', 'PKR', 'LKR', 'BDT']);
// Per US dollar, for when the live feed is down.
const FALLBACK = { USD: 1, NPR: 141, INR: 88.1, EUR: 0.86, GBP: 0.75, AUD: 1.53, CAD: 1.38, JPY: 150 };

const loadRates = () => getJson('https://open.er-api.com/v6/latest/USD', { ms: 6000 }).then((d) => ({ ...FALLBACK, ...d.rates }), () => FALLBACK);

// Settings row -> { code, rate }, where rate is display units per stored unit.
function currencyFor(row, rates = FALLBACK) {
  const code3 = (v) => (/^[A-Z]{3}$/.test(v) ? v : 'NPR');
  const code = code3(row && row.currency), base = code3(row && row.base);
  if (code === base) return { code, rate: 1 };
  const own = Number(row.rates && row.rates[code]);
  if (own > 0) return { code, rate: 1 / own };
  if (rates[code] > 0 && rates[base] > 0) return { code, rate: rates[code] / rates[base] };
  return { code: base, rate: 1 };   // unknown pair: show the stored currency
}

function money(amount, { code, rate }) {
  const value = (Number(amount) || 0) * rate, size = Math.abs(value);
  const digits = size < 100 && size % 1 ? 2 : 0;
  const number = size.toLocaleString(LAKH.has(code) ? 'en-IN' : 'en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits });
  const symbol = SYMBOLS[code] || code;
  return (value < 0 && number !== '0' ? '-' : '') + symbol + (/^[A-Za-z.]+$/.test(symbol) ? ' ' : '') + number;
}

const DAY = 864e5;
const num = (v) => { const n = parseFloat(v); return Number.isFinite(n) ? n : 0; };
// Date-only values mean noon on the user's day; `offset` is their minutes east of UTC.
function when(value, offset) {
  const day = /^(\d{4}-\d{2}-\d{2})(T00:00:00(\.000)?Z)?$/.exec(String(value || '').trim());
  return day ? Date.parse(day[1] + 'T12:00:00Z') - offset * 60000 : Date.parse(value);
}

function interestOn(debt, now, offset) {
  const terms = debt.interest;
  if (!terms || !terms.enabled || !['flat', 'pct'].includes(terms.type)) return 0;
  const lent = when(debt.lentDate || debt.date, offset);
  const start = terms.chargeFrom === 'due' && debt.due ? when(debt.due, offset) : lent;
  if (!(now > start)) return 0;
  const period = 365 / ({ day: 365, week: 52, month: 12, year: 1 }[terms.freq || 'month'] || 12) * DAY;
  const flat = num(terms.flatAmount), rate = num(terms.rate) / 100;

  const dated = (list, sign, fallback) => (list || []).filter((x) => x && num(x.amount) > 0)
    .map((x) => ({ at: x.date ? when(x.date, offset) : fallback, change: sign * num(x.amount) })).filter((x) => !Number.isNaN(x.at));
  const sum = (list) => list.reduce((s, x) => s + x.change, 0);
  // The lending history counts only when it adds up to the amount.
  let lends = dated(debt.lendHistory, 1, lent);
  if (!lends.length || Math.abs(sum(lends) - num(debt.amount)) >= 0.01) lends = [{ at: start, change: num(debt.amount) }];
  const events = [...lends, ...dated(debt.payments, -1, start)].sort((a, b) => a.at - b.at);

  const settled = (n) => (n < 1e-9 ? 0 : n);
  let principal = settled(sum(events.filter((e) => e.at <= start))), interest = 0, from = start;
  const charge = (to) => {
    const periods = (to - from) / period;
    from = to;
    if (!principal) return;
    if (terms.type === 'flat') interest += flat * periods;
    else if (terms.compound) interest += (principal + interest) * (Math.pow(1 + rate, periods) - 1);
    else interest += principal * rate * periods;
  };
  for (const e of events.filter((x) => x.at > start && x.at < now)) {
    charge(e.at);
    principal = settled(principal + e.change);
  }
  charge(now);
  return interest;
}
const remaining = (debt, now, offset = 0) =>
  Math.max(0, num(debt.amount) + interestOn(debt, now, offset) - (debt.payments || []).reduce((s, p) => s + num(p && p.amount), 0));

module.exports = { loadRates, currencyFor, money, remaining, num };
