import { DEFAULT_MODEL, readWithGrok } from './loop.js';

const MAX_MESSAGE = 2000;
const MAX_HISTORY = 12;
const WINDOW_MS = 10 * 60 * 1000;
const PER_WINDOW = Number(process.env.MAX_REQUESTS_PER_10_MIN ?? 20);

const seen = new Map();
let client;

const hasKey = () => Boolean(process.env.XAI_API_KEY || process.env.GROK_API_KEY);
/** A key alone is not enough. Every call costs money, so it has to be switched on as well. */
export const paidCallsAllowed = () => hasKey() && process.env.ALLOW_PAID_CALLS === 'yes';

const json = (status, body) => new Response(JSON.stringify(body), {
  status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
});

/** Simple limit per address, kept in memory. Put a shared store behind it if you run several instances. */
function overLimit(ip, now = Date.now()) {
  const recent = (seen.get(ip) ?? []).filter((t) => now - t < WINDOW_MS);
  recent.push(now);
  seen.set(ip, recent);
  if (seen.size > 5000) seen.clear();
  return recent.length > PER_WINDOW;
}

export function handleStatus() {
  return json(200, { grok: paidCallsAllowed(), reason: paidCallsAllowed() ? null : hasKey() ? 'not_allowed' : 'no_key', model: process.env.GROK_MODEL || DEFAULT_MODEL });
}

const plain = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? v : {});

/** POST /api/chat with { message, raw, open, handOff, history }. Works in Node and on Vercel. */
export async function handleChat(request, { ip = 'local', client: injected } = {}) {
  if (!injected && !paidCallsAllowed()) {
    return json(503, { error: 'The Grok API is not switched on here. Use the offline demo, or set XAI_API_KEY and ALLOW_PAID_CALLS=yes on the server.' });
  }
  let body;
  try {
    body = await request.json();
  } catch {
    return json(400, { error: 'Send a JSON body.' });
  }
  const message = typeof body?.message === 'string' ? body.message.trim() : '';
  if (!message) return json(400, { error: 'Write the message first.' });
  if (message.length > MAX_MESSAGE) return json(413, { error: `Keep the message under ${MAX_MESSAGE} characters.` });
  if (overLimit(ip)) return json(429, { error: 'Too many messages from this address. Try again in ten minutes.' });

  const history = (Array.isArray(body.history) ? body.history : [])
    .filter((m) => (m?.role === 'user' || m?.role === 'assistant') && typeof m.content === 'string')
    .slice(-MAX_HISTORY)
    .map((m) => ({ role: m.role, content: m.content.slice(0, MAX_MESSAGE) }));

  try {
    if (!injected && !client) {
      const { Grok } = await import('@grok/sdk');
      client ??= new Grok({ timeout: 90_000, maxRetries: 2, ...(process.env.GROK_BASE_URL && { baseURL: process.env.GROK_BASE_URL }) });
    }
    const { result, ...out } = await readWithGrok({
      client: injected ?? client,
      message,
      history,
      raw: plain(body.raw),
      open: plain(body.open),
      handOff: body.handOff?.reason ? body.handOff : null,
      model: process.env.GROK_MODEL || DEFAULT_MODEL,
      effort: process.env.GROK_EFFORT || 'low',
      signal: request.signal,
    });
    return json(200, out);
  } catch (err) {
    console.error('Grok request failed:', err?.status ?? '');
    const status = err?.status === 429 ? 429 : 502;
    const text = err?.status === 401 ? 'Grok refused the API key. Check XAI_API_KEY on the server.'
      : err?.status === 429 ? 'Grok is busy. Try again in a minute.'
        : 'Grok did not answer. Try again.';
    return json(status, { error: text });
  }
}
