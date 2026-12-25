import { DEFAULTS, normalizeSettings, hasConfiguredAi } from './settings.js';
import { PROMPT_EN, PROMPT_ZH } from './prompts.js';
import { endpointUrl, originPattern } from './model.js';
import { getPreset, detectProvider, providerDisplayName } from './providers.js';
import { icon } from './icons.js';

const form = document.querySelector('#settings');
const status = document.querySelector('#status');
const test = document.querySelector('#test');
const aiPill = document.querySelector('#ai-pill');
const aiPillIcon = document.querySelector('#ai-pill-icon');
const aiPillLabel = document.querySelector('#ai-pill-label');
const advancedAi = document.querySelector('#advanced-ai');
const promptsBadge = document.querySelector('#prompts-badge');
const restorePromptEn = document.querySelector('#restore-prompt-en');
const restorePromptZh = document.querySelector('#restore-prompt-zh');
const presetInputs = Array.from(document.querySelectorAll('input[name="preset"]'));
const field = name => form.elements.namedItem(name);

function promptOverride(value, builtIn) {
  const trimmed = typeof value === 'string' ? value.trim() : '';
  return trimmed && trimmed !== builtIn.trim() ? trimmed : '';
}

function show(message, error = false) {
  status.textContent = message;
  status.classList.toggle('error', error);
}

function values() {
  const raw = {};
  for (const name of ['endpoint', 'model', 'apiKey', 'language', 'accent']) raw[name] = field(name).value;
  for (const name of ['autoPronounce', 'merge', 'disableThinking']) raw[name] = field(name).checked;
  raw.customPromptEn = promptOverride(field('customPromptEn').value, PROMPT_EN);
  raw.customPromptZh = promptOverride(field('customPromptZh').value, PROMPT_ZH);
  return normalizeSettings(raw);
}

function syncPromptControls() {
  const customEn = Boolean(promptOverride(field('customPromptEn').value, PROMPT_EN));
  const customZh = Boolean(promptOverride(field('customPromptZh').value, PROMPT_ZH));
  if (restorePromptEn) restorePromptEn.disabled = !customEn;
  if (restorePromptZh) restorePromptZh.disabled = !customZh;
  if (promptsBadge) promptsBadge.hidden = !customEn && !customZh;
}

function updateHeaderPill(settings) {
  const configured = hasConfiguredAi(settings);
  if (configured) {
    aiPillLabel.textContent = `${providerDisplayName(settings.endpoint)} · AI active`;
    aiPill.classList.add('active');
  } else {
    aiPillLabel.textContent = 'Free Dictionary';
    aiPill.classList.remove('active');
  }
  aiPillIcon.replaceChildren(icon(configured ? 'sparkleFill' : 'bookOpen'));
}

function syncPresetFromEndpoint(endpoint) {
  const detected = detectProvider(endpoint);
  for (const input of presetInputs) input.checked = input.value === detected;
  if (detected === 'custom' && advancedAi) advancedAi.open = true;
}

function validate(settings) {
  const origin = originPattern(settings.endpoint);
  if (!settings.model) throw new Error('Enter a model.');
  if (settings.apiKey && !/^[\x21-\x7e]+$/.test(settings.apiKey)) throw new Error('Enter a valid API key.');
  return origin;
}

async function requestPermission(origin) {
  if (!await chrome.permissions.request({ origins: [origin] })) throw new Error('Provider access was not granted.');
}

for (const input of presetInputs) {
  input.addEventListener('change', () => {
    if (!input.checked) return;
    const preset = getPreset(input.value);
    if (preset.id !== 'custom') {
      field('endpoint').value = preset.endpoint;
      field('model').value = preset.model;
    } else {
      if (advancedAi) advancedAi.open = true;
      if (detectProvider(field('endpoint').value) !== 'custom') {
        field('endpoint').value = '';
        field('model').value = '';
        field('endpoint').focus();
      }
    }
    updateHeaderPill(values());
  });
}

field('endpoint').addEventListener('input', () => {
  syncPresetFromEndpoint(field('endpoint').value);
  updateHeaderPill(values());
});

field('apiKey').addEventListener('input', () => updateHeaderPill(values()));
field('model').addEventListener('input', () => updateHeaderPill(values()));
field('customPromptEn').addEventListener('input', syncPromptControls);
field('customPromptZh').addEventListener('input', syncPromptControls);

restorePromptEn?.addEventListener('click', () => {
  field('customPromptEn').value = PROMPT_EN;
  syncPromptControls();
  show('Default English prompt restored. Save settings to apply.');
});

restorePromptZh?.addEventListener('click', () => {
  field('customPromptZh').value = PROMPT_ZH;
  syncPromptControls();
  show('Default Chinese prompt restored. Save settings to apply.');
});

form.addEventListener('submit', async event => {
  event.preventDefault();
  try {
    const settings = values();
    if (settings.apiKey) {
      const origin = validate(settings);
      await requestPermission(origin);
    } else if (settings.endpoint) {
      endpointUrl(settings.endpoint);
    }
    await chrome.storage.local.set(settings);
    field('customPromptEn').value = settings.customPromptEn || PROMPT_EN;
    field('customPromptZh').value = settings.customPromptZh || PROMPT_ZH;
    syncPromptControls();
    updateHeaderPill(settings);
    show('Settings saved.');
  } catch (error) {
    show(error.message || 'Could not save settings.', true);
  }
});

test.addEventListener('click', async () => {
  try {
    const settings = values();
    const origin = validate(settings);
    if (!settings.apiKey) throw new Error('Enter an API key to test the connection.');
    await requestPermission(origin);
    test.disabled = true;
    show('Testing connection…');
    const result = await chrome.runtime.sendMessage({ type: 'connection:test', settings });
    if (!result?.ok) throw new Error(result?.error || 'Connection test failed.');
    show('Connected. Model returned a valid explanation.');
  } catch (error) {
    show(error.message || 'Connection test failed.', true);
  } finally {
    test.disabled = false;
  }
});

document.querySelector('#preview').addEventListener('click', async () => {
  try {
    show('Playing voice preview…');
    const result = await chrome.runtime.sendMessage({ type: 'speak', text: 'Hello, welcome to Peekturn.', accent: field('accent').value });
    if (!result?.ok) throw new Error(result?.error || 'Voice preview failed.');
    show('Voice preview finished.');
  } catch (error) {
    show(error.message || 'Voice preview failed.', true);
  }
});

try {
  const settings = normalizeSettings(await chrome.storage.local.get(DEFAULTS));
  for (const [name, value] of Object.entries(settings)) {
    const control = field(name);
    if (!control) continue;
    if (typeof value === 'boolean') control.checked = value;
    else control.value = value;
  }
  field('customPromptEn').value = settings.customPromptEn || PROMPT_EN;
  field('customPromptZh').value = settings.customPromptZh || PROMPT_ZH;
  syncPromptControls();
  syncPresetFromEndpoint(settings.endpoint);
  if (advancedAi && settings.disableThinking === false) advancedAi.open = true;
  updateHeaderPill(settings);
  requestAnimationFrame(() => { document.documentElement.dataset.ready = ''; });
} catch {
  show('Could not load settings.', true);
}
