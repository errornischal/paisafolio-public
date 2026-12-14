// Sends one message to every device of the given users (or everyone), honouring each
// device's prefs for that kind, and forgets tokens FCM says are dead.
const fcm = require('./_fcm.js');
const web = require('./_webpush.js');
const { sbJson, sb } = require('./_sb.js');

async function pushTo({ userIds, kind, msg }) {
  if (!fcm.configured() && !web.configured()) return { sent: 0, skipped: 'Push is not set up on this deployment.' };
  let q = '/rest/v1/push_devices?select=token,user_id,prefs,platform';
  if (userIds) {
    if (!userIds.length) return { sent: 0 };
    q += '&user_id=in.(' + userIds.map(encodeURIComponent).join(',') + ')';
  }
  const devices = await sbJson(q);
  let sent = 0, gone = [];
  for (const d of devices || []) {
    if (kind && d.prefs && d.prefs[kind] === false) continue;
    const via = d.platform === 'web' ? web : fcm;
    if (!via.configured()) continue;
    const r = await via.sendOne(d.token, msg).catch(() => 'error');
    if (r === 'ok') sent++;
    else if (r === 'gone') gone.push(d.token);
  }
  for (const t of gone) await sb('/rest/v1/push_devices?token=eq.' + encodeURIComponent(t), { method: 'DELETE' }).catch(() => {});
  return { sent, dropped: gone.length };
}

module.exports = { pushTo };
