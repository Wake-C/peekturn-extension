import { DEFAULTS, normalizeSettings, publicSettings, hasConfiguredAi } from './settings.js';
import { explain } from './model.js';
import { createMergeCache } from './merge-cache.js';
import { createDictionary } from './dictionary.js';

// The API key must never be readable through chrome.storage from a content script.
const storageReady = chrome.storage.local.setAccessLevel({ accessLevel: 'TRUSTED_CONTEXTS' });
const mergeCache = createMergeCache({ storage: chrome.storage.local });
const dictionary = createDictionary({ storage: chrome.storage.local });
const WATCH_VIEW = { enabled: false, position: 'right', comments: false, focusTheme: 'light', captions: true };

function senderKind(sender) {
  if (sender.id !== chrome.runtime.id || !sender.url) return null;
  let url;
  try { url = new URL(sender.url); } catch { return null; }
  if (url.protocol === 'chrome-extension:' && url.host === chrome.runtime.id && url.pathname === '/options.html') return 'options';
  if (url.protocol === 'chrome-extension:' && url.host === chrome.runtime.id && url.pathname === '/popup.html') return 'popup';
  if (url.protocol === 'https:' && (url.hostname === 'youtube.com' || url.hostname.endsWith('.youtube.com')) && sender.tab) return 'youtube';
  return null;
}

function speak(text, accent) {
  if (typeof text !== 'string' || !text.trim() || text.length > 10000 || !['US', 'UK'].includes(accent)) throw new Error('Invalid speech request.');
  return new Promise((resolve, reject) => {
    chrome.tts.speak(text, { lang: accent === 'UK' ? 'en-GB' : 'en-US', onEvent(event) {
      if (event.type === 'end') resolve();
      else if (event.type === 'interrupted' || event.type === 'cancelled') resolve();
      else if (event.type === 'error') reject(new Error('Speech could not be played.'));
    } }, () => { if (chrome.runtime.lastError) reject(new Error('Speech could not be played.')); });
  });
}

async function handle(message, sender) {
  const kind = senderKind(sender);
  if (!kind || !message || typeof message.type !== 'string') throw new Error('Unauthorized request.');
  await storageReady;
  if (message.type === 'openOptionsPage' && (kind === 'youtube' || kind === 'popup')) {
    await chrome.runtime.openOptionsPage();
    return { ok: true };
  }
  if (message.type === 'view:get' && kind === 'popup') {
    const stored = await chrome.storage.local.get({ ...DEFAULTS, ...WATCH_VIEW });
    const { enabled, position, comments, focusTheme, captions } = stored;
    return { ok: true, view: { enabled, position, comments, focusTheme, captions }, settings: publicSettings(stored) };
  }
  if (message.type === 'view:set' && (kind === 'popup' || kind === 'youtube')) {
    if (kind === 'youtube') {
      const forbidden = ['comments', 'position', 'focusTheme', 'language'].some(key => key in message);
      const hasEnabled = 'enabled' in message;
      const hasCaptions = 'captions' in message;
      const validEnabled = !hasEnabled || typeof message.enabled === 'boolean';
      const validCaptions = !hasCaptions || typeof message.captions === 'boolean';
      if (forbidden || (!hasEnabled && !hasCaptions) || !validEnabled || !validCaptions) throw new Error('Unauthorized request.');
    }
    const patch = {};
    if (typeof message.enabled === 'boolean') patch.enabled = message.enabled;
    if (typeof message.captions === 'boolean') patch.captions = message.captions;
    if (kind === 'popup') {
      if (typeof message.comments === 'boolean') patch.comments = message.comments;
      if (['right', 'below', 'hidden'].includes(message.position)) patch.position = message.position;
      if (['light', 'dark'].includes(message.focusTheme)) patch.focusTheme = message.focusTheme;
      if (message.language === 'en' || message.language === 'zh') patch.language = message.language;
    }
    await chrome.storage.local.set(patch);
    const stored = await chrome.storage.local.get({ ...DEFAULTS, ...WATCH_VIEW });
    const { enabled, position, comments, focusTheme, captions } = stored;
    return { ok: true, view: { enabled, position, comments, focusTheme, captions }, settings: publicSettings(stored) };
  }
  if (message.type === 'settings:get') {
    const stored = await chrome.storage.local.get({ ...DEFAULTS, ...WATCH_VIEW });
    const { enabled, position, comments, focusTheme, captions } = stored;
    return { ok: true, settings: publicSettings(stored), view: { enabled, position, comments, focusTheme, captions } };
  }
  if (message.type === 'speech:stop') { chrome.tts.stop(); return { ok: true }; }
  if (message.type === 'speak') { await speak(message.text, message.accent); return { ok: true }; }
  if (message.type === 'connection:test' && kind === 'options') {
    await explain(normalizeSettings(message.settings), { selection: 'hello' });
    return { ok: true };
  }
  if (message.type === 'explain' || message.type === 'merge') {
    const config = normalizeSettings(await chrome.storage.local.get(DEFAULTS));
    if (message.type === 'explain') {
      if (hasConfiguredAi(config)) {
        return { ok: true, answer: await explain(config, message.context) };
      }
      return { ok: true, answer: await dictionary.lookup(message.context?.selection, config.language) };
    }
    if (!hasConfiguredAi(config)) {
      return { ok: true, skipped: true, endCueIds: [] };
    }
    return { ok: true, ...await mergeCache.merge(config, message.videoId, message.cues) };
  }
  throw new Error('Unknown request.');
}

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  handle(message, sender).then(sendResponse, error => sendResponse({ ok: false, error: error instanceof Error ? error.message : 'Request failed.' }));
  return true;
});

chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== 'local') return;
  const keys = Object.keys(changes);
  const settingsChanged = keys.some(key => Object.hasOwn(DEFAULTS, key));
  const viewKeys = keys.filter(key => Object.hasOwn(WATCH_VIEW, key));
  if (!settingsChanged && !viewKeys.length) return;
  (async () => {
    const messages = [];
    if (viewKeys.length) {
      const view = Object.fromEntries(viewKeys.map(key => [key, changes[key].newValue ?? WATCH_VIEW[key]]));
      messages.push({ type: 'view:changed', view });
    }
    if (settingsChanged) messages.push({ type: 'settings:changed', settings: publicSettings(await chrome.storage.local.get(DEFAULTS)) });
    const tabs = await chrome.tabs.query({ url: 'https://www.youtube.com/*' });
    await Promise.all(tabs.filter(tab => tab.id != null).flatMap(tab =>
      messages.map(message => chrome.tabs.sendMessage(tab.id, message).catch(() => {}))
    ));
  })().catch(() => {});
});
