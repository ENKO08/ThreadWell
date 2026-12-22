// Writing suggestions. The API key stays here on the server and never reaches the browser.
import { createHash, timingSafeEqual } from 'node:crypto';

const json = (body, status = 200) => Response.json(body, { status, headers: { 'cache-control': 'no-store' } });
const same = (a, b) => timingSafeEqual(createHash('sha256').update(a).digest(), createHash('sha256').update(b).digest());
const decode = s => { try { return decodeURIComponent(s); } catch { return ''; } };

const SYSTEM = 'You help writers inside a writing app called Threadwell. Only help with the creative or article writing described in the message, and reply with only the JSON it asks for.';

export default {
  async fetch(request) {
    const key = process.env.ANTHROPIC_API_KEY, code = process.env.INVITE_CODE;
    const ready = Boolean(key && code);
    if (request.method === 'GET') return json({ ready });
    if (request.method !== 'POST') return json({ error: 'method' }, 405);
    if (!ready) return json({ error: 'not_set_up' }, 503);
    if (!same(decode(request.headers.get('x-invite-code') || ''), code)) return json({ error: 'code' }, 401);

    const { prompt } = await request.json().catch(() => ({})) || {};
    if (typeof prompt !== 'string' || !prompt.trim() || prompt.length > 70000) return json({ error: 'prompt' }, 400);

    let r;
    try {
      r = await fetch('https://api.anthropic.com/v1/messages', {
        method: 'POST',
        signal: AbortSignal.timeout(110000),
        headers: { 'content-type': 'application/json', 'x-api-key': key, 'anthropic-version': '2023-06-01' },
        body: JSON.stringify({
          model: process.env.CLAUDE_MODEL || 'claude-sonnet-5-6',
          max_tokens: 8000,
          system: SYSTEM,
          messages: [{ role: 'user', content: prompt }],
        }),
      });
    } catch { return json({ error: 'upstream' }, 502); }

    const data = await r.json().catch(() => ({}));
    if (!r.ok) {
      console.error('Claude API error', r.status, data?.error?.type, data?.error?.message);
      return json({ error: 'upstream' }, r.status === 429 || r.status === 529 ? 429 : 502);
    }
    if (data.stop_reason === 'refusal') return json({ error: 'refused' }, 422);
    return json({ text: (data.content || []).filter(b => b.type === 'text').map(b => b.text).join('') });
  },
};
