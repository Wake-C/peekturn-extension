import { normalizeCues, mergeWindows, applyEndIds, cueAt } from './captions.js';
import { icon } from './icons.js';

const [tokensCss, watchCss] = await Promise.all([
  fetch(chrome.runtime.getURL('src/tokens.css')).then(r => r.text()),
  fetch(chrome.runtime.getURL('src/watch.css')).then(r => r.text())
]);
const css = `${tokensCss}\n${watchCss}`;

const send = async message => {
  try { return await chrome.runtime.sendMessage(message); }
  catch { return { ok: false, error: 'Peekturn was updated. Reload this YouTube page.' }; }
};

function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function button(text, action, label = text) {
  const node = element('button', '', text);
  node.type = 'button';
  node.setAttribute('aria-label', label);
  node.addEventListener('click', action);
  return node;
}

function iconButton(name, label, action) {
  const node = button('', action, label);
  node.className = 'icon-button';
  node.title = label;
  node.append(icon(name));
  return node;
}

function shadow(host) {
  const root = host.attachShadow({ mode: 'open' });
  root.append(element('style', '', css));
  return root;
}

const timestamp = ms => {
  const seconds = Math.floor(ms / 1000);
  return seconds >= 3600
    ? `${Math.floor(seconds / 3600)}:${String(Math.floor(seconds / 60) % 60).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`
    : `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
};

let session;
const initial = await send({ type: 'settings:get' });
let settings = { merge: true, autoPronounce: true, accent: 'US', language: 'en', hasApiKey: false, ...(initial.settings || {}) };
const focusView = { enabled: false, position: 'right', comments: false, focusTheme: 'light', captions: true, ...(initial.view || {}) };

class WatchSession {
  constructor(videoId, player, video, watch, primary, sidebar) {
    this.videoId = videoId;
    this.player = player;
    this.video = video;
    this.raw = [];
    this.cues = [];
    this.watch = watch;
    this.primary = primary;
    this.sidebar = sidebar;
    this.columns = primary.closest('#columns');
    this.merged = null;
    this.alive = true;
    this.active = -1;
    this.renderedCaption = null;
    this.following = true;
    this.lookupGeneration = 0;
    this.ccButton = null;
    this.ccEnabled = true;
    this.abort = new AbortController();
    this.rows = [];

    this.overlay = element('div');
    this.overlay.id = 'peekturn-player';
    Object.assign(this.overlay.style, { position: 'absolute', inset: '0', pointerEvents: 'none', zIndex: '61' });
    player.append(this.overlay);
    this.root = shadow(this.overlay);
    this.overlay.tabIndex = -1;
    this.caption = element('div', 'caption');
    this.caption.setAttribute('aria-label', 'Peekturn subtitles');
    this.caption.hidden = true;
    this.root.append(this.caption);

    this.panelHost = element('div');
    this.panelHost.id = 'peekturn-transcript';
    sidebar.prepend(this.panelHost);
    this.panelRoot = shadow(this.panelHost);

    const panel = element('section', 'panel');
    panel.setAttribute('aria-label', 'Peekturn transcript');

    const heading = element('header', 'panel-header');
    const brand = element('div', 'panel-brand');
    const brandMark = element('img');
    brandMark.src = chrome.runtime.getURL('icons/icon32.png');
    brandMark.alt = '';
    brandMark.width = 18;
    brandMark.height = 18;
    brand.append(brandMark, element('h2', '', 'Transcript'));

    this.statusWrap = element('div', 'status-wrap');
    this.status = element('span', 'status', 'Loading English captions…');
    this.status.setAttribute('role', 'status');
    this.statusWrap.append(this.status);

    const actions = element('div', 'panel-actions');
    this.captionsButton = iconButton('captions', 'Hide video captions', () => this.toggleCaptions());
    this.followButton = iconButton('follow', 'Follow playback', () => this.resumeFollowing());
    this.copyButton = iconButton('copy', 'Copy transcript', () => this.copyTranscript());
    this.copyButton.disabled = true;
    this.reloadButton = iconButton('reload', 'Reload captions', () => this.request());
    this.setFollowing(true);
    actions.append(this.captionsButton, this.followButton, this.copyButton, this.reloadButton);

    heading.append(brand, this.statusWrap, actions);

    this.copyFeedback = element('div', 'copy-feedback visually-hidden');
    this.copyFeedback.setAttribute('role', 'status');

    this.list = element('div', 'transcript-list');
    this.list.tabIndex = 0;
    this.list.setAttribute('aria-label', 'Complete transcript');
    this.listScrollTop = 0;
    this.list.addEventListener('scroll', () => {
      const top = this.list.scrollTop;
      this.positionLookup();
      if (top === this.listScrollTop) return;
      this.listScrollTop = top;
      if (this.panelHost.hidden) return;
      this.setFollowing(false);
      clearTimeout(this.followTimeout);
      this.followTimeout = setTimeout(() => this.resumeFollowing(), 4000);
    }, { passive: true });

    panel.append(heading, this.copyFeedback, this.list);
    this.panelRoot.append(panel);

    this.mountPlayerControl();
    this.bindCcControl();
    this.updateCaptionVisibility();
    this.syncTheme();

    this.root.addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Escape') this.closeLookup(); });
    this.panelRoot.addEventListener('keydown', e => e.stopPropagation());
    this.root.addEventListener('click', e => e.stopPropagation());
    document.addEventListener('click', event => this.dismissFromOutside(event), { capture: true, signal: this.abort.signal });
    const repositionLookup = () => this.positionLookup();
    document.addEventListener('scroll', repositionLookup, { capture: true, passive: true, signal: this.abort.signal });
    window.addEventListener('resize', repositionLookup, { signal: this.abort.signal });
    this.onCaptions = e => this.receive(e.detail);
    document.addEventListener('peekturn:captions', this.onCaptions, { signal: this.abort.signal });
    video.addEventListener('timeupdate', () => this.sync(), { signal: this.abort.signal });
    video.addEventListener('seeked', () => this.sync(), { signal: this.abort.signal });

    this.resize = new ResizeObserver(entries => {
      this.positionLookup();
      for (const entry of entries) if (entry.target === this.overlay) this.panelHost.style.setProperty('--peekturn-player-height', `${entry.contentRect.height}px`);
      if (this.following && entries.some(entry => entry.target === this.list)) { this.updateListSpace(); this.scrollActive(); }
      this.centerPlayer();
    });
    this.resize.observe(this.overlay);
    this.resize.observe(this.caption);
    this.resize.observe(this.list);
    if (this.columns) this.resize.observe(this.columns);

    this.watchLayout = new MutationObserver(() => this.updateLayout());
    this.watchLayout.observe(watch, { attributeFilter: ['is-two-columns_', 'theater', 'fullscreen'] });

    if (document.documentElement?.hasAttribute) {
      this.themeObserver = new MutationObserver(() => this.syncTheme());
      this.themeObserver.observe(document.documentElement, { attributeFilter: ['dark'] });
    }

    this.updateLayout();
    this.request();
  }

  syncTheme() {
    const isDark = focusView.enabled
      ? focusView.focusTheme === 'dark'
      : Boolean(document.documentElement?.hasAttribute?.('dark'));
    const theme = isDark ? 'dark' : 'light';
    this.overlay.setAttribute('data-theme', theme);
    this.panelHost.setAttribute('data-theme', theme);
  }

  updateLayout() {
    this.mountPlayerControl();
    this.bindCcControl();
    this.updateControlState();
    this.updateCaptionVisibility();
    const canUseRight = this.watch.hasAttribute('is-two-columns_') && !this.watch.hasAttribute('theater') && !this.watch.hasAttribute('fullscreen');
    const position = focusView.position === 'right' && !canUseRight ? 'below' : focusView.position;
    const destination = position === 'below' ? this.primary : this.sidebar;
    const wasHidden = this.panelHost.hidden;
    this.panelHost.hidden = position === 'hidden';
    const moved = this.panelHost.parentElement !== destination;
    const previousScroll = moved ? this.list.scrollTop : 0;
    if (moved) {
      const below = destination === this.primary ? this.primary.querySelector(':scope > #below') : null;
      if (below) below.before(this.panelHost);
      else if (destination === this.primary) destination.append(this.panelHost);
      else destination.prepend(this.panelHost);
    }
    this.panelHost.toggleAttribute('data-peekturn-focus', focusView.enabled);
    if (focusView.enabled) {
      this.watch.dataset.peekturnFocus = position;
    } else {
      delete this.watch.dataset.peekturnFocus;
    }
    this.watch.toggleAttribute('data-peekturn-dark', focusView.enabled && focusView.focusTheme === 'dark');
    this.watch.toggleAttribute('data-peekturn-comments', focusView.enabled && focusView.comments);
    this.panelHost.dataset.placement = position;
    this.syncTheme();
    this.centerPlayer();
    if ((moved || wasHidden) && !this.panelHost.hidden) {
      if (this.following) this.scrollActive();
      else this.setListScroll(previousScroll);
    }
    this.positionLookup();
  }

  mountPlayerControl() {
    if (this.playerControl?.isConnected) return true;
    const controls = this.player.querySelector('.ytp-right-controls');
    if (!controls) {
      if (!this.controlWatch) {
        this.controlWatch = new MutationObserver(() => {
          if (this.mountPlayerControl()) { this.controlWatch.disconnect(); this.controlWatch = null; }
        });
        this.controlWatch.observe(this.player, { childList: true, subtree: true });
      }
      return false;
    }
    if (!this.controlStyle) {
      this.controlStyle = element('style');
      this.controlStyle.textContent = '.peekturn-focus-control{position:relative;border-radius:8px;transition:background-color 140ms ease,transform 120ms ease}.peekturn-focus-control:hover{background-color:rgba(255,255,255,.14)}.peekturn-focus-control[aria-pressed="true"]{background-color:rgba(255,255,255,.18)}.peekturn-focus-control[aria-pressed="true"]::after{content:"";position:absolute;left:12px;right:12px;bottom:5px;height:2px;border-radius:2px;background:#60a5fa}.peekturn-focus-control:active{transform:scale(.94)}.peekturn-focus-control:focus-visible{outline:2px solid #fff;outline-offset:-2px}';
      document.head.append(this.controlStyle);
    }
    const control = element('button');
    control.type = 'button';
    control.className = 'ytp-button peekturn-focus-control';
    Object.assign(control.style, { width: '40px', height: '40px', flex: 'none', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', padding: '0', border: '0', cursor: 'pointer' });
    const mark = element('img');
    mark.src = chrome.runtime.getURL('icons/icon32.png');
    mark.alt = '';
    mark.draggable = false;
    mark.width = 20;
    mark.height = 20;
    mark.style.cssText = 'display:block;width:20px;height:20px;border-radius:5px;flex:none;pointer-events:none';
    control.append(mark);
    control.addEventListener('click', event => { event.stopPropagation(); void this.toggleFocus(); });
    this.controlObserver?.disconnect();
    this.controlObserver = new MutationObserver(() => {
      this.bindCcControl();
      if (control.isConnected) return;
      this.playerControl = null;
      if (!document.querySelector('.peekturn-focus-control')) this.mountPlayerControl();
    });
    this.controlObserver.observe(controls, { childList: true });
    controls.append(control);
    for (const stale of document.querySelectorAll('.peekturn-focus-control')) if (stale !== control) stale.remove();
    this.playerControl = control;
    this.updateControlState();
    this.bindCcControl();
    return true;
  }

  bindCcControl() {
    const button = this.player.querySelector('.ytp-subtitles-button');
    if (!button || button === this.ccButton) return;
    this.ccButton = button;
    if (this.player.dataset?.peekturnCaptionProbe !== '1') {
      this.ccEnabled = button.getAttribute('aria-pressed') !== 'false';
    }
    this.ccObserver?.disconnect();
    this.ccObserver = new MutationObserver(() => {
      if (!this.alive || !this.ccButton?.isConnected) return;
      if (this.player.dataset?.peekturnCaptionProbe === '1') return;
      const previous = this.ccEnabled;
      const next = this.ccButton.getAttribute('aria-pressed') !== 'false';
      if (previous === next) return;
      this.ccEnabled = next;
      if (!previous && next && !focusView.captions) {
        void this.setCaptions(true, { syncPlayer: false });
        return;
      }
      this.updateCaptionVisibility();
    });
    this.ccObserver.observe(button, { attributeFilter: ['aria-pressed'] });
    this.updateCaptionVisibility();
  }

  areCaptionsActive() {
    return Boolean(this.ccEnabled && focusView.captions);
  }

  captionsShown() {
    return Boolean(this.areCaptionsActive() && this.cues.length && this.active >= 0 && this.cues[this.active]);
  }

  renderCaption(force = false) {
    if (!this.captionsShown()) {
      if (this.lookupAnchor && this.caption.contains(this.lookupAnchor.trigger)) this.closeLookup();
      if (this.renderedCaption !== null || !this.caption.hidden) {
        this.caption.replaceChildren();
        this.caption.hidden = true;
        this.renderedCaption = null;
      }
      return;
    }
    const cue = this.cues[this.active];
    if (!force && this.renderedCaption === cue && !this.caption.hidden) return;
    this.caption.hidden = false;
    this.caption.replaceChildren();
    const line = element('span', 'caption-line');
    this.fillWords(line, cue, this.active);
    this.caption.append(line);
    this.renderedCaption = cue;
  }

  updateCaptionVisibility() {
    const active = this.areCaptionsActive();
    if (this.captionsButton) {
      const label = active ? 'Hide video captions' : 'Show video captions';
      this.captionsButton.replaceChildren(icon(active ? 'captionsFill' : 'captionsOff'));
      this.captionsButton.setAttribute('aria-pressed', String(active));
      this.captionsButton.setAttribute('aria-label', label);
      this.captionsButton.title = label;
    }
    this.renderCaption();
  }

  async toggleCaptions() {
    await this.setCaptions(!this.areCaptionsActive(), { syncPlayer: true });
  }

  async setCaptions(enabled, { syncPlayer = true } = {}) {
    if (this.captionsPending) return;
    this.captionsPending = true;
    if (this.captionsButton) this.captionsButton.disabled = true;
    try {
      const result = await send({ type: 'view:set', captions: enabled });
      if (!this.alive) return;
      if (!result?.ok) { this.setStatus(result?.error || 'Could not update captions.'); return; }
      Object.assign(focusView, result.view);
      if (syncPlayer) {
        this.ccEnabled = enabled;
        if (this.raw.length) {
          document.dispatchEvent(new CustomEvent('peekturn:cc-set', { detail: { videoId: this.videoId, enabled } }));
        }
      }
      this.updateCaptionVisibility();
    } finally {
      this.captionsPending = false;
      if (this.alive && this.captionsButton) this.captionsButton.disabled = false;
    }
  }

  updateControlState() {
    const control = this.playerControl;
    if (!control) return;
    const on = String(focusView.enabled);
    if (control.dataset.focus === on) return;
    control.dataset.focus = on;
    control.setAttribute('aria-pressed', on);
    control.setAttribute('aria-label', focusView.enabled ? 'Exit focus mode' : 'Enter focus mode');
    control.title = focusView.enabled ? 'Exit focus mode' : 'Enter focus mode';
  }

  centerPlayer() {
    const mode = this.watch.dataset.peekturnFocus;
    if (!this.columns || (mode !== 'below' && mode !== 'hidden') || !this.watch.hasAttribute('is-two-columns_') ||
      !this.primary.contains(this.player) || this.watch.hasAttribute('fullscreen')) {
      this.primary.style.removeProperty('--peekturn-center-offset');
      return;
    }
    const columns = this.columns.getBoundingClientRect(), primary = this.primary.parentElement.getBoundingClientRect();
    this.primary.style.setProperty('--peekturn-center-offset', `${(columns.left + columns.right - primary.left - primary.right) / 2}px`);
  }

  settleCenter() {
    if (this.centerFrame) return;
    this.centerFrame = requestAnimationFrame(() => {
      this.centerFrame = requestAnimationFrame(() => {
        this.centerFrame = 0;
        if (this.alive && this.following) this.scrollActive();
      });
    });
  }

  setFollowing(enabled) {
    this.following = enabled;
    this.followButton.replaceChildren(icon(enabled ? 'followFill' : 'follow'));
    this.followButton.setAttribute('aria-pressed', String(enabled));
    this.followButton.title = enabled ? 'Following playback' : 'Follow playback';
  }

  syncFocusView(previousCaptions = focusView.captions) {
    if (previousCaptions !== focusView.captions) {
      this.ccEnabled = focusView.captions;
      if (this.raw.length) {
        document.dispatchEvent(new CustomEvent('peekturn:cc-set', { detail: { videoId: this.videoId, enabled: focusView.captions } }));
      }
    }
    this.updateLayout();
  }

  async toggleFocus() {
    if (this.focusPending) return;
    this.focusPending = true;
    const control = this.playerControl;
    if (control) control.disabled = true;
    try {
      const result = await send({ type: 'view:set', enabled: !focusView.enabled });
      if (!this.alive) return;
      if (!result?.ok) { this.setStatus(result?.error || 'Could not change focus mode.'); return; }
      Object.assign(focusView, result.view);
      this.syncFocusView();
    } finally {
      this.focusPending = false;
      if (this.alive && control?.isConnected) control.disabled = false;
    }
  }

  resumeFollowing() {
    clearTimeout(this.followTimeout);
    this.setFollowing(true);
    this.scrollActive();
  }

  setListScroll(top) {
    this.list.scrollTop = top;
    this.listScrollTop = this.list.scrollTop;
  }

  async copyTranscript() {
    if (this.copying || !this.cues.length) return;
    this.copying = true;
    this.copyButton.disabled = true;
    clearTimeout(this.copyReset);
    this.copyButton.replaceChildren(icon('copy'));
    this.copyButton.title = 'Copy transcript';
    this.copyButton.setAttribute('aria-label', 'Copy transcript');
    this.copyFeedback.textContent = '';
    try {
      await navigator.clipboard.writeText(this.cues.map(cue => cue.text).join('\n'));
      if (!this.alive) return;
      this.copyButton.replaceChildren(icon('check'));
      this.copyButton.title = 'Transcript copied';
      this.copyButton.setAttribute('aria-label', 'Transcript copied');
      this.copyFeedback.className = 'copy-feedback visually-hidden';
      this.copyFeedback.textContent = 'Transcript copied';
      this.copyReset = setTimeout(() => {
        this.copyButton.replaceChildren(icon('copy'));
        this.copyButton.title = 'Copy transcript';
        this.copyButton.setAttribute('aria-label', 'Copy transcript');
        this.copyFeedback.textContent = '';
      }, 1800);
    } catch {
      if (this.alive) {
        this.copyFeedback.className = 'copy-feedback error';
        this.copyFeedback.textContent = 'Could not copy transcript. Try again.';
      }
    } finally {
      this.copying = false;
      if (this.alive) this.copyButton.disabled = !this.cues.length;
    }
  }

  openSettings() {
    void send({ type: 'openOptionsPage' });
  }

  setStatus(text, label = text) {
    this.statusWrap.replaceChildren(this.status);
    this.status.textContent = text;
    this.status.title = label;
    this.status.setAttribute('aria-label', label);
  }

  setFreeDictPill() {
    const pill = button('', () => this.openSettings(), 'Free dictionary active. Open Peekturn settings to set up AI.');
    pill.className = 'status-pill';
    pill.title = 'Free dictionary active — click to set up AI';
    const dot = element('span', 'pill-dot');
    pill.append(dot, element('span', '', 'Free · AI setup'));
    this.statusWrap.replaceChildren(pill);
  }

  request() {
    this.requestId = crypto.randomUUID();
    this.setStatus('Loading captions…');
    clearTimeout(this.captionTimeout);
    this.captionTimeout = setTimeout(() => {
      if (this.alive) this.setStatus('Turn on YouTube CC, then reload.');
    }, 18000);
    document.dispatchEvent(new CustomEvent('peekturn:request', { detail: { videoId: this.videoId, requestId: this.requestId } }));
  }

  receive(data) {
    if (!this.alive || !data || data.videoId !== this.videoId || data.requestId !== this.requestId) return;
    clearTimeout(this.captionTimeout);
    if (data.error) { this.setStatus(data.error); return; }
    try { this.raw = normalizeCues(data.cues); }
    catch { this.setStatus('Unsupported caption format.'); return; }
    if (!this.raw.length) { this.setStatus('No English captions available.'); return; }
    this.mergeGeneration = (this.mergeGeneration || 0) + 1;
    this.merging = false;
    this.merged = null;
    this.mergeError = null;
    this.mergeCacheUnavailable = false;
    if (!this.nativeStyle) {
      this.nativeStyle = element('style');
      this.nativeStyle.textContent = '#movie_player .ytp-caption-window-container{visibility:hidden!important}';
      document.head.append(this.nativeStyle);
    }
    this.selectCues();
  }

  selectCues(preserveLookup = false) {
    if ((!settings.merge || !settings.hasApiKey) && this.merging) {
      this.mergeGeneration = (this.mergeGeneration || 0) + 1;
      this.merging = false;
    }
    this.cues = settings.merge && this.merged ? this.merged : this.raw;
    this.copyButton.disabled = this.copying || !this.cues.length;
    if (!preserveLookup) this.closeLookup();
    this.active = -1;
    this.renderCaption(true);
    this.rows = [];
    this.list.replaceChildren();
    const fragment = document.createDocumentFragment();
    this.cues.forEach((cue, index) => {
      const row = element('div', 'cue');
      const seek = button(timestamp(cue.startMs), () => {
        this.closeLookup();
        this.video.currentTime = cue.startMs / 1000;
        this.sync();
        this.resumeFollowing();
      }, `Seek to ${timestamp(cue.startMs)}`);
      seek.className = 'timestamp';
      const text = element('p');
      this.fillWords(text, cue, index);
      row.append(seek, text);
      fragment.append(row);
      this.rows.push(row);
    });
    this.list.append(fragment);
    this.updateListSpace();
    this.sync();
    this.settleCenter();
    this.updateStatus();
    if (settings.merge && settings.hasApiKey && !this.merged && !this.merging && !this.mergeError && this.raw.length) {
      void this.merge();
    }
  }

  updateStatus() {
    if (!this.raw.length) return;
    if (!settings.hasApiKey) {
      this.setFreeDictPill();
      return;
    }
    if (settings.merge && this.merged) {
      this.setStatus(this.mergeCacheUnavailable ? 'Sentences not cached' : '');
      return;
    }
    this.setStatus(
      !settings.merge
        ? 'Original captions'
        : this.mergeError
          ? `${this.mergeError}`
          : this.merging
            ? 'Merging sentences…'
            : 'Preparing sentences…'
    );
  }

  async merge() {
    this.merging = true;
    this.mergeCacheUnavailable = false;
    const generation = this.mergeGeneration;
    const source = this.raw;
    const boundaries = [];
    this.updateStatus();
    try {
      const windows = mergeWindows(source);
      for (let i = 0; i < windows.length; i++) {
        if (!this.alive || generation !== this.mergeGeneration) return;
        const result = await send({ type: 'merge', videoId: this.videoId, cues: windows[i] });
        if (!this.alive || generation !== this.mergeGeneration) return;
        if (result?.skipped) { this.merging = false; this.updateStatus(); return; }
        if (!result?.ok) throw new Error(result?.error || 'Sentence merging failed.');
        if (result.cache === 'unavailable') this.mergeCacheUnavailable = true;
        boundaries.push(...result.endCueIds);
        this.setStatus(`Merging ${i + 1}/${windows.length}…`);
      }
      this.merged = applyEndIds(source, boundaries);
      if (!this.merged) throw new Error('Invalid sentence boundaries.');
    } catch (error) {
      this.mergeError = error.message;
    }
    if (this.alive && generation === this.mergeGeneration) {
      this.merging = false;
      this.selectCues(true);
    }
  }

  fillWords(node, cue, index) {
    const pattern = /[\p{L}\p{N}]+(?:['’\-][\p{L}\p{N}]+)*/gu;
    let offset = 0;
    for (const match of cue.text.matchAll(pattern)) {
      node.append(document.createTextNode(cue.text.slice(offset, match.index)));
      const word = button(match[0], () => this.lookup(match[0], cue, index, match.index, word));
      word.className = 'word';
      word.dataset.offset = String(match.index);
      word.dataset.cue = String(index);
      node.append(word);
      offset = match.index + match[0].length;
    }
    node.append(document.createTextNode(cue.text.slice(offset)));
  }

  sync() {
    if (!this.alive) return;
    const index = cueAt(this.cues, this.video.currentTime * 1000);
    if (index === this.active) return;
    this.rows[this.active]?.classList.remove('active');
    this.rows[this.active]?.removeAttribute('aria-current');
    this.active = index;
    this.renderCaption();
    if (index >= 0 && this.cues[index]) {
      this.rows[index]?.classList.add('active');
      this.rows[index]?.setAttribute('aria-current', 'true');
      if (this.following) this.scrollActive();
    }
  }

  scrollActive() {
    const row = this.rows[this.active], height = this.list.clientHeight;
    if (!row || !height) return;
    let above = 0;
    for (let i = Math.max(0, this.active - 2); i < this.active; i++) above += this.rows[i].offsetHeight;
    const listBox = this.list.getBoundingClientRect(), rowBox = row.getBoundingClientRect();
    const target = this.list.scrollTop + rowBox.top - listBox.top - above;
    const top = Math.max(0, Math.min(target, this.list.scrollHeight - height));
    if (Math.abs(top - this.list.scrollTop) < 1) return;
    this.setListScroll(top);
  }

  updateListSpace() {
    const height = this.list.clientHeight;
    if (!height) return;
    const pad = `${Math.round(height * 0.7)}px`;
    if (this.list.style.paddingBlockStart === '0px' && this.list.style.paddingBlockEnd === pad) return;
    this.list.style.paddingBlockStart = '0px';
    this.list.style.paddingBlockEnd = pad;
    this.listScrollTop = this.list.scrollTop;
    this.settleCenter();
  }

  positionLookup() {
    if (!this.popup || !this.lookupAnchor) return;
    const { trigger } = this.lookupAnchor;
    if (trigger.isConnected && trigger.getClientRects().length) this.lookupAnchor.rect = trigger.getBoundingClientRect();
    const { left, right, top, bottom } = this.lookupAnchor.rect;
    const { clientWidth: width, clientHeight: height } = document.documentElement;
    const inset = 12, gap = 8;
    const viewportRoom = Math.max(160, height - inset * 2);
    const style = this.popup.style;
    style.maxHeight = `${viewportRoom}px`;
    const popupWidth = this.popup.offsetWidth;
    const naturalHeight = Math.min(this.popup.scrollHeight || this.popup.offsetHeight, viewportRoom);
    const belowTop = Math.min(height - inset, Math.max(inset, bottom + gap));
    const aboveBottom = Math.min(height - inset, Math.max(inset, top - gap));
    const roomBelow = Math.max(0, height - inset - belowTop);
    const roomAbove = Math.max(0, aboveBottom - inset);
    const fromCaption = Boolean(this.lookupAnchor.fromCaption);
    let minLeft = inset, maxLeft = width - inset - popupWidth, preferredLeft = left;
    if (fromCaption && this.player?.isConnected) {
      const playerBox = this.player.getBoundingClientRect();
      preferredLeft = (left + right) / 2 - popupWidth / 2;
      if (playerBox.width >= popupWidth + inset * 2) {
        minLeft = Math.max(inset, playerBox.left + inset);
        maxLeft = Math.min(width - inset - popupWidth, playerBox.right - inset - popupWidth);
      }
    }
    style.left = `${Math.max(minLeft, Math.min(preferredLeft, Math.max(minLeft, maxLeft)))}px`;
    if (fromCaption) {
      if (roomAbove >= naturalHeight) {
        style.top = 'auto';
        style.bottom = `${height - aboveBottom}px`;
        style.maxHeight = `${roomAbove}px`;
      } else if (roomBelow >= naturalHeight) {
        style.top = `${belowTop}px`;
        style.bottom = 'auto';
        style.maxHeight = `${roomBelow}px`;
      } else {
        const clampedTop = Math.max(inset, Math.min(aboveBottom - naturalHeight, height - inset - naturalHeight));
        style.top = `${clampedTop}px`;
        style.bottom = 'auto';
        style.maxHeight = `${viewportRoom}px`;
      }
    } else if (roomBelow >= naturalHeight) {
      style.top = `${belowTop}px`;
      style.bottom = 'auto';
      style.maxHeight = `${roomBelow}px`;
    } else if (roomAbove >= naturalHeight) {
      style.top = 'auto';
      style.bottom = `${height - aboveBottom}px`;
      style.maxHeight = `${roomAbove}px`;
    } else {
      const preferredTop = roomAbove >= roomBelow ? aboveBottom - naturalHeight : belowTop;
      const clampedTop = Math.max(inset, Math.min(preferredTop, height - inset - naturalHeight));
      style.top = `${clampedTop}px`;
      style.bottom = 'auto';
      style.maxHeight = `${viewportRoom}px`;
    }
  }

  closeLookup() {
    this.speechGeneration = (this.speechGeneration || 0) + 1;
    this.speakingKey = null;
    this.stopLocalAudio();
    this.lookupGeneration++;
    this.popup?.remove();
    this.popup = null;
    this.lookupAnchor = null;
    this.root.querySelectorAll('.selected').forEach(n => n.classList.remove('selected'));
    this.panelRoot.querySelectorAll('.selected').forEach(n => n.classList.remove('selected'));
    void send({ type: 'speech:stop' });
  }

  dismissFromOutside(event) {
    if (!this.popup) return;
    const path = event.composedPath();
    if (path.includes(this.popup) || path.some(node => node.classList?.contains('word') &&
      (node.getRootNode() === this.root || node.getRootNode() === this.panelRoot))) return;
    const resume = this.lookupWasPlaying;
    const navigating = path.some(node => node.matches?.('a[href]'));
    this.closeLookup();
    if (resume && !navigating) setTimeout(() => {
      if (this.alive && !this.popup && this.video.paused &&
        new URLSearchParams(location.search).get('v') === this.videoId) {
        void this.video.play().catch(() => {});
      }
    }, 0);
  }

  accentPill(text, accent, ipa) {
    const label = `Pronounce ${accent}`;
    const btn = button('', () => this.pronounce(text, accent), label);
    btn.className = 'accent-pill speech-button';
    btn.dataset.speechKey = `${accent}:${text}`;
    btn.dataset.label = label;
    btn.setAttribute('aria-pressed', 'false');
    btn.append(element('span', 'accent-code', accent));
    if (ipa) btn.append(element('span', 'accent-ipa', ipa));
    return btn;
  }

  renderPronounceMeta(container, text, usIpa, ukIpa, pos) {
    container.replaceChildren(
      this.accentPill(text, 'US', usIpa || ''),
      element('span', 'meta-sep', '·'),
      this.accentPill(text, 'UK', ukIpa || '')
    );
    if (pos) {
      container.append(element('span', 'meta-sep', '·'), element('span', 'pos-tag', pos));
    }
  }

  async lookup(word, cue, index, offset, trigger) {
    const resume = this.popup ? this.lookupWasPlaying : !this.video.paused;
    this.closeLookup();
    this.lookupWasPlaying = resume;
    this.video.pause();
    this.video.dispatchEvent(new Event('peekturn-lookup'));
    const generation = this.lookupGeneration;
    for (const root of [this.root, this.panelRoot]) {
      root.querySelectorAll(`.word[data-cue="${index}"][data-offset="${offset}"]`).forEach(n => n.classList.add('selected'));
    }

    const popup = element('section', 'explanation');
    popup.setAttribute('role', 'dialog');
    popup.setAttribute('aria-label', `Explain ${word}`);
    popup.setAttribute('popover', 'manual');
    popup.tabIndex = -1;

    let spokenWord = word;
    const head = element('header', 'explanation-header');
    const topRow = element('div', 'explanation-top');
    const titleGroup = element('div', 'explanation-title');
    const term = element('h2', '', word);
    const headSpeak = iconButton('speaker', `Pronounce ${word}`, () => this.pronounce(spokenWord, settings.accent));
    headSpeak.classList.add('headword-speak', 'speech-button');
    headSpeak.dataset.speechKey = `${settings.accent}:${word}`;
    headSpeak.dataset.label = `Pronounce ${word}`;
    headSpeak.setAttribute('aria-pressed', 'false');
    titleGroup.append(term, headSpeak);

    const headActions = element('div', 'explanation-actions');
    const modeBadge = element('span', 'mode-badge neutral', '');
    const close = iconButton('close', 'Close explanation', () => {
      this.closeLookup();
      (trigger.isConnected ? trigger : this.overlay).focus({ preventScroll: true });
    });
    headActions.append(modeBadge, close);
    topRow.append(titleGroup, headActions);

    const pronounceRow = element('div', 'pronounce-row');
    this.renderPronounceMeta(pronounceRow, word, '', '', '');
    head.append(topRow, pronounceRow);

    const body = element('div', 'explanation-body');
    body.append(element('p', 'loading', settings.hasApiKey ? 'Explaining in context…' : 'Looking up definition…'));

    const foot = element('footer', 'explanation-footer');
    const replay = button('', () => {
      this.closeLookup();
      this.video.currentTime = cue.startMs / 1000;
      void this.video.play().catch(() => {});
    }, 'Replay sentence');
    replay.className = 'action-button';
    replay.append(icon('replay'), element('span', '', 'Replay'));
    foot.append(replay);

    if (resume) {
      const play = button('', () => { this.closeLookup(); void this.video.play().catch(() => {}); }, 'Resume playback');
      play.className = 'action-button primary';
      play.append(icon('playFill'), element('span', '', 'Resume'));
      foot.append(play);
    } else {
      const done = button('', () => this.closeLookup(), 'Close explanation');
      done.className = 'action-button';
      done.append(icon('close'), element('span', '', 'Close'));
      foot.append(done);
    }

    const speechStatus = element('div', 'speech-status');
    speechStatus.setAttribute('role', 'status');
    popup.append(head, body, speechStatus, foot);
    this.popup = popup;
    this.lookupAnchor = { trigger, rect: trigger.getBoundingClientRect(), fromCaption: this.caption.contains(trigger) };
    this.root.append(popup);
    popup.showPopover();
    this.positionLookup();
    popup.focus({ preventScroll: true });
    if (settings.autoPronounce) void this.pronounce(word, settings.accent);

    const allBefore = cue.text.slice(0, offset), allAfter = cue.text.slice(offset + word.length);
    const answer = await send({
      type: 'explain',
      context: {
        selection: word,
        before: allBefore,
        after: allAfter,
        sourceTitle: document.querySelector('h1.ytd-watch-metadata')?.textContent?.trim() || document.title,
        sectionTitle: timestamp(cue.startMs)
      }
    });
    if (!this.alive || generation !== this.lookupGeneration) return;
    body.replaceChildren();

    if (!answer?.ok) {
      const box = element('div', 'error-box');
      box.append(element('p', 'error', answer?.error || 'Could not explain this word.'));
      const errActions = element('div', 'error-actions');
      const retry = button('Try again', () => this.lookup(word, cue, index, offset, trigger));
      retry.className = 'action-button';
      errActions.append(retry);
      const settingsBtn = button('Open Settings', () => this.openSettings());
      settingsBtn.className = 'action-button primary';
      errActions.append(settingsBtn);
      box.append(errActions);
      body.append(box);
      this.positionLookup();
      return;
    }

    const a = answer.answer;
    const chinese = settings.language === 'zh';
    const isFreeDict = a.source === 'dictionary' || a.source === 'ecdict';
    spokenWord = a.term || word;
    term.textContent = spokenWord;
    headSpeak.dataset.speechKey = `${settings.accent}:${spokenWord}`;
    headSpeak.dataset.label = `Pronounce ${spokenWord}`;
    headSpeak.setAttribute('aria-label', headSpeak.dataset.label);
    headSpeak.title = headSpeak.dataset.label;

    modeBadge.className = isFreeDict ? 'mode-badge neutral' : 'mode-badge';
    modeBadge.replaceChildren(
      icon(isFreeDict ? 'bookOpen' : 'sparkleFill'),
      element('span', '', isFreeDict ? 'Dictionary' : 'AI')
    );

    this.renderPronounceMeta(pronounceRow, spokenWord, a.usIpa || '', a.ukIpa || '', a.partOfSpeech || '');
    this.updateSpeechControls();

    if (a.matchedFrom) {
      body.append(element('p', 'lemma-note', chinese ? `原型自 “${a.matchedFrom}”` : `Base form of “${a.matchedFrom}”`));
    }

    if (isFreeDict && Array.isArray(a.definitions) && a.definitions.length) {
      const defList = element('div', 'def-list');
      for (const item of a.definitions) {
        const row = element('div', 'def-item');
        if (item.partOfSpeech) row.append(element('span', 'def-pos', item.partOfSpeech));
        const defText = element('p', 'def-text', item.definition);
        defText.lang = chinese ? 'zh-CN' : 'en';
        row.append(defText);
        defList.append(row);
      }
      body.append(defList);
    } else {
      const meaning = element('p', 'meaning', a.meaning);
      meaning.lang = chinese ? 'zh-CN' : 'en';
      body.append(meaning);
    }

    if (a.context) {
      const ctxCard = element('div', 'context-card');
      const ctxLine = element('p', 'context');
      ctxLine.append(
        element('span', 'context-label', chinese ? '语境' : 'Context'),
        document.createTextNode(a.context)
      );
      ctxCard.append(ctxLine);
      body.append(ctxCard);
    }

    if (Array.isArray(a.examples) && a.examples.length) {
      const examples = element('section', 'examples');
      examples.setAttribute('aria-label', chinese ? '例句' : 'Examples');
      for (const example of a.examples) {
        const row = element('div', 'example'), text = element('div', 'example-text');
        text.append(element('p', '', example.text));
        if (example.translation) {
          const translation = element('p', 'translation', example.translation);
          translation.lang = 'zh-CN';
          text.append(translation);
        }
        row.append(text, this.speechButton(example.text, 'Pronounce example'));
        examples.append(row);
      }
      body.append(examples);
    }

    if (a.synonyms || a.antonyms) {
      const relations = element('div', 'relations');
      const appendRelation = (label, raw) => {
        const items = String(raw).split(/[,，]/).map(s => s.trim()).filter(Boolean);
        if (!items.length) return;
        const row = element('span', 'relation-row');
        row.append(element('span', 'relation-label', label));
        const chips = element('span', 'relation-chips');
        for (const item of items) chips.append(element('span', 'relation-chip', item));
        row.append(chips);
        relations.append(row);
      };
      if (a.synonyms) appendRelation(chinese ? '近义：' : 'Synonyms:', a.synonyms);
      if (a.antonyms) appendRelation(chinese ? '反义：' : 'Antonyms:', a.antonyms);
      if (relations.children.length) body.append(relations);
    }

    if (isFreeDict) {
      const upsell = button('', () => this.openSettings(), chinese ? '配置 AI 获取语境释义与整句字幕' : 'Set up AI for context and merged sentences');
      upsell.className = 'upsell-link';
      const lead = element('span', 'upsell-lead');
      lead.append(
        icon('sparkle'),
        element('span', '', chinese ? '配置 AI 获取语境释义与整句字幕' : 'Set up AI for context & merged sentences')
      );
      upsell.append(lead, icon('caretRight'));
      body.append(upsell);
    }

    this.positionLookup();
  }

  speechButton(text, label) {
    const control = iconButton('speaker', label, () => this.pronounce(text, settings.accent));
    control.classList.add('speech-button');
    control.dataset.speechKey = `${settings.accent}:${text}`;
    control.dataset.label = label;
    control.setAttribute('aria-pressed', 'false');
    return control;
  }

  updateSpeechControls() {
    this.popup?.querySelectorAll('.speech-button').forEach(control => {
      const active = control.dataset.speechKey === this.speakingKey;
      const firstSvg = control.querySelector('svg');
      if (firstSvg) {
        const nextIcon = icon(active ? 'stopFill' : 'speaker');
        firstSvg.before(nextIcon);
        firstSvg.remove();
      }
      control.setAttribute('aria-pressed', String(active));
      control.setAttribute('aria-label', active ? 'Stop pronunciation' : control.dataset.label);
      control.title = active ? 'Stop pronunciation' : control.dataset.label;
    });
  }

  stopLocalAudio() {
    if (!this.activeAudioStop) return;
    const stop = this.activeAudioStop;
    this.activeAudioStop = null;
    try { stop(); } catch {}
  }

  async playAudioDataUrl(dataUrl, generation) {
    const comma = typeof dataUrl === 'string' ? dataUrl.indexOf(',') : -1;
    if (comma === -1) return false;

    const AudioCtx = globalThis.AudioContext || globalThis.webkitAudioContext;
    if (typeof AudioCtx === 'function') {
      try {
        if (!this.audioContext || this.audioContext.state === 'closed') {
          this.audioContext = new AudioCtx();
        }
        if (this.audioContext.state === 'suspended') {
          await this.audioContext.resume();
        }
        if (generation !== this.speechGeneration) return true;
        const binary = atob(dataUrl.slice(comma + 1));
        const bytes = new Uint8Array(binary.length);
        for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
        const decoded = await this.audioContext.decodeAudioData(bytes.buffer.slice(0));
        if (generation !== this.speechGeneration) return true;

        return await new Promise(resolve => {
          const source = this.audioContext.createBufferSource();
          source.buffer = decoded;
          source.connect(this.audioContext.destination);
          let settled = false;
          const finish = () => {
            if (settled) return;
            settled = true;
            if (this.activeAudioStop === cancel) this.activeAudioStop = null;
            resolve(true);
          };
          const cancel = () => {
            try { source.stop(); } catch {}
            try { source.disconnect(); } catch {}
            finish();
          };
          source.onended = () => {
            try { source.disconnect(); } catch {}
            finish();
          };
          this.activeAudioStop = cancel;
          source.start(0);
        });
      } catch {
        // Fall through to HTMLAudioElement fallback below.
      }
    }

    if (generation !== this.speechGeneration) return true;
    if (typeof Audio !== 'function') return false;
    try {
      return await new Promise(resolve => {
        const audio = new Audio(dataUrl);
        let settled = false;
        const finish = ok => {
          if (settled) return;
          settled = true;
          if (this.activeAudioStop === cancel) this.activeAudioStop = null;
          resolve(ok);
        };
        const cancel = () => {
          try { audio.pause(); audio.currentTime = 0; } catch {}
          finish(true);
        };
        audio.addEventListener('ended', () => finish(true), { once: true });
        audio.addEventListener('error', () => finish(false), { once: true });
        this.activeAudioStop = cancel;
        const promise = audio.play();
        if (promise && typeof promise.catch === 'function') {
          promise.catch(() => finish(false));
        }
      });
    } catch {
      return false;
    }
  }

  async pronounce(text, accent = settings.accent) {
    const popup = this.popup;
    const generation = (this.speechGeneration || 0) + 1;
    this.speechGeneration = generation;
    const key = `${accent}:${text}`;
    this.stopLocalAudio();
    if (this.speakingKey === key) {
      this.speakingKey = null;
      this.updateSpeechControls();
      await send({ type: 'speech:stop' });
      return;
    }
    this.speakingKey = key;
    this.updateSpeechControls();
    let result = await send({ type: 'speak', text, accent, allowAudio: true });
    if (generation !== this.speechGeneration) return;
    if (result?.ok && result.audioDataUrl) {
      const played = await this.playAudioDataUrl(result.audioDataUrl, generation);
      if (generation !== this.speechGeneration) return;
      if (!played) {
        result = await send({ type: 'speak', text, accent, allowAudio: false });
        if (generation !== this.speechGeneration) return;
      }
    }
    this.speakingKey = null;
    this.updateSpeechControls();
    if (popup && popup === this.popup) {
      popup.querySelector('.speech-status').textContent = result?.ok ? '' : result?.error || 'Pronunciation is unavailable.';
    }
  }

  dispose() {
    this.alive = false;
    this.abort.abort();
    this.resize.disconnect();
    this.watchLayout.disconnect();
    this.themeObserver?.disconnect();
    delete this.watch.dataset.peekturnFocus;
    this.watch.removeAttribute('data-peekturn-comments');
    this.watch.removeAttribute('data-peekturn-dark');
    this.primary.style.removeProperty('--peekturn-center-offset');
    this.controlWatch?.disconnect();
    this.controlObserver?.disconnect();
    this.ccObserver?.disconnect();
    this.playerControl?.remove();
    this.controlStyle?.remove();
    clearTimeout(this.followTimeout);
    cancelAnimationFrame(this.centerFrame);
    clearTimeout(this.captionTimeout);
    clearTimeout(this.copyReset);
    this.closeLookup();
    this.audioContext?.close?.().catch(() => {});
    this.audioContext = null;
    this.overlay.remove();
    this.panelHost.remove();
    this.nativeStyle?.remove();
  }
}

function mount() {
  const videoId = location.pathname === '/watch' ? new URLSearchParams(location.search).get('v') : null;
  if (session && (session.videoId !== videoId || !session.watch.isConnected || !session.player.isConnected || !session.video.isConnected || !session.panelHost.isConnected)) {
    session.dispose();
    session = null;
  }
  if (!videoId || session) return;
  const player = document.querySelector('#movie_player');
  const video = player?.querySelector('video');
  const watch = player?.closest('ytd-watch-flexy');
  const primary = watch?.querySelector('#primary-inner');
  const sidebar = watch?.querySelector('#secondary-inner') || watch?.querySelector('#secondary');
  if (player && video && primary && sidebar) session = new WatchSession(videoId, player, video, watch, primary, sidebar);
}

chrome.runtime.onMessage.addListener(message => {
  if (message?.type === 'view:changed' && message.view) {
    const previousCaptions = focusView.captions;
    Object.assign(focusView, message.view);
    session?.syncFocusView(previousCaptions);
    return;
  }
  if (message?.type !== 'settings:changed' || !message.settings) return;
  const previous = settings;
  settings = { ...settings, ...message.settings };
  if (session) {
    const providerChanged = previous.endpoint !== settings.endpoint || previous.model !== settings.model || previous.hasApiKey !== settings.hasApiKey;
    if (providerChanged) {
      session.mergeGeneration = (session.mergeGeneration || 0) + 1;
      session.merging = false;
      session.merged = null;
    }
    session.mergeError = null;
    session.selectCues();
  }
});

document.addEventListener('yt-navigate-finish', mount);
setInterval(mount, 1000);
mount();
