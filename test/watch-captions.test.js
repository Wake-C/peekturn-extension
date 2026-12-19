import test from 'node:test';
import assert from 'node:assert/strict';

// Minimal DOM harness to exercise WatchSession's real CC & subtitle visibility state machine.
function createDom({ initialCc = 'true', initialView = { enabled: false, position: 'right', comments: false, focusTheme: 'light', captions: true } } = {}) {
  const docListeners = new Map();
  const winListeners = new Map();
  const observers = [];
  let runtimeListener = null;
  const sentMessages = [];
  const dispatchedEvents = [];
  const viewState = { ...initialView };

  class Node {
    constructor(tag) {
      this.tagName = tag.toUpperCase();
      this.children = [];
      this.parentElement = null;
      this.attributes = new Map();
      this.dataset = {};
      this.style = { removeProperty(k) { delete this[k]; }, setProperty(k, v) { this[k] = v; } };
      this.listeners = new Map();
      this.hidden = false;
      this.disabled = false;
      this.id = '';
      this.className = '';
      this._text = '';
      this.scrollTop = 0;
      this.clientHeight = 400;
      this.scrollHeight = 800;
      this.offsetHeight = 32;
      this.offsetWidth = 360;
      this.classList = {
        add: (...c) => {
          const set = new Set(this.className.split(/\s+/).filter(Boolean));
          c.forEach(x => set.add(x));
          this.className = [...set].join(' ');
        },
        remove: (...c) => {
          const set = new Set(this.className.split(/\s+/).filter(Boolean));
          c.forEach(x => set.delete(x));
          this.className = [...set].join(' ');
        },
        contains: x => this.className.split(/\s+/).includes(x),
      };
    }
    get isConnected() {
      let cur = this;
      while (cur) { if (cur === rootDoc) return true; cur = cur.parentElement; }
      return false;
    }
    get textContent() {
      return this.children.length ? this.children.map(c => c.textContent).join('') : this._text;
    }
    set textContent(v) { this.children = []; this._text = String(v ?? ''); }
    append(...nodes) {
      for (const n of nodes) {
        if (n._isFragment) { this.append(...n.children); continue; }
        if (n.parentElement) n.remove();
        n.parentElement = this;
        this.children.push(n);
      }
    }
    prepend(...nodes) {
      for (const n of [...nodes].reverse()) {
        if (n.parentElement) n.remove();
        n.parentElement = this;
        this.children.unshift(n);
      }
    }
    before(n) {
      if (!this.parentElement) return;
      if (n.parentElement) n.remove();
      const idx = this.parentElement.children.indexOf(this);
      n.parentElement = this.parentElement;
      this.parentElement.children.splice(idx, 0, n);
    }
    remove() {
      if (!this.parentElement) return;
      const idx = this.parentElement.children.indexOf(this);
      if (idx >= 0) this.parentElement.children.splice(idx, 1);
      this.parentElement = null;
    }
    replaceChildren(...nodes) {
      this.children.forEach(c => { c.parentElement = null; });
      this.children = [];
      this._text = '';
      this.append(...nodes);
    }
    contains(target) {
      let cur = target;
      while (cur) { if (cur === this) return true; cur = cur.parentElement; }
      return false;
    }
    setAttribute(k, v) {
      const prev = this.attributes.get(k);
      this.attributes.set(k, String(v));
      if (prev !== String(v)) notifyObservers(this, 'attributes', k);
    }
    getAttribute(k) { return this.attributes.has(k) ? this.attributes.get(k) : null; }
    hasAttribute(k) { return this.attributes.has(k); }
    removeAttribute(k) { this.attributes.delete(k); }
    toggleAttribute(k, force) {
      const has = force ?? !this.hasAttribute(k);
      if (has) this.setAttribute(k, ''); else this.removeAttribute(k);
    }
    addEventListener(type, fn) {
      if (!this.listeners.has(type)) this.listeners.set(type, new Set());
      this.listeners.get(type).add(fn);
    }
    dispatchEvent(event) {
      for (const fn of this.listeners.get(event.type) || []) fn(event);
    }
    click() { this.dispatchEvent({ type: 'click', stopPropagation() {} }); }
    attachShadow() {
      const sr = new Node('shadow-root');
      sr.parentElement = this;
      this.shadowRoot = sr;
      return sr;
    }
    getRootNode() {
      let cur = this;
      while (cur.parentElement && cur.tagName !== 'SHADOW-ROOT') cur = cur.parentElement;
      return cur;
    }
    closest(sel) {
      let cur = this;
      while (cur) { if (matches(cur, sel)) return cur; cur = cur.parentElement; }
      return null;
    }
    querySelector(sel) { return this.querySelectorAll(sel)[0] || null; }
    querySelectorAll(sel) {
      const out = [];
      const walk = node => {
        for (const c of node.children) {
          if (matches(c, sel)) out.push(c);
          walk(c);
        }
      };
      walk(this);
      return out;
    }
    getBoundingClientRect() { return { left: 100, right: 200, top: 300, bottom: 330, width: 100, height: 30 }; }
    getClientRects() { return [this.getBoundingClientRect()]; }
    showPopover() {}
    focus() {}
  }

  function matches(node, selector) {
    if (!node || !node.tagName || node.tagName === '#TEXT') return false;
    return selector.split(',').some(raw => {
      const s = raw.trim().replace(/^:scope\s*>\s*/, '');
      if (s.startsWith('#')) return node.id === s.slice(1);
      if (s.startsWith('.')) {
        const parts = s.split(/\[|(?=\.)/).filter(Boolean);
        return parts.every(part => {
          if (part.startsWith('.')) return node.className.split(/\s+/).includes(part.slice(1));
          const m = part.match(/^([^=]+)="([^"]*)"\]$/);
          if (m) return node.dataset[m[1].replace(/^data-/, '')] === m[2] || node.getAttribute(m[1]) === m[2];
          return true;
        });
      }
      return node.tagName === s.toUpperCase();
    });
  }

  function notifyObservers(target, type, attributeName) {
    for (const obs of observers) {
      if (!obs.active) continue;
      if (obs.target === target && obs.options?.attributeFilter?.includes(attributeName)) {
        obs.callback([{ target, type, attributeName }]);
      }
    }
  }

  const rootDoc = new Node('document');
  const head = new Node('head');
  const watch = new Node('ytd-watch-flexy');
  watch.setAttribute('is-two-columns_', '');
  const columns = new Node('div'); columns.id = 'columns';
  const primary = new Node('div'); primary.id = 'primary-inner';
  const player = new Node('div'); player.id = 'movie_player';
  const video = new Node('video'); video.currentTime = 2; video.paused = true; video.pause = () => { video.paused = true; }; video.play = async () => { video.paused = false; };
  const rightControls = new Node('div'); rightControls.className = 'ytp-right-controls';
  const ccButton = new Node('button'); ccButton.className = 'ytp-button ytp-subtitles-button';
  ccButton.setAttribute('aria-pressed', initialCc);
  rightControls.append(ccButton);
  player.append(video, rightControls);
  primary.append(player);
  const sidebar = new Node('div'); sidebar.id = 'secondary-inner';
  columns.append(primary, sidebar);
  watch.append(columns);
  rootDoc.append(head, watch);

  const timers = [];
  const env = {
    location: { pathname: '/watch', search: '?v=UF8uR6Z6KLc' },
    document: {
      head,
      documentElement: { clientWidth: 1280, clientHeight: 800 },
      createElement: tag => new Node(tag),
      createElementNS: (_, tag) => new Node(tag),
      createTextNode: text => { const n = new Node('#text'); n._text = String(text); return n; },
      createDocumentFragment: () => { const n = new Node('#fragment'); n._isFragment = true; return n; },
      querySelector: sel => rootDoc.querySelector(sel),
      querySelectorAll: sel => rootDoc.querySelectorAll(sel),
      addEventListener: (type, fn) => {
        if (!docListeners.has(type)) docListeners.set(type, new Set());
        docListeners.get(type).add(fn);
      },
      dispatchEvent: event => {
        dispatchedEvents.push(event);
        for (const fn of docListeners.get(event.type) || []) fn(event);
      },
    },
    window: {
      addEventListener: (type, fn) => {
        if (!winListeners.has(type)) winListeners.set(type, new Set());
        winListeners.get(type).add(fn);
      },
      dispatchEvent: event => {
        for (const fn of winListeners.get(event.type) || []) fn(event);
      },
    },
    CustomEvent: class { constructor(type, opts = {}) { this.type = type; this.detail = opts.detail; } },
    Event: class { constructor(type) { this.type = type; } },
    ResizeObserver: class { observe() {} disconnect() {} },
    MutationObserver: class {
      constructor(cb) { this.callback = cb; this.active = false; observers.push(this); }
      observe(target, options) { this.target = target; this.options = options; this.active = true; }
      disconnect() { this.active = false; }
    },
    requestAnimationFrame: () => 0,
    cancelAnimationFrame: () => {},
    setInterval: () => 1,
    fetch: async () => ({ text: async () => '' }),
    chrome: {
      runtime: {
        getURL: p => `chrome-extension://test/${p}`,
        onMessage: { addListener: fn => { runtimeListener = fn; } },
        sendMessage: async msg => {
          sentMessages.push(msg);
          if (msg.type === 'settings:get') {
            return { ok: true, settings: { merge: false, autoPronounce: false, accent: 'US', language: 'en' }, view: { ...viewState } };
          }
          if (msg.type === 'view:set') {
            Object.assign(viewState, msg);
            delete viewState.type;
            return { ok: true, view: { ...viewState } };
          }
          if (msg.type === 'explain') {
            return {
              ok: true,
              answer: {
                term: 'connecting the dots',
                ukIpa: '/kəˈnektɪŋ ðə dɒts/',
                usIpa: '/kəˈnektɪŋ ðə dɑːts/',
                partOfSpeech: 'idiom',
                meaning: 'Understanding how separate events fit together.',
                context: 'Links his early experiences together.',
                examples: [
                  { text: 'Looking back, I started connecting the dots.', translation: '回过头看，我开始把这些经历串联起来。' },
                  { text: 'They spent weeks connecting the dots.', translation: '他们花了几周时间把线索联系起来。' },
                ],
                synonyms: 'putting the pieces together, seeing the bigger picture',
                antonyms: 'missing the connection',
              },
            };
          }
          return { ok: true };
        },
      },
    },
  };

  return {
    env, player, video, ccButton, watch, sidebar, sentMessages, dispatchedEvents, viewState,
    emitRuntimeMessage: msg => runtimeListener?.(msg),
    getOverlay: () => player.querySelector('#peekturn-player'),
    getTranscriptHost: () => sidebar.querySelector('#peekturn-transcript'),
  };
}

let importCounter = 0;
async function loadWatch(options) {
  const harness = createDom(options);
  const saved = {};
  for (const [k, v] of Object.entries(harness.env)) {
    saved[k] = Object.getOwnPropertyDescriptor(globalThis, k);
    Object.defineProperty(globalThis, k, { value: v, configurable: true, writable: true });
  }
  try {
    await import(`../src/watch.js?test=${++importCounter}`);
  } catch (err) {
    for (const [k, desc] of Object.entries(saved)) {
      if (desc) Object.defineProperty(globalThis, k, desc); else delete globalThis[k];
    }
    throw err;
  }
  const cleanup = () => {
    for (const [k, desc] of Object.entries(saved)) {
      if (desc) Object.defineProperty(globalThis, k, desc); else delete globalThis[k];
    }
  };
  const req = harness.dispatchedEvents.find(e => e.type === 'peekturn:request');
  harness.env.document.dispatchEvent(new harness.env.CustomEvent('peekturn:captions', {
    detail: {
      videoId: 'UF8uR6Z6KLc',
      requestId: req.detail.requestId,
      cues: [
        { id: 0, startMs: 0, endMs: 5000, text: 'First test sentence.' },
        { id: 1, startMs: 5000, endMs: 10000, text: 'Second test sentence.' },
      ],
    },
  }));
  return { ...harness, cleanup };
}

test('respects YouTube CC button off/on without forcing CC back on', async () => {
  const h = await loadWatch({ initialCc: 'true' });
  try {
    const caption = h.getOverlay().shadowRoot.querySelector('.caption');
    const transcriptPanel = h.getTranscriptHost().shadowRoot;
    const captionsBtn = transcriptPanel.querySelectorAll('.icon-button')[0];

    // Initially CC is ON -> caption renders and is visible.
    assert.equal(caption.hidden, false);
    assert.equal(caption.textContent, 'First test sentence.');
    assert.equal(captionsBtn.getAttribute('aria-pressed'), 'true');

    // User clicks YouTube's CC button OFF -> Peekturn immediately hides overlay and never turns CC back on.
    h.ccButton.setAttribute('aria-pressed', 'false');
    assert.equal(caption.hidden, true);
    assert.equal(caption.textContent, '');
    assert.equal(captionsBtn.getAttribute('aria-pressed'), 'false');
    assert.equal(h.dispatchedEvents.filter(e => e.type === 'peekturn:cc-set').length, 0);

    // Playback advances to cue 2 while CC is OFF -> overlay stays hidden, transcript still tracks active cue!
    h.video.currentTime = 7;
    h.video.dispatchEvent(new h.env.Event('timeupdate'));
    assert.equal(caption.hidden, true);
    assert.equal(caption.textContent, '');
    assert.equal(transcriptPanel.querySelector('.cue.active').textContent.includes('Second test sentence.'), true);

    // User clicks YouTube's CC button back ON while paused -> cue 2 immediately appears.
    h.ccButton.setAttribute('aria-pressed', 'true');
    assert.equal(caption.hidden, false);
    assert.equal(caption.textContent, 'Second test sentence.');
    assert.equal(captionsBtn.getAttribute('aria-pressed'), 'true');
  } finally {
    h.cleanup();
  }
});

test('ignores transient CC toggle during caption probe so captions stay hidden when CC starts off', async () => {
  const h = await loadWatch({ initialCc: 'false' });
  try {
    const caption = h.getOverlay().shadowRoot.querySelector('.caption');
    assert.equal(caption.hidden, true);
    assert.equal(caption.textContent, '');

    // Simulated probe temporarily flips aria-pressed to true and back to false.
    h.player.dataset.peekturnCaptionProbe = '1';
    h.ccButton.setAttribute('aria-pressed', 'true');
    assert.equal(caption.hidden, true);
    h.ccButton.setAttribute('aria-pressed', 'false');
    delete h.player.dataset.peekturnCaptionProbe;
    assert.equal(caption.hidden, true);
  } finally {
    h.cleanup();
  }
});

test('Peekturn subtitle toggle hides overlay, persists preference, and stays in sync with CC and popup', async () => {
  const h = await loadWatch({ initialCc: 'true' });
  try {
    const caption = h.getOverlay().shadowRoot.querySelector('.caption');
    const transcriptPanel = h.getTranscriptHost().shadowRoot;
    const captionsBtn = transcriptPanel.querySelectorAll('.icon-button')[0];

    // User clicks Peekturn's Hide video captions button in transcript header.
    captionsBtn.click();
    await new Promise(r => setTimeout(r, 0));
    assert.equal(caption.hidden, true);
    assert.equal(caption.textContent, '');
    assert.equal(h.viewState.captions, false);
    const ccOffEvent = h.dispatchedEvents.filter(e => e.type === 'peekturn:cc-set').at(-1);
    assert.deepEqual(ccOffEvent.detail, { videoId: 'UF8uR6Z6KLc', enabled: false });

    // Popup toggles captions back ON -> overlay reappears immediately.
    h.emitRuntimeMessage({ type: 'view:changed', view: { captions: true } });
    assert.equal(caption.hidden, false);
    assert.equal(caption.textContent, 'First test sentence.');
    const ccOnEvent = h.dispatchedEvents.filter(e => e.type === 'peekturn:cc-set').at(-1);
    assert.deepEqual(ccOnEvent.detail, { videoId: 'UF8uR6Z6KLc', enabled: true });
  } finally {
    h.cleanup();
  }
});

test('keeps overlay hidden on fresh load when saved Peekturn captions preference is false', async () => {
  const h = await loadWatch({
    initialCc: 'true',
    initialView: { enabled: false, position: 'right', comments: false, focusTheme: 'light', captions: false },
  });
  try {
    const caption = h.getOverlay().shadowRoot.querySelector('.caption');
    assert.equal(caption.hidden, true);
    assert.equal(caption.textContent, '');

    // If user clicks YouTube CC off then on, explicit CC ON turns captions back on.
    h.ccButton.setAttribute('aria-pressed', 'false');
    h.ccButton.setAttribute('aria-pressed', 'true');
    await new Promise(r => setTimeout(r, 0));
    assert.equal(h.viewState.captions, true);
    assert.equal(caption.hidden, false);
    assert.equal(caption.textContent, 'First test sentence.');
  } finally {
    h.cleanup();
  }
});

test('positions rich explanation popover above bottom captions without artificial height cap and renders relation chips', async () => {
  const h = await loadWatch({ initialCc: 'true' });
  try {
    h.env.document.documentElement.clientWidth = 1440;
    h.env.document.documentElement.clientHeight = 900;
    h.player.getBoundingClientRect = () => ({ left: 40, right: 980, top: 80, bottom: 600, width: 940, height: 520 });
    const caption = h.getOverlay().shadowRoot.querySelector('.caption');
    const word = caption.querySelector('.word');
    word.getBoundingClientRect = () => ({ left: 450, right: 540, top: 520, bottom: 556, width: 90, height: 36 });

    word.click();
    await new Promise(r => setTimeout(r, 0));
    const popup = h.getOverlay().shadowRoot.querySelector('.explanation');
    assert.ok(popup);
    popup.offsetWidth = 560;
    popup.scrollHeight = 440;
    popup.offsetHeight = 440;
    h.env.window.dispatchEvent(new h.env.Event('resize'));
    // Verify hugging speaker button sits beside headword, left-accent context strip, and editorial inline relations.
    const titleGroup = popup.querySelector('.explanation-title');
    assert.ok(titleGroup.querySelector('h2'));
    assert.ok(titleGroup.querySelector('.headword-speak'), 'Expected circular Phosphor speaker hugging headword');
    const contextCard = popup.querySelector('.context-card');
    assert.ok(contextCard && contextCard.querySelector('.context-label'), 'Expected borderless left-accented context strip');
    const chips = popup.querySelectorAll('.relation-chip').map(n => n.textContent);
    assert.deepEqual(chips, ['putting the pieces together', 'seeing the bigger picture', 'missing the connection']);
    // Placed above caption (top='auto', bottom > 0) and maxHeight exceeds old 480px cap.
    assert.equal(popup.style.top, 'auto');
    assert.equal(popup.style.bottom, '388px');
    assert.equal(parseInt(popup.style.maxHeight, 10), 500);
    // Centered over the caption word within the video player's horizontal bounds.
    const left = parseInt(popup.style.left, 10);
    assert.ok(left >= 52 && left + 560 <= 968);
  } finally {
    h.cleanup();
  }
});

test('zero-config FTUE shows calm Free Dictionary pill without error and opens Settings on click', async () => {
  const h = await loadWatch({ initialCc: 'true' });
  try {
    const transcriptPanel = h.getTranscriptHost().shadowRoot;
    const pill = transcriptPanel.querySelector('.status-pill');
    assert.ok(pill, 'Expected calm Free dictionary status pill when no API key is configured');
    assert.ok(pill.textContent.includes('Free'));
    assert.equal(h.sentMessages.filter(m => m.type === 'merge').length, 0, 'Should not call merge without API key');

    pill.click();
    await new Promise(r => setTimeout(r, 0));
    assert.equal(h.sentMessages.some(m => m.type === 'openOptionsPage'), true);
  } finally {
    h.cleanup();
  }
});
