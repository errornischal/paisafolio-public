// Firebase Cloud Messaging (HTTP v1). FIREBASE_SERVICE_ACCOUNT holds the service account
// JSON; it is never logged and never leaves the server.
const crypto = require('crypto');

let account;
function serviceAccount() {
  if (account !== undefined) return account;
  try { account = JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT || ''); } catch { account = null; }
  if (!account || !account.client_email || !account.private_key || !account.project_id) account = null;
  return account;
}
const configured = () => !!serviceAccount();

async function newAccess() {
  const { client_email, private_key } = serviceAccount(), now = Math.floor(Date.now() / 1000);
  const part = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
  const claim = part({ alg: 'RS256', typ: 'JWT' }) + '.' + part({
    iss: client_email, scope: 'https://www.googleapis.com/auth/firebase.messaging',
    aud: 'https://oauth2.googleapis.com/token', iat: now, exp: now + 3600,
  });
  const signature = crypto.sign('RSA-SHA256', Buffer.from(claim), private_key).toString('base64url');
  const r = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST', body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: claim + '.' + signature }),
  });
  const j = await r.json();
  if (!r.ok || !j.access_token) throw new Error('fcm auth ' + r.status);
  return { token: j.access_token, until: Date.now() + ((j.expires_in || 3600) - 60) * 1000 };
}
// The promise is kept, so a burst of messages asks Google once.
let access = null;
async function accessToken() {
  const now = access && await access.catch(() => null);
  if (now && Date.now() < now.until) return now.token;
  return (await (access = newAccess())).token;
}

// 'ok', 'gone' (forget this device) or 'error'.
async function sendOne(token, msg) {
  const r = await fetch('https://fcm.googleapis.com/v1/projects/' + serviceAccount().project_id + '/messages:send', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + await accessToken(), 'Content-Type': 'application/json' },
    // Data only, so the app shows it the same way whether it is open or closed.
    body: JSON.stringify({ message: { token, data: { title: msg.title, body: msg.body, url: msg.url, tag: msg.tag }, android: { priority: 'high', ttl: '86400s' } } }),
  });
  if (r.ok) return 'ok';
  const unknown = [400, 404].includes(r.status) && /UNREGISTERED|registration-token-not-registered|INVALID_ARGUMENT/.test(await r.text());
  return unknown ? 'gone' : 'error';
}

module.exports = { configured, sendOne };
