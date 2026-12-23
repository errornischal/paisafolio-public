// Folio's model calls. A person's own keys come with the request, are used for that call and
// never stored or logged. Everyone else is answered by the admin's keys (_pool.js).
const { open, originAllowed, clientIp, limited, bodyOf } = require('./_http.js');
const { configured, caller } = require('./_sb.js');
const { PROVIDERS, ask, askLive, listModels, redact } = require('./_providers.js');
const { pool, ready, report, take, giveBack, guestId } = require('./_pool.js');
const { CATEGORISE, FOLIO, LENGTHS } = require('./_folio.js');

const MAX = { message: 2_000, turns: 12, snapshot: 140_000, image: 3_000_000 };   // characters
const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

const refusedKey = (status) => status === 401 || status === 403;

function readKey(byok) {
  if (!byok || typeof byok !== 'object') return null;
  const provider = String(byok.provider || ''), key = String(byok.key || '').trim(), model = String(byok.model || '').trim();
  if (!Object.hasOwn(PROVIDERS, provider) || !/^\S{8,400}$/.test(key) || !/^[\w.:/@+-]{0,160}$/.test(model)) return null;
  return { provider, key, model };
}
// Several can come along: the chosen one first, the rest stand in for it.
const readKeys = (byok) => (Array.isArray(byok) ? byok : [byok]).slice(0, 5).map(readKey).filter((k) => k && k.model);

// Tries each key in turn, and for each its chosen model, then the provider's usual ones.
// `onPiece` gets the text as it is written; `onAgain` says a half-written answer starts over.
async function answer(keys, question, { ms, within = 55_000, onPiece, onAgain }) {
  const end = Date.now() + within;
  let last;
  for (const k of keys) {
    // With another key waiting, a silent one gets less time and no second try.
    const more = k !== keys[keys.length - 1], patience = more ? Math.min(ms, 12_000) : ms;
    let error;
    for (const model of [...new Set([k.model, ...(PROVIDERS[k.provider].suggest || [])])].slice(0, keys.length > 1 ? 2 : 3)) {
      const left = Math.min(patience, end - Date.now());
      if (left < 2_000) break;
      let begun = false;
      try {
        const text = await (onPiece
          ? askLive(k.provider, k.key, model, question, left, (t) => { begun = true; onPiece(t); })
            // Some accounts may not stream: ask the plain way before giving up on the model.
            .catch((e) => (e.status === 400 && !begun ? ask(k.provider, k.key, model, question, left) : Promise.reject(e)))
          : ask(k.provider, k.key, model, question, left));
        if (k.id) await report(k.id);
        return { text, model, via: k.provider };
      } catch (e) {
        error = last = e;
        if (begun && onAgain) onAgain();
        console.error('[ai]', k.id ? 'shared ' + k.id : 'own', k.provider, model, e.status, redact(e.message));
        // A refused key or a malformed request fails the same way on every model.
        if (refusedKey(e.status) || (more && e.status === 408) || (e.status < 500 && ![404, 408, 409, 429].includes(e.status))) break;
      }
    }
    if (k.id && error) { error.said = error.status + ' ' + redact(error.message); await report(k.id, error); }
    if (end - Date.now() < 2_000) break;
  }
  throw last || Object.assign(new Error('No key'), { status: 503 });
}

// Who may use the built-in AI, and how many questions they have a day.
async function guest(req, name) {
  const { settings, keys } = await pool();
  if (!settings.on || !keys.length) return { settings, refuse: 'none' };
  if (!originAllowed(req)) return { settings, refuse: 'none' };
  const me = configured() ? await caller(req) : null;
  if (!me && (!settings.guests || !settings.guestDay)) return { settings, refuse: 'sign' };
  const who = name + (me ? me.id : guestId(clientIp(req)));
  const got = await take(who, me ? settings.perDay : settings.guestDay, settings.allDay);
  return got === 'ok' ? { settings, who, keys: ready(keys) } : { settings, refuse: got, me };
}
const REFUSALS = {
  none: { error: 'Folio needs an AI key.', detail: 'Add a key from any AI provider in Settings, under Folio. Free keys work.', setup: true },
  sign: { error: 'Sign in to use Folio.', detail: 'It is free with a Paisafolio account.', signIn: true },
  all: { error: 'Folio is resting for today.', detail: 'Everyone together has used up today\u2019s questions. It is back tomorrow.' },
};
function refusal({ refuse, me, settings }) {
  const said = refuse !== 'you' ? REFUSALS[refuse] : me
    ? { error: 'You have used up today\u2019s questions.', detail: 'They come back tomorrow.' }
    : { error: 'You have used up today\u2019s free questions.', detail: 'Sign in for more, or come back tomorrow.', signIn: true };
  if (!settings.own) return { ...said, setup: false, ...(refuse === 'none' ? { error: 'Folio is not available right now.', detail: '' } : {}) };
  return refuse === 'you' || refuse === 'all' ? { ...said, setup: true, detail: said.detail + ' Your own AI key has no such limit.' } : said;
}

// What the app needs to know before anyone asks: the providers, and how the admin set Folio up.
async function setup() {
  const { settings: s, keys } = await pool().catch(() => ({ settings: { own: true, reply: 'live', speed: 'normal' }, keys: [] }));
  return {
    providers: Object.entries(PROVIDERS).map(([id, p]) => ({ id, label: p.label, console: p.console, note: p.note, suggest: p.suggest || [] })),
    shared: s.on && keys.length ? (s.guests && s.guestDay ? 'all' : 'signed') : '', own: s.own, reply: s.reply, speed: s.speed,
  };
}

// The models a key can use; also how the app checks a key.
async function models(res, own) {
  if (!own) return res.status(400).json({ error: 'Enter a valid key.' });
  try { return res.status(200).json({ models: (await listModels(own.provider, own.key)).slice(0, 400) }); } catch (e) {
    console.error('[ai] models', own.provider, e.status, redact(e.message));
    return refusedKey(e.status)
      ? res.status(401).json({ error: 'That key was refused. Check it and try again.' })
      : res.status(502).json({ error: e.status === 429 ? 'That key has reached its limit for now. Try again later.' : 'Could not reach that provider. Try again.' });
  }
}

// The app sends its categories, so the reply is one of them, a proposal, or nothing.
async function categorise(req, res, own, body) {
  const note = String(body.note || '').slice(0, 160).trim();
  const known = (Array.isArray(body.categories) ? body.categories : []).slice(0, 40)
    .map((c) => ({ id: String((c && c.id) || '').slice(0, 40), label: String((c && c.label) || '').slice(0, 60) }))
    .filter((c) => /^[\w-]+$/.test(c.id) && c.label);
  if (!note || !known.length) return res.status(400).json({ error: 'Nothing to categorise.' });
  let reply, who;
  try {
    // Counted apart from questions, so filing expenses never uses those up.
    if (!own.length) { const g = await guest(req, 'cat:'); if (g.refuse) return res.status(429).json({ error: 'Could not categorise that.' }); own = g.keys; who = g.who; }
    reply = await answer(own, {
      system: CATEGORISE, maxTokens: 800, temperature: 0,
      turns: [{ role: 'user', text: 'Categories:\n' + known.map((c) => c.id + ': ' + c.label).join('\n') + '\n\nNote: ' + note }],
    }, { ms: 8_000, within: 16_000 });
  } catch { if (who) await giveBack(who); return res.status(502).json({ error: 'Could not categorise that.' }); }
  const hit = known.find((c) => c.id.toLowerCase() === reply.text.toLowerCase());
  if (hit) return res.status(200).json({ category: hit.id });
  const [, name = '', group = '', icon = ''] = /^new\s*:\s*([^|\n]{2,40})(?:\|\s*([a-z]*))?(?:\s*\|\s*([a-z]*))?/i.exec(reply.text) || [];
  const label = name.trim().replace(/["'`.]+$/, '');
  const propose = /[a-z]/i.test(label) && label.length <= 28 ? { propose: { label, group: group.toLowerCase(), icon: icon.toLowerCase().slice(0, 20) } } : {};
  return res.status(200).json({ category: null, ...propose });
}

function readImage(img) {
  const mime = String((img && img.mime) || '').toLowerCase(), data = String((img && img.data) || '');
  return IMAGE_TYPES.includes(mime) && data.length <= MAX.image && /^[A-Za-z0-9+/]+={0,2}$/.test(data) ? { mime, data } : null;
}
function readSnapshot(value) {
  const json = value == null ? '' : typeof value === 'string' ? value : JSON.stringify(value);
  // The app fits its snapshot to size; this is the last resort, and the model is told.
  return json.length > MAX.snapshot ? json.slice(0, MAX.snapshot) + ' (cut off here: say the data is incomplete rather than guessing)' : json;
}
const REASONS = {
  400: 'The AI service rejected that request.',
  401: 'Your AI key was refused. Check it in Settings, under Folio.',
  402: 'Your AI account is out of credit.',
  403: 'Your AI key was refused. Check it in Settings, under Folio.',
  404: 'That model is not available on your key. Pick another in Settings.',
  408: 'The AI service took too long. Try again.',
  429: 'Your AI provider is rate limiting this key. Try again shortly.',
  413: 'Your records are too long for this model on your key. Pick a model that reads more in Settings.',
};
async function talk(req, res, own, body) {
  const image = readImage(body.image);
  if (body.image && !image) return res.status(400).json({ error: 'That image could not be read. Try a JPG or PNG photo.' });
  const message = String(body.message || '').slice(0, MAX.message).trim() || (image ? 'Here is a photo. Read it and fill in what it shows.' : '');
  if (!message) return res.status(400).json({ error: 'Ask something.' });
  const snapshot = readSnapshot(body.snapshot);
  const turns = (Array.isArray(body.history) ? body.history : []).slice(-MAX.turns)
    .map((t) => ({ role: t && t.role === 'model' ? 'model' : 'user', text: String((t && t.text) || '').slice(0, MAX.message).trim() })).filter((t) => t.text);
  while (turns.length && turns[0].role === 'model') turns.shift();   // some providers insist the user speaks first
  turns.push({ role: 'user', image, text: snapshot ? 'Here is my current data:\n```json\n' + snapshot + '\n```\n\n' + message : message });
  const g = own.length ? { settings: (await pool().catch(() => ({ settings: {} }))).settings, keys: own } : await guest(req, '');
  if (g.refuse) return res.status(g.refuse === 'you' || g.refuse === 'all' ? 429 : 503).json(refusal(g));
  const { extra, length } = g.settings, live = body.live === true;
  const system = FOLIO + (LENGTHS[length] || '') + (extra ? '\n\nFROM THE PEOPLE WHO RUN PAISAFOLIO\n' + extra : '');
  // Live answers go out as one JSON object per line. Nothing is sent before the first words,
  // so a failure until then is still an ordinary error.
  const send = (o) => {
    if (!res.headersSent) res.writeHead(200, { 'Content-Type': 'application/x-ndjson; charset=utf-8', 'Cache-Control': 'no-store, no-transform', 'X-Accel-Buffering': 'no' });
    res.write(JSON.stringify(o) + '\n');
  };
  const ways = live ? { onPiece: (t) => send({ t }), onAgain: () => send({ again: true }) } : {};
  try {
    // Room for the thinking some models do before they answer.
    const { text, model, via } = await answer(g.keys, { system, turns, maxTokens: length === 'long' ? 6000 : 4000, temperature: 0.4 }, { ms: 25_000, ...ways });
    const reply = { text, ...(g.who ? {} : { model, via }) };
    if (!live) return res.status(200).json(reply);
    send({ done: true, ...reply });
    return res.end();
  } catch (e) {
    if (g.who) await giveBack(g.who);
    const cannotSee = e.status === 400 && image && 'Your AI model could not read that image. Pick one that can see photos (Gemini Flash, for example) in Settings, under Folio.';
    const error = g.who ? 'Folio is busy right now. Try again in a moment.' : cannotSee || REASONS[e.status] || 'The AI service is busy right now. Try again in a moment.';
    if (!res.headersSent) return res.status(e.status === 429 ? 429 : 502).json({ error });
    send({ error });
    return res.end();
  }
}

module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (!open(req, res, 'POST')) return;
  if (limited(req, res, 'ai', 20) || limited(req, res, 'ai-hour', 200, 3_600_000)) return;
  const body = bodyOf(req);
  if (!body) return res.status(400).json({ error: 'Bad request body.' });
  if (body.task === 'providers') return res.status(200).json(await setup());
  if (body.task === 'models') return models(res, readKey(body.byok));
  const own = readKeys(body.byok);
  try { return await (body.task === 'categorise' ? categorise : talk)(req, res, own, body); } catch (e) {
    console.error('[ai]', e.status, redact(e.message));
    if (res.headersSent) return res.end();
    return res.status(502).json({ error: 'Folio is busy right now. Try again in a moment.' });
  }
};
