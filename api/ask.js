// Writing help for Threadwell. The AI key stays here on the server and never reaches the browser.
//
// To choose an AI, add its key to Vercel's environment variables. Nothing in this file needs to change.
//   A different model from the same company:  set AI_MODEL
//   More than one key saved:                 set AI_PROVIDER to the one to use, such as gemini
//   A company that isn't listed here:        set AI_BASE_URL, AI_API_KEY and AI_MODEL
//                                            (it must offer an "OpenAI-compatible" API, as most do)
import { createHash, timingSafeEqual } from 'node:crypto';

// One row per AI service. With no AI_PROVIDER set, the first row whose key is saved is used.
//   limit: what the service calls its cap on reply length      max: that cap, if not the usual 16000
//   extra: optional settings, dropped if the model turns them down
const SERVICES = {
  claude:     { name: 'Claude',            keys: ['ANTHROPIC_API_KEY', 'CLAUDE_API_KEY'], model: 'claude-sonnet-5-6' },
  openai:     { name: 'OpenAI',            keys: ['OPENAI_API_KEY'],     model: 'gpt-6.2-sol',            url: 'https://api.openai.com/v1', limit: 'max_completion_tokens', role: 'developer', extra: { store: false } },
  gemini:     { name: 'Google Gemini',     keys: ['GEMINI_API_KEY', 'GOOGLE_API_KEY'], model: 'gemini-4-hydrogen', url: 'https://generativelanguage.googleapis.com/v1beta/openai', limit: '', max: 32000 },
  openrouter: { name: 'OpenRouter',        keys: ['OPENROUTER_API_KEY'], model: '~openai/gpt-sol-latest', url: 'https://openrouter.ai/api/v1' },
  groq:       { name: 'Groq',              keys: ['GROQ_API_KEY'],       model: 'openai/gpt-oss-120b',    url: 'https://api.groq.com/openai/v1', limit: 'max_completion_tokens', max: 5000 },
  deepseek:   { name: 'DeepSeek',          keys: ['DEEPSEEK_API_KEY'],   model: 'deepseek-v4-pro',        url: 'https://api.deepseek.com' },
  mistral:    { name: 'Mistral',           keys: ['MISTRAL_API_KEY'],    model: 'mistral-large-latest',   url: 'https://api.mistral.ai/v1' },
  vercel:     { name: 'Vercel AI Gateway', keys: ['AI_GATEWAY_API_KEY'], model: 'openai/gpt-6.2-sol',     url: 'https://ai-gateway.vercel.sh/v1' },
  other:      { name: 'the AI service',    keys: ['AI_API_KEY'],         model: '',                       url: '', limit: '' },
};
const ALSO = { anthropic: 'claude', chatgpt: 'openai', gpt: 'openai', google: 'gemini' };

const SYSTEM = 'You help writers inside a writing app called Threadwell. Only help with the creative or article writing described in the message, and reply with only the JSON it asks for.';

// Reads a setting, forgiving stray spaces or quotation marks from copying and pasting.
const env = name => (process.env[name] || '').trim().replace(/^(["'])(.*)\1$/, '$2').trim();
const json = (body, status = 200) => Response.json(body, { status, headers: { 'cache-control': 'no-store' } });
const same = (a, b) => timingSafeEqual(createHash('sha256').update(a).digest(), createHash('sha256').update(b).digest());
const decode = s => { try { return decodeURIComponent(s); } catch { return ''; } };

// Works out which AI to use, and what is still missing.
function choose() {
  const missing = env('INVITE_CODE') ? [] : ['INVITE_CODE'];
  const asked = env('AI_PROVIDER').toLowerCase();
  const saved = s => s.keys.find(k => env(k));
  const id = asked ? ALSO[asked] || asked : Object.keys(SERVICES).find(k => saved(SERVICES[k]));
  if (asked && !Object.hasOwn(SERVICES, id)) return { missing: [...missing, `AI_PROVIDER (use one of: ${Object.keys(SERVICES).join(', ')})`] };
  if (!id) return { missing: [...missing, 'an AI key, such as GEMINI_API_KEY'] };

  const s = { ...SERVICES[id], id };
  s.keyName = saved(s) || s.keys[0];
  s.key = env(s.keyName);
  s.model = env('AI_MODEL') || (id === 'claude' && env('CLAUDE_MODEL')) || s.model;
  s.max = Number(env('AI_MAX_TOKENS')) || s.max || 16000;
  if (id === 'other') {
    s.name = env('AI_NAME') || s.name;
    s.url = env('AI_BASE_URL').replace(/\/+$/, '').replace(/\/chat\/completions$/, '');
    if (!/^https?:\/\//.test(s.url)) missing.push('AI_BASE_URL');
    if (!s.model) missing.push('AI_MODEL');
  }
  if (!s.key) missing.push(s.keyName);
  return { ...s, missing };
}

const post = (url, headers, body, signal) =>
  fetch(url, { method: 'POST', signal, headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body) });

async function askClaude(s, prompt, signal) {
  const r = await post('https://api.anthropic.com/v1/messages', { 'x-api-key': s.key, 'anthropic-version': '2023-06-01' },
    { model: s.model, max_tokens: s.max, system: SYSTEM, messages: [{ role: 'user', content: prompt }] }, signal);
  const data = await r.json().catch(() => ({}));
  return { status: r.status, ok: r.ok, error: data.error,
    text: (data.content || []).filter(b => b.type === 'text').map(b => b.text).join(''),
    refused: data.stop_reason === 'refusal', cut: data.stop_reason === 'max_tokens' };
}

// Every other service speaks the same "chat completions" language.
async function askOther(s, prompt, signal) {
  const limit = s.limit ?? 'max_tokens';
  const needed = { model: s.model, messages: [{ role: s.role || 'system', content: SYSTEM }, { role: 'user', content: prompt }], ...(limit ? { [limit]: s.max } : {}) };
  const wished = { response_format: { type: 'json_object' }, ...(limit ? {} : { max_tokens: s.max }), ...s.extra };
  const send = async body => {
    const r = await post(`${s.url}/chat/completions`, { authorization: `Bearer ${s.key}` }, body, signal);
    let data = await r.json().catch(() => ({}));
    if (Array.isArray(data)) data = data[0] || {};
    // A few services report a failure inside a reply marked as successful.
    if (r.ok && data.error && !data.choices) return { status: Number(data.error.code) || 502, ok: false, data };
    return { status: r.status, ok: r.ok, data };
  };
  let r = await send({ ...needed, ...wished });
  // Some models turn down optional settings. Ask once more with only the essentials.
  if (r.status === 400 && !reason(r.status, r.data.error, s).known) r = await send(needed);

  const reply = r.data.choices?.[0], said = reply?.message?.content;
  const text = Array.isArray(said) ? said.filter(p => p?.type === 'text').map(p => p.text).join('') : String(said || '');
  return { status: r.status, ok: r.ok, error: r.data.error, text: text.replace(/<think>[\s\S]*?<\/think>/g, ''),
    refused: Boolean(reply?.message?.refusal) || reply?.finish_reason === 'content_filter', cut: reply?.finish_reason === 'length' };
}

// Turns a service's error into a sentence that says what to do about it.
function reason(status, error, s) {
  const e = typeof error === 'string' ? { message: error } : error || {};
  const t = [e.code, e.type, e.status, e.message].filter(Boolean).join(' ');
  const yours = 'If Threadwell is yours,', say = (error, text, status = 502) => ({ known: true, error, say: text, status });
  if (status === 401 || /api[ _]key[ _](not[ _]valid|invalid|expired)|(invalid|incorrect)[ _]api[ _]key|invalid x-api-key/i.test(t))
    return say('key', `${s.name} didn’t accept the app’s key. ${yours} check ${s.keyName} in Vercel, then redeploy.`);
  if (status === 402 || /insufficient[ _](quota|balance|credits?|funds)|credit balance/i.test(t))
    return say('credit', `The app’s ${s.name} account has run out of credit. ${yours} add credit there, then try again.`);
  if (status === 429)
    return say('busy', `${s.name} has reached its limit for now. Wait a minute and try again. Free plans also have a daily limit.`, 429);
  if (/data policy|privacy settings/i.test(t))
    return say('model', `The privacy settings on ${s.name} rule out “${s.model}”. ${yours} change them there, or set AI_MODEL in Vercel to another model.`);
  if (status === 404 || /model[^.]{0,120}(not[ _](found|exist|supported|available)|unsupported|unknown|decommissioned|retired|deprecated|shut ?down|no longer)|(unknown|invalid|no such|unsupported)[ _]model|not a valid model/i.test(t))
    return say('model', `${s.name} doesn’t offer a model called “${s.model}” to this key. ${yours} set AI_MODEL in Vercel to a current one, then redeploy.`);
  if (status === 403)
    return say('key', `${s.name} didn’t allow this request. ${yours} check that the key in ${s.keyName} is allowed to use “${s.model}”.`);
  if (status === 413 || /too (large|long)|context[ _]length|maximum context/i.test(t))
    return say('length', `This piece is too long for the app’s ${s.name} plan. Try fewer thoughts at a time.`, 413);
  if (status >= 500) return say('upstream', `${s.name} is having trouble right now. Try again in a minute.`);
  return { ...say('upstream', `${s.name} turned down the request. ${yours} the reason is in the project’s logs in Vercel.`), known: false };
}

export default {
  async fetch(request) {
    const s = choose(), ready = !s.missing.length;
    // Open /api/ask in a browser to check the setup. It never shows the key.
    if (request.method === 'GET') return json(ready ? { ready, service: s.name, model: s.model } : { ready, missing: s.missing });
    if (request.method !== 'POST') return json({ error: 'method' }, 405);
    if (!ready) return json({ error: 'not_set_up' }, 503);
    if (!same(decode(request.headers.get('x-invite-code') || ''), env('INVITE_CODE'))) return json({ error: 'code' }, 401);

    const { prompt } = await request.json().catch(() => ({})) || {};
    if (typeof prompt !== 'string' || !prompt.trim() || prompt.length > 70000) return json({ error: 'prompt' }, 400);

    let a;
    try {
      a = await (s.id === 'claude' ? askClaude : askOther)(s, prompt, AbortSignal.timeout(110000));
    } catch (e) {
      console.error(`${s.name}: ${e?.name}`);
      return e?.name === 'TimeoutError'
        ? json({ error: 'slow', say: `${s.name} took too long to answer. Try again, or work on fewer thoughts at a time.` }, 504)
        : json({ error: 'upstream', say: `Threadwell couldn’t reach ${s.name}. Try again in a minute.` }, 502);
    }
    if (!a.ok) {
      const why = reason(a.status, a.error, s), e = a.error || {};
      console.error(`${s.name} error`, a.status, e.code || e.type || e.status || '', String(e.message || e).replaceAll(s.key, '[key]').slice(0, 300));
      return json({ error: why.error, say: why.say }, why.status);
    }
    if (a.refused) return json({ error: 'refused', say: `${s.name} could not help with that text. Try a different passage.` }, 422);
    if (a.cut) return json({ error: 'length', say: 'The reply was cut off before it finished. Try again, or work on fewer thoughts at a time.' }, 502);
    if (!a.text.trim()) return json({ error: 'empty', say: `${s.name} sent back an empty reply. Try again.` }, 502);
    return json({ text: a.text });
  },
};
