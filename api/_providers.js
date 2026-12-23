// AI providers behind one interface, for people's own keys and the admin's.
// Model ids come from each provider's own list.
// OpenAI's reasoning models accept only their own temperature.
const NO_TEMPERATURE = /^(openai\/)?(gpt-5|o\d)/;

const SHAPES = {
  openai: {
    ask: (base) => base + '/chat/completions',
    list: (base) => base + '/models',
    headers: (key) => ({ Authorization: 'Bearer ' + key }),
    body: (model, q, limit = 'max_tokens') => ({ model, messages: chat(q), [limit]: q.maxTokens, ...(NO_TEMPERATURE.test(model) ? {} : { temperature: q.temperature }) }),
    text: (d) => d.choices?.[0]?.message?.content,
    piece: (d) => d.choices?.[0]?.delta?.content,
    models: (d) => d.data,
  },
  anthropic: {
    ask: (base) => base + '/messages',
    list: (base) => base + '/models?limit=100',
    headers: (key) => ({ 'x-api-key': key, 'anthropic-version': '2023-06-01' }),
    body: (model, q) => ({
      model, system: q.system, max_tokens: q.maxTokens,
      messages: q.turns.map((t) => ({ role: t.role === 'model' ? 'assistant' : 'user', content: t.image
        ? [{ type: 'image', source: { type: 'base64', media_type: t.image.mime, data: t.image.data } }, { type: 'text', text: t.text }]
        : t.text })),
    }),
    text: (d) => joinText(d.content),
    piece: (d) => d.delta?.text,
    models: (d) => d.data,
  },
  google: {
    ask: (base, model) => base + '/models/' + encodeURIComponent(model) + ':generateContent',
    list: (base) => base + '/models?pageSize=200',
    headers: (key) => ({ 'x-goog-api-key': key }),
    body: (model, q) => ({
      systemInstruction: { parts: [{ text: q.system }] },
      contents: q.turns.map((t) => ({ role: t.role, parts: [...(t.image ? [{ inline_data: { mime_type: t.image.mime, data: t.image.data } }] : []), { text: t.text }] })),
      generationConfig: { temperature: q.temperature, maxOutputTokens: q.maxTokens },
    }),
    askLive: (base, model) => base + '/models/' + encodeURIComponent(model) + ':streamGenerateContent?alt=sse',
    text: (d) => joinText(d.candidates?.[0]?.content?.parts),
    piece: (d) => joinText(d.candidates?.[0]?.content?.parts),
    models: (d) => (d.models || []).filter((m) => !m.supportedGenerationMethods || m.supportedGenerationMethods.includes('generateContent')),
  },
  cohere: {
    ask: (base) => base + '/v2/chat',
    list: (base) => base + '/v1/models?page_size=200',
    headers: (key) => ({ Authorization: 'Bearer ' + key }),
    body: (model, q) => ({ model, messages: chat(q), max_tokens: q.maxTokens, temperature: q.temperature }),
    text: (d) => joinText(d.message?.content),
    piece: (d) => (d.type === 'content-delta' ? d.delta?.message?.content?.text : ''),
    models: (d) => (d.models || []).filter((m) => !m.endpoints || !m.endpoints.length || m.endpoints.includes('chat')),
  },
};
const joinText = (blocks) => (Array.isArray(blocks) ? blocks : [blocks]).map((b) => (typeof b === 'string' ? b : (b && b.text) || '')).join('');
// A turn is { role: 'user' | 'model', text, image?: { mime, data } } with base64 data.
const chat = (q) => [{ role: 'system', content: q.system }, ...q.turns.map((t) => ({
  role: t.role === 'model' ? 'assistant' : 'user',
  content: t.image ? [{ type: 'text', text: t.text }, { type: 'image_url', image_url: { url: 'data:' + t.image.mime + ';base64,' + t.image.data } }] : t.text,
}))];

// `suggest`: models to try when the chosen one is busy or gone. `chat`: which of a mixed
// list can hold a conversation.
const PROVIDERS = {
  openai: {
    label: 'OpenAI', shape: 'openai', base: 'https://api.openai.com/v1', console: 'https://platform.openai.com/api-keys',
    note: 'Paid. GPT models.', limit: 'max_completion_tokens', suggest: ['gpt-5-mini', 'gpt-4.1-mini', 'gpt-4o-mini'],
    chat: (id) => /^(gpt|o\d|chatgpt)/.test(id) && !/audio|realtime|tts|transcribe|image|search|embed/.test(id),
  },
  anthropic: {
    label: 'Anthropic (Claude)', shape: 'anthropic', base: 'https://api.anthropic.com/v1', console: 'https://console.anthropic.com/settings/keys',
    note: 'Paid. Claude models.', suggest: ['claude-haiku-5-5', 'claude-sonnet-5-6', 'claude-haiku-4-5'],
  },
  deepseek: {
    label: 'DeepSeek', shape: 'openai', base: 'https://api.deepseek.com', console: 'https://platform.deepseek.com/api_keys',
    note: 'Paid, very cheap.', suggest: ['deepseek-chat'],
  },
  xai: {
    label: 'xAI (Grok)', shape: 'openai', base: 'https://api.x.ai/v1', console: 'https://console.x.ai/',
    note: 'Paid. Grok models.', chat: (id) => !/image|vision-only/.test(id),
  },
  gemini: {
    label: 'Google Gemini', shape: 'google', base: 'https://generativelanguage.googleapis.com/v1beta', console: 'https://aistudio.google.com/app/apikey',
    note: 'Free tier with room for all your data. Reads photos.', suggest: ['gemini-flash-latest', 'gemini-3.5-flash', 'gemini-3-flash-preview'],
  },
  groq: {
    label: 'Groq', shape: 'openai', base: 'https://api.groq.com/openai/v1', console: 'https://console.groq.com/keys',
    note: 'Free tier. The fastest answers.', suggest: ['openai/gpt-oss-20b', 'openai/gpt-oss-120b'],
  },
  cerebras: {
    label: 'Cerebras', shape: 'openai', base: 'https://api.cerebras.ai/v1', console: 'https://cloud.cerebras.ai/platform/',
    note: 'Free tier. Also very fast.',
  },
  mistral: {
    label: 'Mistral', shape: 'openai', base: 'https://api.mistral.ai/v1', console: 'https://console.mistral.ai/api-keys/',
    note: 'Good at languages other than English.', suggest: ['mistral-small-latest'],
  },
  openrouter: {
    label: 'OpenRouter', shape: 'openai', base: 'https://openrouter.ai/api/v1', console: 'https://openrouter.ai/keys',
    note: 'One key, many models. Free ones end in :free.',
    headers: { 'HTTP-Referer': 'https://paisafolio.vercel.app', 'X-Title': 'Paisafolio' },
  },
  together: {
    label: 'Together AI', shape: 'openai', base: 'https://api.together.xyz/v1', console: 'https://api.together.ai/settings/api-keys',
    note: 'Paid, with some credit when you sign up.',
  },
  cohere: {
    label: 'Cohere', shape: 'cohere', base: 'https://api.cohere.com', console: 'https://dashboard.cohere.com/api-keys',
    note: 'Free trial keys, with a monthly limit.', suggest: ['command-a-03-2025', 'command-r7b-12-2024'],
  },
};

// Provider errors sometimes echo part of the key; that must not reach the logs.
const redact = (s) => String(s || '').replace(/\b(sk|gsk|csk|pk|rk)[-_][\w-]{6,}|\bAIza[\w-]{10,}|\bAQ\.[\w-]{10,}|\bBearer\s+\S+/g, '[redacted]').slice(0, 200);
// Google answers a bad key with 400; everyone else with 401.
const failure = (status, message) => Object.assign(new Error(message), { status: status === 400 && /api.?key/i.test(message) ? 401 : status });

const call = (provider, key, url, body, signal) => fetch(url, {
  method: body ? 'POST' : 'GET', signal, body: body && JSON.stringify(body),
  headers: { 'Content-Type': 'application/json', ...SHAPES[provider.shape].headers(key), ...provider.headers },
});
async function request(provider, key, url, body, ms) {
  let r;
  try {
    r = await call(provider, key, url, body, AbortSignal.timeout(ms));
    if (r.ok) return await r.json();
  } catch (e) { throw failure(e.name === 'TimeoutError' ? 408 : 502, e.message); }
  throw failure(r.status, (await r.text().catch(() => '')).slice(0, 300));
}

// question: { system, turns, maxTokens, temperature }. Returns the reply text.
async function ask(id, key, model, question, ms) {
  const provider = PROVIDERS[id], shape = SHAPES[provider.shape];
  const data = await request(provider, key, shape.ask(provider.base, model), shape.body(model, question, provider.limit), ms);
  const text = String(shape.text(data) || '').trim();
  if (!text) throw failure(502, 'Empty reply');
  return text;
}

// The same, handing over each piece as it is written. `ms` is the longest silence allowed.
async function askLive(id, key, model, question, ms, onPiece) {
  const provider = PROVIDERS[id], shape = SHAPES[provider.shape], stop = new AbortController();
  let quiet = setTimeout(() => stop.abort(), ms), text = '', left = '';
  const heard = () => { clearTimeout(quiet); quiet = setTimeout(() => stop.abort(), ms); };
  const line = (l) => {
    if (!l.startsWith('data:')) return;
    let d; try { d = JSON.parse(l.slice(5)); } catch { return; }   // "[DONE]" and the like
    if (d.error) throw failure(Number(d.error.code) || 502, String(d.error.message || 'Stopped'));
    const piece = shape.piece(d);
    if (piece) { heard(); text += piece; onPiece(piece); }
  };
  try {
    const url = (shape.askLive || shape.ask)(provider.base, model), body = shape.body(model, question, provider.limit);
    const r = await call(provider, key, url, shape.askLive ? body : { ...body, stream: true }, stop.signal);
    if (!r.ok) throw failure(r.status, (await r.text().catch(() => '')).slice(0, 300));
    const read = new TextDecoder();
    for await (const chunk of r.body) {
      const lines = (left + read.decode(chunk, { stream: true })).split(/\r?\n/);
      left = lines.pop();
      lines.forEach(line);
    }
    line(left);
  } catch (e) { throw e.status ? e : failure(stop.signal.aborted ? 408 : 502, e.message); } finally { clearTimeout(quiet); }
  if (!text.trim()) throw failure(502, 'Empty reply');
  return text.trim();
}

// The models this key can chat with: [{ id, label, context?, free? }].
async function listModels(id, key) {
  const provider = PROVIDERS[id], shape = SHAPES[provider.shape];
  const found = shape.models(await request(provider, key, shape.list(provider.base), null, 15_000));
  return (Array.isArray(found) ? found : []).flatMap((m) => {
    const name = String((m && (m.id || m.name || m.model)) || '').replace(/^models\//, '');
    if (!name || /embed|moderation|whisper|tts|ocr|rerank|guard|transcri/i.test(name) || (provider.chat && !provider.chat(name))) return [];
    const context = m.context_length || m.context_window || m.inputTokenLimit;
    const price = m.pricing || {};
    return [{
      id: name, label: m.display_name || m.displayName || name, ...(context ? { context } : {}),
      // Only OpenRouter's list says what is free.
      ...(id === 'openrouter' ? { free: /:free$/.test(name) || (Number(price.prompt) === 0 && Number(price.completion) === 0) } : {}),
    }];
  }).sort((a, b) => a.id.localeCompare(b.id));
}

module.exports = { PROVIDERS, ask, askLive, listModels, redact };
