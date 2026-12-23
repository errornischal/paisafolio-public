// Folio's built-in AI: the admin's own keys, tried in order, resting the ones that fail.
// Keys are locked before they reach the database and never leave the server again.
const crypto = require('crypto');
const { configured, sbJson, select } = require('./_sb.js');
const { PROVIDERS } = require('./_providers.js');

const lockKey = () => Buffer.from(crypto.hkdfSync('sha256', String(process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim(), 'paisafolio', 'ai-keys', 32));
function seal(text, provider) {
  const iv = crypto.randomBytes(12), c = crypto.createCipheriv('aes-256-gcm', lockKey(), iv).setAAD(Buffer.from(provider));
  const body = Buffer.concat([c.update(text, 'utf8'), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), body]).toString('base64');
}
// Null when the server's own key has changed since: the admin then enters it again.
function unseal(secret, provider) {
  try {
    const b = Buffer.from(secret, 'base64');
    const d = crypto.createDecipheriv('aes-256-gcm', lockKey(), b.subarray(0, 12)).setAAD(Buffer.from(provider)).setAuthTag(b.subarray(12, 28));
    return Buffer.concat([d.update(b.subarray(28)), d.final()]).toString('utf8');
  } catch { return null; }
}

// SETTINGS. Everything the admin can change about Folio, with what holds until they do.
const CHOICES = { reply: ['live', 'typed', 'once'], speed: ['normal', 'fast', 'slow'], length: ['normal', 'short', 'long'] };
const NUMBERS = { perDay: [40, 1, 1000], guestDay: [10, 0, 200], allDay: [1500, 10, 100_000] };
const SWITCHES = { on: true, guests: true, own: true };
function cleanSettings(s) {
  const from = s && typeof s === 'object' ? s : {}, out = {};
  for (const [k, on] of Object.entries(SWITCHES)) out[k] = typeof from[k] === 'boolean' ? from[k] : on;
  for (const [k, list] of Object.entries(CHOICES)) out[k] = list.includes(from[k]) ? from[k] : list[0];
  for (const [k, [usual, lo, hi]] of Object.entries(NUMBERS)) {
    const n = Math.round(Number(from[k]));
    out[k] = from[k] != null && from[k] !== '' && Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : usual;
  }
  out.extra = String(from.extra || '').replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, ' ').trim().slice(0, 1000);
  return out;
}

// Read at most every 20 seconds per instance.
let kept = null;
const forget = () => { kept = null; };
async function pool() {
  if (!configured()) return { settings: cleanSettings({ on: false }), keys: [] };
  if (kept && Date.now() - kept.at < 20_000) return kept;
  const [[row], keys] = await Promise.all([
    select('ai_settings', 'data'),
    select('ai_keys', 'id,provider,model,secret,rest_until', 'active=is.true&order=position,id&limit=30'),
  ]);
  kept = { at: Date.now(), settings: cleanSettings(row && row.data), keys: keys.filter((k) => Object.hasOwn(PROVIDERS, k.provider)) };
  return kept;
}
// Rested keys in the admin's order, then the tired ones, soonest first: better a try than nothing.
function ready(keys, now = Date.now()) {
  const until = (k) => (k.rest_until ? Date.parse(k.rest_until) : 0), tired = (k) => until(k) > now;
  return [...keys.filter((k) => !tired(k)), ...keys.filter(tired).sort((a, b) => until(a) - until(b))]
    .map((k) => ({ id: k.id, provider: k.provider, model: k.model, key: unseal(k.secret, k.provider) })).filter((k) => k.key);
}

// How long a key rests after each kind of failure, in seconds; it doubles while it keeps failing.
const restFor = (status) => (status === 401 || status === 403 ? 1800 : status === 402 ? 1800 : status === 429 ? 60 : status === 404 ? 600 : status === 408 || status >= 500 ? 30 : 0);
const rpc = (name, args) => sbJson('/rest/v1/rpc/' + name, { method: 'POST', body: JSON.stringify(args) });
async function report(id, error) {
  const rest = error ? restFor(error.status) : 0, mine = kept && kept.keys.find((k) => k.id === id);
  if (mine) mine.rest_until = rest ? new Date(Date.now() + rest * 1000).toISOString() : null;
  try { await rpc('ai_key_result', { p_id: id, p_ok: !error, p_error: error ? String(error.said || error.status) : '', p_rest: rest }); } catch (e) { console.error('[ai] report', e.status); }
}

const take = (who, max, all) => rpc('ai_take', { p_who: who, p_max: max, p_all: all });
const giveBack = (who) => rpc('ai_give_back', { p_who: who }).catch(() => {});
// A visitor without an account is counted by address, kept only as a keyed hash.
const guestId = (ip) => 'ip:' + crypto.createHmac('sha256', lockKey()).update(ip).digest('hex').slice(0, 32);

module.exports = { seal, unseal, cleanSettings, pool, forget, ready, report, take, giveBack, guestId };
