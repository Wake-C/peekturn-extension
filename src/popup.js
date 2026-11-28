const view = document.querySelector('#view');
const focus = document.querySelector('#focus');
const position = document.querySelector('#position');
const status = document.querySelector('#status');
const settings = document.querySelector('#settings');
const comments = document.querySelector('#comments');
const theme = document.querySelector('#focus-theme');

async function update(message) {
  view.disabled = true;
  try {
    const result = await chrome.runtime.sendMessage(message);
    if (!result?.ok) throw new Error('Layout unavailable');
    const state = result.view;
    focus.checked = state.enabled;
    position.value = state.position;
    comments.checked = state.comments;
    theme.value = state.focusTheme;
    status.textContent = '';
  } catch {
    status.textContent = message.type === 'view:get' ? 'Could not load. Reopen Peekturn to try again.' : 'Could not save this change. Reopen Peekturn to check the saved layout.';
  }
  view.disabled = false;
}
focus.addEventListener('change', () => void update({type:'view:set', enabled:focus.checked}));
position.addEventListener('change', () => void update({type:'view:set', position:position.value}));
comments.addEventListener('change', () => void update({type:'view:set', comments:comments.checked}));
theme.addEventListener('change', () => void update({type:'view:set', focusTheme:theme.value}));
settings.addEventListener('click', async () => {
  try { await chrome.runtime.openOptionsPage(); window.close(); }
  catch { status.textContent = 'Could not open Peekturn settings.'; }
});
void update({type:'view:get'});
