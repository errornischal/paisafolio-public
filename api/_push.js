// Sends one message to every device of the given users (or everyone), honouring each
// device's prefs for that kind. Browsers get Web Push; the Android app collects its
// messages from push_inbox (api/push.js GET with X-Device) in the background.
const web = require('./_webpush.js');
const { sbJson, sb } = require('./_sb.js');

const clip = (s, n) => String(s || '').slice(0, n);

async function pushTo({ userIds, kind, msg }) {
  let q = '/rest/v1/push_devices?select=token,user_id,prefs,platform';
  if (userIds) {
    if (!userIds.length) return { sent: 0 };
    q += '&user_id=in.(' + userIds.map(encodeURIComponent).join(',') + ')';
  }
  const devices = await sbJson(q);
  let sent = 0;
  const gone = [], inbox = [];
  for (const d of devices || []) {
    if (kind && d.prefs && d.prefs[kind] === false) continue;
    if (d.platform === 'android') {
      inbox.push({ token: d.token, title: clip(msg.title, 120), body: clip(msg.body, 500), url: clip(msg.url || '/', 200), tag: clip(msg.tag, 60) });
      continue;
    }
    if (!web.configured()) continue;
    const r = await web.sendOne(d.token, msg).catch(() => 'error');
    if (r === 'ok') sent++;
    else if (r === 'gone') gone.push(d.token);
  }
  if (inbox.length) {
    const r = await sb('/rest/v1/push_inbox', { method: 'POST', headers: { 'Content-Type': 'application/json', Prefer: 'return=minimal' }, body: JSON.stringify(inbox) });
    if (r.ok) sent += inbox.length;
  }
  for (const t of gone) await sb('/rest/v1/push_devices?token=eq.' + encodeURIComponent(t), { method: 'DELETE' }).catch(() => {});
  return { sent, dropped: gone.length };
}

module.exports = { pushTo };
