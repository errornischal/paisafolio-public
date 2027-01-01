// One message to every device of the given users (or everyone), respecting what each device
// asked for. Browsers get Web Push and the Android app Firebase; an app without Firebase
// collects from push_inbox (see push.js).
const web = require('./_webpush.js');
const fcm = require('./_fcm.js');
const { select, remove, write, isIn } = require('./_sb.js');

const DEVICE_ID = /^[A-Za-z0-9_-]{43}$/;
const clip = (s, n) => String(s || '').slice(0, n);

// What one device chose for this kind: nothing while paused or switched off; a browser also
// learns whether to stay silent or stay on screen (the Android app decides that itself).
function choice(d, kind, now = Date.now()) {
  const prefs = d.prefs || {}, style = prefs.style || {}, hour = new Date(now + (Number(d.tz_offset) || 0) * 60000).getUTCHours();
  if ((kind && prefs[kind] === false) || (kind && Number(prefs.until) > now)) return null;
  const level = ((style.kinds || {})[kind] || {}).level || (style.all || {}).level, { on, from = 22, to = 7 } = style.quiet || {};
  const quiet = on && kind && (from <= to ? hour >= from && hour < to : hour >= from || hour < to);
  return { silent: !!quiet || level === 'quiet', stay: !quiet && level === 'high' };
}

async function pushTo({ userIds, kind, msg }) {
  if (userIds && !userIds.length) return { sent: 0, dropped: 0 };
  const m = { title: clip(msg.title, 120), body: clip(msg.body, 500), url: clip(msg.url || '/', 200), tag: clip(msg.tag, 60) };
  const devices = (await select('push_devices', 'token,prefs,platform,tz_offset', userIds ? isIn('user_id', userIds) : ''))
    .map((d) => ({ ...d, how: choice(d, kind) })).filter((d) => d.how);
  const viaInbox = (d) => d.platform === 'android' && DEVICE_ID.test(d.token);

  const results = await Promise.all(devices.filter((d) => !viaInbox(d)).map(async (d) => {
    const via = d.platform === 'web' ? web : fcm;
    const result = via.configured() ? await via.sendOne(d.token, d.platform === 'web' ? { ...m, ...d.how } : m).catch(() => 'error') : 'off';
    if (result === 'gone') await remove('push_devices', 'token=eq.' + encodeURIComponent(d.token)).catch(() => {});
    return result;
  }));
  const inbox = devices.filter(viaInbox).map((d) => ({ token: d.token, ...m }));
  const queued = inbox.length ? await write('POST', 'push_inbox', '', inbox).then(() => inbox.length, () => 0) : 0;
  return { sent: queued + results.filter((r) => r === 'ok').length, dropped: results.filter((r) => r === 'gone').length };
}

module.exports = { pushTo, choice, DEVICE_ID };
