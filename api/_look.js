// What an admin may set for the whole site. Anything not listed here is dropped, so a
// look can never carry markup, scripts or outside files into other people's pages.
const HEX = /^#[0-9a-f]{6}$/i;
const PAGES = ['dash', 'assets', 'spend', 'debts', 'plan', 'analytics', 'settings'];
const HOME = ['needs', 'alloc', 'facts', 'pnl', 'movers', 'recent'];
const HIDE = ['past', 'folio', 'search', 'eye', 'theme', 'live', 'ranges', 'sum', 'needs', 'alloc', 'facts', 'pnl', 'movers', 'recent',
  'bills', 'flow', 'habits', 'recur', 'perf', 'own', 'lent', 'ahead', 'hindsight', 'target', 'forecast', 'tour', 'install', 'circle'];
const TYPES = ['liquidity', 'crypto', 'stock', 'commodity', 'property', 'other'];
const NUMBERS = { d: [.8, 1.5], ts: [.85, 1.35], r: [0, 2], mo: [.4, 2], num: [.7, 1.3] };
const WORDS = {
  font: ['anek', 'poppins', 'inter', 'plex', 'grotesk', 'mono', 'system'], numFont: ['anek', 'poppins', 'inter', 'plex', 'grotesk', 'mono', 'system'],
  theme: ['dark', 'light', 'auto'], motion: ['full', 'off'], sky: ['night', 'dawn', 'day', 'dusk', 'none'], nav: ['icons'], live: ['off'],
};

const text = (v, n) => String(v == null ? '' : v).replace(/[\u0000-\u001f\u007f<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n);
const list = (v, allowed) => (Array.isArray(v) ? [...new Set(v.filter((x) => allowed.includes(x)))] : []);
const colours = (v, keys) => Object.fromEntries(keys.filter((k) => v && HEX.test(v[k])).map((k) => [k, v[k].toLowerCase()]));

// The admin's own css may not load anything or hide what it does behind escapes.
function cssProblem(css) {
  if (css.length > 8000) return 'Your own css is too long. Keep it under 8,000 characters.';
  if (/[<\\]|@import|@charset|@namespace|url\s*\(|image-set|src\s*\(|expression\s*\(|javascript:/i.test(css)) {
    return 'Your own css cannot load files, and cannot use < or \\.';
  }
  return '';
}

// Returns { look } or { error }. Empty and default values are left out.
function cleanLook(raw) {
  const v = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {}, look = {};
  const keep = (key, value) => { if (Array.isArray(value) ? value.length : value && Object.keys(value).length) look[key] = value; };
  for (const [k, [lo, hi]] of Object.entries(NUMBERS)) {
    const n = Number(v[k]);
    if (v[k] != null && Number.isFinite(n) && Math.abs(n - 1) > .004) look[k] = Math.round(Math.min(hi, Math.max(lo, n)) * 100) / 100;
  }
  for (const [k, allowed] of Object.entries(WORDS)) if (allowed.includes(v[k])) look[k] = v[k];
  for (const k of ['accent', 'up', 'down']) if (HEX.test(v[k])) look[k] = v[k].toLowerCase();
  keep('dark', colours(v.dark, ['bg', 'card', 'text']));
  keep('light', colours(v.light, ['bg', 'card', 'text']));
  keep('types', colours(v.types, TYPES));
  // Home and Settings always stay: without them nobody finds the way back.
  keep('off', list(v.off, PAGES).filter((p) => p !== 'dash' && p !== 'settings'));
  const order = list(v.order, PAGES);
  if (order.length === PAGES.length && order.join() !== PAGES.join()) look.order = order;
  const home = list(v.home, HOME);
  if (home.length === HOME.length && home.join() !== HOME.join()) look.home = home;
  keep('hide', list(v.hide, HIDE));
  const words = {};
  for (const [from, to] of Object.entries(v.words && typeof v.words === 'object' ? v.words : {}).slice(0, 300)) {
    const a = text(from, 200), b = text(to, 200);
    if (a && b && a !== b && a !== '__proto__') words[a] = b;
  }
  keep('words', words);
  const css = String(v.css || '').replace(/\r/g, '').trim(), error = cssProblem(css);
  if (error) return { error };
  if (css) look.css = css;
  return { look };
}

module.exports = { cleanLook };
