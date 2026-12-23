// Folio's model calls. Each user sends their own provider key with the request; it is used
// for that one call and never stored or logged.
const { open, limited, bodyOf } = require('./_http.js');
const { PROVIDERS, ask, listModels } = require('./_providers.js');
const { CATEGORISE, FOLIO } = require('./_folio.js');

const MAX = { message: 2_000, turns: 12, snapshot: 140_000, image: 3_000_000 };   // characters
const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

// Provider errors sometimes echo part of the key; that must not reach the logs.
const redact = (s) => String(s || '').replace(/\b(sk|gsk|csk|pk|rk)[-_][\w-]{6,}|\bAIza[\w-]{10,}|\bAQ\.[\w-]{10,}|\bBearer\s+\S+/g, '[redacted]').slice(0, 200);
const refusedKey = (status) => status === 401 || status === 403;

function readKey(byok) {
  if (!byok || typeof byok !== 'object') return null;
  const provider = String(byok.provider || ''), key = String(byok.key || '').trim(), model = String(byok.model || '').trim();
  if (!Object.hasOwn(PROVIDERS, provider) || !/^\S{8,400}$/.test(key) || !/^[\w.:/@+-]{0,160}$/.test(model)) return null;
  return { provider, key, model };
}

// The chosen model first; when it is busy or gone, the provider's usual ones.
async function answer(own, question, ms) {
  let last;
  const models = [...new Set([own.model, ...(PROVIDERS[own.provider].suggest || [])])].slice(0, 3);
  for (const model of models) {
    try { return { text: await ask(own.provider, own.key, model, question, ms), model, via: own.provider }; } catch (e) {
      last = e;
      console.error('[ai]', own.provider, model, e.status, redact(e.message));
      // A refused key or a malformed request fails the same way on every model.
      if (refusedKey(e.status) || (e.status < 500 && ![404, 408, 409, 429].includes(e.status))) break;
    }
  }
  throw last;
}

const providers = () => ({
  providers: Object.entries(PROVIDERS).map(([id, p]) => ({ id, label: p.label, console: p.console, note: p.note, suggest: p.suggest || [] })),
});

// The models a key can use; also how the app checks a key.
async function models(res, own) {
  if (!own) return res.status(400).json({ error: 'Enter a valid key.' });
  try { return res.status(200).json({ models: (await listModels(own.provider, own.key)).slice(0, 400) }); } catch (e) {
    console.error('[ai] models', own.provider, e.status, redact(e.message));
    return refusedKey(e.status)
      ? res.status(401).json({ error: 'That key was refused. Check it and try again.' })
      : res.status(502).json({ error: 'Could not reach that provider. Try again.' });
  }
}

// The app sends its categories, so the reply is one of them, a proposal, or nothing.
async function categorise(res, own, body) {
  const note = String(body.note || '').slice(0, 160).trim();
  const known = (Array.isArray(body.categories) ? body.categories : []).slice(0, 40)
    .map((c) => ({ id: String((c && c.id) || '').slice(0, 40), label: String((c && c.label) || '').slice(0, 60) }))
    .filter((c) => /^[\w-]+$/.test(c.id) && c.label);
  if (!note || !known.length) return res.status(400).json({ error: 'Nothing to categorise.' });
  let reply;
  try {
    reply = await answer(own, {
      system: CATEGORISE, maxTokens: 800, temperature: 0,
      turns: [{ role: 'user', text: 'Categories:\n' + known.map((c) => c.id + ': ' + c.label).join('\n') + '\n\nNote: ' + note }],
    }, 8_000);
  } catch { return res.status(502).json({ error: 'Could not categorise that.' }); }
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
};
async function talk(res, own, body) {
  const image = readImage(body.image);
  if (body.image && !image) return res.status(400).json({ error: 'That image could not be read. Try a JPG or PNG photo.' });
  const message = String(body.message || '').slice(0, MAX.message).trim() || (image ? 'Here is a photo. Read it and fill in what it shows.' : '');
  if (!message) return res.status(400).json({ error: 'Ask something.' });
  const snapshot = readSnapshot(body.snapshot);
  const turns = (Array.isArray(body.history) ? body.history : []).slice(-MAX.turns)
    .map((t) => ({ role: t && t.role === 'model' ? 'model' : 'user', text: String((t && t.text) || '').slice(0, MAX.message).trim() })).filter((t) => t.text);
  while (turns.length && turns[0].role === 'model') turns.shift();   // some providers insist the user speaks first
  turns.push({ role: 'user', image, text: snapshot ? 'Here is my current data:\n```json\n' + snapshot + '\n```\n\n' + message : message });
  try {
    // Room for the thinking some models do before they answer.
    return res.status(200).json(await answer(own, { system: FOLIO, turns, maxTokens: 4000, temperature: 0.4 }, 25_000));
  } catch (e) {
    const cannotSee = e.status === 400 && image && 'Your AI model could not read that image. Pick one that can see photos (Gemini Flash, for example) in Settings, under Folio.';
    return res.status(e.status === 429 ? 429 : 502).json({ error: cannotSee || REASONS[e.status] || 'The AI service is busy right now. Try again in a moment.' });
  }
}

module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (!open(req, res, 'POST')) return;
  if (limited(req, res, 'ai', 20) || limited(req, res, 'ai-hour', 200, 3_600_000)) return;
  const body = bodyOf(req);
  if (!body) return res.status(400).json({ error: 'Bad request body.' });
  if (body.task === 'providers') return res.status(200).json(providers());
  const own = readKey(body.byok);
  if (body.task === 'models') return models(res, own);
  if (!own || !own.model) {
    return res.status(503).json({ error: 'Folio needs your AI key.', detail: 'Add a key from any AI provider in Settings, under Folio. Free keys work.', setup: true });
  }
  return body.task === 'categorise' ? categorise(res, own, body) : talk(res, own, body);
};
