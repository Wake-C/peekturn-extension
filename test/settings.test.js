import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { DEFAULTS, normalizeSettings, publicSettings } from '../src/settings.js';

test('defaults and normalizes known settings without leaking unexpected fields', () => {
  assert.deepEqual(normalizeSettings(), DEFAULTS);
  assert.equal(DEFAULTS.disableThinking, true);
  assert.equal(DEFAULTS.customPromptEn, '');
  assert.equal(DEFAULTS.customPromptZh, '');
  const settings = normalizeSettings({
    endpoint: ' http://localhost:11434/v1 ',
    apiKey: ' key ',
    language: 'fr',
    accent: 'xx',
    merge: false,
    autoPronounce: false,
    disableThinking: false,
    customPromptEn: ' custom en ',
    customPromptZh: ' custom zh ',
    promptEn: ' legacy ',
    promptZh: ' legacy zh ',
    extra: 'ignored'
  });
  assert.equal(settings.endpoint, 'http://localhost:11434/v1');
  assert.equal(settings.apiKey, 'key');
  assert.equal(settings.language, 'en');
  assert.equal(settings.accent, 'US');
  assert.equal(settings.merge, false);
  assert.equal(settings.autoPronounce, false);
  assert.equal(settings.disableThinking, false);
  assert.equal(settings.customPromptEn, 'custom en');
  assert.equal(settings.customPromptZh, 'custom zh');
  assert.equal('promptEn' in settings, false);
  assert.equal('promptZh' in settings, false);
  assert.equal('extra' in settings, false);
});

test('public settings never include an API key or custom prompts', () => {
  const settings = publicSettings({
    apiKey: 'secret',
    language: 'zh',
    customPromptEn: 'secret en prompt',
    customPromptZh: 'secret zh prompt'
  });
  assert.equal('apiKey' in settings, false);
  assert.equal('customPromptEn' in settings, false);
  assert.equal('customPromptZh' in settings, false);
  assert.equal(settings.language, 'zh');
});

test('options.html keeps Advanced custom prompt disclosure collapsed by default', () => {
  const html = fs.readFileSync(new URL('../options.html', import.meta.url), 'utf8');
  assert.match(html, /<details id="advanced-prompts" class="card advanced-card">/);
  assert.doesNotMatch(html, /<details id="advanced-prompts"[^>]*\bopen\b/);
  assert.match(html, /name="customPromptEn"/);
  assert.match(html, /name="customPromptZh"/);
  assert.match(html, /id="restore-prompt-en"/);
  assert.match(html, /id="restore-prompt-zh"/);
});
