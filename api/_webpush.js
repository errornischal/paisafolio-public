// Web Push (RFC 8291 encryption, RFC 8292 VAPID) without a dependency. The VAPID key comes
// from CRON_SECRET, so there is no extra secret; changing it makes browsers subscribe again.
const crypto = require('crypto');
const { cronSecret } = require('./_http.js');

// The browsers' own push services. Anything else in a stored subscription is not contacted.
const SERVICES = /^https:\/\/([\w-]+\.)*(googleapis\.com|push\.services\.mozilla\.com|notify\.windows\.com|push\.apple\.com)\//;
const CURVE_ORDER = BigInt('0xffffffff00000000ffffffffffffffffbce6faada7179e84f3b9cac2fc632551');
const b64 = (bytes) => Buffer.from(bytes).toString('base64url');
const hkdf = (secret, salt, info, size) => Buffer.from(crypto.hkdfSync('sha256', secret, salt, info, size));

let vapid;
function keys() {
  if (vapid) return vapid;
  const secret = cronSecret();
  if (secret.length < 16) return null;
  let d, n, i = 0;
  do {
    d = hkdf(secret, 'paisafolio', 'vapid-p256-' + i++, 32);
    n = BigInt('0x' + d.toString('hex'));
  } while (n === 0n || n >= CURVE_ORDER);
  const ecdh = crypto.createECDH('prime256v1');
  ecdh.setPrivateKey(d);
  const pub = ecdh.getPublicKey();
  const jwk = { kty: 'EC', crv: 'P-256', d: b64(d), x: b64(pub.subarray(1, 33)), y: b64(pub.subarray(33)) };
  return vapid = { key: crypto.createPrivateKey({ format: 'jwk', key: jwk }), pub: b64(pub) };
}
const configured = () => !!keys();
const publicKey = () => (keys() || { pub: '' }).pub;

function authorization(endpoint) {
  const part = (o) => b64(JSON.stringify(o));
  const claim = part({ typ: 'JWT', alg: 'ES256' }) + '.' + part({
    aud: new URL(endpoint).origin, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: 'mailto:paisafolio@gmail.com',
  });
  return 'vapid t=' + claim + '.' + b64(crypto.sign('sha256', Buffer.from(claim), { key: keys().key, dsaEncoding: 'ieee-p1363' })) + ', k=' + publicKey();
}

function encrypt({ p256dh, auth }, payload) {
  const theirs = Buffer.from(p256dh, 'base64url'), once = crypto.createECDH('prime256v1'), ours = once.generateKeys();
  const secret = hkdf(once.computeSecret(theirs), Buffer.from(auth, 'base64url'), Buffer.concat([Buffer.from('WebPush: info\0'), theirs, ours]), 32);
  const salt = crypto.randomBytes(16);
  const cipher = crypto.createCipheriv('aes-128-gcm', hkdf(secret, salt, 'Content-Encoding: aes128gcm\0', 16), hkdf(secret, salt, 'Content-Encoding: nonce\0', 12));
  const recordSize = Buffer.from([0, 0, 16, 0]);   // 4096
  return Buffer.concat([salt, recordSize, Buffer.from([ours.length]), ours, cipher.update(payload), cipher.update(Buffer.from([2])), cipher.final(), cipher.getAuthTag()]);
}

// `token` is the browser's PushSubscription as JSON. 'ok', 'gone' (forget it) or 'error'.
async function sendOne(token, msg) {
  let sub;
  try { sub = JSON.parse(token); } catch { return 'gone'; }
  if (!sub || !SERVICES.test(sub.endpoint) || !sub.keys || !sub.keys.p256dh || !sub.keys.auth) return 'gone';
  const payload = JSON.stringify({ ...msg, title: msg.title.slice(0, 80), body: msg.body.slice(0, 240) });
  const r = await fetch(sub.endpoint, {
    method: 'POST',
    headers: { Authorization: authorization(sub.endpoint), 'Content-Encoding': 'aes128gcm', 'Content-Type': 'application/octet-stream', TTL: '86400', Urgency: 'normal' },
    body: encrypt(sub.keys, payload),
  });
  if (r.ok) return 'ok';
  // 401 and 403: the VAPID key changed since this browser subscribed.
  return [401, 403, 404, 410].includes(r.status) ? 'gone' : 'error';
}

module.exports = { configured, publicKey, sendOne };
