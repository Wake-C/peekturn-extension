import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULTS, normalizeSettings, publicSettings } from '../src/settings.js';

test('defaults and normalizes known settings without leaking unexpected fields', () => {
  assert.deepEqual(normalizeSettings(), DEFAULTS);
  assert.equal(DEFAULTS.disableThinking, true);
  const settings = normalizeSettings({ endpoint: ' http://localhost:11434/v1 ', apiKey: ' key ', language: 'fr', accent: 'xx', merge: false, autoPronounce: false, disableThinking: false, promptEn: ' custom ', promptZh: ' custom zh ', extra: 'ignored' });
  assert.equal(settings.endpoint, 'http://localhost:11434/v1');
  assert.equal(settings.apiKey, 'key');
  assert.equal(settings.language, 'en');
  assert.equal(settings.accent, 'US');
  assert.equal(settings.merge, false);
  assert.equal(settings.autoPronounce, false);
  assert.equal(settings.disableThinking, false);
  assert.equal('promptEn' in settings, false);
  assert.equal('promptZh' in settings, false);
  assert.equal('extra' in settings, false);
});
test('public settings never include an API key', () => {
  const settings = publicSettings({ apiKey: 'secret', language: 'zh' });
  assert.equal('apiKey' in settings, false);
  assert.equal(settings.language, 'zh');
});
