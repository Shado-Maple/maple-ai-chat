import { createHash, timingSafeEqual } from 'node:crypto';
export const config = { maxDuration: 30 };
const MODELS = [
  ['gemini/gemini-3.5-flash-lite', 'GEMINI_API_KEY'],
  ['gemini/gemini-3.6-flash', 'GEMINI_API_KEY'],
  ['gemini/gemini-3.8-flash', 'GEMINI_API_KEY'],
  ['groq/openai/gpt-oss-120b', 'GROQ_API_KEY'],
  ['groq/openai/gpt-oss-20b', 'GROQ_API_KEY'],
  ['openrouter/openrouter/free', 'OPENROUTER_API_KEY'],
  ['groq/qwen/qwen3.8-27b', 'GROQ_API_KEY'],
  ['openrouter/google/gemma-4-31b-it:free', 'OPENROUTER_API_KEY'],
  ['openrouter/google/gemma-4-26b-a4b-it:free', 'OPENROUTER_API_KEY'],
  ['openrouter/nvidia/nemotron-3.5-super-vl:free', 'OPENROUTER_API_KEY'],
  ['openrouter/nvidia/nemotron-3.5-lightning:free', 'OPENROUTER_API_KEY'],
  ['openrouter/z-ai/glm-5.3:free', 'OPENROUTER_API_KEY'],
];
function sha(s) { return createHash('sha256').update(s).digest(); }
export async function GET(req) {
  const tokens = (process.env.MAPLE_GATEWAY_TOKENS || '').split(',').map(s => s.trim()).filter(Boolean);
  if (!tokens.length) return Response.json({ error: 'gateway not configured' }, { status: 500 });
  const header = req.headers.get('authorization') || '';
  const given = header.startsWith('Bearer ') ? header.slice(7) : '';
  const ok = given && tokens.some(t => timingSafeEqual(sha(given), sha(t)));
  if (!ok) return Response.json({ error: 'unauthorized' }, { status: 401 });
  const data = MODELS.filter(([, env]) => process.env[env]).map(([id]) => ({ id, object: 'model' }));
  return Response.json({ object: 'list', data });
}
