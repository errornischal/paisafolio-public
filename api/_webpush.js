// Standard Web Push (RFC 8291 payload encryption, RFC 8292 VAPID), no dependencies.
// The VAPID key is derived from CRON_SECRET, so there is no extra secret to manage.
// Changing CRON_SECRET changes the key; browsers then re-subscribe on their next visit.
const crypto = require('crypto');

const N = BigInt('0xffffffff00000000ffffffffffffffffbce6faada7179e84f3b9cac2fc632551');
let vapid = null;
function keys() {
  if (vapid) return vapid;
  const secret = String(process.env.CRON_SECRET || '').trim().replace(/^["']|["']$/g, '').trim();
  if (secret.length < 16) return null;
  let d, i = 0;
  do {
    d = Buffer.from(crypto.hkdfSync('sha256', secret, 'paisafolio', 'vapid-p256-' + i++, 32));
  } while (BigInt('0x' + d.toString('hex')) === 0n || BigInt('0x' + d.toString('hex')) >= N);
  const ecdh = crypto.createECDH('prime256v1');
  ecdh.setPrivateKey(d);
  const pub = ecdh.getPublicKey();
  const b = (x) => Buffer.from(x).toString('base64url');
  const key = crypto.createPrivateKey({ format: 'jwk', key: { kty: 'EC', crv: 'P-256', d: b(d), x: b(pub.subarray(1, 33)), y: b(pub.subarray(33)) } });
  vapid = { key, pub: b(pub) };
  return vapid;
}
function configured() { return !!keys(); }
function publicKey() { const k = keys(); return k ? k.pub : ''; }

function jwt(aud) {
  const k = keys();
  const enc = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
  const data = enc({ typ: 'JWT', alg: 'ES256' }) + '.' + enc({ aud, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: 'mailto:paisafolio@gmail.com' });
  const sig = crypto.sign('sha256', Buffer.from(data), { key: k.key, dsaEncoding: 'ieee-p1363' });
  return data + '.' + sig.toString('base64url');
}

function encrypt(sub, payload) {
  const ua = Buffer.from(sub.keys.p256dh, 'base64url');
  const auth = Buffer.from(sub.keys.auth, 'base64url');
  const eph = crypto.createECDH('prime256v1');
  const asPub = eph.generateKeys();
  const shared = eph.computeSecret(ua);
  const ikm = Buffer.from(crypto.hkdfSync('sha256', shared, auth, Buffer.concat([Buffer.from('WebPush: info\0'), ua, asPub]), 32));
  const salt = crypto.randomBytes(16);
  const cek = Buffer.from(crypto.hkdfSync('sha256', ikm, salt, Buffer.from('Content-Encoding: aes128gcm\0'), 16));
  const nonce = Buffer.from(crypto.hkdfSync('sha256', ikm, salt, Buffer.from('Content-Encoding: nonce\0'), 12));
  const c = crypto.createCipheriv('aes-128-gcm', cek, nonce);
  const body = Buffer.concat([c.update(Buffer.concat([Buffer.from(payload), Buffer.from([2])])), c.final(), c.getAuthTag()]);
  const rs = Buffer.alloc(4); rs.writeUInt32BE(4096);
  return Buffer.concat([salt, rs, Buffer.from([asPub.length]), asPub, body]);
}

// token: the browser's PushSubscription as JSON. Returns 'ok' | 'gone' | 'error'.
async function sendOne(token, msg) {
  let sub;
  try { sub = JSON.parse(token); } catch (e) { return 'gone'; }
  if (!sub || !/^https:\/\//.test(sub.endpoint || '') || !sub.keys || !sub.keys.p256dh || !sub.keys.auth) return 'gone';
  const payload = JSON.stringify({ title: String(msg.title).slice(0, 80), body: String(msg.body || '').slice(0, 240), url: msg.url || '/', tag: msg.tag || '' });
  const r = await fetch(sub.endpoint, {
    method: 'POST',
    headers: {
      Authorization: 'vapid t=' + jwt(new URL(sub.endpoint).origin) + ', k=' + publicKey(),
      'Content-Encoding': 'aes128gcm', 'Content-Type': 'application/octet-stream', TTL: '86400', Urgency: 'normal',
    },
    body: encrypt(sub, payload),
  });
  if (r.ok) return 'ok';
  if (r.status === 404 || r.status === 410) return 'gone';
  // A key change (CRON_SECRET rotated) also makes the push service refuse the old subscription.
  if (r.status === 401 || r.status === 403) return 'gone';
  return 'error';
}

module.exports = { configured, publicKey, sendOne };
