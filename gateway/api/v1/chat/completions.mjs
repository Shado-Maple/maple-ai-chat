// Maple AI Gateway — personal, allowlisted, streaming proxy.
// Provider keys live ONLY in Vercel env. Fail closed without pairing tokens.
import { createHash, timingSafeEqual } from 'node:crypto';

export const config = { maxDuration: 300 };

const ROUTES = {
  'gemini/gemini-3.5-flash-lite': { env: 'GEMINI_API_KEY', base: 'https://generativelanguage.googleapis.com/v1beta/openai', model: 'gemini-3.5-flash-lite' },
  'gemini/gemini-3.6-flash': { env: 'GEMINI_API_KEY', base: 'https://generativelanguage.googleapis.com/v1beta/openai', model: 'gemini-3.6-flash' },
  'gemini/gemini-3.8-flash': { env: 'GEMINI_API_KEY', base: 'https://generativelanguage.googleapis.com/v1beta/openai', model: 'gemini-3.8-flash' },
  'groq/openai/gpt-oss-120b': { env: 'GROQ_API_KEY', base: 'https://api.groq.com/openai/v1', model: 'openai/gpt-oss-120b' },
  'groq/openai/gpt-oss-20b': { env: 'GROQ_API_KEY', base: 'https://api.groq.com/openai/v1', model: 'openai/gpt-oss-20b' },
  'openrouter/openrouter/free': { env: 'OPENROUTER_API_KEY', base: 'https://openrouter.ai/api/v1', model: 'openrouter/free' },
  'groq/qwen/qwen3.8-27b': { env: 'GROQ_API_KEY', base: 'https://api.groq.com/openai/v1', model: 'qwen/qwen3.8-27b' },
  'openrouter/google/gemma-4-31b-it:free': { env: 'OPENROUTER_API_KEY', base: 'https://openrouter.ai/api/v1', model: 'google/gemma-4-31b-it:free' },
  'openrouter/google/gemma-4-26b-a4b-it:free': { env: 'OPENROUTER_API_KEY', base: 'https://openrouter.ai/api/v1', model: 'google/gemma-4-26b-a4b-it:free' },
  'openrouter/nvidia/nemotron-3.5-super-vl:free': { env: 'OPENROUTER_API_KEY', base: 'https://openrouter.ai/api/v1', model: 'nvidia/nemotron-3.5-super-vl:free' },
  'openrouter/nvidia/nemotron-3.5-lightning:free': { env: 'OPENROUTER_API_KEY', base: 'https://openrouter.ai/api/v1', model: 'nvidia/nemotron-3.5-lightning:free' },
  'openrouter/z-ai/glm-5.3:free': { env: 'OPENROUTER_API_KEY', base: 'https://openrouter.ai/api/v1', model: 'z-ai/glm-5.3:free' },
};
// Server-side fallback order on 429/5xx before first byte.
const FALLBACK = [
  'gemini/gemini-3.5-flash-lite',
  'groq/openai/gpt-oss-20b',
  'groq/openai/gpt-oss-120b',
  'openrouter/openrouter/free',
];

function sha(s) { return createHash('sha256').update(s).digest(); }

function authorized(req) {
  const tokens = (process.env.MAPLE_GATEWAY_TOKENS || '').split(',').map(s => s.trim()).filter(Boolean);
  if (!tokens.length) return false; // fail closed
  const header = req.headers.get('authorization') || '';
  const given = header.startsWith('Bearer ') ? header.slice(7) : '';
  if (!given) return false;
  const g = sha(given);
  return tokens.some(t => timingSafeEqual(g, sha(t)));
}

function json(status, obj) {
  return new Response(JSON.stringify(obj), { status, headers: { 'content-type': 'application/json' } });
}

export async function POST(req) {
  if (req.method !== 'POST') return json(405, { error: 'method not allowed' });
  if (!process.env.MAPLE_GATEWAY_TOKENS) return json(500, { error: 'gateway not configured' });
  if (!authorized(req)) return json(401, { error: 'unauthorized' });

  const raw = await req.text();
  if (raw.length > 4 * 1024 * 1024) return json(413, { error: 'too large' });
  let body;
  try { body = JSON.parse(raw); } catch { return json(400, { error: 'bad json' }); }

  const requested = String(body.model || '');
  if (!ROUTES[requested]) return json(400, { error: 'model not allowed' });
  const messages = Array.isArray(body.messages) ? body.messages.slice(-40) : null;
  if (!messages || !messages.length) return json(400, { error: 'messages required' });
  let hasImage = false;
  for (const m of messages) {
    if (!['system', 'user', 'assistant'].includes(m.role)) return json(400, { error: 'bad message' });
    if (typeof m.content === 'string') {
      if (m.content.length > 200 * 1024) return json(413, { error: 'message too large' });
      continue;
    }
    if (!Array.isArray(m.content) || m.role !== 'user') return json(400, { error: 'bad message' });
    let images = 0;
    for (const part of m.content) {
      if (part?.type === 'text' && typeof part.text === 'string') continue;
      const url = part?.image_url?.url;
      if (part?.type === 'image_url' && typeof url === 'string'
          && /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(url)
          && url.length < 2_500_000 && ++images <= 2) { hasImage = true; continue; }
      return json(400, { error: 'bad content part' });
    }
  }
  const stream = body.stream !== false;
  const temperature = Math.min(2, Math.max(0, Number(body.temperature ?? 0.7) || 0.7));

  let order = [requested, ...FALLBACK.filter(m => m !== requested)];
  if (hasImage) order = order.filter(id => id.startsWith('gemini/'));
  if (!order.length) return json(400, { error: 'image needs a Gemini model' });
  let lastStatus = 502;
  for (const id of order) {
    const route = ROUTES[id];
    const key = process.env[route.env];
    if (!key) continue;
    let upstream;
    try {
      upstream = await fetch(route.base + '/chat/completions', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          authorization: 'Bearer ' + key,
          ...(id.startsWith('openrouter/')
            ? { 'HTTP-Referer': 'https://openrouter.ai', 'X-OpenRouter-Title': 'Maple AI Chat' } : {}),
        },
        body: JSON.stringify({ model: route.model, messages, stream, temperature, n: 1, max_tokens: 4096 }),
        signal: req.signal,
      });
    } catch {
      lastStatus = 502;
      continue;
    }
    if (upstream.ok) {
      return new Response(upstream.body, {
        status: 200,
        headers: {
          'content-type': stream ? 'text/event-stream' : 'application/json',
          'cache-control': 'no-cache',
          'x-accel-buffering': 'no',
          'x-maple-model': id,
        },
      });
    }
    lastStatus = upstream.status;
    // Only fall back on rate-limit / server errors; auth/bad-request is terminal.
    if (!(upstream.status === 429 || upstream.status >= 500)) break;
  }
  return json(lastStatus === 429 ? 429 : 502,
    { error: lastStatus === 429 ? 'free limit hit on all providers' : 'upstream error' });
}
