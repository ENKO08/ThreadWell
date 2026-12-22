/* Gives the page the helpers it needs when it runs on its own website:
   writing suggestions (through /api/ask), saving files, and speech to text. */
if (!window.claude) {
  const CODE = 'threadwell.code';
  const store = {
    get() { try { return localStorage.getItem(CODE) || ''; } catch { return this.mem || ''; } },
    set(v) { this.mem = v; try { v ? localStorage.setItem(CODE, v) : localStorage.removeItem(CODE); } catch {} },
  };
  const fail = (code, message = code) => { throw { code, message }; };

  // Asks for the invite code in a small window. Resolves null if the writer closes it.
  function askCode(wrong) {
    return new Promise(done => {
      const d = document.createElement('dialog');
      d.style.cssText = 'border:0;border-radius:12px;padding:24px;width:min(400px,90vw);background:var(--bg);color:var(--ink)';
      d.innerHTML = `<form method="dialog" class="stack2"><h2>Enter your invite code</h2>
        <p>${wrong ? 'That code didn’t work. Check it and try again.' : 'Writing suggestions are open to invited writers. Everything else works without a code.'}</p>
        <label for="invite">Invite code</label><input id="invite" autocomplete="off" autocapitalize="none">
        <div class="row"><button class="go" value="ok">Continue</button><button value="no">Not now</button></div></form>`;
      d.addEventListener('close', () => {
        const v = d.querySelector('input').value.trim();
        d.remove(); done(d.returnValue === 'ok' && v ? v : null);
      });
      document.body.append(d); d.showModal();
    });
  }

  function parse(text) {
    const tries = [text, text.replace(/^[\s\S]*?```(?:json)?\s*|```[\s\S]*$/g, ''),
      (text.match(/[[{][\s\S]*[\]}]/) || [''])[0]];
    for (const t of tries) { try { return JSON.parse(t); } catch {} }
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
      if (r.status === 429) fail('rate_limited');
      const body = await r.json().catch(() => ({}));
      if (!r.ok) fail(body.error === 'refused' ? 'refused' : 'upstream_error');
      return parse(String(body.text || ''));
    }
  };

  const downloads = {
    async save({ filename, data }) {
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
        return r?.ready ? sample : null;
      }
      return null; // no accounts yet: pieces are saved in the writer's browser
    },
  };
}
