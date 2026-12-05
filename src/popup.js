const view = document.querySelector('#view');
const captions = document.querySelector('#captions');
const focus = document.querySelector('#focus');
const focusGroup = document.querySelector('#focus-group');
const positionInputs = Array.from(document.querySelectorAll('input[name="position"]'));
const themeInputs = Array.from(document.querySelectorAll('input[name="focusTheme"]'));
const comments = document.querySelector('#comments');
const status = document.querySelector('#status');
const settings = document.querySelector('#settings');

function applyState(state) {
  captions.checked = state.captions !== false;
  focus.checked = Boolean(state.enabled);
  focusGroup.toggleAttribute('data-focus-off', !state.enabled);
  for (const input of positionInputs) input.checked = input.value === state.position;
  for (const input of themeInputs) input.checked = input.value === state.focusTheme;
  comments.checked = Boolean(state.comments);
}

async function update(message) {
  view.disabled = true;
  try {
    const result = await chrome.runtime.sendMessage(message);
    if (!result?.ok) throw new Error('Layout unavailable');
    applyState(result.view);
    status.textContent = '';
    requestAnimationFrame(() => { document.documentElement.dataset.ready = ''; });
  } catch {
    status.textContent = message.type === 'view:get'
      ? 'Could not load. Reopen Peekturn to try again.'
      : 'Could not save this change. Reopen Peekturn to check the saved layout.';
  }
  view.disabled = false;
}

captions.addEventListener('change', () => void update({ type: 'view:set', captions: captions.checked }));
focus.addEventListener('change', () => void update({ type: 'view:set', enabled: focus.checked }));
for (const input of positionInputs) {
  input.addEventListener('change', () => { if (input.checked) void update({ type: 'view:set', position: input.value }); });
}
for (const input of themeInputs) {
  input.addEventListener('change', () => { if (input.checked) void update({ type: 'view:set', focusTheme: input.value }); });
}
comments.addEventListener('change', () => void update({ type: 'view:set', comments: comments.checked }));
settings.addEventListener('click', async () => {
  try { await chrome.runtime.openOptionsPage(); window.close(); }
  catch { status.textContent = 'Could not open Peekturn settings.'; }
});
void update({ type: 'view:get' });
