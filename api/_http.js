// Shared by every route: who may call, how often, and outgoing requests with a time limit.
const crypto = require('crypto');

// Hosts besides this deployment that may call the public price routes from a browser.
const FRIENDS = ['localhost', '127.0.0.1'];

const hostOf = (url) => { try { return new URL(url).hostname.toLowerCase(); } catch { return ''; } };
const ownHost = (req) => hostOf('https://' + String(req.headers.host || ''));

// This project's own deployments: <project>.vercel.app and <project>-<hash>-<scope>.vercel.app.
function isOwnDeployment(host) {
  const prod = String(process.env.VERCEL_PROJECT_PRODUCTION_URL || '').trim().toLowerCase();
  if (!prod || !host.endsWith('.vercel.app')) return false;
  return host === prod || host.startsWith(prod.replace(/\.vercel\.app$/, '') + '-');
}

function originAllowed(req) {
  const host = hostOf(req.headers.origin);
  if (!host) return false;
  const extra = String(process.env.ALLOWED_ORIGINS || '').split(',').map((o) => hostOf(o.trim()));
  return host === ownHost(req) || FRIENDS.includes(host) || extra.includes(host) || isOwnDeployment(host);
}

// Opens a public route. False means the answer (preflight, refusal) has been sent.
function open(req, res, method) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  if (req.headers.origin) {
    if (!originAllowed(req)) { res.status(403).json({ error: 'Origin not allowed.' }); return false; }
    res.setHeader('Access-Control-Allow-Origin', req.headers.origin);
    res.setHeader('Vary', 'Origin');
  }
  if (req.method === 'OPTIONS') {
    res.setHeader('Access-Control-Allow-Methods', method + ', OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
    res.setHeader('Access-Control-Max-Age', '86400');
    res.status(204).end();
    return false;
  }
  if (req.method !== method) { res.status(405).json({ error: 'Use ' + method + '.' }); return false; }
  return true;
}

// For routes that act on an account: only pages of this very host.
function foreignOrigin(req) {
  return !!req.headers.origin && hostOf(req.headers.origin) !== ownHost(req);
}

// Request counts live in this instance's memory: they stop bursts from one client, they
// are not a global quota.
const buckets = new Map();
const MAX_BUCKETS = 5000;

// Vercel sets these headers at its edge; a client cannot choose them.
function clientIp(req) {
  const h = req.headers;
  return String(h['x-real-ip'] || '').trim() || String(h['x-forwarded-for'] || '').split(',')[0].trim() || 'unknown';
}
function bucketFor(req, name, windowMs) {
  const now = Date.now(), key = name + '|' + clientIp(req);
  let b = buckets.get(key);
  if (!b || now - b.start >= windowMs) buckets.set(key, b = { start: now, n: 0 });
  if (buckets.size > MAX_BUCKETS) {
    for (const [k, v] of buckets) if (now - v.start >= windowMs) buckets.delete(k);
    if (buckets.size > MAX_BUCKETS) buckets.clear();
  }
  return b;
}
function tooMany(res, b, windowMs) {
  res.setHeader('Retry-After', String(Math.max(1, Math.ceil((b.start + windowMs - Date.now()) / 1000))));
  res.setHeader('Cache-Control', 'no-store');
  res.status(429).json({ error: 'Too many requests. Try again in a minute.' });
  return true;
}
// Counts this request. True once the client is over `max` (the 429 is sent).
function limited(req, res, name, max, windowMs = 60_000) {
  const b = bucketFor(req, name, windowMs);
  return ++b.n > max && tooMany(res, b, windowMs);
}

const tidySecret = (v) => String(v || '').trim().replace(/^["']|["']$/g, '').trim();
const cronSecret = () => tidySecret(process.env.CRON_SECRET);

// Lets only the scheduled job in. After ten wrong secrets a client is refused even with
// the right one, so guessing gains nothing.
function cronOnly(req, res, name) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST' && req.method !== 'GET') { res.status(405).json({ error: 'Use POST.' }); return false; }
  const b = bucketFor(req, name + '-auth', 60_000);
  if (b.n >= 10) { tooMany(res, b, 60_000); return false; }
  const want = Buffer.from(cronSecret());
  if (!want.length) { res.status(503).json({ error: 'Not configured' }); return false; }
  const m = /^Bearer\s+(.+)$/i.exec(String(req.headers.authorization || ''));
  const got = Buffer.from(tidySecret(m && m[1]));
  if (got.length === want.length && crypto.timingSafeEqual(got, want)) return true;
  b.n++;
  res.status(401).json({ error: 'Unauthorized' });
  return false;
}

async function getText(url, { ms = 8000, headers } = {}) {
  const r = await fetch(url, { headers, signal: AbortSignal.timeout(ms) });
  if (!r.ok) throw new Error(hostOf(url) + ' answered ' + r.status);
  return r.text();
}
async function getJson(url, opts = {}) {
  return JSON.parse(await getText(url, { ...opts, headers: { Accept: 'application/json', ...opts.headers } }));
}

const bodyOf = (req) => {
  let b = req.body;
  if (typeof b === 'string') { try { b = JSON.parse(b); } catch { b = null; } }
  return b && typeof b === 'object' ? b : null;
};

module.exports = { open, originAllowed, foreignOrigin, clientIp, limited, cronOnly, cronSecret, getText, getJson, bodyOf };
