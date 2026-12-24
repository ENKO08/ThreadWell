/* Gives the page the helpers it needs when it runs on its own website:
   writing suggestions (through /api/ask), saving files, and speech to text. */
if (!window.claude) {
  const CODE = 'threadwell.code';
  const store = {
    get() { try { return localStorage.getItem(CODE) || ''; } catch { return this.mem || ''; } },
    set(v) { this.mem = v; try { v ? localStorage.setItem(CODE, v) : localStorage.removeItem(CODE); } catch {} },
  };
  const fail = (code, message = code, say) => { throw { code, message, say }; };
  let service = 'an AI service'; // which AI this site uses, as the server reports it

  // Asks for the invite code in a small window. Resolves null if the writer closes it.
  function askCode(wrong) {
    return new Promise(done => {
      const d = document.createElement('dialog');
      d.style.cssText = 'border:0;border-radius:12px;padding:24px;width:min(400px,90vw);background:var(--bg);color:var(--ink)';
      d.innerHTML = `<form method="dialog" class="stack2"><h2>Enter your invite code</h2>
        <p></p>
        <label for="invite">Invite code</label><input id="invite" autocomplete="off" autocapitalize="none">
        <div class="row"><button class="go" value="ok">Continue</button><button value="no">Not now</button></div></form>`;
      d.querySelector('p').textContent = wrong ? 'That code didn’t work. Check it and try again.'
        : `Writing help is open to invited writers. When you use it, the words in your piece are sent to ${service}. Everything else works without a code.`;
      d.addEventListener('close', () => {
        const v = d.querySelector('input').value.trim();
        d.remove(); done(d.returnValue === 'ok' && v ? v : null);
      });
      document.body.append(d); d.showModal();
    });
  }

  // Some AI models put real line breaks inside quoted text, or a comma before a closing bracket. JSON allows neither, so mend both.
  function mend(t) {
    let out = '', quoted = false;
    for (let i = 0; i < t.length; i++) {
      const c = t[i];
      if (quoted && c === '\\') { out += c + (t[++i] ?? ''); continue; }
      if (c === '"') quoted = !quoted;
      if (quoted && c === '\n') out += '\\n';
      else if (quoted && c === '\r') continue;
      else if (quoted && c === '\t') out += '\\t';
      else if (!quoted && c === ',' && /^,\s*[\]}]/.test(t.slice(i, i + 40))) continue;
      else out += c;
    }
    return out;
  }
  function parse(text) {
    const tries = [text, text.replace(/^[\s\S]*?```(?:json)?\s*|```[\s\S]*$/g, ''),
      (text.match(/[[{][\s\S]*[\]}]/) || [''])[0]];
    for (const t of tries.flatMap(t => [t, mend(t)])) { try { return JSON.parse(t); } catch {} }
    fail('invalid_json');
  }

  const sample = async () => fail('capability_removed');
  sample.json = async (prompt, { signal } = {}) => {
    for (let wrong = false; ;) {
      if (!store.get()) { const c = await askCode(wrong); if (!c || signal?.aborted) fail('cancelled'); store.set(c); }
      let r;
      try {
        r = await fetch('/api/ask', { method: 'POST', signal,
          headers: { 'content-type': 'application/json', 'x-invite-code': encodeURIComponent(store.get()) },
          body: JSON.stringify({ prompt }) });
      } catch { fail(signal?.aborted ? 'cancelled' : 'upstream_error'); }
      if (r.status === 401) { store.set(''); wrong = true; continue; }
      const body = await r.json().catch(() => ({}));
      if (!r.ok) fail({ 422: 'refused', 429: 'rate_limited' }[r.status] || 'upstream_error', body.error, body.say);
      return parse(String(body.text || ''));
    }
  };

  const downloads = {
    async save({ filename, data }) {
      // On phones, open the share sheet so a video can go straight to Photos, TikTok or WhatsApp.
      if (matchMedia('(pointer: coarse)').matches && navigator.canShare) {
        const type = /\.mp4$/.test(filename) ? 'video/mp4' : /\.webm$/.test(filename) ? 'video/webm' : 'text/plain';
        const file = new File([data], filename, { type });
        if (navigator.canShare({ files: [file] })) {
          try { await navigator.share({ files: [file] }); return { status: 'saved' }; }
          catch (e) { if (e.name === 'AbortError') fail('declined'); }
        }
      }
      const url = URL.createObjectURL(data instanceof Blob ? data : new Blob([data], { type: 'text/plain;charset=utf-8' }));
      const a = Object.assign(document.createElement('a'), { href: url, download: filename });
      document.body.append(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 60000);
      return { status: 'saved' };
    },
  };

  function dictation() {
    const R = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!R) return null;
    let rec, onFinal = () => {}, onState = () => {};
    return {
      onFinal(f) { onFinal = f; }, onState(f) { onState = f; }, onPartial() {},
      async start() {
        rec = new R(); rec.continuous = true; rec.lang = navigator.language;
        rec.onresult = e => { for (let i = e.resultIndex; i < e.results.length; i++) if (e.results[i].isFinal) onFinal({ text: e.results[i][0].transcript.trim() }); };
        rec.onend = () => onState({ state: 'idle' });
        rec.start(); onState({ state: 'listening' });
      },
      async stop() { rec?.stop(); },
    };
  }

  window.claude = {
    async use(name) {
      if (name === 'downloads') return downloads;
      if (name === 'dictation') return dictation();
      if (name === 'sample') {
        const r = await fetch('/api/ask').then(x => x.json()).catch(() => null);
        if (r?.service) service = r.service;
        return r?.ready ? sample : null;
      }
      return null; // no accounts yet: pieces are saved in the writer's browser
    },
  };
}

/* Installable app: works offline and offers to go on the home screen. */
{
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});
  const KEY = 'threadwell.installDismissed';
  const installed = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
  let dismissed = false;
  try { dismissed = localStorage.getItem(KEY) === '1'; } catch {}
  if (installed) navigator.storage?.persist?.().catch(() => {});

  function offer(prompt) {
    if (document.getElementById('install')) return;
    const d = document.createElement('div');
    d.id = 'install'; d.setAttribute('role', 'region'); d.setAttribute('aria-label', 'Install Threadwell');
    d.style.cssText = 'display:flex;gap:12px;align-items:center;padding:8px max(16px,4vw);background:var(--bg);color:var(--ink);border-bottom:1.5px solid var(--line)';
    d.innerHTML = `<img src="/icon-192.png" alt="" width="46" height="46" style="border-radius:10px;padding:0">
      <div style="flex:1"><b>Get the Threadwell app</b><br><small>${prompt ? 'Keep it on your home screen.' : 'Tap Share, then Add to Home Screen.'}</small></div>
      ${prompt ? '<button class="go">Install</button>' : ''}<button class="ic" aria-label="Close">×</button>`;
    const close = () => { d.remove(); };
    d.querySelector('.ic').onclick = () => { try { localStorage.setItem(KEY, '1'); } catch {} close(); };
    if (prompt) d.querySelector('.go').onclick = async () => { await prompt.prompt(); await prompt.userChoice.catch(() => {}); close(); };
    addEventListener('appinstalled', close);
    document.querySelector('header').after(d);
  }
  if (!installed && !dismissed) {
    addEventListener('beforeinstallprompt', e => { e.preventDefault(); offer(e); });
    const ios = /iphone|ipad|ipod/i.test(navigator.userAgent) || (/Mac/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
    if (ios) addEventListener('DOMContentLoaded', () => offer(null));
  }
}
