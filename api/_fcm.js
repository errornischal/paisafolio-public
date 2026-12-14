// Firebase Cloud Messaging (HTTP v1). Credentials: FIREBASE_SERVICE_ACCOUNT, the service
// account JSON pasted whole into a Vercel env var. Never logged, never sent to a client.
const crypto = require('crypto');

let account = null, cached = { token: '', exp: 0 };
function sa() {
  if (account) return account;
  try {
    const a = JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT || '');
    if (a.client_email && a.private_key && a.project_id) account = a;
  } catch (e) {}
  return account;
}
function configured() { return !!sa(); }

const b64u = (b) => Buffer.from(b).toString('base64').replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');

async function accessToken() {
  if (cached.token && Date.now() < cached.exp - 60000) return cached.token;
  const a = sa(), now = Math.floor(Date.now() / 1000);
  const head = b64u(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const claim = b64u(JSON.stringify({
    iss: a.client_email, scope: 'https://www.googleapis.com/auth/firebase.messaging',
    aud: 'https://oauth2.googleapis.com/token', iat: now, exp: now + 3600,
  }));
  const sig = b64u(crypto.createSign('RSA-SHA256').update(head + '.' + claim).sign(a.private_key));
  const r = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: 'grant_type=urn%3Aietf%3Aparams%3Aoauth%3Agrant-type%3Ajwt-bearer&assertion=' + head + '.' + claim + '.' + sig,
  });
  const j = await r.json();
  if (!r.ok || !j.access_token) throw new Error('fcm auth ' + r.status);
  cached = { token: j.access_token, exp: Date.now() + (j.expires_in || 3600) * 1000 };
  return cached.token;
}

// msg: { title, body, url, tag }. Returns 'ok' | 'gone' (drop the token) | 'error'.
async function sendOne(token, msg) {
  const a = sa();
  const url = msg.url || '/';
  const r = await fetch('https://fcm.googleapis.com/v1/projects/' + a.project_id + '/messages:send', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + await accessToken(), 'Content-Type': 'application/json' },
    body: JSON.stringify({ message: {
      token,
      notification: { title: String(msg.title).slice(0, 80), body: String(msg.body || '').slice(0, 240) },
      data: { url, tag: String(msg.tag || '') },
      android: { priority: 'high', notification: { channel_id: 'paisafolio', tag: msg.tag || undefined } },
      webpush: { fcm_options: { link: url }, notification: { icon: '/icon-192.png', badge: '/icon-192.png', tag: msg.tag || undefined } },
    } }),
  });
  if (r.ok) return 'ok';
  if (r.status === 404 || r.status === 400) {
    const t = await r.text();
    if (/UNREGISTERED|registration-token-not-registered|INVALID_ARGUMENT/.test(t)) return 'gone';
  }
  return 'error';
}

module.exports = { configured, sendOne };
