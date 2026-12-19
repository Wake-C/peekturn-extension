import { providerDisplayName } from './providers.js';
import { icon } from './icons.js';

const view = document.querySelector('#view');
const captions = document.querySelector('#captions');
const focus = document.querySelector('#focus');
const focusGroup = document.querySelector('#focus-group');
const positionInputs = Array.from(document.querySelectorAll('input[name="position"]'));
const langInputs = Array.from(document.querySelectorAll('input[name="language"]'));
const themeInputs = Array.from(document.querySelectorAll('input[name="focusTheme"]'));
const comments = document.querySelector('#comments');
const status = document.querySelector('#status');
const settingsBtn = document.querySelector('#settings');
const modeBar = document.querySelector('#mode-bar');
const modeIcon = document.querySelector('#mode-icon');
const modeLabel = document.querySelector('#mode-label');
const modeAction = document.querySelector('#mode-action');

function applyState(state, publicCfg) {
  captions.checked = state.captions !== false;
  focus.checked = Boolean(state.enabled);
  focusGroup.toggleAttribute('data-focus-off', !state.enabled);
  for (const input of positionInputs) input.checked = input.value === state.position;
  for (const input of themeInputs) input.checked = input.value === state.focusTheme;
  comments.checked = Boolean(state.comments);
  if (publicCfg) {
    for (const input of langInputs) input.checked = input.value === publicCfg.language;
    const aiActive = Boolean(publicCfg.hasApiKey);
    modeBar.classList.toggle('ai-active', aiActive);
    modeIcon.replaceChildren(icon(aiActive ? 'sparkleFill' : 'bookOpen'));
    if (aiActive) {
      modeLabel.textContent = `${providerDisplayName(publicCfg.endpoint)} · ${publicCfg.model}`;
      modeAction.textContent = 'AI active';
    } else {
      modeLabel.textContent = 'Free Dictionary';
      modeAction.textContent = 'Set up AI';
    }
  }
}

async function update(message) {
  view.disabled = true;
  try {
    const result = await chrome.runtime.sendMessage(message);
    if (!result?.ok) throw new Error('Layout unavailable');
    applyState(result.view, result.settings);
    status.textContent = '';
    requestAnimationFrame(() => { document.documentElement.dataset.ready = ''; });
  } catch {
    status.textContent = message.type === 'view:get'
      ? 'Could not load. Reopen Peekturn to try again.'
      : 'Could not save this change. Reopen Peekturn to check the saved layout.';
  }
  view.disabled = false;
}

async function openOptions() {
  try { await chrome.runtime.openOptionsPage(); window.close(); }
  catch { status.textContent = 'Could not open Peekturn settings.'; }
}

captions.addEventListener('change', () => void update({ type: 'view:set', captions: captions.checked }));
focus.addEventListener('change', () => void update({ type: 'view:set', enabled: focus.checked }));
for (const input of positionInputs) {
  input.addEventListener('change', () => { if (input.checked) void update({ type: 'view:set', position: input.value }); });
}
for (const input of langInputs) {
  input.addEventListener('change', () => { if (input.checked) void update({ type: 'view:set', language: input.value }); });
}
for (const input of themeInputs) {
  input.addEventListener('change', () => { if (input.checked) void update({ type: 'view:set', focusTheme: input.value }); });
}
comments.addEventListener('change', () => void update({ type: 'view:set', comments: comments.checked }));
settingsBtn.addEventListener('click', () => void openOptions());
modeBar.addEventListener('click', () => void openOptions());
void update({ type: 'view:get' });
